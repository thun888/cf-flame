import type { ChangeEvent, FormEvent } from "react";
import { useState, useEffect } from "react";

// Redux
import { useDispatch, useSelector } from "react-redux";
import type { State } from "../../../store/reducers";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../../store";

// Typescript
import type { UISettingsForm } from "../../../interfaces";

// UI
import { InputGroup, Button, SettingsHeadline } from "../../UI";

// Utils
import { uiSettingsTemplate, inputHandler } from "../../../utility";

export const UISettings = (): JSX.Element => {
	const { loading, config } = useSelector((state: State) => state.config);

	const dispatch = useDispatch();
	const { updateConfig } = bindActionCreators(actionCreators, dispatch);

	// Initial state
	const [formData, setFormData] = useState<UISettingsForm>(uiSettingsTemplate);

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

		// Update local page title
		document.title = formData.customTitle;
	};

	// Input handler
	const inputChangeHandler = (
		e: ChangeEvent<HTMLInputElement | HTMLSelectElement>,
		options?: { isNumber?: boolean; isBool?: boolean },
	) => {
		inputHandler<UISettingsForm>({
			e,
			options,
			setStateHandler: setFormData,
			state: formData,
		});
	};

	return (
		<form onSubmit={(e) => formSubmitHandler(e)}>
			{/* === OTHER OPTIONS === */}
			<SettingsHeadline text="杂项" />
			{/* PAGE TITLE */}
			<InputGroup>
				<label htmlFor="customTitle">自定义页面标题</label>
				<input
					type="text"
					id="customTitle"
					name="customTitle"
					placeholder="Flame"
					value={formData.customTitle}
					onChange={(e) => inputChangeHandler(e)}
				/>
			</InputGroup>

			{/* === SEARCH OPTIONS === */}
			<SettingsHeadline text="搜索" />
			{/* HIDE SEARCHBAR */}
			<InputGroup>
				<label htmlFor="hideSearch">隐藏搜索栏</label>
				<select
					id="hideSearch"
					name="hideSearch"
					value={formData.hideSearch ? 1 : 0}
					onChange={(e) => inputChangeHandler(e, { isBool: true })}
				>
					<option value={1}>开启</option>
					<option value={0}>关闭</option>
				</select>
			</InputGroup>

			{/* AUTOFOCUS SEARCHBAR */}
			<InputGroup>
				<label htmlFor="disableAutofocus">禁用搜索栏自动聚焦</label>
				<select
					id="disableAutofocus"
					name="disableAutofocus"
					value={formData.disableAutofocus ? 1 : 0}
					onChange={(e) => inputChangeHandler(e, { isBool: true })}
				>
					<option value={1}>开启</option>
					<option value={0}>关闭</option>
				</select>
			</InputGroup>

			{/* === HEADER OPTIONS === */}
			<SettingsHeadline text="顶部栏" />
			{/* HIDE GREETING */}
			<InputGroup>
				<label htmlFor="hideGreeting">隐藏问候语</label>
				<select
					id="hideGreeting"
					name="hideGreeting"
					value={formData.hideGreeting ? 1 : 0}
					onChange={(e) => inputChangeHandler(e, { isBool: true })}
				>
					<option value={1}>开启</option>
					<option value={0}>关闭</option>
				</select>
			</InputGroup>

			{/* HIDE WEATHER */}
			<InputGroup>
				<label htmlFor="hideWeather">隐藏天气</label>
				<select
					id="hideWeather"
					name="hideWeather"
					value={formData.hideWeather ? 1 : 0}
					onChange={(e) => inputChangeHandler(e, { isBool: true })}
				>
					<option value={1}>开启</option>
					<option value={0}>关闭</option>
				</select>
				<span>仅隐藏问候语时，天气会合并显示在搜索框右侧；隐藏搜索框时天气仍显示在顶部栏。</span>
			</InputGroup>

			{/* HIDE DATE */}
			<InputGroup>
				<label htmlFor="hideDate">隐藏日期</label>
				<select
					id="hideDate"
					name="hideDate"
					value={formData.hideDate ? 1 : 0}
					onChange={(e) => inputChangeHandler(e, { isBool: true })}
				>
					<option value={1}>开启</option>
					<option value={0}>关闭</option>
				</select>
			</InputGroup>

			{/* HIDE TIME */}
			<InputGroup>
				<label htmlFor="showTime">隐藏时间</label>
				<select
					id="showTime"
					name="showTime"
					value={formData.showTime ? 1 : 0}
					onChange={(e) => inputChangeHandler(e, { isBool: true })}
				>
					<option value={0}>开启</option>
					<option value={1}>关闭</option>
				</select>
			</InputGroup>

			{/* DATE FORMAT */}
			<InputGroup>
				<label htmlFor="useAmericanDate">日期格式</label>
				<select
					id="useAmericanDate"
					name="useAmericanDate"
					value={formData.useAmericanDate ? 1 : 0}
					onChange={(e) => inputChangeHandler(e, { isBool: true })}
				>
					<option value={1}>2021年10月22日 星期五</option>
					<option value={0}>星期五，2021年10月22日</option>
				</select>
			</InputGroup>

			{/* CUSTOM GREETINGS */}
			<InputGroup>
				<label htmlFor="greetingsSchema">自定义问候语</label>
				<input
					type="text"
					id="greetingsSchema"
					name="greetingsSchema"
					placeholder="上午好！;下午好！;晚上好！;夜深了！"
					value={formData.greetingsSchema}
					onChange={(e) => inputChangeHandler(e)}
				/>
				<span>问候语用分号分隔，必须填写 4 条（即使内容完全相同）</span>
			</InputGroup>

			{/* CUSTOM DAYS */}
			<InputGroup>
				<label htmlFor="daySchema">自定义星期名称</label>
				<input
					type="text"
					id="daySchema"
					name="daySchema"
					placeholder="星期日;星期一;星期二;星期三;星期四;星期五;星期六"
					value={formData.daySchema}
					onChange={(e) => inputChangeHandler(e)}
				/>
				<span>名称之间用分号分隔</span>
			</InputGroup>

			{/* CUSTOM MONTHS */}
			<InputGroup>
				<label htmlFor="monthSchema">自定义月份名称</label>
				<input
					type="text"
					id="monthSchema"
					name="monthSchema"
					placeholder="1月;2月;3月;4月;5月;6月;7月;8月;9月;10月;11月;12月"
					value={formData.monthSchema}
					onChange={(e) => inputChangeHandler(e)}
				/>
				<span>名称之间用分号分隔</span>
			</InputGroup>

			{/* === SECTIONS OPTIONS === */}
			<SettingsHeadline text="内容区块" />
			{/* HIDE APPS */}
			<InputGroup>
				<label htmlFor="hideApps">隐藏应用</label>
				<select
					id="hideApps"
					name="hideApps"
					value={formData.hideApps ? 1 : 0}
					onChange={(e) => inputChangeHandler(e, { isBool: true })}
				>
					<option value={1}>开启</option>
					<option value={0}>关闭</option>
				</select>
			</InputGroup>

			{/* HIDE BOOKMARK CATEGORIES */}
			<InputGroup>
				<label htmlFor="hideCategories">隐藏书签</label>
				<select
					id="hideCategories"
					name="hideCategories"
					value={formData.hideCategories ? 1 : 0}
					onChange={(e) => inputChangeHandler(e, { isBool: true })}
				>
					<option value={1}>开启</option>
					<option value={0}>关闭</option>
				</select>
			</InputGroup>

			<Button>保存更改</Button>
		</form>
	);
};
