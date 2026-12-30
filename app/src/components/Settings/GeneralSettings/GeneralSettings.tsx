// React
import type { FormEvent, ChangeEvent } from "react";
import { useState, useEffect, Fragment } from "react";
import { useDispatch, useSelector } from "react-redux";

// Typescript
import type { Query, GeneralForm } from "../../../interfaces";

// Components
import { CustomQueries } from "./CustomQueries/CustomQueries";

// UI
import { Button, SettingsHeadline, InputGroup } from "../../UI";

// Utils
import { inputHandler, generalSettingsTemplate } from "../../../utility";

// Data
import searchQueries from "../../../utility/searchQueries.json";

// Redux
import type { State } from "../../../store/reducers";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../../store";

export const GeneralSettings = (): JSX.Element => {
	const {
		config: { loading, customQueries, config },
		bookmarks: { categories },
	} = useSelector((state: State) => state);

	const dispatch = useDispatch();
	const { updateConfig, sortApps, sortCategories, sortBookmarks } = bindActionCreators(
		actionCreators,
		dispatch,
	);

	const queries = searchQueries.queries;

	// Initial state
	const [formData, setFormData] = useState<GeneralForm>(generalSettingsTemplate);

	// Get config
	useEffect(() => {
		setFormData({
			...config,
		});
	}, [loading]);

	// Form handler
	const formSubmitHandler = async (e: FormEvent) => {
		e.preventDefault();

		// Save settings
		await updateConfig(formData);

		// Sort entities with new settings
		if (formData.useOrdering !== config.useOrdering) {
			sortApps();
			sortCategories();

			for (const { id } of categories) {
				sortBookmarks(id);
			}
		}
	};

	// Input handler
	const inputChangeHandler = (
		e: ChangeEvent<HTMLInputElement | HTMLSelectElement>,
		options?: { isNumber?: boolean; isBool?: boolean },
	) => {
		inputHandler<GeneralForm>({
			e,
			options,
			setStateHandler: setFormData,
			state: formData,
		});
	};

	return (
		<Fragment>
			<form onSubmit={(e) => formSubmitHandler(e)} style={{ marginBottom: "30px" }}>
				{/* === GENERAL OPTIONS === */}
				<SettingsHeadline text="通用" />
				{/* SORT TYPE */}
				<InputGroup>
					<label htmlFor="useOrdering">排序方式</label>
					<select
						id="useOrdering"
						name="useOrdering"
						value={formData.useOrdering}
						onChange={(e) => inputChangeHandler(e)}
					>
						<option value="createdAt">按创建时间</option>
						<option value="name">按名称排序</option>
						<option value="orderId">自定义顺序</option>
					</select>
				</InputGroup>

				{/* === APPS OPTIONS === */}
				<SettingsHeadline text="应用" />
				{/* PIN APPS */}
				<InputGroup>
					<label htmlFor="pinAppsByDefault">默认置顶新应用</label>
					<select
						id="pinAppsByDefault"
						name="pinAppsByDefault"
						value={formData.pinAppsByDefault ? 1 : 0}
						onChange={(e) => inputChangeHandler(e, { isBool: true })}
					>
						<option value={1}>开启</option>
						<option value={0}>关闭</option>
					</select>
				</InputGroup>

				{/* APPS OPPENING */}
				<InputGroup>
					<label htmlFor="appsSameTab">在同一标签页打开应用</label>
					<select
						id="appsSameTab"
						name="appsSameTab"
						value={formData.appsSameTab ? 1 : 0}
						onChange={(e) => inputChangeHandler(e, { isBool: true })}
					>
						<option value={1}>开启</option>
						<option value={0}>关闭</option>
					</select>
				</InputGroup>

				{/* === BOOKMARKS OPTIONS === */}
				<SettingsHeadline text="书签" />
				{/* PIN CATEGORIES */}
				<InputGroup>
					<label htmlFor="pinCategoriesByDefault">默认置顶新分类</label>
					<select
						id="pinCategoriesByDefault"
						name="pinCategoriesByDefault"
						value={formData.pinCategoriesByDefault ? 1 : 0}
						onChange={(e) => inputChangeHandler(e, { isBool: true })}
					>
						<option value={1}>开启</option>
						<option value={0}>关闭</option>
					</select>
				</InputGroup>

				{/* BOOKMARKS OPPENING */}
				<InputGroup>
					<label htmlFor="bookmarksSameTab">在同一标签页打开书签</label>
					<select
						id="bookmarksSameTab"
						name="bookmarksSameTab"
						value={formData.bookmarksSameTab ? 1 : 0}
						onChange={(e) => inputChangeHandler(e, { isBool: true })}
					>
						<option value={1}>开启</option>
						<option value={0}>关闭</option>
					</select>
				</InputGroup>

				{/* === SEARCH OPTIONS === */}
				<SettingsHeadline text="搜索" />
				<InputGroup>
					<label htmlFor="defaultSearchProvider">主搜索引擎</label>
					<select
						id="defaultSearchProvider"
						name="defaultSearchProvider"
						value={formData.defaultSearchProvider}
						onChange={(e) => inputChangeHandler(e)}
					>
						{[...queries, ...customQueries].map((query: Query, idx) => {
							const isCustom = idx >= queries.length;

							return (
								<option key={idx} value={query.prefix}>
									{isCustom && "+"} {query.name}
								</option>
							);
						})}
					</select>
				</InputGroup>

				{formData.defaultSearchProvider === "l" && (
					<InputGroup>
						<label htmlFor="secondarySearchProvider">备用搜索引擎</label>
						<select
							id="secondarySearchProvider"
							name="secondarySearchProvider"
							value={formData.secondarySearchProvider}
							onChange={(e) => inputChangeHandler(e)}
						>
							{[...queries, ...customQueries].map((query: Query, idx) => {
								const isCustom = idx >= queries.length;

								return (
									<option key={idx} value={query.prefix}>
										{isCustom && "+"} {query.name}
									</option>
								);
							})}
						</select>
						<span>当主搜索引擎为“本地搜索”且没有匹配到本地结果时使用</span>
					</InputGroup>
				)}

				<InputGroup>
					<label htmlFor="searchSameTab">在同一标签页打开搜索结果</label>
					<select
						id="searchSameTab"
						name="searchSameTab"
						value={formData.searchSameTab ? 1 : 0}
						onChange={(e) => inputChangeHandler(e, { isBool: true })}
					>
						<option value={1}>开启</option>
						<option value={0}>关闭</option>
					</select>
				</InputGroup>

				<Button>保存更改</Button>
			</form>

			{/* CUSTOM QUERIES */}
			<SettingsHeadline text="自定义搜索引擎" />
			<CustomQueries />
		</Fragment>
	);
};
