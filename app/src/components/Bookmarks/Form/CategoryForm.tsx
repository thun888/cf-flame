import type { ChangeEvent, FormEvent } from "react";
import { useEffect, useState } from "react";

// Redux
import { useDispatch } from "react-redux";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../../store";

// Typescript
import type { Category, NewCategory } from "../../../interfaces";

// UI
import { ModalForm, InputGroup, Button } from "../../UI";

// Utils
import { inputHandler, newCategoryTemplate } from "../../../utility";

interface Props {
	modalHandler: () => void;
	category?: Category;
}

export const CategoryForm = ({ category, modalHandler }: Props): JSX.Element => {
	const dispatch = useDispatch();
	const { addCategory, updateCategory } = bindActionCreators(actionCreators, dispatch);

	const [formData, setFormData] = useState<NewCategory>(newCategoryTemplate);

	// Load category data if provided for editing
	useEffect(() => {
		if (category) {
			setFormData({ ...category });
		} else {
			setFormData(newCategoryTemplate);
		}
	}, [category]);

	const inputChangeHandler = (
		e: ChangeEvent<HTMLInputElement | HTMLSelectElement>,
		options?: { isNumber?: boolean; isBool?: boolean },
	) => {
		inputHandler<NewCategory>({
			e,
			options,
			setStateHandler: setFormData,
			state: formData,
		});
	};

	// Category form handler
	const formSubmitHandler = (e: FormEvent): void => {
		e.preventDefault();

		if (!category) {
			addCategory(formData);
		} else {
			updateCategory(category.id, formData);
			modalHandler();
		}

		setFormData(newCategoryTemplate);
	};

	return (
		<ModalForm modalHandler={modalHandler} formHandler={formSubmitHandler}>
			<InputGroup>
				<label htmlFor="name">分类名称</label>
				<input
					type="text"
					name="name"
					id="name"
					placeholder="社交媒体"
					required
					value={formData.name}
					onChange={(e) => inputChangeHandler(e)}
				/>
			</InputGroup>

			<Button>{category ? "更新分类" : "添加新分类"}</Button>
		</ModalForm>
	);
};
