import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import type {
	BackgroundBooleanField,
	BackgroundColorField,
	BackgroundMediaField,
	BackgroundMediaListField,
	BackgroundNumberField,
	BackgroundSelectField,
	BackgroundSettingField,
	BackgroundTextField,
} from "../../../backgrounds/contract";
import { backgroundController } from "../../../backgrounds/controller";
import { backgroundAssets } from "../../../backgrounds/assets";
import { Button, InputGroup } from "../../UI";
import classes from "./BackgroundSettings.module.css";

type Commit = (patch: Record<string, unknown>) => Promise<boolean>;

function useDebouncedCommit() {
	const timer = useRef<number | null>(null);
	useEffect(
		() => () => {
			if (timer.current !== null) {
				window.clearTimeout(timer.current);
			}
		},
		[],
	);
	return (callback: () => void, delay = 250) => {
		if (timer.current !== null) {
			window.clearTimeout(timer.current);
		}
		timer.current = window.setTimeout(() => {
			timer.current = null;
			callback();
		}, delay);
	};
}

function useResolvedAsset(ref: string): string | null {
	const [url, setUrl] = useState<string | null>(null);
	useEffect(() => {
		let cancelled = false;
		setUrl(null);
		if (!ref) {
			return;
		}
		void backgroundAssets.resolve(ref).then((resolved) => {
			if (!cancelled) {
				setUrl(resolved?.url ?? null);
			}
		});
		return () => {
			cancelled = true;
		};
	}, [ref]);
	return url;
}

function TextControl({
	field,
	value,
	commit,
}: {
	field: BackgroundTextField;
	value: string;
	commit: Commit;
}) {
	const [draft, setDraft] = useState(value);
	useEffect(() => setDraft(value), [value]);
	const save = async () => {
		if (draft === value) {
			return;
		}
		const ok = await commit({ [field.key]: draft });
		if (!ok) {
			setDraft(value);
		}
	};
	const shared = {
		id: `bg-${field.key}`,
		name: field.key,
		placeholder: field.placeholder,
		maxLength: field.maxLength,
		value: draft,
		onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
			setDraft(event.target.value),
		onBlur: () => void save(),
	};
	return field.type === "textarea" ? (
		<textarea {...shared} className={classes.TextArea} rows={4} />
	) : (
		<input
			{...shared}
			type="text"
			onKeyDown={(event) => {
				if (event.key === "Enter") {
					event.preventDefault();
					void save();
				}
			}}
		/>
	);
}

function NumberControl({
	field,
	value,
	commit,
}: {
	field: BackgroundNumberField;
	value: number;
	commit: Commit;
}) {
	const [draft, setDraft] = useState(String(value));
	useEffect(() => setDraft(String(value)), [value]);
	const schedule = useDebouncedCommit();

	if (field.control === "slider") {
		const current = Number(draft);
		const numeric = Number.isFinite(current) ? current : value;
		return (
			<div className={classes.SliderRow}>
				<input
					id={`bg-${field.key}`}
					name={field.key}
					type="range"
					min={field.min}
					max={field.max}
					step={field.step ?? 1}
					value={numeric}
					onChange={(event) => {
						const next = Number(event.target.value);
						setDraft(String(next));
						schedule(() => void commit({ [field.key]: next }));
					}}
				/>
				<span className={classes.SliderValue}>
					{numeric}
					{field.unit ?? ""}
				</span>
			</div>
		);
	}

	const save = async () => {
		const parsed = Number(draft);
		if (draft.trim() === "" || !Number.isFinite(parsed)) {
			setDraft(String(value));
			return;
		}
		if (parsed === value) {
			return;
		}
		const ok = await commit({ [field.key]: parsed });
		if (!ok) {
			setDraft(String(value));
		}
	};

	return (
		<input
			id={`bg-${field.key}`}
			name={field.key}
			type="number"
			min={field.min}
			max={field.max}
			step={field.step ?? 1}
			value={draft}
			onChange={(event) => setDraft(event.target.value)}
			onBlur={() => void save()}
			onKeyDown={(event) => {
				if (event.key === "Enter") {
					event.preventDefault();
					void save();
				}
			}}
		/>
	);
}

function BooleanControl({
	field,
	value,
	commit,
}: {
	field: BackgroundBooleanField;
	value: boolean;
	commit: Commit;
}) {
	return (
		<select
			id={`bg-${field.key}`}
			name={field.key}
			value={value ? 1 : 0}
			onChange={(event) => void commit({ [field.key]: event.target.value === "1" })}
		>
			<option value={1}>开启</option>
			<option value={0}>关闭</option>
		</select>
	);
}

function SelectControl({
	field,
	value,
	commit,
}: {
	field: BackgroundSelectField;
	value: string;
	commit: Commit;
}) {
	return (
		<select
			id={`bg-${field.key}`}
			name={field.key}
			value={value}
			onChange={(event) => void commit({ [field.key]: event.target.value })}
		>
			{field.options.map((option) => (
				<option key={option.value} value={option.value}>
					{option.label}
				</option>
			))}
		</select>
	);
}

function ColorControl({
	field,
	value,
	commit,
}: {
	field: BackgroundColorField;
	value: string;
	commit: Commit;
}) {
	const [draft, setDraft] = useState(value);
	useEffect(() => setDraft(value), [value]);
	const schedule = useDebouncedCommit();
	const pickerValue = /^#[0-9a-fA-F]{6}/.test(draft) ? draft.slice(0, 7) : "#000000";
	return (
		<div className={classes.ColorRow}>
			<input
				id={`bg-${field.key}`}
				name={field.key}
				type="color"
				value={pickerValue}
				onChange={(event) => {
					const next = event.target.value;
					setDraft(next);
					schedule(() => void commit({ [field.key]: next }));
				}}
			/>
			<span className={classes.ColorValue}>{draft}</span>
		</div>
	);
}

const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/gif,image/apng";
const VIDEO_ACCEPT = "video/mp4,video/webm";

function MediaPreview({ media, url }: { media: "image" | "video"; url: string | null }) {
	if (!url) {
		return <div className={classes.PreviewEmpty}>未选择素材</div>;
	}
	if (media === "video") {
		return <video className={classes.Preview} src={url} muted loop playsInline autoPlay />;
	}
	return <img className={classes.Preview} src={url} alt="" />;
}

function MediaControl({
	field,
	value,
	commit,
	onError,
}: {
	field: BackgroundMediaField;
	value: string;
	commit: Commit;
	onError: (message: string) => void;
}) {
	const [draft, setDraft] = useState(value);
	const [busy, setBusy] = useState(false);
	const fileRef = useRef<HTMLInputElement>(null);
	useEffect(() => setDraft(value), [value]);
	const resolved = useResolvedAsset(value);

	const commitDraft = async () => {
		const next = draft.trim();
		if (next === value) {
			return;
		}
		const ok = await commit({ [field.key]: next });
		if (!ok) {
			setDraft(value);
		}
	};

	const onFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (!file) {
			return;
		}
		setBusy(true);
		try {
			const imported = await backgroundController.assets.import(file);
			if (imported.meta.kind !== field.media) {
				await backgroundController.assets.remove(imported.meta.id);
				throw new Error(field.media === "image" ? "请选择图片文件" : "请选择视频文件");
			}
			const ok = await commit({ [field.key]: imported.ref });
			if (!ok) {
				await backgroundController.assets.remove(imported.meta.id);
			}
		} catch (error) {
			onError(error instanceof Error ? error.message : "上传失败");
		} finally {
			setBusy(false);
		}
	};

	return (
		<div className={classes.MediaRow}>
			<MediaPreview media={field.media} url={resolved} />
			<div className={classes.MediaControls}>
				<div className={classes.InlineRow}>
					<input
						id={`bg-${field.key}`}
						name={field.key}
						type="text"
						value={draft}
						placeholder={
							field.media === "image" ? "粘贴图片地址或点击上传" : "粘贴视频地址或点击上传"
						}
						onChange={(event) => setDraft(event.target.value)}
						onBlur={() => void commitDraft()}
						onKeyDown={(event) => {
							if (event.key === "Enter") {
								event.preventDefault();
								void commitDraft();
							}
						}}
					/>
					<Button type="button" click={() => fileRef.current?.click()}>
						{busy ? "处理中…" : "上传"}
					</Button>
					{value && (
						<Button
							type="button"
							click={() => {
								setDraft("");
								void commit({ [field.key]: "" });
							}}
						>
							清除
						</Button>
					)}
				</div>
				<input
					ref={fileRef}
					type="file"
					accept={field.accept ?? (field.media === "image" ? IMAGE_ACCEPT : VIDEO_ACCEPT)}
					style={{ display: "none" }}
					onChange={(event) => void onFileChange(event)}
				/>
				{value.startsWith("bgasset://") && (
					<span className={classes.Hint}>本地素材仅保存在当前设备，不会同步到其他设备。</span>
				)}
				{value && !resolved && (
					<span className={classes.Warning}>素材不可用：可能未在此设备上传，或文件已被删除。</span>
				)}
			</div>
		</div>
	);
}

function MediaListRow({
	refValue,
	index,
	onMove,
	onRemove,
}: {
	refValue: string;
	index: number;
	onMove: (from: number, to: number) => void;
	onRemove: (index: number) => void;
}) {
	const preview = useResolvedAsset(refValue);
	return (
		<li className={classes.MediaListItem}>
			<div className={classes.Thumb}>
				{preview ? <img src={preview} alt="" /> : <span>不可用</span>}
			</div>
			<span className={classes.MediaListName} title={refValue}>
				{refValue.startsWith("bgasset://") ? "本地素材" : refValue}
			</span>
			<Button type="button" click={() => onMove(index, index - 1)}>
				上移
			</Button>
			<Button type="button" click={() => onMove(index, index + 1)}>
				下移
			</Button>
			<Button type="button" click={() => onRemove(index)}>
				移除
			</Button>
		</li>
	);
}

function MediaListControl({
	field,
	value,
	commit,
	onError,
}: {
	field: BackgroundMediaListField;
	value: Array<string>;
	commit: Commit;
	onError: (message: string) => void;
}) {
	const [url, setUrl] = useState("");
	const fileRef = useRef<HTMLInputElement>(null);
	const max = field.maxItems ?? 20;

	const saveList = async (next: Array<string>): Promise<boolean> => commit({ [field.key]: next });

	const addUrl = async () => {
		const trimmed = url.trim();
		if (!trimmed) {
			return;
		}
		if (value.length >= max) {
			onError(`最多添加 ${max} 张壁纸`);
			return;
		}
		const ok = await saveList([...value, trimmed]);
		if (ok) {
			setUrl("");
		}
	};

	const addFiles = async (event: ChangeEvent<HTMLInputElement>) => {
		const files = Array.from(event.target.files ?? []);
		event.target.value = "";
		if (!files.length) {
			return;
		}
		if (value.length + files.length > max) {
			onError(`最多添加 ${max} 张壁纸`);
			return;
		}
		const importedIds: Array<string> = [];
		const refs: Array<string> = [];
		try {
			for (const file of files) {
				const imported = await backgroundController.assets.import(file);
				importedIds.push(imported.meta.id);
				if (imported.meta.kind !== "image") {
					throw new Error("请选择图片文件");
				}
				refs.push(imported.ref);
			}
			const ok = await saveList([...value, ...refs]);
			if (!ok) {
				throw new Error("保存壁纸列表失败");
			}
		} catch (error) {
			for (const id of importedIds) {
				await backgroundController.assets.remove(id).catch(() => undefined);
			}
			onError(error instanceof Error ? error.message : "上传失败");
		}
	};

	const move = async (from: number, to: number) => {
		if (to < 0 || to >= value.length) {
			return;
		}
		const next = [...value];
		const [item] = next.splice(from, 1);
		next.splice(to, 0, item);
		await saveList(next);
	};

	const removeAt = async (index: number) => {
		const next = value.filter((_, i) => i !== index);
		await saveList(next);
	};

	return (
		<div className={classes.MediaList}>
			<div className={classes.InlineRow}>
				<input
					id={`bg-${field.key}`}
					name={field.key}
					type="text"
					value={url}
					placeholder="粘贴图片地址后点击添加"
					onChange={(event) => setUrl(event.target.value)}
					onKeyDown={(event) => {
						if (event.key === "Enter") {
							event.preventDefault();
							void addUrl();
						}
					}}
				/>
				<Button type="button" click={() => void addUrl()}>
					添加地址
				</Button>
				<Button type="button" click={() => fileRef.current?.click()} disabled={value.length >= max}>
					上传图片
				</Button>
				<input
					ref={fileRef}
					type="file"
					accept={IMAGE_ACCEPT}
					multiple
					style={{ display: "none" }}
					onChange={(event) => void addFiles(event)}
				/>
			</div>
			<span className={classes.Hint}>
				已添加 {value.length} / {max} 张；可使用“上移 / 下移”调整顺序
			</span>
			{value.length > 0 ? (
				<ul className={classes.MediaListItems}>
					{value.map((item, index) => (
						<MediaListRow
							key={`${item}-${index}`}
							refValue={item}
							index={index}
							onMove={(from, to) => void move(from, to)}
							onRemove={(target) => void removeAt(target)}
						/>
					))}
				</ul>
			) : (
				<div className={classes.PreviewEmpty}>尚未添加壁纸</div>
			)}
		</div>
	);
}

export function BackgroundField({
	field,
	value,
	providerId,
	onError,
}: {
	field: BackgroundSettingField;
	value: unknown;
	providerId: string;
	onError: (message: string) => void;
}): JSX.Element {
	const commit: Commit = async (patch) => {
		try {
			await backgroundController.updateConfig(providerId, patch);
			return true;
		} catch (error) {
			onError(error instanceof Error ? error.message : "保存背景设置失败");
			return false;
		}
	};
	const id = `bg-${field.key}`;

	let control: JSX.Element;
	switch (field.type) {
		case "text":
		case "textarea":
			control = <TextControl field={field} value={String(value ?? "")} commit={commit} />;
			break;
		case "number":
			control = (
				<NumberControl
					field={field}
					value={typeof value === "number" ? value : field.defaultValue}
					commit={commit}
				/>
			);
			break;
		case "boolean":
			control = <BooleanControl field={field} value={value === true} commit={commit} />;
			break;
		case "select":
			control = (
				<SelectControl
					field={field}
					value={typeof value === "string" ? value : field.defaultValue}
					commit={commit}
				/>
			);
			break;
		case "color":
			control = (
				<ColorControl
					field={field}
					value={typeof value === "string" ? value : field.defaultValue}
					commit={commit}
				/>
			);
			break;
		case "media":
			control = (
				<MediaControl
					field={field}
					value={typeof value === "string" ? value : ""}
					commit={commit}
					onError={onError}
				/>
			);
			break;
		case "mediaList":
			control = (
				<MediaListControl
					field={field}
					value={Array.isArray(value) ? value.map(String) : []}
					commit={commit}
					onError={onError}
				/>
			);
			break;
	}

	return (
		<InputGroup>
			<label htmlFor={id}>{field.label}</label>
			{field.description && <span className={classes.Description}>{field.description}</span>}
			{control}
		</InputGroup>
	);
}
