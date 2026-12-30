import { Fragment, useCallback, useEffect, useRef, useState } from "react";

// Redux
import { useDispatch } from "../../../store/hooks";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../../store";

// UI
import { Button, SettingsHeadline, InputGroup, Message } from "../../UI";

// Libs
import { repository } from "../../../libs/repository";
import type { ConflictRecord } from "../../../libs/repository";
import { syncEngine } from "../../../libs/syncEngine";
import type { SyncStatus } from "../../../libs/syncEngine";

function downloadJSON(filename: string, text: string): void {
	const blob = new Blob([text], { type: "application/json" });
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const CONFLICT_REASON_LABELS: Record<string, string> = {
	"conflict-local-older": "同步冲突：本地版本较旧（已备份）",
	"conflict-remote-older": "同步冲突：云端版本较旧（已备份）",
	"before-restore-cloud": "从云端恢复前的本地备份",
	"before-restore-prev": "恢复上一版本前的本地备份",
	"before-import": "导入备份前的本地备份",
	"schema-mismatch": "云端数据结构版本不兼容",
};

function formatConflictReason(reason: string): string {
	if (CONFLICT_REASON_LABELS[reason]) {
		return CONFLICT_REASON_LABELS[reason];
	}
	if (reason.startsWith("migration-failed")) {
		return `本地数据迁移失败：${reason.replace("migration-failed: ", "")}`;
	}
	return reason;
}

export const SyncSettings = (): JSX.Element => {
	const dispatch = useDispatch();
	const { createNotification } = bindActionCreators(actionCreators, dispatch);

	const [status, setStatus] = useState<SyncStatus>(syncEngine.getStatus());
	const [busy, setBusy] = useState(false);
	const [conflicts, setConflicts] = useState<Array<ConflictRecord>>([]);
	const [hasPrev, setHasPrev] = useState(false);
	const fileInputRef = useRef<HTMLInputElement>(null);

	const refreshConflicts = useCallback(async () => {
		try {
			setConflicts(await repository.listConflicts());
		} catch (error) {
			console.error(error);
		}
	}, []);

	const refreshPrev = useCallback(async () => {
		try {
			setHasPrev(await syncEngine.checkPreviousExists());
		} catch {
			setHasPrev(false);
		}
	}, []);

	useEffect(() => {
		const unsubscribe = syncEngine.subscribe((next) => setStatus(next));
		void refreshConflicts();
		void refreshPrev();
		return unsubscribe;
	}, [refreshConflicts, refreshPrev]);

	const run = async (fn: () => Promise<void>) => {
		if (busy) {
			return;
		}
		setBusy(true);
		try {
			await fn();
		} finally {
			setBusy(false);
			await refreshConflicts();
			await refreshPrev();
		}
	};

	const handleSyncNow = () =>
		run(async () => {
			await syncEngine.syncNow();
		});

	const handleAutoSync = async () => {
		await syncEngine.setAutoSync(!status.autoSync);
		await refreshPrev();
	};

	const handleRestoreCloud = () => {
		if (!window.confirm("确定用云端最新快照替换本地数据吗？当前本地数据会先保存到冲突备份。")) {
			return;
		}
		void run(async () => {
			const result = await syncEngine.restoreFromCloud();
			if (!result.ok) {
				createNotification({
					title: "错误",
					message: `恢复失败：${result.code ?? "未知错误"}`,
				});
			}
		});
	};

	const handleRestorePrev = () => {
		if (!window.confirm("确定恢复云端上一版本吗？当前本地数据会先保存到冲突备份。")) {
			return;
		}
		void run(async () => {
			const result = await syncEngine.restorePrevious();
			if (!result.ok) {
				createNotification({
					title: "错误",
					message:
						result.code === "NO_PREVIOUS_VERSION"
							? "暂无上一版本"
							: `恢复失败：${result.code ?? "未知错误"}`,
				});
			}
		});
	};

	const handleUploadOverwrite = () => {
		if (!window.confirm("确定用本地数据覆盖云端快照吗？上一个云端版本仍会保留为历史版本。")) {
			return;
		}
		void run(async () => {
			await syncEngine.uploadOverwrite();
		});
	};

	const handleExport = () =>
		run(async () => {
			const text = await syncEngine.exportBackupJSON();
			const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
			downloadJSON(`flame-backup-${stamp}.json`, text);
		});

	const handleImportFile = (file: File | null) => {
		if (!file) {
			return;
		}
		void run(async () => {
			const text = await file.text();
			const result = await syncEngine.importBackupJSON(text);
			if (result.ok) {
				createNotification({
					title: "成功",
					message:
						result.migratedFrom !== undefined && result.migratedFrom < 1
							? `备份导入成功（已从数据结构 v${result.migratedFrom} 迁移）。`
							: "备份导入成功。",
				});
			} else {
				createNotification({
					title: "错误",
					message: `导入失败：${result.message ?? result.code ?? "未知错误"}`,
				});
			}
		});
	};

	const handleDownloadConflict = (record: ConflictRecord) => {
		downloadJSON(
			`flame-conflict-${record.createdAt.replaceAll(/[:.]/g, "-")}.json`,
			JSON.stringify(record.snapshot, null, 2),
		);
	};

	const handleDeleteConflict = (id: string) => {
		if (!window.confirm("确定删除这条冲突备份吗？")) {
			return;
		}
		void run(async () => {
			await repository.deleteConflict(id);
		});
	};

	return (
		<Fragment>
			<SettingsHeadline text="同步设置" />

			<p style={{ marginBottom: "12px", color: "var(--color-primary)" }}>
				状态：{status.online ? "在线" : "离线"} · {status.syncing ? "同步中…" : "空闲"} · 本地版本号{" "}
				{status.revision}
				{status.dirty ? " · 有未同步的更改" : ""}
				{status.lastSyncedAt ? ` · 上次同步 ${new Date(status.lastSyncedAt).toLocaleString()}` : ""}
				{status.lastError
					? ` · 最近错误：${
							status.lastError === "offline"
								? "离线"
								: status.lastError === "auth"
									? "登录状态失效"
									: status.lastError
						}`
					: ""}
			</p>

			<InputGroup>
				<label htmlFor="autoSync">自动同步</label>
				<select
					id="autoSync"
					name="autoSync"
					value={status.autoSync ? 1 : 0}
					onChange={() => {
						void handleAutoSync();
					}}
				>
					<option value={1}>开启</option>
					<option value={0}>关闭（仅手动同步）</option>
				</select>
				<span>
					关闭后，本地修改仍会保存在 IndexedDB 中，只有点击“立即同步”或“上传到云端”时才会同步。
				</span>
			</InputGroup>

			{!status.tokenPresent && <Message>请先在“应用与登录”页登录，才能启用云端同步。</Message>}

			<div style={{ display: "flex", flexWrap: "wrap", gap: "10px", margin: "15px 0" }}>
				<Button type="button" click={() => void handleSyncNow()}>
					立即同步
				</Button>
				<Button type="button" click={() => void handleRestoreCloud()}>
					从云端恢复
				</Button>
				<Button
					type="button"
					click={() => {
						if (!hasPrev) {
							createNotification({
								title: "提示",
								message: "暂无上一版本",
							});
							return;
						}
						void handleRestorePrev();
					}}
				>
					{hasPrev ? "恢复上一版本" : "暂无上一版本"}
				</Button>
				<Button type="button" click={() => void handleUploadOverwrite()}>
					上传到云端
				</Button>
				<Button type="button" click={() => void handleExport()}>
					导出备份 JSON
				</Button>
				<Button type="button" click={() => fileInputRef.current?.click()}>
					导入备份 JSON
				</Button>
				<input
					ref={fileInputRef}
					type="file"
					accept=".json,application/json"
					style={{ display: "none" }}
					onChange={(e) => {
						const file = e.target.files?.[0] ?? null;
						handleImportFile(file);
						e.target.value = "";
					}}
				/>
			</div>

			<SettingsHeadline text="冲突备份" />
			{conflicts.length === 0 ? (
				<p style={{ color: "var(--color-primary)", marginBottom: "20px" }}>
					暂无冲突备份。发生冲突的版本会自动保存在这里，不会被静默丢弃。
				</p>
			) : (
				<div style={{ marginBottom: "20px" }}>
					{conflicts.map((record) => (
						<div
							key={record.id}
							style={{
								display: "flex",
								alignItems: "center",
								justifyContent: "space-between",
								gap: "10px",
								padding: "6px 0",
								color: "var(--color-primary)",
							}}
						>
							<span>
								{new Date(record.createdAt).toLocaleString()} —{" "}
								{formatConflictReason(record.reason)}
							</span>
							<span style={{ display: "flex", gap: "8px" }}>
								<Button type="button" click={() => handleDownloadConflict(record)}>
									下载
								</Button>
								<Button type="button" click={() => handleDeleteConflict(record.id)}>
									删除
								</Button>
							</span>
						</div>
					))}
				</div>
			)}
		</Fragment>
	);
};
