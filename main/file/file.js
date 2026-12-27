/**
 * 本地数据页面：读取合并后的 file/config.json 预览，并管理与主页面共用的项目目录句柄。
 */
(function () {
    'use strict';

    var DB_NAME = 'oooInterfaceLocalFiles';
    var DB_STORE = 'handles';
    var HANDLE_KEY = 'projectDirectory';
    var CONFIG_URL = new URL('../../file/config.json', document.baseURI).href;

    var configPreview = document.getElementById('config-preview');
    var dirStatus = document.getElementById('dir-status');
    var dirDetail = document.getElementById('dir-detail');
    var connectBtn = document.getElementById('connect-dir-btn');
    var refreshBtn = document.getElementById('refresh-btn');
    var resetBtn = document.getElementById('reset-dir-btn');

    var currentData = { config: null };
    var activeHandle = null;

    function openDb() {
        return new Promise(function (resolve, reject) {
            var request = indexedDB.open(DB_NAME, 1);
            request.onupgradeneeded = function () {
                var db = request.result;
                if (!db.objectStoreNames.contains(DB_STORE)) {
                    db.createObjectStore(DB_STORE);
                }
            };
            request.onsuccess = function () { resolve(request.result); };
            request.onerror = function () { reject(request.error); };
        });
    }

    async function loadHandle() {
        try {
            var db = await openDb();
            var handle = await new Promise(function (resolve, reject) {
                var tx = db.transaction(DB_STORE, 'readonly');
                var req = tx.objectStore(DB_STORE).get(HANDLE_KEY);
                req.onsuccess = function () { resolve(req.result || null); };
                req.onerror = function () { reject(req.error); };
            });
            db.close();
            return handle;
        } catch (e) {
            return null;
        }
    }

    async function clearHandle() {
        try {
            var db = await openDb();
            await new Promise(function (resolve, reject) {
                var tx = db.transaction(DB_STORE, 'readwrite');
                var req = tx.objectStore(DB_STORE).delete(HANDLE_KEY);
                req.onsuccess = function () { resolve(); };
                req.onerror = function () { reject(req.error); };
            });
            db.close();
        } catch (e) {
            // 忽略数据库不可用。
        }
    }

    async function storeHandle(handle) {
        var db = await openDb();
        await new Promise(function (resolve, reject) {
            var tx = db.transaction(DB_STORE, 'readwrite');
            var req = tx.objectStore(DB_STORE).put(handle, HANDLE_KEY);
            req.onsuccess = function () { resolve(); };
            req.onerror = function () { reject(req.error); };
        });
        db.close();
    }

    function getPicker() {
        if (typeof window.showDirectoryPicker === 'function') {
            return function (options) { return window.showDirectoryPicker(options); };
        }
        if (typeof window.chooseFileSystemEntries === 'function') {
            return function (options) {
                return window.chooseFileSystemEntries({ type: 'open-directory', mode: options && options.mode });
            };
        }
        return null;
    }

    async function permissionOf(handle, request) {
        if (!handle || typeof handle.queryPermission !== 'function') return false;
        try {
            var state = await handle.queryPermission({ mode: 'readwrite' });
            if (state === 'granted') return true;
            if (!request || state === 'denied' || typeof handle.requestPermission !== 'function') return false;
            return await handle.requestPermission({ mode: 'readwrite' }) === 'granted';
        } catch (e) {
            return false;
        }
    }

    function setConnected(handle, granted) {
        dirStatus.textContent = granted ? '已连接' : '未授权';
        dirStatus.classList.toggle('connected', !!granted);
        dirDetail.textContent = handle
            ? '当前目录：' + handle.name + (granted ? '' : '（需要重新授权）')
            : '';
    }

    async function removeFileFromRoot(rootHandle, relativePath) {
        if (!relativePath) return;
        var parts = relativePath.split('/').filter(Boolean);
        var fileName = parts.pop();
        var dir = rootHandle;
        for (var i = 0; i < parts.length; i++) {
            dir = await dir.getDirectoryHandle(parts[i]);
        }
        await dir.removeEntry(fileName);
    }

    function getDefaultConfig(themes) {
        return {
            themes: Array.isArray(themes) && themes.length ? themes : [
                'default.js', 'LTS5.3.js', 'classic.js', 'lty.js', 'isolation.js'
            ],
            customThemes: [],
            customLogos: [],
            customFonts: [],
            customWallpapers: []
        };
    }

    function broadcastLocalFiles(type) {
        try {
            if (typeof BroadcastChannel === 'function') {
                var channel = new BroadcastChannel('oooInterfaceLocalFiles');
                channel.postMessage({ type: type });
                channel.close();
            }
        } catch (e) {
            // 忽略广播不可用。
        }
    }

    async function resetLocalData() {
        var handle = activeHandle || await loadHandle();
        var granted = handle ? await permissionOf(handle, false) : false;
        if (handle && granted) {
            try {
                var config = currentData.config || getDefaultConfig();
                var files = [];
                (config.customLogos || []).forEach(function (logo) {
                    if (logo && logo.file) files.push(logo.file);
                    if (logo && logo.darkFile) files.push(logo.darkFile);
                });
                (config.customFonts || []).forEach(function (font) {
                    if (font && font.file) files.push(font.file);
                });
                (config.customWallpapers || []).forEach(function (wp) {
                    if (wp && wp.file) files.push(wp.file);
                });
                (config.customThemes || []).forEach(function (theme) {
                    if (theme && theme.file) files.push(theme.file);
                });
                (config.themes || []).forEach(function (name) {
                    if (name && getDefaultConfig().themes.indexOf(name) === -1) {
                        files.push('Themes/' + name);
                    }
                });
                for (var i = 0; i < files.length; i++) {
                    try {
                        await removeFileFromRoot(handle, files[i]);
                    } catch (e) {
                        // 文件不存在时继续重置。
                    }
                }
                try {
                    await removeFileFromRoot(handle, 'file/userfile.json');
                } catch (e) {
                    // 旧文件不存在时忽略。
                }
                await writeFileToRoot(handle, 'file/config.json', serializeJson(getDefaultConfig()));
            } catch (e) {
                dirDetail.textContent = '重置本地文件失败：' + (e && e.message ? e.message : '未知错误');
                return false;
            }
        }
        await clearHandle();
        activeHandle = null;
        try {
            localStorage.removeItem('oooProjectDirPrompted');
            localStorage.removeItem('oooProjectDirPromptVersion');
        } catch (e) {
            // 忽略存储不可用。
        }
        broadcastLocalFiles('reset');
        setConnected(null, false);
        dirDetail.textContent = '本地目录授权与数据已重置，请重新选择项目目录。';
        await refreshData();
        return true;
    }

    async function refreshDirectoryStatus() {
        var handle = await loadHandle();
        activeHandle = handle;
        if (!handle) {
            setConnected(null, false);
            return false;
        }
        var granted = await permissionOf(handle, false);
        setConnected(handle, granted);
        return granted;
    }

    function serializeJson(data) {
        return JSON.stringify(data, null, 2) + '\n';
    }

    async function writeFileToRoot(rootHandle, relativePath, content) {
        var parts = relativePath.split('/').filter(Boolean);
        var fileName = parts.pop();
        var dir = rootHandle;
        for (var i = 0; i < parts.length; i++) {
            dir = await dir.getDirectoryHandle(parts[i], { create: true });
        }
        var fileHandle = await dir.getFileHandle(fileName, { create: true });
        var writable = await fileHandle.createWritable();
        await writable.write(content);
        await writable.close();
    }

    async function readCurrentSettings() {
        try {
            if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                var result = await chrome.storage.local.get('oooInterfaceSettings');
                if (result && result.oooInterfaceSettings && typeof result.oooInterfaceSettings === 'object') {
                    return result.oooInterfaceSettings;
                }
            }
        } catch (e) {
            // 继续尝试 localStorage。
        }
        try {
            var raw = localStorage.getItem('oooInterfaceSettings');
            return raw ? JSON.parse(raw) : null;
        } catch (e) {
            return null;
        }
    }

    async function syncConfigFromStorage(handle) {
        if (!handle) return false;
        var settings = await readCurrentSettings();
        if (!settings) return false;
        try {
            var existing = currentData.config || {};
            var themes = Array.isArray(existing.themes) && existing.themes.length
                ? existing.themes
                : getDefaultConfig().themes;
            var payload = Object.assign({}, settings, { themes: themes });
            await writeFileToRoot(handle, 'file/config.json', serializeJson(payload));
            await refreshData();
            return true;
        } catch (e) {
            dirDetail.textContent = '同步 config.json 失败：' + (e && e.message ? e.message : '未知错误');
            return false;
        }
    }

    async function readJson(url) {
        try {
            var response = await fetch(url + '?t=' + Date.now(), { cache: 'no-store' });
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return await response.json();
        } catch (e) {
            return null;
        }
    }

    function renderPreview(element, data) {
        if (!data) {
            element.textContent = '文件尚未生成或无法读取。';
            return;
        }
        element.textContent = JSON.stringify(data, null, 2);
    }

    async function refreshData() {
        currentData.config = await readJson(CONFIG_URL);
        renderPreview(configPreview, currentData.config);
    }

    async function connectDirectory(forcePicker) {
        if (!forcePicker) {
            var existing = await loadHandle();
            if (existing && await permissionOf(existing, true)) {
                setConnected(existing, true);
                return;
            }
        }
        var picker = getPicker();
        if (!picker) {
            dirDetail.textContent = '当前页面未提供目录写入接口，请使用支持 File System Access API 的桌面版 Chrome。';
            return;
        }
        try {
            var handle = await picker({ id: 'ooo-interface-project', mode: 'readwrite' });
            try {
                await handle.getDirectoryHandle('main');
            } catch (e) {
                dirDetail.textContent = '请选择扩展项目根目录（包含 main 文件夹）。';
                return;
            }
            var granted = await permissionOf(handle, true);
            if (granted) {
                await storeHandle(handle);
                activeHandle = handle;
                broadcastLocalFiles('connected');
                await refreshData();
                await syncConfigFromStorage(handle);
            }
            setConnected(handle, granted);
        } catch (e) {
            if (e && e.name === 'AbortError') return;
            dirDetail.textContent = '选择目录失败：' + (e && e.message ? e.message : '未知错误');
        }
    }

    connectBtn.addEventListener('click', function () {
        connectDirectory(true);
    });

    refreshBtn.addEventListener('click', function () {
        refreshData();
        refreshDirectoryStatus();
    });

    var resetConfirmTimer = null;
    resetBtn.addEventListener('click', async function () {
        if (!resetBtn.dataset.confirm) {
            resetBtn.dataset.confirm = 'true';
            resetBtn.textContent = '再次点击确认重置';
            clearTimeout(resetConfirmTimer);
            resetConfirmTimer = setTimeout(function () {
                delete resetBtn.dataset.confirm;
                resetBtn.textContent = '重置本地数据';
            }, 3000);
            return;
        }
        clearTimeout(resetConfirmTimer);
        delete resetBtn.dataset.confirm;
        resetBtn.disabled = true;
        resetBtn.textContent = '正在重置...';
        await resetLocalData();
        resetBtn.disabled = false;
        resetBtn.textContent = '重置本地数据';
    });

    document.querySelectorAll('[data-copy]').forEach(function (btn) {
        btn.addEventListener('click', async function () {
            var key = btn.getAttribute('data-copy');
            var data = currentData[key];
            if (!data) return;
            try {
                await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
                var text = btn.textContent;
                btn.textContent = '已复制';
                setTimeout(function () { btn.textContent = text; }, 1200);
            } catch (e) {
                dirDetail.textContent = '复制失败，请手动选择内容复制。';
            }
        });
    });

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener(function (changes, areaName) {
            if (areaName !== 'local' || !changes.oooInterfaceSettings || !activeHandle) return;
            permissionOf(activeHandle, false).then(function (granted) {
                if (granted) syncConfigFromStorage(activeHandle);
            });
        });
    }

    refreshData();
    refreshDirectoryStatus().then(function (granted) {
        if (granted && activeHandle) syncConfigFromStorage(activeHandle);
    });
})();
