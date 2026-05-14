const app = {
    state: {
        articles: [], // Store list of articles
        currentArticle: null,
        currentNoteKey: null,
        selectionRange: null, // Store range for text excerpt
        selectedImage: null,   // Store element for image excerpt
        tabScrollPositions: {
            content: 0,
            notes: 0
        },
        currentTab: 'content',
        setupMode: 'existing',
        setupStatus: null,
        setupOptions: {
            articleCategoryOptions: [],
            sourcePlatformOptions: []
        },
        setupOptionsOnly: false,
        pendingSyncAfterSetup: false
    },

    init() {
        this.cacheDOM();
        this.bindEvents();
        
        // Initialize Marked options - disable deprecated features to suppress warnings
        marked.use({
            breaks: true,
            gfm: true,
            mangle: false,
            headerIds: false
        });
        
        // Load articles from localStorage
        const savedArticles = localStorage.getItem('organic_notes_articles');
        if (savedArticles) {
            try {
                this.state.articles = JSON.parse(savedArticles);
            } catch (e) { console.error("Failed to parse articles", e); }
        }
        
        // If no articles, add demo
        if (this.state.articles.length === 0 && typeof MOCK_ARTICLE !== 'undefined') {
             this.state.articles.push(MOCK_ARTICLE);
        }

        this.renderArticleList();
        
        // Initialize Sortable on editor
        this.initBlockManagement();
    },

    initBlockManagement() {
        // Check if editor exists first
        if (!this.dom.editor) return;

        // Initialize SortableJS
        try {
            new Sortable(this.dom.editor, {
                animation: 150,
                handle: '.drag-handle', // Drag handle selector within list items
                ghostClass: 'sortable-ghost',
                onEnd: () => {
                    this.handleAutoSave();
                }
            });
        } catch(e) {
            console.warn("SortableJS failed to init (maybe library missing?)", e);
        }

        // Hover effect to show controls
        this.dom.editor.addEventListener('mouseover', (e) => {
            // Find the closest direct child of editor
            const block = e.target.closest('#editor > *');
            
            // Validate block: must be valid, not editor itself, and not already having controls
            if (block && block !== this.dom.editor && !block.querySelector('.block-handle-container')) {
                // Cleanup: Remove handles from ANY other block first to avoid clutter
                document.querySelectorAll('.block-handle-container').forEach(el => el.remove());
                
                // Create handle container
                const container = document.createElement('div');
                container.className = 'block-handle-container';
                container.contentEditable = "false";
                container.innerHTML = `
                    <div class="block-btn drag-handle" title="拖拽"><i class="fa-solid fa-grip-vertical"></i></div>
                    <div class="block-btn delete" title="删除"><i class="fa-solid fa-trash"></i></div>
                `;
                
                // Bind delete event
                container.querySelector('.delete').addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    // If it's an excerpt wrapper, delete the whole thing
                    if(confirm('删除此内容块？')) {
                        block.remove();
                        this.handleAutoSave();
                    }
                });

                block.appendChild(container);
            }
        });
    },

    cacheDOM() {
        this.dom = {
            viewHome: document.getElementById('view-home'),
            viewArticle: document.getElementById('view-article'),
            cardGrid: document.getElementById('card-grid'),
            urlInput: document.getElementById('url-input'),
            btnCrawl: document.getElementById('btn-crawl'),
            btnBack: document.getElementById('btn-back'),
            articleTitle: document.getElementById('article-title'),
            articleLink: document.getElementById('article-link'),
            markdownRender: document.getElementById('markdown-render'),
            editor: document.getElementById('editor'),
            popover: document.getElementById('excerpt-popover'),
            btnExcerpt: document.getElementById('btn-excerpt'),
            toast: document.getElementById('toast'),
            toastMsg: document.getElementById('toast-msg'),
            saveStatus: document.getElementById('save-status'),
            saveText: document.getElementById('save-text'),
            tabs: document.querySelectorAll('.tab-btn'),
            tabPanes: document.querySelectorAll('.tab-pane'),
            btnToggleToolbar: document.getElementById('btn-toggle-toolbar'),
            editorToolbar: document.getElementById('editor-toolbar'),
            articleSwitcher: document.getElementById('article-switcher'),
            articleSwitcherList: document.getElementById('article-switcher-list'),
            btnToggleArticleSwitcher: document.getElementById('btn-toggle-article-switcher'),
            btnCloseArticleSwitcher: document.getElementById('btn-close-article-switcher'),
            articleSwitcherBackdrop: document.getElementById('article-switcher-backdrop'),
            setupModal: document.getElementById('setup-modal'),
            setupClose: document.getElementById('setup-close'),
            setupMessage: document.getElementById('setup-message'),
            setupCliIcon: document.getElementById('setup-cli-icon'),
            setupCliTitle: document.getElementById('setup-cli-title'),
            setupCliDesc: document.getElementById('setup-cli-desc'),
            setupLoginCommand: document.getElementById('setup-login-command'),
            setupRecheck: document.getElementById('setup-recheck'),
            setupCliNext: document.getElementById('setup-cli-next'),
            setupBaseNext: document.getElementById('setup-base-next'),
            setupFinish: document.getElementById('setup-finish'),
            setupBaseToken: document.getElementById('setup-base-token'),
            setupTableId: document.getElementById('setup-table-id'),
            setupBaseName: document.getElementById('setup-base-name'),
            setupTableName: document.getElementById('setup-table-name'),
            setupCategoryTags: document.getElementById('setup-category-tags'),
            setupPlatformTags: document.getElementById('setup-platform-tags')
        };
    },

    bindEvents() {
        // Navigation
        this.dom.btnCrawl.addEventListener('click', () => this.handleCrawl());
        this.dom.urlInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.handleCrawl();
        });
        this.dom.btnBack.addEventListener('click', () => this.switchView('home'));

        if (this.dom.btnToggleArticleSwitcher) {
            this.dom.btnToggleArticleSwitcher.addEventListener('click', () => this.openArticleSwitcher());
        }

        if (this.dom.btnCloseArticleSwitcher) {
            this.dom.btnCloseArticleSwitcher.addEventListener('click', () => this.closeArticleSwitcher());
        }

        if (this.dom.articleSwitcherBackdrop) {
            this.dom.articleSwitcherBackdrop.addEventListener('click', () => this.closeArticleSwitcher());
        }

        // Toolbar Toggle (Mobile)
        if (this.dom.btnToggleToolbar) {
            this.dom.btnToggleToolbar.addEventListener('click', () => {
                const isCollapsed = this.dom.editorToolbar.classList.toggle('collapsed-mobile');
                // Toggle icon between Pen and X/Down
                this.dom.btnToggleToolbar.innerHTML = isCollapsed ? 
                    '<i class="fa-solid fa-pen-nib"></i>' : 
                    '<i class="fa-solid fa-chevron-down"></i>';
            });
        }

        // Tabs
        this.dom.tabs.forEach(btn => {
            btn.addEventListener('click', (e) => this.switchTab(e.target.dataset.tab));
        });

        // Selection & Excerpt Logic
        // Support both mouse and touch events for selection handling
        const selectionHandler = (e) => this.handleSelection(e);
        document.addEventListener('mouseup', selectionHandler);
        document.addEventListener('touchend', selectionHandler); // Add touch support
        
        document.addEventListener('selectionchange', () => {
            // Debounce selection change to avoid flickering on mobile
            if (this.selectionTimer) clearTimeout(this.selectionTimer);
            this.selectionTimer = setTimeout(() => {
                const selection = document.getSelection();
                if (selection.isCollapsed) {
                    // Only hide if we aren't currently showing an image excerpt
                    if (!this.state.selectedImage) {
                        this.hidePopover();
                    }
                } else {
                    // Only auto-show for text if we have a valid range in markdown
                    if (this.dom.markdownRender.contains(selection.anchorNode)) {
                         const range = selection.getRangeAt(0);
                         const rect = range.getBoundingClientRect();
                         if (rect.width > 0) {
                             this.state.selectedImage = null;
                             this.state.selectionRange = range.cloneRange();
                             this.showPopover(rect);
                         }
                    }
                }
            }, 300); // Slightly longer debounce for mobile stability
        });

        // Markdown content specific interactions (Delegation)
        this.dom.markdownRender.addEventListener('click', (e) => {
            if (e.target.tagName === 'IMG') {
                this.handleImageClick(e.target);
                e.stopPropagation(); // Prevent document click from clearing
            }
        });

        // Excerpt Button Action
        // Use both touchstart and click to ensure responsiveness on all devices
        const handleExcerptClick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.executeExcerpt();
        };

        this.dom.btnExcerpt.addEventListener('touchstart', handleExcerptClick, { passive: false });
        this.dom.btnExcerpt.addEventListener('click', handleExcerptClick);

        // Editor Toolbar
        document.querySelectorAll('.tool-btn[data-cmd]').forEach(btn => {
            btn.addEventListener('mousedown', (e) => {
                e.preventDefault();
                e.stopPropagation();
            });
            
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const cmd = btn.dataset.cmd;
                const val = btn.dataset.val || null;
                
                // Focus editor first
                this.dom.editor.focus();
                
                // Small delay to ensure focus is established
                setTimeout(() => {
                    document.execCommand(cmd, false, val);
                    // Refocus after command execution
                    this.dom.editor.focus();
                }, 10);
            });
        });

        // Auto Save
        this.dom.editor.addEventListener('beforeinput', () => this.clearEmptyNoteHint());
        this.dom.editor.addEventListener('input', () => {
            this.removeStoredNoteHint();
            this.handleAutoSave();
        });

        // Copy MD
        document.getElementById('btn-copy-md').addEventListener('click', () => {
            const markdown = this.createMarkdownFromEditor({ includeSource: true });
            navigator.clipboard.writeText(markdown).then(() => this.showToast('已复制 Markdown'));
        });
        
        // Export PDF
        document.getElementById('btn-export-pdf').addEventListener('click', () => this.exportToPdf());

        // Sync to Lark Base
        const btnSyncLark = document.getElementById('btn-sync-lark');
        if (btnSyncLark) {
            btnSyncLark.addEventListener('click', () => this.syncToLark());
        }

        this.bindSetupEvents();
    },

    // --- Core Logic ---

    bindSetupEvents() {
        if (!this.dom.setupModal) return;

        this.dom.setupClose.addEventListener('click', () => this.closeSetupModal());
        this.dom.setupRecheck.addEventListener('click', () => this.openSetupModal({ preferredStep: 'cli' }));
        this.dom.setupCliNext.addEventListener('click', () => this.setSetupStep('base'));
        this.dom.setupBaseNext.addEventListener('click', () => this.setSetupStep('options'));
        this.dom.setupFinish.addEventListener('click', () => this.finishSetup());

        document.querySelectorAll('[data-setup-back]').forEach(btn => {
            btn.addEventListener('click', () => this.setSetupStep(btn.dataset.setupBack));
        });

        document.querySelectorAll('[data-setup-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.state.setupMode = btn.dataset.setupMode;
                this.renderSetupMode();
            });
        });
    },

    async fetchJson(url, options = {}) {
        const response = await fetch(url, options);
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.ok === false) {
            const error = new Error(data.message || '请求失败');
            error.data = data;
            error.status = response.status;
            throw error;
        }
        return data;
    },

    async getSetupStatus() {
        const status = await this.fetchJson('/api/setup/status');
        this.state.setupStatus = status;
        const defaults = status.defaults || {};
        const config = status.config || {};
        this.state.setupOptions.articleCategoryOptions = this.normalizeSetupOptions(
            config.articleCategoryOptions || defaults.articleCategoryOptions || []
        );
        this.state.setupOptions.sourcePlatformOptions = this.normalizeSetupOptions(
            config.sourcePlatformOptions || defaults.sourcePlatformOptions || []
        );
        return status;
    },

    async ensureLarkSetupBeforeSync() {
        try {
            const status = await this.getSetupStatus();
            if (!status.cli.installed || !status.cli.authenticated) {
                await this.openSetupModal({ status, preferredStep: 'cli' });
                return false;
            }
            if (!status.config.configured) {
                await this.openSetupModal({ status, preferredStep: 'base' });
                return false;
            }
            if (!status.config.setupOptionsConfirmed) {
                await this.openSetupModal({ status, preferredStep: 'options', optionsOnly: true });
                return false;
            }
            return true;
        } catch (error) {
            console.error('Setup status failed:', error);
            this.showToast('检测飞书配置失败：' + error.message, 5000);
            return false;
        }
    },

    async openSetupModal(options = {}) {
        const status = options.status || await this.getSetupStatus();
        this.state.setupOptionsOnly = Boolean(options.optionsOnly);
        this.dom.setupModal.classList.remove('hidden');
        this.renderSetupStatus(status);
        this.renderTagEditors();
        this.renderSetupMode();

        if (options.preferredStep) {
            this.setSetupStep(options.preferredStep);
        } else if (!status.cli.installed || !status.cli.authenticated) {
            this.setSetupStep('cli');
        } else if (!status.config.configured) {
            this.setSetupStep('base');
        } else {
            this.setSetupStep('options');
        }
    },

    closeSetupModal() {
        this.dom.setupModal.classList.add('hidden');
        this.state.setupOptionsOnly = false;
        this.state.pendingSyncAfterSetup = false;
    },

    setSetupStep(stepName) {
        document.querySelectorAll('.setup-step').forEach(step => {
            step.classList.toggle('active', step.dataset.step === stepName);
        });
        document.querySelectorAll('[data-step-dot]').forEach(dot => {
            dot.classList.toggle('active', dot.dataset.stepDot === stepName);
        });
        this.dom.setupFinish.textContent = this.state.setupOptionsOnly ? '保存选项并继续同步' : '保存并继续同步';
        this.hideSetupMessage();
    },

    renderSetupStatus(status) {
        const cli = status.cli || {};
        const config = status.config || {};
        const ok = cli.installed && cli.authenticated;
        this.dom.setupCliIcon.innerHTML = ok
            ? '<i class="fa-solid fa-circle-check"></i>'
            : '<i class="fa-solid fa-triangle-exclamation"></i>';
        this.dom.setupCliTitle.textContent = ok ? '飞书 CLI 已就绪' : (cli.installed ? '需要登录飞书 CLI' : '未检测到飞书 CLI');
        this.dom.setupCliDesc.textContent = ok
            ? `${cli.userName ? `当前登录：${cli.userName}。` : ''}${config.configured ? '已检测到本地多维表格配置。' : '下一步配置多维表格。'}`
            : (cli.message || '请安装并登录飞书 CLI 后重新检测。');
        this.dom.setupLoginCommand.classList.toggle('hidden', ok || !cli.installed);
        this.dom.setupCliNext.disabled = !ok;
    },

    renderSetupMode() {
        document.querySelectorAll('[data-setup-mode]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.setupMode === this.state.setupMode);
        });
        document.querySelectorAll('[data-setup-panel]').forEach(panel => {
            panel.classList.toggle('active', panel.dataset.setupPanel === this.state.setupMode);
        });
    },

    normalizeSetupOptions(options) {
        const values = [];
        options.forEach(item => {
            const value = String(item || '').trim();
            if (value && !values.includes(value)) values.push(value);
        });
        if (!values.includes('其他')) values.push('其他');
        return values;
    },

    renderTagEditors() {
        this.renderTagEditor(this.dom.setupCategoryTags, 'articleCategoryOptions', '添加分类');
        this.renderTagEditor(this.dom.setupPlatformTags, 'sourcePlatformOptions', '添加平台');
    },

    renderTagEditor(container, key, placeholder) {
        if (!container) return;
        const values = this.normalizeSetupOptions(this.state.setupOptions[key] || []);
        this.state.setupOptions[key] = values;
        container.innerHTML = '';

        values.forEach(value => {
            const tag = document.createElement('span');
            tag.className = 'setup-tag';
            if (value === '其他') tag.classList.add('locked');
            tag.innerHTML = value === '其他'
                ? `<span>${value}</span>`
                : `<span>${value}</span><button type="button" title="删除"><i class="fa-solid fa-xmark"></i></button>`;
            const removeBtn = tag.querySelector('button');
            if (removeBtn) {
                removeBtn.addEventListener('click', () => {
                    this.state.setupOptions[key] = values.filter(item => item !== value);
                    this.renderTagEditors();
                });
            }
            container.appendChild(tag);
        });

        const input = document.createElement('input');
        input.type = 'text';
        input.placeholder = placeholder;
        const commit = () => {
            const raw = input.value;
            const additions = raw.split(/[、,，\n]/).map(item => item.trim()).filter(Boolean);
            if (additions.length) {
                this.state.setupOptions[key] = this.normalizeSetupOptions([...values, ...additions]);
                this.renderTagEditors();
            }
        };
        input.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ',' || event.key === '，') {
                event.preventDefault();
                commit();
            }
        });
        input.addEventListener('blur', commit);
        container.appendChild(input);
    },

    getSetupPayload() {
        return {
            articleCategoryOptions: this.normalizeSetupOptions(this.state.setupOptions.articleCategoryOptions),
            sourcePlatformOptions: this.normalizeSetupOptions(this.state.setupOptions.sourcePlatformOptions)
        };
    },

    showSetupMessage(message) {
        this.dom.setupMessage.textContent = message;
        this.dom.setupMessage.classList.remove('hidden');
    },

    hideSetupMessage() {
        this.dom.setupMessage.classList.add('hidden');
        this.dom.setupMessage.textContent = '';
    },

    async finishSetup() {
        const payload = this.getSetupPayload();
        const optionsOnly = this.state.setupOptionsOnly && this.state.setupStatus?.config?.configured;
        const isExisting = this.state.setupMode === 'existing';
        const endpoint = optionsOnly ? '/api/setup/options' : (isExisting ? '/api/setup/configure-existing' : '/api/setup/create-base');
        const body = optionsOnly ? payload : (isExisting
            ? {
                ...payload,
                baseToken: this.dom.setupBaseToken.value.trim(),
                tableId: this.dom.setupTableId.value.trim()
            }
            : {
                ...payload,
                baseName: this.dom.setupBaseName.value.trim() || 'Organic Notes',
                tableName: this.dom.setupTableName.value.trim() || '文章摘录'
            });

        if (!optionsOnly && isExisting && (!body.baseToken || !body.tableId)) {
            this.showSetupMessage('请填写 Base Token 和 Table ID。');
            return;
        }

        this.dom.setupFinish.disabled = true;
        this.dom.setupFinish.textContent = optionsOnly
            ? '正在保存选项...'
            : (isExisting ? '正在校验并补齐字段...' : '正在创建多维表格...');
        try {
            await this.fetchJson(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            this.dom.setupModal.classList.add('hidden');
            this.state.setupOptionsOnly = false;
            this.showToast('飞书同步配置已完成');
            const shouldContinue = this.state.pendingSyncAfterSetup;
            this.state.pendingSyncAfterSetup = false;
            if (shouldContinue) {
                await this.syncToLark({ skipSetup: true });
            }
        } catch (error) {
            console.error('Setup failed:', error);
            this.showSetupMessage(error.message || '配置失败，请检查信息后重试。');
        } finally {
            this.dom.setupFinish.disabled = false;
            this.dom.setupFinish.textContent = '保存并继续同步';
        }
    },

    getArticleId(article) {
        if (!article) return null;
        const uniqueId = article.url || `${article.title || 'untitled'}_${article.date || ''}`;
        let hash = 0;
        for (let i = 0; i < uniqueId.length; i++) {
            const char = uniqueId.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
        }
        return Math.abs(hash).toString(16).slice(0, 16);
    },

    detectSourcePlatform(url) {
        if (!url) return '其他';
        try {
            const host = new URL(url).hostname;
            if (host.includes('mp.weixin.qq.com')) return '微信公众号';
            if (host.includes('zhuanlan.zhihu.com') || host.includes('zhihu.com')) return '知乎';
            if (host.includes('xiaohongshu.com')) return '小红书';
            if (
                host.includes('docs.') ||
                host.includes('openai.com') ||
                host.includes('anthropic.com') ||
                host.includes('ai.google') ||
                host.includes('microsoft.com') ||
                host.includes('developer.') ||
                host.includes('platform.')
            ) {
                return '官网';
            }
            if (
                host.includes('github.io') ||
                host.includes('medium.com') ||
                host.includes('substack.com')
            ) {
                return '个人博客';
            }
            return '其他';
        } catch (error) {
            return '其他';
        }
    },

    getEmptyNoteHintText() {
        return '点击左侧原文的文字或图片进行摘录...';
    },

    isHintElement(element) {
        return element && element.textContent.trim() === this.getEmptyNoteHintText();
    },

    removeStoredNoteHint() {
        if (!this.dom.editor) return false;

        let changed = false;
        const hintNodes = Array.from(this.dom.editor.children).filter(el => this.isHintElement(el));
        hintNodes.forEach(el => {
            el.remove();
            changed = true;
        });

        return changed;
    },

    clearEmptyNoteHint() {
        if (!this.dom.editor) return;
        if (this.dom.editor.textContent.trim() === this.getEmptyNoteHintText()) {
            this.dom.editor.innerHTML = '';
        }
    },

    getCleanEditorClone() {
        const content = this.dom.editor.cloneNode(true);
        content.querySelectorAll('.block-handle-container').forEach(el => el.remove());
        Array.from(content.children)
            .filter(el => el.textContent.trim() === this.getEmptyNoteHintText())
            .forEach(el => el.remove());
        return content;
    },

    createMarkdownFromEditor(options = {}) {
        const { includeSource = false } = options;
        const content = this.getCleanEditorClone();

        if (typeof TurndownService === 'undefined') {
            let text = content.innerText.trim();
            if (includeSource && this.state.currentArticle && this.state.currentArticle.url) {
                text += `\n\n---\nSource: ${this.state.currentArticle.url}`;
            }
            return text;
        }

        const turndownService = new TurndownService({
            headingStyle: 'atx',
            codeBlockStyle: 'fenced',
            emDelimiter: '*'
        });

        if (window.turndownPluginGfm) {
            turndownService.use(turndownPluginGfm.gfm);
        }

        turndownService.addRule('excerpt', {
            filter: (node) => node.classList.contains('excerpt-block'),
            replacement: (content) => {
                const lines = content
                    .split('\n')
                    .map(l => l.trim())
                    .filter(l => l.length > 0);

                const normalized = lines.join('\n');
                if (normalized.startsWith('![')) {
                    return normalized + '\n\n';
                }

                return lines.map(l => '> ' + l).join('\n') + '\n\n';
            }
        });

        turndownService.addRule('img-proxy', {
            filter: 'img',
            replacement: (content, node) => {
                let src = node.getAttribute('src');
                const alt = node.getAttribute('alt') || '';
                if (src && (src.includes('mmbiz.qpic.cn') || src.includes('qlogo.cn'))) {
                    if (!src.includes('images.weserv.nl')) {
                        src = 'https://images.weserv.nl/?url=' + encodeURIComponent(src);
                    }
                }
                return `![${alt}](${src})`;
            }
        });

        turndownService.addRule('highlight', {
            filter: (node) => {
                return (node.nodeName === 'SPAN' || node.nodeName === 'FONT') &&
                       (node.style.backgroundColor || node.style.background);
            },
            replacement: (content) => {
                return '`' + content + '`';
            }
        });

        turndownService.addRule('underline', {
            filter: (node) => {
                return node.nodeName === 'U' || node.style.textDecoration === 'underline';
            },
            replacement: (content) => {
                return '<u>' + content + '</u>';
            }
        });

        let markdown = turndownService.turndown(content);
        markdown = markdown.replace(/\n\s*\n\s*\n+/g, '\n\n');
        markdown = markdown.replace(/\n{3,}/g, '\n\n');
        markdown = markdown.replace(/(^|\n)>\s*\n/g, '$1');
        markdown = markdown.trim();

        if (includeSource && this.state.currentArticle && this.state.currentArticle.url) {
            markdown += `\n\n---\nSource: ${this.state.currentArticle.url}`;
        }

        return markdown;
    },

    renderArticleList() {
        if (!this.dom.cardGrid) return;
        this.dom.cardGrid.innerHTML = '';
        this.state.articles.forEach((article, index) => {
            const card = document.createElement('div');
            card.className = 'article-card';
            card.onclick = () => this.loadArticle(article);
            
            // Fallback for cover
            let coverUrl = article.cover || "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?q=80&w=1874&auto=format&fit=crop";
            
            // Fix: Use Proxy for WeChat Cover Images to prevent Referrer blocking (Anti-hotlink)
            if (coverUrl.includes('mmbiz.qpic.cn') || coverUrl.includes('qlogo.cn')) {
                // Ensure we don't double proxy if already proxied
                if (!coverUrl.includes('images.weserv.nl')) {
                    coverUrl = 'https://images.weserv.nl/?url=' + encodeURIComponent(coverUrl);
                }
            }

            card.innerHTML = `
                <div class="card-cover" style="background-image: url('${coverUrl}');"></div>
                <div class="card-content">
                    <h3>${article.title}</h3>
                    <div class="card-meta">
                        <span class="update-time">${article.date || '刚刚更新'}</span>
                        <button class="btn-icon"><i class="fa-solid fa-arrow-right-long"></i></button>
                    </div>
                </div>
            `;
            this.dom.cardGrid.appendChild(card);
        });
        this.renderArticleSwitcher();
    },

    renderArticleSwitcher() {
        if (!this.dom.articleSwitcherList) return;

        this.dom.articleSwitcherList.innerHTML = '';
        this.state.articles.forEach(article => {
            const articleId = this.getArticleId(article);
            const item = document.createElement('button');
            item.className = 'article-switcher-item';
            item.classList.toggle(
                'active',
                this.state.currentArticle && articleId === this.getArticleId(this.state.currentArticle)
            );
            item.innerHTML = `
                <span class="article-switcher-title">${article.title || '未命名文章'}</span>
                <span class="article-switcher-meta">${article.date || '刚刚更新'}</span>
            `;
            item.addEventListener('click', () => {
                this.loadArticle(article);
                this.closeArticleSwitcher();
            });
            this.dom.articleSwitcherList.appendChild(item);
        });
    },

    openArticleSwitcher() {
        if (!this.dom.articleSwitcher) return;
        this.dom.articleSwitcher.classList.add('open');
        if (this.dom.articleSwitcherBackdrop) {
            this.dom.articleSwitcherBackdrop.classList.remove('hidden');
        }
    },

    closeArticleSwitcher() {
        if (!this.dom.articleSwitcher) return;
        this.dom.articleSwitcher.classList.remove('open');
        if (this.dom.articleSwitcherBackdrop) {
            this.dom.articleSwitcherBackdrop.classList.add('hidden');
        }
    },

    handleCrawl() {
        const url = this.dom.urlInput.value.trim();
        if (!url && !this.state.currentArticle) {
             if (this.state.articles.length > 0) return;
             this.loadArticle(this.state.articles[0]);
             return;
        }
        
        // Loading State
        this.dom.btnCrawl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
        this.dom.btnCrawl.disabled = true;
        
        fetch('/api/crawl', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: url })
        })
        .then(async response => {
            const data = await response.json().catch(() => ({}));
            if (!response.ok || !data.ok) {
                throw new Error(data.message || '文章抓取失败');
            }
            return data;
        })
        .then(data => {
            console.log("API Response:", data);
            const newArticle = data.article;
            
            // Add to list and save
            this.state.articles.unshift(newArticle);
            this.saveArticles();
            this.renderArticleList();

            // Load and switch tab is handled in loadArticle, but we also ensure tab is reset
            this.loadArticle(newArticle);
            this.switchTab('content'); // Explicitly switch to content tab after crawl
        })
        .catch(error => {
            console.error('Crawl Error:', error);
            this.showToast('抓取失败：' + error.message);
        })
        .finally(() => {
            this.dom.btnCrawl.innerHTML = '<i class="fa-solid fa-arrow-right"></i>';
            this.dom.btnCrawl.disabled = false;
        });
    },
    
    saveArticles() {
        localStorage.setItem('organic_notes_articles', JSON.stringify(this.state.articles));
    },

    loadArticle(article) {
        if (!article) return;
        
        // Critical: Stop any pending autosave from previous article
        if (this.saveTimer) clearTimeout(this.saveTimer);
        
        this.state.currentArticle = article;
        
        // Render
        this.dom.articleTitle.textContent = article.title;
        this.dom.articleLink.href = article.url;
        this.dom.markdownRender.innerHTML = marked.parse(article.content);
        
        const articleId = this.getArticleId(article);
        const noteKey = 'note_' + articleId;
        
        const saved = localStorage.getItem(noteKey);
        
        // IMPORTANT: Always clear and update content to avoid residual data from previous article
        if (saved) {
            this.dom.editor.innerHTML = saved;
            if (this.removeStoredNoteHint()) {
                localStorage.setItem(noteKey, this.dom.editor.innerHTML);
            }
        } else {
            this.dom.editor.innerHTML = '';
        }
        
        // Update current note key for autosave - CRITICAL FOR INDEPENDENT NOTES
        this.state.currentNoteKey = noteKey;
        this.renderArticleSwitcher();
        
        this.switchView('article');
        this.switchTab('content');
    },

    handleAutoSave() {
        this.dom.saveText.textContent = '保存中...';
        this.dom.saveStatus.style.opacity = '0.7';
        
        if (this.saveTimer) clearTimeout(this.saveTimer);
        this.saveTimer = setTimeout(() => {
            // Save to specific article key if exists
            if (this.state.currentNoteKey) {
                localStorage.setItem(this.state.currentNoteKey, this.dom.editor.innerHTML);
            }
            
            this.dom.saveText.textContent = '已保存';
            this.dom.saveStatus.style.opacity = '1';
        }, 1000); // 1s debounce
    },

    switchView(viewName) {
        if (viewName === 'home') {
            this.dom.viewHome.classList.remove('hidden');
            this.dom.viewArticle.classList.add('hidden');
            document.title = 'Organic Notes';
            this.closeArticleSwitcher();
            this.renderArticleList(); // Re-render in case of updates
            this.state.currentArticle = null;
            this.state.currentNoteKey = null;
            // Reset tab scroll positions when going back home
            this.state.tabScrollPositions = { content: 0, notes: 0 };
            this.state.currentTab = 'content';
        } else {
            this.dom.viewHome.classList.add('hidden');
            this.dom.viewArticle.classList.remove('hidden');
            document.title = this.state.currentArticle ? this.state.currentArticle.title : 'Article View';
            
            // Initial state for tab positions and toolbar toggle
            if (this.dom.btnToggleToolbar) {
                this.dom.btnToggleToolbar.style.display = this.state.currentTab === 'notes' ? 'flex' : 'none';
            }
        }
        window.scrollTo(0, 0);
    },

    switchTab(tabName) {
        // Save current scroll position before switching
        this.state.tabScrollPositions[this.state.currentTab] = window.scrollY;

        // Update Buttons
        this.dom.tabs.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === tabName);
        });
        
        // Update Panes
        this.dom.tabPanes.forEach(pane => {
            pane.classList.toggle('active', pane.id === `tab-${tabName}`);
        });

        // Toggle toolbar toggle button visibility
        if (this.dom.btnToggleToolbar) {
            this.dom.btnToggleToolbar.style.display = tabName === 'notes' ? 'flex' : 'none';
        }

        // Update current tab state
        this.state.currentTab = tabName;

        // Restore saved scroll position for the target tab
        const savedPos = this.state.tabScrollPositions[tabName];
        
        // Use a small delay to allow DOM to layout
        setTimeout(() => {
            window.scrollTo(0, savedPos);
        }, 10);
    } ,

    // --- Selection & Excerpt Logic ---

    handleSelection(e) {
        // If click inside popover, ignore
        if (this.dom.popover.contains(e.target)) return;

        const selection = window.getSelection();
        
        // Only handle selection if it's within the markdown render area
        if (!this.dom.markdownRender.contains(selection.anchorNode)) {
            return;
        }

        const selectedText = selection.toString().trim();

        if (selectedText.length > 0) {
            this.state.selectedImage = null; 
            // Use cloneRange to save a static snapshot of the selection
            this.state.selectionRange = selection.getRangeAt(0).cloneRange();
            this.showPopover(this.state.selectionRange.getBoundingClientRect());
        } else {
            if (e.target.tagName !== 'IMG') {
                this.hidePopover();
            }
        }
    },

    handleImageClick(img) {
        this.state.selectionRange = null; // Clear text selection
        this.state.selectedImage = img;
        
        // Create a fake rect for the image
        const rect = img.getBoundingClientRect();
        this.showPopover(rect);
    },

    showPopover(rect) {
        const popover = this.dom.popover;
        
        // Calculate position
        const scrollY = window.scrollY || window.pageYOffset;
        const scrollX = window.scrollX || window.pageXOffset;

        // Detection for mobile or small screens
        const isMobile = window.innerWidth <= 768;
        
        if (isMobile) {
            // Position BELOW the selection on mobile to avoid native browser menu
            const top = rect.bottom + scrollY; 
            const left = rect.left + scrollX + (rect.width / 2);
            
            popover.style.top = `${top}px`;
            popover.style.left = `${left}px`;
            popover.classList.add('below');
        } else {
            // Position ABOVE the selection on desktop (default)
            const top = rect.top + scrollY; 
            const left = rect.left + scrollX + (rect.width / 2);
            
            popover.style.top = `${top}px`;
            popover.style.left = `${left}px`;
            popover.classList.remove('below');
        }

        popover.classList.remove('hidden');
    },

    hidePopover() {
        this.dom.popover.classList.add('hidden');
        this.state.selectionRange = null;
        this.state.selectedImage = null;
    },

    executeExcerpt() {
        let contentHTML = '';

        if (this.state.selectionRange) {
            // Text Excerpt
            const range = this.state.selectionRange;
            const container = document.createElement('div');
            container.appendChild(range.cloneContents());
            contentHTML = container.innerHTML;
        } else if (this.state.selectedImage) {
            // Image Excerpt
            // Force Proxy for Excerpted Image to ensure it renders in Editor
            let src = this.state.selectedImage.src;
            if (src && (src.includes('mmbiz.qpic.cn') || src.includes('qlogo.cn'))) {
                 if (!src.includes('images.weserv.nl')) {
                    src = 'https://images.weserv.nl/?url=' + encodeURIComponent(src);
                }
            }
            contentHTML = `<img src="${src}" alt="Excerpt Image">`;
        }

        if (contentHTML) {
            this.appendExcerptToEditor(contentHTML);
            this.showToast('已摘录到笔记');
            this.hidePopover();
            window.getSelection().removeAllRanges();
            // User requested to stay on content tab
            // this.switchTab('notes');
        }
    },

    appendExcerptToEditor(htmlContent) {
        this.removeStoredNoteHint();

        // Wrapper
        const wrapper = document.createElement('div');
        wrapper.className = 'excerpt-wrapper';
        wrapper.contentEditable = "false"; // Container not editable directly as text
        
        // Content (Editable inside)
        const contentBlock = document.createElement('div');
        contentBlock.className = 'excerpt-block';
        contentBlock.contentEditable = "true"; // Allow editing text inside
        contentBlock.innerHTML = htmlContent;

        wrapper.appendChild(contentBlock);
        
        // Append to editor
        this.dom.editor.appendChild(wrapper);
        
        // Add an empty paragraph after for continuation
        const p = document.createElement('p');
        p.innerHTML = '<br>';
        this.dom.editor.appendChild(p);

        // Trigger autosave
        this.handleAutoSave();
    },

    async syncToLark(options = {}) {
        if (!this.state.currentArticle) {
            this.showToast('请先打开一篇文章');
            return;
        }

        if (!options.skipSetup) {
            this.showToast('正在检测飞书配置...');
            const ready = await this.ensureLarkSetupBeforeSync();
            if (!ready) {
                this.state.pendingSyncAfterSetup = true;
                return;
            }
        }

        const articleId = this.getArticleId(this.state.currentArticle);
        const larkRecordKey = `lark_record_${articleId}`;
        const larkRecordId = localStorage.getItem(larkRecordKey);
        const markdown = this.createMarkdownFromEditor({ includeSource: true });
        const text = this.dom.editor.innerText.trim();

        this.showToast('正在同步到飞书...');

        try {
            const response = await fetch('/api/sync-to-lark', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    localArticleId: articleId,
                    larkRecordId,
                    article: {
                        title: this.state.currentArticle.title,
                        url: this.state.currentArticle.url,
                        cover: this.state.currentArticle.cover,
                        date: this.state.currentArticle.date,
                        content: this.state.currentArticle.content,
                        sourcePlatform: this.detectSourcePlatform(this.state.currentArticle.url)
                    },
                    notes: {
                        markdown,
                        text
                    }
                })
            });

            const result = await response.json();
            if (!response.ok || !result.ok) {
                if (response.status === 409 || result.code === 'SETUP_REQUIRED') {
                    this.state.pendingSyncAfterSetup = true;
                    await this.openSetupModal({ preferredStep: 'base' });
                    return;
                }
                throw new Error(result.message || '同步失败');
            }

            if (result.recordId) {
                localStorage.setItem(larkRecordKey, result.recordId);
            }

            const attachmentText = result.attachment?.uploaded
                ? '，原文附件已上传'
                : result.attachment?.skipped
                    ? '，原文附件未上传'
                    : '';
            this.showToast(
                result.recordId
                    ? `同步成功：已写入飞书${attachmentText}`
                    : '同步成功：已写入飞书，请在 Base 中确认记录',
                4500,
                'success'
            );
        } catch (error) {
            console.error('Lark sync failed:', error);
            this.showToast('同步失败：' + error.message, 6000, 'error');
        }
    },

    showToast(msg, duration = 3000, type = 'info') {
        const toast = this.dom.toast;
        this.dom.toastMsg.textContent = msg;
        toast.classList.remove('success', 'error', 'info');
        toast.classList.add(type);
        toast.classList.remove('hidden');
        
        if (this.toastTimer) clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => {
            toast.classList.add('hidden');
        }, duration);
    },

    downloadAsImage() {
        this.showToast('正在生成长图...');
        
        // Create a clean container for image generation
        // Fix: Use 0x0 size wrapper with overflow hidden to prevent popping out, 
        // but keep content rendered for html-to-image
        const wrapper = document.createElement('div');
        wrapper.style.position = 'fixed';
        wrapper.style.top = '0';
        wrapper.style.left = '0';
        wrapper.style.width = '1px';
        wrapper.style.height = '1px';
        wrapper.style.overflow = 'hidden';
        wrapper.style.zIndex = '-9999';
        wrapper.style.opacity = '0.01'; // Not 0 to ensure rendering
        
        const container = document.createElement('div');
        container.style.width = '800px'; // Fixed width for image
        container.style.backgroundColor = '#FAF9F6';
        container.style.padding = '50px';
        container.style.fontFamily = "'Noto Sans SC', sans-serif";
        container.style.color = '#4A4036';
        
        // Add Title
        const title = document.createElement('h1');
        title.innerText = this.state.currentArticle ? this.state.currentArticle.title : '我的思考笔记';
        title.style.fontFamily = "'Noto Serif SC', serif";
        title.style.fontSize = '32px';
        title.style.marginBottom = '20px';
        container.appendChild(title);

        // Add Source Link
        if (this.state.currentArticle && this.state.currentArticle.url) {
            const sourceLink = document.createElement('p');
            sourceLink.style.fontSize = '12px';
            sourceLink.style.color = '#7A7067';
            sourceLink.style.marginBottom = '30px';
            sourceLink.style.borderBottom = '2px solid #E6E2DE';
            sourceLink.style.paddingBottom = '20px';
            sourceLink.innerText = `Source: ${this.state.currentArticle.url}`;
            container.appendChild(sourceLink);
        }
        
        // Add Content (Clone editor content)
        const content = this.dom.editor.cloneNode(true);
        // Remove interactive handles
        content.querySelectorAll('.block-handle-container').forEach(el => el.remove());
        content.style.lineHeight = '1.8';
        content.style.fontSize = '16px';
        
        // Ensure images in cloned content use proxy if needed
        content.querySelectorAll('img').forEach(img => {
            let src = img.getAttribute('src');
            if (src && !src.startsWith('data:')) {
                if (!src.includes('images.weserv.nl')) {
                    img.src = 'https://images.weserv.nl/?url=' + encodeURIComponent(src);
                }
                img.crossOrigin = "Anonymous";
            }
        });

        // FIX: Replace FontAwesome icons with inline SVG/Text for image generation reliability
        // Specifically for Quote blocks (assuming .fa-quote-left is used in excerpt logic? 
        // Actually current excerpt logic just wraps in .excerpt-block, logic below checks for `i` tags)
        // If there are any `i` tags with font-awesome, replace them?
        // Current editor content doesn't seem to use icons inside content, except maybe drag handles (removed).
        // Wait, the user said "Quote icon not showing". 
        // My `appendExcerptToEditor` doesn't add a quote icon explicitly in HTML. 
        // It uses CSS `border-left`.
        // Maybe the user added a quote manually? 
        // Or maybe they mean the visual indication of a quote?
        // Screenshot shows a missing square icon. 
        // I will add a generic style to ensure `excerpt-wrapper` looks good without icons.
        
        container.appendChild(content);
        wrapper.appendChild(container);
        document.body.appendChild(wrapper);
        
        setTimeout(() => {
            if (typeof htmlToImage === 'undefined') {
                 console.error("htmlToImage library not loaded");
                 this.showToast("错误：图片生成库未加载");
                 document.body.removeChild(wrapper);
                 return;
            }

            htmlToImage.toPng(container, { 
                cacheBust: true, 
                useCORS: true, 
                quality: 0.95,
                pixelRatio: 2,
                backgroundColor: '#FAF9F6'
            })
            .then((dataUrl) => {
                if (dataUrl.length < 1000) {
                     throw new Error("Generated image is too small.");
                }
                const link = document.createElement('a');
                link.download = `${title.innerText || 'notes'}.png`;
                link.href = dataUrl;
                link.click();
                document.body.removeChild(wrapper);
                this.showToast('长图已下载');
            })
            .catch((error) => {
                console.error('Image generation failed', error);
                document.body.removeChild(wrapper);
                this.showToast('生成长图失败，请重试');
            });
        }, 1000);
    },

    exportToDocx() {
        this.showToast('正在生成 Word 文档...');
        
        const title = this.state.currentArticle ? this.state.currentArticle.title : '我的思考笔记';
        const sourceUrl = this.state.currentArticle ? this.state.currentArticle.url : '';

        const clone = this.dom.editor.cloneNode(true);
        clone.querySelectorAll('.block-handle-container').forEach(el => el.remove());

        const content = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="UTF-8">
                <style>
                    body { font-family: 'Songti SC', serif; line-height: 1.6; }
                    h1, h2, h3 { color: #4A4036; }
                    .source-link { font-size: 10pt; color: #666; margin-bottom: 20px; border-bottom: 1px solid #ccc; padding-bottom: 10px; }
                    .excerpt-block { 
                        border-left: 4px solid #556B2F; 
                        padding: 10px 20px; 
                        background-color: #F9F9F9;
                        margin: 20px 0;
                        color: #4A4036;
                    }
                    img { max-width: 100%; }
                </style>
            </head>
            <body>
                <h1>${title}</h1>
                ${sourceUrl ? `<p class="source-link">Source: <a href="${sourceUrl}">${sourceUrl}</a></p>` : ''}
                ${clone.innerHTML}
            </body>
            </html>
        `;

        const converted = htmlDocx.asBlob(content);
        saveAs(converted, `${title}.docx`);
    },

    exportToPdf() {
        const title = this.state.currentArticle ? this.state.currentArticle.title : '我的思考笔记';
        this.dom.editor.setAttribute('data-print-title', title);
        
        let printSource = document.getElementById('print-source-link');
        if (!printSource) {
            printSource = document.createElement('div');
            printSource.id = 'print-source-link';
            printSource.style.display = 'none'; 
            this.dom.editor.prepend(printSource);
        }
        
        if (this.state.currentArticle && this.state.currentArticle.url) {
            printSource.innerHTML = `Source: ${this.state.currentArticle.url}`;
        }
        
        window.print();
    }
};

// Start
document.addEventListener('DOMContentLoaded', () => {
    app.init();
});
