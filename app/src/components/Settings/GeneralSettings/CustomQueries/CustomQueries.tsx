import { Fragment, useState } from "react";

// Redux
import { useDispatch, useSelector } from "react-redux";
import type { State } from "../../../../store/reducers";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../../../store";

// Typescript
import type { Query } from "../../../../interfaces";

// UI
import { Modal, Icon, Button, CompactTable, ActionIcons } from "../../../UI";

// Components
import { QueriesForm } from "./QueriesForm";

export const CustomQueries = (): JSX.Element => {
	const { customQueries, config } = useSelector((state: State) => state.config);

	const dispatch = useDispatch();
	const { deleteQuery, createNotification } = bindActionCreators(actionCreators, dispatch);

	const [modalIsOpen, setModalIsOpen] = useState(false);
	const [editableQuery, setEditableQuery] = useState<Query | null>(null);

	const updateHandler = (query: Query) => {
		setEditableQuery(query);
		setModalIsOpen(true);
	};

	const deleteHandler = (query: Query) => {
		const currentProvider = config.defaultSearchProvider;
		const isCurrent = currentProvider === query.prefix;

		if (isCurrent) {
			createNotification({
				title: "错误",
				message: "无法删除当前正在使用的搜索引擎",
			});
		} else if (window.confirm(`确定要删除这个搜索引擎吗？`)) {
			deleteQuery(query.prefix);
		}
	};

	return (
		<Fragment>
			<Modal isOpen={modalIsOpen} setIsOpen={() => setModalIsOpen(!modalIsOpen)}>
				{editableQuery ? (
					<QueriesForm modalHandler={() => setModalIsOpen(!modalIsOpen)} query={editableQuery} />
				) : (
					<QueriesForm modalHandler={() => setModalIsOpen(!modalIsOpen)} />
				)}
			</Modal>

			<section>
				{customQueries.length ? (
					<CompactTable headers={["名称", "前缀", "操作"]}>
						{customQueries.map((q: Query, idx) => (
							<Fragment key={idx}>
								<span>{q.name}</span>
								<span>{q.prefix}</span>
								<ActionIcons>
									<span onClick={() => updateHandler(q)}>
										<Icon icon="mdiPencil" />
									</span>
									<span onClick={() => deleteHandler(q)}>
										<Icon icon="mdiDelete" />
									</span>
								</ActionIcons>
							</Fragment>
						))}
					</CompactTable>
				) : (
					<></>
				)}

				<Button
					click={() => {
						setEditableQuery(null);
						setModalIsOpen(true);
					}}
				>
					添加搜索引擎
				</Button>
			</section>
		</Fragment>
	);
};
