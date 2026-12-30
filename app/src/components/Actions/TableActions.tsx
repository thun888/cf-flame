import { Icon } from "../UI";
import classes from "./TableActions.module.css";

interface Entity {
	id: string;
	name: string;
	isPinned?: boolean;
}

interface Props {
	entity: Entity;
	deleteHandler: (id: string, name: string) => void;
	updateHandler: (id: string) => void;
	pinHanlder?: (id: string) => void;
	showPin?: boolean;
}

export const TableActions = (props: Props): JSX.Element => {
	const { entity, deleteHandler, updateHandler, pinHanlder, showPin = true } = props;

	const _pinHandler = pinHanlder || function () {};

	return (
		<td className={classes.TableActions}>
			{/* DELETE */}
			<div
				className={classes.TableAction}
				onClick={() => deleteHandler(entity.id, entity.name)}
				tabIndex={0}
			>
				<Icon icon="mdiDelete" />
			</div>

			{/* UPDATE */}
			<div className={classes.TableAction} onClick={() => updateHandler(entity.id)} tabIndex={0}>
				<Icon icon="mdiPencil" />
			</div>

			{/* PIN */}
			{showPin && (
				<div className={classes.TableAction} onClick={() => _pinHandler(entity.id)} tabIndex={0}>
					{entity.isPinned ? (
						<Icon icon="mdiPinOff" color="var(--color-accent)" />
					) : (
						<Icon icon="mdiPin" />
					)}
				</div>
			)}
		</td>
	);
};
