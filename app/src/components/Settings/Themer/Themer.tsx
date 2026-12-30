import type { ChangeEvent, FormEvent } from "react";
import { Fragment, useEffect, useState } from "react";

// Redux
import { useDispatch, useSelector } from "react-redux";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../../store";
import type { State } from "../../../store/reducers";

// Typescript
import type { Theme, ThemeSettingsForm } from "../../../interfaces";

// Components
import { Button, InputGroup, SettingsHeadline, Spinner } from "../../UI";
import { ThemeBuilder } from "./ThemeBuilder/ThemeBuilder";
import { ThemeGrid } from "./ThemeGrid/ThemeGrid";

// Other
import { inputHandler, parseThemeToPAB, themeSettingsTemplate } from "../../../utility";

export const Themer = (): JSX.Element => {
	const {
		config: { loading, config },
		theme: { themes, userThemes },
	} = useSelector((state: State) => state);

	const dispatch = useDispatch();
	const { updateConfig } = bindActionCreators(actionCreators, dispatch);

	// Initial state
	const [formData, setFormData] = useState<ThemeSettingsForm>(themeSettingsTemplate);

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
		await updateConfig({ ...formData });
	};

	// Input handler
	const inputChangeHandler = (
		e: ChangeEvent<HTMLInputElement | HTMLSelectElement>,
		options?: { isNumber?: boolean; isBool?: boolean },
	) => {
		inputHandler<ThemeSettingsForm>({
			e,
			options,
			setStateHandler: setFormData,
			state: formData,
		});
	};

	const customThemesEl = (
		<Fragment>
			<SettingsHeadline text="自定义主题" />
			<ThemeBuilder themes={userThemes} />
		</Fragment>
	);

	return (
		<Fragment>
			<SettingsHeadline text="内置主题" />
			{!themes.length ? <Spinner /> : <ThemeGrid themes={themes} />}

			{customThemesEl}

			<form onSubmit={formSubmitHandler}>
				<SettingsHeadline text="其他设置" />
				<InputGroup>
					<label htmlFor="defaultTheme">默认主题</label>
					<select
						id="defaultTheme"
						name="defaultTheme"
						value={formData.defaultTheme}
						onChange={(e) => inputChangeHandler(e)}
					>
						{[...themes, ...userThemes].map((theme: Theme, idx) => (
							<option key={idx} value={parseThemeToPAB(theme.colors)}>
								{theme.isCustom && "+"} {theme.name}
							</option>
						))}
					</select>
				</InputGroup>

				<Button>保存更改</Button>
			</form>
		</Fragment>
	);
};
