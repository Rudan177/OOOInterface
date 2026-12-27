/**
 * 本地项目目录读写：通过 File System Access API 保存项目根目录句柄，并将导入资源、userfile.json 与 config.json 写入磁盘。
 * 写入统一排队，避免连续设置变更时多次写入交叉覆盖同一文件。
 */

const DB_NAME = 'oooInterfaceLocalFiles';
const DB_STORE = 'handles';
const PROJECT_HANDLE_KEY = 'projectDirectory';

export const DEFAULT_THEME_FILES = ['default.js', 'LTS5.3.js', 'classic.js', 'lty.js', 'isolation.js'];

let cachedProjectHandle = null;
let writeQueue = Promise.resolve();

function enqueueWrite(task) {
    const run = writeQueue.then(task, task);
    writeQueue = run.catch(() => {});
    return run;
}

function openHandleDb() {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
            reject(new Error('IndexedDB 不可用'));
            return;
        }
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(DB_STORE)) {
                db.createObjectStore(DB_STORE);
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

export function setCachedProjectHandle(handle) {
    cachedProjectHandle = handle || null;
}

export async function loadStoredProjectHandle() {
    if (cachedProjectHandle) return cachedProjectHandle;
    try {
        const db = await openHandleDb();
        const handle = await new Promise((resolve, reject) => {
            const tx = db.transaction(DB_STORE, 'readonly');
            const request = tx.objectStore(DB_STORE).get(PROJECT_HANDLE_KEY);
            request.onsuccess = () => resolve(request.result || null);
            request.onerror = () => reject(request.error);
        });
        db.close();
        if (handle) cachedProjectHandle = handle;
        return handle || null;
    } catch (e) {
        return null;
    }
}

export async function clearStoredProjectHandle() {
    cachedProjectHandle = null;
    try {
        const db = await openHandleDb();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(DB_STORE, 'readwrite');
            const request = tx.objectStore(DB_STORE).delete(PROJECT_HANDLE_KEY);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
        db.close();
        return true;
    } catch (e) {
        return false;
    }
}

export async function storeProjectHandle(handle) {
    cachedProjectHandle = handle || null;
    try {
        const db = await openHandleDb();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(DB_STORE, 'readwrite');
            const request = tx.objectStore(DB_STORE).put(handle, PROJECT_HANDLE_KEY);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
        db.close();
    } catch (e) {
        console.warn('保存本地目录句柄失败:', e);
    }
}

/**
 * 获取目录选择器：部分 Chromium 版本尚未暴露 showDirectoryPicker，尝试旧版 chooseFileSystemEntries。
 */
export function getDirectoryPicker() {
    if (typeof window === 'undefined') return null;
    if (typeof window.showDirectoryPicker === 'function') {
        return (options) => window.showDirectoryPicker(options);
    }
    if (typeof window.chooseFileSystemEntries === 'function') {
        return (options) => window.chooseFileSystemEntries({
            type: 'open-directory',
            mode: options && options.mode
        });
    }
    return null;
}

export async function hasDirectoryPermission(handle, mode = 'readwrite') {
    if (!handle || typeof handle.queryPermission !== 'function') return false;
    try {
        const state = await handle.queryPermission({ mode });
        return state === 'granted';
    } catch (e) {
        return false;
    }
}

export async function requestDirectoryPermission(handle, mode = 'readwrite') {
    if (!handle) return false;
    try {
        if (typeof handle.queryPermission === 'function') {
            const state = await handle.queryPermission({ mode });
            if (state === 'granted') return true;
            if (state === 'denied') return false;
        }
        if (typeof handle.requestPermission !== 'function') return false;
        const result = await handle.requestPermission({ mode });
        return result === 'granted';
    } catch (e) {
        return false;
    }
}

/**
 * 解析项目目录结构：根目录 file 下保存 config.json 与 userfile.json，页面资源写入 main 下的 images、fonts、Themes。
 * @returns {Promise<{root: FileSystemDirectoryHandle, contentRoot: FileSystemDirectoryHandle}|null>}
 */
export async function resolveProjectLayout(dirHandle) {
    if (!dirHandle) return null;
    try {
        const contentRoot = await dirHandle.getDirectoryHandle('main');
        return { root: dirHandle, contentRoot };
    } catch (e) {
        return null;
    }
}

export function writeFileToDirectory(dirHandle, relativePath, content) {
    const parts = String(relativePath).split('/').filter(Boolean);
    const fileName = parts.pop();
    return enqueueWrite(async () => {
        let dir = dirHandle;
        for (const part of parts) {
            dir = await dir.getDirectoryHandle(part, { create: true });
        }
        const fileHandle = await dir.getFileHandle(fileName, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(content);
        await writable.close();
        return relativePath;
    });
}

export function removeFileFromDirectory(dirHandle, relativePath) {
    const parts = String(relativePath).split('/').filter(Boolean);
    const fileName = parts.pop();
    if (!fileName) return Promise.resolve(false);
    return enqueueWrite(async () => {
        let dir = dirHandle;
        for (const part of parts) {
            dir = await dir.getDirectoryHandle(part);
        }
        await dir.removeEntry(fileName);
        return true;
    });
}

export function serializeJson(data) {
    return JSON.stringify(data, null, 2) + '\n';
}

export async function writeProjectUserFile(rootHandle, data) {
    return writeFileToDirectory(rootHandle, 'file/userfile.json', serializeJson(data));
}

export async function writeProjectConfig(rootHandle, settings) {
    return writeFileToDirectory(rootHandle, 'file/config.json', serializeJson(settings));
}

/**
 * 设置保存时回写 config.json；未授权目录时静默跳过，不阻塞设置主流程。
 */
export async function writeLocalConfig(settings) {
    try {
        const handle = await loadStoredProjectHandle();
        if (!handle) return false;
        if (!(await hasDirectoryPermission(handle))) return false;
        await writeProjectConfig(handle, settings);
        return true;
    } catch (e) {
        console.warn('写入 config.json 失败:', e);
        return false;
    }
}
