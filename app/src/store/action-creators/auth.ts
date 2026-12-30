import type { Dispatch } from "redux";
import { ActionType } from "../action-types";
import type { LogoutAction } from "../actions/auth";
import { AuthErrorAction, AutoLoginAction, LoginAction } from "../actions/auth";
import { apiLogin } from "../../libs/apiClient";
import { repository } from "../../libs/repository";
import { syncEngine } from "../../libs/syncEngine";
import { createNotification } from "./notification";
import type { State } from "../reducers";

export const login = (formData: { token: string }) => async (dispatch: any) => {
	const token = formData.token.trim();
	if (!token) {
		dispatch(createNotification({ title: "错误", message: "请输入访问令牌" }));
		return;
	}

	const result = await apiLogin(token);
	if (!result.ok) {
		const offline = result.kind === "net" || result.kind === "timeout";
		if (offline) {
			// Local-first: keep the token locally and let the sync engine verify
			// (and surface AUTH errors) once the network is available again.
			await syncEngine.onAuthenticated(token);
			dispatch({
				type: ActionType.login,
				payload: token,
			});
			dispatch(
				createNotification({
					title: "提示",
					message: "无法连接服务器，已离线登录；稍后会再次校验令牌。",
				}),
			);
			return;
		}

		const message = result.code === "INVALID_TOKEN" ? "访问令牌无效" : `登录失败：${result.code}`;

		dispatch(createNotification({ title: "错误", message }));
		dispatch(authError(false));
		return;
	}

	await syncEngine.onAuthenticated(token);
	dispatch({
		type: ActionType.login,
		payload: token,
	});
	dispatch(createNotification({ title: "成功", message: "登录成功" }));
	await syncEngine.pull({ explicit: true });
};

export const logout = () => async (dispatch: Dispatch<LogoutAction>) => {
	await syncEngine.logout();
	dispatch({
		type: ActionType.logout,
	});
};

export const autoLogin = () => async (dispatch: any) => {
	const token = await repository.getMeta<string>("token");
	if (!token) {
		dispatch({ type: ActionType.authError });
		return;
	}

	// Optimistic offline auth: local data stays usable even if cloud is down.
	// Resolves immediately so route guards do not redirect on a hard reload.
	dispatch({
		type: ActionType.autoLogin,
		payload: token,
	});

	// Verify the stored token in the background.
	void (async () => {
		const result = await apiLogin(token);
		if (result.ok) {
			if ((await repository.getMeta<boolean>("autoSync")) !== false) {
				void syncEngine.pull();
			}
			return;
		}

		if (result.kind === "auth") {
			// Token was rejected: drop credentials only, never touch local data.
			await syncEngine.logout();
			dispatch({ type: ActionType.authError });
			dispatch(
				createNotification({
					title: "提示",
					message: "登录已过期，请重新登录。本地数据不会受影响。",
				}),
			);
		} else {
			// Offline: keep optimistic authenticated state and retry later.
			dispatch(
				createNotification({
					title: "提示",
					message: "当前为离线模式，恢复网络后会自动同步更改。",
				}),
			);
		}
	})();
};

export const authError =
	(showNotification: boolean = false, message?: string) =>
	(dispatch: any) => {
		if (showNotification && message) {
			dispatch(createNotification({ title: "错误", message }));
		}
		dispatch({ type: ActionType.authError });
	};
