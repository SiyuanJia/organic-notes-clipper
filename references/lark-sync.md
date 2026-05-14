# Lark Sync

Organic Notes syncs through the local service and local `lark-cli`.

```txt
Browser -> local Node service -> lark-cli -> Feishu/Lark Base
```

## Required Local State

- Node.js 18+
- `lark-cli`
- `lark-cli auth login` completed
- `lark.config.json` with either existing Base/Table IDs or values created by the setup wizard
- 302.ai API key in `lark.config.json` or `THIRTY_TWO_AI_API_KEY`

## 302.ai

The current default chain does not use a cloud function.

- Crawl: `POST https://api.302.ai/unifuncs/api/web-reader/read`
- AI extraction: `POST https://api.302.ai/v1/chat/completions`

`crawler.apiKey` and `aiExtraction.apiKey` can be the same 302.ai key.

## First-Run Setup

The frontend setup wizard can:

- detect `lark-cli`
- detect login status
- configure an existing Base and table
- create a new Base and table through `lark-cli`
- set category and source-platform options

On first sync, the user must see or confirm the category and source-platform options. If Base/Table is already configured but `setupOptionsConfirmed` is false or missing, open the setup wizard directly on the options step instead of silently using defaults.

Default options are only starting points:

- Article categories: AI 技术、Agent、工程实践、产品设计、工具效率、商业观察、行业动态、博客长文、观点思考、其他
- Source platforms: 微信公众号、知乎、小红书、官网、个人博客、其他

The project writes `lark.config.json` locally. Never copy this file into a skill template or user-visible answer.

## Attachments

After record upsert, the server uploads original article Markdown to the `原文附件` field. If the upsert response does not include `record_id`, the server searches by `本地文章 ID` and uploads to the matched record.
