/**
 * 出厂默认设置：主页面与侧边栏面板共用的唯一来源。
 * 本对象只读，使用方一律先深拷贝再改，或经 mergeSettings 合并，切勿就地修改。
 */

export const DEFAULT_SETTINGS = {
    font: 'Sans Flex',
    logo: 'default',
    logoType: 'image',
    textLogo: '',
    customLogos: [],
    customFonts: [],
    customWallpapers: [],
    wallpaperSeries: [],
    // 「存量壁纸已按哪版压缩参数重编码过」。加进默认值不是为了默认行为，
    // 而是因为主页面 mergeSettings 是逐键白名单 —— 不在这里登记，
    // 这个键每次读取都会被丢掉，迁移就会每次启动重跑一遍。
    wallpaperCompressVersion: 0,
    quickLinks: [],
    wallpaper: 'default',
    wallpaperUrl: '',
    dynamicBlur: false,
    persistentWallpaper: false,
    searchHistory: true,
    searchSuggestions: true,
    searchHistoryItems: [],
    // SI Agent 访问：搜索框 /si 指令使用的账户配置。
    // mode 只有两种：mcp 统一走 OOO Agent Hub，direct 为纯 API 调用；
    // provider 是模型提供方，protocol 决定直连 API 的请求与流式解析方式。
    siAgent: {
        mode: 'mcp',
        provider: 'ooo-hub',
        protocol: 'chat',
        baseUrl: 'http://127.0.0.1:18790/v1',
        apiKey: '',
        model: 'auto'
    },
    engineLocked: false,
    developerMode: false,
    proxyPort: null,
    fontSize: 1,
    fontWeight: 400,
    searchBoxHeight: 50,
    enhancedDisplay: false,
    wallpaperScale: false,
    // 时间墙与信息流：壁纸模式下继续上滑显示大时钟，再上滑进入信息流占位页。
    // 主开关默认关（新交互不请自来），开启后才允许越过壁纸模式；信息流可单独关闭。
    timeWallEnabled: false,
    feedEnabled: true,
    // 信息流引用源：默认只开 Google、必应、X、YouTube、B站，其余平台默认关闭。
    feedEnabledSources: {
        bing: true,
        google: true,
        twitter: true,
        youtube: true,
        bilibili: true,
        baidu: false,
        weibo: false,
        xhs: false,
        douyin: false,
        toutiao: false,
        yahoo: false,
        sspai: false
    },
    // 标签顺序；空数组时按内置定义顺序展示。
    feedSourceOrder: [],
    feedCustomSources: [],
    // 按平台记录是否开启个性化推荐。
    feedPersonalizedSources: {},
    feedPersonalized: false,
    feedInterest: [],
    feedInterestSources: {},
    wallpaperDarkDim: true,
    wallpaperFill: true,
    colorScheme: 'green',
    customPrimaryColor: '',
    customSecondaryColor: '',
    customGradientEnabled: false,
    customGradientStart: 0,
    customGradientEnd: 100,
    customColors: [],
    activeCustomColorIndex: -1,
    contextMenuStyle: 'default',
    hideInfoPopup: { enabled: false, type: null, timestamp: null },
    // 底部铭牌功能：双击 / 右键分别对应的动作（settings 打开设置 / audio 播放音效 / none 无）。
    badgeDblClickAction: 'settings',
    badgeContextMenuAction: 'settings',
    // OCP 播控：开启后，OCP 开始播放过一次即可 hover 底部铭牌呼出媒体播控。
    ocpPlayerEnabled: false,
    bingRefreshEveryTime: true,
    bingRefreshInterval: 0,
    quickAccessSidebar: true,
    showQuickLinkIcons: true,
    // 聚焦搜索：聚焦搜索框时放大、上移并压暗（高级视觉效果下改为模糊）背景，
    // 搜索历史/热搜与搜索框拼成一张卡片。缩放比例 1.0~1.5，默认 1.2。
    focusSearch: false,
    focusSearchWallpaper: true,
    focusSearchScale: 1.2,
    // 固定侧边栏：主开关（false = 恢复 hover 控制）；开启主开关时子开关自动跟随。
    fixSidebarEnabled: false,
    fixSidebarHomepage: false,
    fixSidebarWallpaper: false,
    // 壁纸格式角标：主页与壁纸模式右上角显示「当前壁纸」的 HDR / LIVE 标识。
    // 每个格式一个总开关；Homepage 是它的子开关 —— 关掉就是只在壁纸模式显示。
    // 总开关默认关（新 UI 元素不该不请自来），Homepage 默认开，
    // 于是「打开开关」得到的就是「主页面与壁纸模式都显示」。
    wallpaperBadgeHdr: false,
    wallpaperBadgeHdrHomepage: true,
    wallpaperBadgeLive: false,
    wallpaperBadgeLiveHomepage: true,
    // 侧边栏面板功能：默认全部关闭（主开关与内部各开关均关闭，
    // 由用户按需逐项开启；开启后点击工具栏图标打开侧边栏，关闭则新建标签页）。
    sidePanelEnabled: false,
    sidePanelShowWidgets: false,
    sidePanelShowQuickLinks: false,
    sidePanelShowSearch: false,
    sidePanelShowEngineButtons: false,
    sidePanelWallpaperEnabled: false,
    sidePanelWallpaperSync: false,
    sidePanelWallpaperUrl: '',
    // 侧边栏各区域独立配置（与主页面保持一致关闭时生效）。
    sidePanelWidgetsSync: false,
    sidePanelWidgetPanel: { widgets: [] },
    sidePanelQuickLinksSync: false,
    sidePanelQuickLinks: [],
    sidePanelSearchSync: false,
    sidePanelSearchBoxHeight: 50,
    // 内置页打开：开启后侧边栏搜索/访问的网页用 iframe 在面板内展示。
    sidePanelBuiltinOpen: false,
    widgetPanel: {
        enabled: true,
        widgets: []
    },
    statusBarEnabled: false,
    showStatusBarSeconds: false,
    // 网络滚动更新：启动时按 sup-list 白名单与远程版本号决定是否加载线上新版页面。
    onlineRollingUpdate: false,
    hideNotifications: false,
    // 简洁视觉效果：主开关，关闭时自动关闭全部子开关（隐藏弹窗/禁止提示/隐藏铭牌）。
    simpleVisualMode: false,
    hiddenBadge: false,
    contextMenuCustomItems: [],
    shortcutsEnabled: true,
    theme: 'default',           // 当前主题 key（文件 basename 去扩展名）
    themeEnabled: false,        // 主题功能是否开启
    themeColorScheme: null,     // 当主题 color.colorGroup === 'add' 时存放完整配色配置
    themeAspects: null,         // 各方面是否仍由主题接管 {logo,font,wallpaper,color}（null 视为全部接管）
    customThemes: []             // 用户导入的自定义主题 [{key, name, designer, version, data}]
};
