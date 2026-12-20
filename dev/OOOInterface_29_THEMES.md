# 主题文档编写规范

**OOOInterface 29 主题系统开发指南**

## 基本介绍

OOOInterface Themes 是 OOOInterface 29 推出的全新主题系统。Themes 允许用户自定义 OOOInterface 的外观。基础的，有 LOGO、字体、壁纸、主题色；此外，还支持高级内容自定义————开发者可以完全自定义主页面样式中任何定义项的内容。

自 LTS 5.4（版本 35）起，主页面新增了时间墙、信息流、小组件、聚焦搜索、`/` 指令、快速访问侧边栏、OCP 播控等大量控件。主题文件字段仍保持 `logo` / `font` / `wallpaper` / `color` / `moreStyle` 五部分，不需要新增字段；但设计配色与额外 CSS 时需要同时适配这些新控件，见「新版控件适配」章节。

OOOInterface 认为，仅仅由极少量开发者设计的主题无法满足所有用户的需求，因此 OOOInterface 决定开放主题系统，允许开发者设计自己的主题。后续，OOOInterface 还将不断完善主题开发者的开发体验，提供更加便捷的开发体验。

### 适用人群


主题设计师

前端开发者

自定义主题爱好者

### 前置基础


基础 JSON 知识

基础 JavaScript 知识

基础 CSS 知识（非必要）

### 适配版本

OOOInterface 29.0 或更高版本；新版控件（时间墙、信息流、小组件、侧边栏、聚焦搜索等）建议在 OOOInterface LTS 5.4（版本 35）或更高版本测试与发布。


## 官方资源

OOOInterface 为主题主题设计师提供丰富的官方资源。

### 基础资源

- **开发文档（提供给人工智能）**：[点击此处下载](OOOInterface_29_THEMES.md)
- **完整代码结构（复制格式化成 JSON 发送给人工智能）**：

```JSON
{
    "info": {
        "name": "",
        "designer": "",
        "version": ""
    },
    "details": {
        "logo": {},
        "font": {},
        "wallpaper": {},
        "color": {},
        "more": false
    }
}
```

### Logo 资源


林绿色（默认）

```
url
https://rudan177.github.io/OOOInterface/images/dll.png
```


黑白色

```
url
https://rudan177.github.io/OOOInterface/images/logo/blk.png
```


天依蓝

```
url
https://rudan177.github.io/OOOInterface/images/logo/tyb.png
```


活力红

```
url
https://rudan177.github.io/OOOInterface/images/logo/red.png
```


典藏金

```
url
https://rudan177.github.io/OOOInterface/images/logo/gld.png
```


爱上雷神

```
url
https://rudan177.github.io/OOOInterface/images/logo/iso.png
```

### 壁纸资源


原神丝柯克壁纸（默认）

```
url
https://rudan177.github.io/OOOInterface/images/back.png
```


人民的CEO壁纸（经典）

```
url
https://rudan177.github.io/OOOInterface/images/wallpaper/classic.png
```


无尽蓝专辑封面

```
url
https://rudan177.github.io/OOOInterface/images/wallpaper/tyb.jpg
```

OOOInterface 将持续为主题设计师提供丰富多彩的官方设计资源。


## 原理概述

OOOInterface Themes 基于 JSON 配置文件，但为保证添加主题的稳定体验，将以 JavaScript 格式保存。将 Themes 导入 OOOInterface 有两种方案：


开发者方案：将完成编译的主题文件添加至 OOOInterface 的 Themes 目录下，遂手动编辑 themes.json 。该方案有利于主题长期存在而不受浏览器更换影响。该方案仅支持 JavaScript 格式。

标准方案：将编译完成的主题文件添加/拖入 OOOInterface 设置页主题选择面板。该方案支持 JavaScript 和 JSON 双格式。

Themes 的核心加载逻辑在 `ThemeMixin.js` 中。`applyTheme(themeKey)` 是主题应用的核心函数，它读取主题文件中的元数据并将其应用到 OOOInterface 中。

除了基本的主题应用，为保证 Themes 逻辑通畅，还包含以下逻辑：

- `this.themeOverrides` 对象用于存储当前主题对 logo / font / wallpaper 的专用配置，与用户普通设置区分开，确保主题切换时能正确应用和清理。
- `checkThemeConsistency()`：当用户手动修改字体、Logo、壁纸或配色中的任一项，且新值与当前主题定义不一致时，不再直接关闭整套主题，而是通过 `settings.themeAspects` 将对应方面标记为 `false`。其他仍由主题接管的方面继续生效，主题下拉会显示「自定义主题」/「手动配置」；重新应用主题可恢复全部方面的接管。
- `handleThemeUpload()` 支持用户导入自定义主题文件，兼容 JSON 和 JS 两种格式，导入后存入 `settings.customThemes` 持久化保存；已导入的自定义主题可在主题菜单中删除。
- `moreStyle` 会在主页面 `<head>` 中动态创建 `<style id="theme-more-style">`，把 `moreStyle.specialStyle` 中的选择器与规则写入；切换主题或关闭主题时会移除旧样式。


## 文件结构

主题文件的基本结构如下：

```
JSON
{
    "info": {                 // 主题元信息
        "name": "",           // 主题名称
        "designer": "",       // 设计师
        "version": ""         // 版本号
    },
    "details": {              // 主题具体配置
        "logo": { ... },      // Logo 配置
        "font": { ... },      // 字体配置
        "wallpaper": { ... }, // 壁纸配置
        "color": { ... },     // 配色方案
        "more": false         // 是否有额外自定义 CSS
    }
}
```

接下来将详细介绍各字段的详细内容。


## 主题元信息

主题原信息皆为字符串，因此可以畅所欲言。但如若您希望未来您的主题能够收录入 OOOInterface 主题库，您需要遵守以下规范：


name、designer：10字符以内，不限制语言，禁止使用非文本字符，尤其禁止使用emoji表情。

version：请严格按照 BRD 版本号规范。


BRD 版本号规范：x.y(.z):a。

x：主版本号，y：次版本号，z：修订版本号（可选），a：发布次号（>10时十位填0）。

例：1.0:01，1.0.1:02，2.0:03。


## Logo 配置

```
JSON
"logo": {
    "name": "",             // Logo 名称
    "location": "",         // Logo 本地相对路径
    "specialStyle": {       // 其他定义（选填）
        "dark": "",         // 暗色 Logo 本地相对路径
        "online": "",       // 在线 Logo 云端路径
        "onlineDark": "",   // 在线 Logo 暗色 Logo 云端路径
        "width": "",        // Logo 宽度（如不填则等同于高度，两者都不填默认120px）
        "height": ""        // Logo 高度（如不填则等同于宽度）
    }
},
```

注：


LOGO 会先加载本地 LOGO，随后检测云端连通性，并在云端 LOGO 加载完毕后显示云端 LOGO。

location 允许直接填写云端路径，无需本地相对路径。但如果同时存在本地和云端 LOGO，则location必须填写本地相对路径，云端链接填写在specialStyle中online。

若存在dark，但不存在onlineDark，则暗色模式使用dark。


## 字体配置

```
JSON
"font": {
    "name": "",             // 字体名称
    "location": "",         // 字体本地相对路径
    "specialStyle": {       // 其他定义（选填）
        "font-weight": "",    // 字体粗细
        "font-size": ""        // 字体大小
    }
},
```

注：


字体粗细留空默认400。

字体大小单位为em，即倍数。留空默认1em。

字体暂不提供online。


## 壁纸配置

```
JSON
"wallpaper": {
    "name": "",             // 壁纸名称
    "location": "",         // 壁纸本地相对路径
    "specialStyle": {       // 其他定义（选填）
        "online": "",       // 在线壁纸云端路径
        "wallpaperFill":    // 是否填充壁纸（true/false）
    }
},
```

注：


wallpaperFill 对应设置页壁纸面板"填满"开关，请填写true（开）false（关）。留空则遵循用户设定。建议打开（不想被用户骂的话）。


## 配色方案

```
JSON
"color": {
    "name": "",             // 配色方案名称
    "specialStyle": {       // 其他定义（选填）
        "colorGroup": "",     // 配色方案组（cjs、add）
        "colorScheme": ""     // 配色方案
    }
},
```

1. 引用内置配色colorGroup: "cjs" ：直接引用系统内置的配色方案：


colorGroup: "cjs" — 表示使用 color.js 中预定义的配色方案

colorScheme — 配色方案的 key，从内置方案中选一个

内置方案都定义在 color.js 的 COLOR_SCHEME_CONFIGS 中：

| colorScheme 值 | 名称 | 主色 |
|---|---|---|
| green | 林绿色 | #00AE90 |
| blue | 经典蓝 | #1a73e8 |
| black-white | 黑白色 | #000000 |
| tianyi-blue | 天依蓝 | #66ccff |
| vibrant-red | 活力红 | #FF0000 |
| classic-gold | 典藏金 | #B46300 |
| isolation | 隔离色 | #FFD700 |
| earth | 地球色 | #1e88a8 |
| custom | 自定义 | — |
2. 主题自带完整配色colorGroup: "add" ：自带一套完整的配色配置，不依赖内置方案：


colorGroup: "add" — 表示主题自带完整配色

colorScheme — 直接放完整的配色配置对象（字段见下方说明）

如果使用 colorGroup: "add" ， colorScheme 对象中可以包含以下字段：

| 字段 | 类型 | 说明 |
|---|---|---|
| accent | string | 主色（亮色模式） |
| accentRgb | string | 主色 RGB 格式（如 "255, 102, 0" ），用于 rgba 透明度 |
| accentDark | string | 主色（暗色模式） |
| accentDarkRgb | string | 暗色模式主色 RGB |
| accentHover | string | 悬停态颜色 |
| accentActive | string | 激活/按下态颜色 |
| gradient | string | 可选，渐变色（亮色），如 linear-gradient(135deg, #xxx, #yyy) |
| gradientDark | string | 可选，渐变色（暗色） |
| contextMenuHover | string | 右键菜单悬停背景色 |
| contextMenuHoverDark | string | 暗色模式右键菜单悬停背景色 |
| contextMenuTextColor | string | 右键菜单文字色 |
| contextMenuTextColorDark | string | 暗色模式右键菜单文字色 |
| sidebarIcon | string | 侧边栏图标颜色 |
| notificationBg | string | 通知背景色（带透明度） |
| notificationBgDark | string | 暗色模式通知背景色 |
| notificationText | string | 通知文字颜色 |
| notificationTextDark | string | 暗色模式通知文字颜色 |
| notificationBorder | string | 通知边框颜色 |
| notificationBorderDark | string | 暗色模式通知边框颜色 |
| infoClass | string | 信息面板样式类名（default / google / apple / tianyi-blue / vibrant-red / classic-gold / isolation / earth / custom） |
| particleHueMin | number | 粒子效果最小色相（0-360） |
| particleHueRange | number | 粒子色相范围 |
| particleSaturation | number | 粒子饱和度（0-100） |
| glowOrbs | string[] | 光晕球颜色数组（4 个，带透明度） |

## 额外CSS

```
JSON
"more": true,        // 额外CSS（true/false）
"moreStyle": {       // 额外CSS样式（当more为true时）
    "specialStyle": {
        "选择器": "CSS 规则"
    }
}
```

注：

- 在使用 `moreStyle` 自定义 CSS 时，请确保您有必要的 CSS 知识，且已熟悉 OOOInterface CSS 内容和规范。
- `moreStyle` 通过 `<style id="theme-more-style">` 注入主页面 `<head>`，在主页面加载的 `styles.css`、`widget-panel.css`、`dynamic-blur.css`、`info.css` 之后生效。它不会注入 Chrome 侧边栏面板（`sidepanel.html`）。
- 要覆盖高级视觉效果下的样式，请使用与 `body.dynamic-blur` / `body.enhanced-display` 同等优先级的规则，或使用 `!important`。
- `specialStyle` 的值可以是字符串（单条或多条 CSS 声明），也可以是字符串数组（逐条声明拼接）；选择器支持普通 CSS 选择器，建议使用稳定类名与状态类，不要依赖易变的 DOM 层级。

moreStyle 编写实例：


注意到 style.css 中

```
CSS
.search-container {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    border: 1px solid var(--border-color);
    border-radius: var(--border-radius);            /* 圆角 */
    background: #F1F3F4;
    transition: border-color 0.2s ease,
                box-shadow 0.2s ease,
                background 0.3s cubic-bezier(0.4, 0, 0.2, 1),
                backdrop-filter 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    padding: 0 16px;
    height: 48px;
    width: 100%;
    max-width: 560px;
    margin: 0 auto;
    box-sizing: border-box;
}
```

那么我们便可 moreStyle 中添加自定义 CSS 代码将圆角更改为定值 50px 。

```
JSON
"moreStyle": {
    "specialStyle": {
        ".search-container": "border-radius: 50px !important;"
    }
}
```


## 新版控件适配

自 LTS 5.4（版本 35）起，主页面新增了时间墙、信息流、小组件、聚焦搜索、`/` 指令、快速访问侧边栏、OCP 播控等控件。主题仍然通过 `logo` / `font` / `wallpaper` / `color` / `moreStyle` 接入，无需新增字段；但设计配色与额外 CSS 时必须覆盖这些新控件。

### 配色自动覆盖

- 使用 `colorGroup: "cjs"` 引用内置配色（含新增的 `earth` 地球色）时，所有新控件会自动跟随内置配色变量，无需额外处理。
- 使用 `colorGroup: "add"` 自定义完整配色时，请完整填写「配色方案」表中的字段（尤其是 `accent` / `accentRgb` / `accentDark` / `accentDarkRgb` / `gradient` / `gradientDark`、`contextMenuHover` / `contextMenuTextColor`、`sidebarIcon`、`notification*`、`particle*`、`glowOrbs`）；缺少字段会导致新控件（通知、右键菜单、侧边栏图标、粒子与光晕、聚焦搜索、时间墙、信息流等）配色异常。
- 新控件主要使用的 CSS 变量包括：`--primary-color`、`--scheme-accent`、`--scheme-accent-rgb`、`--scheme-accent-hover`、`--scheme-accent-active`、`--scheme-gradient`、`--surface-color`、`--surface-color-rgb`、`--text-color`、`--text-secondary`、`--border-color`、`--focus-search-surface`、`--feed-accent`、`--sidebar-icon-bg` 等；可在 `moreStyle` 中通过 `body[style]` 或直接覆盖这些变量统一换肤。

### 新版控件与常用选择器

| 控件 / 区域 | 常用选择器（主页面） |
|---|---|
| 页面状态类 | `body.dynamic-blur`、`body.enhanced-display`、`body.scrolled`、`body.homepage-wallpaper`、`body.time-wall-mode`、`body.clock-blur`、`body.feed-mode`、`body.focus-search-active`、`body.sidebar-visible`、`body.sidebar-fixed`、`body.widget-panel-open`、`body.color-scheme-*` |
| 搜索与 `/` 指令 | `.search-section`、`.search-container`、`.search-input`、`.search-icon`、`.search-clear-btn`、`.search-mode-chip`、`.search-history-container`、`.search-history-item`、`.search-command-container`、`.search-command-item`、`.search-command-icon`、`.focus-search-backdrop` |
| 状态栏 / 时间墙 | `.status-bar`、`.status-bar-date`、`.status-bar-time`、`#status-bar-blur`、`.wallpaper-format-corner`、`.wallpaper-format-corner-badge` |
| 信息流 | `.feed-view`、`.feed-shell`、`.feed-header`、`.feed-title`、`.feed-subtitle`、`.feed-tabs`、`.feed-tab`、`.feed-scroll`、`.feed-list`、`.feed-card`、`.feed-card-title`、`.feed-card-desc`、`.feed-card-cover`、`.feed-card-source`、`.feed-card-time` |
| 小组件（`widget-panel.css`） | `.widget-panel`、`.widget-panel-trigger`、`.widget-panel-container`、`.widget-panel-grid`、`.widget-card`、`.widget-card.square` / `.rectangle` / `.super`、`.widget-clock`、`.widget-calendar`、`.widget-weather`、`.widget-tasks`、`.widget-ai`、`.widget-email`、`.widget-upgrade` 及内部 `.widget-*` 元素 |
| 快速访问与侧边栏 | `.quick-access-links`、`.quick-access-btn`、`.quick-access-sidebar`、`.quick-access-sidebar-trigger`、`.quick-access-sidebar-container`、`.quick-access-sidebar-links`、`.quick-access-sidebar-link`、`.quick-access-sidebar-add-btn` |
| 引擎与右键菜单 | `.engine-buttons`、`.engine-btn`、`.context-menu`、`.context-menu-grid`、`.context-menu-grid.compact`、`.context-menu-grid.minimal`、`.context-menu-item`、`.context-menu-text` |
| 设置与主题面板 | `#settings-modal`、`.modal-content`、`.modal-body`、`.settings-menu-container`、`.settings-right-panel`、`.right-panel-upper`、`.right-panel-lower`、`.select-selected`、`.select-item`、`.switch`、`.slider`、`.settings-menu-confirm-primary`、`.theme-menu-option`、`.theme-drop-overlay`、`.custom-theme-delete-btn` |
| 底部铭牌与 OCP 播控 | `.ooo-badge`、`.ooo-badge.badge-audio-playing`、`.ocp-player-popover`、`.ocp-player-card`、`.ocp-player-cover`、`.ocp-player-meta`、`.ocp-player-title`、`.ocp-player-artist`、`.ocp-play-btn`、`.ocp-eq` |
| 壁纸系列与导入 | `.wallpaper-import-selector`、`.wallpaper-import-selector-option`、`.series-preview-overlay`、`.series-preview-panel`、`.series-preview-grid`、`.series-preview-item`、`.series-preview-import-btn` |

### 边界与注意事项

- `moreStyle` 只作用于主页面（新标签页）。Chrome 侧边栏面板是独立页面，使用 `sidepanel.css`，不会获得 `theme-more-style`；主题的配色、字体、Logo、壁纸设置会通过设置同步到侧边栏，但针对 `.qa-*` / 侧边栏布局的自定义 CSS 不会生效。
- 新版控件包含大量状态类与动画类（`.show`、`.visible`、`.hiding`、`.active`、`.open`、`.scrolled` 等），请同时检查亮色 / 暗色、普通 / 高级视觉效果、滚动前后（`body.scrolled`）以及移动端窄屏。
- 改变 `moreStyle` 时不要把 OOOInterface 源代码的 CSS 直接改掉；只应写入主题文件的 `moreStyle.specialStyle`。
- 若主题只做基础换色，推荐使用 `colorGroup: "cjs"` 并引用内置配色，让新控件自动适配。

## 人工智能开发方案

想要打造专属主题，却苦于技术门槛无从下手？OOOInterface 为您提供了一套基于人工智能辅助创作的解决方案——借助官方资源与 AI 工具，即可轻松完成主题开发。

开始之前，请准备以下环境与文件：

- 一台已安装 AI Agent 开发工具的电脑
- 完整的 OOOInterface 安装包
- 官方资源中的 Markdown 开发文档
- 主题 JSON 配置文件

首先，创建一个新的工作文件夹，将 OOOInterface 完整安装包与 Markdown 开发文档放入其中。随后，从官方资源页复制格式示例 JSON，粘贴至您的主题 JSON 文件内。

文件准备就绪后，打开 AI Agent 工具。市面上有多款提供免费额度的 AI 工具可供选择：如 Opencode（推荐）、VS Code（免费额度有限）、TRAE（免费用户要排队，热门模型排队时间较长）。注意：强烈不建议使用网页版，其上下文窗口有限，代码生成能力较弱，且测试调试体验不佳。

OOOInterface 建议按以下四个步骤完成主题开发：

1. 第一步：让 AI 阅读开发文档——切换至工具的聊天/计划模式，输入指令：`看一下 Markdown 开发文档`。
2. 第二步：提出基本要求——保持聊天/计划模式不变，输入指令：`我想要制作一个主题`，并告知 AI 您期望的风格、类型、设计红线，以及图片与字体资源的 URL 链接；若暂未确定视觉资源，可先回复「先用默认的」。
3. 第三步：构建主题基础内容——确认 AI 生成的执行计划无误后，切换至创作模式开始执行任务。
4. 第四步（可选）：深度定制——切换至聊天/计划模式，输入指令：`根据开发文档 More 开发方案，并阅读 OOOInterface 项目，对主题样式进行深度定制`，确认计划无误后切换至创作模式执行。

重要提示：务必确保 AI 修改的是您的主题 JSON 文件，而非 OOOInterface 的 CSS 源代码。若发现 AI 修改了 CSS 代码，请立即撤销该次更改。

执行完成后，将主题导入 OOOInterface 进行测试。若您的 AI 工具支持本地预览（localhost），也可让 AI 协助完成效果检查。如遇到无法解决的问题，欢迎联系 <wyjcrtu@proton.me>。

## 测试方式

 OOOInterface 29 测试版现已发布，您可以在测试版中测试您的主题。

为确保稳定，建议：


- 测试时使用「开发者方案」导入，随后通过多次重置验证效果。
- 若无法确保自己精通 CSS，请不要乱改 `more` 在 OOOInterface 的 CSS 上拉屎，这会影响您自身使用体验。
- 自己写配色，请一定要检查深浅色、高级视觉效果、时间墙、信息流、小组件与侧边栏等新增控件下的显示效果。若发现有逻辑错误，请第一时间联系 <wyjcrtu@proton.me>。

为更棒的 OOOInterface 预备好！


