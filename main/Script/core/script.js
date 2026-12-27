/**
 * 主应用类 OOOInterface：负责新标签页的启动流程与设置界面的核心事件绑定。
 * 各领域方法由 main.js 合并的 mixin 提供，本文件只保留核心初始化与共享事件。
 */

'use strict';

// 核心类：init 中创建 InfoManager 实例。
import { InfoManager } from './info.js';
// 出厂默认设置与侧边栏面板共用同一来源。
import { DEFAULT_SETTINGS } from './settings-defaults.js';

export class OOOInterface {
    constructor() {
        // 在线图标 URL 配置
        this.onlineIcons = {
            'dll.png': 'https://rudan177.github.io/OOOInterface/images/dll.png',
            'dln.png': 'https://rudan177.github.io/OOOInterface/images/dln.png'
        };
        this.onlineBackgroundUrl = 'https://rudan177.github.io/OOOInterface/images/back.png';
        this.localBackgroundUrl = 'images/back.png';
        // OCP 音源：铭牌音效与播控共用，播控的封面/曲名/艺术家也读取自该文件。
        this.ocpAudioUrl = 'https://rudan177.github.io/OOOInterface/images/wow.mp3';
        // 点击播控封面后打开的在线播放器。
        this.ocpPlayerUrl = 'https://rudan177.github.io/CHAPTER/player.html';
        this.iconLoadStatus = {};

        // 出厂预设配置（与侧边栏面板共用 settings-defaults.js 中的唯一来源）
        // 深拷贝一份挂在实例上：下面的 Object.assign({}, this.defaultSettings, …)
        // 是浅合并，若直接引用共享对象，其嵌套对象可能被间接改写并污染另一个页面。
        this.defaultSettings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));

        this.currentEngine = 'google';
        this.settings = JSON.parse(JSON.stringify(this.defaultSettings)); // 深拷贝默认设置
        this.isBadgeExpanded = false;
        this.isScrolled = false;
        // 视图层级：0 首页 / 1 壁纸 / 2 时间墙 / 3 信息流（见 TimeWallMixin）。
        this.viewStage = 0;
        this.scrollTimeout = null;
        this.isAnimating = false;
        this.infoPopupOpen = false;
        this.isDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;
        this.isFirstRun = true;
        this.userChangedLogo = false; // 标记用户是否手动更改过 Logo
        this.modalScrollHandler = null;
        this.backendConnected = false; // OUA 后端连接状态，通过 localStorage 与 about.js 同步
        this.currentVersion = VERSION; // 使用 version.js 中的版本号
        this._sidebarPushing = false; // 侧边栏壁纸推入状态
        this.statusBarTimer = null;
        // 热搜词建议：防抖计时器 + 请求序号 + 结果缓存
        this.suggestDebounceTimer = null;
        this._suggestSeq = 0;
        this._suggestCache = null;
        this.statusBarContrastMode = 'dark';
        this.wallpaperAnalysisImage = null;
        this.wallpaperAnalysisUrl = null;
        this.wallpaperAnalysisPromise = null;

        // “/” 命令列表状态
        this.commandListState = { visible: false, items: [], highlight: -1 };

        // 搜索框组件模式：null | 'web' | 'translate'；translate 下已锁定的语言对
        this.searchCommandMode = null;
        this.translateSelectedPair = null;

        // 壁纸填充层
        this.wallpaperBlur = null;
        this.wallpaperMain = null;
        // 壁纸本地版到在线版的升级记录与在途探测（见 WallpaperMixin.probeOnlineWallpaper）。
        this.onlineWallpaperMap = {};
        this._onlineWallpaperProbes = {};

        // 主题系统状态
        this.themes = {};           // { key: themeObject }
        this.themeOverrides = null; // { logo, font, wallpaper } 当前主题的覆盖配置
        this.builtinThemeKeys = new Set(); // userfile.json 中登记的内置主题 key
        this.localProjectHandle = null; // 已授权的本地项目根目录句柄
        this.localProjectLayout = null; // { root, contentRoot } 目录结构
        this.userFileData = null; // file/userfile.json 的当前快照
        this.builtinThemeFiles = []; // 内置主题文件名列表

        this.init();
    }

    async init() {
        await this.loadSettings();

        await this.initLocalFiles();

        if (this.settings.engineLocked) {
            const savedEngine = localStorage.getItem('oooEngineLocked');
            if (savedEngine === 'google' || savedEngine === 'bing') {
                this.currentEngine = savedEngine;
            }
        }

        this.createWallpaperLayers();

        this.preloadWallpaper();

        // 首屏外观只依赖 this.settings（chrome.storage 已读回），与字体文件、主题文件无关，
        // 因此抢在几个 await 之前应用，避免先显示默认外观再跳变；主题启用时 loadThemes() 末尾仍会覆盖一遍。
        // 不提前 applyFont：自定义字体的 FontFace 要等 loadCustomFonts() 才注册，提前设置只会先落回退字体再跳一下。
        // 放在 createWallpaperLayers() 之后：handlePersistentWallpaperToggle() 会调 applyWallpaper()，那时图层必须已存在。
        this.applyColorScheme();
        this.syncSidebarFixedState();
        this.handlePersistentWallpaperToggle();

        // 存量壁纸的一次性重编码自己挂 afterLoad，不占首屏（见 WallpaperMixin.maybeShrinkStoredWallpapers）。
        this.maybeShrinkStoredWallpapers();

        this.initCustomSelect();

        this.initContextMenu();

        this.initAdvancedVisualEffects();

        this.infoManager = new InfoManager(this);
        this.infoManager.init();

        this.bindEvents();
        this.setupOnlineRollingUpdate();
        this.setupMouseScroll();

        await this.loadCustomFonts();

        this.updateCustomFontsList();

        this.updateCustomWallpapersList();

        this.initQuickAccessSidebar();

        this.initWidgetPanel();

        this.initFeed();

        // 先加载主题列表（含用户导入的自定义主题），再应用外观设置，
        // 确保页面刷新后主题在首屏渲染前即恢复，避免出现默认外观闪动。
        await this.loadThemes();

        try {
            this.applySettings();
        } catch (error) {
            console.error('初始化应用设置失败:', error);
        }

        this.updateCustomSchemeDropdownDots();

        this.updateDeveloperModeUI();

        if (this.settings.wallpaper === 'bing') {
            this.checkAndFetchBingWallpaper();
        }

        // 不在首屏预热动态模糊：body.scrolled .container 的 padding-top 是 calc(100dvh - 145px)，
        // 预热帧会让搜索框瞬移到屏底再弹回，肉眼表现为壁纸模式闪一下。

        // 注册主页面与侧边栏面板之间的跨上下文设置同步，并处理面板跳转参数。
        this.setupSettingsSync();
        this.handleOpenQuickLinksParam();

        // 自动聚焦搜索框，解决浏览器新标签页地址栏抢焦点的问题。
        setTimeout(() => {
            const searchInput = document.getElementById('search-input');
            if (searchInput) {
                searchInput.focus();
            }
        }, 100);

        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
            this.isDarkMode = e.matches;
            this.applyLogo();
            this.applyColorScheme();
            this.updateStatusBarTextContrast();
        });

        window.addEventListener('resize', () => {
            this.updateStatusBarTextContrast();
            this.syncWidgetCardHeights();
            // 窗口宽度变化会改变搜索框的布局宽度，放大比例的上限要重算。
            this.applyFocusSearch();
            if (document.getElementById('settings-modal').style.display === 'flex') {
                this.updateSettingsButtonsPosition();
            }
        });

        let badgeClickCount = 0;
        const badge = document.getElementById('ooo-badge');
        if (badge) {
            badge.addEventListener('click', () => {
                if (this.settings.dynamicBlur) {
                    badge.classList.remove('badge-bounce');
                    void badge.offsetWidth;
                    badge.classList.add('badge-bounce');
                }

                badgeClickCount++;
                if (badgeClickCount >= 10) {
                    this.showInfoPopup();
                    badgeClickCount = 0;
                }
            });
        }

        this.maybeShowProjectDirectoryPrompt();
    }

    bindEvents() {
        // 欢迎界面关闭按钮
        const welcomeCloseBtn = document.getElementById('welcome-close');
        if (welcomeCloseBtn) {
            welcomeCloseBtn.addEventListener('click', () => this.hideWelcomeScreen());
        }

        // 搜索引擎切换
        document.getElementById('google-engine').addEventListener('click', () => this.switchEngine('google'));
        document.getElementById('bing-engine').addEventListener('click', () => this.switchEngine('bing'));

        // Google 按钮右键事件：手气不错。
        document.getElementById('google-engine').addEventListener('contextmenu', (e) => {
            e.preventDefault();
            this.performGoogleLucky();
        });

        // 状态栏双击事件：切换显示秒钟。
        const statusBarEl = document.getElementById('status-bar');
        if (statusBarEl) {
            statusBarEl.addEventListener('dblclick', () => {
                this.settings.showStatusBarSeconds = !this.settings.showStatusBarSeconds;
                this.saveSettings();
                const showSecondsToggle = document.getElementById('show-seconds-toggle');
                if (showSecondsToggle) showSecondsToggle.checked = this.settings.showStatusBarSeconds;
                if (this.settings.statusBarEnabled) {
                    this.updateStatusBarText();
                    this.startStatusBarTimer();
                }
                // 时间墙/信息流里状态栏本身就是时钟，按新的秒钟精度重启计时。
                if (this.viewStage >= 2) {
                    this.startStatusBarTimer();
                }
                this.showNotification(this.settings.showStatusBarSeconds ? '显示秒钟：开启' : '显示秒钟：关闭');
            });
        }

        // 搜索功能
        const searchInput = document.getElementById('search-input');
        searchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.performSearch(searchInput.value);
            }
        });

        // “/” 命令列表键盘导航（ArrowUp/Down 选择、Enter 插入命令、Esc/Backspace 删除模式 chip）。
        // 注意：在拦截 Enter 时必须 preventDefault，否则随后的 keypress 仍会触发 performSearch。
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const chipActive = !!this.searchCommandMode;
                if ((this.commandListState && this.commandListState.visible) || chipActive) {
                    e.preventDefault();
                    if (this.searchCommandMode) {
                        this.exitSearchCommandMode();
                    } else {
                        this.hideSearchCommandList();
                        searchInput.value = '';
                        this.syncSearchAssistantUI('');
                    }
                } else if (document.body.classList.contains('focus-search-active')) {
                    // 没有其它浮层时 Esc 退出聚焦搜索：收回下拉并让输入框失焦。
                    e.preventDefault();
                    this.hideSearchHistory();
                    this.setFocusSearchFocused(false);
                    searchInput.blur();
                }
                return;
            }
            // 组件模式下按退格删除椭圆：输入为空时才生效；
            // translate 已锁定语言对时先解锁语言对，再退格彻底退出。
            if (e.key === 'Backspace' && this.searchCommandMode && searchInput.value === '') {
                e.preventDefault();
                if (this.searchCommandMode === 'translate' && this.translateSelectedPair) {
                    this.translateSelectedPair = null;
                    this.updateSearchModeChip();
                    this.refreshSearchDropdownPanels();
                } else {
                    this.exitSearchCommandMode();
                }
                return;
            }
            if (!this.commandListState || !this.commandListState.visible) return;
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                this.moveSearchCommandHighlight(e.key === 'ArrowDown' ? 1 : -1);
                return;
            }
            if (e.key === 'Enter' && this.commandListState.highlight >= 0) {
                e.preventDefault();
                this.applySearchCommand(this.commandListState.items[this.commandListState.highlight]);
            }
        });

        // 搜索历史相关事件
        const searchHistoryContainer = document.getElementById('search-history-container');
        const searchHistoryList = document.querySelector('.search-history-list');

        searchInput.addEventListener('focus', () => {
            this.syncSearchAssistantUI(searchInput.value);
            const clearBtn = document.querySelector('.search-clear-btn');
            if (clearBtn) {
                clearBtn.style.display = searchInput.value.length > 0 ? 'flex' : 'none';
            }
            this.setFocusSearchFocused(true);
        });

        // 首屏的 autofocus 直接给输入框焦点，但那只是页面就绪，不算用户要搜索。
        // 点击搜索区或开始键入后才认作用户主动进入，避免一打开新标签页整页就压暗放大。
        // 点到搜索区之外时立即收起：blur 回调有 150ms 的防抖（照顾清空、删除等内部点击），
        // 外部点击不需要等它，否则退场动画会晚半拍才起步。
        document.addEventListener('pointerdown', (e) => {
            const target = e.target;
            // 搜索图标点击前先记下列表是否已经打开：pointerdown 里的同步渲染可能先把列表展开。
            this._commandListVisibleOnPress = !!(this.commandListState && this.commandListState.visible);
            const inArea = target.closest && target.closest(
                '.search-section, .search-history-container, .search-command-container, .engine-buttons');
            // 记下这次按下是否落在搜索框上：聚焦搜索会把框放大上移，
            // 按在框底边缘时抬起位置已经落到历史面板上，click 的目标不再是搜索框。
            const inSearchBox = !!(target.closest && target.closest('.search-section'));
            this._searchBoxPress = inSearchBox;
            if (!inArea) {
                if (document.body.classList.contains('focus-search-active')) {
                    this.setFocusSearchFocused(false);
                }
                return;
            }
            // 点引擎按钮不主动进入（输入框此时并未聚焦），激活中则由 blur 防抖维持。
            if (target.closest('.engine-buttons')) return;
            this._focusSearchIntent = true;
            // 先进入聚焦再让历史展开：面板在进入聚焦前是否已展开决定了下拉的贴底方式
            //（见 refreshFocusSearchState 的 focus-search-attach），顺序反过来会多出一道缝。
            this.setFocusSearchFocused(true);
            // 点在搜索框上时输入框必须拿到焦点，历史由 focus 事件一并展开。
            // 点在图标或留白上浏览器不会给焦点，聚焦搜索照样把框放大，历史却展不开；
            // 首屏 autofocus 已经让输入框聚焦时 focus() 不再触发事件，同样要手动补一次。
            if (inSearchBox) {
                const commandContainer = document.getElementById('search-command-container');
                const panelOpen = searchHistoryContainer.classList.contains('show')
                    || (commandContainer && commandContainer.classList.contains('show'));
                // 搜索图标在 pointerdown 就切换指令列表：聚焦搜索会在按下瞬间把搜索框放大上移，
                // 图标跟着位移，等到 mouseup 时 click 往往已经落到别的元素上，列表便展不开。
                const onSearchIcon = !!(target.closest && target.closest('#search-icon'));
                if (onSearchIcon) {
                    if (e.button === 0) this.toggleSearchCommandMenu();
                    return;
                }
                if (document.activeElement !== searchInput) {
                    searchInput.focus();
                } else if (!panelOpen) {
                    // 面板已经展开时不重复渲染，避免列表的滚动位置被重置。
                    this.syncSearchAssistantUI(searchInput.value);
                }
            }
        }, true);

        // 点搜索框上输入框以外的区域（图标、留白）时，浏览器默认会把焦点从输入框移走，
        // blur 防抖随即把聚焦搜索收回。搜索框整体都应当把焦点留在输入框，这里拦掉默认的焦点转移。
        document.addEventListener('mousedown', (e) => {
            const target = e.target;
            if (target.closest && target.closest('.search-section') && !searchInput.contains(target)) {
                e.preventDefault();
            }
        }, true);

        // 焦点离开搜索框后延迟收起聚焦状态：点删除按钮、清空按钮时焦点会短暂离开，
        // 立即收起会让整张卡片闪一下；等一拍后焦点仍在聚焦相关区域里就保持不动。
        searchInput.addEventListener('blur', () => {
            clearTimeout(this._focusSearchBlurTimer);
            this._focusSearchBlurTimer = setTimeout(() => {
                this._focusSearchBlurTimer = null;
                const focused = document.activeElement;
                const inFocusArea = focused && focused.closest && focused.closest(
                    '.search-section, .search-history-container, .search-command-container, .engine-buttons');
                if (!inFocusArea && focused !== searchInput) {
                    this.setFocusSearchFocused(false);
                }
            }, 150);
        });

        // 焦点在引擎按钮等搜索区元素上时，输入框上的 Esc 监听收不到事件；
        // 聚焦视图开着就补一条文档级兜底，让 Esc 照样能收起（输入框自己处理时直接跳过，避免重复）。
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape' || e.target === searchInput) return;
            if (!document.body.classList.contains('focus-search-active')) return;
            if (this.searchCommandMode || (this.commandListState && this.commandListState.visible)) return;
            e.preventDefault();
            this.hideSearchHistory();
            this.setFocusSearchFocused(false);
            if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        });

        // 键盘把焦点移出搜索相关区域（例如从引擎按钮 Tab 到快速访问链接）时同样收起。
        document.addEventListener('focusin', (e) => {
            if (!document.body.classList.contains('focus-search-active')) return;
            const target = e.target;
            if (target === searchInput) return;
            if (target.closest && target.closest(
                '.search-section, .search-history-container, .search-command-container, .engine-buttons')) return;
            this.setFocusSearchFocused(false);
        });

        searchInput.addEventListener('input', () => {
            // 键入同样算主动使用搜索：autofocus 拿到的焦点在第一次输入时补上进入状态。
            this._focusSearchIntent = true;
            this.setFocusSearchFocused(true);
            this.syncSearchAssistantUI(searchInput.value);
            const clearBtn = document.querySelector('.search-clear-btn');
            if (clearBtn) {
                clearBtn.style.display = searchInput.value.length > 0 ? 'flex' : 'none';
            }
        });

        const searchClearBtn = document.querySelector('.search-clear-btn');
        if (searchClearBtn) {
            searchClearBtn.addEventListener('click', () => {
                if (this.searchCommandMode) {
                    this.exitSearchCommandMode();
                } else {
                    searchInput.value = '';
                    searchClearBtn.style.display = 'none';
                    this.syncSearchAssistantUI('');
                }
                searchInput.focus();
            });
        }

        // 搜索图标：点击展开完整指令列表，选择后进入对应的组件模式。
        const searchIcon = document.getElementById('search-icon');
        if (searchIcon) {
            searchIcon.addEventListener('click', (e) => {
                e.stopPropagation();
                // 指针点击已在 pointerdown 处理（图标会随聚焦放大位移，click 可能丢失）；
                // 这里只补键盘与辅助技术产生的合成点击（detail 为 0）。
                if (e.detail === 0) this.toggleSearchCommandMenu();
            });
            searchIcon.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    this._commandListVisibleOnPress = !!(this.commandListState && this.commandListState.visible);
                    this.toggleSearchCommandMenu();
                }
            });
        }

        document.addEventListener('click', (e) => {
            // 点引擎按钮不算离开搜索区：历史面板是搜索区流程里的一部分（在流动布局中撑着按钮的位置），
            // 在这里收起来会让整排引擎按钮跟着上移一大截，看起来就是切换时按钮跳了一下。
            const fromEngine = e.target.closest && e.target.closest('.engine-buttons');
            // 按下时落在搜索框上的点击同样算区内（只认真实指针点击，键盘与手柄的合成点击 detail 为 0）：
            // 聚焦搜索把框放大上移后，按在框底边缘的那一下抬起时已经落在历史面板上。
            const inSearchBox = (e.detail > 0 && this._searchBoxPress)
                || !!(e.target.closest && e.target.closest('.search-section'));
            this._searchBoxPress = false;
            if (!fromEngine && !inSearchBox && !searchHistoryContainer.contains(e.target)) {
                this.hideSearchHistory();
            }
            const commandContainer = document.getElementById('search-command-container');
            if (commandContainer && !inSearchBox && !commandContainer.contains(e.target)) {
                this.hideSearchCommandList();
            }
        });

        searchHistoryList.addEventListener('click', (e) => {
            // 删除按钮优先处理，避免命中同一行时误触发搜索。
            const deleteBtn = e.target.closest('.search-history-delete');
            if (deleteBtn) {
                e.stopPropagation();
                const searchQuery = deleteBtn.dataset.query;
                if (searchQuery) {
                    this.removeFromSearchHistory(searchQuery);
                }
                return;
            }

            // 历史行与热搜行均保留 search-history-item + data-query，统一回填搜索框并搜索。
            const item = e.target.closest('.search-history-item');
            if (item) {
                const searchQuery = item.dataset.query;
                if (searchQuery) {
                    searchInput.value = searchQuery;
                    this.performSearch(searchQuery);
                }
            }
        });

        // 阻止搜索历史框内的滚轮事件冒泡到 window，避免触发壁纸模式。
        searchHistoryContainer.addEventListener('wheel', (e) => {
            e.stopPropagation();
        });

        // “/” 命令列表 / 翻译语言历史 点击事件
        const searchCommandList = document.querySelector('.search-command-list');
        if (searchCommandList) {
            searchCommandList.addEventListener('click', (e) => {
                const item = e.target.closest('.search-command-item');
                if (!item) return;
                const index = parseInt(item.dataset.index, 10);
                if (this.commandListState && this.commandListState.items[index]) {
                    this.applySearchCommand(this.commandListState.items[index]);
                }
            });

            document.getElementById('search-command-container').addEventListener('wheel', (e) => {
                e.stopPropagation();
            });
        }

        const translateHistoryList = document.querySelector('.translate-history-list');
        if (translateHistoryList) {
            translateHistoryList.addEventListener('click', (e) => {
                // 删除按钮：按 kind 分流清理对应存储，然后刷新面板。
                const deleteBtn = e.target.closest('.search-history-delete');
                if (deleteBtn) {
                    e.stopPropagation();
                    if (deleteBtn.dataset.kind === 'web') {
                        this.setWebHistory(this.getWebHistory().filter(x => x && x.key !== deleteBtn.dataset.key));
                    } else if (deleteBtn.dataset.kind === 'translate') {
                        this.setTranslateHistory(this.getTranslateHistory().filter(x => x && x.pair !== deleteBtn.dataset.pair));
                    }
                    this.refreshSearchDropdownPanels();
                    return;
                }

                // 行点击：web 按 key 回填网址；translate 套用语言对。
                const item = e.target.closest('.search-history-item');
                if (!item) return;

                if (item.dataset.key !== undefined) {
                    const entry = this.getWebHistory().find(x => x && x.key === item.dataset.key);
                    if (entry) {
                        this.applyWebHistoryEntry(entry);
                    }
                } else {
                    this.applyTranslateHistoryPair(item.dataset.pair || '');
                }
            });
        }

        // 模式 chip 点击退出当前模式。
        const modeChip = document.getElementById('search-mode-chip');
        if (modeChip) {
            modeChip.addEventListener('click', () => {
                if (this.searchCommandMode) {
                    this.exitSearchCommandMode();
                    this.showNotification('已退出模式');
                }
                searchInput.focus();
            });
        }

        // 铭牌点击事件已在 setupBadgeOpenMethod() 中处理。

        // 设置弹窗事件
        document.getElementById('close-modal').addEventListener('click', () => this.closeSettings());
        const localDirBtn = document.getElementById('local-dir-btn');
        if (localDirBtn) {
            localDirBtn.addEventListener('click', () => {
                window.open('file/file.html', '_blank');
            });
        }
        document.getElementById('export-settings-btn').addEventListener('click', () => this.exportSettingsAsMarkdown());
        document.getElementById('import-settings-btn').addEventListener('click', () => {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.md,text/markdown';
            input.addEventListener('change', () => {
                const file = input.files && input.files[0];
                if (!file) return;
                this.importSettingsFromMarkdown(file);
            });
            input.click();
        });
        document.getElementById('back-right-panel').addEventListener('click', () => {
            const rpu = document.getElementById('right-panel-upper');
            if (rpu && rpu.dataset.subView === 'feed-custom-add') {
                this.closeFeedCustomAddView();
            } else if (rpu && rpu.dataset.subView === 'feed-account') {
                this.panelTransition(rpu, 'pop', () => this.showFeedSettingsInRightPanel(true));
            } else if (rpu && typeof rpu.dataset.subView === 'string' && rpu.dataset.subView.indexOf('si-picker-') === 0) {
                // SI 账户设置的选择子页：返回表单页（与面板其他子页同为 pop）。
                this.backFromSiPicker(rpu);
            } else if (rpu && rpu.dataset.subView === 'customize-items') {
                this.backToContextMenuStyleView(rpu);
            } else if (rpu && (rpu.dataset.subView === 'quick-link-add' || rpu.dataset.subView === 'quick-link-edit')) {
                const container = rpu.querySelector('.settings-menu-container');
                if (container && container._qlinput) {
                    this.hideQuickLinksAddInterface(container, container._qlinput, container._qllist, container._qlbtn);
                }
            } else if (rpu && rpu.dataset.subView === 'custom-color-editor') {
                this.backToCustomColorView(rpu);
            } else if (rpu && rpu.dataset.subView === 'wallpaper-badge-config') {
                // 壁纸角标配置：返回壁纸列表（不带这条会一路掉到末尾，把整个右面板关掉）。
                this.backToWallpaperMenu(rpu);
            } else if (rpu && rpu.dataset.menuType === 'side-panel'
                && this._sidePanelView && this._sidePanelView !== 'root') {
                // 侧边栏功能子视图：顶部返回按钮逐级返回（依次为子视图、功能根视图、关闭右面板）。
                // 子视图向右推出、功能根视图从左推入（iOS 式 pop）。
                this.panelTransition(rpu, 'pop', () => {
                    this.exitSidePanelScope();
                    this.renderSidePanelConfigView(rpu, true);
                });
            } else {
                this.confirmRightPanelChanges();
                this.closeSettingsMenuInRightPanel();
            }
        });

        // ESC 键关闭设置窗口。
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const modal = document.getElementById('settings-modal');
                if (modal && modal.classList.contains('show')) {
                    if (modal.classList.contains('right-panel-open')) {
                        const rpu = document.getElementById('right-panel-upper');
                        if (rpu && rpu.dataset.subView === 'customize-items') {
                            this.backToContextMenuStyleView(rpu);
                        } else if (rpu && (rpu.dataset.subView === 'quick-link-add' || rpu.dataset.subView === 'quick-link-edit')) {
                            const container = rpu.querySelector('.settings-menu-container');
                            if (container && container._qlinput) {
                                this.hideQuickLinksAddInterface(container, container._qlinput, container._qllist, container._qlbtn);
                            }
                        } else if (rpu && rpu.dataset.subView === 'feed-custom-add') {
                            this.closeFeedCustomAddView();
                        } else if (rpu && rpu.dataset.subView === 'feed-account') {
                            this.panelTransition(rpu, 'pop', () => this.showFeedSettingsInRightPanel(true));
                        } else if (rpu && typeof rpu.dataset.subView === 'string' && rpu.dataset.subView.indexOf('si-picker-') === 0) {
                            // SI 账户设置的选择子页：ESC 与顶部返回按钮一致，逐级回到表单页。
                            this.backFromSiPicker(rpu);
                        } else if (rpu && (rpu.dataset.subView === 'widget-config' || rpu.dataset.subView === 'widget-type-picker')) {
                            // 小组件编辑/添加表单：ESC 返回列表（带滑出动画）。
                            const listContainer = rpu.querySelector('.widget-panel-list-container');
                            if (listContainer) {
                                this.exitWidgetFormView(listContainer, () => {
                                    this.restoreWidgetPanelButtons();
                                    this.updateWidgetPanelListInMenu(listContainer);
                                });
                            }
                        } else if (rpu && rpu.dataset.subView === 'custom-color-editor') {
                            this.backToCustomColorView(rpu);
                        } else if (rpu && rpu.dataset.subView === 'wallpaper-badge-config') {
                            this.backToWallpaperMenu(rpu);
                        } else if (rpu && rpu.dataset.menuType === 'side-panel'
                            && this._sidePanelView && this._sidePanelView !== 'root') {
                            // 侧边栏功能子视图：逐级返回，由子视图回到功能根视图，同顶部返回按钮。
                            this.panelTransition(rpu, 'pop', () => {
                                this.exitSidePanelScope();
                                this.renderSidePanelConfigView(rpu, true);
                            });
                        } else if (rpu) {
                            this.confirmRightPanelChanges();
                            this.closeSettingsMenuInRightPanel();
                        }
                    } else {
                        this.closeSettings();
                    }
                }
            }
        });

        document.getElementById('font-select').addEventListener('change', (e) => this.changeFont(e.target.value));
        document.getElementById('logo-select').addEventListener('change', (e) => this.handleLogoSelectChange(e.target.value));

        // 字体文件上传事件
        document.getElementById('font-upload').addEventListener('change', (e) => {
            this.handleFontUpload(e.target.files[0]);
            e.target.value = '';
        });

        // 主题文件上传事件
        document.getElementById('theme-upload').addEventListener('change', (e) => {
            this.handleThemeUpload(e.target.files[0]);
            e.target.value = '';
        });

        // 主题选择 change 事件：兜底应用主题（正常流程由下拉项直接调用 applyTheme）。
        document.getElementById('theme-select').addEventListener('change', (e) => {
            if (e.target.value && this.themes[e.target.value]) {
                this.applyTheme(e.target.value);
            }
        });

        // Logo 文件上传事件
        document.getElementById('logo-upload').addEventListener('change', (e) => {
            this.handleLogoUpload(e.target.files[0]);
        });

        // 暗色 Logo 文件上传事件
        document.getElementById('dark-logo-upload').addEventListener('change', (e) => {
            this.handleDarkLogoUpload(e.target.files[0]);
        });

        // 壁纸选择事件
        document.getElementById('wallpaper-select').addEventListener('change', (e) => {
            this.changeWallpaper(e.target.value);
        });

        // 壁纸文件上传事件
        document.getElementById('wallpaper-upload').addEventListener('change', (e) => {
            this.handleWallpaperUpload(e.target.files[0]);
        });

        // URL 壁纸由右侧面板处理，此处无需事件绑定。

        // 必应壁纸信息提示图标点击事件。
        const bingInfoIcon = document.getElementById('bing-wallpaper-info');
        if (bingInfoIcon) {
            bingInfoIcon.addEventListener('click', (e) => {
                e.stopPropagation();
                this.showBingTooltip();
            });
        }

        // 配色方案选择事件
        document.getElementById('color-scheme-select').addEventListener('change', (e) => {
            this.settings.colorScheme = e.target.value;
            this.checkThemeConsistency('colorScheme', e.target.value);
            this.saveSettings();
            this.applyColorScheme();
            if (!this.settings.hideNotifications) {
                this.showNotification('配色已更新');
            }
        });

        // 代理端口选择事件
        document.getElementById('proxy-select').addEventListener('change', (e) => {
            this.handleProxyChange(e.target.value);
        });

        // 动态模糊开关改变时，立即写入设置并生效，同时实时显示/隐藏增强显示开关
        // （即时提交：勾选状态不再需要等到「应用」才被读取，避免中途的 UI 同步把待应用值写回旧值）。
        document.getElementById('dynamic-blur-toggle').addEventListener('change', (e) => {
            this.settings.dynamicBlur = e.target.checked;
            const enhancedDisplayGroup = document.getElementById('enhanced-display-group');
            if (enhancedDisplayGroup) {
                enhancedDisplayGroup.style.display = e.target.checked ? 'block' : 'none';
            }
            // 弹窗自身的毛玻璃外观与 openSettings 保持一致。
            const modal = document.getElementById('settings-modal');
            if (modal) modal.classList.toggle('blur-effect', e.target.checked);
            this.applySettings();
            this.saveSettings();
        });

        // 增强显示复选框改变时，立即同步到 settings 并更新右键菜单。
        this._enhancedDisplayChangeHandler = (e) => {
            this.settings.enhancedDisplay = e.target.checked;
            this.applySettings();
            this.saveSettings();
            this.updateContextMenuIcons();
        };
        document.getElementById('enhanced-display-toggle').addEventListener('change', this._enhancedDisplayChangeHandler);

        // 快速访问侧边栏开关改变时，立即写入设置并生效，同时显示/隐藏子开关并同步状态
        // （子开关被主开关强制关闭时不回写 showQuickLinkIcons，保留用户的图标偏好，
        //   与 updateSettingsUI 里「主开关开启时才带出偏好」的读法一致）。
        document.getElementById('quick-access-sidebar-toggle').addEventListener('change', (e) => {
            this.settings.quickAccessSidebar = e.target.checked;
            const iconsGroup = document.getElementById('show-quick-icons-group');
            const iconsToggle = document.getElementById('show-quick-icons');
            if (iconsGroup && iconsToggle) {
                if (e.target.checked) {
                    iconsGroup.style.display = 'block';
                    // 恢复上次保存的状态。
                    iconsToggle.checked = this.settings.showQuickLinkIcons;
                } else {
                    iconsGroup.style.display = 'none';
                    iconsToggle.checked = false;
                }
            }
            this.applyQuickLinks();
            this.saveSettings();
        });

        // 显示图标子开关：即时生效。
        document.getElementById('show-quick-icons').addEventListener('change', (e) => {
            this.settings.showQuickLinkIcons = e.target.checked;
            this.applyQuickLinks();
            this.saveSettings();
        });

        // 聚焦搜索主开关：即时生效；关闭时同时收起细节项并结束可能进行的聚焦状态。
        document.getElementById('focus-search-toggle').addEventListener('change', (e) => {
            this.settings.focusSearch = e.target.checked;
            ['focus-search-wallpaper-group', 'focus-search-scale-group'].forEach(id => {
                const group = document.getElementById(id);
                if (group) group.style.display = e.target.checked ? 'block' : 'none';
            });
            this.applyFocusSearch();
            this.saveSettings();
        });

        // 壁纸模式是否显示聚焦效果：即时生效。
        document.getElementById('focus-search-wallpaper-toggle').addEventListener('change', (e) => {
            this.settings.focusSearchWallpaper = e.target.checked;
            this.applyFocusSearch();
            this.saveSettings();
        });

        // 聚焦缩放比例：拖动时实时预览，松手后落盘（settings 是整库 blob，不做逐像素写入）。
        const focusScaleSlider = document.getElementById('focus-search-scale');
        const focusScaleValue = document.getElementById('focus-search-scale-value');
        const clampFocusScale = (raw) => {
            let value = parseFloat(raw);
            if (!isFinite(value)) value = 1.2;
            value = Math.min(1.5, Math.max(1, value));
            return Math.round(value * 100) / 100;
        };
        const applyFocusScaleInput = (value) => {
            this.settings.focusSearchScale = value;
            this.applyFocusSearch();
        };
        if (focusScaleSlider) {
            focusScaleSlider.addEventListener('input', (e) => {
                const value = clampFocusScale(e.target.value);
                if (focusScaleValue) focusScaleValue.value = value;
                applyFocusScaleInput(value);
            });
            focusScaleSlider.addEventListener('change', () => this.saveSettings());
        }
        if (focusScaleValue) {
            focusScaleValue.addEventListener('input', (e) => {
                const value = clampFocusScale(e.target.value);
                if (focusScaleSlider) focusScaleSlider.value = value;
                applyFocusScaleInput(value);
            });
            focusScaleValue.addEventListener('change', () => this.saveSettings());

            // 滚轮直接调值：数字框默认不响应滚轮，这里按 step 增减并同步滑块。
            // 滚动会连发多帧，预览实时生效，落盘防抖（settings 是整库 blob）。
            let focusWheelSaveTimer = null;
            focusScaleValue.addEventListener('wheel', (e) => {
                if (e.deltaY === 0) return;
                e.preventDefault();
                const step = parseFloat(focusScaleValue.step) || 0.05;
                const current = clampFocusScale(focusScaleValue.value);
                const value = clampFocusScale(current + (e.deltaY < 0 ? step : -step));
                focusScaleValue.value = value;
                if (focusScaleSlider) focusScaleSlider.value = value;
                applyFocusScaleInput(value);
                clearTimeout(focusWheelSaveTimer);
                focusWheelSaveTimer = setTimeout(() => this.saveSettings(), 250);
            }, { passive: false });
        }

        // 固定侧边栏主开关改变时，立即写入设置并生效，同时显示/隐藏两个子开关并同步状态
        // （子开关被主开关强制勾选/取消只是「显示派生」，不回写 fixSidebarHomepage/fixSidebarWallpaper，
        //   这样子开关的偏好能在主开关反复开关之间保留，与 updateSettingsUI 的读法一致）。
        document.getElementById('fix-sidebar-toggle').addEventListener('change', (e) => {
            this.settings.fixSidebarEnabled = e.target.checked;
            const homepageGroup = document.getElementById('fix-homepage-group');
            const wallpaperGroup = document.getElementById('fix-wallpaper-group');
            const homepageToggle = document.getElementById('fix-sidebar-homepage-toggle');
            const wallpaperToggle = document.getElementById('fix-sidebar-wallpaper-toggle');
            if (e.target.checked) {
                if (homepageGroup) homepageGroup.style.display = 'block';
                if (wallpaperGroup) wallpaperGroup.style.display = 'block';
                // 开启主开关时，子开关一并开启（连同设置项一起写回，保持勾选与设置一致）。
                if (homepageToggle) homepageToggle.checked = true;
                if (wallpaperToggle) wallpaperToggle.checked = true;
                this.settings.fixSidebarHomepage = true;
                this.settings.fixSidebarWallpaper = true;
            } else {
                if (homepageGroup) homepageGroup.style.display = 'none';
                if (wallpaperGroup) wallpaperGroup.style.display = 'none';
                // 关闭主开关时，子开关一并关闭。
                if (homepageToggle) homepageToggle.checked = false;
                if (wallpaperToggle) wallpaperToggle.checked = false;
            }
            this.syncSidebarFixedState();
            this.saveSettings();
        });

        // 固定侧边栏的两个子开关：即时生效，各自独立写回自己的设置项。
        [['fix-sidebar-homepage-toggle', 'fixSidebarHomepage'],
         ['fix-sidebar-wallpaper-toggle', 'fixSidebarWallpaper']].forEach(([id, key]) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.addEventListener('change', (e) => {
                this.settings[key] = e.target.checked;
                this.syncSidebarFixedState();
                this.saveSettings();
            });
        });

        // 简洁视觉效果主开关改变时，联动全部子开关并即时生效
        // （禁止提示按默认临时 7 天开启，设置页内双击该子开关才为永久；程序设置 checked 不触发子开关的 change 事件）。
        document.getElementById('simple-visual-toggle').addEventListener('change', (e) => {
            const checked = e.target.checked;

            this.settings.hideNotifications = checked;
            this.settings.hideInfoPopup = checked
                ? { enabled: true, type: 'temporary', timestamp: Date.now() }
                : { enabled: false, type: null, timestamp: null };
            this.settings.hiddenBadge = checked;

            this.applySettings();
            this.saveSettings();
            this.syncSettingsPageToggles();
            this.updateContextMenuIcons();
            this.showNotification(checked ? '简洁视觉效果：开启' : '简洁视觉效果：关闭');
        });

        // 隐藏弹窗子开关：立即生效。
        document.getElementById('hide-notifications-toggle').addEventListener('change', (e) => {
            this.settings.hideNotifications = e.target.checked;
            this.applySettings();
            this.saveSettings();
            this.syncSettingsPageToggles();
            this.updateContextMenuIcons();
            this.showNotification(e.target.checked ? '隐藏弹窗：开启' : '隐藏弹窗：关闭');
        });

        // 隐藏铭牌子开关：立即生效。
        document.getElementById('hidden-badge-toggle').addEventListener('change', (e) => {
            this.settings.hiddenBadge = e.target.checked;
            this.applySettings();
            this.saveSettings();
            this.syncSettingsPageToggles();
            this.showNotification(e.target.checked ? '隐藏铭牌：开启' : '隐藏铭牌：关闭');
        });

        // 搜索历史 / 热搜词建议 / 引擎锁定：与右键菜单里的同名开关走同一套副作用
        // （这三个勾选即时写入，避免中途的 UI 同步把待应用值写回旧值）。
        document.getElementById('search-history-toggle').addEventListener('change', (e) => {
            this.settings.searchHistory = e.target.checked;
            this.saveSettings();
            this.updateContextMenuIcons();
            this.syncSettingsPageToggles();
            this.showNotification(e.target.checked ? '搜索历史：开启' : '搜索历史：关闭');
        });

        document.getElementById('search-suggestions-toggle').addEventListener('change', (e) => {
            this.settings.searchSuggestions = e.target.checked;
            this.saveSettings();
            this.updateContextMenuIcons();
            this.syncSettingsPageToggles();
            this.showNotification(e.target.checked ? '热搜词建议：开启' : '热搜词建议：关闭');
        });

        document.getElementById('engine-lock-toggle').addEventListener('change', (e) => {
            this.setEngineLock(e.target.checked);
            this.showNotification(e.target.checked ? '引擎锁定：开启' : '引擎锁定：关闭');
        });

        // OCP 播控开关：开启后 OCP 播放过一次即可 hover 铭牌呼出播控；关闭时立即收起。
        document.getElementById('ocp-player-toggle').addEventListener('change', (e) => {
            this.settings.ocpPlayerEnabled = e.target.checked;
            if (!e.target.checked) {
                this.hideOcpPlayer();
            }
            this.saveSettings();
            this.showNotification(e.target.checked ? 'OCP播控：开启' : 'OCP播控：关闭');
        });

        // 小组件列表下拉点击后打开右面板管理界面。
        const widgetPanelSelectSelected = document.getElementById('widget-panel-select-selected');
        if (widgetPanelSelectSelected) {
            widgetPanelSelectSelected.addEventListener('click', (e) => {
                e.stopPropagation();
                this.showWidgetPanelMenuInRightPanel();
            });
        }

        // 状态栏主开关改变时，立即写入设置并生效，同时显示/隐藏子开关并保留上次保存的秒钟偏好
        // （子开关被主开关强制取消勾选只是显示派生，不回写 showStatusBarSeconds）。
        document.getElementById('status-bar-toggle').addEventListener('change', (e) => {
            this.settings.statusBarEnabled = e.target.checked;
            const showSecondsGroup = document.getElementById('show-seconds-group');
            const showSecondsToggle = document.getElementById('show-seconds-toggle');
            if (showSecondsGroup && showSecondsToggle) {
                if (e.target.checked) {
                    showSecondsGroup.style.display = 'block';
                    showSecondsToggle.checked = this.settings.showStatusBarSeconds;
                } else {
                    showSecondsGroup.style.display = 'none';
                    showSecondsToggle.checked = false;
                }
            }
            this.applyStatusBarSettings();
            this.saveSettings();
        });

        // 显示秒数子开关：即时生效。
        document.getElementById('show-seconds-toggle').addEventListener('change', (e) => {
            this.settings.showStatusBarSeconds = e.target.checked;
            this.applyStatusBarSettings();
            this.saveSettings();
        });

        document.getElementById('shortcuts-toggle').addEventListener('change', (e) => {
            this.settings.shortcutsEnabled = e.target.checked;
            this.saveSettings();
        });

        document.getElementById('shortcuts-hint').addEventListener('click', (e) => {
            e.stopPropagation();
            this.showShortcutsHint();
        });

        // 壁纸常显示开关改变时，立即写入设置并生效，同时实时显示/隐藏壁纸缩放开关。
        document.getElementById('persistent-wallpaper-toggle').addEventListener('change', (e) => {
            this.settings.persistentWallpaper = e.target.checked;
            const wallpaperScaleGroup = document.getElementById('wallpaper-scale-group');
            if (wallpaperScaleGroup) {
                wallpaperScaleGroup.style.display = e.target.checked ? 'block' : 'none';
            }
            this.applySettings();
            this.saveSettings();
        });

        // 壁纸缩放子开关：即时生效。
        document.getElementById('wallpaper-scale-toggle').addEventListener('change', (e) => {
            this.settings.wallpaperScale = e.target.checked;
            this.applySettings();
            this.saveSettings();
        });

        // 时间墙主开关：需手动开启；关闭时立即把视图收回壁纸模式。
        document.getElementById('time-wall-toggle').addEventListener('change', (e) => {
            this.settings.timeWallEnabled = e.target.checked;
            this.applyTimeWallSettings();
            this.saveSettings();
            this.showNotification(e.target.checked ? '时间墙：开启' : '时间墙：关闭');
        });

        // 暗色压暗壁纸开关：控制暗色模式下壁纸蒙版（主页面与侧边栏面板共用设置键）。
        document.getElementById('wallpaper-dim-toggle').addEventListener('change', (e) => {
            this.settings.wallpaperDarkDim = e.target.checked;
            this.applySettings();
            this.saveSettings();
        });

        // 设置文字 Logo 事件
        document.getElementById('set-text-logo').addEventListener('click', (e) => {
            e.stopPropagation();
            this.setTextLogo();
        });

        // 应用按钮事件
        // 注：各开关现在都是「改动即提交」，下面的读取只是兜底的再同步；需要按主开关派生的
        // 子开关一律加了守卫，避免关闭主开关后点应用把用户设置的子项偏好抹掉。
        document.getElementById('apply-settings').addEventListener('click', () => {
            try {
                this.settings.dynamicBlur = document.getElementById('dynamic-blur-toggle').checked;
                this.settings.enhancedDisplay = document.getElementById('enhanced-display-toggle').checked;
                const oldPersistentWallpaper = this.settings.persistentWallpaper;
                this.settings.persistentWallpaper = document.getElementById('persistent-wallpaper-toggle').checked;
                this.settings.wallpaperDarkDim = document.getElementById('wallpaper-dim-toggle').checked;
                this.settings.wallpaperScale = document.getElementById('wallpaper-scale-toggle').checked;
                // 读取右侧面板填满开关（如果面板打开时）。
                const panelFillToggle = document.getElementById('wallpaper-fill-toggle-panel');
                if (panelFillToggle) {
                    this.settings.wallpaperFill = panelFillToggle.checked;
                }
                // 读取固定侧边栏主开关与子开关。
                const fixSidebarToggle = document.getElementById('fix-sidebar-toggle');
                if (fixSidebarToggle) {
                    this.settings.fixSidebarEnabled = fixSidebarToggle.checked;
                }
                const fixHomepageToggle = document.getElementById('fix-sidebar-homepage-toggle');
                if (fixHomepageToggle && this.settings.fixSidebarEnabled) {
                    this.settings.fixSidebarHomepage = fixHomepageToggle.checked;
                }
                const fixWallpaperToggle = document.getElementById('fix-sidebar-wallpaper-toggle');
                if (fixWallpaperToggle && this.settings.fixSidebarEnabled) {
                    this.settings.fixSidebarWallpaper = fixWallpaperToggle.checked;
                }
                this.settings.searchHistory = document.getElementById('search-history-toggle').checked;
                this.settings.searchSuggestions = document.getElementById('search-suggestions-toggle').checked;
                // 引擎锁定走统一写入口：锁定时需要把当前引擎写进 localStorage。
                const engineLockToggle = document.getElementById('engine-lock-toggle');
                if (engineLockToggle) {
                    this.setEngineLock(engineLockToggle.checked);
                }
                this.settings.contextMenuStyle = document.getElementById('context-menu-style').value;

                // 读取快速访问侧边栏开关。
                const newQuickLinkToggle = document.getElementById('quick-access-sidebar-toggle');
                if (newQuickLinkToggle) {
                    this.settings.quickAccessSidebar = newQuickLinkToggle.checked;
                }

                // 读取显示图标开关（主开关关闭时该子开关被强制取消勾选，同样加守卫保留偏好）。
                const showIconsToggle = document.getElementById('show-quick-icons');
                if (showIconsToggle && this.settings.quickAccessSidebar) {
                    this.settings.showQuickLinkIcons = showIconsToggle.checked;
                }

                // 读取聚焦搜索主开关、壁纸模式子开关与缩放比例（子项同样只在主开关开启时读取）。
                const focusSearchToggle = document.getElementById('focus-search-toggle');
                if (focusSearchToggle) {
                    this.settings.focusSearch = focusSearchToggle.checked;
                }
                const focusWallpaperToggle = document.getElementById('focus-search-wallpaper-toggle');
                if (focusWallpaperToggle && this.settings.focusSearch) {
                    this.settings.focusSearchWallpaper = focusWallpaperToggle.checked;
                }
                const focusScaleSlider = document.getElementById('focus-search-scale');
                if (focusScaleSlider) {
                    let focusScale = parseFloat(focusScaleSlider.value);
                    if (!isFinite(focusScale)) focusScale = 1.2;
                    this.settings.focusSearchScale = Math.min(1.5, Math.max(1, Math.round(focusScale * 100) / 100));
                }

                const statusBarToggle = document.getElementById('status-bar-toggle');
                if (statusBarToggle) {
                    this.settings.statusBarEnabled = statusBarToggle.checked;
                }

                const showSecondsToggle = document.getElementById('show-seconds-toggle');
                if (showSecondsToggle && this.settings.statusBarEnabled) {
                    this.settings.showStatusBarSeconds = showSecondsToggle.checked;
                }

                // 读取隐藏弹窗开关。
                const hideNotifToggle = document.getElementById('hide-notifications-toggle');
                if (hideNotifToggle) {
                    this.settings.hideNotifications = hideNotifToggle.checked;
                }

                // 读取禁止提示开关。
                const hideInfoToggle = document.getElementById('hide-info-popup-toggle');
                if (hideInfoToggle) {
                    this.settings.hideInfoPopup = {
                        enabled: hideInfoToggle.checked,
                        type: hideInfoToggle.checked ? 'permanent' : null,
                        timestamp: hideInfoToggle.checked ? Date.now() : null
                    };
                }

                // 读取隐藏铭牌开关（简洁视觉效果主开关由子开关状态派生，无需读取）。
                const hiddenBadgeToggle = document.getElementById('hidden-badge-toggle');
                if (hiddenBadgeToggle) {
                    this.settings.hiddenBadge = hiddenBadgeToggle.checked;
                }

                // 底部铭牌功能（双击/右键动作）在右面板选择时已即时保存，此处无需再读取。

                if (oldPersistentWallpaper !== this.settings.persistentWallpaper) {
                    this.handlePersistentWallpaperToggle();
                }

                this.applySettings();
                this.saveSettings();
                this.updateContextMenuIcons();
                this.closeSettings();
                this.showNotification('设置已应用');
                // 无需刷新页面，所有设置已通过组件级更新即时生效。
            } catch (err) {
                console.error('[Apply] 点击处理异常:', err);
                this.showNotification('应用设置时出错: ' + err.message);
            }
        });

        // 右键应用按钮打开/关闭开发者模式。
        document.getElementById('apply-settings').addEventListener('contextmenu', (e) => {
            e.preventDefault();
            this.settings.developerMode = !this.settings.developerMode;
            this.saveSettings();
            this.updateDeveloperModeUI();
            this.applyDeveloperSettings();
            this.applyStatusBarSettings();
            // 右面板若正停在使用开发者门槛的视图上，需要重渲染才能即时露出/收起其中的控件。
            this.syncSidePanelSelectDisplay();
            this.showNotification(this.settings.developerMode ? '开发者模式已开启' : '开发者模式已关闭');
        });

        // 恢复出厂设置按钮事件（两步确认弹窗）。
        document.getElementById('reset-settings').addEventListener('click', () => {
            this.showResetConfirmation(() => this.resetToDefaults());
        });

        // 关于按钮：左键打开 about/about.html。
        document.getElementById('about-btn').addEventListener('click', () => {
            window.location.href = 'about/about.html';
        });

        // 关于按钮：右键打开 welc.html。
        document.getElementById('about-btn').addEventListener('contextmenu', (e) => {
            e.preventDefault();
            window.location.href = 'welc/welc.html?manual=true';
        });

        // 反馈按钮事件
        document.getElementById('feedback-btn').addEventListener('contextmenu', (e) => {
            e.preventDefault();
            // 播放音频。
            this.playBadgeAudio();
        });
        document.getElementById('feedback-btn').addEventListener('click', () => {
            window.location.href = 'FB/fb.html';
        });

        // 字体大小滑块事件
        document.getElementById('font-size-slider').addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            document.getElementById('font-size-value').value = value.toFixed(1);
            this.settings.fontSize = value;
            this.applyDeveloperSettings();
        });

        // 字体大小输入框事件
        document.getElementById('font-size-value').addEventListener('input', (e) => {
            let value = parseFloat(e.target.value);
            if (isNaN(value)) value = 1;
            if (value < 0.5) value = 0.5;
            if (value > 2) value = 2;
            document.getElementById('font-size-slider').value = value;
            this.settings.fontSize = value;
            this.applyDeveloperSettings();
        });

        // 字体大小输入框滚轮事件
        document.getElementById('font-size-value').addEventListener('wheel', (e) => {
            e.preventDefault();
            let value = parseFloat(e.target.value) || 1;
            value += e.deltaY > 0 ? -0.1 : 0.1;
            if (value < 0.5) value = 0.5;
            if (value > 2) value = 2;
            value = Math.round(value * 10) / 10;
            e.target.value = value.toFixed(1);
            document.getElementById('font-size-slider').value = value;
            this.settings.fontSize = value;
            this.applyDeveloperSettings();
        });

        // 字体粗细滑块事件
        document.getElementById('font-weight-slider').addEventListener('input', (e) => {
            const value = parseInt(e.target.value);
            document.getElementById('font-weight-value').value = value;
            this.settings.fontWeight = value;
            this.applyDeveloperSettings();
        });

        // 字体粗细输入框事件
        document.getElementById('font-weight-value').addEventListener('input', (e) => {
            let value = parseInt(e.target.value);
            if (isNaN(value)) value = 400;
            if (value < 100) value = 100;
            if (value > 900) value = 900;
            value = Math.round(value / 100) * 100;
            document.getElementById('font-weight-slider').value = value;
            this.settings.fontWeight = value;
            this.applyDeveloperSettings();
        });

        // 字体粗细输入框失焦时四舍五入显示。
        document.getElementById('font-weight-value').addEventListener('blur', (e) => {
            let value = parseInt(e.target.value);
            if (isNaN(value)) value = 400;
            if (value < 100) value = 100;
            if (value > 900) value = 900;
            value = Math.round(value / 100) * 100;
            e.target.value = value;
        });

        // 字体粗细输入框滚轮事件
        document.getElementById('font-weight-value').addEventListener('wheel', (e) => {
            e.preventDefault();
            let value = parseInt(e.target.value) || 400;
            value += e.deltaY > 0 ? -100 : 100;
            if (value < 100) value = 100;
            if (value > 900) value = 900;
            e.target.value = value;
            document.getElementById('font-weight-slider').value = value;
            this.settings.fontWeight = value;
            this.applyDeveloperSettings();
        });

        // 搜索框高度滑块事件
        document.getElementById('search-box-height').addEventListener('input', (e) => {
            const value = parseInt(e.target.value) || 0;
            document.getElementById('search-box-height-value').value = value;
            this.settings.searchBoxHeight = value;
            this.applyDeveloperSettings();
        });

        // 搜索框高度输入框事件
        document.getElementById('search-box-height-value').addEventListener('input', (e) => {
            let value = parseInt(e.target.value) || 0;
            if (value < 0) value = 0;
            if (value > 600) value = 600;
            document.getElementById('search-box-height').value = value;
            this.settings.searchBoxHeight = value;
            this.applyDeveloperSettings();
        });

        // 搜索框高度输入框滚轮事件
        document.getElementById('search-box-height-value').addEventListener('wheel', (e) => {
            e.preventDefault();
            let value = parseInt(e.target.value) || 0;
            value += e.deltaY > 0 ? -1 : 1;
            if (value < 0) value = 0;
            if (value > 600) value = 600;
            e.target.value = value;
            document.getElementById('search-box-height').value = value;
            this.settings.searchBoxHeight = value;
            this.applyDeveloperSettings();
        });

        // 重置按钮事件
        document.querySelectorAll('.reset-control-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const targetId = e.target.dataset.target;
                const defaultValue = e.target.dataset.default;
                const targetElement = document.getElementById(targetId);

                if (targetElement) {
                    targetElement.value = defaultValue;

                    if (targetId === 'font-size-slider') {
                        this.settings.fontSize = parseFloat(defaultValue);
                        document.getElementById('font-size-value').value = defaultValue;
                    } else if (targetId === 'font-weight-slider') {
                        this.settings.fontWeight = parseInt(defaultValue);
                        document.getElementById('font-weight-value').value = defaultValue;
                    } else if (targetId === 'search-box-height') {
                        this.settings.searchBoxHeight = parseInt(defaultValue);
                        document.getElementById('search-box-height-value').value = defaultValue;
                    }

                    this.applyDeveloperSettings();
                    this.saveSettings();
                }
            });
        });

        // 开发者模式重置按钮事件
        const resetDeveloperBtn = document.getElementById('reset-developer-settings');
        if (resetDeveloperBtn) {
            resetDeveloperBtn.addEventListener('click', () => {
                this.resetDeveloperSettings();
            });
        }

        // 点击弹窗外部关闭。
        document.getElementById('settings-modal').addEventListener('click', (e) => {
            if (e.target.id === 'settings-modal') {
                const rpu = document.getElementById('right-panel-upper');
                if (rpu && rpu.querySelector('[data-drag-just-happened]')) return;
                this.closeSettings();
            }
        });

        // 滚轮事件：向下滚动出现壁纸，向上恢复。
        window.addEventListener('wheel', (e) => this.handleScroll(e), { passive: true });

        // 触摸滑动壁纸（移动端）。
        let touchStartY = 0;
        let touchActive = false;

        window.addEventListener('touchstart', (e) => {
            if (document.body.classList.contains('widget-panel-open')) return;
            if (e.target.closest('.modal') ||
                e.target.closest('.search-section') ||
                e.target.closest('.engine-buttons') ||
                e.target.closest('.quick-access-links') ||
                e.target.closest('#feed-view')) return;
            touchStartY = e.touches[0].pageY;
            touchActive = true;
        }, { passive: true });

        window.addEventListener('touchmove', (e) => {
            if (document.body.classList.contains('widget-panel-open')) return;
            if (!touchActive || this.isAnimating) return;
            const deltaY = touchStartY - e.touches[0].pageY;
            if (Math.abs(deltaY) > 15) {
                // touchGesture：这是按「起点到当前点」过滤过的整段位移，跳过 wheel 的累计判定。
                this.handleScroll({ deltaY: deltaY, target: e.target, touchGesture: true });
                touchActive = false;
            }
        }, { passive: true });

        // 防止页面滚动。
        window.addEventListener('keydown', (e) => {
            if (e.key === ' ' && e.target === document.body) {
                e.preventDefault();
            }
        });

        // 快捷键（开发者模式）。
        document.addEventListener('keydown', (e) => {
            if (!this.settings.shortcutsEnabled) return;

            const ctrl = e.ctrlKey || e.metaKey;
            const modal = document.getElementById('settings-modal');
            const inSettings = modal && modal.classList.contains('show');

            // Ctrl+S：应用设置（仅在设置页面中）。
            if (ctrl && (e.key === 's' || e.key === 'S')) {
                e.preventDefault();
                if (inSettings) {
                    document.getElementById('apply-settings').click();
                }
                return;
            }

            // Ctrl+H：切换搜索历史框。
            if (ctrl && (e.key === 'h' || e.key === 'H')) {
                e.preventDefault();
                if (!inSettings) {
                    const container = document.getElementById('search-history-container');
                    if (container && container.classList.contains('show')) {
                        this.hideSearchHistory();
                    } else {
                        this.showSearchHistory(document.getElementById('search-input').value);
                    }
                }
                return;
            }

            // Ctrl+,：打开设置页面。
            if (ctrl && e.key === ',') {
                e.preventDefault();
                if (!inSettings) {
                    this.openSettings('shortcut');
                }
                return;
            }

            // Tab：聚焦搜索框（不在设置页面时；快捷轮盘打开时跳过，避免打断选择）。
            if (e.key === 'Tab' && !inSettings && !e.shiftKey &&
                !(window.oooController && window.oooController.radialActive)) {
                const searchInput = document.getElementById('search-input');
                if (searchInput && document.activeElement !== searchInput) {
                    e.preventDefault();
                    this._focusSearchIntent = true;
                    searchInput.focus();
                }
            }
        });

        // 右键菜单事件。
        document.addEventListener('contextmenu', (e) => {
            e.preventDefault();

            // 搜索框右键自动粘贴剪贴板内容。
            if (e.target.closest('.search-section')) {
                this.pasteToSearch();
                return;
            }

            if (!e.target.closest('.ooo-badge') &&
                !e.target.closest('.modal') &&
                !e.target.closest('.engine-buttons') &&
                !e.target.closest('.quick-access-links')) {
                this.showContextMenu(e);
            }
        });

        // 点击页面其他地方关闭右键菜单。
        document.addEventListener('click', (e) => {
            if (this.contextMenu && !this.contextMenu.contains(e.target)) {
                this.hideContextMenu();
            }
        });

        // 右键菜单项目点击事件。
        if (this.contextMenu) {
            this.contextMenu.addEventListener('click', (e) => {
                const menuItem = e.target.closest('.context-menu-item');
                if (menuItem) {
                    const action = menuItem.dataset.action;
                    this.handleContextMenuAction(action);
                    this.hideContextMenu();
                }
            });
        }

        // 拖拽上传功能。
        this.setupDragAndDrop();

        // 文字 Logo 输入框回车键支持。
        const textLogoInput = document.getElementById('text-logo-input');
        const textLogoInlineGroup = document.getElementById('text-logo-inline-group');
        const textLogoBtn = document.getElementById('set-text-logo');

        // 计算字符长度（中文算 2 个字符）。
        const getCharLength = (str) => {
            let length = 0;
            for (let i = 0; i < str.length; i++) {
                const charCode = str.charCodeAt(i);
                if (charCode > 127) {
                    length += 2;
                } else {
                    length += 1;
                }
            }
            return length;
        };

        // 检查输入长度。
        const checkTextLogoInputLength = () => {
            if (!textLogoInput || !textLogoBtn) return true;
            const text = textLogoInput.value;
            const length = getCharLength(text);
            if (length > 25) {
                textLogoBtn.disabled = true;
                textLogoBtn.classList.add('disabled');
                textLogoInput.classList.add('error');
                this.showNotification('超出输入范围');
                return false;
            } else {
                textLogoBtn.disabled = false;
                textLogoBtn.classList.remove('disabled');
                textLogoInput.classList.remove('error');
                return true;
            }
        };

        if (textLogoInput) {
            textLogoInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    if (!textLogoBtn.disabled) {
                        this.setTextLogo();
                    }
                }
            });
            textLogoInput.addEventListener('input', () => {
                checkTextLogoInputLength();
            });
            // 阻止点击事件冒泡，防止关闭下拉菜单。
            textLogoInput.addEventListener('click', (e) => {
                e.stopPropagation();
            });
        }

        if (textLogoInlineGroup) {
            textLogoInlineGroup.addEventListener('click', (e) => {
                e.stopPropagation();
            });
        }

        // 快速访问链接选择框点击事件。
        const quickLinksSelectSelected = document.getElementById('quick-links-select-selected');
        const quickLinksSelectItems = document.getElementById('quick-links-select-items');

        if (quickLinksSelectSelected && quickLinksSelectItems) {
            quickLinksSelectSelected.addEventListener('click', (e) => {
                e.stopPropagation();
                this.showQuickLinksMenuInRightPanel();
            });
        }

        // SI 账户设置：点击在右面板展开账户配置视图。
        const siAccountSelected = document.getElementById('si-account-selected');
        if (siAccountSelected) {
            siAccountSelected.addEventListener('click', (e) => {
                e.stopPropagation();
                this.openSiAccountSettings();
            });
        }

        this.initHideInfoPopupToggle();
    }

    // 预设字体名称到字体文件路径的映射。
    static get PRESET_FONT_PATHS() {
        return {
            'Sans Flex': '../fonts/GoogleSansFlex.ttf',
            'Ginto': '../fonts/ABCGintoVariable.ttf',
            'Josefin': '../fonts/JosefinSans.ttf',
            'Code': '../fonts/GoogleSansCode.ttf',
            'HMSC': '../fonts/HarmonyOS_SansSC.ttf'
        };
    }

}
