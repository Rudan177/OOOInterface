/**
 * 信息流：在时间墙之上聚合热搜与资讯。
 * 支持内置平台、设置里的自定义 RSS 引用源、账户登录与个性化排序；
 * 每张卡片都会尝试使用接口配图或主题配图，离线时回退为渐变封面。
 */

import { attachSortableList } from '../sortable.js';
import { md5Hex } from '../md5.js';

// 来源顺序即标签顺序；每个来源保留一组双色渐变，用于封面艺术与激活态。
const FEED_SOURCE_DEFS = [
    { id: 'bing', name: '必应', icon: 'travel_explore', accent: '#0b7ec7', accent2: '#38bdf8', accentRgb: '11, 126, 199' },
    { id: 'google', name: 'Google', icon: 'public', accent: '#4285f4', accent2: '#34a853', accentRgb: '66, 133, 244' },
    { id: 'baidu', name: '百度', icon: 'search', accent: '#2932e1', accent2: '#6b5cff', accentRgb: '41, 50, 225' },
    { id: 'weibo', name: '微博', icon: 'tag', accent: '#e6162d', accent2: '#ff7a59', accentRgb: '230, 22, 45' },
    { id: 'xhs', name: '小红书', icon: 'auto_awesome', accent: '#ff2442', accent2: '#ff9a5c', accentRgb: '255, 36, 66' },
    { id: 'douyin', name: '抖音', icon: 'music_note', accent: '#fe2c55', accent2: '#25f4ee', accentRgb: '254, 44, 85' },
    { id: 'bilibili', name: 'B站', icon: 'smart_display', accent: '#00a1d6', accent2: '#fb7299', accentRgb: '0, 161, 214' },
    { id: 'toutiao', name: '今日头条', icon: 'feed', accent: '#f04142', accent2: '#ff7a45', accentRgb: '240, 65, 66' },
    { id: 'yahoo', name: '雅虎', icon: 'newspaper', accent: '#6001d2', accent2: '#d946ef', accentRgb: '96, 1, 210' },
    { id: 'sspai', name: '少数派', icon: 'article', accent: '#d71a1b', accent2: '#ff6b6b', accentRgb: '215, 26, 27' },
    { id: 'twitter', name: 'X', icon: 'public', accent: '#0f1419', accent2: '#536471', accentRgb: '15, 20, 25' },
    { id: 'youtube', name: 'YouTube', icon: 'smart_display', accent: '#ff0000', accent2: '#ff6b6b', accentRgb: '255, 0, 0' }
];

// 可登录并拉取账号内容的平台。抖音、小红书推荐接口有签名风控，
// 扩展内拿不到账号内容，因此不提供个性化入口。
const FEED_ACCOUNT_DEFS = [
    { id: 'weibo', name: '微博', icon: 'tag', url: 'https://weibo.com/', cookieUrl: 'https://weibo.com/', cookieName: 'SUB' },
    { id: 'bilibili', name: 'B站', icon: 'smart_display', url: 'https://www.bilibili.com/', cookieUrl: 'https://www.bilibili.com/', cookieName: 'SESSDATA' },
    { id: 'youtube', name: 'YouTube', icon: 'smart_display', url: 'https://www.youtube.com/', cookieUrl: 'https://www.youtube.com/', cookieName: 'SAPISID' },
    { id: 'twitter', name: 'X', icon: 'public', url: 'https://x.com/', cookieUrl: 'https://x.com/', cookieName: 'auth_token' }
];

const FEED_CACHE_TTL_MS = 5 * 60 * 1000;
const FEED_REFRESH_INTERVAL_MS = 10 * 60 * 1000;
const FEED_REQUEST_TIMEOUT_MS = 9000;
// X 网页端公开访客 Bearer，仅用于读取公开趋势，不涉及账号数据。
const TWITTER_BEARER = 'AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
const FEED_MAX_ITEMS = 30;
const FEED_IMAGE_WIDTH = 900;
const FEED_IMAGE_HEIGHT = 560;

// B 站 WBI 签名的字符重排表：img_key + sub_key 按此顺序取字符得到 mixin_key。
const BILI_MIXIN_KEY_TAB = [
    46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35,
    27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13,
    37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4,
    22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52
];

// YouTube InnerTube 的 Web 客户端配置；实际值会从 youtube.com 首页动态读取并缓存。
// 这里的常量只作为读取失败时的兜底，版本过旧会被接口拒绝。
const YOUTUBE_API_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';
const YOUTUBE_CLIENT_VERSION = '2.20261203.03.00';
// X 首页 For You 时间线的 GraphQL 操作 ID，X 会定期轮换，失效时走公开趋势回退。
const TWITTER_HOME_QUERY_ID = 'HJFjzBgCs16TqxewQOeLNg';
const TWITTER_HOME_FEATURES = {
    rweb_video_screen_enabled: false,
    profile_label_improvements_pcf_label_in_post_enabled: true,
    responsive_web_profile_redirect_enabled: false,
    rweb_tipjar_consumption_enabled: false,
    verified_phone_label_enabled: false,
    creator_subscriptions_tweet_preview_api_enabled: true,
    responsive_web_graphql_timeline_navigation_enabled: true,
    responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
    premium_content_api_read_enabled: false,
    communities_web_enable_tweet_community_results_fetch: true,
    c9s_tweet_anatomy_moderator_badge_enabled: true,
    articles_preview_enabled: true,
    responsive_web_edit_tweet_api_enabled: true,
    graphql_is_translatable_rweb_tweet_is_translatable_enabled: true,
    view_counts_everywhere_api_enabled: true,
    longform_notetweets_consumption_enabled: true,
    responsive_web_twitter_article_tweet_consumption_enabled: true,
    tweet_awards_web_tipping_enabled: false,
    content_disclosure_indicator_enabled: true,
    content_disclosure_ai_generated_indicator_enabled: true,
    freedom_of_speech_not_reach_fetch_enabled: true,
    standardized_nudges_misinfo: true,
    tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
    longform_notetweets_rich_text_read_enabled: true,
    longform_notetweets_inline_media_enabled: false,
    responsive_web_enhance_cards_enabled: false
};

// 无配图来源的兜底图片池：按标题关键词选分类，离线时再回退到品牌站位封面。
const FEED_IMAGE_POOL = {
    tech: [
        'photo-1518770660439-4636190af475',
        'photo-1526374965328-7f61d4dc18c5',
        'photo-1488590528505-98d2b5aba04b',
        'photo-1519389950473-47ba0277781c',
        'photo-1620712943543-bcc4688e7485',
        'photo-1618005182384-a83a8bd57fbe'
    ],
    finance: [
        'photo-1444653614773-995cb1ef9efa',
        'photo-1504384308090-c894fdcc538d',
        'photo-1563986768609-322da13575f3',
        'photo-1611974789855-9c2a0a7236a3',
        'photo-1526304640581-d334cdbbf45e',
        'photo-1542744173-8e7e53415bb0'
    ],
    sports: [
        'photo-1540747913346-19e32dc3e97e',
        'photo-1461896836934-ffe607ba8211',
        'photo-1579952363873-27f3bade9f55',
        'photo-1522071820081-009f0129c71c'
    ],
    entertainment: [
        'photo-1493225457124-a3eb161ffa5f',
        'photo-1514525253161-7a46d19cd819',
        'photo-1489599849927-2ee91cede3ba',
        'photo-1478720568477-152d9b164e26',
        'photo-1557683316-973673baf926'
    ],
    world: [
        'photo-1451187580459-43490279c0fa',
        'photo-1462331940025-496dfbfc7564',
        'photo-1495020689067-958852a7765e',
        'photo-1504711434969-e33886168f5c',
        'photo-1521295121783-8a321d551ad2'
    ],
    life: [
        'photo-1441974231531-c6227db76b6e',
        'photo-1518837695005-2083093ee35b',
        'photo-1497366216548-37526070297c',
        'photo-1542744173-8e7e53415bb0'
    ]
};
// 列表到顶后继续上滑的“拉伸”阈值：先拉出回弹，再返回时间墙。
const FEED_PULL_THRESHOLD = 160;
const FEED_PULL_MAX = 220;
const FEED_WHEEL_IDLE_MS = 140;
const FEED_EXIT_GRACE_MS = 800;

export const FeedMixin = {
    /**
     * 绑定信息流的标签、设置面板、账户状态与滚动事件。只在启动时调用一次。
     */
    initFeed() {
        this.feedSources = this.getFeedSources();
        this.feedActiveId = this.feedSources.length ? this.feedSources[0].id : '';
        this.feedOpen = false;
        this._feedCache = {};
        this._feedRefreshTimer = null;
        this._feedWheelHandler = null;
        this._feedAccountState = {};
        this._feedSettingsBound = false;
        // 清掉已不支持账号内容的平台遗留的个性化开关。
        const supportedAccounts = new Set(FEED_ACCOUNT_DEFS.map((account) => account.id));
        const personalized = this.settings.feedPersonalizedSources || {};
        const pruned = {};
        Object.keys(personalized).forEach((id) => {
            if (supportedAccounts.has(id) && personalized[id] === true) pruned[id] = true;
        });
        this.settings.feedPersonalizedSources = pruned;
        // 到顶拉伸与手势状态：连续手势需要拉够阈值，断开后再次滑动直接返回。
        this._feedPull = 0;
        this._feedPullArmed = false;
        this._feedWheelEndTimer = null;
        this._feedTouchStartY = 0;
        this._feedTouchActive = false;

        const view = document.getElementById('feed-view');
        if (!view) return;

        this.renderFeedTabs();
        this.bindFeedEvents(view);
        this.initFeedSettingsUI();
    },
    /**
     * 根据设置生成实际展示的来源：内置平台可开关，自定义 RSS 追加在末尾。
     */
    getFeedSources() {
        const settings = this.settings || {};
        const enabled = settings.feedEnabledSources || {};
        const order = Array.isArray(settings.feedSourceOrder) ? settings.feedSourceOrder : [];
        const rank = new Map(order.map((id, index) => [id, index]));
        const builtins = FEED_SOURCE_DEFS
            .filter((source) => enabled[source.id] !== false)
            .sort((a, b) => {
                const ra = rank.has(a.id) ? rank.get(a.id) : Number.MAX_SAFE_INTEGER;
                const rb = rank.has(b.id) ? rank.get(b.id) : Number.MAX_SAFE_INTEGER;
                return ra - rb;
            });
        const custom = (settings.feedCustomSources || []).map((item, index) => ({
            id: 'custom:' + (item.id || index),
            name: item.name || this.feedUrlHost(item.url) || '自定义引用',
            icon: 'rss_feed',
            accent: '#00ae90',
            accent2: '#6ee7b7',
            accentRgb: '0, 174, 144',
            custom: true,
            url: item.url
        }));
        return builtins.concat(custom);
    },
    feedUrlHost(url) {
        try {
            return new URL(url).hostname.replace(/^www\./, '');
        } catch (err) {
            return '';
        }
    },
    /**
     * 设置里增删来源后重建标签；当前来源被移除时自动切到第一个。
     */
    refreshFeedSources() {
        const previous = this.feedActiveId;
        this.feedSources = this.getFeedSources();
        if (!this.feedSources.length) {
            this.feedActiveId = '';
            this.renderFeedTabs();
            this.renderFeedList();
            return;
        }
        if (!this.feedSources.some((source) => source.id === previous)) {
            this.feedActiveId = this.feedSources[0].id;
        }
        this.renderFeedTabs();
        if (document.body.classList.contains('feed-mode')) {
            this.loadFeedSource(this.feedActiveId, true);
        }
    },
    /**
     * 绑定信息流交互。滚轮在列表顶部继续向上时交回全局手势，用于退回时间墙。
     * @param {HTMLElement} view 信息流根节点
     */
    bindFeedEvents(view) {
        const tabs = document.getElementById('feed-tabs');
        if (tabs) {
            tabs.addEventListener('click', (e) => {
                const tab = e.target.closest('[data-feed-source]');
                if (!tab) return;
                this.selectFeedSource(tab.dataset.feedSource);
            });
        }

        const list = document.getElementById('feed-list');
        if (list) {
            list.addEventListener('click', (e) => {
                const retry = e.target.closest('[data-feed-retry]');
                if (retry) {
                    e.preventDefault();
                    this.loadFeedSource(this.feedActiveId, true);
                    return;
                }
                const card = e.target.closest('.feed-card');
                if (card && card.dataset.title) {
                    this.recordFeedInterest(card.dataset.sourceId, card.dataset.title);
                }
            });

            // 配图失败时先换一张图库兜底图，再失败就隐藏并露出品牌站位封面。
            list.addEventListener('error', (e) => {
                const img = e.target;
                if (!img || img.tagName !== 'IMG' || !img.classList.contains('feed-card-img')) return;
                if (!img.dataset.fallback) {
                    img.dataset.fallback = '1';
                    img.src = 'https://picsum.photos/seed/' +
                        encodeURIComponent(img.dataset.seed || 'feed') + '/900/560';
                    return;
                }
                img.classList.add('feed-card-img--failed');
                const cover = img.closest('.feed-card-cover');
                if (cover) cover.classList.remove('feed-card-cover--loading');
            }, true);

            // 图片真正加载完成后才撤销加载态，避免加载期间提前露出站位封面。
            list.addEventListener('load', (e) => {
                const img = e.target;
                if (!img || img.tagName !== 'IMG' || !img.classList.contains('feed-card-img')) return;
                const cover = img.closest('.feed-card-cover');
                if (cover) cover.classList.remove('feed-card-cover--loading');
            }, true);
        }

        const refresh = document.getElementById('feed-refresh');
        if (refresh) {
            refresh.addEventListener('click', () => this.loadFeedSource(this.feedActiveId, true));
        }

        const close = document.getElementById('feed-close');
        if (close) {
            close.addEventListener('click', () => this.retreatViewStage());
        }

        if (this._feedWheelHandler) {
            view.removeEventListener('wheel', this._feedWheelHandler);
        }
        this._feedWheelHandler = (e) => {
            if (!document.body.classList.contains('feed-mode')) return;
            if (e.ctrlKey) return;

            // 信息流打开时所有滚轮都由这里处理，避免列表滚动触发全局视图切换。
            e.stopPropagation();

            const scroller = document.getElementById('feed-scroll');
            const atTop = !scroller || scroller.scrollTop <= 0;
            const deltaY = e.deltaY || 0;
            this.scheduleFeedWheelEnd();

            if (!atTop) {
                // 列表还能滚动：正常滚，不拦截，并解除“已到顶”状态。
                this.resetFeedPull(false);
                this._feedPullArmed = false;
                return;
            }

            if (deltaY >= 0) {
                // 在顶部继续向下：恢复回弹，把滚动权交回列表。
                this.resetFeedPull(false);
                return;
            }

            // 顶部继续向上：先拉伸；已经是“断开后再滑”的手势则直接返回。
            if (this._feedPullArmed) {
                this.triggerFeedExit();
                return;
            }
            // 与全局手势一致地换算行/页模式，触摸板的细小 delta 不再被放大。
            let pullStep = Math.abs(deltaY);
            if (e.deltaMode === 1) pullStep *= 16;
            else if (e.deltaMode === 2) pullStep *= window.innerHeight || 800;
            // 第一下只展示拉伸，避免“一格滚轮直接退出”，保证拉伸一定可见。
            const wasPulling = this._feedPull > 0;
            this.applyFeedPull(this._feedPull + pullStep);
            if (wasPulling && this._feedPull >= FEED_PULL_THRESHOLD) this.triggerFeedExit();
        };
        view.addEventListener('wheel', this._feedWheelHandler, { passive: true });

        // 触摸：在顶部继续下拉时同样先拉伸，松手未过阈值则下次直接返回。
        view.addEventListener('touchstart', (e) => {
            if (!document.body.classList.contains('feed-mode')) return;
            if (e.touches.length !== 1) {
                this._feedTouchActive = false;
                return;
            }
            this._feedTouchStartY = e.touches[0].pageY;
            this._feedTouchActive = true;
        }, { passive: true });

        view.addEventListener('touchmove', (e) => {
            if (!this._feedTouchActive || !document.body.classList.contains('feed-mode')) return;
            const scroller = document.getElementById('feed-scroll');
            const atTop = !scroller || scroller.scrollTop <= 0;
            const dy = e.touches[0].pageY - this._feedTouchStartY;

            if (!atTop) {
                this.resetFeedPull(false);
                this._feedPullArmed = false;
                return;
            }
            if (dy <= 0) {
                // 手指向上：正常向下滚动列表，不进入返回手势。
                this.resetFeedPull(false);
                return;
            }
            if (this._feedPullArmed) {
                e.preventDefault();
                this.triggerFeedExit();
                return;
            }
            if (dy > 6) e.preventDefault();
            const wasPulling = this._feedPull > 0;
            this.applyFeedPull(dy);
            if (wasPulling && this._feedPull >= FEED_PULL_THRESHOLD) this.triggerFeedExit();
        }, { passive: false });

        const endTouch = () => {
            if (!this._feedTouchActive) return;
            this._feedTouchActive = false;
            // 只有真正拉出过回弹又中途松手，才把下一次滑动视为“直接返回”。
            this._feedPullArmed = this.isFeedAtTop() && this._feedPull > 0;
            this.resetFeedPull(true);
        };
        view.addEventListener('touchend', endTouch, { passive: true });
        view.addEventListener('touchcancel', endTouch, { passive: true });

        window.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            if (!document.body.classList.contains('feed-mode')) return;
            this.retreatViewStage();
        });
    },
    /**
     * 到顶判断：列表内容不足或已滚到顶部都返回 true。
     */
    isFeedAtTop() {
        const scroller = document.getElementById('feed-scroll');
        return !scroller || scroller.scrollTop <= 0;
    },
    /**
     * 滚轮是连续事件，停止 140ms 视为一次手势结束。
     * 如果松手时停在顶部且已经拉出过回弹，下一次上滑就直接返回。
     */
    scheduleFeedWheelEnd() {
        clearTimeout(this._feedWheelEndTimer);
        this._feedWheelEndTimer = setTimeout(() => {
            this._feedPullArmed = this.isFeedAtTop() && this._feedPull > 0;
            this.resetFeedPull(true);
        }, FEED_WHEEL_IDLE_MS);
    },
    /**
     * 应用顶部拉伸：面板轻微上移并缩放，提示文字随进度增强。
     * @param {number} distance 累计拉伸距离（px 或滚轮累计量）
     */
    applyFeedPull(distance) {
        this._feedPull = Math.min(Math.max(distance, 0), FEED_PULL_MAX);
        const view = document.getElementById('feed-view');
        if (view) view.classList.add('feed-pulling');
        this.setFeedPullVars(this._feedPull);

        const label = document.getElementById('feed-pull-hint-label');
        if (label) {
            label.textContent = this._feedPull >= FEED_PULL_THRESHOLD ? '松开返回' : '继续滑动返回';
        }
    },
    setFeedPullVars(distance) {
        const view = document.getElementById('feed-view');
        if (!view) return;
        const value = Math.min(Math.max(distance, 0), FEED_PULL_MAX);
        // 只拉伸列表内容，面板与顶部时钟保持不动，避免返回时时钟视觉错位。
        view.style.setProperty('--feed-pull-y', (value * 0.3).toFixed(1) + 'px');
        view.style.setProperty('--feed-pull-opacity', Math.min(value / FEED_PULL_THRESHOLD, 1).toFixed(3));
    },
    /**
     * 松开回弹。animate 为 false 时立即归零（用于切换来源或进入信息流）。
     */
    resetFeedPull(animate) {
        this._feedPull = 0;
        const view = document.getElementById('feed-view');
        if (!view) return;

        if (animate) {
            view.classList.remove('feed-pulling');
            view.classList.add('feed-pull-release');
            this.setFeedPullVars(0);
            clearTimeout(this._feedPullReleaseTimer);
            this._feedPullReleaseTimer = setTimeout(() => {
                view.classList.remove('feed-pull-release');
            }, 320);
        } else {
            // 先在“无过渡”状态下归零，再移除拉伸类，避免回弹闪烁。
            this.setFeedPullVars(0);
            view.classList.remove('feed-pulling', 'feed-pull-release');
        }
    },
    triggerFeedExit() {
        // 防止同一次手势的连续事件重复触发退出。
        if (!document.body.classList.contains('feed-mode')) return;
        clearTimeout(this._feedWheelEndTimer);
        this._feedPull = 0;
        this._feedPullArmed = false;
        this._feedTouchActive = false;
        const view = document.getElementById('feed-view');
        if (view) view.classList.remove('feed-pulling', 'feed-pull-release');

        // 手动返回也要占用一次手势并加锁：否则同一次滚轮惯性会在退出信息流后
        // 继续触发全局手势，把时间墙也退掉，表现为返回后时钟错位。
        const now = window.performance && performance.now ? performance.now() : Date.now();
        this._stageLockUntil = now + FEED_EXIT_GRACE_MS;
        this._scrollGesture = { dir: -1, dist: 0, last: now, consumed: true };

        this.retreatViewStage();
    },
    renderFeedTabs() {
        const tabs = document.getElementById('feed-tabs');
        if (!tabs) return;

        tabs.textContent = '';
        this.feedSources.forEach((source) => {
            const tab = document.createElement('button');
            tab.type = 'button';
            tab.className = 'feed-tab';
            tab.dataset.feedSource = source.id;
            tab.setAttribute('role', 'tab');
            tab.style.setProperty('--feed-accent', source.accent);
            tab.style.setProperty('--feed-accent-2', source.accent2);
            tab.style.setProperty('--feed-accent-rgb', source.accentRgb);

            const icon = document.createElement('span');
            icon.className = 'material-icons';
            icon.textContent = source.icon;

            const text = document.createElement('span');
            text.textContent = source.name;

            tab.appendChild(icon);
            tab.appendChild(text);
            tabs.appendChild(tab);
        });
        this.syncFeedTabState();
    },
    syncFeedTabState() {
        const tabs = document.getElementById('feed-tabs');
        if (tabs) {
            const buttons = tabs.querySelectorAll('[data-feed-source]');
            buttons.forEach((button) => {
                const active = button.dataset.feedSource === this.feedActiveId;
                button.classList.toggle('active', active);
                button.setAttribute('aria-selected', active ? 'true' : 'false');
            });
        }

        // 列表封面使用当前来源的双色渐变。
        const list = document.getElementById('feed-list');
        const source = this.getActiveFeedSource();
        if (list && source) {
            list.style.setProperty('--feed-accent', source.accent);
            list.style.setProperty('--feed-accent-2', source.accent2);
            list.style.setProperty('--feed-accent-rgb', source.accentRgb);
        }
        this.updateFeedSubtitle();
    },
    getActiveFeedSource() {
        return this.feedSources.find((source) => source.id === this.feedActiveId);
    },
    selectFeedSource(id) {
        if (!id || id === this.feedActiveId) return;
        this.feedActiveId = id;
        this._feedPullArmed = false;
        clearTimeout(this._feedWheelEndTimer);
        this.resetFeedPull(false);
        this.syncFeedTabState();

        // 刷新按钮的旋转只跟随当前标签，避免旧来源的请求结束后才停。
        const refresh = document.getElementById('feed-refresh');
        if (refresh) refresh.classList.remove('loading');

        const cache = this._feedCache[id];
        if (cache && cache.status === 'loading' && refresh) {
            refresh.classList.add('loading');
        }
        if (cache && cache.items && Date.now() - cache.ts < FEED_CACHE_TTL_MS) {
            this.renderFeedList();
            this.updateFeedUpdatedLabel(cache.ts);
            return;
        }
        this.loadFeedSource(id, false);
    },
    /**
     * 进入信息流时调用：优先展示五分钟内的缓存，过期则重新拉取。
     */
    onEnterFeed() {
        if (!this.settings.feedEnabled) return;
        if (!this.feedSources) this.initFeed();
        this.feedOpen = true;
        // 每次进入都从“需要先拉伸”的状态开始。
        this._feedPullArmed = false;
        clearTimeout(this._feedWheelEndTimer);
        this.resetFeedPull(false);
        this.updateFeedSubtitle();

        if (!this.feedSources.length) {
            this.renderFeedTabs();
            this.renderFeedList();
            this.startFeedRefreshTimer();
            return;
        }

        const cache = this._feedCache[this.feedActiveId];
        if (cache && cache.items && Date.now() - cache.ts < FEED_CACHE_TTL_MS) {
            this.renderFeedList();
            this.updateFeedUpdatedLabel(cache.ts);
            this.loadFeedSource(this.feedActiveId, true);
        } else {
            this.loadFeedSource(this.feedActiveId, false);
        }
        this.startFeedRefreshTimer();
    },
    onLeaveFeed() {
        this.feedOpen = false;
        this.stopFeedRefreshTimer();
        clearTimeout(this._feedWheelEndTimer);
        this._feedPullArmed = false;
        this._feedTouchActive = false;
        this.resetFeedPull(false);
        // 清掉可能在进入信息流时残留的时钟位移动画，保证返回后日期/时间回到布局位置。
        if (typeof this.resetStatusTextTransforms === 'function') this.resetStatusTextTransforms();
        const refresh = document.getElementById('feed-refresh');
        if (refresh) refresh.classList.remove('loading');
    },
    startFeedRefreshTimer() {
        this.stopFeedRefreshTimer();
        this._feedRefreshTimer = setInterval(() => {
            if (!document.body.classList.contains('feed-mode')) return;
            if (document.hidden) return;
            this.loadFeedSource(this.feedActiveId, true);
        }, FEED_REFRESH_INTERVAL_MS);
    },
    stopFeedRefreshTimer() {
        if (!this._feedRefreshTimer) return;
        clearInterval(this._feedRefreshTimer);
        this._feedRefreshTimer = null;
    },
    /**
     * 拉取指定来源，并只在它仍是当前标签时渲染，避免快速切换时旧请求覆盖新结果。
     * 结果统一补图并按个性化重新排序后再写入缓存。
     */
    async loadFeedSource(id, force) {
        if (!this.feedSources) this.initFeed();
        if (!id) return;

        const cached = this._feedCache[id];
        const fresh = cached && cached.items && Date.now() - cached.ts < FEED_CACHE_TTL_MS;
        if (!force && fresh) {
            if (id === this.feedActiveId) {
                this.renderFeedList();
                this.updateFeedUpdatedLabel(cached.ts);
            }
            return;
        }

        const state = {
            status: 'loading',
            items: cached && cached.items ? cached.items : [],
            ts: cached ? cached.ts : 0,
            error: ''
        };
        this._feedCache[id] = state;

        const refresh = document.getElementById('feed-refresh');
        if (id === this.feedActiveId) {
            if (refresh) refresh.classList.add('loading');
            this.renderFeedList();
        }

        try {
            const items = await this.fetchFeedSource(id);
            const current = this._feedCache[id] === state;
            if (!current) return;

            if (!items.length) throw new Error('没有可展示的内容');
            const withImages = this.attachFeedImages(items, id);
            state.status = 'ready';
            state.items = this.personalizeFeedItems(withImages, id).slice(0, FEED_MAX_ITEMS);
            state.ts = Date.now();
            state.error = '';
        } catch (err) {
            const current = this._feedCache[id] === state;
            if (!current) return;
            state.status = 'error';
            state.error = err && err.message ? err.message : '请求失败';
        }

        if (id === this.feedActiveId) {
            if (refresh) refresh.classList.remove('loading');
            this.renderFeedList();
            if (state.status === 'ready') this.updateFeedUpdatedLabel(state.ts);
        }
    },
    fetchFeedSource(id) {
        if (id.indexOf('custom:') === 0) {
            const source = this.feedSources.find((item) => item.id === id);
            if (!source) throw new Error('引用源不存在');
            return this.fetchCustomFeed(source);
        }
        switch (id) {
            case 'bing':
                return this.fetchBingFeed();
            case 'google':
                return this.fetchGoogleFeed();
            case 'baidu':
                return this.fetchBaiduFeed();
            case 'weibo':
                return this.fetchWeiboFeed();
            case 'xhs':
                return this.fetchXhsFeed();
            case 'douyin':
                return this.fetchDouyinFeed();
            case 'bilibili':
                return this.fetchBilibiliFeed();
            case 'toutiao':
                return this.fetchToutiaoFeed();
            case 'yahoo':
                return this.fetchYahooFeed();
            case 'sspai':
                return this.fetchSspaiFeed();
            case 'twitter':
                return this.fetchTwitterFeed();
            case 'youtube':
                return this.fetchYoutubeFeed();
            default:
                throw new Error('未知的信息流来源');
        }
    },
    async fetchFeedJSON(url, options) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), FEED_REQUEST_TIMEOUT_MS);
        try {
            const response = await fetch(url, Object.assign({ signal: controller.signal }, options || {}));
            if (!response.ok) throw new Error('接口响应异常 (HTTP ' + response.status + ')');
            return await response.json();
        } catch (err) {
            if (err && err.name === 'AbortError') throw new Error('请求超时');
            throw err;
        } finally {
            clearTimeout(timer);
        }
    },
    async fetchFeedText(url, options) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), FEED_REQUEST_TIMEOUT_MS);
        try {
            const response = await fetch(url, Object.assign({ signal: controller.signal }, options || {}));
            if (!response.ok) throw new Error('接口响应异常 (HTTP ' + response.status + ')');
            return await response.text();
        } catch (err) {
            if (err && err.name === 'AbortError') throw new Error('请求超时');
            throw err;
        } finally {
            clearTimeout(timer);
        }
    },
    async fetchBingFeed(query) {
        const keyword = query || '热点新闻';
        // 必应资讯默认按相关度排序，会混入很久以前的文章；按发布时间排序才是最新资讯。
        const url = 'https://www.bing.com/news/search?q=' + encodeURIComponent(keyword) +
            '&format=RSS&qft=' + encodeURIComponent('sortbydate="1"');
        const text = await this.fetchFeedText(url);
        const items = this.parseFeedXml(text, '必应资讯', url);
        if (!items.length) throw new Error('必应资讯暂无内容');
        return items;
    },
    async fetchGoogleFeed() {
        const url = 'https://news.google.com/rss?hl=zh-CN&gl=CN&ceid=CN:zh-Hans';
        const text = await this.fetchFeedText(url);
        const items = this.parseFeedXml(text, 'Google 新闻', url, { omitDesc: true });
        if (!items.length) throw new Error('Google 新闻暂无内容');
        return items;
    },
    async fetchYahooFeed() {
        const url = 'https://news.yahoo.com/rss/';
        const text = await this.fetchFeedText(url);
        const items = this.parseFeedXml(text, 'Yahoo 新闻', url);
        if (!items.length) throw new Error('Yahoo 新闻暂无内容');
        return items;
    },
    async fetchSspaiFeed() {
        const url = 'https://sspai.com/feed';
        const text = await this.fetchFeedText(url);
        const items = this.parseFeedXml(text, '少数派', url);
        if (!items.length) throw new Error('少数派暂无内容');
        return items;
    },
    /**
     * X（推特）：开启个性化后读取账号 For You 时间线，失败回退公开趋势。
     */
    async fetchTwitterFeed() {
        if (this.isFeedPersonalizedSource('twitter')) {
            let accountItems = [];
            let reason = '';
            try {
                accountItems = await this.fetchTwitterAccountFeed();
            } catch (err) {
                // 未登录、Cookie 失效或风控时回退公开趋势。
                reason = err && err.message;
            }
            if (accountItems.length) return accountItems;
            this.notifyFeedAccountFallback('twitter', 'X', reason);
        }
        try {
            return await this.requestTwitterTrends();
        } catch (err) {
            // 访客令牌过期时刷新一次再试。
            this._twitterGuest = null;
            return await this.requestTwitterTrends();
        }
    },
    async requestTwitterTrends() {
        this._twitterGuest = this._twitterGuest || {};
        const now = Date.now();
        if (!this._twitterGuest.token || now - this._twitterGuest.ts > 10 * 60 * 1000) {
            const auth = await this.fetchFeedJSON('https://api.x.com/1.1/guest/activate.json', {
                method: 'POST',
                headers: { 'Authorization': 'Bearer ' + TWITTER_BEARER }
            });
            const token = auth && auth.guest_token;
            if (!token) throw new Error('X 访客令牌获取失败');
            this._twitterGuest = { token: token, ts: now };
        }
        const token = this._twitterGuest.token;
        const json = await this.fetchFeedJSON('https://api.x.com/1.1/trends/place.json?id=1', {
            headers: {
                'Authorization': 'Bearer ' + TWITTER_BEARER,
                'x-guest-token': token,
                'x-csrf-token': token,
                'Accept': 'application/json'
            }
        });
        const trends = (Array.isArray(json) && json[0] && json[0].trends) || [];
        const items = trends
            .filter((entry) => entry && entry.name)
            .slice(0, FEED_MAX_ITEMS)
            .map((entry) => ({
                title: entry.name,
                desc: '',
                url: 'https://x.com/search?q=' + encodeURIComponent(entry.query || entry.name),
                hot: this.formatFeedCount(entry.tweet_volume),
                meta: 'X 趋势',
                time: ''
            }));
        if (!items.length) throw new Error('X 趋势暂无内容');
        return items;
    },
    /**
     * 带登录 Cookie 读取 X 账号首页 For You 时间线；失败由调用方回退公开趋势。
     */
    async fetchTwitterAccountFeed() {
        const csrf = await this.readFeedCookieValue('https://x.com/', 'ct0');
        const authToken = await this.readFeedCookieValue('https://x.com/', 'auth_token');
        if (!csrf || !authToken) throw new Error('未登录 X');
        await this.ensureFeedRequestHeaders();

        const variables = JSON.stringify({
            count: 20,
            includePromotedContent: false,
            latestControlAvailable: true,
            requestContext: 'launch',
            withCommunity: true
        });
        const features = JSON.stringify(TWITTER_HOME_FEATURES);
        const url = 'https://x.com/i/api/graphql/' + TWITTER_HOME_QUERY_ID + '/HomeTimeline' +
            '?variables=' + encodeURIComponent(variables) +
            '&features=' + encodeURIComponent(features);
        const json = await this.fetchFeedJSON(url, {
            credentials: 'include',
            headers: {
                'Authorization': 'Bearer ' + TWITTER_BEARER,
                'x-csrf-token': csrf,
                'x-twitter-auth-type': 'OAuth2Session',
                'x-twitter-active-user': 'yes',
                'x-twitter-client-language': 'zh-cn',
                'Accept': 'application/json'
            }
        });
        return this.normalizeTwitterHomeItems(json);
    },
    normalizeTwitterHomeItems(json) {
        const instructions = (json && json.data && json.data.home &&
            json.data.home.home_timeline_urt && json.data.home.home_timeline_urt.instructions) || [];
        const items = [];
        const seen = new Set();

        const pushTweet = (content) => {
            if (!content || content.promotedMetadata) return;
            const result = content.tweet_results && content.tweet_results.result;
            if (!result) return;
            const tweet = result.tweet || result;
            const legacy = tweet.legacy || {};
            const id = tweet.rest_id;
            if (!id || seen.has(id)) return;
            const user = (tweet.core && tweet.core.user_results && tweet.core.user_results.result) ||
                (result.core && result.core.user_results && result.core.user_results.result) || {};
            const userLegacy = user.legacy || user.core || {};
            const screenName = userLegacy.screen_name || '';
            const noteText = (tweet.note_tweet && tweet.note_tweet.note_tweet_results &&
                tweet.note_tweet.note_tweet_results.result &&
                tweet.note_tweet.note_tweet_results.result.text) || '';
            const text = this.stripFeedTags(noteText || legacy.full_text || '')
                .replace(/\s+/g, ' ').trim();
            if (!text) return;
            seen.add(id);
            items.push({
                title: this.trimFeedText(text, 90),
                desc: screenName ? '@' + screenName : '',
                url: 'https://x.com/' + (screenName || '_') + '/status/' + id,
                hot: this.formatFeedCount(legacy.favorite_count),
                meta: 'X 推荐',
                time: '',
                image: ''
            });
        };

        instructions.forEach((instruction) => {
            (instruction.entries || []).forEach((entry) => {
                const content = entry.content;
                if (!content) return;
                if (Array.isArray(content.items)) {
                    content.items.forEach((item) => pushTweet(item.item && item.item.itemContent));
                } else {
                    pushTweet(content.itemContent);
                }
            });
        });
        return items;
    },
    /**
     * YouTube：开启个性化后读取账号首页推荐流，失败回退公开热门。
     */
    async fetchYoutubeFeed() {
        if (this.isFeedPersonalizedSource('youtube')) {
            let accountItems = [];
            let reason = '';
            try {
                accountItems = await this.fetchYoutubeAccountFeed();
            } catch (err) {
                // 未登录或接口风控时回退到公开热门。
                reason = err && err.message;
            }
            if (accountItems.length) return accountItems;
            this.notifyFeedAccountFallback('youtube', 'YouTube', reason);
        }
        const attempts = [
            {
                url: 'https://api.piped.private.coffee/trending?region=US',
                parse: (json) => this.normalizePipedTrending(json)
            },
            {
                url: 'https://yt.chocolatemoo53.com/api/v1/trending?region=US',
                parse: (json) => this.normalizeInvidiousTrending(json)
            }
        ];
        for (const attempt of attempts) {
            try {
                const json = await this.fetchFeedJSON(attempt.url);
                const items = attempt.parse(json);
                if (items.length) return items;
            } catch (err) {
                // 单个镜像不可用时继续尝试下一个。
            }
        }
        throw new Error('YouTube 热门暂不可用');
    },
    normalizePipedTrending(list) {
        if (!Array.isArray(list)) return [];
        return list
            .map((entry) => {
                if (!entry || !entry.title) return null;
                const match = String(entry.url || '').match(/[?&]v=([\w-]+)/);
                const id = entry.videoId || (match && match[1]);
                if (!id) return null;
                return {
                    title: entry.title,
                    desc: entry.uploaderName || '',
                    url: 'https://www.youtube.com/watch?v=' + id,
                    hot: this.formatFeedCount(entry.views),
                    meta: 'YouTube 热门',
                    time: '',
                    image: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'
                };
            })
            .filter(Boolean);
    },
    normalizeInvidiousTrending(list) {
        if (!Array.isArray(list)) return [];
        return list
            .map((entry) => {
                if (!entry || !entry.title || !entry.videoId) return null;
                return {
                    title: entry.title,
                    desc: entry.author || '',
                    url: 'https://www.youtube.com/watch?v=' + entry.videoId,
                    hot: this.formatFeedCount(entry.viewCount),
                    meta: 'YouTube 热门',
                    time: '',
                    image: 'https://i.ytimg.com/vi/' + entry.videoId + '/hqdefault.jpg'
                };
            })
            .filter(Boolean);
    },
    /**
     * 带登录 Cookie 读取 YouTube 账号首页推荐流。
     * InnerTube 需要 SAPISIDHASH：用 SAPISID Cookie 与时间戳做 SHA-1 证明账号身份。
     */
    async fetchYoutubeAccountFeed() {
        const sapisid = await this.readFeedCookieValue('https://www.youtube.com/', 'SAPISID');
        if (!sapisid) throw new Error('未登录 YouTube');
        await this.ensureFeedRequestHeaders();
        const config = await this.getYoutubeWebConfig();
        const visitor = config.visitor || '';
        const timestamp = Math.floor(Date.now() / 1000);
        const hash = await this.sha1Hex(timestamp + ' ' + sapisid + ' https://www.youtube.com');
        const headers = {
            'Content-Type': 'application/json',
            'Authorization': 'SAPISIDHASH ' + timestamp + '_' + hash,
            'X-Goog-AuthUser': '0',
            'X-Origin': 'https://www.youtube.com',
            'Accept': 'application/json'
        };
        if (visitor) headers['X-Goog-Visitor-Id'] = visitor;

        const body = {
            context: {
                client: {
                    clientName: 'WEB',
                    clientVersion: config.clientVersion,
                    hl: 'zh-CN',
                    gl: 'CN',
                    visitorData: visitor
                }
            },
            browseId: 'FEwhat_to_watch'
        };
        const url = 'https://www.youtube.com/youtubei/v1/browse?prettyPrint=false&key=' +
            encodeURIComponent(config.apiKey);
        const json = await this.fetchFeedJSON(url, {
            method: 'POST',
            credentials: 'include',
            headers: headers,
            body: JSON.stringify(body)
        });
        return this.normalizeYoutubeBrowseItems(json);
    },
    /**
     * 从 youtube.com 首页读取当前 InnerTube 的 API Key、客户端版本与访客标识。
     * 这些值随 YouTube 前端更新变化，写死会导致 browse 接口直接拒绝。
     */
    async getYoutubeWebConfig() {
        const now = Date.now();
        if (this._youtubeConfig && now - this._youtubeConfig.ts < 6 * 60 * 60 * 1000) {
            return this._youtubeConfig;
        }
        const config = {
            apiKey: YOUTUBE_API_KEY,
            clientVersion: YOUTUBE_CLIENT_VERSION,
            visitor: await this.readFeedCookieValue('https://www.youtube.com/', 'VISITOR_INFO1_LIVE'),
            ts: now
        };
        try {
            const html = await this.fetchFeedText('https://www.youtube.com/', { credentials: 'include' });
            const apiKey = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/);
            const clientVersion = html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/);
            const visitor = html.match(/"VISITOR_DATA":"([^"]+)"/);
            if (apiKey) config.apiKey = apiKey[1];
            if (clientVersion) config.clientVersion = clientVersion[1];
            if (visitor) config.visitor = visitor[1];
        } catch (err) {
            // 读取失败时用兜底配置继续请求，由接口结果决定是否可用。
        }
        this._youtubeConfig = config;
        return config;
    },
    normalizeYoutubeBrowseItems(json) {
        const items = [];
        const seen = new Set();
        const readText = (node) => {
            if (!node) return '';
            if (Array.isArray(node.runs)) {
                return node.runs.map((run) => run.text || '').join('');
            }
            return node.simpleText || '';
        };

        const walk = (node) => {
            if (!node || typeof node !== 'object') return;
            if (Array.isArray(node)) {
                node.forEach(walk);
                return;
            }
            const video = node.videoRenderer || node.gridVideoRenderer || node.compactVideoRenderer;
            if (video && video.videoId && !seen.has(video.videoId)) {
                const title = readText(video.title) || readText(video.headline);
                if (!title) return;
                seen.add(video.videoId);
                const thumbnails = (video.thumbnail && video.thumbnail.thumbnails) || [];
                const thumb = thumbnails.length ? thumbnails[thumbnails.length - 1].url : '';
                items.push({
                    title: title,
                    desc: readText(video.ownerText) ||
                        readText(video.shortBylineText) ||
                        readText(video.channelName) ||
                        '',
                    url: 'https://www.youtube.com/watch?v=' + video.videoId,
                    hot: readText(video.viewCountText) || readText(video.shortViewCountText) || '',
                    meta: 'YouTube 推荐',
                    time: readText(video.publishedTimeText) || readText(video.lengthText) || '',
                    image: this.normalizeFeedImageUrl(thumb) ||
                        ('https://i.ytimg.com/vi/' + video.videoId + '/hqdefault.jpg')
                });
                return;
            }
            Object.keys(node).forEach((key) => walk(node[key]));
        };

        walk(json);
        return items.filter((item) => this.isSafeFeedUrl(item.url));
    },
    async fetchCustomFeed(source) {
        const text = await this.fetchFeedText(source.url);
        const items = this.parseFeedXml(text, source.name, source.url);
        if (!items.length) throw new Error('引用源没有可用条目');
        return items;
    },
    /**
     * 通用 RSS / Atom 解析：标题、链接、摘要、时间、配图一次取齐。
     * @param {string} text XML 文本
     * @param {string} fallbackName 条目没有来源字段时的来源名
     * @param {string} baseUrl 用于补全相对链接与图片
     * @param {{omitDesc?: boolean}} options 额外选项
     */
    parseFeedXml(text, fallbackName, baseUrl, options) {
        const settings = options || {};
        const doc = new DOMParser().parseFromString(text, 'text/xml');
        let nodes = Array.from(doc.getElementsByTagName('item'));
        if (!nodes.length) nodes = Array.from(doc.getElementsByTagName('entry'));
        if (!nodes.length) return [];

        return nodes.map((node) => {
            const title = this.feedNodeText(node, 'title');
            let link = this.feedNodeText(node, 'link');
            if (!link) {
                const linkNode = node.getElementsByTagName('link')[0];
                link = linkNode ? linkNode.getAttribute('href') || '' : '';
            }
            const rawDesc = this.feedNodeText(node, 'description') ||
                this.feedNodeText(node, 'summary') ||
                this.feedNodeText(node, 'content:encoded') ||
                this.feedNodeText(node, 'content');
            const date = this.feedNodeText(node, 'pubDate') ||
                this.feedNodeText(node, 'published') ||
                this.feedNodeText(node, 'updated');
            const source = this.feedNodeText(node, 'News:Source') || fallbackName;
            const image = this.feedNodeImage(node) || this.extractFeedHtmlImage(rawDesc);
            const desc = settings.omitDesc ? '' : this.trimFeedText(this.stripFeedTags(rawDesc), 180);

            return {
                title: title,
                url: this.resolveFeedUrl(link, baseUrl),
                desc: desc,
                hot: '',
                meta: source,
                time: this.formatFeedTime(date),
                image: this.resolveFeedUrl(image, baseUrl)
            };
        }).filter((item) => item.title && this.isSafeFeedUrl(item.url));
    },
    async fetchBaiduFeed() {
        const json = await this.fetchFeedJSON('https://top.baidu.com/api/board?platform=wise&tab=realtime');
        const cards = (json && json.data && json.data.cards) || [];
        const raw = [];

        cards.forEach((card) => {
            (card.content || []).forEach((group) => {
                if (!group) return;
                if (Array.isArray(group.content)) {
                    group.content.forEach((item) => raw.push(item));
                } else if (group.word) {
                    raw.push(group);
                }
            });
        });

        return raw
            .filter((item) => item && item.word)
            .map((item, index) => ({
                title: item.word,
                desc: item.desc || '',
                url: item.url || ('https://www.baidu.com/s?wd=' + encodeURIComponent(item.word)),
                hot: item.hotScore ? String(item.hotScore) : '',
                meta: item.isTop ? '置顶' : '百度热搜',
                time: '',
                rankTop: !!item.isTop,
                order: typeof item.index === 'number' ? item.index : index
            }))
            .filter((item) => this.isSafeFeedUrl(item.url));
    },
    async fetchWeiboFeed() {
        // 开启该平台的个性化后，优先读取账号自己的关注/推荐流。
        if (this.isFeedPersonalizedSource('weibo')) {
            let accountItems = [];
            try {
                accountItems = await this.fetchWeiboAccountFeed();
            } catch (err) {
                // 未登录或被风控时回退到公开热搜。
            }
            if (accountItems.length) return accountItems;
            this.notifyFeedAccountFallback('weibo', '微博');
        }
        const json = await this.fetchFeedJSON('https://weibo.com/ajax/side/hotSearch', {
            headers: { 'Accept': 'application/json' }
        });
        const realtime = (json && json.data && json.data.realtime) || [];
        return realtime
            .filter((item) => item && (item.word || item.note) && !item.is_ad)
            .map((item) => {
                const word = item.word || item.note;
                return {
                    title: word,
                    desc: '',
                    url: 'https://s.weibo.com/weibo?q=' + encodeURIComponent('#' + word + '#'),
                    hot: this.formatFeedCount(item.num),
                    meta: item.label_name || item.icon_desc || '微博热搜',
                    time: ''
                };
            });
    },
    isFeedPersonalizedSource(id) {
        const map = this.settings.feedPersonalizedSources || {};
        return map[id] === true;
    },
    /**
     * 带登录 Cookie 请求微博推荐时间线；失败时由调用方回退热搜。
     */
    async fetchWeiboAccountFeed() {
        const headers = { 'Accept': 'application/json' };
        if (typeof chrome !== 'undefined' && chrome.cookies) {
            try {
                const cookie = await chrome.cookies.get({ url: 'https://weibo.com/', name: 'XSRF-TOKEN' });
                if (cookie && cookie.value) headers['X-XSRF-TOKEN'] = decodeURIComponent(cookie.value);
            } catch (err) {
                // 读不到 XSRF Cookie 时仍尝试请求，由接口结果决定。
            }
        }
        const url = 'https://weibo.com/ajax/feed/hottimeline?since_id=0&refresh=0' +
            '&group_id=102803&containerid=102803&extparam=' +
            encodeURIComponent('discover|new_feed') + '&max_id=0&count=20';
        const json = await this.fetchFeedJSON(url, { credentials: 'include', headers: headers });
        const statuses = (json && json.data && json.data.statuses) || [];
        return statuses
            .filter((item) => item && (item.text_raw || item.text))
            .map((item) => {
                const text = this.stripFeedTags(item.text_raw || item.text || '')
                    .replace(/\s+/g, ' ').trim();
                const pagePic = item.page_info && item.page_info.page_pic;
                const pic = (pagePic && pagePic.url) ||
                    (Array.isArray(item.pic_ids) && item.pic_ids[0]
                        ? 'https://wx1.sinaimg.cn/large/' + item.pic_ids[0] + '.jpg'
                        : '');
                const user = item.user || {};
                return {
                    title: this.trimFeedText(text, 90) || '微博推荐',
                    desc: user.screen_name ? '@' + user.screen_name : '',
                    url: item.mblogid ? ('https://m.weibo.cn/detail/' + item.mblogid)
                        : (user.id ? 'https://weibo.com/' + user.id : 'https://weibo.com/'),
                    hot: this.formatFeedCount(
                        (Number(item.reposts_count) || 0) +
                        (Number(item.comments_count) || 0) +
                        (Number(item.attitudes_count) || 0)
                    ),
                    meta: '微博推荐',
                    time: '',
                    image: this.resolveFeedUrl(pic, 'https://weibo.com/')
                };
            })
            .filter((item) => this.isSafeFeedUrl(item.url));
    },
    async fetchDouyinFeed() {
        const json = await this.fetchFeedJSON('https://www.iesdouyin.com/web/api/v2/hotsearch/billboard/word/');
        const list = (json && json.word_list) || [];
        return list
            .filter((item) => item && item.word)
            .map((item) => ({
                title: item.word,
                desc: '',
                url: 'https://www.douyin.com/search/' + encodeURIComponent(item.word),
                hot: this.formatFeedCount(item.hot_value),
                meta: item.label === 1 ? '热' : '抖音热搜',
                time: ''
            }));
    },
    async fetchBilibiliFeed() {
        // 开启该平台的个性化后，优先读取账号自己的观看历史。
        if (this.isFeedPersonalizedSource('bilibili')) {
            let accountItems = [];
            let reason = '';
            try {
                accountItems = await this.fetchBilibiliAccountFeed();
            } catch (err) {
                // 未登录或被风控时回退到排行榜/热门。
                reason = err && err.message;
            }
            if (accountItems.length) return accountItems;
            this.notifyFeedAccountFallback('bilibili', 'B站', reason);
        }
        let json = await this.fetchFeedJSON('https://api.bilibili.com/x/web-interface/ranking/v2?rid=0&type=all');
        let list = (json && json.data && json.data.list) || [];
        if (!list.length) {
            // 排行榜风控时回退到综合热门。
            json = await this.fetchFeedJSON('https://api.bilibili.com/x/web-interface/popular?ps=30&pn=1');
            list = (json && json.data && json.data.list) || [];
        }
        return list
            .filter((item) => item && item.title)
            .map((item) => ({
                title: item.title,
                desc: [item.owner && item.owner.name, item.tname].filter(Boolean).join(' · '),
                url: item.bvid ? 'https://www.bilibili.com/video/' + item.bvid : '',
                hot: this.formatFeedCount(item.stat && item.stat.view),
                meta: 'B站热门',
                time: '',
                image: this.normalizeFeedImageUrl(item.pic)
            }))
            .filter((item) => this.isSafeFeedUrl(item.url));
    },
    /**
     * 带登录 Cookie 读取账号首页推荐流。
     * 首页推荐接口要求 WBI 签名，缺少 w_rid/wts 会被风控拒绝。
     */
    async fetchBilibiliAccountFeed() {
        const keys = await this.getBilibiliWbiKeys();
        const query = this.signBilibiliWbi({
            ps: 30,
            fresh_type: 4,
            fresh_idx: 1,
            fresh_idx_1h: 1,
            brush: 0,
            feed_version: 'V8',
            homepage_ver: 1
        }, keys.imgKey, keys.subKey);
        const url = 'https://api.bilibili.com/x/web-interface/wbi/index/top/feed/rcmd?' + query;
        const json = await this.fetchFeedJSON(url, {
            credentials: 'include',
            headers: { 'Accept': 'application/json' }
        });
        const items = this.normalizeBilibiliAccountItems(json);
        if (!items.length) throw new Error('B站账号推荐为空');
        return items;
    },
    async getBilibiliWbiKeys() {
        const now = Date.now();
        if (this._bilibiliWbi && now - this._bilibiliWbi.ts < 30 * 60 * 1000) {
            return this._bilibiliWbi;
        }
        const json = await this.fetchFeedJSON('https://api.bilibili.com/x/web-interface/nav', {
            credentials: 'include',
            headers: { 'Accept': 'application/json' }
        });
        const wbi = json && json.data && json.data.wbi_img;
        if (!wbi || !wbi.img_url || !wbi.sub_url) throw new Error('B站签名口令获取失败');
        const pickKey = (url) => String(url).split('/').pop().split('.')[0];
        this._bilibiliWbi = {
            imgKey: pickKey(wbi.img_url),
            subKey: pickKey(wbi.sub_url),
            ts: now
        };
        return this._bilibiliWbi;
    },
    /**
     * WBI 签名：参数按键名升序编码后拼接 mixin_key 求 MD5，得到 w_rid。
     */
    signBilibiliWbi(params, imgKey, subKey) {
        const raw = imgKey + subKey;
        const mixinKey = BILI_MIXIN_KEY_TAB
            .map((index) => raw[index] || '')
            .join('')
            .slice(0, 32);
        const all = Object.assign({}, params, { wts: Math.floor(Date.now() / 1000) });
        const query = Object.keys(all)
            .sort()
            .map((key) => encodeURIComponent(key) + '=' +
                encodeURIComponent(String(all[key]).replace(/[!'()*]/g, '')))
            .join('&');
        return query + '&w_rid=' + md5Hex(query + mixinKey);
    },
    normalizeBilibiliAccountItems(json) {
        const data = json && json.data;
        const list = (data && (data.item || data.items)) || [];
        return list
            .map((entry) => {
                if (!entry || !entry.title) return null;
                const bvid = entry.bvid || (entry.history && entry.history.bvid);
                // 首页推荐会混入直播与推广，只保留能直接打开的普通视频。
                if (entry.goto && entry.goto !== 'av') return null;
                const url = entry.uri || (bvid ? 'https://www.bilibili.com/video/' + bvid : '');
                if (!url) return null;
                const reason = entry.rcmd_reason && entry.rcmd_reason.content;
                return {
                    title: entry.title,
                    desc: entry.owner && entry.owner.name ? entry.owner.name : '',
                    url: url,
                    hot: this.formatFeedCount(entry.stat && entry.stat.view),
                    meta: reason || 'B站推荐',
                    time: '',
                    image: this.normalizeFeedImageUrl(entry.pic)
                };
            })
            .filter(Boolean)
            .filter((item) => this.isSafeFeedUrl(item.url));
    },
    notifyFeedAccountFallback(id, name, reason) {
        this._feedNoticeFlags = this._feedNoticeFlags || {};
        if (this._feedNoticeFlags[id]) return;
        this._feedNoticeFlags[id] = true;
        const detail = reason ? '（' + reason + '）' : '';
        this.showFeedNotice(name + '账号内容获取失败' + detail + '，已回退公开内容');
    },
    async fetchToutiaoFeed() {
        const json = await this.fetchFeedJSON('https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc');
        const list = (json && json.data) || [];
        return list
            .filter((item) => item && item.Title)
            .map((item) => ({
                title: item.Title,
                desc: item.LabelDesc || '',
                url: item.Url || ('https://so.toutiao.com/search?keyword=' + encodeURIComponent(item.Title)),
                hot: this.formatFeedCount(item.HotValue),
                meta: '今日头条',
                time: '',
                image: this.normalizeFeedImageUrl(item.Image && item.Image.url)
            }))
            .filter((item) => this.isSafeFeedUrl(item.url));
    },
    /**
     * 小红书没有可直接跨域调用的公开热搜接口，因此按可靠性依次尝试多个来源，
     * 全部失败时回退到必应资讯里的“小红书”相关报道。
     */
    async fetchXhsFeed() {
        const attempts = [
            { url: 'https://tenapi.cn/v2/xhshot', parse: (json) => this.normalizeXhsHotList(json && json.data) },
            { url: 'https://edith.xiaohongshu.com/api/sns/v1/search/hot_list', parse: (json) => this.normalizeXhsHotList(json && json.data) },
            { url: 'https://api.zxki.cn/api/jhrs?type=xhs', parse: (json) => this.normalizeXhsHotList(json && json.data) }
        ];

        for (const attempt of attempts) {
            try {
                const json = await this.fetchFeedJSON(attempt.url, { headers: { 'Accept': 'application/json' } });
                const items = attempt.parse(json);
                if (items.length) return items;
            } catch (err) {
                // 单个来源不可用时继续尝试下一个。
            }
        }

        try {
            const items = await this.fetchBingFeed('小红书');
            if (items.length) {
                return items.map((item) => Object.assign({}, item, { meta: '小红书资讯' }));
            }
        } catch (err) {
            // 回退同样失败时抛出统一错误。
        }
        throw new Error('小红书接口暂不可用，请稍后重试');
    },
    normalizeXhsHotList(raw) {
        const list = Array.isArray(raw) ? raw : (raw && (raw.hot_search || raw.hotList || raw.items || raw.queries || raw.list));
        if (!Array.isArray(list)) return [];

        return list
            .map((item) => {
                if (!item) return null;
                if (typeof item === 'string') {
                    return {
                        title: item,
                        url: 'https://www.xiaohongshu.com/search_result?keyword=' + encodeURIComponent(item),
                        hot: '',
                        meta: '小红书热点',
                        desc: '',
                        time: ''
                    };
                }
                const title = item.title || item.word || item.searchWord || item.name || item.query;
                if (!title) return null;
                return {
                    title: title,
                    desc: item.desc || item.description || '',
                    url: item.url || item.link || ('https://www.xiaohongshu.com/search_result?keyword=' + encodeURIComponent(title)),
                    hot: this.formatFeedCount(item.hot_value || item.hotValue || item.hot || item.num),
                    meta: '小红书热点',
                    time: '',
                    image: item.cover || item.image || item.img || item.coverUrl || ''
                };
            })
            .filter((item) => item && this.isSafeFeedUrl(item.url));
    },
    /**
     * 给缺图条目补一张主题配图，确保每张卡片都有图片。
     * 接口自带配图（B站、头条、Yahoo、自定义 RSS）优先保留。
     */
    attachFeedImages(items, sourceId) {
        return items.map((item, index) => {
            const image = this.normalizeFeedImageUrl(item.image);
            return Object.assign({}, item, {
                image: image || this.pickFeedImage(item.title, index, sourceId)
            });
        });
    },
    pickFeedImage(title, index, sourceId) {
        const text = String(title || '');
        let category = 'tech';
        if (/股|基金|经济|金融|银行|楼市|房价|财报|消费|市场|美元|人民币/.test(text)) {
            category = 'finance';
        } else if (/足球|篮球|比赛|冠军|奥运|球队|球员|体育|联赛/.test(text)) {
            category = 'sports';
        } else if (/电影|明星|演唱会|综艺|剧|音乐|娱乐|歌手|演员/.test(text)) {
            category = 'entertainment';
        } else if (/美国|俄罗斯|日本|国际|外交|战争|总统|全球|欧洲|中东|联合国/.test(text)) {
            category = 'world';
        } else if (/天气|旅游|美食|健康|教育|生活|城市|景区|医院/.test(text)) {
            category = 'life';
        }

        const pool = FEED_IMAGE_POOL[category] || FEED_IMAGE_POOL.tech;
        const seed = (index + String(sourceId || '').length) % pool.length;
        return 'https://images.unsplash.com/' + pool[seed] +
            '?auto=format&fit=crop&w=' + FEED_IMAGE_WIDTH + '&h=' + FEED_IMAGE_HEIGHT + '&q=75';
    },
    normalizeFeedImageUrl(url) {
        if (!url) return '';
        let value = String(url).trim();
        if (value.indexOf('//') === 0) value = 'https:' + value;
        if (value.indexOf('http://') === 0) value = 'https://' + value.slice(7);
        return this.isSafeFeedUrl(value) ? value : '';
    },
    resolveFeedUrl(url, baseUrl) {
        if (!url) return '';
        try {
            return new URL(url, baseUrl || window.location.href).href;
        } catch (err) {
            return '';
        }
    },
    /**
     * 任一平台在账户页打开个性化推荐，即视为已开启。
     */
    isFeedPersonalized() {
        const map = this.settings.feedPersonalizedSources || {};
        return Object.keys(map).some((id) => map[id] === true);
    },
    /**
     * 个性化排序：点击过的标题与来源会获得更高权重，未登录时保持原顺序。
     */
    personalizeFeedItems(items, sourceId) {
        if (!this.isFeedPersonalized()) return items;
        const interests = Array.isArray(this.settings.feedInterest) ? this.settings.feedInterest : [];
        const affinity = this.settings.feedInterestSources || {};
        const sourceBoost = Math.min(Number(affinity[sourceId]) || 0, 6) * 0.6;
        if (!interests.length && !sourceBoost) return items;

        return items
            .map((item, index) => ({
                item: item,
                index: index,
                score: sourceBoost + this.matchFeedInterest(item.title, interests)
            }))
            .sort((a, b) => (b.score - a.score) || (a.index - b.index))
            .map((entry) => entry.item);
    },
    matchFeedInterest(title, interests) {
        const toGrams = (value) => {
            const clean = String(value || '').replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '');
            const grams = new Set();
            for (let i = 0; i < clean.length - 1; i += 1) {
                grams.add(clean.slice(i, i + 2));
            }
            return grams;
        };
        const target = toGrams(title);
        if (!target.size) return 0;
        let score = 0;
        interests.forEach((interest) => {
            let hit = 0;
            toGrams(interest).forEach((gram) => {
                if (target.has(gram)) hit += 1;
            });
            score += Math.min(hit, 6);
        });
        return score;
    },
    recordFeedInterest(sourceId, title) {
        if (!sourceId || !title) return;
        const interests = Array.isArray(this.settings.feedInterest) ? this.settings.feedInterest.slice() : [];
        const filtered = interests.filter((item) => item !== title);
        filtered.unshift(title);
        this.settings.feedInterest = filtered.slice(0, 30);

        const affinity = Object.assign({}, this.settings.feedInterestSources || {});
        affinity[sourceId] = (Number(affinity[sourceId]) || 0) + 1;
        this.settings.feedInterestSources = affinity;
        if (typeof this.saveSettings === 'function') this.saveSettings();
    },
    updateFeedSubtitle() {
        const subtitle = document.querySelector('#feed-view .feed-subtitle');
        if (!subtitle) return;
        subtitle.textContent = this.isFeedPersonalized() ? '个性化推荐 · 实时热点' : '实时热点与资讯';
    },
    renderFeedList() {
        const list = document.getElementById('feed-list');
        if (!list) return;

        if (!this.feedSources.length) {
            list.innerHTML =
                '<div class="feed-state">' +
                    '<span class="material-icons feed-state-icon">rss_feed</span>' +
                    '<p class="feed-state-title">还没有可用的引用源</p>' +
                    '<p class="feed-state-desc">请在设置中开启内置平台或添加自定义 RSS 引用</p>' +
                '</div>';
            return;
        }

        const state = this._feedCache[this.feedActiveId];
        if (!state) {
            list.innerHTML = this.feedSkeletonHTML();
            return;
        }

        if (state.status === 'loading' && !state.items.length) {
            list.innerHTML = this.feedSkeletonHTML();
            return;
        }

        if (state.status === 'error' && !state.items.length) {
            list.innerHTML =
                '<div class="feed-state">' +
                    '<span class="material-icons feed-state-icon">cloud_off</span>' +
                    '<p class="feed-state-title">暂时获取不到内容</p>' +
                    '<p class="feed-state-desc">' + this.escapeFeedHTML(state.error) + '</p>' +
                    '<button type="button" class="feed-retry" data-feed-retry>' +
                        '<span class="material-icons">refresh</span>重新加载' +
                    '</button>' +
                '</div>';
            return;
        }

        if (!state.items.length) {
            list.innerHTML =
                '<div class="feed-state">' +
                    '<span class="material-icons feed-state-icon">inbox</span>' +
                    '<p class="feed-state-title">暂无内容</p>' +
                    '<p class="feed-state-desc">下拉或点击右上角刷新试试</p>' +
                '</div>';
            return;
        }

        const source = this.getActiveFeedSource();
        list.innerHTML = state.items
            .map((item, index) => this.feedItemHTML(item, index, state.items.length, source))
            .join('');
    },
    /**
     * 大图卡片：第一条作为跨栏精选，其余进入自适应网格。
     * 有配图显示配图，没有配图（或加载失败）显示 OOOInterface 品牌站位封面。
     */
    feedItemHTML(item, index, total, source) {
        const rank = index + 1;
        const featured = index === 0 && total >= 3;
        const order = item.rankTop ? '顶' : String(rank).padStart(2, '0');
        const icon = source ? source.icon : 'local_fire_department';
        const image = this.isSafeFeedUrl(item.image)
            ? '<img class="feed-card-img" src="' + this.escapeFeedHTML(item.image) + '" alt="" loading="lazy"' +
              ' referrerpolicy="no-referrer" data-seed="' + this.escapeFeedHTML((source ? source.id : 'feed') + index) + '">'
            : '';
        // 品牌站位封面：淡绿到青的渐变 + 斜切条纹标志 + 大字排名。
        const brand =
            '<span class="feed-card-brand" aria-hidden="true">' +
                '<span class="feed-brand-lockup">' +
                    '<span class="feed-brand-mark"><i></i><i></i><i></i></span>' +
                    '<span class="feed-brand-word">OOOInterface</span>' +
                '</span>' +
                '<span class="feed-brand-rank">' + order + '</span>' +
            '</span>';
        const watermark = image
            ? '<span class="material-icons feed-card-watermark">' + icon + '</span>'
            : '';
        const hot = item.hot
            ? '<span class="feed-card-hot"><span class="material-icons">local_fire_department</span>' +
              this.escapeFeedHTML(item.hot) + '</span>'
            : '';
        const desc = item.desc
            ? '<span class="feed-card-desc">' + this.escapeFeedHTML(item.desc) + '</span>'
            : '';
        const time = item.time
            ? '<span class="feed-card-time">' + this.escapeFeedHTML(item.time) + '</span>'
            : '';
        const meta = item.meta
            ? '<span class="feed-card-source">' + this.escapeFeedHTML(item.meta) + '</span>'
            : '';
        const featuredLabel = this.isFeedPersonalized() ? '为你推荐' : '精选热点';
        const label = featured ? '<span class="feed-card-label">' + featuredLabel + '</span>' : '';

        return '<a class="feed-card' + (featured ? ' feed-card--featured' : '') + '"' +
                ' data-title="' + this.escapeFeedHTML(item.title) + '"' +
                ' data-source-id="' + this.escapeFeedHTML(source ? source.id : '') + '"' +
                ' href="' + this.escapeFeedHTML(item.url) + '" target="_blank" rel="noopener noreferrer">' +
            '<span class="feed-card-cover' + (image ? ' feed-card-cover--loading' : '') + '" data-rank="' + order + '">' +
                brand +
                image +
                '<span class="feed-card-rank">' + order + '</span>' +
                label +
                watermark +
            '</span>' +
            '<span class="feed-card-body">' +
                '<span class="feed-card-title">' + this.escapeFeedHTML(item.title) + '</span>' +
                desc +
                '<span class="feed-card-meta">' + hot + meta + time + '</span>' +
            '</span>' +
        '</a>';
    },
    feedSkeletonHTML() {
        let html = '';
        for (let i = 0; i < 6; i += 1) {
            html += '<div class="feed-card feed-card-skeleton' + (i === 0 ? ' feed-card--featured' : '') + '">' +
                '<span class="feed-skeleton-cover"></span>' +
                '<span class="feed-skeleton-body"><span></span><span></span><span></span></span>' +
            '</div>';
        }
        return html;
    },
    updateFeedUpdatedLabel(timestamp) {
        const label = document.getElementById('feed-updated');
        if (!label) return;
        if (!timestamp) {
            label.textContent = '';
            return;
        }
        const date = new Date(timestamp);
        const hh = String(date.getHours()).padStart(2, '0');
        const mm = String(date.getMinutes()).padStart(2, '0');
        label.textContent = '更新于 ' + hh + ':' + mm;
    },
    // ---------- 右侧设置：引用源与账户 ----------

    initFeedSettingsUI() {
        if (this._feedSettingsBound) return;
        this._feedSettingsBound = true;

        const drill = document.getElementById('feed-settings-drill');
        if (drill) {
            drill.addEventListener('click', (e) => {
                e.stopPropagation();
                e.preventDefault();
                this.showFeedSettingsInRightPanel();
            });
        }

        // 右侧面板内容是动态替换的，事件委托绑在容器上，避免每次重绑。
        const rightPanel = document.getElementById('right-panel-upper');
        if (rightPanel) {
            rightPanel.addEventListener('click', (e) => {
                const accountButton = e.target.closest('[data-feed-account]');
                if (accountButton) {
                    e.stopPropagation();
                    this.showFeedAccountSettingsInRightPanel(accountButton.dataset.feedAccount);
                    return;
                }
                const remove = e.target.closest('[data-feed-custom-remove]');
                if (remove) {
                    this.removeFeedCustomSource(remove.dataset.feedCustomRemove);
                }
            });
            rightPanel.addEventListener('change', (e) => {
                if (e.target.id === 'feed-enabled-toggle') {
                    this.settings.feedEnabled = e.target.checked;
                    this.applyTimeWallSettings();
                    this.saveSettings();
                    this.showNotification(e.target.checked ? '信息流：开启' : '信息流：关闭');
                    return;
                }
                const personalizedSource = e.target.closest('[data-feed-personalized-source]');
                if (personalizedSource) {
                    const id = personalizedSource.dataset.feedPersonalizedSource;
                    const map = Object.assign({}, this.settings.feedPersonalizedSources || {});
                    map[id] = personalizedSource.checked;
                    this.settings.feedPersonalizedSources = map;
                    this.saveFeedSettings();
                    // 切换个性化后清掉该来源缓存，让信息流按新的取数方式重拉。
                    if (this._feedCache && this._feedCache[id]) delete this._feedCache[id];
                    if (this.feedOpen && this.feedActiveId === id) this.loadFeedSource(id, true);
                    this.updateFeedSubtitle();
                    const state = this._feedAccountState && this._feedAccountState[id];
                    if (personalizedSource.checked && (!state || state.logged !== true)) {
                        this.loginFeedAccount(id);
                    }
                    return;
                }
                if (e.target.matches('[data-feed-source-toggle]')) {
                    this.toggleFeedSource(e.target.dataset.feedSourceToggle, e.target.checked);
                }
            });
        }

        this.syncFeedSettingsUI();
    },
    hasEnabledBuiltinSource(enabledMap) {
        return FEED_SOURCE_DEFS.some((source) => enabledMap[source.id] !== false);
    },
    syncFeedSettingsUI() {
        if (!this.settings) return;
        const enabledToggle = document.getElementById('feed-enabled-toggle');
        if (enabledToggle) enabledToggle.checked = !!this.settings.feedEnabled;
        const subSettings = document.getElementById('feed-subsettings');
        if (subSettings) subSettings.style.display = this.settings.feedEnabled ? '' : 'none';

        // 只有右侧信息流面板已经打开时才刷新它的内容。
        if (document.getElementById('feed-source-options')) {
            this.renderFeedSourceOptions();
            // 一分钟内复用缓存，避免重复读取 Cookie。
            if (typeof chrome !== 'undefined' && chrome.cookies) this.checkFeedAccounts(false);
        }
    },
    /**
     * 在设置右栏打开信息流管理，结构与右侧其他管理页保持一致。
     */
    showFeedSettingsInRightPanel(skipAnimation) {
        const rightPanel = document.getElementById('right-panel-upper');
        if (!rightPanel) return;
        const modal = document.getElementById('settings-modal');
        if (modal) modal.classList.add('right-panel-open');
        rightPanel.dataset.subView = 'feed-settings';
        rightPanel.textContent = '';

        // 与侧边栏配置页相同的两层结构，保证内边距、滚动和滑入动画一致。
        const wrapper = document.createElement('div');
        wrapper.className = 'feed-settings-view';
        const container = document.createElement('div');
        container.className = 'settings-menu-container' + (skipAnimation ? '' : ' slide-in-right');
        wrapper.appendChild(container);
        rightPanel.appendChild(wrapper);

        const enabledGroup = document.createElement('div');
        enabledGroup.className = 'setting-group';
        const enabledRow = document.createElement('div');
        enabledRow.className = 'switch-label';
        const enabledLabel = document.createElement('span');
        enabledLabel.className = 'setting-label';
        enabledLabel.textContent = '信息流';
        const enabledSwitch = document.createElement('label');
        enabledSwitch.className = 'switch';
        const enabledInput = document.createElement('input');
        enabledInput.type = 'checkbox';
        enabledInput.id = 'feed-enabled-toggle';
        const enabledSlider = document.createElement('span');
        enabledSlider.className = 'slider';
        enabledSwitch.appendChild(enabledInput);
        enabledSwitch.appendChild(enabledSlider);
        enabledRow.appendChild(enabledLabel);
        enabledRow.appendChild(enabledSwitch);
        enabledGroup.appendChild(enabledRow);
        container.appendChild(enabledGroup);

        // 关闭信息流时，下面所有内容整体隐藏，只保留顶部总开关。
        const subSettings = document.createElement('div');
        subSettings.id = 'feed-subsettings';
        container.appendChild(subSettings);

        const sourceOptions = document.createElement('div');
        sourceOptions.id = 'feed-source-options';
        sourceOptions.className = 'feed-source-list';
        subSettings.appendChild(sourceOptions);

        // 与其他管理页一致：底部右下角一个圆形加号，点开后再显示输入表单。
        const buttonContainer = document.createElement('div');
        buttonContainer.className = 'settings-menu-button-container';
        const plusBtn = document.createElement('button');
        plusBtn.type = 'button';
        plusBtn.className = 'upload-btn settings-plus-btn';
        plusBtn.textContent = '+';
        plusBtn.title = '添加自定义引用';
        plusBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            this.openFeedCustomAddView();
        });
        buttonContainer.appendChild(plusBtn);
        subSettings.appendChild(buttonContainer);

        if (this._feedSourceSortable) {
            this._feedSourceSortable.destroy();
            this._feedSourceSortable = null;
        }
        this._feedSourceSortable = attachSortableList(sourceOptions, {
            itemSelector: '.feed-source-item',
            handleSelector: '.feed-drag-handle',
            onCommit: (items) => {
                const order = items
                    .map((item) => item.dataset.feedSource)
                    .filter(Boolean);
                if (!order.length) return;
                this.settings.feedSourceOrder = order;
                this.saveFeedSettings();
                this.refreshFeedSources();
            }
        });

        this.renderFeedSourceOptions();
        this.syncFeedSettingsUI();
        if (!skipAnimation) this.checkFeedAccounts(true);
        // 从子页返回：恢复之前的滚动位置；刚添加过引用则直接滚到新行。
        if (skipAnimation) {
            const listEl = document.getElementById('feed-source-options');
            if (listEl) {
                const pendingId = this._feedPendingCustomId;
                this._feedPendingCustomId = null;
                const row = pendingId &&
                    listEl.querySelector('[data-feed-custom-id="' + pendingId + '"]');
                if (row) {
                    row.scrollIntoView({ block: 'nearest' });
                } else if (typeof this._feedListScrollTop === 'number') {
                    listEl.scrollTop = this._feedListScrollTop;
                }
            }
        }
        this._feedListScrollTop = undefined;
    },
    /**
     * 账户页：只放该平台的个性化推荐开关，避免点箭头直接跳官网。
     */
    showFeedAccountSettingsInRightPanel(accountId) {
        const account = FEED_ACCOUNT_DEFS.find((item) => item.id === accountId);
        const rightPanel = document.getElementById('right-panel-upper');
        if (!account || !rightPanel) return;
        const modal = document.getElementById('settings-modal');
        if (modal) modal.classList.add('right-panel-open');
        // 子页沿用面板统一的 push 切换，避免内容硬切。
        this.panelTransition(rightPanel, 'push', () => {
            this.renderFeedAccountSettingsView(rightPanel, account);
        });
    },
    renderFeedAccountSettingsView(rightPanel, account) {
        rightPanel.dataset.subView = 'feed-account';
        rightPanel.textContent = '';

        const wrapper = document.createElement('div');
        wrapper.className = 'feed-settings-view';
        const container = document.createElement('div');
        container.className = 'settings-menu-container';
        wrapper.appendChild(container);
        rightPanel.appendChild(wrapper);

        const group = document.createElement('div');
        group.className = 'setting-group';
        const row = document.createElement('div');
        row.className = 'switch-label';
        const label = document.createElement('span');
        label.className = 'setting-label';
        label.textContent = account.name + '个性化推荐';

        const switchLabel = document.createElement('label');
        switchLabel.className = 'switch';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.dataset.feedPersonalizedSource = account.id;
        const map = this.settings.feedPersonalizedSources || {};
        input.checked = map[account.id] === true;
        const slider = document.createElement('span');
        slider.className = 'slider';

        switchLabel.appendChild(input);
        switchLabel.appendChild(slider);
        row.appendChild(label);
        row.appendChild(switchLabel);
        group.appendChild(row);
        container.appendChild(group);
    },
    /**
     * 自定义引用添加页：作为右面板子页 push 进入，返回时 pop 回来源列表。
     */
    openFeedCustomAddView() {
        const rightPanel = document.getElementById('right-panel-upper');
        if (!rightPanel) return;
        // 记录列表滚动位置，取消返回时原样恢复。
        const list = document.getElementById('feed-source-options');
        this._feedListScrollTop = list ? list.scrollTop : 0;
        const modal = document.getElementById('settings-modal');
        if (modal) modal.classList.add('right-panel-open');
        this.panelTransition(rightPanel, 'push', () => {
            this.renderFeedCustomAddView(rightPanel);
        });
    },
    renderFeedCustomAddView(rightPanel) {
        rightPanel.dataset.subView = 'feed-custom-add';
        rightPanel.textContent = '';

        const wrapper = document.createElement('div');
        wrapper.className = 'feed-settings-view feed-add-view';
        const container = document.createElement('div');
        container.className = 'settings-menu-container';
        wrapper.appendChild(container);
        rightPanel.appendChild(wrapper);

        const inputWrapper = document.createElement('div');
        inputWrapper.className = 'quick-links-input-wrapper';
        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.id = 'feed-custom-name';
        nameInput.className = 'setting-input';
        nameInput.placeholder = '名称';
        const urlInput = document.createElement('input');
        urlInput.type = 'url';
        urlInput.id = 'feed-custom-url';
        urlInput.className = 'setting-input';
        urlInput.placeholder = 'RSS 链接';
        inputWrapper.appendChild(nameInput);
        inputWrapper.appendChild(urlInput);

        const buttons = document.createElement('div');
        buttons.className = 'settings-menu-button-container';
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.textContent = '取消';
        cancelBtn.style.cssText = 'padding:8px 20px;border:1px solid var(--border-color);border-radius:12px;font-size:13px;color:var(--text-color);background:transparent;cursor:pointer;';
        const confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'settings-menu-confirm-primary';
        confirmBtn.textContent = '确定';
        buttons.appendChild(cancelBtn);
        buttons.appendChild(confirmBtn);

        cancelBtn.addEventListener('click', () => this.closeFeedCustomAddView());
        confirmBtn.addEventListener('click', () => {
            if (this.addFeedCustomSource(nameInput.value, urlInput.value)) {
                this.closeFeedCustomAddView();
            }
        });
        nameInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                urlInput.focus();
            }
        });
        urlInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                confirmBtn.click();
            }
        });

        container.appendChild(inputWrapper);
        container.appendChild(buttons);
        nameInput.focus();
    },
    closeFeedCustomAddView() {
        const rightPanel = document.getElementById('right-panel-upper');
        if (!rightPanel) return;
        this.panelTransition(rightPanel, 'pop', () => {
            this.showFeedSettingsInRightPanel(true);
        });
    },
    toggleFeedSource(id, next) {
        const enabled = Object.assign({}, this.settings.feedEnabledSources || {});
        const candidate = Object.assign({}, enabled, { [id]: next });
        if (!next && !this.hasEnabledBuiltinSource(candidate)) {
            this.showFeedNotice('至少保留一个引用源');
            this.renderFeedSourceOptions();
            return;
        }
        enabled[id] = next;
        this.settings.feedEnabledSources = enabled;
        this.saveFeedSettings();
        this.refreshFeedSources();
    },
    renderFeedSourceOptions() {
        const container = document.getElementById('feed-source-options');
        if (!container || !this.settings) return;

        const enabled = this.settings.feedEnabledSources || {};
        const order = Array.isArray(this.settings.feedSourceOrder) ? this.settings.feedSourceOrder : [];
        const rank = new Map(order.map((id, index) => [id, index]));
        const sources = FEED_SOURCE_DEFS.slice().sort((a, b) => {
            const ra = rank.has(a.id) ? rank.get(a.id) : Number.MAX_SAFE_INTEGER;
            const rb = rank.has(b.id) ? rank.get(b.id) : Number.MAX_SAFE_INTEGER;
            return ra - rb;
        });

        container.textContent = '';
        sources.forEach((source) => {
            // 与设置页其他开关行完全一致：setting-group + switch-label。
            const group = document.createElement('div');
            group.className = 'setting-group feed-source-item';
            group.dataset.feedSource = source.id;

            const row = document.createElement('div');
            row.className = 'switch-label';

            const handle = document.createElement('span');
            handle.className = 'material-icons quick-link-drag-handle feed-drag-handle';
            handle.textContent = 'drag_indicator';

            const name = document.createElement('span');
            name.className = 'setting-label feed-source-name';
            name.textContent = source.name;

            row.appendChild(handle);
            row.appendChild(name);

            const account = FEED_ACCOUNT_DEFS.find((item) => item.id === source.id);
            if (account) {
                const state = this._feedAccountState && this._feedAccountState[source.id];
                const arrow = document.createElement('button');
                arrow.type = 'button';
                arrow.className = 'feed-login-arrow' +
                    (state && state.logged === true ? ' online' : '');
                arrow.dataset.feedAccount = source.id;
                arrow.title = state && state.logged === true ? '已登录' : '个性化推荐';
                const arrowIcon = document.createElement('span');
                arrowIcon.className = 'material-icons';
                arrowIcon.textContent = 'chevron_right';
                arrow.appendChild(arrowIcon);
                row.appendChild(arrow);
            }

            const switchLabel = document.createElement('label');
            switchLabel.className = 'switch';
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.checked = enabled[source.id] !== false;
            input.dataset.feedSourceToggle = source.id;
            const slider = document.createElement('span');
            slider.className = 'slider';
            switchLabel.appendChild(input);
            switchLabel.appendChild(slider);
            row.appendChild(switchLabel);

            group.appendChild(row);
            container.appendChild(group);
        });

        // 自定义引用与内置来源同列展示，不再单独分组或加分隔标签。
        (this.settings.feedCustomSources || []).forEach((item) => {
            const group = document.createElement('div');
            group.className = 'setting-group feed-source-item feed-custom-source';
            group.dataset.feedCustomId = item.id;

            const row = document.createElement('div');
            row.className = 'switch-label';

            const name = document.createElement('span');
            name.className = 'setting-label feed-source-name';
            name.textContent = item.name || this.feedUrlHost(item.url) || '自定义引用';

            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'feed-custom-remove';
            remove.dataset.feedCustomRemove = item.id;
            remove.title = '删除';
            remove.setAttribute('aria-label', '删除');

            const removeIcon = document.createElement('span');
            removeIcon.className = 'material-icons';
            removeIcon.textContent = 'delete';
            remove.appendChild(removeIcon);

            row.appendChild(name);
            row.appendChild(remove);
            group.appendChild(row);
            container.appendChild(group);
        });
    },
    addFeedCustomSource(nameValue, urlValue) {
        const nameInput = document.getElementById('feed-custom-name');
        const urlInput = document.getElementById('feed-custom-url');
        const rawUrl = urlValue !== undefined ? urlValue : (urlInput ? urlInput.value : '');
        const url = String(rawUrl || '').trim();
        if (!this.isSafeFeedUrl(url)) {
            this.showFeedNotice('请输入有效的 http(s) RSS 链接');
            return false;
        }
        const list = Array.isArray(this.settings.feedCustomSources)
            ? this.settings.feedCustomSources.slice()
            : [];
        if (list.some((item) => item.url === url)) {
            this.showFeedNotice('该引用已存在');
            return false;
        }
        if (list.length >= 20) {
            this.showFeedNotice('自定义引用最多 20 个');
            return false;
        }

        const rawName = nameValue !== undefined ? nameValue : (nameInput ? nameInput.value : '');
        const name = String(rawName || '').trim() || this.feedUrlHost(url) || '自定义引用';
        list.push({ id: 'rss-' + Date.now(), name: name, url: url });
        this.settings.feedCustomSources = list;
        this.saveFeedSettings();
        // 返回列表后滚动到刚添加的这一行，避免用户以为没生效。
        this._feedPendingCustomId = list[list.length - 1].id;

        if (nameInput) nameInput.value = '';
        if (urlInput) urlInput.value = '';
        this.renderFeedSourceOptions();
        this.refreshFeedSources();
        this.showFeedNotice('已添加引用源');
        return true;
    },
    removeFeedCustomSource(id) {
        const list = (this.settings.feedCustomSources || []).filter((item) => item.id !== id);
        this.settings.feedCustomSources = list;
        this.saveFeedSettings();
        this.renderFeedSourceOptions();
        this.refreshFeedSources();
    },
    saveFeedSettings() {
        if (typeof this.saveSettings === 'function') this.saveSettings();
    },
    showFeedNotice(message) {
        if (typeof this.showNotification === 'function') {
            this.showNotification(message);
        }
    },
    async checkFeedAccounts(force) {
        if (typeof chrome === 'undefined' || !chrome.cookies) {
            return;
        }
        this._feedAccountState = this._feedAccountState || {};
        const now = Date.now();
        let changed = false;
        for (const account of FEED_ACCOUNT_DEFS) {
            const cached = this._feedAccountState[account.id];
            if (!force && cached && now - cached.ts < 60000) continue;
            const logged = await this.readFeedAccountCookie(account);
            if (!cached || cached.logged !== logged) changed = true;
            this._feedAccountState[account.id] = { logged: logged, ts: Date.now() };
        }
        // 只有登录状态真的变化时才重绘，避免返回时列表被重复重建、滚动跳动。
        if (changed && document.getElementById('feed-source-options')) this.renderFeedSourceOptions();
        // 登录完成后，已开启个性化的来源需要用账号数据重新取一次。
        if (changed && this.feedOpen) {
            Object.keys(this._feedAccountState).forEach((id) => {
                if (this.isFeedPersonalizedSource(id) && this._feedCache[id]) delete this._feedCache[id];
            });
            if (this.isFeedPersonalizedSource(this.feedActiveId)) {
                this.loadFeedSource(this.feedActiveId, true);
            }
        }
        if (this.feedOpen) this.updateFeedSubtitle();
    },
    readFeedAccountCookie(account) {
        return new Promise((resolve) => {
            let settled = false;
            const finish = (value) => {
                if (settled) return;
                settled = true;
                resolve(value);
            };
            try {
                const result = chrome.cookies.get(
                    { url: account.cookieUrl, name: account.cookieName },
                    (cookie) => finish(!!(cookie && cookie.value))
                );
                if (result && typeof result.then === 'function') {
                    result.then((cookie) => finish(!!(cookie && cookie.value))).catch(() => finish(null));
                }
            } catch (err) {
                finish(null);
            }
        });
    },
    readFeedCookieValue(url, name) {
        return new Promise((resolve) => {
            let settled = false;
            const finish = (value) => {
                if (settled) return;
                settled = true;
                resolve(value || '');
            };
            try {
                if (typeof chrome === 'undefined' || !chrome.cookies) {
                    finish('');
                    return;
                }
                const result = chrome.cookies.get({ url: url, name: name }, (cookie) => {
                    finish(cookie && cookie.value ? cookie.value : '');
                });
                if (result && typeof result.then === 'function') {
                    result.then((cookie) => finish(cookie && cookie.value ? cookie.value : ''))
                        .catch(() => finish(''));
                }
            } catch (err) {
                finish('');
            }
        });
    },
    async sha1Hex(text) {
        const data = new TextEncoder().encode(text);
        const buffer = await crypto.subtle.digest('SHA-1', data);
        return Array.from(new Uint8Array(buffer))
            .map((byte) => byte.toString(16).padStart(2, '0'))
            .join('');
    },
    /**
     * 给 YouTube / X 的账号接口补上 Referer 与 Origin。
     * 这两个站点会校验请求来源，扩展页默认没有 Referer、Origin 也是 chrome-extension://。
     */
    async ensureFeedRequestHeaders() {
        if (this._feedHeaderRulesReady) return;
        this._feedHeaderRulesReady = true;
        if (typeof chrome === 'undefined' || !chrome.declarativeNetRequest) return;

        const buildRules = (withOrigin) => {
            const makeRule = (id, domain, origin) => {
                const requestHeaders = [
                    { header: 'Referer', operation: 'set', value: origin + '/' }
                ];
                if (withOrigin) {
                    requestHeaders.push({ header: 'Origin', operation: 'set', value: origin });
                }
                return {
                    id: id,
                    priority: 1,
                    action: { type: 'modifyHeaders', requestHeaders: requestHeaders },
                    condition: { requestDomains: [domain], resourceTypes: ['xmlhttprequest'] }
                };
            };
            return [
                makeRule(9201, 'youtube.com', 'https://www.youtube.com'),
                makeRule(9202, 'x.com', 'https://x.com')
            ];
        };

        try {
            await chrome.declarativeNetRequest.updateSessionRules({
                removeRuleIds: [9201, 9202],
                addRules: buildRules(true)
            });
        } catch (err) {
            try {
                await chrome.declarativeNetRequest.updateSessionRules({
                    removeRuleIds: [9201, 9202],
                    addRules: buildRules(false)
                });
            } catch (e) {
                // 规则不可用时仍按原样请求，由接口结果决定是否可用。
            }
        }
    },
    loginFeedAccount(id) {
        const account = FEED_ACCOUNT_DEFS.find((item) => item.id === id);
        if (!account) return;
        window.open(account.url, '_blank', 'noopener,noreferrer');
        this.showFeedNotice('已打开' + account.name + '，登录后状态会自动更新');
        setTimeout(() => this.checkFeedAccounts(true), 2000);
        setTimeout(() => this.checkFeedAccounts(true), 8000);
    },
    async logoutFeedAccount(id) {
        const account = FEED_ACCOUNT_DEFS.find((item) => item.id === id);
        if (!account) return;
        try {
            if (typeof chrome !== 'undefined' && chrome.cookies) {
                await chrome.cookies.remove({ url: account.cookieUrl, name: account.cookieName });
            }
        } catch (err) {
            // 删除失败时交给下次状态检测。
        }
        await this.checkFeedAccounts(true);
    },
    // ---------- 文本与图片工具 ----------

    feedNodeText(node, tagName) {
        const el = node.getElementsByTagName(tagName)[0];
        return el && el.textContent ? el.textContent.trim() : '';
    },
    feedNodeImage(node) {
        const direct = this.feedNodeText(node, 'News:Image');
        if (direct) return direct;

        const media = node.getElementsByTagName('media:content')[0] ||
            node.getElementsByTagName('media:thumbnail')[0];
        if (media) {
            const url = media.getAttribute('url');
            if (url) return url;
        }

        const enclosure = node.getElementsByTagName('enclosure')[0];
        if (enclosure) {
            const url = enclosure.getAttribute('url');
            if (url) return url;
        }
        return '';
    },
    extractFeedHtmlImage(html) {
        if (!html) return '';
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const img = doc.querySelector('img');
        return img ? (img.getAttribute('src') || '') : '';
    },
    stripFeedTags(text) {
        if (!text) return '';
        const doc = new DOMParser().parseFromString(text, 'text/html');
        return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
    },
    trimFeedText(text, max) {
        const value = String(text || '').trim();
        if (!max || value.length <= max) return value;
        return value.slice(0, max).replace(/\s+\S*$/, '') + '…';
    },
    formatFeedCount(value) {
        const num = Number(value);
        if (!num || num < 0) return '';
        if (num >= 100000000) return (num / 100000000).toFixed(1) + '亿';
        if (num >= 10000) return Math.round(num / 10000) + '万';
        return String(num);
    },
    formatFeedTime(value) {
        if (!value) return '';
        const date = new Date(value);
        if (isNaN(date.getTime())) return '';
        const mm = String(date.getMonth() + 1).padStart(2, '0');
        const dd = String(date.getDate()).padStart(2, '0');
        const hh = String(date.getHours()).padStart(2, '0');
        const mi = String(date.getMinutes()).padStart(2, '0');
        return mm + '-' + dd + ' ' + hh + ':' + mi;
    },
    isSafeFeedUrl(url) {
        if (!url) return false;
        try {
            const parsed = new URL(url, window.location.href);
            return parsed.protocol === 'http:' || parsed.protocol === 'https:';
        } catch (err) {
            return false;
        }
    },
    escapeFeedHTML(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }
};
