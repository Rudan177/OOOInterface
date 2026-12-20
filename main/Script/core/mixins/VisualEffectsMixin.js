/**
 * 高级视觉效果：粒子、环境光晕与鼠标跟随光照的创建、启动和停止，按配色配置着色。
 * 由 main.js 通过 Object.assign 挂载到 OOOInterface.prototype。
 */

const POINTER_EDGE_SELECTOR = [
    '.search-container',
    '.engine-btn',
    '.quick-access-btn',
    '.quick-access-sidebar-link',
    '.quick-access-sidebar-add-btn',
    '.quick-link-edit-save-btn',
    '.quick-link-edit-cancel-btn',
    '.search-command-item',
    '.search-history-item',
    '.widget-card',
    '.select-selected',
    '.apply-btn',
    '.reset-btn',
    '.close-btn',
    '.header-action-btn',
    '.settings-plus-btn',
    // 底部铭牌是 div，不在下面的 button 兜底里，必须单独列出才有光照。
    '.ooo-badge',
    'button:not(.ooo-badge):not(.ocp-player-cover):not(.ocp-play-btn)'
].join(',');

export const VisualEffectsMixin = {
    syncSimpleVisualMode() {
        this.settings.simpleVisualMode = !!(this.settings.hideNotifications
            || (this.settings.hideInfoPopup && this.settings.hideInfoPopup.enabled)
            || this.settings.hiddenBadge);
    },
    initAdvancedVisualEffects() {
        // 创建粒子容器。
        if (!document.getElementById('particles-container')) {
            const particlesContainer = document.createElement('div');
            particlesContainer.id = 'particles-container';
            document.body.appendChild(particlesContainer);
        }

        // 创建光晕容器。
        if (!document.getElementById('glow-orbs-container')) {
            const glowOrbsContainer = document.createElement('div');
            glowOrbsContainer.id = 'glow-orbs-container';
            document.body.appendChild(glowOrbsContainer);
        }

        // 初始化粒子。
        this.particles = [];
        this.glowOrbs = [];
        this.particleInterval = null;
        this.isAdvancedEffectsActive = false;
        this.initPointerEdgeLight();

        // 动态模糊开启时立即预启动动画，等待 DOM 就绪后再启动。
        if (this.settings.dynamicBlur) {
            requestAnimationFrame(() => {
                this.startAdvancedVisualEffects();
            });
        }
    },
    initPointerEdgeLight() {
        if (this._pointerEdgeLightBound) return;
        this._pointerEdgeLightBound = true;

        let frame = null;
        let pointer = null;
        let currentTarget = null;
        let currentRect = null;
        let currentRimX = '';
        let currentRimY = '';
        let currentGlowTransform = '';
        let currentRadius = '';
        let glow = null;
        let edgeFrame = null;

        const effectsEnabled = () => !!(this.settings.dynamicBlur && this.settings.enhancedDisplay);

        // 元素直接挂在 body 下，样式与原因见 styles.css 的鼠标跟随光照。
        const ensureElements = () => {
            if (glow && glow.isConnected && edgeFrame && edgeFrame.isConnected) return;
            glow = document.createElement('div');
            glow.className = 'pointer-edge-glow';
            edgeFrame = document.createElement('div');
            edgeFrame.className = 'pointer-edge-frame';
            // 描边与贴边柔光各自带 mask，mask 会连同子元素一起裁，所以并排挂在 frame 里。
            for (const className of ['pointer-edge-rim', 'pointer-edge-bloom']) {
                const layer = document.createElement('div');
                layer.className = className;
                edgeFrame.appendChild(layer);
            }
            document.body.append(glow, edgeFrame);
            currentTarget = null;
            currentRect = null;
            currentRimX = '';
            currentRimY = '';
            currentGlowTransform = '';
            currentRadius = '';
        };

        const clearTarget = () => {
            if (glow) glow.classList.remove('is-active');
            if (edgeFrame) edgeFrame.classList.remove('is-active');
            currentTarget = null;
            currentRect = null;
        };

        const hasChromaticVisual = (element) => {
            const style = getComputedStyle(element);
            const hasChromaticColor = (value) => {
                const color = value.match(/[\d.]+/g);
                if (!color || color.length < 3) return false;
                const values = color.slice(0, 3).map(Number);
                return Math.max(...values) - Math.min(...values) >= 18;
            };
            return hasChromaticColor(style.backgroundColor)
                || hasChromaticColor(style.borderTopColor)
                || style.backgroundImage.includes('gradient');
        };

        const isDisabled = (element) => element.matches(':disabled')
            || element.getAttribute('aria-disabled') === 'true';

        // 把圆角计算值按 CSS 简写规则展开成「左上 右上 右下 左下」四个值，
        // 并按 scale 放大其中的长度；百分比原样保留。
        const expandCorners = (radius, scale) => {
            const [a, b = a, c = a, d = b] = radius.trim().split(/\s+/);
            return [a, b, c, d].map((token) => {
                const value = parseFloat(token);
                return scale === 1 || token.endsWith('%') || !Number.isFinite(value) ? token : (value * scale).toFixed(2) + 'px';
            });
        };

        // 指针下的控件每帧重新判定，不沿用上一帧的结果。
        const resolveTarget = () => {
            const source = document.elementFromPoint(pointer.clientX, pointer.clientY);
            const target = source && source.closest(POINTER_EDGE_SELECTOR);
            return target && !isDisabled(target) ? target : null;
        };

        // 光亮着的时候每帧跟一次。指针不动时它下方的内容也会变：点击后菜单收起、面板切换、
        // 控件变色或被禁用。只在指针移动时判定的话，光会留在已经消失的控件上，
        // 配色也会停在切换之前的判定结果上。
        const tick = () => {
            frame = null;
            if (!pointer || !effectsEnabled()) {
                clearTarget();
                return;
            }

            const target = resolveTarget();
            if (!target) {
                clearTarget();
                return;
            }

            const rect = target.getBoundingClientRect();
            if (!(rect.width > 0 && rect.height > 0)) {
                clearTarget();
                return;
            }

            ensureElements();

            if (currentTarget !== target) {
                currentTarget = target;
                currentRect = null;
            }

            const style = getComputedStyle(target);
            // 聚焦搜索展开下拉时，搜索框与下拉拼成一张卡片：框的下沿被拉平、下边框也去掉了，
            // 不再是边缘。光照范围取整张卡片，圆角上沿用搜索框、下沿用下拉，
            // 否则会在拼接处画出一条不存在的亮线。
            const panel = target.classList.contains('search-container')
                && style.borderBottomLeftRadius === '0px'
                && style.borderBottomRightRadius === '0px'
                ? document.querySelector('.search-history-container.show, .search-command-container.show')
                : null;
            const panelRect = panel ? panel.getBoundingClientRect() : null;
            const frameRect = panelRect ? {
                left: Math.min(rect.left, panelRect.left),
                top: Math.min(rect.top, panelRect.top),
                width: Math.max(rect.right, panelRect.right) - Math.min(rect.left, panelRect.left),
                height: Math.max(rect.bottom, panelRect.bottom) - Math.min(rect.top, panelRect.top)
            } : rect;

            // 圆角每帧重新读取：同一个控件的圆角会在悬停期间变化（聚焦搜索展开历史时搜索框下沿会拉平）。
            // 控件被 transform 缩放时（聚焦搜索会把搜索框放大），圆角按同一比例放大，
            // 否则边缘光在四角会切进控件内部。
            const scale = target.offsetWidth ? Math.round(rect.width / target.offsetWidth * 1000) / 1000 : 1;
            const corners = expandCorners(style.borderRadius, scale);
            if (panel) corners.splice(2, 2, ...expandCorners(getComputedStyle(panel).borderRadius, 1).slice(2));
            const borderRadius = corners.join(' ');
            if (borderRadius !== currentRadius) {
                currentRadius = borderRadius;
                edgeFrame.style.borderRadius = borderRadius;
            }

            // 配色每帧重新判定：控件会在悬停期间变色，例如点击后变成选中态。
            const themeColored = hasChromaticVisual(target);
            glow.classList.toggle('is-neutral', !themeColored);
            edgeFrame.classList.toggle('is-neutral', !themeColored);

            // 几何与圆心只在变化时重写：指针在同一个控件里移动时只改渐变圆心与 glow 的位移。
            if (!currentRect
                || currentRect.left !== frameRect.left
                || currentRect.top !== frameRect.top
                || currentRect.width !== frameRect.width
                || currentRect.height !== frameRect.height) {
                currentRect = { left: frameRect.left, top: frameRect.top, width: frameRect.width, height: frameRect.height };
                edgeFrame.style.left = frameRect.left + 'px';
                edgeFrame.style.top = frameRect.top + 'px';
                edgeFrame.style.width = frameRect.width + 'px';
                edgeFrame.style.height = frameRect.height + 'px';
            }

            const rimX = (pointer.clientX - frameRect.left).toFixed(2) + 'px';
            const rimY = (pointer.clientY - frameRect.top).toFixed(2) + 'px';
            if (rimX !== currentRimX) {
                currentRimX = rimX;
                edgeFrame.style.setProperty('--rim-x', rimX);
            }
            if (rimY !== currentRimY) {
                currentRimY = rimY;
                edgeFrame.style.setProperty('--rim-y', rimY);
            }
            const glowTransform = `translate3d(${pointer.clientX.toFixed(2)}px, ${pointer.clientY.toFixed(2)}px, 0)`;
            if (glowTransform !== currentGlowTransform) {
                currentGlowTransform = glowTransform;
                glow.style.transform = glowTransform;
            }
            glow.classList.add('is-active');
            edgeFrame.classList.add('is-active');

            frame = requestAnimationFrame(tick);
        };

        const handlePointerMove = (event) => {
            if (event.pointerType === 'touch') return;
            pointer = { clientX: event.clientX, clientY: event.clientY };
            if (!effectsEnabled()) {
                clearPointerLight();
                return;
            }
            if (!frame) frame = requestAnimationFrame(tick);
        };

        // 指针不动而内容在指针下方滚动（面板内滚动、列表滚动）时，光要跟着指针下的控件走。
        const follow = () => {
            if (pointer && effectsEnabled() && !frame) frame = requestAnimationFrame(tick);
        };

        const clearPointerLight = () => {
            pointer = null;
            if (frame) {
                cancelAnimationFrame(frame);
                frame = null;
            }
            clearTarget();
        };

        document.addEventListener('pointermove', handlePointerMove, { passive: true });
        document.addEventListener('scroll', follow, { capture: true, passive: true });
        document.addEventListener('pointerout', (event) => {
            if (!event.relatedTarget) clearPointerLight();
        });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) clearPointerLight();
        });
        window.addEventListener('blur', clearPointerLight);

        this._pointerEdgeSync = () => {
            if (!effectsEnabled()) clearPointerLight();
        };
    },
    syncPointerEdgeLight() {
        if (this._pointerEdgeSync) this._pointerEdgeSync();
    },
    startAdvancedVisualEffects() {
        if (this.isAdvancedEffectsActive) return;
        this.isAdvancedEffectsActive = true;

        // 立即创建光晕。
        this.createGlowOrbs();
    },
    stopAdvancedVisualEffects() {
        this.isAdvancedEffectsActive = false;

        // 停止粒子生成。
        if (this.particleInterval) {
            clearInterval(this.particleInterval);
            this.particleInterval = null;
        }

        // 移除所有粒子。
        const particlesContainer = document.getElementById('particles-container');
        if (particlesContainer) {
            particlesContainer.innerHTML = '';
        }

        // 移除所有光晕。
        const glowOrbsContainer = document.getElementById('glow-orbs-container');
        if (glowOrbsContainer) {
            glowOrbsContainer.innerHTML = '';
        }

        this.particles = [];
        this.glowOrbs = [];
    },
    createParticle() {
        const container = document.getElementById('particles-container');
        if (!container) return;

        // 限制同时存在的粒子数量，避免性能问题。
        if (container.children.length >= 20) return;

        const particle = document.createElement('div');
        particle.className = 'particle';

        // 随机属性，以减少计算量。
        const size = Math.random() * 6 + 2;
        const left = Math.random() * 100;
        const duration = Math.random() * 8 + 6; // 缩短动画时间
        const delay = Math.random() * 2;
        const colorConfig = this.getColorConfig();
        const hue = colorConfig.particleHueMin + Math.random() * colorConfig.particleHueRange;
        const saturation = colorConfig.particleSaturation || 80;

        // 直接写入内联样式。
        particle.style.width = `${size}px`;
        particle.style.height = `${size}px`;
        particle.style.left = `${left}%`;
        particle.style.background = `radial-gradient(circle, hsla(${hue}, ${saturation}%, 70%, 0.8) 0%, hsla(${hue}, ${saturation}%, 70%, 0) 70%)`;
        particle.style.animationDuration = `${duration}s`;
        particle.style.animationDelay = `${delay}s`;
        particle.style.boxShadow = `0 0 ${size * 2}px hsla(${hue}, ${saturation}%, 70%, 0.5)`;

        // 插入操作放到下一帧执行。
        requestAnimationFrame(() => {
            container.appendChild(particle);
        });

        // 动画结束后移除粒子。
        setTimeout(() => {
            if (particle.parentNode) {
                particle.parentNode.removeChild(particle);
            }
        }, (duration + delay) * 1000);
    },
    createGlowOrbs() {
        const container = document.getElementById('glow-orbs-container');
        if (!container) return;

        // 清空现有光晕。
        container.innerHTML = '';

        const colorConfig = this.getColorConfig();
        const colors = colorConfig.glowOrbs;

        for (let i = 0; i < 4; i++) {
            const orb = document.createElement('div');
            orb.className = 'glow-orb';

            const size = Math.random() * 180 + 240;
            const left = Math.random() * 80 + 10;
            const top = Math.random() * 80 + 10;
            const delay = Math.random() * -20;

            // 柔边由渐变自身绘制：本色按衰减曲线渐变到同色但 alpha 为 0。
            // 不要改回 `background: ${colors[i]}` 加 CSS 的 filter: blur(60px)：带滤镜的动画元素
            // 每帧都要重算，实测 60fps 会掉到 20fps（详见 styles.css 中 .glow-orb 的注释）。
            // 透明端必须写 rgba(r, g, b, 0) 而不是 `transparent`：后者是 rgba(0, 0, 0, 0)，
            // 与本色的插值会经过灰色，光晕边缘发脏。
            const color = colors[i];
            const alphaMatch = color.match(/([\d.]+)\s*\)$/);
            const prefix = color.replace(/[\d.]+\s*\)$/, '');
            // 衰减按 (1 - t)² 采样成 9 个色标：核心更亮，外圈拖出更长的柔光，没有可见的圆盘边缘；
            // 只取 3 个中间色标时，线性分段在每个折点处都会显出一圈环带。
            // 主题文件里的色值若不是 rgba(...) 结尾，解析不出 alpha，退回两色标的线性衰减。
            let gradient = `radial-gradient(circle, ${color} 0%, ${prefix}0) 70%)`;
            if (alphaMatch) {
                const stop = (ratio) => prefix + (parseFloat(alphaMatch[1]) * ratio).toFixed(3) + ')';
                const steps = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
                const stops = steps.map((t) => `${stop((1 - t) * (1 - t))} ${t * 100}%`).join(', ');
                gradient = `radial-gradient(circle, ${stops})`;
            }

            orb.style.cssText = `
                width: ${size}px;
                height: ${size}px;
                left: ${left}%;
                top: ${top}%;
                background: ${gradient};
                animation-delay: ${delay}s;
            `;

            container.appendChild(orb);
            this.glowOrbs.push(orb);
        }
    },
};
