import { Fragment, useState, useEffect } from "react";
import type { DropResult } from "react-beautiful-dnd";
import { DragDropContext, Droppable, Draggable } from "react-beautiful-dnd";
import { Link } from "react-router-dom";

// Redux
import { useDispatch, useSelector } from "react-redux";
import type { State } from "../../../store/reducers";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../../store";

// Typescript
import type { App } from "../../../interfaces";

// Other
import { Message, Table } from "../../UI";
import { TableActions } from "../../Actions/TableActions";

interface Props {
	openFormForUpdating: (app: App) => void;
}

export const AppTable = (props: Props): JSX.Element => {
	const {
		apps: { apps, groups },
		config: { config },
	} = useSelector((state: State) => state);

	const dispatch = useDispatch();
	const { pinApp, deleteApp, reorderApps, createNotification } = bindActionCreators(
		actionCreators,
		dispatch,
	);

	const [localApps, setLocalApps] = useState<Array<App>>([]);

	// Copy apps array
	useEffect(() => {
		setLocalApps([...apps]);
	}, [apps]);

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

		const tmpApps = [...localApps];
		const [movedApp] = tmpApps.splice(result.source.index, 1);
		tmpApps.splice(result.destination.index, 0, movedApp);

		setLocalApps(tmpApps);
		reorderApps(tmpApps);
	};

	// Action handlers
	const deleteAppHandler = (id: string, name: string) => {
		const proceed = window.confirm(`确定要删除 ${name} 吗？`);

		if (proceed) {
			deleteApp(id);
		}
	};

	const updateAppHandler = (id: string) => {
		const app = apps.find((a) => a.id === id) as App;
		props.openFormForUpdating(app);
	};

	const pinAppHandler = (id: string) => {
		const app = apps.find((a) => a.id === id) as App;
		pinApp(app);
	};

	return (
		<Fragment>
			<Message isPrimary={false}>
				{config.useOrdering === "orderId" ? (
					<p>可以拖拽单行来调整应用顺序</p>
				) : (
					<p>
						自定义排序未启用。你可以在<Link to="/settings/general">设置</Link>中开启
					</p>
				)}
			</Message>

			<DragDropContext onDragEnd={dragEndHanlder}>
				<Droppable droppableId="apps">
					{(provided) => (
						<Table headers={["名称", "网址", "图标", "分组", "操作"]} innerRef={provided.innerRef}>
							{localApps.map((app: App, index): JSX.Element => {
								return (
									<Draggable key={app.id} draggableId={app.id.toString()} index={index}>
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
													<td style={{ width: "160px" }}>{app.name}</td>
													<td style={{ width: "180px" }}>{app.url}</td>
													<td style={{ width: "150px" }}>{app.icon}</td>
													<td style={{ width: "110px" }}>
														{groups.find((group) => group.id === app.groupId)?.name ?? "未分组"}
													</td>

													{!snapshot.isDragging && (
														<TableActions
															entity={app}
															deleteHandler={deleteAppHandler}
															updateHandler={updateAppHandler}
															pinHanlder={pinAppHandler}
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
