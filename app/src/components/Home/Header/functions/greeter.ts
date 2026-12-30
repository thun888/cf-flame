export const greeter = (): string => {
	const now = new Date().getHours();
	let msg: string;

	const greetingsSchemaRaw =
		localStorage.getItem("greetingsSchema") || "晚上好！;下午好！;早上好！;夜深了！";
	const greetingsSchema = greetingsSchemaRaw.split(";");

	if (now >= 18) {
		msg = greetingsSchema[0];
	} else if (now >= 12) {
		msg = greetingsSchema[1];
	} else if (now >= 6) {
		msg = greetingsSchema[2];
	} else if (now >= 0) {
		msg = greetingsSchema[3];
	} else {
		msg = "你好！";
	}

	return msg;
};
