/**
 * AI Agent 小组件：复用设置里的 SI 账户，与 /si 面板走同一套 MCP / 纯 API 接入。
 * 交互为消息列表、输入框、流式响应与停止按钮。
 */
import { WidgetBase } from './WidgetBase.js';
import { ProxyManager } from '../proxy.js';
import { SiAgentMixin, normalizeSiAgentConfig } from '../mixins/SiAgentMixin.js';

export class AiAgentWidget extends WidgetBase {
    constructor(config) {
        super(config);
        this.type = 'ai-agent';
        this.messages = (this.data && Array.isArray(this.data.messages)) ? this.data.messages : [];
        this.busy = false;
        this.abortController = null;
        this.cfg = this.resolveConfig();
    }

    /** 读取全局 SI 账户配置；主页面直接复用实例方法，侧边栏从设置快照归一化。 */
    resolveConfig() {
        if (this.ooo && typeof this.ooo.getSiAgentConfig === 'function') {
            return this.ooo.getSiAgentConfig();
        }
        return normalizeSiAgentConfig(this.ooo && this.ooo.settings && this.ooo.settings.siAgent);
    }

    buildContent() {
        this.element.classList.add('widget-ai');
        this.cfg = this.resolveConfig();

        // 头部：标题与接入方式。
        this.headerEl = document.createElement('div');
        this.headerEl.className = 'widget-ai-header';
        this.headerEl.innerHTML = '<span>SI Agent</span>';

        this.statusEl = document.createElement('span');
        this.statusEl.className = 'widget-ai-status';
        this.dotEl = document.createElement('span');
        this.dotEl.className = 'widget-ai-dot';
        if (this.cfg.mode !== 'mcp') this.dotEl.style.display = 'none';
        this.statusText = document.createElement('span');
        this.statusText.textContent = this.cfg.mode === 'mcp' ? 'MCP 接入' : '纯 API 调用';
        this.statusEl.appendChild(this.dotEl);
        this.statusEl.appendChild(this.statusText);
        this.headerEl.appendChild(this.statusEl);

        this.element.appendChild(this.headerEl);

        if (!this.cfg.baseUrl) {
            this.renderNoConfig();
            return;
        }

        this.buildChat();
        if (this.cfg.mode === 'mcp') {
            this.checkConnection(this.cfg);
            // 值守状态会变，定期刷新，别让一个过期绿灯骗人。
            if (!this._statusTimer) {
                this._statusTimer = this.setIntervalTimer(() => this.checkConnection(this.cfg), 15000);
            }
        }
    }

    renderNoConfig() {
        const noConfig = document.createElement('div');
        noConfig.className = 'widget-ai-no-config';
        noConfig.innerHTML = '<span>未配置 SI 账户</span>';
        const btn = document.createElement('button');
        btn.className = 'widget-ai-no-config-btn';
        btn.textContent = '去设置';
        btn.addEventListener('click', () => {
            if (this.ooo && typeof this.ooo.openSiAccountSettings === 'function') {
                this.ooo.openSiAccountSettings();
                return;
            }
            if (this.ooo && typeof this.ooo.openWidgetSettings === 'function') {
                this.ooo.openWidgetSettings(this.id);
            }
        });
        noConfig.appendChild(btn);
        this.element.appendChild(noConfig);
    }

    buildChat() {
        // 消息列表
        this.messagesEl = document.createElement('div');
        this.messagesEl.className = 'widget-ai-messages';

        // 输入行
        this.inputRow = document.createElement('div');
        this.inputRow.className = 'widget-ai-input-row';

        this.inputEl = document.createElement('input');
        this.inputEl.className = 'widget-ai-input';
        this.inputEl.type = 'text';
        this.inputEl.placeholder = '输入消息…';
        this.inputEl.maxLength = 500;

        this.sendBtn = document.createElement('button');
        this.sendBtn.className = 'widget-ai-send-btn';
        this.sendBtn.innerHTML = '➤';
        this.sendBtn.title = '发送';

        this.inputRow.appendChild(this.inputEl);
        this.inputRow.appendChild(this.sendBtn);

        this.element.appendChild(this.messagesEl);
        this.element.appendChild(this.inputRow);

        // 恢复历史消息。
        this.messages.forEach(m => this.appendMessage(m.role, m.content, false));

        // 事件
        this.sendBtn.addEventListener('click', () => {
            if (this.busy && this.abortController) {
                this.abortController.abort();
                return;
            }
            this.send();
        });
        this.inputEl.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') this.send();
        });
    }

    appendMessage(role, content, save = true) {
        if (!this.messagesEl) return;
        const msg = document.createElement('div');
        msg.className = 'widget-ai-msg ' + (role === 'user' ? 'user' : 'ai');
        msg.textContent = content;
        this.messagesEl.appendChild(msg);
        this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
        if (save) {
            this.messages.push({ role: role, content: content });
            this.persist();
        }
    }

    /**
     * 刷新接入状态：/health 只要 Hub 活着就返回 200，所以「亮绿灯」必须要求
     * 有 Agent 正在值守，否则用户看到绿灯却发不出去。
     */
    async checkConnection(cfg) {
        const config = cfg || this.cfg || this.resolveConfig();
        if (!config || config.mode !== 'mcp' || !config.baseUrl) return;
        let reachable = false;
        let serving = [];
        try {
            const origin = new URL(config.baseUrl).origin;
            // 状态探测每 15 秒一次，用普通定时器，避免 WidgetBase 的定时器数组无限增长。
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 3000);
            try {
                const resp = await fetch(origin + '/health', { signal: controller.signal });
                if (resp.ok) {
                    reachable = true;
                    const data = await resp.json().catch(() => null);
                    const agents = (data && Array.isArray(data.agents)) ? data.agents : [];
                    serving = agents.filter(a => a.online && a.waiting).map(a => a.name);
                }
            } finally {
                clearTimeout(timeout);
            }
        } catch (e) {
            reachable = false;
        }

        if (this.dotEl) this.dotEl.classList.toggle('online', serving.length > 0);
        if (this.statusText) {
            if (!reachable) {
                this.statusText.textContent = 'MCP 接入 · 未连接';
                this.statusText.title = '连不上本地中枢：请先运行 node hub/server.js';
            } else if (serving.length > 0) {
                this.statusText.textContent = 'MCP 接入 · 值守中';
                this.statusText.title = '正在值守：' + serving.join('、');
            } else {
                this.statusText.textContent = 'MCP 接入 · 无值守';
                this.statusText.title = '中枢在运行，但没有 Agent 值守：在 Agent 工具里说「连接 OOO，开始值守」';
            }
        }
    }

    async siFetch(url, options) {
        try {
            return await fetch(url, options);
        } catch (err) {
            if (err.name === 'AbortError') throw err;
            if (typeof ProxyManager !== 'undefined' && ProxyManager.isProxyEnabled()) {
                return await ProxyManager.proxiedFetch(url, options);
            }
            throw err;
        }
    }

    async send() {
        const text = this.inputEl.value.trim();
        if (!text || this.busy) return;

        const cfg = this.resolveConfig();
        if (!cfg.baseUrl) {
            this.renderNoConfig();
            return;
        }

        this.inputEl.value = '';
        this.appendMessage('user', text);

        this.busy = true;
        this.sendBtn.classList.add('stop');
        this.sendBtn.innerHTML = '■';
        this.sendBtn.title = '停止';
        this.inputEl.disabled = true;

        this.abortController = this.trackAbort(new AbortController());

        // AI 回复气泡
        const aiMsg = document.createElement('div');
        aiMsg.className = 'widget-ai-msg ai';
        this.messagesEl.appendChild(aiMsg);

        // 光标
        const cursor = document.createElement('span');
        cursor.className = 'widget-ai-cursor';
        aiMsg.appendChild(cursor);

        let fullText = '';
        let requestUrl = '';
        const self = this;

        const finish = (save = true) => {
            if (cursor.parentNode) cursor.remove();
            self.busy = false;
            self.sendBtn.classList.remove('stop');
            self.sendBtn.innerHTML = '➤';
            self.sendBtn.title = '发送';
            self.inputEl.disabled = false;
            if (save && fullText.trim()) {
                self.messages.push({ role: 'assistant', content: fullText.trim() });
                self.persist();
            }
        };

        try {
            const request = SiAgentMixin.buildSiRequest(cfg, this.messages);
            const sendOptions = {
                method: 'POST',
                headers: request.headers,
                body: JSON.stringify(request.body),
                signal: this.abortController.signal
            };

            requestUrl = request.url;
            let resp = await this.siFetch(requestUrl, sendOptions);
            if ((resp.status === 404 || resp.status === 405) && request.fallbackUrl) {
                requestUrl = request.fallbackUrl;
                resp = await this.siFetch(requestUrl, sendOptions);
            }
            if (!resp.ok) {
                const detail = await resp.text().catch(() => '');
                throw new Error(SiAgentMixin.describeSiHttpError(resp.status, detail));
            }

            const serving = SiAgentMixin.readSiServingAgent(resp);
            if (serving && this.statusText && cfg.mode === 'mcp') {
                this.statusText.textContent = 'MCP 接入 · ' + serving;
                this.statusText.title = '这条由 ' + serving + ' 回答';
            }

            fullText = await SiAgentMixin.consumeSiResponse(resp, cfg.protocol, (partial) => {
                fullText = partial;
                aiMsg.textContent = partial;
                aiMsg.appendChild(cursor);
                self.messagesEl.scrollTop = self.messagesEl.scrollHeight;
            });
            if (!fullText.trim()) throw new Error('服务未返回内容');

            aiMsg.textContent = fullText;
            finish(true);
        } catch (err) {
            if (err.name === 'AbortError') {
                // 用户点击停止：保留已生成内容。
                if (fullText.trim()) {
                    this.messages.push({ role: 'assistant', content: fullText.trim() });
                    this.persist();
                }
                finish(false);
            } else {
                aiMsg.classList.add('error');
                aiMsg.textContent = '请求失败：' + SiAgentMixin.describeSiError(err, requestUrl, cfg);
                finish(false);
            }
        }
    }

    destroy() {
        super.destroy();
    }
}
