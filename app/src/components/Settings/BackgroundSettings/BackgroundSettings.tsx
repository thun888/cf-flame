import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../../store";
import { Button, InputGroup, Message, SettingsHeadline } from "../../UI";
import { useBackground } from "../../../backgrounds/hooks";
import { coerceProviderConfig } from "../../../backgrounds/config";
import { getBackgroundProvider } from "../../../backgrounds/registry";
import type { BackgroundOverlayConfig } from "../../../backgrounds/contract";
import { BackgroundField } from "./BackgroundFields";
import classes from "./BackgroundSettings.module.css";

function describeRuntime(runtime: ReturnType<typeof useBackground>["state"]["runtime"]): string {
	switch (runtime.status) {
		case "disabled":
			return "已关闭";
		case "loading":
			return "加载中…";
		case "error":
			return `加载失败：${runtime.message}`;
		case "ready": {
			const status = runtime.runtime;
			if (!status) {
				return "已就绪";
			}
			if (status.error) {
				return `已就绪（${status.error}）`;
			}
			if (!status.ready) {
				return status.detail ?? "准备素材中";
			}
			return status.detail ? `已就绪（${status.detail}）` : "已就绪";
		}
	}
}

export const BackgroundSettings = (): JSX.Element => {
	const { state, controller } = useBackground();
	const dispatch = useDispatch();
	const { createNotification } = bindActionCreators(actionCreators, dispatch);

	const config = state.config;
	const provider = getBackgroundProvider(config.providerId);
	const providerConfig = provider
		? coerceProviderConfig(provider, config.providers[provider.meta.id])
		: {};
	const visibleFields = provider
		? provider.settings.filter((field) =>
				field.visibleWhen ? field.visibleWhen(providerConfig) : true,
			)
		: [];

	const [overlayDraft, setOverlayDraft] = useState<BackgroundOverlayConfig>(config.overlay);
	useEffect(() => {
		setOverlayDraft(config.overlay);
	}, [config.overlay.dim, config.overlay.blur, config.overlay.saturate]);

	const overlayTimer = useRef<number | null>(null);
	const pendingOverlay = useRef<Partial<BackgroundOverlayConfig>>({});
	useEffect(
		() => () => {
			if (overlayTimer.current !== null) {
				window.clearTimeout(overlayTimer.current);
			}
		},
		[],
	);

	const notifyError = (message: string) => {
		createNotification({ title: "错误", message });
	};

	const runControllerAction = async (action: () => Promise<void>) => {
		try {
			await action();
		} catch (error) {
			notifyError(error instanceof Error ? error.message : "保存背景设置失败");
		}
	};

	const scheduleOverlay = (key: keyof BackgroundOverlayConfig, value: number) => {
		setOverlayDraft((previous) => ({ ...previous, [key]: value }));
		pendingOverlay.current = { ...pendingOverlay.current, [key]: value };
		if (overlayTimer.current !== null) {
			window.clearTimeout(overlayTimer.current);
		}
		overlayTimer.current = window.setTimeout(() => {
			overlayTimer.current = null;
			const patch = pendingOverlay.current;
			pendingOverlay.current = {};
			if (Object.keys(patch).length) {
				void runControllerAction(() => controller.updateGlobalConfig({ overlay: patch }));
			}
		}, 200);
	};

	const overlayRows: Array<{
		key: keyof BackgroundOverlayConfig;
		label: string;
		min: number;
		max: number;
		step: number;
		format: (value: number) => string;
	}> = [
		{
			key: "dim",
			label: "压暗",
			min: 0,
			max: 0.9,
			step: 0.05,
			format: (v) => `${Math.round(v * 100)}%`,
		},
		{ key: "blur", label: "模糊", min: 0, max: 40, step: 1, format: (v) => `${v}px` },
		{ key: "saturate", label: "饱和度", min: 0, max: 200, step: 5, format: (v) => `${v}%` },
	];

	return (
		<>
			<SettingsHeadline text="背景" />
			<InputGroup>
				<label htmlFor="bg-enabled">全局背景</label>
				<select
					id="bg-enabled"
					value={config.enabled ? 1 : 0}
					onChange={(event) =>
						void runControllerAction(() => controller.setEnabled(event.target.value === "1"))
					}
				>
					<option value={1}>开启</option>
					<option value={0}>关闭</option>
				</select>
				<span>全局生效于首页、应用、书签与设置页面；设置会自动保存并同步。</span>
			</InputGroup>

			<InputGroup>
				<label htmlFor="bg-provider">背景类型</label>
				<select
					id="bg-provider"
					value={config.providerId}
					onChange={(event) =>
						void runControllerAction(() => controller.setProvider(event.target.value))
					}
				>
					{state.providers.map((item) => (
						<option key={item.id} value={item.id}>
							{item.name}
						</option>
					))}
				</select>
				{provider?.meta.description && <span>{provider.meta.description}</span>}
			</InputGroup>

			{provider ? (
				<>
					<SettingsHeadline text="背景参数" />
					{visibleFields.length ? (
						visibleFields.map((field) => (
							<BackgroundField
								key={`${provider.meta.id}-${field.key}`}
								field={field}
								value={providerConfig[field.key]}
								providerId={provider.meta.id}
								onError={notifyError}
							/>
						))
					) : (
						<Message isPrimary={false}>该背景类型没有可调参数</Message>
					)}
				</>
			) : (
				<Message isPrimary={false}>
					未找到背景类型「{config.providerId}」，请选择其他背景类型。
				</Message>
			)}

			<SettingsHeadline text="可读性调节" />
			{overlayRows.map((row) => (
				<InputGroup key={row.key}>
					<label htmlFor={`bg-overlay-${row.key}`}>{row.label}</label>
					<div className={classes.SliderRow}>
						<input
							id={`bg-overlay-${row.key}`}
							type="range"
							min={row.min}
							max={row.max}
							step={row.step}
							value={overlayDraft[row.key]}
							onChange={(event) => scheduleOverlay(row.key, Number(event.target.value))}
						/>
						<span className={classes.SliderValue}>{row.format(overlayDraft[row.key])}</span>
					</div>
				</InputGroup>
			))}

			<SettingsHeadline text="运行状态" />
			<div className={classes.StatusRow}>
				<span>{describeRuntime(state.runtime)}</span>
				<Button
					type="button"
					click={() => {
						void controller.reload();
					}}
				>
					重新加载
				</Button>
			</div>
		</>
	);
};
