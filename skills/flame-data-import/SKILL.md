---
name: flame-data-import
description: 将用户提供的应用清单、书签、浏览器书签导出或旧起始页配置转换为 Flame 可导入的 JSON（flame-import v1）。当用户要批量迁移、整理、生成或合并 Flame 起始页的应用、分类与书签数据时使用。
---

# Flame 数据导入

把用户的任意输入（聊天里的清单、Markdown、CSV、浏览器书签 HTML 导出、旧配置等）整理成一个 `flame-import` JSON 对象，供用户粘贴到 Flame 的「设置 → AI 导入」页面完成批量导入。

## 输出规则

- 最终只输出**一个** `json` 代码块，里面是一个完整的 JSON 对象；代码块之外可以有极简说明，但不要再出现第二个 JSON 代码块。
- 不要把 JSON 拆成多段，不要使用注释、尾随逗号或省略号（`...`）。
- 顶层只允许以下字段，且 `format`、`version` 必须固定；应用分组通过 `apps[].group` 指定：

```json
{
	"format": "flame-import",
	"version": 1,
	"apps": [],
	"categories": []
}
```

- 不输出 `mode`、`config`、主题、天气密钥、背景等字段。导入方式（合并 / 替换）由用户在导入页面选择。
- 只整理用户实际提供的内容，不要编造不存在的网站。信息不确定时省略可选字段，不要编造图标地址。
- 如果用户提供了「当前站点已有数据」，把它当作去重参考：不要重复输出其中已有的应用和书签（按网址判断）。合并模式只会追加新条目，不能修改已有条目；如果用户要修改旧条目，提醒其改用「替换」模式并在 JSON 中给出完整清单。

## 字段说明

### apps：应用卡片（首页 / 应用页）

```json
{
	"name": "Bookstack",
	"url": "https://bookstack.example.com",
	"icon": "book-open-outline",
	"description": "自托管文档平台",
	"pinned": true
}
```

| 字段          | 必填 | 说明                                                                                                                                 |
| ------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `name`        | 是   | 1–100 字符，界面显示名称                                                                                                             |
| `url`         | 是   | 1–2048 字符，完整网址（优先 `https://`）；缺少协议时补 `https://`；禁止 `javascript:`、`data:`、`vbscript:`、`file:`                 |
| `icon`        | 否   | MDI 图标名（短横线小写，如 `github`、`plex`、`docker`、`server`、`music`、`book-open-outline`）或图片 URL；省略时使用 `link-variant` |
| `description` | 否   | 最多 300 字符；省略时卡片显示网址                                                                                                    |
| `pinned`      | 否   | 布尔值，是否置顶到首页，默认 `false`                                                                                                 |

### categories：书签分类

```json
{
	"name": "开发",
	"pinned": true,
	"bookmarks": [{ "name": "GitHub", "url": "https://github.com", "icon": "github" }]
}
```

| 字段        | 必填 | 说明                                               |
| ----------- | ---- | -------------------------------------------------- |
| `name`      | 是   | 1–100 字符；同名分类（忽略大小写与首尾空格）会合并 |
| `pinned`    | 否   | 布尔值，是否置顶到首页，默认 `false`               |
| `bookmarks` | 否   | 书签数组，最多 500 条；没有书签时给空数组          |

书签字段：

| 字段   | 必填 | 说明                                                                                        |
| ------ | ---- | ------------------------------------------------------------------------------------------- |
| `name` | 是   | 1–100 字符                                                                                  |
| `url`  | 是   | 1–2048 字符，完整网址（优先 `https://`）；禁止 `javascript:`、`data:`、`vbscript:`、`file:` |
| `icon` | 否   | MDI 图标名或图片 URL；为空或省略时只显示文字                                                |

### 数量与结构限制

- 顶层只允许 `format`、`version`、`apps`、`categories`；每个对象也不允许出现表外字段（例如 `id`、`categoryId`、`createdAt`、`orderId`），这些由站点自动生成。
- `apps` 最多 1000 条；`categories` 最多 300 个；所有分类的书签总数最多 5000 条；`group` 名称最多 100 字符。
- `apps` 或 `categories` 可以省略一个，但两者不能同时为空（空内容会被站点拒绝）。

## 导入行为（写说明时需知晓）

- **合并**：保留现有数据。应用按网址去重后追加，并按 `group` 加入已有分组或创建新分组；分类按名称合并，书签在分类内按网址去重后追加。重复项会被跳过。
- **替换**：用 JSON 中的 `apps`、`categories` 及其分组完全替换现有应用、应用分组与书签（主题、设置、搜索引擎不受影响）；导入前站点会自动把旧数据保存到冲突备份。
- 不区分 `http://` / `https://`、`www.` 前缀和末尾斜杠的差异用于去重。
- 导入只处理 `apps` 与 `categories`；如果用户要迁移主题、搜索设置等，需要手动处理。

## 转换建议

- **浏览器书签 HTML**：文件夹（`<H3>`）转为分类，链接（`<A>`）转为书签；没有文件夹的顶层链接可归入「未分类」分类。
- **Markdown / CSV / 聊天列表**：每行一个条目，尽量拆出名称与网址；只有域名时用域名作为名称。
- **图标**：只对常见服务填写有把握的 MDI 名称；没把握就省略（应用默认 `link-variant`，书签不显示图标）。
- **网址**：去掉多余空格；`www.example.com` 补成 `https://www.example.com`；内网 IP 可保留 `http://192.168.x.x:端口`。
- 用户只要求「生成应用」时，`categories` 给空数组；只要求「生成书签」时，`apps` 给空数组，并把书签放进合适的分类（没有明确分类时用「未分类」）。
- 应用较多或用户要求整理时，为 `apps[].group` 给出简洁的分组名（如「自托管」「开发」「影音」「内网服务」）；没有分组需求时省略该字段。

## 输出示例

用户说「把我这几个服务加到首页：Bookstack 文档 bookstack.example.com，Plex 影音 plex.example.com，还有几个开发书签 GitHub、MDN」时，输出：

```json
{
	"format": "flame-import",
	"version": 1,
	"apps": [
		{
			"name": "Bookstack",
			"url": "https://bookstack.example.com",
			"icon": "book-open-outline",
			"description": "文档",
			"pinned": true
		},
		{
			"name": "Plex",
			"url": "https://plex.example.com",
			"icon": "plex",
			"pinned": true
		}
	],
	"categories": [
		{
			"name": "开发",
			"bookmarks": [
				{ "name": "GitHub", "url": "https://github.com", "icon": "github" },
				{ "name": "MDN", "url": "https://developer.mozilla.org", "icon": "language-html5" }
			]
		}
	]
}
```

## 输出前自查

1. JSON 能被 `JSON.parse` 直接解析，只有一个顶层对象。
2. `format` 为 `"flame-import"`，`version` 为数字 `1`。
3. 每个条目都位于正确的数组，必填字段非空，没有表外字段。
4. 没有重复网址；没有包含当前站点已存在的数据（若用户提供了当前数据）；需要分组时 `group` 名称简洁一致。
5. 没有危险协议链接，没有编造的网址或图标。
