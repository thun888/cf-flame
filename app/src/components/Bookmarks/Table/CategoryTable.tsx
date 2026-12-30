import { useState, useEffect, Fragment } from "react";
import type { DropResult } from "react-beautiful-dnd";
import { DragDropContext, Droppable, Draggable } from "react-beautiful-dnd";
import { Link } from "react-router-dom";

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

interface Props {
	openFormForUpdating: (data: Category | Bookmark) => void;
}

export const CategoryTable = ({ openFormForUpdating }: Props): JSX.Element => {
	const {
		config: { config },
		bookmarks: { categories },
	} = useSelector((state: State) => state);

	const dispatch = useDispatch();
	const { pinCategory, deleteCategory, createNotification, reorderCategories } = bindActionCreators(
		actionCreators,
		dispatch,
	);

	const [localCategories, setLocalCategories] = useState<Array<Category>>([]);

	// Copy categories array
	useEffect(() => {
		setLocalCategories([...categories]);
	}, [categories]);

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

		const tmpCategories = [...localCategories];
		const [movedCategory] = tmpCategories.splice(result.source.index, 1);
		tmpCategories.splice(result.destination.index, 0, movedCategory);

		setLocalCategories(tmpCategories);
		reorderCategories(tmpCategories);
	};

	// Action handlers
	const deleteCategoryHandler = (id: string, name: string) => {
		const proceed = window.confirm(`确定要删除 ${name} 吗？该分类下的所有书签也会被删除`);

		if (proceed) {
			deleteCategory(id);
		}
	};

	const updateCategoryHandler = (id: string) => {
		const category = categories.find((c) => c.id === id) as Category;
		openFormForUpdating(category);
	};

	const pinCategoryHandler = (id: string) => {
		const category = categories.find((c) => c.id === id) as Category;
		pinCategory(category);
	};

	return (
		<Fragment>
			<Message isPrimary={false}>
				{config.useOrdering === "orderId" ? (
					<p>可以拖拽单行来调整分类顺序</p>
				) : (
					<p>
						自定义排序未启用。你可以在<Link to="/settings/general">设置</Link>中开启
					</p>
				)}
			</Message>

			<DragDropContext onDragEnd={dragEndHanlder}>
				<Droppable droppableId="categories">
					{(provided) => (
						<Table headers={["名称", "操作"]} innerRef={provided.innerRef}>
							{localCategories.map((category, index): JSX.Element => {
								return (
									<Draggable key={category.id} draggableId={category.id.toString()} index={index}>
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
													<td style={{ width: "300px" }}>{category.name}</td>

													{!snapshot.isDragging && (
														<TableActions
															entity={category}
															deleteHandler={deleteCategoryHandler}
															updateHandler={updateCategoryHandler}
															pinHanlder={pinCategoryHandler}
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
		</Fragment>
	);
};
