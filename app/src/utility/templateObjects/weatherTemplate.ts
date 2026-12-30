import type { Weather } from "../../interfaces";

export const weatherTemplate: Weather = {
	externalLastUpdate: "",
	tempC: 0,
	tempF: 0,
	isDay: 1,
	cloud: 0,
	conditionText: "",
	conditionCode: 1000,
	id: "",
	createdAt: new Date().toISOString(),
	updatedAt: new Date().toISOString(),
	humidity: 0,
	windK: 0,
	windM: 0,
};
