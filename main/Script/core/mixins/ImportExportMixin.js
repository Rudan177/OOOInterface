/**
 * 配置的导入导出：直接读写与 file/config.json 完全一致的合并配置（全部个性化设置 + themes 清单）。
 * 由 main.js 通过 Object.assign 挂载到 OOOInterface.prototype。
 */

export const ImportExportMixin = {
    exportSettingsAsConfig() {
        const config = this.buildConfigSnapshot(this.settings);
        const blob = new Blob([JSON.stringify(config, null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'config.json';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            URL.revokeObjectURL(url);
            if (a.parentNode) a.parentNode.removeChild(a);
        }, 0);
        this.showNotification('config.json 已导出');
    },
    async importSettingsFromConfig(file) {
        if (!file || !file.name.toLowerCase().endsWith('.json')) {
            this.showNotification('请选择 .json 文件');
            return;
        }
        try {
            const text = await file.text();
            const data = JSON.parse(text);
            if (!data || typeof data !== 'object' || Array.isArray(data)) {
                throw new Error('JSON 根节点不是对象');
            }
            const settingsData = Object.assign({}, data);
            const themes = Array.isArray(data.themes)
                ? data.themes.filter(name => typeof name === 'string' && name)
                : null;
            delete settingsData.themes;

            this.settings = this.mergeSettings(settingsData);
            if (themes && themes.length) {
                this.builtinThemeFiles = themes.slice();
                if (this.userFileData) {
                    this.userFileData.themes = themes.slice();
                }
            }

            await this.loadCustomFonts();
            await this.loadThemes();
            this.updateCustomFontsList();
            this.updateCustomWallpapersList();
            this.updateCustomLogosList();
            this.applySettings();
            this.saveSettings();
            this.updateSettingsUI();
            this.showNotification('config.json 导入成功');
        } catch (e) {
            this.showNotification('导入失败：' + (e.message || '未知错误'));
            console.error('[importSettingsFromConfig]', e);
        }
    },
};
