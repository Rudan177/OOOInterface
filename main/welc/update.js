/**
 * 欢迎页面的核心文字内容配置。
 * 主欢迎页仅展示 LTS 5.4（版本 35）的更新内容，全部更新页面展示 LTS 5.3（版本 30）之后的完整更新记录。
 */
var WELC_CONTENT = {
    // 闪屏
    splashTitle: 'OOOInterface',
    splashHint: '空间或点击来继续',

    // 主页面
    heroTagline: '欢 迎 使 用',
    cardHeader: '更新日志',

    // 更新日志章节（仅 LTS 5.4:35 的更新内容）
    changelog: [
        {
            header: '新增功能',
            items: [
                '新增全新时间墙功能',
                '增强高级视觉效果',
                '新增 OOOMCP接入'
            ]
        },
        {
            header: '体验优化',
            items: [
                '优化用户数据存储体验',
                '修复了一些已知问题'
            ]
        }
    ],

    // 全部更新入口
    fullUpdateLink: '点击查看 LTS 5.4 的全部更新',
    fullUpdateHref: 'full-update.html',

    // 全部更新页面
    fullPage: {
        title: 'LTS 5.4 全部更新',
        subtitle: '从 LTS 5.3（版本 30）之后到 LTS 5.4（版本 35）的全部更新内容',
        cardHeader: '全部更新',
        backBtn: '返回欢迎页',
        finishBtn: '开始使用'
    },

    // 按钮文字
    nextBtn: '下一个',
    finishBtn: '开始使用',

    // 页脚
    footer: '© 2026 ByRUDAN'
};

// LTS 5.3（版本 30）之后的全部版本更新内容，按版本顺序完整收录。
var FULL_UPDATES = [
    {
        version: '5.3:30.1',
        title: '提供最新补丁',
        sections: [
            {
                heading: '体验优化',
                items: [
                    '信息接口优化',
                    '关于页面开发者信息更新'
                ]
            },
            {
                heading: '安全补丁',
                items: [
                    '融入OOOInterface 9月安全补丁更新'
                ]
            }
        ]
    },
    {
        version: '5.3:30.2',
        title: '体验优化',
        sections: [
            {
                heading: '体验优化',
                items: [
                    '优化显示效果'
                ]
            }
        ]
    },
    {
        version: '5.3:30.3',
        title: '提供最新补丁',
        sections: [
            {
                heading: '体验优化',
                items: [
                    '修复了一些已知问题'
                ]
            },
            {
                heading: '安全补丁',
                items: [
                    '融入OOOInterface10月安全补丁更新',
                    '提供新版架构更新兼容'
                ]
            }
        ]
    },
    {
        version: '5.3:30.4',
        title: '提供最新补丁',
        sections: [
            {
                heading: '体验优化',
                items: [
                    '修复了一些已知问题'
                ]
            },
            {
                heading: '安全补丁',
                items: [
                    '融入OOOInterface11月安全补丁更新'
                ]
            }
        ]
    },
    {
        version: '5.3:31',
        title: '版本更新',
        sections: [
            {
                heading: '新增功能',
                items: [
                    '支持接入升级工具',
                    '新增全新小组件功能',
                    '新增固定侧边栏功能',
                    '新增 / 指令功能',
                    '新增翻译快速翻译功能',
                    '新增简洁视觉效果功能',
                    '新增隐藏底部铭牌功能',
                    '新增键盘Tab呼出快捷轮盘功能'
                ]
            },
            {
                heading: '体验优化',
                items: [
                    '修改主页面基本图标（从Google更改为OOOInterface图标）',
                    '优化主页面的布局和显示效果',
                    '优化低性能设备体验',
                    '优化高级视觉效果动画效果',
                    '修复了一些已知问题'
                ]
            }
        ]
    },
    {
        version: '5.3:31.1',
        title: '提供最新补丁',
        sections: [
            {
                heading: '安全补丁',
                items: [
                    '融入OOOInterface 9月安全补丁更新'
                ]
            }
        ]
    },
    {
        version: '5.3:31.2',
        title: '体验优化',
        sections: [
            {
                heading: '体验优化',
                items: [
                    '修复了一些已知问题'
                ]
            }
        ]
    },
    {
        version: '5.3:32',
        title: '版本更新',
        sections: [
            {
                heading: '新增功能',
                items: [
                    '新增全新热搜词功能（该功能需在手动开启且输入字符大于4时触发）',
                    '新增底部名牌功能设置项',
                    '新增音频播放功能',
                    '新增OCP播控：开始播放OCP后，悬停底部铭牌即可呼出媒体播控（需在设置中开启）',
                    '新增全新配色：地球色'
                ]
            },
            {
                heading: '体验优化',
                items: [
                    '融入OOOInterface 9月安全补丁更新',
                    '优化设置页面显示效果',
                    '优化部分配色显示效果',
                    '修复了一些已知问题'
                ]
            }
        ]
    },
    {
        version: '5.3:32.1',
        title: '提供最新补丁',
        sections: [
            {
                heading: '体验优化',
                items: [
                    '修复了一些已知问题'
                ]
            },
            {
                heading: '安全补丁',
                items: [
                    '融入OOOInterface10月安全补丁更新',
                    '提供新版架构更新兼容'
                ]
            }
        ]
    },
    {
        version: '5.3:33',
        title: '版本更新',
        sections: [
            {
                heading: '新增功能',
                items: [
                    '新增全新侧边栏功能',
                    '新增非插件加载下必应壁纸加载',
                    '新增暗色压暗壁纸功能',
                    '新增HDR壁纸和LIVE动图壁纸支持'
                ]
            },
            {
                heading: '体验优化',
                items: [
                    '重构底层结构，提升性能和稳定性',
                    '重构页面加载逻辑，大幅提升性能',
                    '优化设置页面拖动效果',
                    '优化设置页面右侧面板子页面的展开与返回动画',
                    '重构设置页逻辑',
                    '精简设置页面冗余描述文案',
                    '侧边栏面板各区块加入进场动画',
                    '快捷键可关闭侧边栏（Alt+O 开/关切换）',
                    '修复了一些已知问题'
                ]
            }
        ]
    },
    {
        version: '5.3:33.1',
        title: '提供最新补丁',
        sections: [
            {
                heading: '体验优化',
                items: [
                    '修复了一些已知问题'
                ]
            },
            {
                heading: '安全补丁',
                items: [
                    '融入OOOInterface11月安全补丁更新'
                ]
            }
        ]
    },
    {
        version: '5.3:34',
        title: '版本更新',
        sections: [
            {
                heading: '新增功能',
                items: [
                    '新增全新聚焦搜索功能',
                    '新增全新快捷添加快速访问链接功能',
                    '新增全新网络滚动更新功能'
                ]
            },
            {
                heading: '体验优化',
                items: [
                    '优化壁纸模式进退体验',
                    '修复了一些已知问题'
                ]
            }
        ]
    },
    {
        version: '5.4:35',
        title: '版本更新',
        sections: [
            {
                heading: '新增功能',
                items: [
                    '新增全新时间墙功能',
                    '增强高级视觉效果',
                    '新增 OOOMCP接入'
                ]
            },
            {
                heading: '体验优化',
                items: [
                    '修复了一些已知问题'
                ]
            }
        ]
    },
    {
        version: '5.4:35.1',
        title: '体验优化',
        sections: [
            {
                heading: '体验优化',
                items: [
                    '优化用户数据存储体验'
                ]
            }
        ]
    }
];
