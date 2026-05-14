# Troubleshooting

## Port 4173 Is In Use

Do not kill processes without user approval. Use `lsof -ti tcp:4173` only to inspect. `scripts/start_service.py` reports port occupation and exits.

## lark-cli Missing Or Not Logged In

Run:

```bash
lark-cli auth status
lark-cli auth login
```

If permissions fail during Base operations, the user may need to re-authenticate or ensure their Feishu account can edit the target Base.

## 302.ai Key Missing

Use either:

```json
"crawler": { "apiKey": "..." },
"aiExtraction": { "apiKey": "..." }
```

or:

```bash
THIRTY_TWO_AI_API_KEY="..." npm start
```

The same 302.ai key can be used for both crawler and AI extraction.

The same key is also used by `ask_index.py` and `ask_article.py`, through the shared `organic_notes_ai.py` helper.

## Crawl Returns Invalid JSON

The 302.ai web reader may return Markdown/text rather than JSON. Current project code accepts text responses for `/api/crawl`.

## Attachment Not Uploaded

Confirm the Base has `原文附件` as an attachment field. If a new record was created and the upsert response omitted `record_id`, current project code searches by `本地文章 ID` before uploading the attachment.

## Do Not Expose Secrets

Never print full values from:

- `lark.config.json`
- `baseToken`
- 302.ai API keys
- `.organic-notes-index.json` if user content is sensitive
