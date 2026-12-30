import classes from "./Icon.module.css";

import { Icon as MDIcon } from "@mdi/react";
import * as MDIcons from "@mdi/js";

interface Props {
	icon: string;
	color?: string;
}

export const Icon = (props: Props): JSX.Element => {
	const iconMap = MDIcons as unknown as Record<string, string>;
	let iconPath = iconMap[props.icon];

	if (!iconPath) {
		console.log(`Icon ${props.icon} not found`);
		iconPath = iconMap.mdiCancel;
	}

	return (
		<MDIcon
			className={classes.Icon}
			path={iconPath}
			color={props.color ? props.color : "var(--color-primary)"}
		/>
	);
};
