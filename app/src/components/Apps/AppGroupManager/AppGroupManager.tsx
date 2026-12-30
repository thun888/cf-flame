import { useState } from "react";
import type { FormEvent } from "react";
import { useSelector } from "react-redux";
import { bindActionCreators } from "redux";
import type { State } from "../../../store/reducers";
import { useDispatch } from "../../../store/hooks";
import { actionCreators } from "../../../store";
import type { AppGroup } from "../../../interfaces";
import { Button, Icon } from "../../UI";
import classes from "./AppGroupManager.module.css";

interface Props {
	modalHandler: () => void;
}

export const AppGroupManager = ({ modalHandler }: Props): JSX.Element => {
	const dispatch = useDispatch();
	const { addAppGroup, updateAppGroup, deleteAppGroup, reorderAppGroups, createNotification } =
		bindActionCreators(actionCreators, dispatch);
	const { groups, apps } = useSelector((state: State) => state.apps);

	const [name, setName] = useState("");
	const [editingId, setEditingId] = useState<string | null>(null);
	const [editingName, setEditingName] = useState("");

	const sortedGroups = [...groups].sort(
		(a, b) => (a.orderId ?? 0) - (b.orderId ?? 0) || a.name.localeCompare(b.name, "zh-Hans-CN"),
	);

	const notifyError = (message: string) => {
		createNotification({ title: "错误", message });
	};

	const nameExists = (value: string, exceptId?: string): boolean =>
		groups.some(
			(group) =>
				group.id !== exceptId && group.name.trim().toLowerCase() === value.trim().toLowerCase(),
		);

	const handleAdd = (event: FormEvent) => {
		event.preventDefault();
		const trimmed = name.trim();
		if (!trimmed) {
			notifyError("请填写分组名称");
			return;
		}
		if (nameExists(trimmed)) {
			notifyError("已存在同名分组");
			return;
		}
		addAppGroup(trimmed);
		setName("");
	};

	const startEdit = (group: AppGroup) => {
		setEditingId(group.id);
		setEditingName(group.name);
	};

	const handleUpdate = (event: FormEvent) => {
		event.preventDefault();
		if (!editingId) {
			return;
		}
		const trimmed = editingName.trim();
		if (!trimmed) {
			notifyError("请填写分组名称");
			return;
		}
		if (nameExists(trimmed, editingId)) {
			notifyError("已存在同名分组");
			return;
		}
		updateAppGroup(editingId, trimmed);
		setEditingId(null);
		setEditingName("");
	};

	const handleDelete = (group: AppGroup) => {
		const count = apps.filter((app) => app.groupId === group.id).length;
		const message =
			count > 0
				? `确定删除分组“${group.name}”吗？组内 ${count} 个应用将移到未分组，不会被删除。`
				: `确定删除分组“${group.name}”吗？`;
		if (window.confirm(message)) {
			deleteAppGroup(group.id);
		}
	};

	const move = (index: number, offset: number) => {
		const target = index + offset;
		if (target < 0 || target >= sortedGroups.length) {
			return;
		}
		const next = [...sortedGroups];
		const current = next[index];
		const swap = next[target];
		next[index] = swap;
		next[target] = current;
		reorderAppGroups(next);
	};

	return (
		<div className={classes.ModalPanel}>
			<div className={classes.CloseButton} onClick={modalHandler}>
				<Icon icon="mdiClose" />
			</div>
			<h2 className={classes.Title}>应用分组</h2>
			<p className={classes.Description}>
				在添加或编辑应用时选择所属分组；分组顺序决定应用页的展示顺序。删除分组不会删除应用，组内应用会移到未分组。
			</p>

			<form className={classes.AddRow} onSubmit={handleAdd}>
				<input
					id="new-app-group-name"
					name="new-app-group-name"
					type="text"
					maxLength={100}
					placeholder="新分组名称，例如：自托管"
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
				<Button type="submit">添加分组</Button>
			</form>

			{sortedGroups.length === 0 ? (
				<p className={classes.Empty}>还没有分组。输入名称后点击“添加分组”创建第一个分组。</p>
			) : (
				<ul className={classes.GroupList}>
					{sortedGroups.map((group, index) => {
						const count = apps.filter((app) => app.groupId === group.id).length;
						return (
							<li key={group.id} className={classes.GroupRow}>
								{editingId === group.id ? (
									<form className={classes.EditForm} onSubmit={handleUpdate}>
										<input
											id="edit-app-group-name"
											type="text"
											maxLength={100}
											value={editingName}
											autoFocus
											onChange={(event) => setEditingName(event.target.value)}
										/>
										<Button type="submit">保存</Button>
										<Button
											type="button"
											click={() => {
												setEditingId(null);
												setEditingName("");
											}}
										>
											取消
										</Button>
									</form>
								) : (
									<>
										<div className={classes.GroupInfo}>
											<strong>{group.name}</strong>
											<span>{count} 个应用</span>
										</div>
										<div className={classes.GroupActions}>
											<Button type="button" disabled={index === 0} click={() => move(index, -1)}>
												上移
											</Button>
											<Button
												type="button"
												disabled={index === sortedGroups.length - 1}
												click={() => move(index, 1)}
											>
												下移
											</Button>
											<Button type="button" click={() => startEdit(group)}>
												重命名
											</Button>
											<Button type="button" click={() => handleDelete(group)}>
												删除
											</Button>
										</div>
									</>
								)}
							</li>
						);
					})}
				</ul>
			)}
		</div>
	);
};
