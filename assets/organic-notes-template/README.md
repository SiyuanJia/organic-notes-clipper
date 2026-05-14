# Organic Notes

Organic Notes 是一个本地个人文章剪藏工具，用来把文章摘录、个人思考和飞书多维表格剪藏库连接起来。

当前版本定位为 **本地个人版**：应用需要在本机或你自己的私有服务器上启动，并通过本地 `lark-cli` 把文章信息、摘录笔记和 AI 提炼结果同步到你的飞书多维表格。

## 核心能力

- 抓取文章内容，并保存到浏览器本地。
- 在文章页一边阅读原文，一边摘录文字或图片到右侧笔记栏。
- 支持富文本编辑、摘录块排序、自动保存。
- 一键同步到飞书多维表格，形成结构化个人剪藏库。
- 本地服务直连 302.ai：抓取文章，并在同步时生成文章分类、全文摘要、深度洞察。
- 同步时把爬取原文保存为 Markdown 附件，上传到对应飞书记录。
- 同步后维护本地 `index.md` 和 `.organic-notes-index.json` 轻量索引，便于后续检索。
- 支持保存 PDF、复制 Markdown，便于归档或二次整理。

## 文章页设计

新版文章页采用“阅读主画布 + 笔记侧栏”的结构。

桌面端：

- 左侧是文章切换栏，用于快速切换已抓取文章。
- 中央是原文阅读画布，是页面的视觉核心。
- 右侧是笔记侧栏，用于摘录、编辑和同步飞书。
- 阅读区和笔记区使用柔和纸色背景、低对比滚动条和有机绿主题边框，减少长时间阅读的视觉负担。

移动端：

- 保留“原文内容 / 思考记录”Tab 切换。
- 不启用左右分栏，避免原文、笔记、软键盘和工具栏互相挤压。

## 飞书剪藏库

同步到飞书后，每篇文章会成为多维表格中的一条记录。当前推荐字段如下：

| 字段 | 说明 |
| --- | --- |
| 标题 | 文章标题 |
| Highlight 笔记 | 摘录和手写笔记的纯文本版本 |
| 文章分类 | AI 提炼生成，多选 |
| 全文摘要 | AI 提炼生成 |
| 深度洞察 | AI 提炼生成 |
| 原文链接 | 文章 URL |
| 来源平台 | 根据 URL 判断，识别不到时写入“其他” |
| 抓取时间 | 本地抓取或同步时间 |
| 文章日期 | 原文日期或抓取日期 |
| 封面图 | 封面图 URL |
| 摘录笔记(md版) | Markdown 版本的摘录笔记 |
| 原文附件 | 爬取原文的 Markdown 附件 |
| 本地文章 ID | 根据文章生成的本地标识 |
| 同步时间 | 最近一次同步时间 |

默认文章分类：

```txt
AI 技术、Agent、工程实践、产品设计、工具效率、商业观察、行业动态、博客长文、观点思考、其他
```

默认来源平台：

```txt
微信公众号、知乎、小红书、官网、个人博客、其他
```

`其他` 会作为兜底选项自动保留。

## 快速开始

### 环境要求

- Node.js 18+
- 飞书 CLI：`lark-cli`
- 已完成飞书 CLI 登录授权

检查或登录飞书 CLI：

```bash
lark-cli auth status
lark-cli auth login
```

### 启动应用

在项目目录中运行：

```bash
npm start
```

访问：

```txt
http://127.0.0.1:4173/
```

### 首次同步到飞书

首次点击“同步飞书”时，应用会打开配置向导：

1. 检测本地 `lark-cli` 是否可用。
2. 如果尚未登录，提示运行 `lark-cli auth login`，并提供“我已完成登录，重新检测”按钮。
3. 选择飞书多维表格配置方式：
   - 使用已有 Base：填写 `Base Token` 和 `Table ID`。
   - 自动创建新 Base：填写多维表格名称和数据表名称。
4. 设置文章分类和来源平台选项。
5. 保存配置，并继续本次同步。

配置完成后，应用会把 `baseToken`、`tableId` 和字段选项保存到本地 `lark.config.json`。下次同步会自动读取该配置，不需要重复填写。

同步成功后，项目根目录会生成或更新 `index.md` 和 `.organic-notes-index.json`。`index.md` 面向人阅读，只保存每篇入库文章的关键字段；隐藏的 JSON 索引用于脚本检索。同一篇文章再次同步时会更新原条目，不会重复追加。

## 本地个人版说明

当前同步方案依赖运行服务的那台机器：

```txt
浏览器界面 -> 本地 Node 服务 -> 本机 lark-cli -> 飞书多维表格
```

这意味着：

- 运行服务的机器需要安装并登录 `lark-cli`。
- `lark.config.json` 保存在运行服务的机器上。
- 多台电脑可以配置同一个 `Base Token / Table ID`，把文章同步到同一个飞书剪藏库。
- 手机可以访问一台已部署的个人服务，但普通手机浏览器不能直接运行 `lark-cli`。
- 如果要面向公网多用户使用，需要改成飞书 OAuth + 后端数据库的 Cloud 模式；当前版本不包含这部分。

如果你只是个人多端使用，可以把项目部署在一台常开的电脑、私有服务器或云端容器里，再用手机和其他电脑访问它。请务必加访问控制，避免别人使用你的飞书写入权限。

## 项目结构

```txt
.
├── index.html                # 页面结构
├── styles.css                # 界面样式
├── print.css                 # PDF 打印样式
├── script.js                 # 前端交互、摘录、同步触发
├── server.js                 # 本地服务、飞书配置、Base 同步
├── scripts/ask_index.py       # 基于轻量索引的模型问答
├── scripts/ask_article.py     # 基于单篇 Markdown 原文的模型问答
├── scripts/organic_notes_ai.py # 302.ai 模型调用共用模块
├── scripts/organic_notes_index.py # 本地索引读取共用模块
├── lark.config.example.json  # 本地飞书配置示例
├── mock_data.js              # Demo 文章数据
└── package.json              # 启动脚本
```

## 配置与安全

### 本地飞书配置

`lark.config.json` 用来保存本地飞书同步配置：

```json
{
  "baseToken": "app_xxx",
  "tableId": "tbl_xxx",
  "as": "user",
  "articleCategoryOptions": ["AI 技术", "Agent", "其他"],
  "sourcePlatformOptions": ["微信公众号", "知乎", "其他"],
  "crawler": {
    "enabled": true,
    "provider": "302ai",
    "endpoint": "https://api.302.ai/unifuncs/api/web-reader/read",
    "apiKey": "your_302_ai_api_key",
    "format": "md",
    "timeoutMs": 120000
  },
  "aiExtraction": {
    "enabled": true,
    "provider": "302ai",
    "endpoint": "https://api.302.ai/v1/chat/completions",
    "apiKey": "your_302_ai_api_key",
    "model": "gemini-3.1-pro-preview",
    "temperature": 0.2,
    "timeoutMs": 180000
  }
}
```

这个文件包含你的个人飞书写入配置，不应提交到代码仓库。

### 302.ai 配置

当前主链路不依赖云函数。浏览器只调用本地服务，本地服务再使用你配置的 302.ai Key 调用两个接口：

```txt
文章抓取：POST https://api.302.ai/unifuncs/api/web-reader/read
AI 提炼：POST https://api.302.ai/v1/chat/completions
```

`crawler.apiKey` 和 `aiExtraction.apiKey` 可以填写同一个 302.ai Key。也可以不写入配置文件，改用环境变量启动：

```bash
THIRTY_TWO_AI_API_KEY="你的 302.ai API Key" npm start
```

## 当前限制与后续方向

当前版本适合个人本地或私有部署使用，暂不作为公网多用户 SaaS。

已知限制：

- 未同步草稿保存在当前浏览器的 `localStorage`，不会自动跨设备同步。
- 不同设备同步同一篇文章时，如果没有共享同一条飞书记录 ID，可能出现重复记录。
- 手机端可以访问已部署的个人服务，但不能在手机浏览器里直接运行 `lark-cli`。

后续可以补充：

- 按原文链接或本地文章 ID 查重后再同步。
- 多端草稿同步。
- Cloud 模式：飞书 OAuth、用户数据库、多人配置隔离。

## License

MIT
