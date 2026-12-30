import { Fragment, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { bindActionCreators } from "redux";
import type { State } from "../../../store/reducers";
import { useDispatch } from "../../../store/hooks";
import { actionCreators } from "../../../store";
import { Button, InputGroup, SettingsHeadline } from "../../UI";
import { buildCurrentDataContext, formatImportSummary } from "../../../libs/aiImport";
import type { ImportMode } from "../../../libs/aiImport";
import { AI_IMPORT_SKILL } from "../../../libs/aiSkill";
import { syncEngine } from "../../../libs/syncEngine";
import classes from "./AiImportSettings.module.css";

const PLACEHOLDER = `在这里粘贴 AI 生成的 JSON，例如：

{
  "format": "flame-import",
  "version": 1,
  "apps": [
    { "name": "Bookstack", "url": "https://bookstack.example.com", "icon": "book-open-outline" }
  ],
  "categories": [
    {
      "name": "开发",
      "bookmarks": [{ "name": "GitHub", "url": "https://github.com", "icon": "github" }]
    }
  ]
}`;

async function copyText(text: string): Promise<boolean> {
	try {
		if (navigator.clipboard?.writeText) {
			await navigator.clipboard.writeText(text);
			return true;
		}
	} catch {
		// fall through to execCommand fallback
	}
	try {
		const area = document.createElement("textarea");
		area.value = text;
		area.setAttribute("readonly", "");
		area.style.position = "fixed";
		area.style.left = "-9999px";
		document.body.append(area);
		area.select();
		const ok = document.execCommand("copy");
		area.remove();
		return ok;
	} catch {
		return false;
	}
}

export const AiImportSettings = (): JSX.Element => {
	const dispatch = useDispatch();
	const { createNotification } = bindActionCreators(actionCreators, dispatch);
	const apps = useSelector((state: State) => state.apps.apps);
	const appGroups = useSelector((state: State) => state.apps.groups);
	const categories = useSelector((state: State) => state.bookmarks.categories);

	const [copied, setCopied] = useState<"skill" | "skillWithData" | null>(null);
	const [mode, setMode] = useState<ImportMode>("merge");
	const [jsonText, setJsonText] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [resultMessage, setResultMessage] = useState<string | null>(null);
	const copyTimer = useRef<number | null>(null);

	useEffect(
		() => () => {
			if (copyTimer.current !== null) {
				window.clearTimeout(copyTimer.current);
			}
		},
		[],
	);

	const buildSkillWithData = (): string =>
		`${AI_IMPORT_SKILL}\n\n## 当前站点已有数据（仅供去重参考，不要重复输出）\n\n\`\`\`json\n${buildCurrentDataContext(apps, categories, appGroups)}\n\`\`\`\n`;

	const handleCopy = async (text: string, kind: "skill" | "skillWithData") => {
		const ok = await copyText(text);
		if (!ok) {
			createNotification({
				title: "错误",
				message: "复制失败，请手动选中文本复制。",
			});
			return;
		}
		setCopied(kind);
		createNotification({
			title: "成功",
			message: kind === "skill" ? "Skill 已复制，可发给 AI 使用。" : "Skill 与当前数据已复制。",
		});
		if (copyTimer.current !== null) {
			window.clearTimeout(copyTimer.current);
		}
		copyTimer.current = window.setTimeout(() => {
			copyTimer.current = null;
			setCopied(null);
		}, 1800);
	};

	const handleImport = async () => {
		if (busy) {
			return;
		}
		const text = jsonText.trim();
		if (!text) {
			setError("请先粘贴 AI 生成的 JSON。");
			return;
		}
		if (
			mode === "replace" &&
			!window.confirm("确定替换现有应用和书签吗？当前数据会先保存到冲突备份。")
		) {
			return;
		}
		setBusy(true);
		setError(null);
		setResultMessage(null);
		try {
			const result = await syncEngine.importDataText(text, mode);
			if (!result.ok) {
				const message = result.message ?? `导入失败：${result.code ?? "未知错误"}`;
				setError(message);
				createNotification({ title: "错误", message });
				return;
			}
			const message = result.summary
				? formatImportSummary(result.summary)
				: result.migratedFrom !== undefined && result.migratedFrom < 1
					? "备份导入成功（已从旧版数据结构迁移）。"
					: "备份导入成功。";
			setResultMessage(message);
			createNotification({ title: "成功", message });
			setJsonText("");
		} catch (caught) {
			const message = caught instanceof Error ? caught.message : "导入失败";
			setError(message);
			createNotification({ title: "错误", message });
		} finally {
			setBusy(false);
		}
	};

	return (
		<Fragment>
			<SettingsHeadline text="AI 批量导入" />
			<p className={classes.Lead}>
				复制下方的 Skill 给任意 AI，让它把书签导出、清单或旧配置整理成 Flame 导入 JSON，再把生成的
				JSON 粘贴到下方导入。只处理应用、分类和书签，不会修改主题、设置或天气凭证；数据先写入本地
				IndexedDB，登录后由前端同步引擎上传云端。
			</p>

			<h3 className={classes.SectionTitle}>1. 复制 Skill 给 AI</h3>
			<div className={classes.SkillCard}>
				<div className={classes.SkillHeader}>
					<div className={classes.SkillMeta}>
						<strong>flame-data-import</strong>
						<span>复制后连同你的需求一起发给 AI，例如「把这些内容整理成 JSON」</span>
					</div>
					<div className={classes.SkillActions}>
						<Button type="button" click={() => void handleCopy(AI_IMPORT_SKILL, "skill")}>
							{copied === "skill" ? "已复制" : "复制 Skill"}
						</Button>
						<Button
							type="button"
							click={() => void handleCopy(buildSkillWithData(), "skillWithData")}
						>
							{copied === "skillWithData" ? "已复制" : "复制 Skill + 当前数据"}
						</Button>
					</div>
				</div>
				<pre className={classes.SkillPreview} id="ai-skill-preview">
					{AI_IMPORT_SKILL}
				</pre>
			</div>

			<h3 className={classes.SectionTitle}>2. 粘贴 AI 生成的 JSON 并导入</h3>
			<InputGroup>
				<label htmlFor="ai-import-mode">导入方式</label>
				<select
					id="ai-import-mode"
					name="ai-import-mode"
					value={mode}
					disabled={busy}
					onChange={(event) => {
						setMode(event.target.value === "replace" ? "replace" : "merge");
						setError(null);
					}}
				>
					<option value="merge">合并到现有数据（按网址去重）</option>
					<option value="replace">替换现有应用与书签（先自动备份）</option>
				</select>
				<span>
					{mode === "replace"
						? "用 JSON 中的内容替换现有应用与书签；主题、设置、搜索引擎不受影响，替换前旧数据会保存到冲突备份。"
						: "保留现有数据，只追加 JSON 中不重复的应用、分类和书签。"}
				</span>
			</InputGroup>
			<InputGroup>
				<label htmlFor="ai-import-json">导入 JSON</label>
				<textarea
					id="ai-import-json"
					name="ai-import-json"
					className={classes.JsonInput}
					value={jsonText}
					placeholder={PLACEHOLDER}
					spellCheck={false}
					disabled={busy}
					onChange={(event) => {
						setJsonText(event.target.value);
						setError(null);
					}}
				/>
			</InputGroup>
			<div className={classes.Actions}>
				<Button type="button" disabled={busy} click={() => void handleImport()}>
					{busy ? "导入中…" : "导入"}
				</Button>
				<Button
					type="button"
					disabled={busy || (!jsonText && !error && !resultMessage)}
					click={() => {
						setJsonText("");
						setError(null);
						setResultMessage(null);
					}}
				>
					清空
				</Button>
			</div>

			{error && (
				<div className={classes.ErrorBox} role="alert">
					{error}
				</div>
			)}
			{resultMessage && (
				<div className={classes.ResultBox} role="status">
					{resultMessage}
				</div>
			)}

			<p className={classes.Hint}>
				支持直接粘贴带说明文字或 Markdown 代码块的 AI 回复；也会自动识别 Flame 备份 JSON
				并按备份导入处理。
			</p>
		</Fragment>
	);
};
