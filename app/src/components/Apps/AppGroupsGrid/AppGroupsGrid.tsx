import type { App, AppGroup } from "../../../interfaces";
import { AppGrid } from "../AppGrid/AppGrid";
import classes from "./AppGroupsGrid.module.css";

interface Props {
	apps: Array<App>;
	groups: Array<AppGroup>;
	searching: boolean;
}

export const AppGroupsGrid = ({ apps, groups, searching }: Props): JSX.Element => {
	if (!groups.length) {
		return <AppGrid apps={apps} totalApps={apps.length} searching={searching} />;
	}

	const sortedGroups = [...groups].sort(
		(a, b) => (a.orderId ?? 0) - (b.orderId ?? 0) || a.name.localeCompare(b.name, "zh-Hans-CN"),
	);
	const groupIds = new Set(groups.map((group) => group.id));
	const ungrouped = apps.filter((app) => !app.groupId || !groupIds.has(app.groupId));

	const renderGroup = (key: string, name: string, groupApps: Array<App>) => (
		<section key={key} className={classes.Group}>
			<div className={classes.GroupHeader}>
				<h2>{name}</h2>
				<span className={classes.GroupCount}>{groupApps.length} 个应用</span>
			</div>
			{groupApps.length > 0 ? (
				<AppGrid apps={groupApps} searching={searching} />
			) : searching ? (
				<AppGrid apps={[]} searching />
			) : (
				<p className={classes.EmptyGroup}>该分组暂无应用</p>
			)}
		</section>
	);

	return (
		<div className={classes.Groups}>
			{sortedGroups.map((group) =>
				renderGroup(
					group.id,
					group.name,
					apps.filter((app) => app.groupId === group.id),
				),
			)}
			{ungrouped.length > 0 && renderGroup("__ungrouped__", "未分组", ungrouped)}
		</div>
	);
};
