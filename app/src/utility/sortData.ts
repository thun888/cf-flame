interface Data {
	name: string;
	orderId: number;
	createdAt: string;
}

export const sortData = <T extends Data>(array: Array<T>, field: string): Array<T> => {
	const sortedData = array.slice();

	if (field === "name") {
		sortedData.sort((a: T, b: T) => {
			return a.name.localeCompare(b.name, "zh-Hans-CN", { sensitivity: "base" });
		});
	} else if (field === "orderId") {
		sortedData.sort((a: T, b: T) => {
			if (a.orderId < b.orderId) {
				return -1;
			}
			if (a.orderId > b.orderId) {
				return 1;
			}
			return 0;
		});
	} else {
		sortedData.sort((a: T, b: T) => {
			if (a.createdAt < b.createdAt) {
				return -1;
			}
			if (a.createdAt > b.createdAt) {
				return 1;
			}
			return 0;
		});
	}

	return sortedData;
};
