import type { ChangeEvent, FormEvent } from "react";
import { useState, useEffect } from "react";

// Redux
import { useDispatch, useSelector } from "react-redux";
import type { State } from "../../../store/reducers";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../../store";

// Typescript
import type { Bookmark, Category, NewBookmark } from "../../../interfaces";

// UI
import { ModalForm, InputGroup, Button } from "../../UI";

// CSS
import classes from "./Form.module.css";

// Utils
import { inputHandler, newBookmarkTemplate } from "../../../utility";

interface Props {
	modalHandler: () => void;
	bookmark?: Bookmark;
}

export const BookmarksForm = ({ bookmark, modalHandler }: Props): JSX.Element => {
	const { categories } = useSelector((state: State) => state.bookmarks);

	const dispatch = useDispatch();
	const { addBookmark, updateBookmark, createNotification } = bindActionCreators(
		actionCreators,
		dispatch,
	);

	const [useCustomIcon, toggleUseCustomIcon] = useState<boolean>(false);
	const [customIcon, setCustomIcon] = useState<File | null>(null);

	const [formData, setFormData] = useState<NewBookmark>(newBookmarkTemplate);

	// Load bookmark data if provided for editing
	useEffect(() => {
		if (bookmark) {
			setFormData({ ...bookmark });
		} else {
			setFormData(newBookmarkTemplate);
		}
	}, [bookmark]);

	const inputChangeHandler = (
		e: ChangeEvent<HTMLInputElement | HTMLSelectElement>,
		options?: { isNumber?: boolean; isBool?: boolean },
	) => {
		inputHandler<NewBookmark>({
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

	// Bookmarks form handler
	const formSubmitHandler = (e: FormEvent): void => {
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
			data.append("url", formData.url);
			data.append("categoryId", `${formData.categoryId}`);
			data.append("isPublic", `${formData.isPublic ? 1 : 0}`);

			return data;
		};

		const checkCategory = (): boolean => {
			if (!formData.categoryId) {
				createNotification({
					title: "错误",
					message: "请选择分类",
				});

				return false;
			}

			return true;
		};

		if (!bookmark) {
			// add new bookmark
			if (!checkCategory()) {
				return;
			}

			if (!formData.categoryId) {
				createNotification({
					title: "错误",
					message: "请选择分类",
				});
				return;
			}

			if (customIcon) {
				const data = createFormData();
				addBookmark(data);
			} else {
				addBookmark(formData);
			}

			setFormData({
				...newBookmarkTemplate,
				categoryId: formData.categoryId,
				isPublic: formData.isPublic,
			});
		} else {
			// update
			if (!checkCategory()) {
				return;
			}

			if (customIcon) {
				const data = createFormData();
				updateBookmark(bookmark.id, data, {
					prev: bookmark.categoryId,
					curr: formData.categoryId,
				});
			} else {
				updateBookmark(bookmark.id, formData, {
					prev: bookmark.categoryId,
					curr: formData.categoryId,
				});
			}

			modalHandler();
		}

		setFormData({ ...newBookmarkTemplate, categoryId: formData.categoryId });
		setCustomIcon(null);
	};

	return (
		<ModalForm modalHandler={modalHandler} formHandler={formSubmitHandler}>
			{/* NAME */}
			<InputGroup>
				<label htmlFor="name">书签名称</label>
				<input
					type="text"
					name="name"
					id="name"
					placeholder="Reddit"
					required
					value={formData.name}
					onChange={(e) => inputChangeHandler(e)}
				/>
			</InputGroup>

			{/* URL */}
			<InputGroup>
				<label htmlFor="url">书签网址</label>
				<input
					type="text"
					name="url"
					id="url"
					placeholder="reddit.com"
					required
					value={formData.url}
					onChange={(e) => inputChangeHandler(e)}
				/>
			</InputGroup>

			{/* CATEGORY */}
			<InputGroup>
				<label htmlFor="categoryId">所属分类</label>
				<select
					name="categoryId"
					id="categoryId"
					required
					onChange={(e) => inputChangeHandler(e)}
					value={formData.categoryId}
				>
					<option value={""}>请选择分类</option>
					{categories.map((category: Category): JSX.Element => {
						return (
							<option key={category.id} value={category.id}>
								{category.name}
							</option>
						);
					})}
				</select>
			</InputGroup>

			{/* ICON */}
			{!useCustomIcon ? (
				// mdi
				<InputGroup>
					<label htmlFor="icon">书签图标（可选）</label>
					<input
						type="text"
						name="icon"
						id="icon"
						placeholder="book-open-outline"
						value={formData.icon}
						onChange={(e) => inputChangeHandler(e)}
					/>
					<span>
						使用 MDI 图标名称或填写有效 URL。
						<a href="https://materialdesignicons.com/" target="blank">
							{" "}
							点击查看参考
						</a>
					</span>
					<span onClick={() => toggleUseCustomIcon(!useCustomIcon)} className={classes.Switch}>
						切换为上传自定义图标
					</span>
				</InputGroup>
			) : (
				// custom
				<InputGroup>
					<label htmlFor="icon">书签图标（可选）</label>
					<input
						type="file"
						name="icon"
						id="icon"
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

			<Button>{bookmark ? "更新书签" : "添加书签"}</Button>
		</ModalForm>
	);
};
