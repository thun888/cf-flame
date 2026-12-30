import type { ChangeEvent, FormEvent } from "react";
import { useState, useEffect } from "react";

// Redux
import { useDispatch } from "../../../store/hooks";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../../store";
import type { State } from "../../../store/reducers";
import { useSelector } from "react-redux";

// Other
import { InputGroup, Button } from "../../UI";

export const StyleSettings = (): JSX.Element => {
	const { customCss } = useSelector((state: State) => state.config.config);

	const dispatch = useDispatch();
	const { createNotification, updateConfig } = bindActionCreators(actionCreators, dispatch);

	const [customStyles, setCustomStyles] = useState<string>(customCss || "");

	useEffect(() => {
		setCustomStyles(customCss || "");
	}, [customCss]);

	const inputChangeHandler = (e: ChangeEvent<HTMLTextAreaElement>) => {
		e.preventDefault();
		setCustomStyles(e.target.value);
	};

	const formSubmitHandler = (e: FormEvent) => {
		e.preventDefault();
		updateConfig({ customCss: customStyles } as never);
		createNotification({
			title: "成功",
			message: "CSS 已保存并应用",
		});
	};

	return (
		<form onSubmit={(e) => formSubmitHandler(e)}>
			<InputGroup>
				<label htmlFor="customStyles">自定义 CSS</label>
				<textarea
					id="customStyles"
					name="customStyles"
					value={customStyles}
					onChange={(e) => inputChangeHandler(e)}
					spellCheck={false}
				></textarea>
			</InputGroup>
			<Button>保存 CSS</Button>
		</form>
	);
};
