import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

// Redux
import { useDispatch, useSelector } from "react-redux";

// Typescript
import type { App } from "../../interfaces";

// CSS
import classes from "./Apps.module.css";

// UI
import { Headline, Spinner, ActionButton, Modal, Container } from "../UI";

// Subcomponents
import { AppGrid } from "./AppGrid/AppGrid";
import { AppForm } from "./AppForm/AppForm";
import { AppTable } from "./AppTable/AppTable";

// Utils
import type { State } from "../../store/reducers";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../store";

interface Props {
	searching: boolean;
}

export const Apps = (props: Props): JSX.Element => {
	// Get Redux state
	const {
		apps: { apps, loading },
	} = useSelector((state: State) => state);

	// Get Redux action creators
	const dispatch = useDispatch();
	const { getApps, setEditApp } = bindActionCreators(actionCreators, dispatch);

	// Load apps if array is empty
	useEffect(() => {
		if (!apps.length) {
			getApps();
		}
	}, []);

	// Form
	const [modalIsOpen, setModalIsOpen] = useState(false);
	const [showTable, setShowTable] = useState(false);

	// Form actions
	const toggleModal = (): void => {
		setModalIsOpen(!modalIsOpen);
	};

	const toggleEdit = (): void => {
		setShowTable(!showTable);
	};

	const openFormForUpdating = (app: App): void => {
		setEditApp(app);
		setModalIsOpen(true);
	};

	return (
		<Container>
			<Modal isOpen={modalIsOpen} setIsOpen={setModalIsOpen}>
				<AppForm modalHandler={toggleModal} />
			</Modal>

			<Headline title="全部应用" subtitle={<Link to="/">返回主页</Link>} />

			<div className={classes.ActionsContainer}>
				<ActionButton
					name="添加"
					icon="mdiPlusBox"
					handler={() => {
						setEditApp(null);
						toggleModal();
					}}
				/>
				<ActionButton name="编辑" icon="mdiPencil" handler={toggleEdit} />
			</div>

			<div className={classes.Apps}>
				{loading ? (
					<Spinner />
				) : !showTable ? (
					<AppGrid apps={apps} searching={props.searching} />
				) : (
					<AppTable openFormForUpdating={openFormForUpdating} />
				)}
			</div>
		</Container>
	);
};
