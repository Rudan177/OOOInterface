/**
 * SI Agent 访问：搜索框 /si 指令的请求、流式应答面板，
 * 以及设置右栏的 SI 账户配置（MCP 接入或纯 API 调用）。
 */

// ---------- 预设 ----------

const SI_MODE_DEFS = [
    { value: 'mcp', label: 'MCP 接入' },
    { value: 'direct', label: '纯 API 调用' }
];

// 请求协议：endpoint 用于在服务地址后补全路径，model 是未填写模型时的兜底值。
const SI_PROTOCOL_DEFS = [
    { value: 'chat', label: 'OpenAI Chat Completions', endpoint: '/chat/completions', model: 'gpt-4o-mini' },
    { value: 'responses', label: 'OpenAI Responses', endpoint: '/responses', model: 'gpt-5-codex' },
    { value: 'anthropic', label: 'Anthropic Messages', endpoint: '/v1/messages', model: 'claude-sonnet-4-5' },
    { value: 'gemini', label: 'Gemini generateContent', endpoint: '', model: 'gemini-2.5-flash' },
    { value: 'ollama', label: 'Ollama Chat', endpoint: '/api/chat', model: 'llama3.2' }
];

// 接入预设。mcp 统一走本地 OOO Agent Hub，由 Hub 转发给正在值守的 MCP Agent；
// direct 为模型厂商或自建网关的 API；baseUrl 与 model 用作输入框为空时的默认值。
const SI_PROVIDER_DEFS = [
    {
        // 配套 OOOMCP：Codex / Claude Code / Gemini CLI / DSH 等工具接入同一个 Hub。
        value: 'ooo-hub', mode: 'mcp', label: 'OOO Agent Hub（本地）',
        protocol: 'chat', baseUrl: 'http://127.0.0.1:18790/v1', model: 'auto',
        placeholder: 'http://127.0.0.1:18790/v1'
    },
    {
        value: 'openai', mode: 'direct', label: 'OpenAI',
        protocol: 'chat', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini',
        placeholder: 'https://api.openai.com/v1'
    },
    {
        value: 'deepseek', mode: 'direct', label: 'DeepSeek',
        protocol: 'chat', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat',
        placeholder: 'https://api.deepseek.com/v1'
    },
    {
        value: 'anthropic', mode: 'direct', label: 'Anthropic Claude',
        protocol: 'anthropic', baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-4-5',
        placeholder: 'https://api.anthropic.com'
    },
    {
        value: 'gemini', mode: 'direct', label: 'Google Gemini',
        protocol: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com', model: 'gemini-2.5-flash',
        placeholder: 'https://generativelanguage.googleapis.com'
    },
    {
        value: 'qwen', mode: 'direct', label: '通义千问',
        protocol: 'chat', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus',
        placeholder: 'https://dashscope.aliyuncs.com/compatible-mode/v1'
    },
    {
        value: 'moonshot', mode: 'direct', label: 'Moonshot Kimi',
        protocol: 'chat', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k',
        placeholder: 'https://api.moonshot.cn/v1'
    },
    {
        value: 'zhipu', mode: 'direct', label: '智谱 GLM',
        protocol: 'chat', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4.5',
        placeholder: 'https://open.bigmodel.cn/api/paas/v4'
    },
    {
        value: 'openrouter', mode: 'direct', label: 'OpenRouter',
        protocol: 'chat', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini',
        placeholder: 'https://openrouter.ai/api/v1'
    },
    {
        value: 'groq', mode: 'direct', label: 'Groq',
        protocol: 'chat', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile',
        placeholder: 'https://api.groq.com/openai/v1'
    },
    {
        value: 'ollama', mode: 'direct', label: 'Ollama',
        protocol: 'ollama', baseUrl: 'http://127.0.0.1:11434', model: 'llama3.2',
        placeholder: 'http://127.0.0.1:11434'
    },
    {
        value: 'lmstudio', mode: 'direct', label: 'LM Studio',
        protocol: 'chat', baseUrl: 'http://127.0.0.1:1234/v1', model: '',
        placeholder: 'http://127.0.0.1:1234/v1'
    },
    {
        value: 'custom', mode: 'direct', label: '自定义模型服务',
        protocol: 'chat', baseUrl: '', model: '',
        placeholder: 'https://api.example.com/v1'
    }
];

function getSiProviderDefsByMode(mode) {
    return SI_PROVIDER_DEFS.filter(def => def.mode === mode);
}

// 聊天记录单独存储，避免把大段对话塞进设置快照；条数与单条长度都做上限，防止无限增长。
const SI_CHAT_STORAGE_KEY = 'oooSiChatHistory';
const SI_CHAT_MAX_MESSAGES = 60;
const SI_CHAT_MAX_CONTENT = 20000;

function getSiProviderDef(mode, value) {
    const defs = getSiProviderDefsByMode(mode);
    return defs.find(def => def.value === value) || defs[0];
}

function getSiProtocolDef(value) {
    return SI_PROTOCOL_DEFS.find(def => def.value === value) || SI_PROTOCOL_DEFS[0];
}

/**
 * 服务地址归一化：只填端口时补成本机地址，省略协议时按本机/远程补 http/https。
 * 扩展页里的无协议地址会被当成相对路径解析到 chrome-extension:// 下，请求必然失败。
 */
function normalizeSiBaseUrl(value) {
    const url = (value || '').trim();
    if (!url) return '';
    if (/^\d{2,5}$/.test(url)) return 'http://127.0.0.1:' + url;
    if (/^https?:\/\//i.test(url)) return url;

    const stripped = url.replace(/^\/+/, '');
    const host = stripped.split('/')[0].split(':')[0].toLowerCase();
    const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0'
        || host === '::1' || /^192\.168\./.test(host) || /^10\./.test(host)
        || /^172\.(1[6-9]|2\d|3[01])\./.test(host);
    return (isLocal ? 'http://' : 'https://') + stripped;
}

/**
 * 归一化 SI 配置，同时迁移旧版字段：
 *   - mode：harness/local 收敛为 mcp，direct/remote 保持为 direct；
 *   - 旧 harness 预设如果填过自定义地址，迁到「纯 API 调用 → 自定义模型服务」，保留地址与模型；
 *   - 其余旧 harness 配置统一收敛到 OOO Agent Hub。
 */
export function normalizeSiAgentConfig(raw) {
    const src = (raw && typeof raw === 'object') ? raw : {};
    const directMode = src.mode === 'direct' || src.mode === 'remote';
    const rawBaseUrl = normalizeSiBaseUrl(src.baseUrl);
    const rawModel = typeof src.model === 'string' ? src.model.trim() : '';
    const legacyProvider = typeof src.provider === 'string' ? src.provider : '';

    let mode = directMode ? 'direct' : 'mcp';
    let provider = '';
    if (directMode) {
        provider = legacyProvider || (src.format === 'deepseek' ? 'deepseek' : 'openai');
    } else if (legacyProvider !== 'ooo-hub' && rawBaseUrl) {
        // 用户原先自己填过网关地址，改走纯 API 不丢配置。
        mode = 'direct';
        provider = 'custom';
    } else {
        provider = 'ooo-hub';
    }

    const providerDef = getSiProviderDef(mode, provider);
    const protocol = mode === 'mcp'
        ? providerDef.protocol
        : (SI_PROTOCOL_DEFS.some(def => def.value === src.protocol) ? src.protocol : providerDef.protocol);
    const migratedToHub = mode === 'mcp' && legacyProvider !== 'ooo-hub';

    return {
        mode: mode,
        provider: providerDef.value,
        protocol: protocol,
        baseUrl: rawBaseUrl || (mode === 'mcp' ? providerDef.baseUrl : ''),
        apiKey: typeof src.apiKey === 'string' ? src.apiKey.trim() : '',
        model: mode === 'mcp'
            ? ((migratedToHub || !rawModel) ? providerDef.model : rawModel)
            : rawModel
    };
}

/**
 * 在服务地址后补全端点路径；已带该路径或已带 /v1 前缀时不重复拼接。
 */
function appendSiPath(baseUrl, path) {
    const base = baseUrl.replace(/\/+$/, '');
    if (!path) return base;
    if (base.endsWith(path)) return base;
    if (path.indexOf('/v1/') === 0 && /\/v1$/.test(base)) return base + path.slice(3);
    return base + path;
}

// Gemini 的模型名与动作都在路径里，且流式必须带 alt=sse。
function buildSiGeminiUrl(baseUrl, model) {
    const base = baseUrl.replace(/\/+$/, '');
    if (base.indexOf(':streamGenerateContent') !== -1) {
        if (base.indexOf('alt=sse') !== -1) return base;
        return base + (base.indexOf('?') === -1 ? '?' : '&') + 'alt=sse';
    }
    const modelPath = '/models/' + encodeURIComponent(model) + ':streamGenerateContent?alt=sse';
    if (/\/v1(beta)?$/.test(base)) return base + modelPath;
    return base + '/v1beta' + modelPath;
}

export const SiAgentMixin = {
    // ---------- 配置 ----------

    getSiAgentConfig() {
        return normalizeSiAgentConfig(this.settings && this.settings.siAgent);
    },
    getSiAgentSummary() {
        const cfg = this.getSiAgentConfig();
        if (!cfg.baseUrl) return '未配置';
        if (cfg.mode === 'mcp') return 'MCP 接入';
        return getSiProviderDef(cfg.mode, cfg.provider).label + ' · API';
    },
    syncSiAccountSummary() {
        const selected = document.getElementById('si-account-selected');
        if (selected) selected.textContent = this.getSiAgentSummary();
    },

    // ---------- 聊天记录存储 ----------

    /**
     * 读取已保存的聊天记录：优先 chrome.storage.local，扩展存储不可用时回退 localStorage。
     * 返回值只保留合法消息，并截断超长内容与超出上限的旧消息。
     */
    async readSiChatHistory() {
        let stored = null;
        try {
            if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                const result = await chrome.storage.local.get(SI_CHAT_STORAGE_KEY);
                stored = result ? result[SI_CHAT_STORAGE_KEY] : null;
            }
        } catch (e) {
            stored = null;
        }
        if (!Array.isArray(stored)) {
            try {
                const raw = localStorage.getItem(SI_CHAT_STORAGE_KEY);
                stored = raw ? JSON.parse(raw) : [];
            } catch (e) {
                stored = [];
            }
        }
        if (!Array.isArray(stored)) return [];
        return stored
            .filter(item => item && (item.role === 'user' || item.role === 'assistant')
                && typeof item.content === 'string')
            .map(item => ({
                role: item.role,
                content: item.content.slice(0, SI_CHAT_MAX_CONTENT)
            }))
            .slice(-SI_CHAT_MAX_MESSAGES);
    },
    saveSiChatHistory() {
        const messages = (this._siMessages || [])
            .filter(item => item && typeof item.content === 'string')
            .slice(-SI_CHAT_MAX_MESSAGES)
            .map(item => ({
                role: item.role === 'user' ? 'user' : 'assistant',
                content: item.content.slice(0, SI_CHAT_MAX_CONTENT)
            }));
        const writeLocal = () => {
            try {
                localStorage.setItem(SI_CHAT_STORAGE_KEY, JSON.stringify(messages));
            } catch (e) {
                this.showNotification('聊天记录保存失败');
            }
        };
        try {
            if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                const result = chrome.storage.local.set({ [SI_CHAT_STORAGE_KEY]: messages });
                if (result && typeof result.catch === 'function') {
                    result.catch(writeLocal);
                }
                return;
            }
        } catch (e) {
            // 扩展存储异常时走下面的本地回退。
        }
        writeLocal();
    },
    removeSiChatHistory() {
        try {
            if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                const result = chrome.storage.local.remove(SI_CHAT_STORAGE_KEY);
                if (result && typeof result.catch === 'function') result.catch(() => {});
            }
        } catch (e) {
            // 扩展存储不可用时只清理本地回退。
        }
        try {
            localStorage.removeItem(SI_CHAT_STORAGE_KEY);
        } catch (e) { /* 忽略 */ }
    },
    /** 首次打开面板前把历史装载到 _siMessages，之后的会话直接沿用内存里的消息。 */
    async ensureSiChatHistoryLoaded() {
        if (this._siHistoryLoaded) return;
        this._siHistoryLoaded = true;
        if (this._siMessages && this._siMessages.length > 0) return;
        this._siMessages = await this.readSiChatHistory();
    },
    clearSiChatHistory() {
        // 先中止在途请求并作废其 runId，避免停止后把残留回复重新写回记录。
        if (this._siAbort) {
            try {
                this._siAbort.abort();
            } catch (e) { /* 忽略 */ }
        }
        this._siRunId = (this._siRunId || 0) + 1;
        this._siBusy = false;
        this._siAbort = null;
        this._siMessages = [];
        this._siHistoryLoaded = true;
        this.removeSiChatHistory();
        const body = document.getElementById('si-agent-body');
        if (body) body.innerHTML = '';
        this.setSiStatus('');
        this.setSiComposerBusy(false);
        this.showNotification('SI 聊天记录已清空');
    },
    exportSiChatHistory() {
        const messages = (this._siMessages || []).filter(item => item && typeof item.content === 'string');
        if (messages.length === 0) {
            this.showNotification('暂无聊天记录');
            return;
        }
        const version = (typeof VERSION !== 'undefined') ? VERSION : 'unknown';
        const now = new Date();
        const timestamp = now.toISOString();
        const lines = [
            '# SI Agent 聊天记录',
            '',
            '- 导出时间：' + now.toLocaleString('zh-CN', { hour12: false }),
            '- 版本：' + version,
            ''
        ];
        messages.forEach(message => {
            lines.push(message.role === 'user' ? '## 用户' : '## SI Agent', '', message.content, '');
        });

        const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'SI-Agent-Chat-' + timestamp.replace(/[:T]/g, '-').slice(0, 19) + '.md';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            URL.revokeObjectURL(url);
            if (a.parentNode) a.parentNode.removeChild(a);
        }, 0);
        this.showNotification('聊天记录已导出');
    },

    // ---------- 设置右栏 ----------

    openSiAccountSettings() {
        const modal = document.getElementById('settings-modal');
        if (!modal || !modal.classList.contains('show')) {
            // 从 /si 的未配置提示进入：先打开设置，等弹窗开始显示后再渲染右栏。
            this.openSettings('context');
            setTimeout(() => this.showSiAccountInRightPanel(), 100);
            return;
        }
        this.showSiAccountInRightPanel();
    },
    showSiAccountInRightPanel() {
        const rightPanel = document.getElementById('right-panel-upper');
        if (!rightPanel) return;
        this.exitSidePanelScope();
        const modal = document.getElementById('settings-modal');
        if (modal) modal.classList.add('right-panel-open');
        this.renderSiAccountView(rightPanel);
    },
    renderSiAccountView(rightPanelUpper, skipAnimation) {
        if (!rightPanelUpper) return;
        const cfg = this.getSiAgentConfig();
        const isMcp = cfg.mode === 'mcp';
        const modeDef = SI_MODE_DEFS.find(def => def.value === cfg.mode) || SI_MODE_DEFS[0];
        const providerDef = getSiProviderDef(cfg.mode, cfg.provider);
        const protocolDef = getSiProtocolDef(cfg.protocol);

        rightPanelUpper.innerHTML = '';
        delete rightPanelUpper.dataset.subView;
        rightPanelUpper.dataset.menuType = 'si-account';

        const container = document.createElement('div');
        container.className = 'settings-menu-container si-account-view' + (skipAnimation ? '' : ' slide-in-right');

        container.appendChild(this.siBuildNavRow('接入方式:', modeDef.label, () => this.openSiPicker('mode')));
        if (!isMcp) {
            container.appendChild(this.siBuildNavRow('模型提供方:', providerDef.label, () => this.openSiPicker('provider')));
            container.appendChild(this.siBuildNavRow('请求协议:', protocolDef.label, () => this.openSiPicker('protocol')));
        }

        const urlRow = this.siBuildInputRow('服务地址:', {
            id: 'si-base-url',
            value: cfg.baseUrl,
            placeholder: providerDef.placeholder
        });
        const keyRow = this.siBuildInputRow('API Key:', {
            id: 'si-api-key',
            type: 'password',
            value: cfg.apiKey,
            placeholder: '可留空'
        });
        const modelRow = this.siBuildInputRow('模型:', {
            id: 'si-model',
            value: cfg.model,
            placeholder: providerDef.model || protocolDef.model
        });
        container.appendChild(urlRow.group);
        container.appendChild(keyRow.group);
        container.appendChild(modelRow.group);

        const buttonContainer = document.createElement('div');
        buttonContainer.className = 'settings-menu-button-container';
        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'settings-menu-confirm-primary';
        saveBtn.textContent = '保存';
        buttonContainer.appendChild(saveBtn);
        container.appendChild(buttonContainer);

        const save = () => {
            const baseUrl = urlRow.input.value.trim();
            if (!baseUrl) {
                this.showNotification('请填写服务地址');
                urlRow.input.focus();
                return;
            }
            this.settings.siAgent = normalizeSiAgentConfig({
                mode: cfg.mode,
                provider: cfg.provider,
                protocol: cfg.protocol,
                baseUrl: baseUrl,
                apiKey: keyRow.input.value,
                model: modelRow.input.value
            });
            this.saveSettings();
            this.syncSiAccountSummary();
            this.showNotification('SI 账户设置已保存');
        };
        saveBtn.addEventListener('click', save);
        [urlRow.input, keyRow.input, modelRow.input].forEach(input => {
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    save();
                }
            });
        });

        rightPanelUpper.appendChild(container);
    },
    /**
     * 可下钻行：与设置主页「小组件列表 / 快速访问链接」同款（右向箭头，点击进入子页）。
     */
    siBuildNavRow(labelText, statusText, onClick) {
        const group = document.createElement('div');
        group.className = 'setting-group';

        const label = document.createElement('label');
        label.textContent = labelText;
        group.appendChild(label);

        const box = document.createElement('div');
        box.className = 'custom-select';
        const selected = document.createElement('div');
        selected.className = 'select-selected select-drill';
        selected.textContent = statusText;
        selected.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            onClick();
        });
        box.appendChild(selected);
        group.appendChild(box);
        return group;
    },
    siBuildInputRow(labelText, opts) {
        const group = document.createElement('div');
        group.className = 'setting-group';

        const label = document.createElement('label');
        label.textContent = labelText;
        group.appendChild(label);

        const input = document.createElement('input');
        input.type = opts.type || 'text';
        input.className = 'setting-input';
        input.id = opts.id;
        input.value = opts.value || '';
        input.placeholder = opts.placeholder || '';
        input.autocomplete = 'off';
        group.appendChild(input);

        return { group: group, input: input };
    },
    /**
     * 进入选择页前把输入框内容收回设置：面板重绘后不丢失未保存的地址与密钥。
     */
    captureSiFormValues() {
        const rightPanel = document.getElementById('right-panel-upper');
        const urlInput = document.getElementById('si-base-url');
        if (!rightPanel || !urlInput || rightPanel.dataset.subView) return;
        const keyInput = document.getElementById('si-api-key');
        const modelInput = document.getElementById('si-model');
        const cfg = this.getSiAgentConfig();
        this.settings.siAgent = normalizeSiAgentConfig({
            mode: cfg.mode,
            provider: cfg.provider,
            protocol: cfg.protocol,
            baseUrl: urlInput.value,
            apiKey: keyInput ? keyInput.value : cfg.apiKey,
            model: modelInput ? modelInput.value : cfg.model
        });
    },
    openSiPicker(kind) {
        const rightPanel = document.getElementById('right-panel-upper');
        if (!rightPanel) return;
        this.captureSiFormValues();
        const modal = document.getElementById('settings-modal');
        if (modal) modal.classList.add('right-panel-open');
        this.panelTransition(rightPanel, 'push', () => this.renderSiPickerView(rightPanel, kind));
    },
    getSiPickerDefs(kind) {
        if (kind === 'mode') return SI_MODE_DEFS;
        if (kind === 'protocol') return SI_PROTOCOL_DEFS;
        return getSiProviderDefsByMode(this.getSiAgentConfig().mode);
    },
    renderSiPickerView(rightPanel, kind) {
        if (!rightPanel) return;
        rightPanel.dataset.menuType = 'si-account';
        rightPanel.dataset.subView = 'si-picker-' + kind;
        rightPanel.innerHTML = '';

        const cfg = this.getSiAgentConfig();
        const current = kind === 'provider' ? cfg.provider : cfg[kind];

        const container = document.createElement('div');
        container.className = 'settings-menu-container';
        const optionsList = document.createElement('div');
        optionsList.className = 'settings-menu-options';

        this.getSiPickerDefs(kind).forEach(def => {
            const option = document.createElement('div');
            option.className = 'settings-menu-option';
            option.textContent = def.label;
            if (def.value === current) option.classList.add('selected');
            option.addEventListener('click', (e) => {
                e.stopPropagation();
                this.applySiPickerChoice(kind, def.value);
            });
            optionsList.appendChild(option);
        });

        container.appendChild(optionsList);
        rightPanel.appendChild(container);
    },
    /**
     * 选择页的改动即时生效：与其他设置项一致，选择后立即持久化并回到表单页。
     * 服务地址与模型只在为空或仍是上一个预设的默认值时替换，避免覆盖用户已填内容。
     */
    applySiPickerChoice(kind, value) {
        const cfg = this.getSiAgentConfig();
        const prevProviderDef = getSiProviderDef(cfg.mode, cfg.provider);
        let next = cfg;

        if (kind === 'mode') {
            const mode = value === 'direct' ? 'direct' : 'mcp';
            const providerDef = getSiProviderDef(mode, cfg.provider);
            next = Object.assign({}, cfg, {
                mode: mode,
                provider: providerDef.value,
                protocol: providerDef.protocol,
                baseUrl: (!cfg.baseUrl || cfg.baseUrl === prevProviderDef.baseUrl) ? providerDef.baseUrl : cfg.baseUrl,
                model: mode === 'mcp'
                    ? providerDef.model
                    : ((!cfg.model || cfg.model === prevProviderDef.model) ? providerDef.model : cfg.model)
            });
        } else if (kind === 'provider') {
            const providerDef = getSiProviderDef(cfg.mode, value);
            next = Object.assign({}, cfg, {
                provider: providerDef.value,
                protocol: providerDef.protocol,
                baseUrl: (!cfg.baseUrl || cfg.baseUrl === prevProviderDef.baseUrl) ? providerDef.baseUrl : cfg.baseUrl,
                model: (!cfg.model || cfg.model === prevProviderDef.model) ? providerDef.model : cfg.model
            });
        } else if (kind === 'protocol') {
            next = Object.assign({}, cfg, { protocol: getSiProtocolDef(value).value });
        }

        this.settings.siAgent = normalizeSiAgentConfig(next);
        this.saveSettings();
        this.syncSiAccountSummary();

        const rightPanel = document.getElementById('right-panel-upper');
        if (rightPanel) {
            this.panelTransition(rightPanel, 'pop', () => this.renderSiAccountView(rightPanel, true));
        }
    },
    backFromSiPicker(rightPanel) {
        const panel = rightPanel || document.getElementById('right-panel-upper');
        if (!panel) return;
        this.panelTransition(panel, 'pop', () => this.renderSiAccountView(panel, true));
    },

    // ---------- 对话面板 ----------

    async executeSiAgentQuery(text) {
        const query = (text || '').trim();
        if (!query) {
            this.showNotification('请输入要发送给 SI Agent 的内容');
            return;
        }

        const cfg = this.getSiAgentConfig();
        if (!cfg.baseUrl) {
            this.showNotification('请先在 设置 → SI 账户设置 中填写服务地址');
            this.openSiAccountSettings();
            return;
        }

        await this.ensureSiChatHistoryLoaded();

        // 离开搜索框的组件模式，把空间让给对话面板。
        const searchInput = document.getElementById('search-input');
        if (searchInput) searchInput.value = '';
        const clearBtn = document.querySelector('.search-clear-btn');
        if (clearBtn) clearBtn.style.display = 'none';
        this.exitSearchCommandMode(false);
        this.hideSearchCommandList();
        this.hideSearchHistory();
        this.setFocusSearchFocused(false);
        if (searchInput) searchInput.blur();

        this._siMessages = this._siMessages || [];
        this._siMessages.push({ role: 'user', content: query });
        this.saveSiChatHistory();
        this.showSiAgentPanel(cfg);
        await this.sendSiAgentMessage();
    },
    showSiAgentPanel(cfg) {
        const panel = document.getElementById('si-agent-panel');
        const body = document.getElementById('si-agent-body');
        if (!panel || !body) return;

        this.setupSiAgentPanel();

        body.innerHTML = '';
        (this._siMessages || []).forEach(message => this.appendSiBubble(message.role, message.content));
        const meta = document.getElementById('si-agent-meta');
        if (meta) {
            const parts = [cfg.mode === 'mcp' ? 'MCP 接入' : getSiProviderDef(cfg.mode, cfg.provider).label];
            if (cfg.model) parts.push(cfg.model);
            meta.textContent = parts.join(' · ');
        }
        this.setSiStatus('');
        this.setSiComposerBusy(false);

        const input = document.getElementById('si-agent-input');
        if (input) input.value = '';

        panel.classList.add('show');
        panel.setAttribute('aria-hidden', 'false');
    },
    setupSiAgentPanel() {
        const panel = document.getElementById('si-agent-panel');
        if (!panel || this._siPanelBound) return;
        this._siPanelBound = true;

        const closeBtn = document.getElementById('si-agent-close');
        if (closeBtn) closeBtn.addEventListener('click', () => this.closeSiAgentPanel());

        const clearBtn = document.getElementById('si-agent-clear');
        if (clearBtn) clearBtn.addEventListener('click', () => this.clearSiChatHistory());

        const exportBtn = document.getElementById('si-agent-export');
        if (exportBtn) exportBtn.addEventListener('click', () => this.exportSiChatHistory());

        panel.addEventListener('click', (e) => {
            if (e.target === panel) this.closeSiAgentPanel();
        });

        const sendBtn = document.getElementById('si-agent-send');
        if (sendBtn) sendBtn.addEventListener('click', () => this.submitSiComposer());

        const input = document.getElementById('si-agent-input');
        if (input) {
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.submitSiComposer();
                }
            });
        }

        // 捕获阶段拦截 Esc，避免同一次按键再触发设置弹窗的关闭逻辑。
        this._siEscHandler = (e) => {
            if (e.key !== 'Escape') return;
            if (!panel.classList.contains('show')) return;
            e.preventDefault();
            e.stopPropagation();
            this.closeSiAgentPanel();
        };
        document.addEventListener('keydown', this._siEscHandler, true);
    },
    closeSiAgentPanel() {
        if (this._siAbort) {
            try {
                this._siAbort.abort();
            } catch (e) { /* 忽略 */ }
        }
        const panel = document.getElementById('si-agent-panel');
        if (panel) {
            panel.classList.remove('show');
            panel.setAttribute('aria-hidden', 'true');
        }
        const input = document.getElementById('si-agent-input');
        if (input) input.blur();
        // 保留 _siMessages：关闭面板后聊天记录继续存在内存与存储中，下次打开可继续。
    },
    appendSiBubble(role, content) {
        const body = document.getElementById('si-agent-body');
        if (!body) return null;
        const bubble = document.createElement('div');
        bubble.className = 'si-agent-msg ' + (role === 'user' ? 'user' : 'assistant');
        bubble.textContent = content || '';
        body.appendChild(bubble);
        this.scrollSiBody();
        return bubble;
    },
    scrollSiBody() {
        const body = document.getElementById('si-agent-body');
        if (body) body.scrollTop = body.scrollHeight;
    },
    setSiStatus(text) {
        const status = document.getElementById('si-agent-status');
        if (status) status.textContent = text || '';
    },
    setSiComposerBusy(busy) {
        const sendBtn = document.getElementById('si-agent-send');
        const input = document.getElementById('si-agent-input');
        if (sendBtn) {
            const icon = sendBtn.querySelector('.material-icons');
            sendBtn.classList.toggle('stop', busy);
            sendBtn.title = busy ? '停止' : '发送';
            sendBtn.setAttribute('aria-label', busy ? '停止' : '发送');
            if (icon) icon.textContent = busy ? 'stop' : 'arrow_upward';
        }
        if (input) input.disabled = busy;
    },
    submitSiComposer() {
        if (this._siBusy) {
            if (this._siAbort) this._siAbort.abort();
            return;
        }
        const input = document.getElementById('si-agent-input');
        if (!input) return;
        const text = input.value.trim();
        if (!text) return;
        input.value = '';
        this._siMessages = this._siMessages || [];
        this._siMessages.push({ role: 'user', content: text });
        this.saveSiChatHistory();
        this.appendSiBubble('user', text);
        this.sendSiAgentMessage();
    },
    async sendSiAgentMessage() {
        if (this._siBusy) return;
        const cfg = this.getSiAgentConfig();
        const messages = this._siMessages || [];
        if (messages.length === 0) return;

        if (!cfg.baseUrl) {
            this.setSiStatus('请先在设置 → SI 账户设置 中填写服务地址');
            return;
        }

        this._siBusy = true;
        const runId = (this._siRunId || 0) + 1;
        this._siRunId = runId;
        this.setSiComposerBusy(true);
        this.setSiStatus('正在连接…');

        const assistantEl = this.appendSiBubble('assistant', '');
        if (assistantEl) assistantEl.classList.add('streaming');
        let fullText = '';
        let requestUrl = '';

        this._siAbort = new AbortController();
        try {
            const request = this.buildSiRequest(cfg, messages);
            const sendOptions = {
                method: 'POST',
                headers: request.headers,
                body: JSON.stringify(request.body),
                signal: this._siAbort.signal
            };
            requestUrl = request.url;
            let response = await this.siFetch(request.url, sendOptions);
            // 本地 OpenAI 兼容服务有的挂在根路径、有的挂在 /v1：主机后没写路径时，
            // 先按用户填写的地址请求，404/405 再自动试另一种，避免猜错前缀。
            if ((response.status === 404 || response.status === 405) && request.fallbackUrl) {
                requestUrl = request.fallbackUrl;
                response = await this.siFetch(request.fallbackUrl, sendOptions);
            }
            if (!response.ok) {
                const detail = await response.text().catch(() => '');
                throw new Error(this.describeSiHttpError(response.status, detail));
            }

            // MCP 模式下「响应头到了」不等于「开始生成」，要等 Agent 真接单。
            const serving = this.readSiServingAgent(response);
            if (cfg.mode === 'mcp') {
                this.setSiStatus(serving ? serving + ' 已接单，正在生成…' : '等待 Agent 接单…');
            } else {
                this.setSiStatus('正在生成…');
            }
            let streaming = false;
            fullText = await this.consumeSiResponse(response, cfg.protocol, (partial) => {
                if (!streaming) {
                    streaming = true;
                    this.setSiStatus('正在生成…');
                }
                if (assistantEl) assistantEl.textContent = partial;
                this.scrollSiBody();
            });
            if (!fullText.trim()) throw new Error('服务未返回内容');

            if (assistantEl) assistantEl.textContent = fullText;
            this._siMessages.push({ role: 'assistant', content: fullText });
            this.saveSiChatHistory();
            this.setSiStatus(serving ? '由 ' + serving + ' 回答' : '');
        } catch (err) {
            if (runId !== this._siRunId) return;
            if (err.name === 'AbortError') {
                if (fullText.trim()) {
                    this._siMessages.push({ role: 'assistant', content: fullText });
                    this.saveSiChatHistory();
                }
                if (assistantEl) {
                    assistantEl.textContent = (fullText || assistantEl.textContent || '') + '\n（已停止）';
                    assistantEl.classList.add('aborted');
                }
                this.setSiStatus('已停止');
            } else {
                if (assistantEl) {
                    assistantEl.textContent = '请求失败：' + this.describeSiError(err, requestUrl, cfg);
                    assistantEl.classList.add('error');
                }
                this.setSiStatus('请求失败');
            }
        } finally {
            if (runId !== this._siRunId) return;
            if (assistantEl) assistantEl.classList.remove('streaming');
            this._siBusy = false;
            this._siAbort = null;
            this.setSiComposerBusy(false);
            this.scrollSiBody();
            const panel = document.getElementById('si-agent-panel');
            const input = document.getElementById('si-agent-input');
            if (panel && panel.classList.contains('show') && input) input.focus();
        }
    },
    async siFetch(url, options) {
        try {
            return await fetch(url, options);
        } catch (err) {
            // 用户主动停止时不能被代理回退重新发一次请求。
            if (err.name === 'AbortError') throw err;
            if (typeof ProxyManager !== 'undefined' && ProxyManager.isProxyEnabled()) {
                return await ProxyManager.proxiedFetch(url, options);
            }
            throw err;
        }
    },
    /** 读取 Hub 回填的实际接单 Agent（响应头 X-OOO-Agent）。 */
    readSiServingAgent(response) {
        try {
            const raw = response.headers && response.headers.get('x-ooo-agent');
            return raw ? decodeURIComponent(raw) : '';
        } catch (e) {
            return '';
        }
    },
    /**
     * 把非 2xx 响应翻译成一句话：本地 Hub 的报错体是 {error:{message}}，
     * 直接把 JSON 原样丢进气泡可读性太差。
     */
    describeSiHttpError(status, body) {
        const raw = (body || '').trim();
        let message = raw;
        if (raw) {
            try {
                const parsed = JSON.parse(raw);
                if (parsed && parsed.error && typeof parsed.error.message === 'string') {
                    message = parsed.error.message;
                }
            } catch (e) { /* 不是 JSON，按原文用 */ }
        }
        if (message.length > 300) message = message.slice(0, 300) + '…';
        return 'HTTP ' + status + (message ? '：' + message : '');
    },
    /**
     * 把请求失败翻译成可操作的提示：网络错误给出实际请求地址，
     * 404 额外提示地址前缀与协议可能不匹配，便于直接对照本地服务端点。
     */
    describeSiError(err, requestUrl, cfg) {
        const raw = (err && err.message) ? err.message : String(err);
        let message;
        if (/Failed to fetch|NetworkError|Load failed|ERR_/i.test(raw)) {
            message = '无法连接到 ' + (requestUrl || '服务地址')
                + '\n请确认服务已启动、端口正确，且地址带 http:// 或 https://';
            if (cfg && cfg.mode === 'mcp') {
                message += '\n请先启动本地中枢：在 OOOMCP 目录运行 node cli.js up'
                    + '（没装过就跑 node cli.js install 一键安装），'
                    + '然后在 Agent 工具里说「连接 OOO，开始值守」。';
            }
        } else {
            message = raw + (requestUrl ? '\n请求地址：' + requestUrl : '');
        }
        if (/^HTTP (404|405)/.test(raw)) {
            message += '\n提示：地址或协议可能不匹配，可检查是否需要 /v1 前缀；'
                + 'Ollama（默认端口 11434）需要在「请求协议」选择 Ollama Chat。';
        }
        return message;
    },

    // ---------- 请求与解析 ----------

    /**
     * 按协议拼接请求：服务地址允许直接写完整端点，否则自动补上对应路径。
     */
    buildSiRequest(cfg, messages) {
        const providerDef = getSiProviderDef(cfg.mode, cfg.provider);
        const protocolDef = getSiProtocolDef(cfg.protocol);
        const model = cfg.model || providerDef.model || protocolDef.model;
        const baseUrl = cfg.baseUrl.replace(/\/+$/, '');
        const headers = { 'Content-Type': 'application/json' };
        let url = '';
        let body;

        if (cfg.protocol === 'anthropic') {
            if (cfg.apiKey) headers['x-api-key'] = cfg.apiKey;
            headers['anthropic-version'] = '2023-06-01';
            // 浏览器直连 Anthropic 官方接口需要显式声明，否则会被 CORS 预检拦下。
            headers['anthropic-dangerous-direct-browser-access'] = 'true';
            url = appendSiPath(baseUrl, protocolDef.endpoint);

            const system = messages
                .filter(message => message.role === 'system')
                .map(message => message.content)
                .join('\n');
            body = {
                model: model,
                max_tokens: 4096,
                messages: messages
                    .filter(message => message.role !== 'system')
                    .map(message => ({
                        role: message.role === 'assistant' ? 'assistant' : 'user',
                        content: message.content
                    })),
                stream: true
            };
            if (system) body.system = system;
        } else if (cfg.protocol === 'gemini') {
            if (cfg.apiKey) headers['x-goog-api-key'] = cfg.apiKey;
            url = buildSiGeminiUrl(baseUrl, model);

            const system = messages
                .filter(message => message.role === 'system')
                .map(message => message.content)
                .join('\n');
            body = {
                contents: messages
                    .filter(message => message.role !== 'system')
                    .map(message => ({
                        role: message.role === 'assistant' ? 'model' : 'user',
                        parts: [{ text: message.content }]
                    }))
            };
            if (system) body.systemInstruction = { parts: [{ text: system }] };
        } else if (cfg.protocol === 'ollama') {
            if (cfg.apiKey) headers.Authorization = 'Bearer ' + cfg.apiKey;
            url = appendSiPath(baseUrl, protocolDef.endpoint);
            body = {
                model: model,
                messages: messages.map(message => ({ role: message.role, content: message.content })),
                stream: true
            };
        } else if (cfg.protocol === 'responses') {
            if (cfg.apiKey) headers.Authorization = 'Bearer ' + cfg.apiKey;
            url = appendSiPath(baseUrl, protocolDef.endpoint);
            body = {
                model: model,
                input: messages.map(message => ({
                    role: message.role,
                    content: [{
                        type: message.role === 'assistant' ? 'output_text' : 'input_text',
                        text: message.content
                    }]
                })),
                stream: true
            };
        } else {
            if (cfg.apiKey) headers.Authorization = 'Bearer ' + cfg.apiKey;
            url = appendSiPath(baseUrl, protocolDef.endpoint);
            body = {
                model: model,
                messages: messages.map(message => ({
                    role: message.role,
                    content: message.content
                })),
                stream: true
            };
        }

        // OpenAI 兼容服务有两种常见部署：根路径或 /v1 下。
        // 主机后没有写路径时先按原样请求，404 再自动试补上 /v1 的地址。
        let fallbackUrl = '';
        if (cfg.protocol === 'chat' || cfg.protocol === 'responses') {
            const afterScheme = baseUrl.replace(/^https?:\/\//i, '');
            if (afterScheme.indexOf('/') === -1) {
                const candidate = appendSiPath(baseUrl + '/v1', protocolDef.endpoint);
                if (candidate !== url) fallbackUrl = candidate;
            }
        }

        return { url: url, fallbackUrl: fallbackUrl, headers: headers, body: body };
    },
    async consumeSiResponse(response, protocol, onPartial) {
        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (!response.body || contentType.includes('application/json')) {
            const raw = await response.text();
            return this.parseSiJsonText(raw, protocol);
        }

        // Ollama 的流式响应是逐行 JSON，其余协议统一按 SSE 的 data: 行解析。
        const isNdjson = contentType.includes('ndjson');
        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        let raw = '';
        let text = '';
        let sawEvent = false;
        let streamError = '';

        const handleLine = (line) => {
            const cleaned = line.replace(/\r$/, '').trim();
            if (!cleaned) return;
            let payload = cleaned;
            if (!isNdjson) {
                if (!cleaned.startsWith('data:')) return;
                payload = cleaned.slice(5).trim();
                if (!payload || payload === '[DONE]') return;
            }
            let event;
            try {
                event = JSON.parse(payload);
            } catch (e) {
                return;
            }
            sawEvent = true;
            if (event && event.type === 'error' && event.error && typeof event.error.message === 'string') {
                streamError = event.error.message;
                return;
            }
            const delta = this.extractSiDelta(event, protocol);
            if (delta) {
                text += delta;
                onPartial(text);
            } else if (!text) {
                // 部分实现只发送 done/completed 事件，没有逐字 delta。
                const finalText = this.extractSiDoneText(event, protocol);
                if (finalText) {
                    text = finalText;
                    onPartial(text);
                }
            }
        };

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const chunk = decoder.decode(value, { stream: true });
            raw += chunk;
            buffer += chunk;
            const lines = buffer.split('\n');
            buffer = lines.pop();
            lines.forEach(handleLine);
        }
        buffer += decoder.decode();
        if (buffer) handleLine(buffer);

        if (text) return text;
        if (streamError) throw new Error(streamError);
        if (sawEvent) return '';

        // 非流式的纯文本或 JSON 回退。
        const parsed = this.parseSiJsonText(raw, protocol);
        if (parsed) {
            onPartial(parsed);
            return parsed;
        }
        return raw.trim();
    },
    parseSiJsonText(raw, protocol) {
        const trimmed = (raw || '').trim();
        if (!trimmed) return '';
        try {
            return this.extractSiResponseText(JSON.parse(trimmed), protocol) || trimmed;
        } catch (e) {
            return trimmed;
        }
    },
    extractSiDelta(event, protocol) {
        if (!event || typeof event !== 'object') return '';

        if (protocol === 'anthropic') {
            if (event.type === 'content_block_delta' && event.delta && typeof event.delta.text === 'string') {
                return event.delta.text;
            }
            if (event.type === 'content_block_start' && event.content_block
                && typeof event.content_block.text === 'string') {
                return event.content_block.text;
            }
            return '';
        }

        if (protocol === 'gemini') {
            const candidate = Array.isArray(event.candidates) ? event.candidates[0] : null;
            return candidate ? this.extractSiGeminiText(candidate.content) : '';
        }

        if (protocol === 'ollama') {
            if (event.message && typeof event.message.content === 'string') return event.message.content;
            if (typeof event.response === 'string') return event.response;
            return '';
        }

        if (protocol === 'responses') {
            if (event.type === 'response.output_text.delta' && typeof event.delta === 'string') {
                return event.delta;
            }
            if (event.type === 'response.content_part.delta'
                && event.delta && typeof event.delta.text === 'string') {
                return event.delta.text;
            }
            if (typeof event.delta === 'string' && typeof event.type === 'string'
                && event.type.indexOf('delta') !== -1) {
                return event.delta;
            }
            return '';
        }

        const choice = Array.isArray(event.choices) ? event.choices[0] : null;
        if (choice) {
            if (choice.delta && typeof choice.delta.content === 'string') return choice.delta.content;
            if (choice.message) return this.extractSiContentValue(choice.message.content);
            if (typeof choice.text === 'string') return choice.text;
        }
        if (typeof event.delta === 'string') return event.delta;
        if (typeof event.content === 'string') return event.content;
        return '';
    },
    extractSiDoneText(event, protocol) {
        if (!event || typeof event !== 'object') return '';

        if (protocol === 'responses') {
            if (event.type === 'response.output_text.done' && typeof event.text === 'string') {
                return event.text;
            }
            if (event.type === 'response.completed' && event.response) {
                return this.extractSiResponseText(event.response, 'responses');
            }
            return '';
        }

        if (protocol === 'anthropic') {
            if (event.type === 'message_stop' && event.message) {
                return this.extractSiResponseText(event.message, 'anthropic');
            }
            return '';
        }

        if (protocol === 'gemini') {
            return this.extractSiResponseText(event, 'gemini');
        }

        if (protocol === 'ollama') {
            if (event.message && typeof event.message.content === 'string') return event.message.content;
            return '';
        }

        const choice = Array.isArray(event.choices) ? event.choices[0] : null;
        if (choice && choice.message) return this.extractSiContentValue(choice.message.content);
        return '';
    },
    extractSiResponseText(data, protocol) {
        if (!data) return '';
        if (typeof data === 'string') return data;

        if (protocol === 'anthropic') {
            if (Array.isArray(data.content)) return this.extractSiContentValue(data.content);
            if (data.error && typeof data.error.message === 'string') return '';
        }

        if (protocol === 'gemini') {
            const candidate = Array.isArray(data.candidates) ? data.candidates[0] : null;
            if (candidate) return this.extractSiGeminiText(candidate.content);
        }

        if (protocol === 'ollama') {
            if (data.message && typeof data.message.content === 'string') return data.message.content;
            if (typeof data.response === 'string') return data.response;
        }

        if (protocol === 'responses' || (data.output && typeof data.output_text !== 'undefined')) {
            if (typeof data.output_text === 'string') return data.output_text;
            if (data.response && typeof data.response.output_text === 'string') return data.response.output_text;

            const output = data.output || (data.response && data.response.output);
            if (Array.isArray(output)) {
                const parts = [];
                output.forEach(item => {
                    if (!item || !Array.isArray(item.content)) return;
                    item.content.forEach(part => {
                        if (part && typeof part.text === 'string') parts.push(part.text);
                    });
                });
                if (parts.length) return parts.join('');
            }
        }

        const choice = Array.isArray(data.choices) ? data.choices[0] : null;
        if (choice) {
            if (choice.message) return this.extractSiContentValue(choice.message.content);
            if (typeof choice.text === 'string') return choice.text;
        }

        if (typeof data.reply === 'string') return data.reply;
        if (typeof data.content === 'string') return data.content;
        if (typeof data.message === 'string') return data.message;
        return '';
    },
    extractSiContentValue(value) {
        if (typeof value === 'string') return value;
        if (Array.isArray(value)) {
            return value
                .map(part => {
                    if (typeof part === 'string') return part;
                    if (part && typeof part.text === 'string') return part.text;
                    return '';
                })
                .join('');
        }
        return '';
    },
    extractSiGeminiText(content) {
        if (!content || !Array.isArray(content.parts)) return '';
        return content.parts
            .map(part => (part && typeof part.text === 'string') ? part.text : '')
            .join('');
    }
};
