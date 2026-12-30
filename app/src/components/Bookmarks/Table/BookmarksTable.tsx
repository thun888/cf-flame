import { useState, useEffect, Fragment } from "react";
import type { DropResult } from "react-beautiful-dnd";
import { DragDropContext, Droppable, Draggable } from "react-beautiful-dnd";

// Redux
import { useDispatch, useSelector } from "react-redux";
import type { State } from "../../../store/reducers";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../../store";

// Typescript
import type { Bookmark, Category } from "../../../interfaces";

// UI
import { Message, Table } from "../../UI";
import { TableActions } from "../../Actions/TableActions";
import { bookmarkTemplate } from "../../../utility";

interface Props {
	openFormForUpdating: (data: Category | Bookmark) => void;
}

export const BookmarksTable = ({ openFormForUpdating }: Props): JSX.Element => {
	const {
		bookmarks: { categoryInEdit },
		config: { config },
	} = useSelector((state: State) => state);

	const dispatch = useDispatch();
	const { deleteBookmark, createNotification, reorderBookmarks } = bindActionCreators(
		actionCreators,
		dispatch,
	);

	const [localBookmarks, setLocalBookmarks] = useState<Array<Bookmark>>([]);

	// Copy bookmarks array
	useEffect(() => {
		if (categoryInEdit) {
			setLocalBookmarks([...categoryInEdit.bookmarks]);
		}
	}, [categoryInEdit]);

	// Drag and drop handler
	const dragEndHanlder = (result: DropResult): void => {
		if (config.useOrdering !== "orderId") {
			createNotification({
				title: "错误",
				message: "自定义排序未启用",
			});
			return;
		}

		if (!result.destination) {
			return;
		}

		const tmpBookmarks = [...localBookmarks];
		const [movedBookmark] = tmpBookmarks.splice(result.source.index, 1);
		tmpBookmarks.splice(result.destination.index, 0, movedBookmark);

		setLocalBookmarks(tmpBookmarks);

		const categoryId = categoryInEdit?.id || "";
		reorderBookmarks(tmpBookmarks, categoryId);
	};

	// Action hanlders
	const deleteBookmarkHandler = (id: string, name: string) => {
		const categoryId = categoryInEdit?.id || "";

		const proceed = window.confirm(`确定要删除 ${name} 吗？`);
		if (proceed) {
			deleteBookmark(id, categoryId);
		}
	};

	const updateBookmarkHandler = (id: string) => {
		const bookmark = categoryInEdit?.bookmarks.find((b) => b.id === id) || bookmarkTemplate;

		openFormForUpdating(bookmark);
	};

	return (
		<Fragment>
			{!categoryInEdit ? (
				<Message isPrimary={false}>切换到网格视图，点击要编辑的分类名称</Message>
			) : (
				<Message isPrimary={false}>
					正在编辑分类 <span>{categoryInEdit.name}</span> 中的书签
				</Message>
			)}

			{categoryInEdit && (
				<DragDropContext onDragEnd={dragEndHanlder}>
					<Droppable droppableId="bookmarks">
						{(provided) => (
							<Table headers={["名称", "网址", "图标", "操作"]} innerRef={provided.innerRef}>
								{localBookmarks.map((bookmark, index): JSX.Element => {
									return (
										<Draggable key={bookmark.id} draggableId={bookmark.id.toString()} index={index}>
											{(provided, snapshot) => {
												const style = {
													border: snapshot.isDragging ? "1px solid var(--color-accent)" : "none",
													borderRadius: "4px",
													...provided.draggableProps.style,
												};

												return (
													<tr
														{...provided.draggableProps}
														{...provided.dragHandleProps}
														ref={provided.innerRef}
														style={style}
													>
														<td style={{ width: "200px" }}>{bookmark.name}</td>
														<td style={{ width: "200px" }}>{bookmark.url}</td>
														<td style={{ width: "200px" }}>{bookmark.icon}</td>

														{!snapshot.isDragging && (
															<TableActions
																entity={bookmark}
																deleteHandler={deleteBookmarkHandler}
																updateHandler={updateBookmarkHandler}
																showPin={false}
															/>
														)}
													</tr>
												);
											}}
										</Draggable>
									);
								})}
							</Table>
						)}
					</Droppable>
				</DragDropContext>
			)}
		</Fragment>
	);
};
