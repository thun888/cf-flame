# cf-flame

Flame 的 Cloudflare Workers 本地优先移植版：保留原 Flame（React + Redux + CSS Modules）的全部前端功能，后端精简为「鉴权 + 快照同步」两个接口，数据以 **IndexedDB 为主存储**，KV 仅做跨设备同步与历史版本备份。天气改为浏览器直连和风天气（QWeather），凭证随快照同步。

> 设计依据与分阶段验收见 [PLAN.md](./PLAN.md)，原后端到新架构的逐项审计与冻结的 `schemaVersion: 1` 数据契约见 [移植清单.md](./移植清单.md)。
> 全局背景系统的接口契约、配置模型、内置媒体 Provider 规格与扩展步骤见 [背景系统规范.md](./docs/背景系统规范.md)，配套类型位于 `app/src/backgrounds/contract.ts`。

## 功能完成度

| 原 Flame 能力                                                                       | 状态          | 说明                                                                                                                                                                            |
| ----------------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 应用 CRUD / 置顶 / 排序 / 拖拽 / 自定义图标                                         | ✅            | 图标上传转 base64 dataURI 内联进快照                                                                                                                                            |
| 应用分组                                                                            | ✅            | 应用页「分组」弹窗支持新增、重命名、上移/下移、删除；应用表单选择所属分组；应用网格按分组分区展示（含未分组）；表格显示分组列；删除分组不删应用，组内应用移到未分组；随快照同步 |
| 书签与分类 CRUD / 置顶 / 排序 / 拖拽                                                | ✅            | 分类内嵌 bookmarks，保持原前端结构                                                                                                                                              |
| 搜索栏：本地过滤 + 13 个内置搜索引擎（含 Bing）+ 自定义搜索引擎                     | ✅            | 纯前端本地过滤，设置页可增删改自定义 provider                                                                                                                                   |
| 主题：16 套内置配色 + 自定义主题 CRUD + 预览应用                                    | ✅            | 内置主题为前端常量，自定义主题进快照                                                                                                                                            |
| 自定义 CSS                                                                          | ✅            | 存于 `config.customCss`，通过 `<style>` 注入                                                                                                                                    |
| 全局背景系统                                                                        | ✅            | 图片 / 视频 / 壁纸轮播三种内置 Provider；设置页自动生成配置表单；本地素材存 IndexedDB 不同步；Provider 契约见 `docs/背景系统规范.md`                                            |
| PWA                                                                                 | ✅            | 前端 Service Worker 预缓存应用外壳与字体、离线启动与直接路由、可安装 Manifest、安装按钮与更新提示；`/api/*` 不缓存，Worker 仍只负责同步                                         |
| AI 批量导入与 Skill                                                                 | ✅            | 内置 `flame-data-import` Skill 可在前端复制；粘贴 AI 生成的 `flame-import` JSON 批量导入应用（含 `group` 应用分组）/分类/书签，支持合并去重与替换（先备份）；也可粘贴备份 JSON  |
| 通知中心                                                                            | ✅            | 本地操作、同步冲突/恢复/离线提示                                                                                                                                                |
| 设置项：General / Interface / Weather / CSS / App                                   | ✅            | Docker/K8s 设置页移除（纯服务端能力，按 PLAN §4.3 排除）                                                                                                                        |
| 鉴权                                                                                | ✅            | 单用户 Bearer token（`FLAME_TOKEN` secret），token 存 IndexedDB meta                                                                                                            |
| 本地优先持久化                                                                      | ✅            | IndexedDB（snapshot / meta / conflicts / cache 四个 store），`navigator.storage.persist()`                                                                                      |
| 显式迁移链                                                                          | ✅            | `v0 → v1` 纯函数 + fixtures 测试，失败自动备份原数据并提示                                                                                                                      |
| 同步引擎                                                                            | ✅            | 409 冲突检测、LWW 仲裁、败方自动入 conflict backups、指数退避重试、离线补传                                                                                                     |
| 多标签页协调                                                                        | ✅            | Web Locks 选唯一写者 + BroadcastChannel 广播重载；无 Web Locks 时靠服务端 409 兜底                                                                                              |
| 设置页同步面板（七项）                                                              | ✅            | 自动同步开关 / 立即同步 / 从云端恢复 / 恢复上一版本 / 上传到云端 / 导出 JSON / 导入 JSON                                                                                        |
| 恢复上一版本                                                                        | ✅            | `GET /api/sync/prev` → 应用到 store+IDB → 广播其他标签 → overwrite 写回云端                                                                                                     |
| 冲突备份查看/下载                                                                   | ✅            | 设置页列出 `conflicts` store，可下载 JSON、删除                                                                                                                                 |
| 界面与文案                                                                          | ✅            | 完整简体中文：页面、表单、通知、校验、同步/天气面板、内置主题名、默认问候语/星期/月份                                                                                           |
| QWeather 天气                                                                       | ✅            | 客户端直连 `/v7/weather/now` + GeoAPI 城市搜索、IDB 缓存 600s、stale-on-error + 「Updated xm ago」角标；Worker 保留无状态透传兜底                                               |
| Docker / K8s label 自动发现、socket.io 推送、Sequelize/Express、weatherapi 定时任务 | ❌ 按计划排除 | 纯服务端能力不迁移                                                                                                                                                              |

## 目录结构

```text
cf-flame/
├─ cloudflare.config.ts        # Worker 配置：KV(FLAME_SYNC) + secret(FLAME_TOKEN) + ASSETS + SPA fallback
├─ index.html                  # Vite SPA 入口（指向 /app/src/index.tsx）
├─ vite.config.ts              # React + @cloudflare/vite-plugin，dev/build 一体
├─ vitest.config.ts            # Workers Vitest pool，注入测试用 FLAME_TOKEN
├─ src/                        # Worker 代码（无 React 依赖）
│  ├─ index.ts                 # fetch handler：/api/* → JSON API，其余 → 静态资源
│  └─ api/
│     ├─ router.ts             # 路由表、405、未知 API 返回 JSON 404
│     ├─ auth.ts               # /api/auth/login、Bearer 校验
│     ├─ sync.ts               # GET/PUT /api/sync、GET /api/sync/prev、revision/409/overwrite
│     ├─ validate.ts           # 快照结构与 5MiB/depth≤10/数组/字符串上限校验
│     ├─ weather.ts            # GET /api/weather/passthrough（QWeather CORS 兜底，不存凭证）
│     ├─ http.ts / types.ts    # JSON 响应、body 读取与契约类型
├─ app/
│  ├─ public/                  # icons、robots.txt（static assets）
│  └─ src/
│     ├─ App.tsx               # 本地引导（IDB→迁移→hydrate→autoLogin）+ 自定义 CSS 注入 + 路由
│     ├─ components/           # 原 Flame 组件（UI/Apps/Bookmarks/Settings/Widgets/...）
│     ├─ store/                # Redux reducers/actions/action-creators（全部本地化）
│     │  └─ middleware/persistence.ts  # 结构性 action 白名单 → IDB → 通知同步引擎
│     ├─ libs/
│     │  ├─ snapshot.ts        # schemaVersion:1 契约、默认配置与数据归一化
│     │  ├─ migrations.ts      # 显式迁移链（MIGRATIONS[0] = v0→v1）
│     │  ├─ repository.ts      # 唯一 IndexedDB 出入口（snapshot/meta/conflicts/cache）
│     │  ├─ apiClient.ts       # fetch 封装：Bearer、10s 超时、错误分类
│     │  ├─ syncEngine.ts      # push/pull/冲突/重试/Web Locks/BroadcastChannel/七项操作
│     │  ├─ weather.ts         # QWeather 直连 + 透传兜底 + 缓存 + stale-on-error
│     │  ├─ formData.ts / ids.ts / bus.ts / bootstrap.ts
│     ├─ constants/            # 内置主题、版本、超时/缓存常量
│     ├─ interfaces/ types/ utility/ assets/
├─ test/
│  ├─ api.test.ts              # Worker API 16 个用例（happy/conflict/schema/auth/limits）
│  └─ frontend-libs.test.ts    # 迁移链 v0/v1 fixtures + QWeather 映射/校验 6 个用例
├─ PLAN.md / 移植清单.md / README.md
```

## 快速开始

要求 Node 22+ 与 pnpm（仓库使用 pnpm workspace）。

```bash
pnpm install

# 本地开发 token（.dev.vars 已被 git 忽略）
cp .dev.vars.example .dev.vars
# 编辑 .dev.vars，把 FLAME_TOKEN 改成自己的随机串，例如 openssl rand -hex 32 的输出

pnpm dev          # Vite + Workers 本地运行时（同时托管前端与 /api）
```

打开终端提示的本地地址即可直接使用：应用、书签、主题与设置都在本地 IndexedDB 中读写，**无需先登录**。需要跨设备云同步时，进入 **Settings → 应用与登录**，输入 `.dev.vars` 中的 `FLAME_TOKEN` 登录即可。

### 生产部署

```bash
# 1. 登录 Cloudflare（或设置 CLOUDFLARE_API_TOKEN 环境变量）
pnpm exec cf auth login
pnpm exec cf auth whoami

# 2. 生成访问令牌
TOKEN=$(openssl rand -hex 32)      # Windows PowerShell 可用: [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')

# 3a. 方式一：随部署上传 secret（推荐，写入未提交的 .env.production）
printf 'FLAME_TOKEN=%s\n' "$TOKEN" > .env.production
pnpm exec cf deploy --secrets-file .env.production
#    之后再次部署只需 pnpm deploy（secret 已绑定在 Worker 上）

# 3b. 方式二：先部署再单独写 secret（首次部署前如需先建 Worker）
pnpm deploy
pnpm exec cf workers secrets update FLAME_TOKEN --worker cf-flame --text "$TOKEN"
```

KV 说明：`cloudflare.config.ts` 中的 `FLAME_SYNC: bindings.kv()` 在 `cf deploy` 时默认伴随 `--provision true` 自动创建/绑定 `flame-sync` 命名空间。若账号/CLI 要求显式绑定，可先执行：

```bash
pnpm exec cf kv namespaces create flame-sync
pnpm exec cf kv namespaces list          # 复制返回的 namespace id
```

然后把 `cloudflare.config.ts` 改为 `FLAME_SYNC: bindings.kv({ id: "<namespace id>" })` 再部署。部署前可用 `pnpm exec cf deploy --dry-run` 只构建校验、不上传。

部署完成后打开站点可直接在本地编辑；如需云端同步，进入 **Settings → 应用与登录**，输入上面生成的 `FLAME_TOKEN` 登录（本地已有内容会按 revision / 时间戳参与首次合并）。QWeather Key 不需要配置到 Worker，直接在页面 **Settings → 天气** 里填写即可。

`cloudflare.config.ts` 中 `assets.notFoundHandling: "single-page-application"` 提供 SPA fallback，`runWorkerFirst: ["/api/*"]` 保证 API 请求先进入 Worker；未知 `/api/*` 路径由 Worker 返回 JSON 404，不会落到 `index.html`。

### 脚本

| 命令                                          | 说明                                              |
| --------------------------------------------- | ------------------------------------------------- |
| `pnpm dev`                                    | 本地开发（Workers runtime + Vite HMR）            |
| `pnpm build`                                  | 构建 Worker 与前端静态资源到 `.cloudflare/output` |
| `pnpm test`                                   | Vitest（Workers pool）跑全部用例                  |
| `pnpm check`                                  | 生成 Worker 类型 + 格式化检查 + lint + 类型检查   |
| `pnpm exec tsc -p app/tsconfig.json --noEmit` | 单独类型检查 React 前端（`app/**` 不参与 oxlint） |
| `pnpm deploy`                                 | 部署到 Cloudflare                                 |

> 说明：`app/**` 是从 Flame 直接迁入的既有代码，已在 `vite.config.ts` 的 lint `ignorePatterns` 中排除；前端类型由 `app/tsconfig.json` 单独校验。

## 数据契约与同步协议

冻结的 `schemaVersion: 1` 快照：

```ts
interface SyncSnapshot {
	schemaVersion: 1;
	updatedAt: string; // client ISO8601
	data: {
		config: Config; // 含 weather: WeatherSettings、customCss、defaultTheme 等
		apps: App[]; // 含 groupId，空字符串表示未分组
		appGroups: AppGroup[]; // 应用分组，旧 v1 快照缺失时归一化为 []
		categories: Category[]; // 内嵌 bookmarks
		themes: Theme[]; // 仅用户自定义主题
		queries: Query[]; // 自定义搜索引擎
	};
}
interface SyncState extends SyncSnapshot {
	revision: number;
} // Worker 递增分配
```

完整字段定义与旧 Flame 字段映射见 [移植清单.md](./移植清单.md) §3。

### Worker API

| 方法 | 路径                       | 鉴权           | 说明                                                                                                                                                                                             |
| ---- | -------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET  | `/api/health`              | 免             | `{ok, version}`                                                                                                                                                                                  |
| POST | `/api/auth/login`          | body `{token}` | 校验 `FLAME_TOKEN`（明文相等），返回 `{ok:true,state:{revision,schemaVersion}}`；失败 401 `INVALID_TOKEN`                                                                                        |
| GET  | `/api/sync`                | Bearer         | 返回 `SyncState`；无快照 404 `NO_SNAPSHOT`                                                                                                                                                       |
| GET  | `/api/sync/prev`           | Bearer         | 返回上一版本；无历史 404 `NO_PREVIOUS_VERSION`                                                                                                                                                   |
| PUT  | `/api/sync`                | Bearer         | body `{baseRevision?, mode?: "sync"\|"overwrite", snapshot}`；返回新 `SyncState`                                                                                                                 |
| GET  | `/api/weather/passthrough` | Bearer         | QWeather 无状态透传：`path` 仅允许 `/v7/weather/now`、`/geo/v2/city/lookup`，`host` 仅允许 `*.qweatherapi.com` / `devapi.qweather.com` / `api.qweather.com`，`X-QW-Api-Key` 仅转发不落盘不记日志 |

PUT 写入规则：

- `mode` 默认 `"sync"`：`baseRevision ?? 0` 必须等于当前 `revision`，否则 `409 CONFLICT`，响应含 `current: {revision, updatedAt, schemaVersion}` 与 `latestUpdatedAt`。
- `mode: "overwrite"`：跳过 baseRevision 检查，仍把旧 `latest` 记入 `prev`。
- 快照 `schemaVersion` 与服务端不一致 → `409 SCHEMA_MISMATCH`。
- 校验：仅 `application/json`；快照 ≤ 5 MiB（登录 body ≤ 64 KiB）；JSON 嵌套深度 ≤ 10；数组 ≤ 20000 项、对象 ≤ 1000 键、字符串 ≤ 2,000,000 字符。
- 写入顺序：先写 `prev` 再写 `latest`，两键非原子，单用户场景崩溃间隙最多丢失一步历史窗口。
- 日志只记录 `{api, method, status}`，不记录 token 与 payload。

### 客户端同步流

1. 启动：读 IndexedDB → 无数据用默认模板；有数据走 `migrateSnapshot`（失败则原数据存入 conflicts、提示导入备份，不清空）→ hydrate Redux → 读取 meta token 乐观登录 → 后台校验 token → 自动 `pull`。
2. 编辑：结构性 action 进入 Persistence Middleware 白名单 → 生成快照 → 顺序写入 IDB → 通知同步引擎 → 防抖 1.2s 后由持有 `navigator.locks` 唯一写锁的标签页 push。
3. 409：拉取云端快照，比较 `updatedAt`（LWW）：
   - 本地较新：云端旧版本存入 conflicts（`conflict-remote-older`），本地以远端 revision 为 base 重新提交；
   - 云端较新：本地版本存入 conflicts（`conflict-local-older`），应用云端快照并广播其他标签页。
4. 失败：`NET/TIMEOUT/SERVER` 只更新状态并按 1s→2s→…→60s 退避重试，联网立即重试；**任何失败都不删除本地数据**。`401` 清除 token 并降级为未登录，本地数据保留。
5. 多标签页：BroadcastChannel `flame:changed` 广播 `local-change`（持锁标签页负责 push）与 `repository-updated`（其余标签页从 IDB 重载 store）。
6. 显式操作（Settings → Sync）：「上传到云端」使用 overwrite；「恢复上一版本」应用 prev 后 overwrite 写回，使之成为最新；「从云端恢复」「导入备份」前都会把当前本地快照存入 conflicts；导入的 v1 备份按原字节保留，导出/导入往返字节一致。

meta store 键：`token`、`revision`、`dirty`、`autoSync`、`lastSyncedAt`。

## QWeather 接入

- 在 **Settings → Weather** 填写自己的 QWeather API Key、账号专属 API Host（在[和风天气控制台 → 设置](https://console.qweather.com/setting) 中复制，形如 `h2a9cf3mhs.xy.qweatherapi.com`）、城市搜索或手填 6–9 位 `locationId`、单位（℃/℉）。配置存入 `config.weather` 并随快照同步到各设备。

> **API Host 说明**：和风天气自 2026 年起逐步停用 `devapi.qweather.com`、`api.qweather.com`、`geoapi.qweather.com` 等公共域名。`/v7/weather/now` 目前仍可临时走 `devapi.qweather.com`，但 **GeoAPI 城市搜索（`/geo/v2/city/lookup`）必须使用账号专属 API Host**——在公共域名上会返回 404，旧的 `geoapi.qweather.com/v2/city/lookup` 会返回 403 Security Restriction。因此城市搜索前请先在天气设置里填写 API Host。

- 请求：`GET https://{host}/v7/weather/now?location={locationId}&lang=en`，请求头 `X-QW-Api-Key`，`AbortSignal.timeout(8000)`；城市搜索走 `/geo/v2/city/lookup`。
- 缓存：IndexedDB `cache` store，key `wx:{locationId}:en`，TTL 600s；上游失败回退缓存并显示 `stale` +「Updated xm ago」；首次使用无缓存且上游失败则隐藏组件。
- 错误分类：`WX_TIMEOUT` / `WX_AUTH` / `WX_RATELIMIT` / `WX_UPSTREAM` / `WX_CONFIG`，错误提示不透传上游原始响应体。
- CORS 兜底：浏览器直连因 CORS/网络失败时自动改走 `GET /api/weather/passthrough`（携带 Bearer token 与 `X-QW-Api-Key`），业务层无感知。

## PWA 与离线

- 安装元数据：`app/public/manifest.json`（standalone、图标 192/512 与 maskable、快捷方式）与 `app/public/icons/pwa-*.png`；`index.html` 声明 manifest、theme-color 与 iOS standalone 元标签。
- Service Worker：模板位于 `app/pwa/sw.js`，由 `vite.config.ts` 在**生产构建**时输出到 `/sw.js` 并注入构建版本号；开发模式不注册。
- 缓存策略：安装时预缓存 `/index.html`、构建产物 JS/CSS、字体、manifest 与图标；页面导航网络优先、离线回退缓存的 `/index.html`；同源静态资源缓存优先并运行时补充缓存；`/api/*` 与跨域请求（和风天气）直接透传且**不缓存**。
- 更新：新构建生成新的 `/sw.js`（`_headers` 设置为 no-cache），安装后自动激活并接管页面；已受控页面收到版本变更时在前端提示刷新。
- 离线可用性：应用外壳、背景本地素材、设置与业务数据均在浏览器本地（IndexedDB/localStorage）；离线期间继续本地编辑，恢复网络后由前端同步引擎补传，Worker 不参与除鉴权与快照同步之外的逻辑。
- 入口：`app/src/libs/pwa.ts` 注册并管理安装提示与状态；设置 → 应用与登录 → 「安装为应用（PWA）」可查看状态并触发安装。

## AI 批量导入与 Skill

- Skill 源文件：`skills/flame-data-import/SKILL.md`（含 frontmatter 与字段规范），构建时通过 `?raw` 内联到前端；页面位于 **设置 → AI 导入**，可预览并一键复制，也支持「复制 Skill + 当前数据」把现有应用/书签一并给 AI 做去重参考。
- 导入格式：`format: "flame-import"`、`version: 1`，顶层仅允许 `apps`、`categories`；应用与书签支持 `name` / `url` / `icon` / `description` / `pinned`，应用还支持 `group`（分组名，自动创建或合并同名分组）。站点自动生成 ID、时间戳与排序号，拒绝表外字段与危险协议（`javascript:`、`data:`、`vbscript:`、`file:`）。
- 粘贴解析：支持直接 JSON、Markdown 代码块，以及带说明文字的 AI 回复；自动识别 `schemaVersion` 备份 JSON 并走备份导入流程。
- 导入方式：**合并**（保留现有数据，应用按网址去重并按 `group` 加入/新建分组，分类按名称合并且书签在分类内按网址去重）与**替换**（替换现有应用、应用分组与书签，主题/设置/搜索引擎不变，替换前自动写入 `before-import` 冲突备份）。
- 导入通过单次 `IMPORT_CONTENT` action 更新 Redux，经现有 Persistence Middleware 落 IndexedDB；未登录也可本地导入，登录后按现有同步/冲突协议推送；全部逻辑在前端，Worker 无改动。
- 核心实现：`app/src/libs/aiImport.ts`（解析/校验/合并）、`app/src/libs/aiSkill.ts`、`app/src/libs/syncEngine.ts#importDataText`、`app/src/components/Settings/AiImportSettings/`。

## 安全说明与已知边界

- 单用户模型，无多用户/权限体系；应用/书签/分类不再有公开/隐藏可见性，本地编辑也不依赖登录——`FLAME_TOKEN` 只用于校验云端读写权限，登录接口按计划使用普通字符串比较（非常量时间，单用户自托管下时序攻击不可观测）。
- token 存于浏览器 IndexedDB 的 meta store，**不在** localStorage；但本地存储无法防 XSS。已审计前端无 `dangerouslySetInnerHTML`；自定义 CSS 以 `<style>` 文本注入（原 Flame 能力），属于已知残余风险：恶意自定义 CSS 可外联资源，但不会执行脚本。
- QWeather API Key 按计划随快照存入 KV `latest`/`prev` 与 `GET /api/sync` 响应；如需要同等隔离，可按 PLAN §8 的升级路径移至各设备本地 meta store。
- 原 Flame 的 JWT 会话时长、Docker/K8s label 同步、socket.io 推送、`/uploads` 静态目录已移除。
- Worker 持久化依赖 KV 最终一致性；双设备毫秒级并发 push 由 baseRevision→409→LWW+冲突备份协议兜底，最坏情况损失最近一次成功同步前的编辑。
- 浏览器直连 QWeather 的 CORS 放行需真实账号 Key 验证；本地验证使用 Playwright mock 上游（含预检）通过，并已实现透传兜底路由。获得真实 Key 后建议按下方清单实测一次。

## 测试与验证记录

本地已执行并通过：

- `pnpm test`：2 个测试文件 22 个用例全绿
  - `test/api.test.ts`：health/未知 API/405；登录成功、错误 token、缺 Bearer、非 JSON；无快照/无历史 404；revision 递增与 prev 历史；overwrite 记历史；登录返回当前 revision；409 CONFLICT 后重试成功；409 SCHEMA_MISMATCH；非法快照；413（>5 MiB、登录 >64 KiB）；深度 >10；非法 JSON/错误 Content-Type。
  - `test/frontend-libs.test.ts`：v0 旧数据（数字 id、旧 weatherapi 配置）→ v1 迁移且不泄漏旧密钥字段；v1 幂等；未来版本拒绝；QWeather 响应映射、Host 白名单与 locationId 校验。
- `pnpm check`：格式、lint、Worker 类型检查全绿；`pnpm exec tsc -p app/tsconfig.json --noEmit` 通过；`pnpm build` 通过。
- 浏览器端到端（headless Chrome + 本地 dev server，Playwright 驱动，验证后已清理临时脚本与本地 KV）：
  - 直接访问 `/settings/app`、登录、新浏览器登录后自动拉取云端快照；
  - 添加应用 → 防抖后 `PUT /api/sync` 成功（revision+1）→ 刷新后 IndexedDB 恢复；添加分类/书签正常；
  - 两个独立浏览器 profile 模拟双设备：B 离线编辑 → A 在线写入 → B 恢复联网后 409 触发冲突 → 云端较新版本自动应用并通知 → 本地版本进入 conflict backups 且可下载（JSON 内含本地编辑）→「Restore previous version」成功回退并更新 UI 与云端 revision；
  - 多标签页 BroadcastChannel：标签页 1 新增应用，标签页 2 自动刷新显示；
  - 导出 JSON → 修改数据 → 导入备份 → 覆盖云端并恢复界面，再次导出与首次导出的文件**字节完全一致**；
  - 天气：mock QWeather `/v7/weather/now` 直连（含 CORS 预检）→ 保存设置后 Widget 显示温度/云量 → 使缓存过期并让上游 500 → 页面显示缓存值与「Updated xm ago」stale 角标。

### 双设备验证方案（开发说明）

无需两套部署：同一台机器上使用两个**独立浏览器 profile / 匿名上下文**（各自独立 IndexedDB）访问同一 dev server，用同一 token 登录即可模拟两台设备。要验证冲突：

1. 两个 profile 都登录并完成一次同步；
2. B 切到 DevTools Offline（或系统断网）后修改数据；
3. A 在线修改并等待自动同步（或点击 Sync now）；
4. B 恢复联网，同步引擎自动触发 push→409→LWW：较新一方保留，较旧一方自动进入 **Settings → Sync → Conflict backups**，可下载 JSON；
5. 在 Sync 面板点击 **Restore previous version** 验证回退到上一云端版本。

## 完成状态（2026-12-29）

| 阶段                      | 状态                    | 备注                                                                                                                                                                                                       |
| ------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0 工具链                 | ✅                      | 原脚手架 `check/test` 绿                                                                                                                                                                                   |
| P1 审计与契约冻结         | ✅                      | 产出 [移植清单.md](./移植清单.md)，冻结 `schemaVersion: 1`                                                                                                                                                 |
| P2 Worker API + KV        | ✅                      | 16 个 Worker 用例全绿，KV latest/prev、409/SCHEMA_MISMATCH/overwrite、prev 路由、限流大小校验                                                                                                              |
| P3 React SPA 迁移         | ✅                      | Vite + React 18 构建通过，IndexedDB repository、迁移链与 fixtures、本地化 action-creators                                                                                                                  |
| P4 Sync Engine 与设置面板 | ✅                      | 七项操作、冲突 LWW+备份、恢复上一版本、导出/导入字节一致、Web Locks/BroadcastChannel，双 profile 验证通过                                                                                                  |
| P5 QWeather               | ✅（真实 Key 实测待补） | 表单、直连+mock 预检、城市搜索逻辑、缓存 TTL、stale-on-error、透传兜底均已实现；真实账号 CORS 需用户 Key 验证                                                                                              |
| P6 集成验收与部署         | ✅                      | 本地构建、全量测试、浏览器 E2E 回归完成；2026-12-30 完整汉化并部署到 https://cf-flame.asdax.workers.dev （Version 6de486b5-9b18-4bfe-87e2-107ae97da249），生产 `/api/health`、SPA 路由与中文页面已在线验证 |

**下一步**：站点已上线，使用 `FLAME_TOKEN` 登录后配置真实 QWeather Key/Host 并验证一次直连（若被 CORS 拦截会自动走透传兜底）；随后按「单用户双设备试用一周无数据丢失」完成最终验收。
