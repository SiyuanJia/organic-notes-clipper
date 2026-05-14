const fs = require('fs');
const http = require('http');
const path = require('path');
const { execFile } = require('child_process');

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';
const ROOT = __dirname;
const CONFIG_PATH = path.join(ROOT, 'lark.config.json');
const INDEX_PATH = path.join(ROOT, 'index.md');
const INDEX_JSON_PATH = path.join(ROOT, '.organic-notes-index.json');
const TEMP_DIR = path.join(ROOT, '.organic-notes-tmp');
const DEFAULT_302_CHAT_ENDPOINT = 'https://api.302.ai/v1/chat/completions';
const DEFAULT_302_WEB_READER_ENDPOINT = 'https://api.302.ai/unifuncs/api/web-reader/read';
const DEFAULT_GEMINI_MODEL = 'gemini-3.1-pro-preview';
const DEFAULT_ARTICLE_CATEGORY_OPTIONS = [
    'AI 技术',
    'Agent',
    '工程实践',
    '产品设计',
    '工具效率',
    '商业观察',
    '行业动态',
    '博客长文',
    '观点思考',
    '其他'
];
const DEFAULT_SOURCE_PLATFORM_OPTIONS = [
    '微信公众号',
    '知乎',
    '小红书',
    '官网',
    '个人博客',
    '其他'
];
const SELECT_HUES = [
    'Blue',
    'Wathet',
    'Green',
    'Yellow',
    'Orange',
    'Purple',
    'Turquoise',
    'Lime',
    'Carmine',
    'Gray'
];
const FIELD_ORDER = [
    'title',
    'notesText',
    'articleCategories',
    'fullSummary',
    'deepInsights',
    'originalUrl',
    'sourcePlatform',
    'crawledAt',
    'articleDate',
    'coverUrl',
    'notesMarkdown',
    'originalAttachment',
    'localArticleId',
    'syncedAt'
];

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.svg': 'image/svg+xml'
};

const DEFAULT_FIELD_MAP = {
    title: '标题',
    originalUrl: '原文链接',
    sourcePlatform: '来源平台',
    articleCategories: '文章分类',
    fullSummary: '全文摘要',
    deepInsights: '深度洞察',
    crawledAt: '抓取时间',
    articleDate: '文章日期',
    coverUrl: '封面图',
    notesMarkdown: '摘录笔记(md版)',
    originalAttachment: '原文附件',
    notesText: 'Highlight笔记',
    localArticleId: '本地文章 ID',
    syncedAt: '同步时间'
};

function sendJson(res, status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data, null, 2));
}

function readRequestBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => {
            body += chunk;
            if (body.length > 2 * 1024 * 1024) {
                req.destroy(new Error('Request body is too large'));
            }
        });
        req.on('end', () => resolve(body));
        req.on('error', reject);
    });
}

function readConfigFile() {
    if (!fs.existsSync(CONFIG_PATH)) return {};
    try {
        return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    } catch (error) {
        error.code = 'CONFIG_PARSE_ERROR';
        throw error;
    }
}

function normalizeOptions(options, fallback) {
    const source = Array.isArray(options) ? options : fallback;
    const normalized = [];
    source.forEach(item => {
        const value = String(item || '').trim();
        if (value && !normalized.includes(value)) normalized.push(value);
    });
    if (!normalized.includes('其他')) normalized.push('其他');
    return normalized;
}

function withDefaults(config) {
    const articleCategoryOptions = normalizeOptions(
        config.articleCategoryOptions || config.aiExtraction?.categoryOptions,
        DEFAULT_ARTICLE_CATEGORY_OPTIONS
    );
    const sourcePlatformOptions = normalizeOptions(config.sourcePlatformOptions, DEFAULT_SOURCE_PLATFORM_OPTIONS);
    return {
        ...config,
        articleCategoryOptions,
        sourcePlatformOptions,
        setupOptionsConfirmed: Boolean(config.setupOptionsConfirmed),
        fieldMap: {
            ...DEFAULT_FIELD_MAP,
            ...(config.fieldMap || {})
        },
        crawler: {
            enabled: true,
            provider: '302ai',
            endpoint: DEFAULT_302_WEB_READER_ENDPOINT,
            format: 'md',
            timeoutMs: 120000,
            apiKey: '',
            ...(config.crawler || {})
        },
        aiExtraction: {
            enabled: true,
            provider: '302ai',
            endpoint: DEFAULT_302_CHAT_ENDPOINT,
            model: DEFAULT_GEMINI_MODEL,
            timeoutMs: 180000,
            temperature: 0.2,
            apiKey: '',
            ...(config.aiExtraction || {}),
            categoryOptions: articleCategoryOptions
        }
    };
}

function loadConfig() {
    const config = withDefaults(readConfigFile());
    if (!config.baseToken || !config.tableId) {
        const err = new Error('Feishu Base is not configured yet.');
        err.code = 'SETUP_REQUIRED';
        throw err;
    }
    return config;
}

function saveConfig(config) {
    const current = readConfigFile();
    const merged = withDefaults({
        ...current,
        ...config,
        fieldMap: {
            ...DEFAULT_FIELD_MAP,
            ...(current.fieldMap || {}),
            ...(config.fieldMap || {})
        }
    });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(merged, null, 2) + '\n', 'utf8');
    return merged;
}

function addField(record, fieldMap, key, value) {
    const fieldName = fieldMap[key];
    if (!fieldName) return;
    if (value === undefined || value === null || value === '') return;
    record[fieldName] = value;
}

function ensureOptionValue(value, options) {
    if (!value) return '其他';
    return options.includes(value) ? value : '其他';
}

function buildRecord(payload, config) {
    const record = {};
    const article = payload.article || {};
    const notes = payload.notes || {};
    const ai = payload.ai || {};
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

    addField(record, config.fieldMap, 'title', article.title);
    addField(record, config.fieldMap, 'originalUrl', article.url);
    addField(record, config.fieldMap, 'sourcePlatform', ensureOptionValue(article.sourcePlatform, config.sourcePlatformOptions));
    addField(record, config.fieldMap, 'articleCategories', ai.articleCategories);
    addField(record, config.fieldMap, 'fullSummary', ai.fullSummary);
    addField(record, config.fieldMap, 'deepInsights', ai.deepInsights);
    addField(record, config.fieldMap, 'crawledAt', article.crawledAt || now);
    addField(record, config.fieldMap, 'articleDate', article.date);
    addField(record, config.fieldMap, 'coverUrl', article.cover);
    addField(record, config.fieldMap, 'notesMarkdown', notes.markdown);
    addField(record, config.fieldMap, 'notesText', notes.text);
    addField(record, config.fieldMap, 'localArticleId', payload.localArticleId);
    addField(record, config.fieldMap, 'syncedAt', now);

    return record;
}

function runLarkCli(args) {
    return new Promise((resolve, reject) => {
        execFile('lark-cli', args, { cwd: ROOT, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
            if (error) {
                error.stdout = stdout;
                error.stderr = stderr;
                reject(error);
                return;
            }
            resolve({ stdout, stderr });
        });
    });
}

function runLarkCliOptional(args) {
    return new Promise(resolve => {
        execFile('lark-cli', args, { maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
            resolve({ error, stdout, stderr });
        });
    });
}

function parseJsonOutput(stdout) {
    try {
        return stdout ? JSON.parse(stdout) : {};
    } catch (error) {
        return { raw: stdout };
    }
}

async function getLarkCliStatus() {
    const version = await runLarkCliOptional(['--version']);
    if (version.error && version.error.code === 'ENOENT') {
        return {
            installed: false,
            authenticated: false,
            message: '未检测到 lark-cli，请先安装飞书 CLI。'
        };
    }
    if (version.error) {
        return {
            installed: false,
            authenticated: false,
            message: version.error.message,
            stderr: version.stderr || undefined
        };
    }

    const auth = await runLarkCliOptional(['auth', 'status']);
    if (auth.error) {
        return {
            installed: true,
            authenticated: false,
            message: '飞书 CLI 尚未登录或授权已失效，请先运行 lark-cli auth login。',
            stderr: auth.stderr || auth.stdout || undefined
        };
    }

    const authInfo = parseJsonOutput(auth.stdout);
    return {
        installed: true,
        authenticated: true,
        message: '飞书 CLI 已就绪。',
        userName: authInfo.userName,
        identity: authInfo.identity,
        tokenStatus: authInfo.tokenStatus,
        expiresAt: authInfo.expiresAt,
        version: (version.stdout || '').trim()
    };
}

function extractRecordId(result) {
    const record = result.record || result.data?.record || result.data?.items?.[0] || result.data;
    return (
        record?.record_id ||
        record?.id ||
        result.record_id ||
        result.data?.record_id ||
        result.data?.record_id_list?.[0] ||
        result.record_id_list?.[0] ||
        null
    );
}

function maskToken(value) {
    if (!value) return '';
    const text = String(value);
    if (text.length <= 10) return `${text.slice(0, 3)}...`;
    return `${text.slice(0, 6)}...${text.slice(-4)}`;
}

function getConfigStatus() {
    try {
        const config = withDefaults(readConfigFile());
        const crawlerApiKey = config.crawler?.apiKey || process.env.THIRTY_TWO_AI_API_KEY || process.env.ORGANIC_NOTES_302_API_KEY || '';
        const aiApiKey = config.aiExtraction?.apiKey || process.env.THIRTY_TWO_AI_API_KEY || process.env.ORGANIC_NOTES_302_API_KEY || '';
        return {
            exists: fs.existsSync(CONFIG_PATH),
            configured: Boolean(config.baseToken && config.tableId),
            baseToken: config.baseToken ? maskToken(config.baseToken) : '',
            tableId: config.tableId || '',
            articleCategoryOptions: config.articleCategoryOptions,
            sourcePlatformOptions: config.sourcePlatformOptions,
            setupOptionsConfirmed: config.setupOptionsConfirmed,
            crawler: {
                configured: Boolean(crawlerApiKey),
                provider: config.crawler.provider,
                endpoint: config.crawler.endpoint,
                apiKey: maskOptionalSecret(crawlerApiKey)
            },
            aiExtraction: {
                configured: Boolean(aiApiKey),
                provider: config.aiExtraction.provider,
                endpoint: config.aiExtraction.endpoint,
                model: config.aiExtraction.model,
                apiKey: maskOptionalSecret(aiApiKey)
            }
        };
    } catch (error) {
        return {
            exists: fs.existsSync(CONFIG_PATH),
            configured: false,
            message: error.message,
            code: error.code
        };
    }
}

function selectOptions(names) {
    return normalizeOptions(names, ['其他']).map((name, index) => ({
        name,
        hue: SELECT_HUES[index % SELECT_HUES.length],
        lightness: index % 3 === 0 ? 'Light' : 'Lighter'
    }));
}

function buildFieldDefinitions(config) {
    return FIELD_ORDER.map(key => {
        const name = config.fieldMap[key];
        if (key === 'originalAttachment') {
            return { name, type: 'attachment' };
        }
        if (key === 'originalUrl' || key === 'coverUrl') {
            return { name, type: 'text', style: { type: 'url' } };
        }
        if (key === 'crawledAt' || key === 'syncedAt') {
            return { name, type: 'datetime', style: { format: 'yyyy-MM-dd HH:mm' } };
        }
        if (key === 'articleCategories') {
            return {
                name,
                type: 'select',
                multiple: true,
                options: selectOptions(config.articleCategoryOptions)
            };
        }
        if (key === 'sourcePlatform') {
            return {
                name,
                type: 'select',
                multiple: false,
                options: selectOptions(config.sourcePlatformOptions)
            };
        }
        return { name, type: 'text' };
    });
}

function getFieldsFromResult(result) {
    return result.fields || result.data?.fields || result.data?.items || result.items || [];
}

async function listFields(config) {
    const args = [
        'base',
        '+field-list',
        '--base-token',
        config.baseToken,
        '--table-id',
        config.tableId,
        '--limit',
        '200'
    ];
    if (config.as) args.push('--as', config.as);
    const { stdout } = await runLarkCli(args);
    return getFieldsFromResult(parseJsonOutput(stdout));
}

function cellToText(value) {
    if (value === undefined || value === null) return '';
    if (Array.isArray(value)) {
        return value.map(cellToText).filter(Boolean).join(' ');
    }
    if (typeof value === 'object') {
        return String(value.text || value.name || value.value || value.id || '').trim();
    }
    return String(value).trim();
}

async function findRecordIdByLocalArticleId(config, localArticleId) {
    const target = String(localArticleId || '').trim();
    if (!target) return null;

    let offset = 0;
    const limit = 200;
    while (true) {
        const args = [
            'base',
            '+record-list',
            '--base-token',
            config.baseToken,
            '--table-id',
            config.tableId,
            '--field-id',
            config.fieldMap.localArticleId,
            '--format',
            'json',
            '--offset',
            String(offset),
            '--limit',
            String(limit)
        ];
        if (config.as) args.push('--as', config.as);

        const result = parseJsonOutput((await runLarkCli(args)).stdout);
        const data = result.data || result;
        const rows = data.data || [];
        const recordIds = data.record_id_list || [];
        const matchIndex = rows.findIndex(row => {
            const value = Array.isArray(row) ? row[0] : row?.[config.fieldMap.localArticleId];
            return cellToText(value) === target;
        });
        if (matchIndex >= 0) return recordIds[matchIndex] || null;
        if (!data.has_more || rows.length < limit) return null;
        offset += limit;
    }
}

async function ensureBaseSchema(config) {
    const fields = await listFields(config);
    const existingByName = new Map(fields.map(field => [field.name, field]));
    const definitions = buildFieldDefinitions(config);
    const operations = [];

    for (const definition of definitions) {
        const existing = existingByName.get(definition.name);
        if (!existing) {
            const args = [
                'base',
                '+field-create',
                '--base-token',
                config.baseToken,
                '--table-id',
                config.tableId,
                '--json',
                JSON.stringify(definition)
            ];
            if (config.as) args.push('--as', config.as);
            const { stdout } = await runLarkCli(args);
            operations.push({ action: 'created', field: definition.name, result: parseJsonOutput(stdout) });
            continue;
        }

        if (definition.type === 'select') {
            const existingOptions = (existing.options || []).map(option => option.name).sort().join('|');
            const targetOptions = (definition.options || []).map(option => option.name).sort().join('|');
            const multipleChanged = Boolean(existing.multiple) !== Boolean(definition.multiple);
            if (existing.type !== 'select' || existingOptions !== targetOptions || multipleChanged) {
                const args = [
                    'base',
                    '+field-update',
                    '--base-token',
                    config.baseToken,
                    '--table-id',
                    config.tableId,
                    '--field-id',
                    existing.id || existing.name,
                    '--json',
                    JSON.stringify(definition)
                ];
                if (config.as) args.push('--as', config.as);
                const { stdout } = await runLarkCli(args);
                operations.push({ action: 'updated', field: definition.name, result: parseJsonOutput(stdout) });
            }
        }
    }

    return { operations };
}

function extractBaseInfo(result) {
    const base = result.base || result.data?.base || result.data || result;
    const token = base.baseToken || base.base_token || base.app_token || base.token || result.baseToken || result.base_token;
    const url = base.url || base.link || result.url;
    return { token, url, raw: result };
}

function extractTableInfo(result) {
    const table = result.table || result.data?.table || result.data || result;
    const tableId = table.table_id || table.tableId || table.id || result.table_id || result.tableId;
    return { tableId, raw: result };
}

async function createBaseAndTable(body) {
    const options = normalizeSetupOptions(body);
    const baseName = String(body.baseName || 'Organic Notes').trim() || 'Organic Notes';
    const tableName = String(body.tableName || '文章摘录').trim() || '文章摘录';
    const as = body.as || 'user';

    const baseArgs = ['base', '+base-create', '--name', baseName, '--time-zone', 'Asia/Shanghai'];
    if (as) baseArgs.push('--as', as);
    const baseResult = parseJsonOutput((await runLarkCli(baseArgs)).stdout);
    const baseInfo = extractBaseInfo(baseResult);
    if (!baseInfo.token) {
        const error = new Error('Base created but token was not found in lark-cli response.');
        error.result = baseResult;
        throw error;
    }

    const configForFields = withDefaults({
        baseToken: baseInfo.token,
        tableId: '',
        as,
        ...options
    });
    const fields = buildFieldDefinitions(configForFields);
    const tableArgs = [
        'base',
        '+table-create',
        '--base-token',
        baseInfo.token,
        '--name',
        tableName,
        '--fields',
        JSON.stringify(fields),
        '--view',
        JSON.stringify([{ name: '默认表格', type: 'grid' }])
    ];
    if (as) tableArgs.push('--as', as);
    const tableResult = parseJsonOutput((await runLarkCli(tableArgs)).stdout);
    const tableInfo = extractTableInfo(tableResult);
    if (!tableInfo.tableId) {
        const error = new Error('Table created but tableId was not found in lark-cli response.');
        error.result = tableResult;
        throw error;
    }

    const config = saveConfig({
        baseToken: baseInfo.token,
        tableId: tableInfo.tableId,
        as,
        setupOptionsConfirmed: true,
        ...options
    });

    return {
        config,
        base: { token: baseInfo.token, url: baseInfo.url, name: baseName },
        table: { tableId: tableInfo.tableId, name: tableName },
        result: { base: baseResult, table: tableResult }
    };
}

function normalizeSetupOptions(body) {
    return {
        articleCategoryOptions: normalizeOptions(body.articleCategoryOptions, DEFAULT_ARTICLE_CATEGORY_OPTIONS),
        sourcePlatformOptions: normalizeOptions(body.sourcePlatformOptions, DEFAULT_SOURCE_PLATFORM_OPTIONS)
    };
}

async function configureExistingBase(body) {
    const baseToken = String(body.baseToken || '').trim();
    const tableId = String(body.tableId || '').trim();
    if (!baseToken || !tableId) {
        const error = new Error('baseToken and tableId are required.');
        error.code = 'CONFIG_INVALID';
        throw error;
    }

    const options = normalizeSetupOptions(body);
    const config = withDefaults({
        baseToken,
        tableId,
        as: body.as || 'user',
        setupOptionsConfirmed: true,
        ...options
    });
    const schema = await ensureBaseSchema(config);
    const saved = saveConfig(config);
    return { config: saved, schema };
}

async function updateSetupOptions(body) {
    const current = loadConfig();
    const options = normalizeSetupOptions(body);
    const config = saveConfig({
        ...current,
        ...options,
        setupOptionsConfirmed: true
    });
    const schema = await ensureBaseSchema(config);
    return { config, schema };
}

function sanitizeFilename(name) {
    return String(name || 'article')
        .replace(/[\\/:*?"<>|\r\n]+/g, '-')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80) || 'article';
}

function buildOriginalMarkdown(article) {
    const lines = [
        `# ${article.title || '未命名文章'}`,
        '',
        article.url ? `- 原文链接：${article.url}` : '',
        article.sourcePlatform ? `- 来源平台：${article.sourcePlatform}` : '',
        article.date ? `- 文章日期：${article.date}` : '',
        '',
        '---',
        '',
        article.content || ''
    ];
    return lines.filter((line, index) => line || index > 4).join('\n').trim() + '\n';
}

async function uploadOriginalAttachment(payload, config, recordId) {
    if (!recordId) return { skipped: true, reason: 'missing_record_id' };
    const article = payload.article || {};
    const content = String(article.content || '').trim();
    if (!content) return { skipped: true, reason: 'missing_article_content' };

    fs.mkdirSync(TEMP_DIR, { recursive: true });
    const filename = `${payload.localArticleId || 'article'}-${sanitizeFilename(article.title)}.md`;
    const filePath = path.join(TEMP_DIR, filename);
    const cliFilePath = `./${path.relative(ROOT, filePath)}`;
    fs.writeFileSync(filePath, buildOriginalMarkdown(article), 'utf8');

    try {
        const args = [
            'base',
            '+record-upload-attachment',
            '--base-token',
            config.baseToken,
            '--table-id',
            config.tableId,
            '--record-id',
            recordId,
            '--field-id',
            config.fieldMap.originalAttachment,
            '--file',
            cliFilePath,
            '--name',
            filename
        ];
        if (config.as) args.push('--as', config.as);
        const { stdout, stderr } = await runLarkCli(args);
        return {
            uploaded: true,
            field: config.fieldMap.originalAttachment,
            filename,
            result: parseJsonOutput(stdout),
            stderr: stderr || undefined
        };
    } finally {
        fs.rmSync(filePath, { force: true });
    }
}

function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildIndexEntry({ payload, ai, recordId, syncedAt }) {
    const article = payload.article || {};
    const notes = payload.notes || {};
    const categories = Array.isArray(ai.articleCategories) ? ai.articleCategories.join('、') : '';
    const id = payload.localArticleId || 'unknown';
    const section = (title, value) => [
        `### ${title}`,
        '',
        String(value || '').trim() || '无',
        ''
    ].join('\n');

    return [
        `<!-- organic-notes-index:${id} -->`,
        `## ${article.title || '未命名文章'}`,
        '',
        `- 本地文章 ID：${id}`,
        `- 飞书记录 ID：${recordId || ''}`,
        `- 同步时间：${syncedAt}`,
        '',
        section('Highlight 笔记', notes.text),
        section('文章分类', categories),
        section('全文摘要', ai.fullSummary),
        section('深度洞察', ai.deepInsights),
        section('原文链接', article.url),
        `<!-- /organic-notes-index:${id} -->`
    ].join('\n');
}

function buildSearchIndexEntry({ payload, ai, recordId, syncedAt }) {
    const article = payload.article || {};
    const notes = payload.notes || {};
    const categories = Array.isArray(ai.articleCategories) ? ai.articleCategories : [];
    const searchText = [
        article.title,
        article.url,
        article.sourcePlatform,
        notes.text,
        categories.join(' '),
        ai.fullSummary,
        ai.deepInsights
    ].filter(Boolean).join(' ');

    return {
        localArticleId: payload.localArticleId || 'unknown',
        title: article.title || '',
        recordId: recordId || '',
        url: article.url || '',
        sourcePlatform: article.sourcePlatform || '',
        categories,
        highlightNote: notes.text || '',
        fullSummary: ai.fullSummary || '',
        deepInsights: ai.deepInsights || '',
        syncedAt,
        searchText
    };
}

function updateSearchIndexJson(entry) {
    let entries = [];
    if (fs.existsSync(INDEX_JSON_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(INDEX_JSON_PATH, 'utf8'));
        entries = Array.isArray(parsed) ? parsed : parsed.entries || [];
    }
    const index = entries.findIndex(item => item.localArticleId === entry.localArticleId);
    if (index >= 0) {
        entries[index] = entry;
    } else {
        entries.unshift(entry);
    }
    fs.writeFileSync(INDEX_JSON_PATH, JSON.stringify({ entries }, null, 2) + '\n', 'utf8');
}

function updateLocalIndex(payload, ai, recordId) {
    const syncedAt = new Date().toISOString();
    const id = payload.localArticleId || 'unknown';
    const entry = buildIndexEntry({ payload, ai, recordId, syncedAt });
    const searchEntry = buildSearchIndexEntry({ payload, ai, recordId, syncedAt });
    const header = '# Organic Notes Index\n\n本文件由 Organic Notes 自动维护，用于本地轻量检索。\n\n';
    let content = fs.existsSync(INDEX_PATH) ? fs.readFileSync(INDEX_PATH, 'utf8') : header;
    if (!content.trim()) content = header;

    const pattern = new RegExp(
        `<!-- organic-notes-index:${escapeRegExp(id)} -->[\\s\\S]*?<!-- /organic-notes-index:${escapeRegExp(id)} -->`,
        'm'
    );
    if (pattern.test(content)) {
        content = content.replace(pattern, entry);
    } else {
        content = content.trimEnd() + '\n\n' + entry + '\n';
    }
    fs.writeFileSync(INDEX_PATH, content, 'utf8');
    updateSearchIndexJson(searchEntry);
    return { path: INDEX_PATH, searchIndexPath: INDEX_JSON_PATH, localArticleId: id, syncedAt };
}

function postJson(urlString, payload, timeoutMs, extraHeaders = {}, options = {}) {
    return new Promise((resolve, reject) => {
        const url = new URL(urlString);
        const transport = url.protocol === 'http:' ? require('http') : require('https');
        const body = JSON.stringify(payload);
        const request = transport.request({
            method: 'POST',
            hostname: url.hostname,
            port: url.port || undefined,
            path: `${url.pathname || '/'}${url.search || ''}`,
            headers: {
                'Accept': 'application/json',
                'Content-Type': 'application/json; charset=utf-8',
                'Content-Length': Buffer.byteLength(body),
                ...extraHeaders
            },
            timeout: timeoutMs
        }, response => {
            let data = '';
            response.setEncoding('utf8');
            response.on('data', chunk => {
                data += chunk;
            });
            response.on('end', () => {
                let parsed = {};
                try {
                    parsed = data ? JSON.parse(data) : {};
                } catch (error) {
                    if (options.allowTextResponse && response.statusCode >= 200 && response.statusCode < 300) {
                        resolve({ raw_content: data });
                        return;
                    }
                    const err = new Error('Remote API returned invalid JSON');
                    err.statusCode = response.statusCode;
                    err.body = data;
                    reject(err);
                    return;
                }

                if (response.statusCode < 200 || response.statusCode >= 300) {
                    const message = parsed.error?.message || parsed.message || 'Remote API request failed';
                    const err = new Error(message);
                    err.statusCode = response.statusCode;
                    err.body = parsed;
                    reject(err);
                    return;
                }

                resolve(parsed);
            });
        });

        request.on('timeout', () => {
            request.destroy(new Error('AI extraction request timed out'));
        });
        request.on('error', reject);
        request.write(body);
        request.end();
    });
}

function resolveApiKey(section, envNames, label) {
    const configured = String(section?.apiKey || '').trim();
    if (configured) return configured;
    for (const name of envNames) {
        const value = String(process.env[name] || '').trim();
        if (value) return value;
    }
    const error = new Error(`${label} API key is not configured. Please set it in lark.config.json or environment variable ${envNames[0]}.`);
    error.code = 'API_KEY_REQUIRED';
    throw error;
}

function maskOptionalSecret(value) {
    return value ? maskToken(value) : '';
}

function clampText(text, maxChars = 80000) {
    const content = String(text || '');
    if (content.length <= maxChars) return content;
    const head = content.slice(0, Math.floor(maxChars * 0.7));
    const tail = content.slice(-Math.floor(maxChars * 0.3));
    return `${head}\n\n[中间内容因长度限制已省略]\n\n${tail}`;
}

function pickString(...values) {
    for (const value of values) {
        if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return '';
}

function extractCrawlText(result) {
    const data = result?.data;
    return pickString(
        result?.raw_content,
        result?.rawContent,
        result?.markdown,
        result?.content,
        result?.text,
        typeof data === 'string' ? data : '',
        data?.raw_content,
        data?.rawContent,
        data?.markdown,
        data?.content,
        data?.text,
        result?.result?.raw_content,
        result?.result?.markdown,
        result?.result?.content
    );
}

function normalizeCrawledArticle(result, url) {
    const rawText = extractCrawlText(result);
    if (!rawText) {
        const error = new Error('Crawler returned empty article content.');
        error.code = 'CRAWL_EMPTY';
        throw error;
    }

    const titleMatch = rawText.match(/^Title:\s*(.+)$/m) || rawText.match(/^#\s+(.+)$/m);
    const coverMatch = rawText.match(/!\[.*?\]\((.+?)\)/) || rawText.match(/<img[^>]+src=["']([^"']+)["']/);
    const contentSplit = rawText.split('Markdown Content:');
    const content = (contentSplit.length > 1 ? contentSplit.slice(1).join('Markdown Content:') : rawText).trim();

    return {
        title: pickString(result?.title, result?.data?.title, titleMatch?.[1], '未命名文章'),
        cover: pickString(
            result?.cover,
            result?.coverUrl,
            result?.data?.cover,
            result?.data?.coverUrl,
            coverMatch?.[1],
            'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?q=80&w=1874&auto=format&fit=crop'
        ),
        date: pickString(result?.date, result?.publishedAt, result?.data?.date, result?.data?.publishedAt, new Date().toLocaleDateString()),
        content,
        url
    };
}

async function crawlArticle(url) {
    const config = withDefaults(readConfigFile());
    if (config.crawler?.enabled === false) {
        const error = new Error('Crawler is disabled.');
        error.code = 'CRAWLER_DISABLED';
        throw error;
    }
    const apiKey = resolveApiKey(config.crawler, ['THIRTY_TWO_AI_API_KEY', 'ORGANIC_NOTES_302_API_KEY'], '302.ai crawler');
    const result = await postJson(
        config.crawler.endpoint,
        { url, format: config.crawler.format || 'md' },
        config.crawler.timeoutMs || 120000,
        { Authorization: `Bearer ${apiKey}` },
        { allowTextResponse: true }
    );
    return normalizeCrawledArticle(result, url);
}

function buildAiPrompt(article, categoryOptions) {
    const optionsText = categoryOptions.join('、');
    const content = clampText(article.content, 80000);
    return `你是一个擅长阅读 AI 技术、产品与思想类文章的中文知识整理助手。

请根据下面的原文内容，完成三个信息提炼字段，用于同步到飞书多维表格。

要求：
1. 文章分类：只能从给定选项中选择 0 到 4 个最合适的类别；如果无法判断，返回空数组。
2. 全文摘要：用中文概括文章核心观点，避免逐段复述，控制在 120 到 220 字。
3. 深度洞察：基于文章核心观点和你的知识背景，提出 3 到 5 条有启发的洞察；不要空泛表态，尽量写出判断、影响或可行动的观察。
4. 必须只返回一个合法 JSON 对象，不要使用 Markdown 代码块，不要添加解释文字。

JSON 格式必须完全符合：
{
  "articleCategories": ["从选项中选择"],
  "fullSummary": "全文摘要",
  "deepInsights": "1. ...\\n2. ...\\n3. ..."
}

文章分类可选范围：
${optionsText}

文章基本信息：
标题：${article.title || '未提供'}
链接：${article.url || '未提供'}
来源平台：${article.sourcePlatform || '未提供'}
文章日期：${article.date || '未提供'}

原文内容：
${content}`;
}

function extractJsonObject(text) {
    let cleaned = String(text || '').trim();
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    try {
        return JSON.parse(cleaned);
    } catch (error) {
        const match = cleaned.match(/\{[\s\S]*\}/);
        if (!match) throw new Error('AI extraction response does not contain a JSON object.');
        return JSON.parse(match[0]);
    }
}

async function call302Chat(config, prompt, useJsonMode = true) {
    const apiKey = resolveApiKey(config.aiExtraction, ['THIRTY_TWO_AI_API_KEY', 'ORGANIC_NOTES_302_API_KEY'], '302.ai chat');
    const payload = {
        model: config.aiExtraction.model || DEFAULT_GEMINI_MODEL,
        messages: [{ role: 'user', content: prompt }],
        temperature: Number(config.aiExtraction.temperature ?? 0.2)
    };
    if (useJsonMode) {
        payload.response_format = { type: 'json_object' };
    }
    return postJson(
        config.aiExtraction.endpoint,
        payload,
        config.aiExtraction.timeoutMs || 180000,
        { Authorization: `Bearer ${apiKey}` }
    );
}

function extractChatContent(result) {
    return pickString(
        result?.choices?.[0]?.message?.content,
        result?.choices?.[0]?.text,
        result?.data?.choices?.[0]?.message?.content,
        result?.result,
        result?.content,
        result?.text
    );
}

function normalizeAiExtraction(result, categoryOptions) {
    const source = result.data || result.result || result;
    const allowed = new Set(categoryOptions || []);
    const rawCategories = source.articleCategories || source.article_categories || source.categories || [];
    const categories = Array.isArray(rawCategories)
        ? rawCategories
        : String(rawCategories || '')
            .split(/[、,，/|]/)
            .map(item => item.trim())
            .filter(Boolean);

    const articleCategories = categories
        .map(item => String(item).trim())
        .filter(item => !allowed.size || allowed.has(item))
        .slice(0, 4);

    return {
        articleCategories,
        fullSummary: String(source.fullSummary || source.full_summary || source.summary || '').trim(),
        deepInsights: String(source.deepInsights || source.deep_insights || source.insights || '').trim()
    };
}

async function extractAiFields(payload, config) {
    if (config.aiExtraction?.enabled === false) {
        return payload.ai || {};
    }

    const article = payload.article || {};
    const articleContent = String(article.content || '').trim();
    if (!articleContent) {
        throw new Error('AI extraction requires article.content.');
    }

    const categoryOptions = config.aiExtraction.categoryOptions || DEFAULT_ARTICLE_CATEGORY_OPTIONS;
    const prompt = buildAiPrompt({ ...article, content: articleContent }, categoryOptions);
    let result;
    try {
        result = await call302Chat(config, prompt, true);
    } catch (error) {
        if (error.statusCode !== 400) throw error;
        result = await call302Chat(config, prompt, false);
    }

    const content = extractChatContent(result);
    if (!content) {
        throw new Error('AI extraction returned empty message content.');
    }

    const ai = normalizeAiExtraction(extractJsonObject(content), categoryOptions);
    if (!ai.fullSummary || !ai.deepInsights) {
        throw new Error('AI extraction returned incomplete fields.');
    }
    return ai;
}

async function syncToLark(payload) {
    let config = loadConfig();
    config = saveConfig(config);
    await ensureBaseSchema(config);
    const ai = await extractAiFields(payload, config);
    const record = buildRecord({ ...payload, ai }, config);

    if (!record[config.fieldMap.title] && !record[config.fieldMap.notesMarkdown]) {
        throw new Error('Nothing to sync. Missing article title and notes content.');
    }

    const args = [
        'base',
        '+record-upsert',
        '--base-token',
        config.baseToken,
        '--table-id',
        config.tableId,
        '--json',
        JSON.stringify(record)
    ];

    const existingRecordId = payload.larkRecordId || await findRecordIdByLocalArticleId(config, payload.localArticleId);
    if (existingRecordId) {
        args.push('--record-id', existingRecordId);
    }

    if (config.as) {
        args.push('--as', config.as);
    }

    const { stdout, stderr } = await runLarkCli(args);
    let result = {};
    try {
        result = stdout ? JSON.parse(stdout) : {};
    } catch (error) {
        result = { raw: stdout };
    }

    let recordId = extractRecordId(result) || existingRecordId || null;
    if (!recordId) {
        recordId = await findRecordIdByLocalArticleId(config, payload.localArticleId);
    }
    const attachment = await uploadOriginalAttachment(payload, config, recordId);
    const localIndex = updateLocalIndex(payload, ai, recordId);

    return {
        recordId,
        ai,
        attachment,
        localIndex,
        result,
        stderr: stderr || undefined
    };
}

async function handleApi(req, res) {
    if (req.method === 'GET' && req.url === '/api/lark-config/status') {
        try {
            const config = loadConfig();
            sendJson(res, 200, {
                configured: true,
                baseToken: maskToken(config.baseToken),
                tableId: config.tableId,
                articleCategoryOptions: config.articleCategoryOptions,
                sourcePlatformOptions: config.sourcePlatformOptions,
                setupOptionsConfirmed: config.setupOptionsConfirmed
            });
        } catch (error) {
            sendJson(res, 200, { configured: false, message: error.message, code: error.code });
        }
        return;
    }

    if (req.method === 'GET' && req.url === '/api/setup/status') {
        const cli = await getLarkCliStatus();
        sendJson(res, 200, {
            ok: true,
            cli,
            config: getConfigStatus(),
            defaults: {
                articleCategoryOptions: DEFAULT_ARTICLE_CATEGORY_OPTIONS,
                sourcePlatformOptions: DEFAULT_SOURCE_PLATFORM_OPTIONS
            }
        });
        return;
    }

    if (req.method === 'POST' && req.url === '/api/setup/options') {
        try {
            const body = await readRequestBody(req);
            const payload = JSON.parse(body || '{}');
            const result = await updateSetupOptions(payload);
            sendJson(res, 200, {
                ok: true,
                config: {
                    configured: true,
                    baseToken: maskToken(result.config.baseToken),
                    tableId: result.config.tableId,
                    articleCategoryOptions: result.config.articleCategoryOptions,
                    sourcePlatformOptions: result.config.sourcePlatformOptions,
                    setupOptionsConfirmed: result.config.setupOptionsConfirmed
                },
                schema: result.schema
            });
        } catch (error) {
            sendJson(res, 500, {
                ok: false,
                message: error.message,
                code: error.code,
                stderr: error.stderr,
                stdout: error.stdout,
                result: error.result
            });
        }
        return;
    }

    if (req.method === 'POST' && req.url === '/api/setup/configure-existing') {
        try {
            const body = await readRequestBody(req);
            const payload = JSON.parse(body || '{}');
            const result = await configureExistingBase(payload);
            sendJson(res, 200, {
                ok: true,
                config: {
                    configured: true,
                    baseToken: maskToken(result.config.baseToken),
                    tableId: result.config.tableId,
                    articleCategoryOptions: result.config.articleCategoryOptions,
                    sourcePlatformOptions: result.config.sourcePlatformOptions,
                    setupOptionsConfirmed: result.config.setupOptionsConfirmed
                },
                schema: result.schema
            });
        } catch (error) {
            sendJson(res, 500, {
                ok: false,
                message: error.message,
                code: error.code,
                stderr: error.stderr,
                stdout: error.stdout,
                result: error.result
            });
        }
        return;
    }

    if (req.method === 'POST' && req.url === '/api/setup/create-base') {
        try {
            const body = await readRequestBody(req);
            const payload = JSON.parse(body || '{}');
            const result = await createBaseAndTable(payload);
            sendJson(res, 200, {
                ok: true,
                config: {
                    configured: true,
                    baseToken: maskToken(result.config.baseToken),
                    tableId: result.config.tableId,
                    articleCategoryOptions: result.config.articleCategoryOptions,
                    sourcePlatformOptions: result.config.sourcePlatformOptions,
                    setupOptionsConfirmed: result.config.setupOptionsConfirmed
                },
                base: result.base,
                table: result.table
            });
        } catch (error) {
            sendJson(res, 500, {
                ok: false,
                message: error.message,
                code: error.code,
                stderr: error.stderr,
                stdout: error.stdout,
                result: error.result
            });
        }
        return;
    }

    if (req.method === 'POST' && req.url === '/api/crawl') {
        try {
            const body = await readRequestBody(req);
            const payload = JSON.parse(body || '{}');
            const url = String(payload.url || '').trim();
            if (!/^https?:\/\//i.test(url)) {
                sendJson(res, 400, { ok: false, message: '请输入有效的文章链接。', code: 'INVALID_URL' });
                return;
            }
            const article = await crawlArticle(url);
            sendJson(res, 200, { ok: true, article });
        } catch (error) {
            sendJson(res, 500, {
                ok: false,
                message: error.message,
                code: error.code,
                statusCode: error.statusCode,
                body: error.body
            });
        }
        return;
    }

    if (req.method === 'POST' && req.url === '/api/sync-to-lark') {
        try {
            const body = await readRequestBody(req);
            const payload = JSON.parse(body || '{}');
            const syncResult = await syncToLark(payload);
            sendJson(res, 200, { ok: true, ...syncResult });
        } catch (error) {
            const status = error.code === 'SETUP_REQUIRED' ? 409 : 500;
            sendJson(res, status, {
                ok: false,
                message: error.message,
                code: error.code,
                stderr: error.stderr,
                stdout: error.stdout
            });
        }
        return;
    }

    sendJson(res, 404, { ok: false, message: 'API route not found' });
}

function serveStatic(req, res) {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const requestedPath = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
    const filePath = path.normalize(path.join(ROOT, requestedPath));

    if (!filePath.startsWith(ROOT)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
    }

    fs.readFile(filePath, (error, data) => {
        if (error) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Not found');
            return;
        }

        const ext = path.extname(filePath);
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        res.end(data);
    });
}

const server = http.createServer((req, res) => {
    if (req.url.startsWith('/api/')) {
        handleApi(req, res);
        return;
    }

    serveStatic(req, res);
});

server.listen(PORT, HOST, () => {
    console.log(`Organic Notes is running at http://${HOST}:${PORT}`);
});
