---
name: organic-notes-clipper
description: Use when the user wants to create, run, configure, troubleshoot, or search an Organic Notes local personal article clipping library that captures web articles, records highlights, syncs to Feishu/Lark Base through lark-cli, uploads original Markdown attachments, and keeps a local searchable index.
---

# Organic Notes Clipper

Organic Notes is a local personal clipping tool: browser UI -> local Node service -> local `lark-cli` -> Feishu/Lark Base. Use this skill to bootstrap a clean project, verify the local environment, start the service, guide first-run configuration, and search the local index.

## Opening Protocol

Before asking where to create a project or accepting article content, explain the product model:

- The clipping library is built on the user's own Feishu/Lark Base, not a generic database.
- The local Organic Notes project provides the web UI, crawler, highlighting editor, sync service, attachment upload, and local lightweight index.
- Feishu/Lark Base stores the structured library. `.organic-notes-index.json` supports later Q&A over synced articles.
- The normal workflow is: start local service -> check `lark-cli` installation/login and 302.ai key -> open frontend URL -> paste article URL -> highlight/edit notes -> first sync confirms Feishu Base/Table plus category/source options -> sync to Feishu -> ask questions from the local index.

If the user wants to save an article, do not treat a pasted article URL or article text as the clipping workflow by itself. Guide them to the frontend unless they explicitly ask for a one-off analysis outside the library.

After starting the service, always give the URL and name the next choices: use the frontend to clip/sync, or after syncing ask a question such as "基于我的剪藏库回答……".

## Task Routing

- **Create a clipping library**: run `scripts/bootstrap_project.py`, then `scripts/check_environment.py`, then `scripts/start_service.py`.
- **Save or clip an article**: ensure the service is running, return the local URL, and tell the user to use the frontend to crawl, highlight, edit, and click sync.
- **Configure Feishu sync**: use the app's setup wizard or edit `lark.config.json`; read `references/lark-sync.md` if fields, CLI login, Base creation, or 302.ai keys are involved.
- **Answer from the lightweight index**: run `scripts/ask_index.py "<question>" --project <project_dir>` when the user asks a natural-language question about the clipped library.
- **Answer from one full article**: run `scripts/ask_article.py "<question>" --project <project_dir> --article-md <file>` after the user chooses a specific article and a Markdown file is available.
- **Debug failed sync/crawl**: start with `scripts/check_environment.py`; then read `references/troubleshooting.md`.

## Guardrails

- Treat this as a local personal app, not a public SaaS. Do not imply ordinary web users can run `lark-cli` in their browsers.
- Never copy or expose a user's `lark.config.json`, `index.md`, `.organic-notes-index.json`, `.organic-notes-tmp/`, API keys, Base Token, or Table ID.
- When copying the template, exclude `.git/`, `node_modules/`, `.DS_Store`, `lark.config.json`, `index.md`, `.organic-notes-index.json`, and `.organic-notes-tmp/`.
- Do not kill an existing process on port `4173` without asking. `scripts/start_service.py` reports an occupied port instead of killing it.
- For remote/private deployment, remind the user to add access control because the service can write to their Feishu Base.

## References

- `references/workflow.md`: end-to-end user flows and trigger phrases.
- `references/lark-sync.md`: Feishu CLI, Base setup, 302.ai keys, and sync behavior.
- `references/base-schema.md`: current Feishu Base fields and default options.
- `references/local-index.md`: `index.md`, `.organic-notes-index.json`, and search behavior.
- `references/troubleshooting.md`: common errors and fixes.

## Scripts

- `scripts/bootstrap_project.py TARGET_DIR`: copy the Organic Notes template to a new project directory.
- `scripts/check_environment.py --project PROJECT_DIR`: check Node.js, `lark-cli`, login status, config, and generated index files.
- `scripts/start_service.py --project PROJECT_DIR [--port 4173]`: start `npm start` if the port is free and return the local URL.
- `scripts/ask_index.py QUESTION --project PROJECT_DIR`: use the configured 302.ai chat model to answer from the lightweight index and return citations.
- `scripts/ask_article.py QUESTION --project PROJECT_DIR --article-md FILE`: use the configured 302.ai chat model to answer from one Markdown article.
- `scripts/organic_notes_ai.py`: shared 302.ai config and chat helper used by ask scripts.
- `scripts/organic_notes_index.py`: shared local index loader used by ask scripts.
