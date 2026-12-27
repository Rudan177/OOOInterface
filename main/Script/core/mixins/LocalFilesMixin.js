/**
 * 本地文件存储：选择项目根目录，把导入的 Logo、壁纸、字体、主题实时写入 main 下对应目录，
 * 并维护根目录 file 下合并后的 config.json（设置与导入清单统一保存）。
 * 由 main.js 通过 Object.assign 挂载到 OOOInterface.prototype。
 */

import {
    DEFAULT_THEME_FILES,
    getDirectoryPicker,
    setCachedProjectHandle,
    loadStoredProjectHandle,
    storeProjectHandle,
    clearStoredProjectHandle,
    hasDirectoryPermission,
    requestDirectoryPermission,
    resolveProjectLayout,
    writeFileToDirectory,
    removeFileFromDirectory,
    writeProjectConfig,
    writeLocalConfig,
} from '../local-files.js';

const LEGACY_USER_FILE_URL = new URL('../file/userfile.json', document.baseURI).href;
const CONFIG_FILE_URL = new URL('../file/config.json', document.baseURI).href;

function normalizeUserFile(data) {
    const source = data && typeof data === 'object' ? data : {};
    const themes = Array.isArray(source.themes)
        ? source.themes.filter(name => typeof name === 'string' && name)
        : [];
    const themeList = themes.length ? themes.slice() : DEFAULT_THEME_FILES.slice();
    const customThemes = [];
    (Array.isArray(source.customThemes) ? source.customThemes : []).forEach(entry => {
        if (!entry || typeof entry !== 'object') return;
        // 旧版把文件导入主题写进 customThemes；带本地主题文件的条目迁移到 themes 清单。
        const file = typeof entry.file === 'string' ? entry.file : '';
        if (entry.key && file.startsWith('Themes/')) {
            const fileName = file.split('/').pop();
            if (fileName && !themeList.includes(fileName)) themeList.push(fileName);
            return;
        }
        customThemes.push(entry);
    });
    return {
        version: 1,
        themes: themeList,
        customThemes,
        customLogos: Array.isArray(source.customLogos) ? source.customLogos : [],
        customFonts: Array.isArray(source.customFonts) ? source.customFonts : [],
        customWallpapers: Array.isArray(source.customWallpapers) ? source.customWallpapers : []
    };
}

function sanitizeFileName(name) {
    return String(name || '').replace(/[\\/:*?"<>|]/g, '_');
}

export const LocalFilesMixin = {
    async initLocalFiles() {
        this.setupLocalFilesChannel();
        const handle = await loadStoredProjectHandle();
        if (handle) {
            this.localProjectHandle = handle;
            if (await hasDirectoryPermission(handle)) {
                const layout = await resolveProjectLayout(handle);
                if (layout) {
                    this.localProjectLayout = layout;
                    setCachedProjectHandle(handle);
                }
            }
        }

        let configData = null;
        try {
            const response = await fetch(CONFIG_FILE_URL, { cache: 'no-store' });
            if (response.ok) {
                configData = await response.json();
            }
        } catch (e) {
            configData = null;
        }
        let legacyData = null;
        try {
            const response = await fetch(LEGACY_USER_FILE_URL, { cache: 'no-store' });
            if (response.ok) {
                legacyData = await response.json();
            }
        } catch (e) {
            legacyData = null;
        }

        let userFile = normalizeUserFile(legacyData);
        if (configData && typeof configData === 'object' && Array.isArray(configData.themes) && configData.themes.length) {
            userFile = normalizeUserFile({
                version: 1,
                themes: configData.themes,
                customThemes: Array.isArray(configData.customThemes) ? configData.customThemes : userFile.customThemes,
                customLogos: Array.isArray(configData.customLogos) ? configData.customLogos : userFile.customLogos,
                customFonts: Array.isArray(configData.customFonts) ? configData.customFonts : userFile.customFonts,
                customWallpapers: Array.isArray(configData.customWallpapers) ? configData.customWallpapers : userFile.customWallpapers
            });
        }
        this.userFileData = userFile;
        this.builtinThemeFiles = userFile.themes.slice();
        await this.mergeUserFileEntries(userFile);
        // 启动时若本地目录已授权，立即回写合并后的 config.json，并清理旧版 userfile.json。
        if (this.localProjectLayout && this.localProjectHandle) {
            await writeLocalConfig(this.settings, this.getThemeFileList());
            try {
                await removeFileFromDirectory(this.localProjectLayout.root, 'file/userfile.json');
            } catch (e) {
                // 旧文件不存在时忽略。
            }
        }
        this._localFilesInitialized = true;
    },
    async mergeUserFileEntries(userFile) {
        const mergeList = async (settingsKey, items, idField, hydrate) => {
            if (!Array.isArray(this.settings[settingsKey])) {
                this.settings[settingsKey] = [];
            }
            const list = this.settings[settingsKey];
            for (const raw of items) {
                if (!raw || typeof raw !== 'object' || !raw[idField]) continue;
                let entry = list.find(item => item && item[idField] === raw[idField]);
                if (!entry) {
                    entry = JSON.parse(JSON.stringify(raw));
                    list.push(entry);
                } else {
                    ['file', 'darkFile', 'format'].forEach(field => {
                        if (raw[field] && !entry[field]) entry[field] = raw[field];
                    });
                    if (!entry.data && raw.data) entry.data = raw.data;
                    if (!entry.darkData && raw.darkData) entry.darkData = raw.darkData;
                }
                if (hydrate && !entry.data && entry.file) {
                    await hydrate(entry);
                }
            }
        };

        const hydrateAsset = async (entry) => {
            try {
                const url = new URL(entry.file, document.baseURI).href;
                const response = await fetch(url);
                if (!response.ok) return;
                entry.data = await this.blobToDataUrl(await response.blob());
            } catch (e) {
                console.warn('本地资源读取失败:', entry.file, e);
            }
        };

        await mergeList('customLogos', userFile.customLogos, 'name', async (entry) => {
            await hydrateAsset(entry);
            if (!entry.darkData && entry.darkFile) {
                try {
                    const url = new URL(entry.darkFile, document.baseURI).href;
                    const response = await fetch(url);
                    if (response.ok) entry.darkData = await this.blobToDataUrl(await response.blob());
                } catch (e) {
                    console.warn('本地暗色 Logo 读取失败:', entry.darkFile, e);
                }
            }
        });
        await mergeList('customFonts', userFile.customFonts, 'name', hydrateAsset);
        await mergeList('customWallpapers', userFile.customWallpapers, 'name', hydrateAsset);
        await mergeList('customThemes', userFile.customThemes, 'key', async (entry) => {
            if (entry.data) return;
            try {
                const url = new URL(entry.file || `Themes/${entry.key}.js`, document.baseURI).href;
                const mod = await import(url);
                if (mod && mod.default) entry.data = mod.default;
            } catch (e) {
                console.warn('本地主题读取失败:', entry.key, e);
            }
        });

        // 主题清单中非内置主题属于文件导入主题，不再归入 customThemes。
        const importedThemeKeys = new Set(
            userFile.themes
                .filter(name => !DEFAULT_THEME_FILES.includes(name))
                .map(name => name.replace(/\.js$/, ''))
        );
        // 只保留结构完整的自定义主题，避免损坏条目进入主题列表。
        this.settings.customThemes = this.settings.customThemes.filter(ct =>
            ct && ct.key && ct.data && ct.data.info && ct.data.details && !importedThemeKeys.has(ct.key)
        );
    },
    blobToDataUrl(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error || new Error('读取失败'));
            reader.readAsDataURL(blob);
        });
    },
    readFileAsDataUrl(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = () => reject(new Error('文件读取失败'));
            reader.readAsDataURL(file);
        });
    },
    async loadConfigFallback() {
        try {
            const response = await fetch(CONFIG_FILE_URL, { cache: 'no-store' });
            if (!response.ok) return null;
            const data = await response.json();
            return data && typeof data === 'object' ? data : null;
        } catch (e) {
            return null;
        }
    },
    getThemeFileList() {
        if (this.builtinThemeFiles && this.builtinThemeFiles.length) {
            return this.builtinThemeFiles.slice();
        }
        if (this.userFileData && Array.isArray(this.userFileData.themes) && this.userFileData.themes.length) {
            return this.userFileData.themes.slice();
        }
        return DEFAULT_THEME_FILES.slice();
    },
    /**
     * 合并后的 config.json 快照：全部个性化设置 + themes 主题清单。
     */
    buildConfigSnapshot(settings) {
        const source = settings || this.settings;
        return Object.assign({}, source, {
            userChangedLogo: this.userChangedLogo,
            themes: this.getThemeFileList()
        });
    },
    // 兼容原有调用点：导入/删除资源后统一写入合并后的 config.json。
    async saveUserFile() {
        const themes = this.getThemeFileList();
        if (this.userFileData) {
            this.userFileData.themes = themes.slice();
        }
        return writeLocalConfig(this.settings, themes);
    },
    saveLocalConfig(settings) {
        // 不依赖当前页面内存中的句柄：目录可能在数据页面刚授权，按 storage 中的句柄实时回写。
        return writeLocalConfig(settings, this.getThemeFileList());
    },
    async openProjectDirectory(forcePicker) {
        const picker = getDirectoryPicker();
        if (!picker) {
            return { status: 'unsupported' };
        }

        if (!forcePicker) {
            let existing = this.localProjectHandle;
            if (!existing && !this._localFilesInitialized) {
                existing = await loadStoredProjectHandle();
            }
            if (existing) {
                const permitted = await hasDirectoryPermission(existing)
                    || await requestDirectoryPermission(existing);
                if (permitted) {
                    const layout = this.localProjectLayout || await resolveProjectLayout(existing);
                    if (layout) {
                        this.localProjectHandle = existing;
                        this.localProjectLayout = layout;
                        setCachedProjectHandle(existing);
                        return { status: 'ok', handle: existing, layout };
                    }
                }
            }
        }

        let handle;
        try {
            handle = await picker({
                id: 'ooo-interface-project',
                mode: 'readwrite'
            });
        } catch (error) {
            if (error && error.name === 'AbortError') {
                return { status: 'cancelled' };
            }
            if (error && (error.name === 'NotAllowedError' || error.name === 'SecurityError')) {
                return { status: 'denied', error };
            }
            return { status: 'error', error };
        }

        const layout = await resolveProjectLayout(handle);
        if (!layout) {
            return { status: 'invalid' };
        }

        this.localProjectHandle = handle;
        this.localProjectLayout = layout;
        setCachedProjectHandle(handle);
        await storeProjectHandle(handle);
        return { status: 'ok', handle, layout, newlyConnected: true };
    },
    /**
     * 首次安装或版本更新后引导用户选择项目目录；拒绝后记录当前版本，避免每次打开都弹。
     */
    maybeShowProjectDirectoryPrompt() {
        if (this._projectDirPromptShown) return;
        const promptKey = 'oooProjectDirPrompted';
        const legacyPromptKey = 'oooProjectDirPromptVersion';
        try {
            // 该引导只针对「首次安装」或「从没有本地目录功能的旧版升级」触发一次，后续版本更新不再重复。
            if (localStorage.getItem(promptKey) === 'true') return;
            if (localStorage.getItem(legacyPromptKey) !== null) {
                localStorage.setItem(promptKey, 'true');
                return;
            }
        } catch (e) {
            return;
        }
        this._projectDirPromptShown = true;

        const overlay = document.createElement('div');
        overlay.className = 'project-dir-overlay';
        overlay.innerHTML = `
            <div class="project-dir-dialog" role="dialog" aria-modal="true" aria-labelledby="project-dir-title">
                <div class="project-dir-icon"><span class="material-icons">folder_open</span></div>
                <div class="project-dir-title" id="project-dir-title">选择本地项目目录</div>
                <div class="project-dir-message">请选择 OOOInterface 所在的安装目录（包含 main 文件夹）。之后可在开发者模式的本地数据页面中重新连接。</div>
                <div class="project-dir-actions">
                    <button type="button" class="project-dir-btn project-dir-btn-secondary" data-action="decline">暂不选择</button>
                    <button type="button" class="project-dir-btn project-dir-btn-primary" data-action="choose">选择目录</button>
                </div>
            </div>
        `;

        const closePrompt = () => {
            try {
                localStorage.setItem(promptKey, 'true');
                localStorage.removeItem(legacyPromptKey);
            } catch (e) {
                // 存储不可用时只在本次会话内记住。
            }
            document.removeEventListener('keydown', handleKeydown);
            overlay.classList.remove('show');
            setTimeout(() => {
                if (overlay.parentNode) overlay.remove();
            }, 220);
        };

        const handleKeydown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                closePrompt();
            }
        };

        const chooseBtn = overlay.querySelector('[data-action="choose"]');
        const declineBtn = overlay.querySelector('[data-action="decline"]');

        chooseBtn.addEventListener('click', async () => {
            if (chooseBtn.disabled) return;
            const originalText = chooseBtn.textContent;
            chooseBtn.disabled = true;
            chooseBtn.textContent = '正在选择...';
            const connected = await this.connectLocalProject();
            chooseBtn.disabled = false;
            chooseBtn.textContent = originalText;
            if (connected) closePrompt();
        });
        declineBtn.addEventListener('click', closePrompt);
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closePrompt();
        });
        document.addEventListener('keydown', handleKeydown);

        document.body.appendChild(overlay);
        requestAnimationFrame(() => {
            overlay.classList.add('show');
        });
    },
    setupLocalFilesChannel() {
        if (this._localFilesChannel || typeof BroadcastChannel !== 'function') return;
        try {
            this._localFilesChannel = new BroadcastChannel('oooInterfaceLocalFiles');
            this._localFilesChannel.addEventListener('message', async (event) => {
                const type = event && event.data && event.data.type;
                if (type === 'reset') {
                    this.localProjectHandle = null;
                    this.localProjectLayout = null;
                    setCachedProjectHandle(null);
                    return;
                }
                if (type === 'connected') {
                    const handle = await loadStoredProjectHandle();
                    if (!handle) return;
                    const layout = await resolveProjectLayout(handle);
                    if (layout && await hasDirectoryPermission(handle)) {
                        this.localProjectHandle = handle;
                        this.localProjectLayout = layout;
                        setCachedProjectHandle(handle);
                        await writeLocalConfig(this.settings, this.getThemeFileList());
                    }
                }
            });
        } catch (e) {
            // BroadcastChannel 不可用时忽略，不影响本地读写主流程。
        }
    },
    /**
     * 重置本地目录授权、引导记录与本地数据文件；可同时清理之前导入的资源文件。
     */
    async resetLocalProject(options = {}) {
        const previousSettings = options.previousSettings || null;
        let handle = this.localProjectHandle;
        if (!handle) {
            handle = await loadStoredProjectHandle();
        }
        let layout = this.localProjectLayout;
        let permitted = handle ? await hasDirectoryPermission(handle) : false;
        if (handle && !layout) {
            layout = await resolveProjectLayout(handle);
        }

        if (permitted && layout && options.removeAssets) {
            const source = previousSettings || this.settings;
            const files = [];
            const previousThemeFiles = Array.isArray(options.previousThemeFiles) ? options.previousThemeFiles : [];
            previousThemeFiles.forEach(name => {
                if (name && !DEFAULT_THEME_FILES.includes(name)) {
                    files.push(`Themes/${name}`);
                }
            });
            (source.customLogos || []).forEach(logo => {
                if (logo && logo.file) files.push(logo.file);
                if (logo && logo.darkFile) files.push(logo.darkFile);
            });
            (source.customFonts || []).forEach(font => {
                if (font && font.file) files.push(font.file);
            });
            (source.customWallpapers || []).forEach(wp => {
                if (wp && wp.file) files.push(wp.file);
            });
            (source.customThemes || []).forEach(theme => {
                if (theme && theme.file) files.push(theme.file);
            });
            for (const file of files) {
                try {
                    await removeFileFromDirectory(layout.contentRoot, file);
                } catch (e) {
                    // 文件可能已被手动删除，重置流程继续。
                }
            }
        }

        if (permitted && layout && options.resetFiles) {
            try {
                await writeProjectConfig(layout.root, {
                    themes: DEFAULT_THEME_FILES.slice(),
                    customThemes: [],
                    customLogos: [],
                    customFonts: [],
                    customWallpapers: []
                });
                try {
                    await removeFileFromDirectory(layout.root, 'file/userfile.json');
                } catch (e) {
                    // 旧文件不存在时忽略。
                }
            } catch (e) {
                console.warn('重置本地数据文件失败:', e);
            }
        }

        await clearStoredProjectHandle();
        this.localProjectHandle = null;
        this.localProjectLayout = null;
        setCachedProjectHandle(null);
        try {
            localStorage.removeItem('oooProjectDirPrompted');
            localStorage.removeItem('oooProjectDirPromptVersion');
        } catch (e) {
            // 忽略存储不可用。
        }
        if (this._localFilesChannel) {
            try {
                this._localFilesChannel.postMessage({ type: 'reset' });
            } catch (e) {
                // 忽略广播失败。
            }
        }
        return true;
    },
    async connectLocalProject() {
        const result = await this.openProjectDirectory(true);
        if (result.status === 'unsupported') {
            this.showNotification('当前页面未提供目录写入接口，请使用支持 File System Access API 的桌面版 Chrome');
            return false;
        }
        if (result.status === 'cancelled') return false;
        if (result.status === 'denied') {
            this.showNotification('目录读写权限未授予，请在弹窗中允许访问');
            return false;
        }
        if (result.status === 'invalid') {
            this.showNotification('请选择扩展项目根目录（包含 main 文件夹）');
            return false;
        }
        if (result.status !== 'ok') {
            this.showNotification('选择本地目录失败');
            return false;
        }
        await this.saveLocalConfig(this.settings);
        await this.saveUserFile();
        this.showNotification('已连接本地目录：' + result.handle.name);
        return true;
    },
    async prepareLocalProjectForImport() {
        const result = await this.openProjectDirectory(false);
        if (result.status === 'unsupported') return true;
        if (result.status === 'cancelled') return false;
        if (result.status === 'denied') {
            this.showNotification('目录读写权限未授予，请允许访问本地项目目录');
            return false;
        }
        if (result.status === 'invalid') {
            this.showNotification('请选择扩展项目根目录（包含 main 文件夹）');
            return false;
        }
        if (result.status !== 'ok') {
            this.showNotification('无法访问本地项目目录');
            return false;
        }
        if (result.newlyConnected) {
            await this.saveLocalConfig(this.settings);
            await this.saveUserFile();
        }
        return true;
    },
    async prepareLocalAssetWrite() {
        const result = await this.openProjectDirectory(false);
        if (result.status === 'unsupported') {
            return { ok: false, unsupported: true };
        }
        if (result.status === 'cancelled') {
            return { ok: false, cancelled: true };
        }
        if (result.status === 'denied') {
            this.showNotification('目录读写权限未授予，请允许访问本地项目目录');
            return { ok: false, cancelled: true };
        }
        if (result.status === 'invalid') {
            this.showNotification('请选择扩展项目根目录（包含 main 文件夹）');
            return { ok: false, cancelled: true };
        }
        if (result.status !== 'ok') {
            this.showNotification('无法访问本地项目目录');
            return { ok: false, error: true };
        }
        if (result.newlyConnected) {
            await this.saveLocalConfig(this.settings);
        }
        return { ok: true, layout: result.layout, handle: result.handle };
    },
    /**
     * 将导入文件实时写入项目 main 下的目标文件夹。
     * @returns {Promise<{written: boolean, path?: string|null, cancelled?: boolean, unsupported?: boolean, error?: boolean}>}
     */
    async writeLocalAsset(folder, fileName, content) {
        const prepared = await this.prepareLocalAssetWrite();
        if (!prepared.ok) return prepared;

        const safeName = sanitizeFileName(fileName);
        if (!safeName) return { written: false, error: true };
        const relativePath = `${folder}/${safeName}`;
        try {
            await writeFileToDirectory(prepared.layout.contentRoot, relativePath, content);
            return { written: true, path: relativePath };
        } catch (error) {
            console.warn('写入本地资源失败:', relativePath, error);
            this.showNotification('写入本地文件夹失败');
            return { written: false, error: true };
        }
    },
    async removeLocalAsset(relativePath) {
        if (!relativePath) return false;
        try {
            let handle = this.localProjectHandle;
            if (!handle) handle = await loadStoredProjectHandle();
            if (!handle || !(await hasDirectoryPermission(handle))) return false;
            const layout = this.localProjectLayout || await resolveProjectLayout(handle);
            if (!layout) return false;
            await removeFileFromDirectory(layout.contentRoot, relativePath);
            return true;
        } catch (e) {
            if (!e || e.name !== 'NotFoundError') {
                console.warn('删除本地资源失败:', relativePath, e);
            }
            return false;
        }
    }
};
