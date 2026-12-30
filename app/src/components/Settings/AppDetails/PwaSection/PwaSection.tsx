import { useDispatch } from "react-redux";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../../../store";
import { Button, SettingsHeadline } from "../../../UI";
import { promptPwaInstall } from "../../../../libs/pwa";
import { usePwaState } from "../../../../libs/usePWA";
import classes from "../AppDetails.module.css";

const SW_STATUS_TEXT = {
	disabled: "开发模式未启用（生产构建自动启用）",
	unsupported: "当前浏览器不支持 Service Worker",
	registering: "正在缓存应用外壳…",
	ready: "已就绪，可离线启动",
	failed: "注册失败，离线功能不可用",
} as const;

export const PwaSection = (): JSX.Element => {
	const pwa = usePwaState();
	const dispatch = useDispatch();
	const { createNotification } = bindActionCreators(actionCreators, dispatch);

	const install = async () => {
		const outcome = await promptPwaInstall();
		if (outcome === "accepted") {
			createNotification({ title: "成功", message: "已开始安装应用" });
		} else if (outcome === "dismissed") {
			createNotification({ title: "提示", message: "已取消安装" });
		} else {
			createNotification({
				title: "提示",
				message: "当前浏览器未提供安装提示，请通过浏览器菜单安装或添加到主屏幕",
			});
		}
	};

	return (
		<>
			<SettingsHeadline text="安装为应用（PWA）" />
			<p className={classes.text}>运行方式：{pwa.isStandalone ? "独立应用窗口" : "浏览器标签页"}</p>
			<p className={classes.text}>离线应用外壳：{SW_STATUS_TEXT[pwa.swStatus]}</p>
			{pwa.canInstall ? (
				<div className={classes.pwaActions}>
					<Button type="button" click={() => void install()}>
						安装到设备
					</Button>
				</div>
			) : (
				<p className={classes.text}>
					{pwa.isStandalone
						? "已安装为独立应用。"
						: "当前未检测到浏览器安装提示；可通过浏览器地址栏或菜单选择“安装应用 / 添加到主屏幕”。"}
				</p>
			)}
			<p className={classes.text}>
				应用与设置数据保存在本机 IndexedDB，离线时仍可使用；登录仅用于与云端同步。
			</p>
		</>
	);
};
