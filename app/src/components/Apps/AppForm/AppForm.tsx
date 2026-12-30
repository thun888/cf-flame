import type { ChangeEvent, SyntheticEvent } from "react";
import { useState, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import type { NewApp } from "../../../interfaces";

import classes from "./AppForm.module.css";

import { ModalForm, InputGroup, Button } from "../../UI";
import { inputHandler, newAppTemplate } from "../../../utility";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../../store";
import type { State } from "../../../store/reducers";

interface Props {
	modalHandler: () => void;
}

export const AppForm = ({ modalHandler }: Props): JSX.Element => {
	const { appInUpdate, groups } = useSelector((state: State) => state.apps);

	const dispatch = useDispatch();
	const { addApp, updateApp, setEditApp, createNotification } = bindActionCreators(
		actionCreators,
		dispatch,
	);

	const [useCustomIcon, toggleUseCustomIcon] = useState<boolean>(false);
	const [customIcon, setCustomIcon] = useState<File | null>(null);
	const [formData, setFormData] = useState<NewApp>(newAppTemplate);

	useEffect(() => {
		if (appInUpdate) {
			setFormData({
				...appInUpdate,
			});
		} else {
			setFormData(newAppTemplate);
		}
	}, [appInUpdate]);

	const inputChangeHandler = (
		e: ChangeEvent<HTMLInputElement | HTMLSelectElement>,
		options?: { isNumber?: boolean; isBool?: boolean },
	) => {
		inputHandler<NewApp>({
			e,
			options,
			setStateHandler: setFormData,
			state: formData,
		});
	};

	const fileChangeHandler = (e: ChangeEvent<HTMLInputElement>): void => {
		if (e.target.files) {
			setCustomIcon(e.target.files[0]);
		}
	};

	const formSubmitHandler = (e: SyntheticEvent<HTMLFormElement>): void => {
		e.preventDefault();

		for (const field of ["name", "url", "icon"] as const) {
			if (/^ +$/.test(formData[field])) {
				createNotification({
					title: "错误",
					message: `字段不能为空：${field === "name" ? "名称" : field === "url" ? "网址" : "图标"}`,
				});

				return;
			}
		}

		const createFormData = (): FormData => {
			const data = new FormData();

			if (customIcon) {
				data.append("icon", customIcon);
			}

			data.append("name", formData.name);
			data.append("description", formData.description);
			data.append("url", formData.url);
			data.append("groupId", formData.groupId || "");
			data.append("isPublic", `${formData.isPublic ? 1 : 0}`);

			return data;
		};

		if (!appInUpdate) {
			if (customIcon) {
				const data = createFormData();
				addApp(data);
			} else {
				addApp(formData);
			}
		} else {
			if (customIcon) {
				const data = createFormData();
				updateApp(appInUpdate.id, data);
			} else {
				updateApp(appInUpdate.id, formData);
				modalHandler();
			}
		}

		setFormData(newAppTemplate);
		setEditApp(null);
	};

	return (
		<ModalForm modalHandler={modalHandler} formHandler={formSubmitHandler}>
			{/* NAME */}
			<InputGroup>
				<label htmlFor="name">应用名称</label>
				<input
					type="text"
					name="name"
					id="name"
					placeholder="例如 Bookstack"
					required
					value={formData.name}
					onChange={(e) => inputChangeHandler(e)}
				/>
			</InputGroup>

			{/* URL */}
			<InputGroup>
				<label htmlFor="url">应用地址</label>
				<input
					type="text"
					name="url"
					id="url"
					placeholder="bookstack.example.com"
					required
					value={formData.url}
					onChange={(e) => inputChangeHandler(e)}
				/>
			</InputGroup>

			{/* GROUP */}
			<InputGroup>
				<label htmlFor="groupId">所属分组</label>
				<select
					name="groupId"
					id="groupId"
					value={formData.groupId || ""}
					onChange={(e) => inputChangeHandler(e)}
				>
					<option value="">未分组</option>
					{groups.map((group) => (
						<option key={group.id} value={group.id}>
							{group.name}
						</option>
					))}
				</select>
				<span>可在“分组”中管理应用分组</span>
			</InputGroup>

			{/* DESCRIPTION */}
			<InputGroup>
				<label htmlFor="description">应用描述</label>
				<input
					type="text"
					name="description"
					id="description"
					placeholder="我的自托管应用"
					value={formData.description}
					onChange={(e) => inputChangeHandler(e)}
				/>
				<span>可选——未填写描述时将显示应用地址</span>
			</InputGroup>

			{/* ICON */}
			{!useCustomIcon ? (
				// use mdi icon
				<InputGroup>
					<label htmlFor="icon">应用图标</label>
					<input
						type="text"
						name="icon"
						id="icon"
						placeholder="book-open-outline"
						required
						value={formData.icon}
						onChange={(e) => inputChangeHandler(e)}
					/>
					<span>
						使用 MDI 图标名称或填写有效 URL。
						<a href="https://pictogrammers.com/library/mdi/" target="blank">
							{" "}
							点击查看参考
						</a>
					</span>
					<span onClick={() => toggleUseCustomIcon(!useCustomIcon)} className={classes.Switch}>
						切换为上传自定义图标
					</span>
				</InputGroup>
			) : (
				// upload custom icon
				<InputGroup>
					<label htmlFor="icon">应用图标</label>
					<input
						type="file"
						name="icon"
						id="icon"
						required
						onChange={(e) => fileChangeHandler(e)}
						accept=".jpg,.jpeg,.png,.svg,.ico"
					/>
					<span
						onClick={() => {
							setCustomIcon(null);
							toggleUseCustomIcon(!useCustomIcon);
						}}
						className={classes.Switch}
					>
						切换为 MDI 图标
					</span>
				</InputGroup>
			)}

			{!appInUpdate ? <Button>添加新应用</Button> : <Button>更新应用</Button>}
		</ModalForm>
	);
};
