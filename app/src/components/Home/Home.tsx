import { useState, useEffect, Fragment } from "react";
import { Link } from "react-router-dom";

// Redux
import { useDispatch, useSelector } from "react-redux";
import type { State } from "../../store/reducers";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../store";

// Typescript
import type { App, Category } from "../../interfaces";

// UI
import { Icon, Container, SectionHeadline, Spinner, Message } from "../UI";

// CSS
import classes from "./Home.module.css";

// Components
import { AppGrid } from "../Apps/AppGrid/AppGrid";
import { BookmarkGrid } from "../Bookmarks/BookmarkGrid/BookmarkGrid";
import { SearchBar } from "../SearchBar/SearchBar";
import { Header } from "./Header/Header";
import { WeatherWidget } from "../Widgets/WeatherWidget/WeatherWidget";

// Utils
import { escapeRegex } from "../../utility";

export const Home = (): JSX.Element => {
	const {
		apps: { apps, loading: appsLoading },
		bookmarks: { categories, loading: bookmarksLoading },
		config: { config },
	} = useSelector((state: State) => state);

	const dispatch = useDispatch();
	const { getApps, getCategories } = bindActionCreators(actionCreators, dispatch);

	// Local search query
	const [localSearch, setLocalSearch] = useState<null | string>(null);
	const [appSearchResult, setAppSearchResult] = useState<null | Array<App>>(null);
	const [bookmarkSearchResult, setBookmarkSearchResult] = useState<null | Array<Category>>(null);

	// Load applications
	useEffect(() => {
		if (!apps.length) {
			getApps();
		}
	}, []);

	// Load bookmark categories
	useEffect(() => {
		if (!categories.length) {
			getCategories();
		}
	}, []);

	useEffect(() => {
		if (localSearch) {
			// Search through apps
			setAppSearchResult(
				apps.filter(({ name, description }) =>
					new RegExp(escapeRegex(localSearch), "i").test(`${name} ${description}`),
				),
			);

			// Search through bookmarks
			const category = { ...categories[0] };

			category.name = "搜索结果";
			category.bookmarks = categories
				.flatMap(({ bookmarks }) => bookmarks)
				.filter(({ name }) => new RegExp(escapeRegex(localSearch), "i").test(name));

			setBookmarkSearchResult([category]);
		} else {
			setAppSearchResult(null);
			setBookmarkSearchResult(null);
		}
	}, [localSearch]);

	const weatherInSearchRow = config.hideGreeting && !config.hideWeather && !config.hideSearch;

	return (
		<Container>
			{!config.hideSearch ? (
				<div className={classes.SearchRow}>
					<div className={classes.SearchBarSlot}>
						<SearchBar
							setLocalSearch={setLocalSearch}
							appSearchResult={appSearchResult}
							bookmarkSearchResult={bookmarkSearchResult}
						/>
					</div>
					{weatherInSearchRow && <WeatherWidget />}
				</div>
			) : (
				<div></div>
			)}

			<Header />

			{!apps.length && !categories.length ? (
				<Message>
					欢迎使用 Flame！前往 <Link to="/applications">应用</Link> 或{" "}
					<Link to="/bookmarks">书签</Link> 页面添加内容；前往 <Link to="/settings/app">设置</Link>{" "}
					登录后可开启云同步
				</Message>
			) : (
				<></>
			)}

			{!config.hideApps && (apps.length > 0 || categories.length === 0) ? (
				<Fragment>
					<SectionHeadline title="应用" link="/applications" />
					{appsLoading ? (
						<Spinner />
					) : (
						<AppGrid
							apps={!appSearchResult ? apps.filter(({ isPinned }) => isPinned) : appSearchResult}
							totalApps={apps.length}
							searching={!!localSearch}
						/>
					)}
					<div className={classes.HomeSpace}></div>
				</Fragment>
			) : (
				<></>
			)}

			{!config.hideCategories && (categories.length > 0 || apps.length === 0) ? (
				<Fragment>
					<SectionHeadline title="书签" link="/bookmarks" />
					{bookmarksLoading ? (
						<Spinner />
					) : (
						<BookmarkGrid
							categories={
								!bookmarkSearchResult
									? categories.filter(({ isPinned, bookmarks }) => isPinned && bookmarks.length)
									: bookmarkSearchResult
							}
							totalCategories={categories.length}
							searching={!!localSearch}
							fromHomepage={true}
						/>
					)}
				</Fragment>
			) : (
				<></>
			)}

			<Link to="/settings" className={classes.SettingsButton}>
				<Icon icon="mdiCog" color="var(--color-background)" />
			</Link>
		</Container>
	);
};
