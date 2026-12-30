import { Link } from "react-router-dom";

import classes from "./BookmarkGrid.module.css";

import type { Category } from "../../../interfaces";

import { BookmarkCard } from "../BookmarkCard/BookmarkCard";
import { Message } from "../../UI";

interface Props {
	categories: Array<Category>;
	totalCategories?: number;
	searching: boolean;
	fromHomepage?: boolean;
}

export const BookmarkGrid = (props: Props): JSX.Element => {
	const { categories, totalCategories, searching, fromHomepage = false } = props;

	let bookmarks: JSX.Element;

	if (categories.length) {
		if (searching && !categories[0].bookmarks.length) {
			bookmarks = <Message>没有符合搜索条件的书签</Message>;
		} else {
			bookmarks = (
				<div className={classes.BookmarkGrid}>
					{categories.map((category: Category): JSX.Element => (
						<BookmarkCard category={category} fromHomepage={fromHomepage} key={category.id} />
					))}
				</div>
			);
		}
	} else {
		if (totalCategories) {
			bookmarks = (
				<Message>
					尚无置顶分类。你可以前往 <Link to="/bookmarks">书签</Link> 页面将分类置顶
				</Message>
			);
		} else {
			bookmarks = (
				<Message>
					还没有任何书签。你可以前往 <Link to="/bookmarks">书签</Link> 页面添加
				</Message>
			);
		}
	}

	return bookmarks;
};
