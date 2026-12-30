import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

// Redux
import { useDispatch, useSelector } from "react-redux";
import type { State } from "../../store/reducers";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../store";

// Typescript
import type { Category, Bookmark } from "../../interfaces";

// CSS
import classes from "./Bookmarks.module.css";

// UI
import { Container, Headline, ActionButton, Spinner, Modal, Message } from "../UI";

// Components
import { BookmarkGrid } from "./BookmarkGrid/BookmarkGrid";
import { Form } from "./Form/Form";
import { Table } from "./Table/Table";

interface Props {
	searching: boolean;
}

export enum ContentType {
	category,
	bookmark,
}

export const Bookmarks = (props: Props): JSX.Element => {
	// Get Redux state
	const {
		bookmarks: { loading, categories, categoryInEdit },
	} = useSelector((state: State) => state);

	// Get Redux action creators
	const dispatch = useDispatch();
	const { getCategories, setEditCategory, setEditBookmark } = bindActionCreators(
		actionCreators,
		dispatch,
	);

	// Load categories if array is empty
	useEffect(() => {
		if (!categories.length) {
			getCategories();
		}
	}, []);

	// Form
	const [modalIsOpen, setModalIsOpen] = useState(false);
	const [formContentType, setFormContentType] = useState(ContentType.category);
	const [isInUpdate, setIsInUpdate] = useState(false);

	// Table
	const [showTable, setShowTable] = useState(false);
	const [tableContentType, setTableContentType] = useState(ContentType.category);

	useEffect(() => {
		if (categoryInEdit && !modalIsOpen) {
			setTableContentType(ContentType.bookmark);
			setShowTable(true);
		}
	}, [categoryInEdit]);

	useEffect(() => {
		setShowTable(false);
		setEditCategory(null);
	}, []);

	// Form actions
	const toggleModal = (): void => {
		setModalIsOpen(!modalIsOpen);
	};

	const openFormForAdding = (contentType: ContentType) => {
		setFormContentType(contentType);
		setIsInUpdate(false);
		toggleModal();
	};

	const openFormForUpdating = (data: Category | Bookmark): void => {
		setIsInUpdate(true);

		const instanceOfCategory = (object: any): object is Category => {
			return "bookmarks" in object;
		};

		if (instanceOfCategory(data)) {
			setFormContentType(ContentType.category);
			setEditCategory(data);
		} else {
			setFormContentType(ContentType.bookmark);
			setEditBookmark(data);
		}

		toggleModal();
	};

	// Table actions
	const showTableForEditing = (contentType: ContentType) => {
		// We're in the edit mode and the same button was clicked - go back to list
		if (showTable && contentType === tableContentType) {
			setEditCategory(null);
			setShowTable(false);
		} else {
			setShowTable(true);
			setTableContentType(contentType);
		}
	};

	const finishEditing = () => {
		setShowTable(false);
		setEditCategory(null);
	};

	return (
		<Container>
			<Modal isOpen={modalIsOpen} setIsOpen={toggleModal}>
				<Form modalHandler={toggleModal} contentType={formContentType} inUpdate={isInUpdate} />
			</Modal>

			<Headline title="全部书签" subtitle={<Link to="/">返回主页</Link>} />

			<div className={classes.ActionsContainer}>
				<ActionButton
					name="添加分类"
					icon="mdiPlusBox"
					handler={() => openFormForAdding(ContentType.category)}
				/>
				<ActionButton
					name="添加书签"
					icon="mdiPlusBox"
					handler={() => openFormForAdding(ContentType.bookmark)}
				/>
				{showTable ? (
					<ActionButton name="完成编辑" icon="mdiPencil" handler={finishEditing} />
				) : (
					<ActionButton
						name="编辑分类"
						icon="mdiPencil"
						handler={() => showTableForEditing(ContentType.category)}
					/>
				)}
			</div>

			{categories.length && !showTable ? (
				<Message isPrimary={false}>点击分类名称即可编辑该分类下的书签</Message>
			) : (
				<></>
			)}

			{loading ? (
				<Spinner />
			) : !showTable ? (
				<BookmarkGrid categories={categories} searching={props.searching} />
			) : (
				<Table contentType={tableContentType} openFormForUpdating={openFormForUpdating} />
			)}
		</Container>
	);
};
