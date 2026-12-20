var DOC_DATA = {
    "meta": {
        "docNumber": "BRD-OOO-260723.THEME",
        "version": "v2.2:04",
        "date": "2026-12-20",
        "status": "现行有效",
        "pageTitle": "主题文档编写规范",
        "pageBrand": "OOOInterface",
        "pageTitleMain": "主题文档编写规范",
        "pageSubtitle": "OOOInterface 主题系统开发指南",
        "footerLeft": "OOOInterface",
        "footerRight": "ByRUDAN"
    },
    "sections": [
        {
            "id": 0,
            "label": "基本介绍",
            "title": "基本介绍",
            "content": [
                "<p>OOOInterface Themes 是 OOOInterface 29 推出的全新主题系统。Themes 允许用户自定义 OOOInterface 的外观。基础的，有 LOGO、字体、壁纸、主题色；此外，还支持高级内容自定义————开发者可以完全自定义主页面样式中任何定义项的内容。</p>",
                "<p>自 LTS 5.4（版本 35）起，主页面新增了时间墙、信息流、小组件、聚焦搜索、<code>/</code> 指令、快速访问侧边栏、OCP 播控等大量控件。主题文件字段仍保持 <code>logo</code> / <code>font</code> / <code>wallpaper</code> / <code>color</code> / <code>moreStyle</code> 五部分，不需要新增字段；但设计配色与额外 CSS 时需要同时适配这些新控件，见「新版控件适配」章节。</p>",
                "<p>OOOInterface 认为，仅仅由极少量开发者设计的主题无法满足所有用户的需求，因此 OOOInterface 决定开放主题系统，允许开发者设计自己的主题。后续，OOOInterface 还将不断完善主题开发者的开发体验，提供更加便捷的开发体验。</p>",
                "<h3>适用人群</h3>",
                "<p>主题设计师</p>",
                "<p>前端开发者</p>",
                "<p>自定义主题爱好者</p>",
                "<h3>前置基础</h3>",
                "<p>基础 JSON 知识</p>",
                "<p>基础 JavaScript 知识</p>",
                "<p>基础 CSS 知识（非必要）</p>",
                "<h3>适配版本</h3>",
                "<p>OOOInterface 29.0 或更高版本；新版控件（时间墙、信息流、小组件、侧边栏、聚焦搜索等）建议在 OOOInterface LTS 5.4（版本 35）或更高版本测试与发布。</p>"
            ]
        },
        {
            "id": 1,
            "label": "官方资源",
            "title": "官方资源",
            "content": [
                "<p>OOOInterface 为主题主题设计师提供丰富的官方资源。</p>",
                "<h3>基础资源</h3>",
                "<ul><li><strong>开发文档（提供给人工智能）</strong>：<a href=\"OOOInterface_29_THEMES.md\">点击此处下载</a></li><li><strong>完整代码结构（复制格式化成 JSON 发送给人工智能）</strong>：</li></ul>",
                "<pre data-lang=\"JSON\"><code>{\n    &quot;info&quot;: {\n        &quot;name&quot;: &quot;&quot;,\n        &quot;designer&quot;: &quot;&quot;,\n        &quot;version&quot;: &quot;&quot;\n    },\n    &quot;details&quot;: {\n        &quot;logo&quot;: {},\n        &quot;font&quot;: {},\n        &quot;wallpaper&quot;: {},\n        &quot;color&quot;: {},\n        &quot;more&quot;: false\n    }\n}</code></pre>",
                "<h3>Logo 资源</h3>",
                "<p>林绿色（默认）</p>",
                "<pre data-lang=\"CODE\"><code>url\nhttps://rudan177.github.io/OOOInterface/images/dll.png</code></pre>",
                "<p>黑白色</p>",
                "<pre data-lang=\"CODE\"><code>url\nhttps://rudan177.github.io/OOOInterface/images/logo/blk.png</code></pre>",
                "<p>天依蓝</p>",
                "<pre data-lang=\"CODE\"><code>url\nhttps://rudan177.github.io/OOOInterface/images/logo/tyb.png</code></pre>",
                "<p>活力红</p>",
                "<pre data-lang=\"CODE\"><code>url\nhttps://rudan177.github.io/OOOInterface/images/logo/red.png</code></pre>",
                "<p>典藏金</p>",
                "<pre data-lang=\"CODE\"><code>url\nhttps://rudan177.github.io/OOOInterface/images/logo/gld.png</code></pre>",
                "<p>爱上雷神</p>",
                "<pre data-lang=\"CODE\"><code>url\nhttps://rudan177.github.io/OOOInterface/images/logo/iso.png</code></pre>",
                "<h3>壁纸资源</h3>",
                "<p>原神丝柯克壁纸（默认）</p>",
                "<pre data-lang=\"CODE\"><code>url\nhttps://rudan177.github.io/OOOInterface/images/back.png</code></pre>",
                "<p>人民的CEO壁纸（经典）</p>",
                "<pre data-lang=\"CODE\"><code>url\nhttps://rudan177.github.io/OOOInterface/images/wallpaper/classic.png</code></pre>",
                "<p>无尽蓝专辑封面</p>",
                "<pre data-lang=\"CODE\"><code>url\nhttps://rudan177.github.io/OOOInterface/images/wallpaper/tyb.jpg</code></pre>",
                "<p>OOOInterface 将持续为主题设计师提供丰富多彩的官方设计资源。</p>"
            ]
        },
        {
            "id": 2,
            "label": "原理概述",
            "title": "原理概述",
            "content": [
                "<p>OOOInterface Themes 基于 JSON 配置文件，但为保证添加主题的稳定体验，将以 JavaScript 格式保存。将 Themes 导入 OOOInterface 有两种方案：</p>",
                "<p>开发者方案：将完成编译的主题文件添加至 OOOInterface 的 Themes 目录下，遂手动编辑 themes.json 。该方案有利于主题长期存在而不受浏览器更换影响。该方案仅支持 JavaScript 格式。</p>",
                "<p>标准方案：将编译完成的主题文件添加/拖入 OOOInterface 设置页主题选择面板。该方案支持 JavaScript 和 JSON 双格式。</p>",
                "<p>Themes 的核心加载逻辑在 <code>ThemeMixin.js</code> 中。<code>applyTheme(themeKey)</code> 是主题应用的核心函数，它读取主题文件中的元数据并将其应用到 OOOInterface 中。</p>",
                "<p>除了基本的主题应用，为保证 Themes 逻辑通畅，还包含以下逻辑：</p>",
                "<ul><li><code>this.themeOverrides</code> 对象用于存储当前主题对 logo / font / wallpaper 的专用配置，与用户普通设置区分开，确保主题切换时能正确应用和清理。</li><li><code>checkThemeConsistency()</code>：当用户手动修改字体、Logo、壁纸或配色中的任一项，且新值与当前主题定义不一致时，不再直接关闭整套主题，而是通过 <code>settings.themeAspects</code> 将对应方面标记为 <code>false</code>。其他仍由主题接管的方面继续生效，主题下拉会显示「自定义主题」/「手动配置」；重新应用主题可恢复全部方面的接管。</li><li><code>handleThemeUpload()</code> 支持用户导入自定义主题文件，兼容 JSON 和 JS 两种格式，导入后存入 <code>settings.customThemes</code> 持久化保存；已导入的自定义主题可在主题菜单中删除。</li><li><code>moreStyle</code> 会在主页面 <code>&lt;head&gt;</code> 中动态创建 <code>&lt;style id=&quot;theme-more-style&quot;&gt;</code>，把 <code>moreStyle.specialStyle</code> 中的选择器与规则写入；切换主题或关闭主题时会移除旧样式。</li></ul>"
            ]
        },
        {
            "id": 3,
            "label": "文件结构",
            "title": "文件结构",
            "content": [
                "<p>主题文件的基本结构如下：</p>",
                "<pre data-lang=\"CODE\"><code>JSON\n{\n    &quot;info&quot;: {                 // 主题元信息\n        &quot;name&quot;: &quot;&quot;,           // 主题名称\n        &quot;designer&quot;: &quot;&quot;,       // 设计师\n        &quot;version&quot;: &quot;&quot;         // 版本号\n    },\n    &quot;details&quot;: {              // 主题具体配置\n        &quot;logo&quot;: { ... },      // Logo 配置\n        &quot;font&quot;: { ... },      // 字体配置\n        &quot;wallpaper&quot;: { ... }, // 壁纸配置\n        &quot;color&quot;: { ... },     // 配色方案\n        &quot;more&quot;: false         // 是否有额外自定义 CSS\n    }\n}</code></pre>",
                "<p>接下来将详细介绍各字段的详细内容。</p>"
            ]
        },
        {
            "id": 4,
            "label": "主题元信息",
            "title": "主题元信息",
            "content": [
                "<p>主题原信息皆为字符串，因此可以畅所欲言。但如若您希望未来您的主题能够收录入 OOOInterface 主题库，您需要遵守以下规范：</p>",
                "<p>name、designer：10字符以内，不限制语言，禁止使用非文本字符，尤其禁止使用emoji表情。</p>",
                "<p>version：请严格按照 BRD 版本号规范。</p>",
                "<p>BRD 版本号规范：x.y(.z):a。</p>",
                "<p>x：主版本号，y：次版本号，z：修订版本号（可选），a：发布次号（&gt;10时十位填0）。</p>",
                "<p>例：1.0:01，1.0.1:02，2.0:03。</p>"
            ]
        },
        {
            "id": 5,
            "label": "Logo 配置",
            "title": "Logo 配置",
            "content": [
                "<pre data-lang=\"CODE\"><code>JSON\n&quot;logo&quot;: {\n    &quot;name&quot;: &quot;&quot;,             // Logo 名称\n    &quot;location&quot;: &quot;&quot;,         // Logo 本地相对路径\n    &quot;specialStyle&quot;: {       // 其他定义（选填）\n        &quot;dark&quot;: &quot;&quot;,         // 暗色 Logo 本地相对路径\n        &quot;online&quot;: &quot;&quot;,       // 在线 Logo 云端路径\n        &quot;onlineDark&quot;: &quot;&quot;,   // 在线 Logo 暗色 Logo 云端路径\n        &quot;width&quot;: &quot;&quot;,        // Logo 宽度（如不填则等同于高度，两者都不填默认120px）\n        &quot;height&quot;: &quot;&quot;        // Logo 高度（如不填则等同于宽度）\n    }\n},</code></pre>",
                "<p>注：</p>",
                "<p>LOGO 会先加载本地 LOGO，随后检测云端连通性，并在云端 LOGO 加载完毕后显示云端 LOGO。</p>",
                "<p>location 允许直接填写云端路径，无需本地相对路径。但如果同时存在本地和云端 LOGO，则location必须填写本地相对路径，云端链接填写在specialStyle中online。</p>",
                "<p>若存在dark，但不存在onlineDark，则暗色模式使用dark。</p>"
            ]
        },
        {
            "id": 6,
            "label": "字体配置",
            "title": "字体配置",
            "content": [
                "<pre data-lang=\"CODE\"><code>JSON\n&quot;font&quot;: {\n    &quot;name&quot;: &quot;&quot;,             // 字体名称\n    &quot;location&quot;: &quot;&quot;,         // 字体本地相对路径\n    &quot;specialStyle&quot;: {       // 其他定义（选填）\n        &quot;font-weight&quot;: &quot;&quot;,    // 字体粗细\n        &quot;font-size&quot;: &quot;&quot;        // 字体大小\n    }\n},</code></pre>",
                "<p>注：</p>",
                "<p>字体粗细留空默认400。</p>",
                "<p>字体大小单位为em，即倍数。留空默认1em。</p>",
                "<p>字体暂不提供online。</p>"
            ]
        },
        {
            "id": 7,
            "label": "壁纸配置",
            "title": "壁纸配置",
            "content": [
                "<pre data-lang=\"CODE\"><code>JSON\n&quot;wallpaper&quot;: {\n    &quot;name&quot;: &quot;&quot;,             // 壁纸名称\n    &quot;location&quot;: &quot;&quot;,         // 壁纸本地相对路径\n    &quot;specialStyle&quot;: {       // 其他定义（选填）\n        &quot;online&quot;: &quot;&quot;,       // 在线壁纸云端路径\n        &quot;wallpaperFill&quot;:    // 是否填充壁纸（true/false）\n    }\n},</code></pre>",
                "<p>注：</p>",
                "<p>wallpaperFill 对应设置页壁纸面板&quot;填满&quot;开关，请填写true（开）false（关）。留空则遵循用户设定。建议打开（不想被用户骂的话）。</p>"
            ]
        },
        {
            "id": 8,
            "label": "配色方案",
            "title": "配色方案",
            "content": [
                "<pre data-lang=\"CODE\"><code>JSON\n&quot;color&quot;: {\n    &quot;name&quot;: &quot;&quot;,             // 配色方案名称\n    &quot;specialStyle&quot;: {       // 其他定义（选填）\n        &quot;colorGroup&quot;: &quot;&quot;,     // 配色方案组（cjs、add）\n        &quot;colorScheme&quot;: &quot;&quot;     // 配色方案\n    }\n},</code></pre>",
                "<ol><li>引用内置配色colorGroup: &quot;cjs&quot; ：直接引用系统内置的配色方案：</li></ol>",
                "<p>colorGroup: &quot;cjs&quot; — 表示使用 color.js 中预定义的配色方案</p>",
                "<p>colorScheme — 配色方案的 key，从内置方案中选一个</p>",
                "<p>内置方案都定义在 color.js 的 COLOR_SCHEME_CONFIGS 中：</p>",
                "<table><thead><tr><th>colorScheme 值</th><th>名称</th><th>主色</th></tr></thead><tbody><tr><td>green</td><td>林绿色</td><td>#00AE90</td></tr><tr><td>blue</td><td>经典蓝</td><td>#1a73e8</td></tr><tr><td>black-white</td><td>黑白色</td><td>#000000</td></tr><tr><td>tianyi-blue</td><td>天依蓝</td><td>#66ccff</td></tr><tr><td>vibrant-red</td><td>活力红</td><td>#FF0000</td></tr><tr><td>classic-gold</td><td>典藏金</td><td>#B46300</td></tr><tr><td>isolation</td><td>隔离色</td><td>#FFD700</td></tr><tr><td>earth</td><td>地球色</td><td>#1e88a8</td></tr><tr><td>custom</td><td>自定义</td><td>—</td></tr></tbody></table>",
                "<ol><li>主题自带完整配色colorGroup: &quot;add&quot; ：自带一套完整的配色配置，不依赖内置方案：</li></ol>",
                "<p>colorGroup: &quot;add&quot; — 表示主题自带完整配色</p>",
                "<p>colorScheme — 直接放完整的配色配置对象（字段见下方说明）</p>",
                "<p>如果使用 colorGroup: &quot;add&quot; ， colorScheme 对象中可以包含以下字段：</p>",
                "<table><thead><tr><th>字段</th><th>类型</th><th>说明</th></tr></thead><tbody><tr><td>accent</td><td>string</td><td>主色（亮色模式）</td></tr><tr><td>accentRgb</td><td>string</td><td>主色 RGB 格式（如 &quot;255, 102, 0&quot; ），用于 rgba 透明度</td></tr><tr><td>accentDark</td><td>string</td><td>主色（暗色模式）</td></tr><tr><td>accentDarkRgb</td><td>string</td><td>暗色模式主色 RGB</td></tr><tr><td>accentHover</td><td>string</td><td>悬停态颜色</td></tr><tr><td>accentActive</td><td>string</td><td>激活/按下态颜色</td></tr><tr><td>gradient</td><td>string</td><td>可选，渐变色（亮色），如 linear-gradient(135deg, #xxx, #yyy)</td></tr><tr><td>gradientDark</td><td>string</td><td>可选，渐变色（暗色）</td></tr><tr><td>contextMenuHover</td><td>string</td><td>右键菜单悬停背景色</td></tr><tr><td>contextMenuHoverDark</td><td>string</td><td>暗色模式右键菜单悬停背景色</td></tr><tr><td>contextMenuTextColor</td><td>string</td><td>右键菜单文字色</td></tr><tr><td>contextMenuTextColorDark</td><td>string</td><td>暗色模式右键菜单文字色</td></tr><tr><td>sidebarIcon</td><td>string</td><td>侧边栏图标颜色</td></tr><tr><td>notificationBg</td><td>string</td><td>通知背景色（带透明度）</td></tr><tr><td>notificationBgDark</td><td>string</td><td>暗色模式通知背景色</td></tr><tr><td>notificationText</td><td>string</td><td>通知文字颜色</td></tr><tr><td>notificationTextDark</td><td>string</td><td>暗色模式通知文字颜色</td></tr><tr><td>notificationBorder</td><td>string</td><td>通知边框颜色</td></tr><tr><td>notificationBorderDark</td><td>string</td><td>暗色模式通知边框颜色</td></tr><tr><td>infoClass</td><td>string</td><td>信息面板样式类名（default / google / apple / tianyi-blue / vibrant-red / classic-gold / isolation / earth / custom）</td></tr><tr><td>particleHueMin</td><td>number</td><td>粒子效果最小色相（0-360）</td></tr><tr><td>particleHueRange</td><td>number</td><td>粒子色相范围</td></tr><tr><td>particleSaturation</td><td>number</td><td>粒子饱和度（0-100）</td></tr><tr><td>glowOrbs</td><td>string[]</td><td>光晕球颜色数组（4 个，带透明度）</td></tr></tbody></table>"
            ]
        },
        {
            "id": 9,
            "label": "额外CSS",
            "title": "额外CSS",
            "content": [
                "<pre data-lang=\"CODE\"><code>JSON\n&quot;more&quot;: true,        // 额外CSS（true/false）\n&quot;moreStyle&quot;: {       // 额外CSS样式（当more为true时）\n    &quot;specialStyle&quot;: {\n        &quot;选择器&quot;: &quot;CSS 规则&quot;\n    }\n}</code></pre>",
                "<p>注：</p>",
                "<ul><li>在使用 <code>moreStyle</code> 自定义 CSS 时，请确保您有必要的 CSS 知识，且已熟悉 OOOInterface CSS 内容和规范。</li><li><code>moreStyle</code> 通过 <code>&lt;style id=&quot;theme-more-style&quot;&gt;</code> 注入主页面 <code>&lt;head&gt;</code>，在主页面加载的 <code>styles.css</code>、<code>widget-panel.css</code>、<code>dynamic-blur.css</code>、<code>info.css</code> 之后生效。它不会注入 Chrome 侧边栏面板（<code>sidepanel.html</code>）。</li><li>要覆盖高级视觉效果下的样式，请使用与 <code>body.dynamic-blur</code> / <code>body.enhanced-display</code> 同等优先级的规则，或使用 <code>!important</code>。</li><li><code>specialStyle</code> 的值可以是字符串（单条或多条 CSS 声明），也可以是字符串数组（逐条声明拼接）；选择器支持普通 CSS 选择器，建议使用稳定类名与状态类，不要依赖易变的 DOM 层级。</li></ul>",
                "<p>moreStyle 编写实例：</p>",
                "<p>注意到 style.css 中</p>",
                "<pre data-lang=\"CODE\"><code>CSS\n.search-container {\n    position: relative;\n    z-index: 1;\n    display: flex;\n    align-items: center;\n    border: 1px solid var(--border-color);\n    border-radius: var(--border-radius);            /* 圆角 */\n    background: #F1F3F4;\n    transition: border-color 0.2s ease,\n                box-shadow 0.2s ease,\n                background 0.3s cubic-bezier(0.4, 0, 0.2, 1),\n                backdrop-filter 0.3s cubic-bezier(0.4, 0, 0.2, 1);\n    padding: 0 16px;\n    height: 48px;\n    width: 100%;\n    max-width: 560px;\n    margin: 0 auto;\n    box-sizing: border-box;\n}</code></pre>",
                "<p>那么我们便可 moreStyle 中添加自定义 CSS 代码将圆角更改为定值 50px 。</p>",
                "<pre data-lang=\"CODE\"><code>JSON\n&quot;moreStyle&quot;: {\n    &quot;specialStyle&quot;: {\n        &quot;.search-container&quot;: &quot;border-radius: 50px !important;&quot;\n    }\n}</code></pre>"
            ]
        },
        {
            "id": 10,
            "label": "新版控件适配",
            "title": "新版控件适配",
            "content": [
                "<p>自 LTS 5.4（版本 35）起，主页面新增了时间墙、信息流、小组件、聚焦搜索、<code>/</code> 指令、快速访问侧边栏、OCP 播控等控件。主题仍然通过 <code>logo</code> / <code>font</code> / <code>wallpaper</code> / <code>color</code> / <code>moreStyle</code> 接入，无需新增字段；但设计配色与额外 CSS 时必须覆盖这些新控件。</p>",
                "<h3>配色自动覆盖</h3>",
                "<ul><li>使用 <code>colorGroup: &quot;cjs&quot;</code> 引用内置配色（含新增的 <code>earth</code> 地球色）时，所有新控件会自动跟随内置配色变量，无需额外处理。</li><li>使用 <code>colorGroup: &quot;add&quot;</code> 自定义完整配色时，请完整填写「配色方案」表中的字段（尤其是 <code>accent</code> / <code>accentRgb</code> / <code>accentDark</code> / <code>accentDarkRgb</code> / <code>gradient</code> / <code>gradientDark</code>、<code>contextMenuHover</code> / <code>contextMenuTextColor</code>、<code>sidebarIcon</code>、<code>notification*</code>、<code>particle*</code>、<code>glowOrbs</code>）；缺少字段会导致新控件（通知、右键菜单、侧边栏图标、粒子与光晕、聚焦搜索、时间墙、信息流等）配色异常。</li><li>新控件主要使用的 CSS 变量包括：<code>--primary-color</code>、<code>--scheme-accent</code>、<code>--scheme-accent-rgb</code>、<code>--scheme-accent-hover</code>、<code>--scheme-accent-active</code>、<code>--scheme-gradient</code>、<code>--surface-color</code>、<code>--surface-color-rgb</code>、<code>--text-color</code>、<code>--text-secondary</code>、<code>--border-color</code>、<code>--focus-search-surface</code>、<code>--feed-accent</code>、<code>--sidebar-icon-bg</code> 等；可在 <code>moreStyle</code> 中通过 <code>body[style]</code> 或直接覆盖这些变量统一换肤。</li></ul>",
                "<h3>新版控件与常用选择器</h3>",
                "<table><thead><tr><th>控件 / 区域</th><th>常用选择器（主页面）</th></tr></thead><tbody><tr><td>页面状态类</td><td><code>body.dynamic-blur</code>、<code>body.enhanced-display</code>、<code>body.scrolled</code>、<code>body.homepage-wallpaper</code>、<code>body.time-wall-mode</code>、<code>body.clock-blur</code>、<code>body.feed-mode</code>、<code>body.focus-search-active</code>、<code>body.sidebar-visible</code>、<code>body.sidebar-fixed</code>、<code>body.widget-panel-open</code>、<code>body.color-scheme-*</code></td></tr><tr><td>搜索与 <code>/</code> 指令</td><td><code>.search-section</code>、<code>.search-container</code>、<code>.search-input</code>、<code>.search-icon</code>、<code>.search-clear-btn</code>、<code>.search-mode-chip</code>、<code>.search-history-container</code>、<code>.search-history-item</code>、<code>.search-command-container</code>、<code>.search-command-item</code>、<code>.search-command-icon</code>、<code>.focus-search-backdrop</code></td></tr><tr><td>状态栏 / 时间墙</td><td><code>.status-bar</code>、<code>.status-bar-date</code>、<code>.status-bar-time</code>、<code>#status-bar-blur</code>、<code>.wallpaper-format-corner</code>、<code>.wallpaper-format-corner-badge</code></td></tr><tr><td>信息流</td><td><code>.feed-view</code>、<code>.feed-shell</code>、<code>.feed-header</code>、<code>.feed-title</code>、<code>.feed-subtitle</code>、<code>.feed-tabs</code>、<code>.feed-tab</code>、<code>.feed-scroll</code>、<code>.feed-list</code>、<code>.feed-card</code>、<code>.feed-card-title</code>、<code>.feed-card-desc</code>、<code>.feed-card-cover</code>、<code>.feed-card-source</code>、<code>.feed-card-time</code></td></tr><tr><td>小组件（<code>widget-panel.css</code>）</td><td><code>.widget-panel</code>、<code>.widget-panel-trigger</code>、<code>.widget-panel-container</code>、<code>.widget-panel-grid</code>、<code>.widget-card</code>、<code>.widget-card.square</code> / <code>.rectangle</code> / <code>.super</code>、<code>.widget-clock</code>、<code>.widget-calendar</code>、<code>.widget-weather</code>、<code>.widget-tasks</code>、<code>.widget-ai</code>、<code>.widget-email</code>、<code>.widget-upgrade</code> 及内部 <code>.widget-*</code> 元素</td></tr><tr><td>快速访问与侧边栏</td><td><code>.quick-access-links</code>、<code>.quick-access-btn</code>、<code>.quick-access-sidebar</code>、<code>.quick-access-sidebar-trigger</code>、<code>.quick-access-sidebar-container</code>、<code>.quick-access-sidebar-links</code>、<code>.quick-access-sidebar-link</code>、<code>.quick-access-sidebar-add-btn</code></td></tr><tr><td>引擎与右键菜单</td><td><code>.engine-buttons</code>、<code>.engine-btn</code>、<code>.context-menu</code>、<code>.context-menu-grid</code>、<code>.context-menu-grid.compact</code>、<code>.context-menu-grid.minimal</code>、<code>.context-menu-item</code>、<code>.context-menu-text</code></td></tr><tr><td>设置与主题面板</td><td><code>#settings-modal</code>、<code>.modal-content</code>、<code>.modal-body</code>、<code>.settings-menu-container</code>、<code>.settings-right-panel</code>、<code>.right-panel-upper</code>、<code>.right-panel-lower</code>、<code>.select-selected</code>、<code>.select-item</code>、<code>.switch</code>、<code>.slider</code>、<code>.settings-menu-confirm-primary</code>、<code>.theme-menu-option</code>、<code>.theme-drop-overlay</code>、<code>.custom-theme-delete-btn</code></td></tr><tr><td>底部铭牌与 OCP 播控</td><td><code>.ooo-badge</code>、<code>.ooo-badge.badge-audio-playing</code>、<code>.ocp-player-popover</code>、<code>.ocp-player-card</code>、<code>.ocp-player-cover</code>、<code>.ocp-player-meta</code>、<code>.ocp-player-title</code>、<code>.ocp-player-artist</code>、<code>.ocp-play-btn</code>、<code>.ocp-eq</code></td></tr><tr><td>壁纸系列与导入</td><td><code>.wallpaper-import-selector</code>、<code>.wallpaper-import-selector-option</code>、<code>.series-preview-overlay</code>、<code>.series-preview-panel</code>、<code>.series-preview-grid</code>、<code>.series-preview-item</code>、<code>.series-preview-import-btn</code></td></tr></tbody></table>",
                "<h3>边界与注意事项</h3>",
                "<ul><li><code>moreStyle</code> 只作用于主页面（新标签页）。Chrome 侧边栏面板是独立页面，使用 <code>sidepanel.css</code>，不会获得 <code>theme-more-style</code>；主题的配色、字体、Logo、壁纸设置会通过设置同步到侧边栏，但针对 <code>.qa-*</code> / 侧边栏布局的自定义 CSS 不会生效。</li><li>新版控件包含大量状态类与动画类（<code>.show</code>、<code>.visible</code>、<code>.hiding</code>、<code>.active</code>、<code>.open</code>、<code>.scrolled</code> 等），请同时检查亮色 / 暗色、普通 / 高级视觉效果、滚动前后（<code>body.scrolled</code>）以及移动端窄屏。</li><li>改变 <code>moreStyle</code> 时不要把 OOOInterface 源代码的 CSS 直接改掉；只应写入主题文件的 <code>moreStyle.specialStyle</code>。</li><li>若主题只做基础换色，推荐使用 <code>colorGroup: &quot;cjs&quot;</code> 并引用内置配色，让新控件自动适配。</li></ul>"
            ]
        },
        {
            "id": 11,
            "label": "人工智能开发方案",
            "title": "人工智能开发方案",
            "content": [
                "<p>想要打造专属主题，却苦于技术门槛无从下手？OOOInterface 为您提供了一套基于人工智能辅助创作的解决方案——借助官方资源与 AI 工具，即可轻松完成主题开发。</p>",
                "<p>开始之前，请准备以下环境与文件：</p>",
                "<ul><li>一台已安装 AI Agent 开发工具的电脑</li><li>完整的 OOOInterface 安装包</li><li>官方资源中的 Markdown 开发文档</li><li>主题 JSON 配置文件</li></ul>",
                "<p>首先，创建一个新的工作文件夹，将 OOOInterface 完整安装包与 Markdown 开发文档放入其中。随后，从官方资源页复制格式示例 JSON，粘贴至您的主题 JSON 文件内。</p>",
                "<p>文件准备就绪后，打开 AI Agent 工具。市面上有多款提供免费额度的 AI 工具可供选择：如 Opencode（推荐）、VS Code（免费额度有限）、TRAE（免费用户要排队，热门模型排队时间较长）。注意：强烈不建议使用网页版，其上下文窗口有限，代码生成能力较弱，且测试调试体验不佳。</p>",
                "<p>OOOInterface 建议按以下四个步骤完成主题开发：</p>",
                "<ol><li>第一步：让 AI 阅读开发文档——切换至工具的聊天/计划模式，输入指令：<code>看一下 Markdown 开发文档</code>。</li><li>第二步：提出基本要求——保持聊天/计划模式不变，输入指令：<code>我想要制作一个主题</code>，并告知 AI 您期望的风格、类型、设计红线，以及图片与字体资源的 URL 链接；若暂未确定视觉资源，可先回复「先用默认的」。</li><li>第三步：构建主题基础内容——确认 AI 生成的执行计划无误后，切换至创作模式开始执行任务。</li><li>第四步（可选）：深度定制——切换至聊天/计划模式，输入指令：<code>根据开发文档 More 开发方案，并阅读 OOOInterface 项目，对主题样式进行深度定制</code>，确认计划无误后切换至创作模式执行。</li></ol>",
                "<p>重要提示：务必确保 AI 修改的是您的主题 JSON 文件，而非 OOOInterface 的 CSS 源代码。若发现 AI 修改了 CSS 代码，请立即撤销该次更改。</p>",
                "<p>执行完成后，将主题导入 OOOInterface 进行测试。若您的 AI 工具支持本地预览（localhost），也可让 AI 协助完成效果检查。如遇到无法解决的问题，欢迎联系 &lt;wyjcrtu@proton.me&gt;。</p>"
            ]
        },
        {
            "id": 12,
            "label": "测试方式",
            "title": "测试方式",
            "content": [
                "<p>OOOInterface 29 测试版现已发布，您可以在测试版中测试您的主题。</p>",
                "<p>为确保稳定，建议：</p>",
                "<ul><li>测试时使用「开发者方案」导入，随后通过多次重置验证效果。</li><li>若无法确保自己精通 CSS，请不要乱改 <code>more</code> 在 OOOInterface 的 CSS 上拉屎，这会影响您自身使用体验。</li><li>自己写配色，请一定要检查深浅色、高级视觉效果、时间墙、信息流、小组件与侧边栏等新增控件下的显示效果。若发现有逻辑错误，请第一时间联系 &lt;wyjcrtu@proton.me&gt;。</li></ul>",
                "<p>为更棒的 OOOInterface 预备好！</p>"
            ]
        }
    ]
};
