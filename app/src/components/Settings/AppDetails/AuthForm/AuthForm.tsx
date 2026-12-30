import type { FormEvent } from "react";
import { Fragment, useEffect, useState, useRef } from "react";

// Redux
import { useSelector } from "react-redux";
import { useDispatch } from "../../../../store/hooks";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../../../store";
import type { State } from "../../../../store/reducers";

// Other
import { InputGroup, Button } from "../../../UI";
import classes from "../AppDetails.module.css";

export const AuthForm = (): JSX.Element => {
	const { isAuthenticated } = useSelector((state: State) => state.auth);

	const dispatch = useDispatch();
	const { login, logout } = bindActionCreators(actionCreators, dispatch);

	const [token, setToken] = useState("");

	const tokenInputRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		tokenInputRef.current?.focus();
	}, []);

	const formHandler = (e: FormEvent) => {
		e.preventDefault();
		login({ token });
		setToken("");
	};

	return (
		<Fragment>
			{!isAuthenticated ? (
				<form onSubmit={formHandler}>
					<InputGroup>
						<label htmlFor="token">访问令牌</label>
						<input
							type="password"
							id="token"
							name="token"
							placeholder="••••••••"
							autoComplete="current-password"
							ref={tokenInputRef}
							value={token}
							onChange={(e) => setToken(e.target.value)}
						/>
						<span>
							令牌由 Worker 与 FLAME_TOKEN 密钥比对校验，仅保存在此浏览器的 IndexedDB 中。
						</span>
					</InputGroup>

					<Button>登录</Button>
				</form>
			) : (
				<div>
					<p className={classes.text}>已登录。你的访问令牌保存在此浏览器的 IndexedDB 中。</p>
					<Button click={logout}>退出登录</Button>
				</div>
			)}
		</Fragment>
	);
};
