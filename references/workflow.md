# Workflow

## Required User Framing

At the beginning of create/start/clip flows, explain Organic Notes in user-facing terms before asking for a directory:

```txt
Organic Notes 的剪藏库由两部分组成：
1. 本地 Organic Notes 项目：启动一个前端页面和本地服务，用来抓取文章、摘录、编辑笔记、调用 302.ai、通过 lark-cli 同步。
2. 你的飞书多维表格：真正的结构化剪藏库，每篇文章是一条记录，附件里保存原文 Markdown。

正式使用前，Skill 会检查 Node.js、飞书 CLI 安装和登录态，并引导配置 302.ai Key；首次同步时会确认飞书 Base/Table、文章分类选项和来源平台选项。

后续同步成功后，本地还会维护 .organic-notes-index.json，用来支持“基于剪藏库回答”的轻量检索问答。
```

Do not imply the skill will create an unrelated database. Do not let the user believe they only need to paste an article into chat. The clipping workflow happens in the frontend UI.

## Create A Library

Use this when the user says things like "帮我创建一个剪藏库", "安装 Organic Notes", or "创建本地剪藏项目".

1. Explain the two-part library model above.
2. Ask or infer where to place the local Organic Notes project template.
3. Run `scripts/bootstrap_project.py TARGET_DIR`.
4. Run `scripts/check_environment.py --project TARGET_DIR`.
5. If Node.js or `lark-cli` is missing, explain the missing dependency.
6. If `lark-cli` is not logged in, ask the user to run `lark-cli auth login`, then rerun the check.
7. Start the service with `scripts/start_service.py --project TARGET_DIR`.
8. Give the returned URL and say the next action is to open the page, paste an article URL, make highlights, then click sync.
9. Explain that first sync will guide any missing setup: Feishu Base/Table, 302.ai key, category options, and source-platform options.
10. Tell the user that after at least one successful sync, they can ask natural-language questions from the clipping library.

## Clip An Article

Use this when the user says things like "我要收藏文章到剪藏库" or "帮我启动剪藏工具".

1. Check whether the service is running or start it.
2. Give the local URL.
3. Tell the user the clipping operation is done in the frontend: paste article URL, review the article, make highlights, edit notes, and click sync.
4. Explain that first sync will check `lark-cli` installation/login, Base/Table config, category options, source-platform options, and 302.ai keys.
5. Sync uses the local service, 302.ai, and local `lark-cli`.

If the user sends only an article URL in chat, respond with the frontend workflow instead of directly extracting it, unless they explicitly ask for a one-off summary outside the library.

## Answer From The Library

Use this when the user asks a natural-language question about the clipping library, such as "agentic coding 方面现在有什么进展".

Run:

```bash
python3 scripts/ask_index.py "用户问题" --project <project_dir>
```

Return the model-generated answer and citations. If the user asks to continue with a specific cited article, ask for or locate that article's Markdown file, then run `ask_article.py`.
