import { Fragment } from "react";

// UI
import { SettingsHeadline } from "../../UI";
import { AuthForm } from "./AuthForm/AuthForm";
import { PwaSection } from "./PwaSection/PwaSection";
import classes from "./AppDetails.module.css";

// Store
import { useSelector } from "react-redux";
import type { State } from "../../../store/reducers";

// Constants
import { APP_VERSION } from "../../../constants";

export const AppDetails = (): JSX.Element => {
	const { isAuthenticated } = useSelector((state: State) => state.auth);

	return (
		<Fragment>
			<SettingsHeadline text="身份验证" />
			<AuthForm />

			<hr className={classes.separator} />
			<PwaSection />

			{isAuthenticated && (
				<Fragment>
					<hr className={classes.separator} />

					<div>
						<SettingsHeadline text="应用版本" />
						<p className={classes.text}>cf-flame 版本 {APP_VERSION}</p>
						<p className={classes.text}>
							<a href="https://github.com/pawelmalak/flame" target="_blank" rel="noreferrer">
								Flame
							</a>{" "}
							的本地优先移植版，运行在 Cloudflare Workers 上。
						</p>
					</div>
				</Fragment>
			)}
		</Fragment>
	);
};
