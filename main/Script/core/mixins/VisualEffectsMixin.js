/**
 * 高级视觉效果：粒子、环境光晕与鼠标跟随边缘光的创建、启动和停止，按配色配置着色。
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
        let pending = null;
        let currentTarget = null;

        const effectsEnabled = () => !!(this.settings.dynamicBlur && this.settings.enhancedDisplay);

        const clearTarget = () => {
            if (!currentTarget) return;
            currentTarget.classList.remove('pointer-edge-light');
            currentTarget.classList.remove('pointer-edge-neutral');
            currentTarget.classList.remove('pointer-edge-accent');
            if (currentTarget.dataset.pointerEdgePositionChanged === 'true') {
                currentTarget.style.position = currentTarget.dataset.pointerEdgePreviousPosition || '';
            }
            delete currentTarget.dataset.pointerEdgePositionChanged;
            delete currentTarget.dataset.pointerEdgePreviousPosition;
            currentTarget = null;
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

        const flush = () => {
            frame = null;
            if (!effectsEnabled()) {
                clearTarget();
                return;
            }
            if (!pending) return;

            const { target, clientX, clientY } = pending;
            if (!target || !target.isConnected) {
                clearTarget();
                return;
            }

            const rect = target.getBoundingClientRect();
            if (!(rect.width > 0 && rect.height > 0)) {
                clearTarget();
                return;
            }

            if (currentTarget !== target) {
                clearTarget();
                currentTarget = target;
                const computedPosition = getComputedStyle(target).position;
                if (computedPosition === 'static') {
                    target.dataset.pointerEdgePositionChanged = 'true';
                    target.dataset.pointerEdgePreviousPosition = target.style.position || '';
                    target.style.position = 'relative';
                }
                target.classList.add('pointer-edge-light');
                const themeColored = hasChromaticVisual(target);
                target.classList.toggle('pointer-edge-neutral', !themeColored);
                target.classList.toggle('pointer-edge-accent', themeColored);
            }

            const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
            const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
            target.style.setProperty('--pointer-edge-x', x.toFixed(2) + '%');
            target.style.setProperty('--pointer-edge-y', y.toFixed(2) + '%');
        };

        const handlePointerMove = (event) => {
            if (event.pointerType === 'touch') return;
            if (!effectsEnabled()) {
                pending = null;
                clearTarget();
                return;
            }

            const source = event.target instanceof Element ? event.target : null;
            const target = source && source.closest(POINTER_EDGE_SELECTOR);
            const disabled = target && (target.matches(':disabled') || target.getAttribute('aria-disabled') === 'true');
            pending = {
                target: disabled ? null : target,
                clientX: event.clientX,
                clientY: event.clientY
            };
            if (!frame) frame = requestAnimationFrame(flush);
        };

        const clearPointerLight = () => {
            pending = null;
            if (frame) {
                cancelAnimationFrame(frame);
                frame = null;
            }
            clearTarget();
        };

        document.addEventListener('pointermove', handlePointerMove, { passive: true });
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

            const size = Math.random() * 150 + 120;
            const left = Math.random() * 80 + 10;
            const top = Math.random() * 80 + 10;
            const delay = Math.random() * -20;

            // 柔边由渐变自身绘制：本色渐变到同色但 alpha 为 0。
            // 不要改回 `background: ${colors[i]}` 加 CSS 的 filter: blur(60px)：带滤镜的动画元素
            // 每帧都要重算，实测 60fps 会掉到 20fps（详见 styles.css 中 .glow-orb 的注释）。
            // 透明端必须写 rgba(r, g, b, 0) 而不是 `transparent`：后者是 rgba(0, 0, 0, 0)，
            // 与本色的插值会经过灰色，光晕边缘发脏。
            const fade = colors[i].replace(/[\d.]+\s*\)$/, '0)');

            orb.style.cssText = `
                width: ${size}px;
                height: ${size}px;
                left: ${left}%;
                top: ${top}%;
                background: radial-gradient(circle, ${colors[i]} 0%, ${fade} 70%);
                animation-delay: ${delay}s;
            `;

            container.appendChild(orb);
            this.glowOrbs.push(orb);
        }
    },
};
