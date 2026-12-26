if ('scrollRestoration' in window.history) {
    window.history.scrollRestoration = 'manual';
}

document.addEventListener('DOMContentLoaded', () => {
    if (window.__myToolsBaseInitialized) {
        return;
    }
    window.__myToolsBaseInitialized = true;

    const body = document.body;

    function setupScrollPositionPersistence() {
        if (window.location.hash) {
            return;
        }

        const storageKey = `myToolsScrollPosition:${window.location.pathname}${window.location.search}`;
        let restoreActive = false;
        let restoreFrame = null;
        let restoreObserver = null;
        let restoreTimeout = null;
        let saveFrame = null;

        function readStoredPosition() {
            try {
                const position = JSON.parse(window.sessionStorage.getItem(storageKey));
                if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y)) {
                    return null;
                }

                return {
                    x: Math.max(0, position.x),
                    y: Math.max(0, position.y),
                };
            } catch (error) {
                return null;
            }
        }

        function savePosition() {
            try {
                window.sessionStorage.setItem(storageKey, JSON.stringify({
                    x: window.scrollX,
                    y: window.scrollY,
                }));
            } catch (error) {
            }
        }

        function cancelRestoreForScrollKey(event) {
            if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) {
                stopRestore();
            }
        }

        function stopRestore() {
            restoreActive = false;
            window.cancelAnimationFrame(restoreFrame);
            window.clearTimeout(restoreTimeout);
            restoreObserver?.disconnect();
            window.removeEventListener('keydown', cancelRestoreForScrollKey);
        }

        const storedPosition = readStoredPosition();

        if (storedPosition && (storedPosition.x > 0 || storedPosition.y > 0)) {
            restoreActive = true;

            const restorePosition = () => {
                if (!restoreActive || restoreFrame !== null) {
                    return;
                }

                restoreFrame = window.requestAnimationFrame(() => {
                    restoreFrame = null;
                    if (restoreActive) {
                        window.scrollTo({
                            left: storedPosition.x,
                            top: storedPosition.y,
                            behavior: 'auto',
                        });
                    }
                });
            };

            restorePosition();
            window.addEventListener('load', restorePosition, { once: true });

            if ('ResizeObserver' in window) {
                restoreObserver = new ResizeObserver(restorePosition);
                restoreObserver.observe(document.body);
            }

            restoreTimeout = window.setTimeout(stopRestore, 2000);

            ['wheel', 'touchstart', 'pointerdown'].forEach((eventName) => {
                window.addEventListener(eventName, stopRestore, { passive: true, once: true });
            });

            window.addEventListener('keydown', cancelRestoreForScrollKey);
        }

        window.addEventListener('scroll', () => {
            if (restoreActive || saveFrame !== null) {
                return;
            }

            saveFrame = window.requestAnimationFrame(() => {
                saveFrame = null;
                savePosition();
            });
        }, { passive: true });

        window.addEventListener('pagehide', () => {
            stopRestore();
            savePosition();
        });
    }

    setupScrollPositionPersistence();
    const mobileHeaderStorageKey = 'myToolsMobileHeaderVisible';

    if (body.classList.contains('has-mobile-bottom-nav')) {
        try {
            if (window.localStorage.getItem(mobileHeaderStorageKey) === 'true') {
                body.classList.add('mobile-header-visible');
            }
        } catch (error) {
        }
    }

    const fixedHeader = document.querySelector('body > nav:not(.mobile-bottom-nav)');

    function syncFixedHeaderOffset() {
        if (!fixedHeader) {
            return;
        }

        document.documentElement.style.setProperty('--nav-height', `${fixedHeader.offsetHeight}px`);
    }

    syncFixedHeaderOffset();
    window.addEventListener('resize', syncFixedHeaderOffset);

    if ('ResizeObserver' in window) {
        if (fixedHeader) {
            new ResizeObserver(syncFixedHeaderOffset).observe(fixedHeader);
        }
    }

    function setMobileHeaderVisible(isVisible, persist = true) {
        body.classList.toggle('mobile-header-visible', isVisible);

        document.querySelectorAll('[data-toggle-mobile-header]').forEach((button) => {
            const label = isVisible
                ? (button.dataset.mobileHeaderHideLabel || 'Header ausblenden')
                : (button.dataset.mobileHeaderShowLabel || 'Header einblenden');

            button.setAttribute('aria-pressed', String(isVisible));
            button.setAttribute('aria-label', label);
            button.setAttribute('title', label);
        });

        if (persist) {
            try {
                window.localStorage.setItem(mobileHeaderStorageKey, String(isVisible));
            } catch (error) {
            }
        }

        syncFixedHeaderOffset();
        window.requestAnimationFrame(syncFixedHeaderOffset);
    }

    document.querySelectorAll('[data-toggle-mobile-header]').forEach((button) => {
        button.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            closeAllDropdowns();
            closeGlobalSearch();
            setMobileHeaderVisible(!body.classList.contains('mobile-header-visible'));
        });
    });
    setMobileHeaderVisible(body.classList.contains('mobile-header-visible'), false);

    function hydrateDeferredImages(root = document) {
        root.querySelectorAll('img.js-deferred-image[data-src]').forEach((image) => {
            const source = image.dataset.src;
            const sourceSet = image.dataset.srcset;

            if (!source) {
                return;
            }

            if (sourceSet) {
                image.srcset = sourceSet;
                image.removeAttribute('data-srcset');
            }

            image.src = source;
            image.removeAttribute('data-src');
            image.classList.remove('js-deferred-image');
        });
    }

    document.querySelectorAll('.js-obfuscated-email[data-email-local][data-email-domain]').forEach((element) => {
        const local = element.dataset.emailLocal || '';
        const domain = element.dataset.emailDomain || '';

        if (local && domain) {
            element.textContent = `${local}@${domain}`;
        }
    });

    const themePresetStorageKey = 'themePreset';
    const legacyThemeStorageKey = 'customTheme';
    const legacyThemePresetStorageKey = 'customThemePreset';
    const legacyThemeSlotsStorageKey = 'customThemeSlots';
    const themeDisplayOptionsStorageKey = 'customThemeDisplayOptions';

    const displayOptionControls = {
        backgroundEffect: { id: 'theme-pattern-toggle', className: 'theme-pattern-mode' },
        highContrast: { id: 'theme-contrast-toggle', className: 'theme-high-contrast-mode' },
        reducedMotion: { id: 'theme-motion-toggle', className: 'theme-reduced-motion-mode' },
    };

    const deprecatedDisplayOptionClasses = [
        'theme-compact-mode',
        'theme-large-text-mode',
    ];

    const defaultTheme = {
        navStart: '#1a56d6',
        navEnd: '#5aadee',
        pageBgLight: '#dce5f5',
        pageBgDark: '#12151f',
        cardBg: '#ffffff',
        footerBg: '#ffffff',
        radius: 22,
    };

    const darkDefaultTheme = {
        navStart: '#0e2d6e',
        navEnd: '#2a6ea0',
        pageBgLight: '#dce5f5',
        pageBgDark: '#12151f',
        cardBg: '#1c2231',
        footerBg: '#1a1d2b',
        radius: 22,
    };

    const themePresets = {
        light: {
            sky: defaultTheme,
            forest: {
                navStart: '#0f766e',
                navEnd: '#34d399',
                pageBgLight: '#dff3ec',
                pageBgDark: '#0f1f1b',
                cardBg: '#f7fffb',
                footerBg: '#f7fffb',
            },
            rose: {
                navStart: '#be185d',
                navEnd: '#fb7185',
                pageBgLight: '#f8dfe8',
                pageBgDark: '#21121b',
                cardBg: '#fff7fa',
                footerBg: '#fff7fa',
            },
            graphite: {
                navStart: '#111827',
                navEnd: '#64748b',
                pageBgLight: '#e2e8f0',
                pageBgDark: '#111827',
                cardBg: '#f8fafc',
                footerBg: '#f8fafc',
            },
            violet: {
                navStart: '#6d28d9',
                navEnd: '#a78bfa',
                pageBgLight: '#ede9fe',
                pageBgDark: '#171026',
                cardBg: '#faf5ff',
                footerBg: '#f5f3ff',
            },
            sunset: {
                navStart: '#ea580c',
                navEnd: '#facc15',
                pageBgLight: '#ffedd5',
                pageBgDark: '#1f130d',
                cardBg: '#fff7ed',
                footerBg: '#fff7ed',
            },
            'lunora-theme': {
                navStart: '#9b6b38',
                navEnd: '#d6ad73',
                pageBgLight: '#f4f1e8',
                pageBgDark: '#19100a',
                cardBg: '#fffaf4',
                footerBg: '#f8efe3',
                radius: 24,
                bodyClass: 'theme-lunora-mode',
            },
        },
        dark: {
            sky: darkDefaultTheme,
            forest: {
                navStart: '#064e3b',
                navEnd: '#047857',
                pageBgLight: '#dff3ec',
                pageBgDark: '#0f1f1b',
                cardBg: '#13231f',
                footerBg: '#13231f',
            },
            rose: {
                navStart: '#831843',
                navEnd: '#be185d',
                pageBgLight: '#f8dfe8',
                pageBgDark: '#21121b',
                cardBg: '#2a1621',
                footerBg: '#2a1621',
            },
            graphite: {
                navStart: '#020617',
                navEnd: '#334155',
                pageBgLight: '#e2e8f0',
                pageBgDark: '#111827',
                cardBg: '#1f2937',
                footerBg: '#1f2937',
            },
            violet: {
                navStart: '#4c1d95',
                navEnd: '#7c3aed',
                pageBgLight: '#ede9fe',
                pageBgDark: '#171026',
                cardBg: '#211734',
                footerBg: '#211734',
            },
            sunset: {
                navStart: '#7c2d12',
                navEnd: '#c2410c',
                pageBgLight: '#ffedd5',
                pageBgDark: '#1f130d',
                cardBg: '#2c1a10',
                footerBg: '#2c1a10',
            },
            'lunora-theme': {
                navStart: '#b78a55',
                navEnd: '#e7c894',
                pageBgLight: '#f4f1e8',
                pageBgDark: '#19100a',
                cardBg: '#251d16',
                footerBg: '#1f1812',
                radius: 24,
                bodyClass: 'theme-lunora-mode',
            },
        },
    };

    const themeCssProperties = [
        '--theme-nav-start',
        '--theme-nav-end',
        '--theme-accent-start',
        '--theme-accent-end',
        '--theme-accent-text',
        '--theme-accent-rgb',
        '--theme-accent-end-rgb',
        '--theme-page-bg',
        '--theme-footer-bg',
        '--theme-card-bg',
        '--theme-card-text',
        '--theme-card-radius',
        '--theme-text',
        '--theme-footer-text',
        '--theme-footer-border',
        '--theme-nav-shadow',
    ];

    const completeThemeClasses = ['theme-lunora-mode'];

    function currentMode() {
        return body.classList.contains('dark-mode') ? 'dark' : 'light';
    }

    function defaultThemeForMode() {
        return currentMode() === 'dark' ? darkDefaultTheme : defaultTheme;
    }

    function hexToRgb(hex) {
        const normalized = hex.replace('#', '');
        const value = parseInt(normalized, 16);

        return {
            r: (value >> 16) & 255,
            g: (value >> 8) & 255,
            b: value & 255,
        };
    }

    function colorDistance(hexA, hexB) {
        const a = hexToRgb(hexA);
        const b = hexToRgb(hexB);

        return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b);
    }

    function readableTextColor(backgroundColor) {
        return colorDistance(backgroundColor, '#ffffff') < 210 ? '#1a202c' : '#e2e8f0';
    }

    function rgbString(hex) {
        const { r, g, b } = hexToRgb(hex);

        return `${r}, ${g}, ${b}`;
    }

    function normalizePresetTheme(preset) {
        return { ...defaultThemeForMode(), ...(preset || {}) };
    }

    function presetExists(presetName) {
        return Boolean(presetName && themePresets.light[presetName] && themePresets.dark[presetName]);
    }

    function themePageBgForMode(theme) {
        return currentMode() === 'dark'
            ? (theme.pageBgDark || darkDefaultTheme.pageBgDark)
            : (theme.pageBgLight || defaultTheme.pageBgLight);
    }

    function updateActivePresetButton(presetName) {
        document.querySelectorAll('.theme-preset').forEach((button) => {
            const isActive = Boolean(presetName && button.dataset.preset === presetName);
            button.classList.toggle('is-active', isActive);
            button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });

        document.querySelectorAll('[data-theme-remaster]').forEach((button) => {
            const isActive = Boolean(presetName && button.dataset.themeRemaster === presetName);
            button.classList.toggle('is-active', isActive);
            button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });
    }

    function applyPresetTheme(presetName) {
        if (!presetExists(presetName)) {
            clearPresetTheme();
            return;
        }

        const completeTheme = normalizePresetTheme(themePresets[currentMode()][presetName]);
        const pageBackground = themePageBgForMode(completeTheme);
        const cardBackground = completeTheme.cardBg || completeTheme.footerBg || '#ffffff';

        completeThemeClasses.forEach((className) => body.classList.remove(className));

        if (completeTheme.bodyClass) {
            body.classList.add(completeTheme.bodyClass);
        }

        body.classList.add('custom-theme');
        document.documentElement.style.setProperty('--theme-nav-start', completeTheme.navStart);
        document.documentElement.style.setProperty('--theme-nav-end', completeTheme.navEnd);
        document.documentElement.style.setProperty('--theme-accent-start', completeTheme.navStart);
        document.documentElement.style.setProperty('--theme-accent-end', completeTheme.navEnd);
        document.documentElement.style.setProperty('--theme-accent-text', readableTextColor(completeTheme.navStart));
        document.documentElement.style.setProperty('--theme-accent-rgb', rgbString(completeTheme.navStart));
        document.documentElement.style.setProperty('--theme-accent-end-rgb', rgbString(completeTheme.navEnd));
        document.documentElement.style.setProperty('--theme-page-bg', pageBackground);
        document.documentElement.style.setProperty('--theme-footer-bg', completeTheme.footerBg);
        document.documentElement.style.setProperty('--theme-card-bg', cardBackground);
        document.documentElement.style.setProperty('--theme-card-text', readableTextColor(cardBackground));
        document.documentElement.style.setProperty('--theme-card-radius', `${completeTheme.radius || 22}px`);
        document.documentElement.style.setProperty('--theme-text', readableTextColor(pageBackground));
        document.documentElement.style.setProperty('--theme-footer-text', readableTextColor(completeTheme.footerBg));
        document.documentElement.style.setProperty('--theme-footer-border', 'rgba(0, 0, 0, 0.08)');
        document.documentElement.style.setProperty('--theme-nav-shadow', `rgba(${rgbString(completeTheme.navStart)}, 0.28)`);

        updateActivePresetButton(presetName);
    }

    function clearPresetTheme() {
        body.classList.remove('custom-theme');
        completeThemeClasses.forEach((className) => body.classList.remove(className));
        themeCssProperties.forEach((property) => document.documentElement.style.removeProperty(property));
        updateActivePresetButton(null);
    }

    function defaultDisplayOptions() {
        return {
            backgroundEffect: false,
            highContrast: false,
            reducedMotion: false,
        };
    }

    function cleanDisplayOptions(options = {}) {
        return Object.fromEntries(
            Object.keys(displayOptionControls).map((key) => [key, Boolean(options[key])])
        );
    }

    function readStoredDisplayOptions() {
        try {
            return JSON.parse(localStorage.getItem(themeDisplayOptionsStorageKey)) || {};
        } catch (error) {
            localStorage.removeItem(themeDisplayOptionsStorageKey);
            return {};
        }
    }

    function readLegacyBackgroundEffect() {
        try {
            const legacyTheme = JSON.parse(localStorage.getItem(legacyThemeStorageKey));
            return legacyTheme && Object.prototype.hasOwnProperty.call(legacyTheme, 'pattern')
                ? Boolean(legacyTheme.pattern)
                : null;
        } catch (error) {
            return null;
        }
    }

    function removeLegacyCustomDesignData() {
        [
            legacyThemeStorageKey,
            legacyThemePresetStorageKey,
            legacyThemeSlotsStorageKey,
        ].forEach((key) => {
            try {
                localStorage.removeItem(key);
            } catch (error) {
            }
        });

        deprecatedDisplayOptionClasses.forEach((className) => body.classList.remove(className));
    }

    function loadDisplayOptions() {
        const storedOptions = readStoredDisplayOptions();
        const legacyBackgroundEffect = readLegacyBackgroundEffect();

        if (legacyBackgroundEffect !== null && storedOptions.backgroundEffect === undefined) {
            storedOptions.backgroundEffect = legacyBackgroundEffect;
        }

        return cleanDisplayOptions({
            ...defaultDisplayOptions(),
            ...storedOptions,
        });
    }

    function readStoredPreset() {
        let storedPreset = null;

        try {
            storedPreset = localStorage.getItem(themePresetStorageKey);
        } catch (error) {
            storedPreset = null;
        }

        if (!presetExists(storedPreset)) {
            try {
                storedPreset = localStorage.getItem(legacyThemePresetStorageKey);
            } catch (error) {
                storedPreset = null;
            }
        }

        if (!presetExists(storedPreset)) {
            try {
                localStorage.removeItem(themePresetStorageKey);
            } catch (error) {
            }
            return null;
        }

        try {
            localStorage.setItem(themePresetStorageKey, storedPreset);
        } catch (error) {
        }

        return storedPreset;
    }

    function applyDisplayOptions(options) {
        deprecatedDisplayOptionClasses.forEach((className) => body.classList.remove(className));

        Object.entries(displayOptionControls).forEach(([key, config]) => {
            body.classList.toggle(config.className, Boolean(options[key]));
        });
    }

    function syncDisplayOptionControls(options) {
        Object.entries(displayOptionControls).forEach(([key, config]) => {
            const button = document.getElementById(config.id);
            if (!button) {
                return;
            }

            const isActive = Boolean(options[key]);
            button.classList.toggle('is-active', isActive);
            button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });
    }

    function showThemeSaveHint() {
        const themeSaveHint = document.getElementById('theme-save-hint');

        if (!themeSaveHint) {
            return;
        }

        themeSaveHint.classList.remove('is-visible');
        void themeSaveHint.offsetWidth;
        themeSaveHint.classList.add('is-visible');

        window.clearTimeout(showThemeSaveHint.timeoutId);
        showThemeSaveHint.timeoutId = window.setTimeout(() => {
            themeSaveHint.classList.remove('is-visible');
        }, 1200);
    }

    function saveDisplayOptions(options) {
        activeDisplayOptions = cleanDisplayOptions(options);
        localStorage.setItem(themeDisplayOptionsStorageKey, JSON.stringify(activeDisplayOptions));
        applyDisplayOptions(activeDisplayOptions);
        syncDisplayOptionControls(activeDisplayOptions);
        showThemeSaveHint();
    }

    function saveThemePreset(presetName) {
        if (!presetExists(presetName)) {
            activeThemePreset = null;
            localStorage.removeItem(themePresetStorageKey);
            clearPresetTheme();
            showThemeSaveHint();
            return;
        }

        activeThemePreset = presetName;
        localStorage.setItem(themePresetStorageKey, activeThemePreset);
        applyPresetTheme(activeThemePreset);
        showThemeSaveHint();
    }

    /* ── THEME FLASH OVERLAY ── */
    const flash = document.createElement('div');
    flash.className = 'theme-flash';
    document.body.appendChild(flash);

    /* ── DARK MODE LOAD ── */
    if (localStorage.getItem('theme') === 'dark') {
        const noTrans = document.createElement('style');
        noTrans.textContent = '*, *::before, *::after { transition: none !important; }';

        document.head.appendChild(noTrans);
        body.classList.add('dark-mode');

        void document.body.offsetHeight;

        document.head.removeChild(noTrans);
    }

    let activeDisplayOptions = loadDisplayOptions();
    let activeThemePreset = readStoredPreset();

    try {
        localStorage.setItem(themeDisplayOptionsStorageKey, JSON.stringify(activeDisplayOptions));
    } catch (error) {
    }

    removeLegacyCustomDesignData();
    applyDisplayOptions(activeDisplayOptions);

    if (activeThemePreset) {
        applyPresetTheme(activeThemePreset);
    } else {
        clearPresetTheme();
    }

    /* ── DARK MODE BUTTON ── */
    const darkModeButton = document.getElementById('darkmode-button');

    if (darkModeButton) {
        darkModeButton.addEventListener('click', () => {
            darkModeButton.classList.remove('pulsing');
            void darkModeButton.offsetWidth;
            darkModeButton.classList.add('pulsing');

            darkModeButton.addEventListener(
                'animationend',
                () => darkModeButton.classList.remove('pulsing'),
                { once: true }
            );

            const goingDark = !body.classList.contains('dark-mode');

            flash.style.background = goingDark
                ? 'rgba(15, 22, 55, 1)'
                : 'rgba(235, 244, 255, 1)';

            flash.classList.remove('flash-in');
            void flash.offsetWidth;
            flash.classList.add('flash-in');

            body.classList.toggle('dark-mode');

            localStorage.setItem(
                'theme',
                body.classList.contains('dark-mode') ? 'dark' : 'light'
            );

            if (activeThemePreset) {
                applyPresetTheme(activeThemePreset);
            }
        });
    }

    /* ── DISPLAY OPTIONS PANEL ── */
    const themeEditorButton = document.getElementById('theme-editor-button');
    const themeEditorPanel = document.getElementById('theme-editor-panel');
    const themeEditorClose = document.getElementById('theme-editor-close');
    const themeResetButton = document.getElementById('theme-reset-button');

    function setThemeEditorOpen(isOpen) {
        if (!themeEditorButton || !themeEditorPanel) {
            return;
        }

        themeEditorPanel.classList.toggle('open', isOpen);
        themeEditorButton.classList.toggle('active', isOpen);
        themeEditorButton.setAttribute('aria-expanded', String(isOpen));
    }

    if (themeEditorButton && themeEditorPanel) {
        syncDisplayOptionControls(activeDisplayOptions);
        updateActivePresetButton(activeThemePreset);
        themeEditorButton.setAttribute('aria-expanded', 'false');

        themeEditorButton.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();

            const shouldOpen = !themeEditorPanel.classList.contains('open');

            closeAllDropdowns(shouldOpen ? themeEditorPanel : null, shouldOpen ? themeEditorButton : null);
            setThemeEditorOpen(shouldOpen);
        });

        themeEditorPanel.addEventListener('click', (event) => {
            event.stopPropagation();
        });

        themeEditorClose?.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            setThemeEditorOpen(false);
        });

        document.querySelectorAll('.theme-preset').forEach((button) => {
            button.addEventListener('click', () => {
                saveThemePreset(button.dataset.preset);
            });
        });

        document.querySelectorAll('[data-theme-remaster]').forEach((button) => {
            button.addEventListener('click', () => {
                activeDisplayOptions = {
                    ...activeDisplayOptions,
                    backgroundEffect: true,
                };
                saveDisplayOptions(activeDisplayOptions);
                saveThemePreset(button.dataset.themeRemaster);
            });
        });

        Object.entries(displayOptionControls).forEach(([key, config]) => {
            document.getElementById(config.id)?.addEventListener('click', () => {
                activeDisplayOptions = {
                    ...activeDisplayOptions,
                    [key]: !activeDisplayOptions[key],
                };
                saveDisplayOptions(activeDisplayOptions);
            });
        });

        themeResetButton?.addEventListener('click', () => {
            activeThemePreset = null;
            localStorage.removeItem(themePresetStorageKey);
            activeDisplayOptions = defaultDisplayOptions();
            saveDisplayOptions(activeDisplayOptions);
            clearPresetTheme();
        });

        document.addEventListener('click', (event) => {
            const clickedPanel = themeEditorPanel.contains(event.target);
            const clickedButton = themeEditorButton.contains(event.target);

            if (!clickedPanel && !clickedButton) {
                setThemeEditorOpen(false);
            }
        });

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') {
                setThemeEditorOpen(false);
            }
        });
    }



    /* ── LIVE BENACHRICHTIGUNGS-ZÄHLER ── */
    const liveStatusUrl = body.dataset.liveStatusUrl;
    const liveStatusWsPath = body.dataset.liveStatusWsUrl;
    const notificationCountsUrl = body.dataset.notificationCountsUrl;
    const notificationPollMs = liveStatusWsPath ? 60000 : (liveStatusUrl ? 15000 : 7000);
    const liveStatusState = window.__myToolsLiveStatusState || {
        inFlight: false,
        lastFetchAt: 0,
        intervalId: null,
        socket: null,
        socketReady: false,
        reconnectTimer: null,
        reconnectDelay: 1500,
        lastPingAt: 0,
    };
    liveStatusState.socket = liveStatusState.socket || null;
    liveStatusState.socketReady = Boolean(liveStatusState.socketReady);
    liveStatusState.reconnectTimer = liveStatusState.reconnectTimer || null;
    liveStatusState.reconnectDelay = liveStatusState.reconnectDelay || 1500;
    liveStatusState.lastPingAt = liveStatusState.lastPingAt || 0;
    window.__myToolsLiveStatusState = liveStatusState;

    function setNotificationBadgeValue(badge, value) {
        const normalizedValue = Number.isFinite(Number(value)) ? Number(value) : 0;
        const oldValue = Number(badge.dataset.currentValue ?? badge.textContent.trim() ?? 0);

        badge.textContent = String(normalizedValue);
        badge.dataset.currentValue = String(normalizedValue);

        const singularLabel = badge.dataset.labelSingular || '';
        const pluralLabel = badge.dataset.labelPlural || singularLabel;
        const label = normalizedValue === 1 ? singularLabel : pluralLabel;

        if (label) {
            badge.setAttribute('aria-label', `${normalizedValue} ${label}`);
            badge.title = `${normalizedValue} ${label}`;
        }

        if (oldValue !== normalizedValue) {
            badge.classList.remove('badge-updated');
            void badge.offsetWidth;
            badge.classList.add('badge-updated');

            window.setTimeout(() => {
                badge.classList.remove('badge-updated');
            }, 180);
        }
    }

    function updateProfileNotificationDot(counts) {
        const dot = document.querySelector('.js-profile-notification-dot');

        if (!dot || !counts) {
            return;
        }

        const total = Number(counts.total_notifications ?? 0);
        dot.classList.toggle('is-visible', total > 0);
    }

    function updateNotificationBadges(counts) {
        if (!counts) {
            return;
        }

        document.querySelectorAll('.js-notification-badge[data-notification-key]').forEach((badge) => {
            const key = badge.dataset.notificationKey;

            if (Object.prototype.hasOwnProperty.call(counts, key)) {
                setNotificationBadgeValue(badge, counts[key]);
            }
        });

        updateProfileNotificationDot(counts);
    }


    function collectPresenceUserIds() {
        return Array.from(new Set(
            Array.from(document.querySelectorAll('[data-presence-user-id]'))
                .map((element) => Number.parseInt(element.dataset.presenceUserId || '', 10))
                .filter(Number.isFinite)
        )).slice(0, 50);
    }

    function applyPresenceProfile(profile) {
        const userId = Number(profile.userId);
        if (!Number.isFinite(userId)) {
            return;
        }

        const isOnline = Boolean(profile.isOnline);
        const activityStatus = profile.activityStatus || '';
        const statusLine = profile.statusLine || '';

        document.querySelectorAll(`[data-presence-user-id="${userId}"]`).forEach((element) => {
            const target = element.dataset.presenceTarget;

            if (target === 'dot') {
                element.hidden = !isOnline;
                return;
            }

            if (target === 'activity-detail') {
                element.textContent = activityStatus;
                element.hidden = !activityStatus;
                return;
            }

            if (target === 'status') {
                element.textContent = statusLine;
                element.classList.toggle('is-online', isOnline);
            }
        });
    }

    function updatePresenceProfiles(profiles) {
        if (!Array.isArray(profiles)) {
            return;
        }

        profiles.forEach(applyPresenceProfile);
    }


    const notificationCenterUrl = body.dataset.notificationCenterUrl;
    const notificationDismissUrl = body.dataset.notificationDismissUrl;
    const notificationDismissAllUrl = body.dataset.notificationDismissAllUrl;
    const notificationList = document.querySelector('.js-notification-list');
    const notificationTotal = document.querySelector('.js-notification-total');
    const notificationClearAllButton = document.querySelector('.js-notification-clear-all');
    const notificationTotalBadge = document.querySelector('.js-notification-badge[data-notification-key="total_notifications"]');
    let transientNotificationItems = [];
    let latestServerNotificationCounts = {
        total_notifications: Number(notificationTotalBadge?.textContent.trim() || 0),
    };
    let latestServerNotificationItems = [];

    function escapeHtml(value) {
        return String(value ?? '')
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
            .replaceAll("'", '&#039;');
    }

    function getCookie(name) {
        const cookies = document.cookie ? document.cookie.split(';') : [];

        for (const cookie of cookies) {
            const trimmed = cookie.trim();
            if (trimmed.startsWith(`${name}=`)) {
                return decodeURIComponent(trimmed.slice(name.length + 1));
            }
        }

        return '';
    }

    function parseUndoAction(tags = '') {
        const match = String(tags).match(/\bundo-(note|file|widget|shortcut)-(\d+)\b/);
        if (!match) {
            return null;
        }

        return {
            type: match[1],
            id: match[2],
            url: `/trash/${match[1]}/${match[2]}/restore/`,
        };
    }

    function normalizeToastLevel(level = '') {
        const value = String(level).toLowerCase();
        if (value.includes('error') || value.includes('danger')) return 'error';
        if (value.includes('warning')) return 'warning';
        if (value.includes('success')) return 'success';
        return 'info';
    }

    function enableSwipeDismiss(element, onDismiss, options = {}) {
        if (!element || typeof onDismiss !== 'function') {
            return;
        }

        let startX = 0;
        let startY = 0;
        let tracking = false;
        const threshold = Number(options.threshold || 84);

        const isInteractiveTarget = (target) => Boolean(target.closest('button, a, input, textarea, select, summary, [contenteditable="true"]'));
        const hasScrolledAncestor = (target) => {
            let node = target;
            while (node && node !== element) {
                if (node instanceof HTMLElement && node.scrollHeight > node.clientHeight + 4 && node.scrollTop > 2) {
                    return true;
                }
                node = node.parentElement;
            }
            return false;
        };

        element.addEventListener('pointerdown', (event) => {
            if (event.pointerType !== 'touch' || isInteractiveTarget(event.target) || hasScrolledAncestor(event.target)) {
                return;
            }

            tracking = true;
            startX = event.clientX;
            startY = event.clientY;
            element.classList.add('swipe-dismiss-active');
        });

        element.addEventListener('pointermove', (event) => {
            if (!tracking) {
                return;
            }

            const deltaY = Math.max(0, event.clientY - startY);
            const deltaX = Math.abs(event.clientX - startX);
            if (deltaY > 8 && deltaY > deltaX) {
                element.style.setProperty('--swipe-dismiss-y', `${Math.min(deltaY, 160)}px`);
            }
        });

        const finish = (event) => {
            if (!tracking) {
                return;
            }

            tracking = false;
            const deltaY = event.clientY - startY;
            const deltaX = Math.abs(event.clientX - startX);
            element.classList.remove('swipe-dismiss-active');
            element.style.removeProperty('--swipe-dismiss-y');

            if (deltaY > threshold && deltaY > deltaX * 1.4) {
                onDismiss();
            }
        };

        element.addEventListener('pointerup', finish);
        element.addEventListener('pointercancel', () => {
            tracking = false;
            element.classList.remove('swipe-dismiss-active');
            element.style.removeProperty('--swipe-dismiss-y');
        });
    }

    function showAppToast(message, options = {}) {
        const text = String(message || '').trim();
        if (!text) {
            return null;
        }

        let region = document.getElementById('app-toast-region');
        if (!region) {
            region = document.createElement('div');
            region.id = 'app-toast-region';
            region.className = 'app-toast-region';
            region.setAttribute('aria-live', 'polite');
            region.setAttribute('aria-atomic', 'false');
            document.body.appendChild(region);
        }

        const level = normalizeToastLevel(options.level);
        const toast = document.createElement('article');
        toast.className = `app-toast app-toast-${level}`;
        toast.setAttribute('role', level === 'error' ? 'alert' : 'status');

        const icon = {
            success: 'fa-solid fa-circle-check',
            error: 'fa-solid fa-triangle-exclamation',
            warning: 'fa-solid fa-circle-exclamation',
            info: 'fa-solid fa-circle-info',
        }[level] || 'fa-solid fa-circle-info';

        const actionLabel = options.actionLabel ? String(options.actionLabel) : '';
        toast.innerHTML = `
            <span class="app-toast-icon"><i class="${icon}" aria-hidden="true"></i></span>
            <span class="app-toast-copy">${escapeHtml(text)}</span>
            ${actionLabel ? `<button type="button" class="app-toast-action">${escapeHtml(actionLabel)}</button>` : ''}
            <button type="button" class="app-toast-close" aria-label="Meldung schließen"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
        `;

        const removeToast = () => {
            toast.classList.add('is-leaving');
            window.setTimeout(() => toast.remove(), 180);
        };

        toast.querySelector('.app-toast-close')?.addEventListener('click', removeToast);
        toast.querySelector('.app-toast-action')?.addEventListener('click', async () => {
            if (typeof options.onAction === 'function') {
                await options.onAction(toast);
            }
            removeToast();
        });

        enableSwipeDismiss(toast, removeToast, { threshold: 54 });
        region.appendChild(toast);

        window.setTimeout(() => toast.classList.add('is-visible'), 20);
        const duration = Number(options.duration ?? (level === 'error' ? 7000 : 5200));
        if (duration > 0) {
            window.setTimeout(removeToast, duration);
        }

        return toast;
    }

    async function restoreTrashItemFromToast(action) {
        const response = await fetch(action.url, {
            method: 'POST',
            headers: {
                'X-CSRFToken': getCookie('csrftoken'),
                'X-Requested-With': 'XMLHttpRequest',
            },
            credentials: 'same-origin',
        });

        if (!response.ok) {
            showAppToast('Wiederherstellen fehlgeschlagen.', { level: 'error' });
            return;
        }

        showAppToast('Eintrag wurde wiederhergestellt.', { level: 'success' });
        window.setTimeout(() => window.location.reload(), 450);
    }

    function hydrateServerToasts() {
        const source = document.getElementById('app-toast-source');
        if (!source) {
            return;
        }

        const titleByLevel = {
            success: source.dataset.titleSuccess || 'Erfolg',
            error: source.dataset.titleError || 'Fehler',
            warning: source.dataset.titleWarning || 'Warnung',
            info: source.dataset.titleInfo || 'Hinweis',
        };
        const iconByLevel = {
            success: 'fa-solid fa-circle-check',
            error: 'fa-solid fa-triangle-exclamation',
            warning: 'fa-solid fa-circle-exclamation',
            info: 'fa-solid fa-circle-info',
        };

        transientNotificationItems = Array.from(source.querySelectorAll('[data-toast-message]')).map((element, index) => {
            const undoAction = parseUndoAction(element.dataset.toastTags || '');
            const level = normalizeToastLevel(element.dataset.toastLevel || element.dataset.toastTags);
            const text = String(element.textContent || '').trim();
            showAppToast(element.textContent, {
                level,
                actionLabel: undoAction ? 'Rückgängig' : '',
                onAction: undoAction ? () => restoreTrashItemFromToast(undoAction) : null,
            });

            return {
                key: `page-message-${element.dataset.toastId || index}`,
                type: `system-${level}`,
                title: titleByLevel[level],
                text,
                icon: iconByLevel[level],
                action_label: '',
                badge: 1,
                url: '',
                is_transient: true,
            };
        });
    }

    window.MyToolsToast = {
        show: showAppToast,
        success: (message, options = {}) => showAppToast(message, { ...options, level: 'success' }),
        error: (message, options = {}) => showAppToast(message, { ...options, level: 'error' }),
        warning: (message, options = {}) => showAppToast(message, { ...options, level: 'warning' }),
        info: (message, options = {}) => showAppToast(message, { ...options, level: 'info' }),
    };

    async function postNotificationAction(url, data = {}) {
        if (!url) return;

        const formData = new FormData();
        Object.entries(data).forEach(([key, value]) => formData.append(key, value));

        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'X-Requested-With': 'XMLHttpRequest',
                'X-CSRFToken': getCookie('csrftoken'),
                'Accept': 'application/json',
            },
            body: formData,
            cache: 'no-store',
        });

        if (!response.ok) return;
        const payload = await response.json();

        if (payload.ok) {
            applyNotificationState(payload.counts, payload.items);
        }
    }

    function renderNotificationItems(items = []) {
        if (!notificationList) return;

        if (!items.length) {
            notificationList.innerHTML = `
                <div class="notification-center-empty">
                    <i class="fa-regular fa-bell"></i>
                    <p>Keine neuen Benachrichtigungen.</p>
                </div>
            `;
            return;
        }

        notificationList.innerHTML = items.map((item) => {
            const content = `
                    <span class="notification-center-item-icon"><i class="${escapeHtml(item.icon || 'fa-solid fa-bell')}"></i></span>
                    <span class="notification-center-item-main">
                        <strong>${escapeHtml(item.title)}</strong>
                        <small>${escapeHtml(item.text)}</small>
                    </span>
                    ${item.action_label ? `<em>${escapeHtml(item.action_label)}</em>` : ''}
                    ${Number(item.badge || 0) > 1 ? `<b>${escapeHtml(item.badge)}</b>` : ''}
            `;
            const itemContent = item.url
                ? `<a class="notification-center-item-link" href="${escapeHtml(item.url)}">${content}</a>`
                : `<div class="notification-center-item-link">${content}</div>`;

            return `
            <div
                class="notification-center-item is-${escapeHtml(item.type || 'system')}"
                data-notification-key="${escapeHtml(item.key || '')}"
                data-notification-transient="${item.is_transient ? 'true' : 'false'}"
            >
                ${itemContent}
                <button class="notification-item-delete js-notification-delete" type="button" title="Benachrichtigung löschen" aria-label="Benachrichtigung löschen">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            </div>
        `;
        }).join('');
    }

    function renderNotificationSkeleton() {
        if (!notificationList) return;

        notificationList.innerHTML = Array.from({ length: 4 }).map(() => `
            <div class="notification-center-item notification-center-skeleton">
                <span class="skeleton-block skeleton-icon"></span>
                <span class="notification-center-item-main">
                    <span class="skeleton-block skeleton-line"></span>
                    <span class="skeleton-block skeleton-line is-short"></span>
                </span>
            </div>
        `).join('');
    }

    function updateNotificationCenter(counts, items) {
        if (notificationTotal && counts) {
            notificationTotal.textContent = String(Number(counts.total_notifications || 0));
        }
        if (notificationClearAllButton && counts) {
            notificationClearAllButton.disabled = Number(counts.total_notifications || 0) <= 0;
        }
        if (Array.isArray(items)) {
            renderNotificationItems(items);
        }
    }

    function notificationCountsWithTransientItems(counts = latestServerNotificationCounts) {
        const combinedCounts = { ...(counts || {}) };
        combinedCounts.total_notifications = Number(combinedCounts.total_notifications || 0) + transientNotificationItems.length;
        return combinedCounts;
    }

    function combinedNotificationItems(items = latestServerNotificationItems) {
        return [...transientNotificationItems, ...(Array.isArray(items) ? items : [])];
    }

    function refreshTransientNotificationDisplay() {
        const counts = notificationCountsWithTransientItems();
        updateNotificationBadges(counts);
        updateNotificationCenter(counts, combinedNotificationItems());
    }

    function applyNotificationState(counts, items) {
        if (counts) {
            latestServerNotificationCounts = { ...counts };
        }
        if (Array.isArray(items)) {
            latestServerNotificationItems = items;
        }

        const combinedCounts = notificationCountsWithTransientItems();
        updateNotificationBadges(combinedCounts);
        updateNotificationCenter(
            combinedCounts,
            Array.isArray(items) ? combinedNotificationItems() : undefined,
        );
    }

    hydrateServerToasts();
    refreshTransientNotificationDisplay();

    function applyLiveStatusPayload(data) {
        if (!data?.ok) {
            return;
        }

        applyNotificationState(data.counts, data.items);
        updatePresenceProfiles(data.profiles);
    }

    function notificationCenterIsOpen() {
        return Boolean(document.getElementById('notification-center-dropdown')?.classList.contains('open'));
    }

    function liveStatusSocketUrl() {
        if (!liveStatusWsPath || !('WebSocket' in window)) {
            return '';
        }

        const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
        return `${protocol}://${window.location.host}${liveStatusWsPath}`;
    }

    function sendLiveStatusSocket(payload) {
        if (!liveStatusState.socketReady || !liveStatusState.socket) {
            return false;
        }

        try {
            liveStatusState.socket.send(JSON.stringify(payload));
            return true;
        } catch (error) {
            liveStatusState.socketReady = false;
            return false;
        }
    }

    function configureLiveStatusSocket(options = {}) {
        return sendLiveStatusSocket({
            action: 'configure',
            includeItems: options.includeItems ?? notificationCenterIsOpen(),
            presenceIds: collectPresenceUserIds(),
        });
    }

    function pingLiveStatusSocket(force = false) {
        const now = Date.now();
        if (!force && now - liveStatusState.lastPingAt < 40000) {
            return;
        }

        if (sendLiveStatusSocket({ action: 'ping' })) {
            liveStatusState.lastPingAt = now;
        }
    }

    function scheduleLiveStatusReconnect() {
        if (!liveStatusWsPath || document.hidden || liveStatusState.reconnectTimer) {
            return;
        }

        liveStatusState.reconnectTimer = window.setTimeout(() => {
            liveStatusState.reconnectTimer = null;
            connectLiveStatusSocket();
        }, liveStatusState.reconnectDelay);
        liveStatusState.reconnectDelay = Math.min(liveStatusState.reconnectDelay * 1.7, 15000);
    }

    function connectLiveStatusSocket() {
        const url = liveStatusSocketUrl();
        if (!url || liveStatusState.socketReady || liveStatusState.socket) {
            return false;
        }

        try {
            liveStatusState.socket = new WebSocket(url);
        } catch (error) {
            scheduleLiveStatusReconnect();
            return false;
        }

        liveStatusState.socket.addEventListener('open', () => {
            liveStatusState.socketReady = true;
            liveStatusState.reconnectDelay = 1500;
            configureLiveStatusSocket({ includeItems: notificationCenterIsOpen() });
            pingLiveStatusSocket(true);
        });

        liveStatusState.socket.addEventListener('message', (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.type === 'live_status') {
                    applyLiveStatusPayload(data);
                } else if (data.type === 'presence') {
                    updatePresenceProfiles(data.profiles);
                }
            } catch (error) {
            }
        });

        liveStatusState.socket.addEventListener('close', () => {
            liveStatusState.socketReady = false;
            liveStatusState.socket = null;
            refreshNotificationCounts({ force: true, forceHttp: true });
            scheduleLiveStatusReconnect();
        });

        liveStatusState.socket.addEventListener('error', () => {
            liveStatusState.socketReady = false;
        });

        return true;
    }

    if (notificationList) {
        notificationList.addEventListener('click', (event) => {
            const deleteButton = event.target.closest('.js-notification-delete');
            if (!deleteButton) return;

            event.preventDefault();
            event.stopPropagation();

            const item = deleteButton.closest('.notification-center-item');
            const key = item?.dataset.notificationKey || '';
            if (!key) return;

            if (item.dataset.notificationTransient === 'true') {
                transientNotificationItems = transientNotificationItems.filter((notification) => notification.key !== key);
                refreshTransientNotificationDisplay();
                return;
            }

            deleteButton.disabled = true;
            postNotificationAction(notificationDismissUrl, { key }).catch(() => {
                deleteButton.disabled = false;
            });
        });
    }

    if (notificationClearAllButton) {
        notificationClearAllButton.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();

            transientNotificationItems = [];
            refreshTransientNotificationDisplay();
            notificationClearAllButton.disabled = true;
            postNotificationAction(notificationDismissAllUrl).catch(() => {
                notificationClearAllButton.disabled = false;
            });
        });
    }

    async function refreshNotificationCounts(options = {}) {
        if ((!liveStatusUrl && !notificationCountsUrl) || document.hidden) {
            return;
        }

        const includeItems = Boolean(options.includeItems);
        const force = Boolean(options.force);
        const forceHttp = Boolean(options.forceHttp);
        const now = Date.now();

        if (!forceHttp && liveStatusState.socketReady) {
            configureLiveStatusSocket({ includeItems });
            sendLiveStatusSocket({ action: 'refresh', includeItems });
            pingLiveStatusSocket();
            return;
        }

        if (liveStatusState.inFlight) {
            return;
        }

        if (!force && now - liveStatusState.lastFetchAt < 1200) {
            return;
        }

        liveStatusState.inFlight = true;
        liveStatusState.lastFetchAt = now;

        try {
            let url = null;

            if (liveStatusUrl) {
                url = new URL(liveStatusUrl, window.location.origin);
                const presenceIds = collectPresenceUserIds();

                if (presenceIds.length) {
                    url.searchParams.set('ids', presenceIds.join(','));
                }

                if (includeItems) {
                    url.searchParams.set('items', '1');
                }
            } else {
                url = new URL((includeItems && notificationCenterUrl) ? notificationCenterUrl : notificationCountsUrl, window.location.origin);
            }

            url.searchParams.set('_', String(Date.now()));

            if (includeItems) {
                renderNotificationSkeleton();
            }

            const response = await fetch(url.toString(), {
                headers: {
                    'X-Requested-With': 'XMLHttpRequest',
                    'Accept': 'application/json',
                },
                cache: 'no-store',
                credentials: 'same-origin',
            });

            if (!response.ok) {
                return;
            }

            const data = await response.json();

            if (data.ok) {
                applyLiveStatusPayload(data);
            }
        } catch (error) {
        } finally {
            liveStatusState.inFlight = false;
        }
    }

    if ((liveStatusUrl || notificationCountsUrl || liveStatusWsPath) && !liveStatusState.intervalId) {
        if (liveStatusWsPath) {
            connectLiveStatusSocket();
            window.setTimeout(() => {
                if (!liveStatusState.socketReady) {
                    refreshNotificationCounts({ includeItems: false, force: true, forceHttp: true });
                }
            }, 250);
        } else {
            refreshNotificationCounts({ includeItems: false, force: true });
        }
        liveStatusState.intervalId = window.setInterval(() => refreshNotificationCounts({
            includeItems: notificationCenterIsOpen(),
        }), notificationPollMs);
        window.addEventListener('focus', () => {
            connectLiveStatusSocket();
            refreshNotificationCounts({ includeItems: false, force: true });
        });
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
                connectLiveStatusSocket();
                refreshNotificationCounts({ includeItems: false, force: true });
            }
        });
    }


    function applyAccessLockedCards() {
        const blockedElement = document.getElementById('access-blocked-paths');
        const restrictedElement = document.getElementById('access-restricted-paths');
        const hiddenElement = document.getElementById('access-hidden-paths');
        const hiddenVisibleElement = document.getElementById('access-hidden-visible-paths');

        if (!blockedElement && !restrictedElement && !hiddenElement && !hiddenVisibleElement) {
            return;
        }

        let blockedPaths = [];
        let restrictedPaths = [];
        let hiddenPaths = [];
        let hiddenVisiblePaths = [];

        try {
            blockedPaths = JSON.parse(blockedElement?.textContent || '[]');
        } catch (error) {
            blockedPaths = [];
        }

        try {
            restrictedPaths = JSON.parse(restrictedElement?.textContent || '[]');
        } catch (error) {
            restrictedPaths = [];
        }

        try {
            hiddenPaths = JSON.parse(hiddenElement?.textContent || '[]');
        } catch (error) {
            hiddenPaths = [];
        }

        try {
            hiddenVisiblePaths = JSON.parse(hiddenVisibleElement?.textContent || '[]');
        } catch (error) {
            hiddenVisiblePaths = [];
        }

        const normalizedBlockedPaths = new Set(Array.isArray(blockedPaths) ? blockedPaths.map((path) => String(path || '')) : []);
        const normalizedRestrictedPaths = new Set(Array.isArray(restrictedPaths) ? restrictedPaths.map((path) => String(path || '')) : []);
        const normalizedHiddenPaths = new Set(Array.isArray(hiddenPaths) ? hiddenPaths.map((path) => String(path || '')) : []);
        const normalizedHiddenVisiblePaths = new Set(Array.isArray(hiddenVisiblePaths) ? hiddenVisiblePaths.map((path) => String(path || '')) : []);

        if (
            normalizedBlockedPaths.size === 0
            && normalizedRestrictedPaths.size === 0
            && normalizedHiddenPaths.size === 0
            && normalizedHiddenVisiblePaths.size === 0
        ) {
            return;
        }

        const lockedLabel = body.dataset.accessLockedLabel || 'Unveröffentlicht';
        const lockedTitle = body.dataset.accessLockedTitle || lockedLabel;
        const restrictedLabel = body.dataset.accessRestrictedLabel || 'Unveröffentlicht';
        const restrictedTitle = body.dataset.accessRestrictedTitle || restrictedLabel;
        const hiddenLabel = body.dataset.accessHiddenLabel || 'Versteckt';
        const hiddenTitle = body.dataset.accessHiddenTitle || hiddenLabel;

        document.querySelectorAll('a[href]').forEach((link) => {
            let targetPath = '';

            try {
                targetPath = new URL(link.getAttribute('href'), window.location.origin).pathname;
            } catch (error) {
                return;
            }

            const isHidden = normalizedHiddenPaths.has(targetPath);
            const isHiddenVisible = normalizedHiddenVisiblePaths.has(targetPath);
            const isBlocked = normalizedBlockedPaths.has(targetPath);
            const isRestricted = normalizedRestrictedPaths.has(targetPath);

            if (!isHidden && !isHiddenVisible && !isBlocked && !isRestricted) {
                return;
            }

            if (isHidden) {
                link.classList.add('is-access-hidden');
                link.dataset.accessHidden = 'true';
                link.hidden = true;
                link.setAttribute('aria-hidden', 'true');
                return;
            }

            if (isBlocked) {
                link.dataset.originalHref = link.getAttribute('href');
                link.removeAttribute('href');
                link.setAttribute('aria-disabled', 'true');
                link.setAttribute('tabindex', '-1');
                link.setAttribute('title', lockedTitle);
                link.classList.add('is-access-locked');
                addAccessBadge(link, lockedLabel, 'fa-lock', 'access-locked-badge');
                return;
            }

            link.setAttribute('title', isHiddenVisible ? hiddenTitle : restrictedTitle);
            link.classList.add('is-access-restricted');
            addAccessBadge(
                link,
                isHiddenVisible ? hiddenLabel : restrictedLabel,
                'fa-eye-slash',
                'access-locked-badge access-restricted-badge'
            );
        });
    }

    function readJsonScriptObject(id) {
        const element = document.getElementById(id);

        if (!element) {
            return {};
        }

        try {
            const parsed = JSON.parse(element.textContent || '{}');
            return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
        } catch (error) {
            return {};
        }
    }

    const toolDeviceTargetPaths = readJsonScriptObject('tool-device-target-paths');

    function currentDeviceLayout() {
        return window.matchMedia('(max-width: 820px)').matches ? 'mobile' : 'desktop';
    }

    function deviceTargetMatches(target) {
        return !target || target === 'both' || target === currentDeviceLayout();
    }

    function setDeviceElementVisibility(element, target) {
        const shouldHide = !deviceTargetMatches(target);
        element.dataset.deviceTarget = target || 'both';
        element.dataset.deviceHidden = shouldHide ? 'true' : 'false';

        if (shouldHide) {
            element.hidden = true;
            element.setAttribute('aria-hidden', 'true');
        } else if (!element.classList.contains('is-access-hidden')) {
            element.hidden = false;
            element.removeAttribute('aria-hidden');
        }
    }

    function applyDeviceTargeting() {
        document.documentElement.dataset.deviceLayout = currentDeviceLayout();

        document.querySelectorAll('[data-device-target]').forEach((element) => {
            setDeviceElementVisibility(element, element.dataset.deviceTarget);
        });

        document.querySelectorAll('#site-header a, .mobile-bottom-nav a, [data-device-filter-surface] a').forEach((link) => {
            let targetPath = '';

            try {
                targetPath = new URL(link.getAttribute('href') || link.dataset.originalHref, window.location.origin).pathname;
            } catch (error) {
                return;
            }

            const target = toolDeviceTargetPaths[targetPath];
            if (target) {
                setDeviceElementVisibility(link, target);
            }
        });

        const deviceSections = document.querySelectorAll('[data-device-filter-section]');
        let visibleDeviceCards = 0;
        deviceSections.forEach((section) => {
            const visibleCards = section.querySelectorAll('[data-device-target]:not([hidden])').length;
            section.hidden = visibleCards === 0;
            visibleDeviceCards += visibleCards;
        });
        document.querySelectorAll('[data-device-filter-empty]').forEach((emptyState) => {
            emptyState.hidden = visibleDeviceCards > 0;
        });

        document.dispatchEvent(new CustomEvent('mytools:device-target-change', {
            detail: { layout: currentDeviceLayout() },
        }));
    }

    function addAccessBadge(link, label, icon, className) {
        if (link.querySelector('.access-locked-badge')) {
            return;
        }

        const badge = document.createElement('span');
        badge.className = className;
        badge.innerHTML = `<i class="fa-solid ${icon}" aria-hidden="true"></i><span>${label}</span>`;
        link.appendChild(badge);
    }

    /* ── DROPDOWN MENÜS ── */

    const mobileToolsSheetMedia = window.matchMedia('(max-width: 820px)');
    const gamesMenuButton = document.getElementById('games-menu-button');
    const toolsMenuButton = document.getElementById('menu-button');
    const toolsMenuDropdown = document.getElementById('menu-dropdown');
    const toolsMenuOriginalParent = toolsMenuDropdown?.parentNode || null;
    const toolsMenuOriginalNextSibling = toolsMenuDropdown?.nextSibling || null;

    function isMobileMenuLayout() {
        return body.classList.contains('has-mobile-bottom-nav') && mobileToolsSheetMedia.matches;
    }

    function moveToolsDropdownToSheetLayer() {
        if (toolsMenuDropdown && toolsMenuDropdown.parentNode !== document.body) {
            document.body.appendChild(toolsMenuDropdown);
        }
    }

    function restoreToolsDropdownHome() {
        if (!toolsMenuDropdown || !toolsMenuOriginalParent || toolsMenuDropdown.parentNode === toolsMenuOriginalParent) {
            return;
        }

        if (toolsMenuOriginalNextSibling?.parentNode === toolsMenuOriginalParent) {
            toolsMenuOriginalParent.insertBefore(toolsMenuDropdown, toolsMenuOriginalNextSibling);
        } else {
            toolsMenuOriginalParent.appendChild(toolsMenuDropdown);
        }
    }

    function syncToolsSheetState() {
        const isSheetOpen = Boolean(
            toolsMenuDropdown &&
            toolsMenuDropdown.classList.contains('open') &&
            isMobileMenuLayout()
        );

        body.classList.toggle('tools-sheet-open', isSheetOpen);

        if (!toolsMenuDropdown) {
            return;
        }

        if (isSheetOpen) {
            moveToolsDropdownToSheetLayer();
        } else {
            restoreToolsDropdownHome();
        }

        toolsMenuDropdown.classList.toggle('is-bottom-sheet', isSheetOpen);

        if (isSheetOpen) {
            toolsMenuDropdown.setAttribute('role', 'dialog');
            toolsMenuDropdown.setAttribute('aria-modal', 'true');
            toolsMenuDropdown.setAttribute('aria-label', toolsMenuButton?.getAttribute('aria-label') || 'Tools');
        } else {
            toolsMenuDropdown.removeAttribute('role');
            toolsMenuDropdown.removeAttribute('aria-modal');
            toolsMenuDropdown.removeAttribute('aria-label');
        }
    }

    function clickMenuButtonAfterCurrentEvent(button, options = {}) {
        if (!button) {
            return;
        }

        window.setTimeout(() => {
            if (options.forceMobileHeaderHidden && isMobileMenuLayout()) {
                setMobileHeaderVisible(false, false);
            }

            button.click();
        }, 0);
    }

    function closeAllDropdowns(exceptDropdown = null, exceptButton = null) {
        document.querySelectorAll('.menu-dropdown.open, .profile-menu-dropdown.open, .notification-center-dropdown.open').forEach((dropdown) => {
            if (dropdown !== exceptDropdown) {
                dropdown.classList.remove('open');
            }
        });

        if (themeEditorPanel && exceptDropdown !== themeEditorPanel) {
            setThemeEditorOpen(false);
        }

        document.querySelectorAll('.menu-button.active, .profile-menu-button.active, .notification-center-button.active').forEach((button) => {
            if (button !== exceptButton) {
                button.classList.remove('active');
                button.setAttribute('aria-expanded', 'false');
            }
        });

        if (exceptDropdown !== toolsMenuDropdown) {
            body.classList.remove('tools-sheet-open');
            toolsMenuDropdown?.classList.remove('is-bottom-sheet');
        }

        syncToolsSheetState();
    }

    function setupLibraryMenuFilters() {
        const normalize = (value) => String(value || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');

        document.querySelectorAll('.games-menu-panel').forEach((menu) => {
            const searchInput = menu.querySelector('[data-menu-search], #games-menu-search');

            if (!searchInput) {
                return;
            }

            const cards = Array.from(menu.querySelectorAll('[data-menu-card], [data-game-card]'));
            const sections = Array.from(menu.querySelectorAll('[data-menu-section], [data-game-section]'));
            const emptyState = menu.querySelector('[data-menu-empty], [data-game-empty]');

            function filterMenuCards() {
                const query = normalize(searchInput.value);
                let visibleCards = 0;

                cards.forEach((card) => {
                    const searchText = normalize([
                        card.dataset.menuName,
                        card.dataset.menuCategory,
                        card.dataset.gameName,
                        card.dataset.gameCategory,
                        card.textContent,
                    ].join(' '));
                    const isAccessHidden = card.dataset.accessHidden === 'true' || card.classList.contains('is-access-hidden');
                    const isDeviceHidden = card.dataset.deviceHidden === 'true';
                    const isVisible = !isAccessHidden && !isDeviceHidden && (!query || searchText.includes(query));

                    card.hidden = !isVisible;

                    if (isVisible) {
                        visibleCards += 1;
                    }
                });

                sections.forEach((section) => {
                    section.hidden = !section.querySelector('[data-menu-card]:not([hidden]), [data-game-card]:not([hidden])');
                });

                if (emptyState) {
                    emptyState.hidden = visibleCards > 0;
                }
            }

            searchInput.addEventListener('input', filterMenuCards);
            document.addEventListener('mytools:device-target-change', filterMenuCards);
            filterMenuCards();
        });
    }

    function setupDropdown(buttonId, dropdownId) {
        const button = document.getElementById(buttonId);
        const dropdown = document.getElementById(dropdownId);

        if (!button || !dropdown) {
            return;
        }

        button.setAttribute('aria-expanded', 'false');

        button.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();

            const shouldOpen = !dropdown.classList.contains('open');

            closeAllDropdowns(dropdown, button);

            dropdown.classList.toggle('open', shouldOpen);
            button.classList.toggle('active', shouldOpen);
            button.setAttribute('aria-expanded', String(shouldOpen));

            if (shouldOpen) {
                hydrateDeferredImages(dropdown);
            }

            syncToolsSheetState();

            if (shouldOpen && buttonId === 'notification-center-button') {
                refreshNotificationCounts({ includeItems: true });
            }

            if (shouldOpen && dropdown.classList.contains('games-menu-panel') && window.matchMedia('(pointer: fine)').matches) {
                window.setTimeout(() => {
                    dropdown.querySelector('[data-menu-search], #games-menu-search')?.focus({ preventScroll: true });
                }, 40);
            }
        });

        dropdown.addEventListener('click', (event) => {
            event.stopPropagation();
        });

        dropdown.querySelectorAll('a').forEach((link) => {
            link.addEventListener('click', () => {
                closeAllDropdowns();
            });
        });

        dropdown.querySelectorAll('form').forEach((form) => {
            form.addEventListener('submit', () => {
                closeAllDropdowns();
            });
        });
    }

    applyAccessLockedCards();
    applyDeviceTargeting();
    setupLibraryMenuFilters();
    setupDropdown('games-menu-button', 'games-menu-dropdown');
    setupDropdown('google-apps-menu-button', 'google-apps-menu-dropdown');
    setupDropdown('menu-button', 'menu-dropdown');
    setupDropdown('profile-menu-button', 'profile-menu-dropdown');
    setupDropdown('notification-center-button', 'notification-center-dropdown');
    syncToolsSheetState();

    if (typeof mobileToolsSheetMedia.addEventListener === 'function') {
        mobileToolsSheetMedia.addEventListener('change', syncToolsSheetState);
        mobileToolsSheetMedia.addEventListener('change', applyDeviceTargeting);
    } else {
        mobileToolsSheetMedia.addListener?.(syncToolsSheetState);
        mobileToolsSheetMedia.addListener?.(applyDeviceTargeting);
    }

    document.querySelectorAll('[data-device-target-override]').forEach((button) => {
        button.addEventListener('click', () => {
            body.classList.add('device-target-override');
        });
    });

    document.querySelectorAll('[data-close-tools-menu]').forEach((button) => {
        button.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            closeAllDropdowns();
        });
    });

    const globalSearchOverlay = document.getElementById('global-search-overlay');
    const globalSearchInput = document.getElementById('global-search-input');
    const globalSearchResults = document.getElementById('global-search-results');
    const globalSearchUrl = body.dataset.globalSearchUrl;
    let globalSearchController = null;
    let globalSearchItems = [];
    let globalSearchActiveIndex = 0;

    const globalSearchThemeMap = {
        home: ['194, 65, 12', '#c2410c', '#f97316'],
        weather: ['8, 145, 178', '#0891b2', '#38bdf8'],
        chat: ['22, 163, 74', '#15803d', '#4ade80'],
        users: ['124, 58, 237', '#6d28d9', '#a78bfa'],
        notes: ['217, 119, 6', '#d97706', '#facc15'],
        clock: ['2, 132, 199', '#0284c7', '#22d3ee'],
        skribble: ['219, 39, 119', '#db2777', '#a855f7'],
        uno: ['220, 38, 38', '#dc2626', '#7c3aed'],
        kniffel: ['234, 88, 12', '#ea580c', '#fb923c'],
        hangman: ['100, 116, 139', '#475569', '#8b5cf6'],
        werewolf: ['79, 70, 229', '#312e81', '#8b5cf6'],
        tictactoe: ['14, 165, 233', '#0284c7', '#2563eb'],
        connectfour: ['239, 68, 68', '#f59e0b', '#ef4444'],
        battleship: ['13, 148, 136', '#0f766e', '#475569'],
        stadtlandfluss: ['5, 150, 105', '#059669', '#14b8a6'],
        pong: ['6, 182, 212', '#06b6d4', '#2563eb'],
        human_benchmark: ['6, 182, 212', '#0891b2', '#22d3ee'],
        game_2048: ['124, 58, 237', '#6d28d9', '#a78bfa'],
        leaderboard: ['217, 119, 6', '#d97706', '#facc15'],
        drift_circuit: ['234, 88, 12', '#ea580c', '#fb923c'],
        snake_powerups: ['22, 163, 74', '#15803d', '#84cc16'],
        cookie_clicker: ['217, 119, 6', '#d97706', '#facc15'],
        cookie_cosmos_v2: ['217, 70, 239', '#f59e0b', '#d946ef'],
        nebula_forge_tycoon: ['168, 85, 247', '#7c3aed', '#ec4899'],
        'note-result': ['217, 119, 6', '#d97706', '#facc15'],
        'file-result': ['22, 163, 74', '#15803d', '#4ade80'],
        'user-result': ['124, 58, 237', '#6d28d9', '#a78bfa'],
        'roadmap-result': ['168, 85, 247', '#7c3aed', '#d946ef'],
    };
    const globalSearchFallbackThemes = [
        ['37, 99, 235', '#2563eb', '#06b6d4'],
        ['22, 163, 74', '#15803d', '#84cc16'],
        ['217, 119, 6', '#d97706', '#facc15'],
        ['124, 58, 237', '#6d28d9', '#c084fc'],
        ['219, 39, 119', '#db2777', '#f472b6'],
        ['234, 88, 12', '#ea580c', '#fb923c'],
        ['8, 145, 178', '#0891b2', '#22d3ee'],
        ['71, 85, 105', '#334155', '#64748b'],
    ];

    function escapeHtml(value) {
        return String(value || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function resolveGlobalSearchTheme(value) {
        const key = String(value || 'default').toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'default';
        let colors = globalSearchThemeMap[key];
        if (!colors) {
            const hash = [...key].reduce((sum, character) => sum + character.charCodeAt(0), 0);
            colors = globalSearchFallbackThemes[hash % globalSearchFallbackThemes.length];
        }
        return { key, rgb: colors[0], start: colors[1], end: colors[2] };
    }

    const commandCopy = {
        de: {
            action: 'Aktion',
            command: 'Befehl',
            open: '\u00d6ffnen',
            apply: 'Anwenden',
            newNoteTitle: 'Neue Notiz',
            newNoteSubtitle: 'Sofort eine neue Notiz erstellen.',
            uploadFileTitle: 'Datei hochladen',
            uploadFileSubtitle: 'Datei-Share \u00f6ffnen und Upload starten.',
            openChatTitle: 'Chat \u00f6ffnen',
            openChatSubtitle: 'Direkt zu deinen Chats springen.',
            openGamesTitle: 'Spiel starten',
            openGamesSubtitle: 'Spielebibliothek \u00f6ffnen und ein Spiel w\u00e4hlen.',
            openToolsTitle: 'Tools \u00f6ffnen',
            openToolsSubtitle: 'Alle Werkzeuge und Helfer anzeigen.',
            openThemeTitle: 'Theme wechseln',
            openThemeSubtitle: 'Design-Editor mit Farben und Optionen \u00f6ffnen.',
            toggleDarkTitle: 'Dark Mode umschalten',
            toggleDarkSubtitle: 'Zwischen hellem und dunklem Modus wechseln.',
            themeSky: 'Theme: Blau',
            themeForest: 'Theme: Gr\u00fcn',
            themeRose: 'Theme: Rose',
            themeGraphite: 'Theme: Graphit',
            themeViolet: 'Theme: Violett',
            themeSunset: 'Theme: Sunset',
            themeLunora: 'Theme: Lunora',
            themePresetSubtitle: 'Theme-Preset direkt anwenden.',
            startGamePrefix: 'Spiel starten',
            gameSubtitle: 'Spiel direkt \u00f6ffnen.',
            noResults: 'Kein Befehl oder Treffer gefunden.',
        },
        en: {
            action: 'Action',
            command: 'Command',
            open: 'Open',
            apply: 'Apply',
            newNoteTitle: 'New note',
            newNoteSubtitle: 'Create a new note right away.',
            uploadFileTitle: 'Upload file',
            uploadFileSubtitle: 'Open file sharing and start an upload.',
            openChatTitle: 'Open chat',
            openChatSubtitle: 'Jump straight to your chats.',
            openGamesTitle: 'Start game',
            openGamesSubtitle: 'Open the game library and pick a game.',
            openToolsTitle: 'Open tools',
            openToolsSubtitle: 'Show all tools and helpers.',
            openThemeTitle: 'Switch theme',
            openThemeSubtitle: 'Open the design editor with colors and options.',
            toggleDarkTitle: 'Toggle dark mode',
            toggleDarkSubtitle: 'Switch between light and dark mode.',
            themeSky: 'Theme: Blue',
            themeForest: 'Theme: Green',
            themeRose: 'Theme: Rose',
            themeGraphite: 'Theme: Graphite',
            themeViolet: 'Theme: Violet',
            themeSunset: 'Theme: Sunset',
            themeLunora: 'Theme: Lunora',
            themePresetSubtitle: 'Apply this theme preset directly.',
            startGamePrefix: 'Start game',
            gameSubtitle: 'Open this game directly.',
            noResults: 'No command or result found.',
        },
    };

    function commandText(key) {
        const language = (document.documentElement.lang || 'de').toLowerCase().startsWith('en') ? 'en' : 'de';
        return commandCopy[language][key] || commandCopy.de[key] || key;
    }

    function normalizeCommandText(value) {
        return String(value || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
    }

    function readJsonScriptArray(id) {
        const element = document.getElementById(id);

        if (!element) {
            return [];
        }

        try {
            const parsed = JSON.parse(element.textContent || '[]');
            return Array.isArray(parsed) ? parsed : [];
        } catch (error) {
            return [];
        }
    }

    const globalSearchBlockedPaths = new Set(readJsonScriptArray('access-blocked-paths'));
    const globalSearchHiddenPaths = new Set(readJsonScriptArray('access-hidden-paths'));

    function getCommandPath(url) {
        try {
            return new URL(url, window.location.origin).pathname;
        } catch (error) {
            return '';
        }
    }

    function canShowUrlCommand(url) {
        const path = getCommandPath(url);

        if (!path) {
            return true;
        }

        return !globalSearchBlockedPaths.has(path)
            && !globalSearchHiddenPaths.has(path)
            && deviceTargetMatches(toolDeviceTargetPaths[path]);
    }

    function makeCommand({
        id,
        title,
        subtitle,
        keywords = '',
        icon = 'fa-solid fa-bolt',
        theme = 'command',
        badge = commandText('action'),
        url = '',
        action = '',
        value = '',
        priority = 100,
        defaultVisible = false,
    }) {
        return {
            id,
            title,
            subtitle,
            keywords,
            icon,
            theme,
            badge,
            kind: commandText('command'),
            url,
            action,
            value,
            priority,
            defaultVisible,
            source: 'command',
        };
    }

    function buildStaticCommands() {
        const config = globalSearchOverlay?.dataset || {};
        const noteCreateUrl = config.noteCreateUrl || '/notes/new/';
        const fileUploadUrl = config.fileUploadUrl || '/datei-share/#file-share-upload';
        const chatUrl = config.chatUrl || '/chat/';
        const themePresets = [
            ['theme-sky', commandText('themeSky'), 'sky'],
            ['theme-forest', commandText('themeForest'), 'forest'],
            ['theme-rose', commandText('themeRose'), 'rose'],
            ['theme-graphite', commandText('themeGraphite'), 'graphite'],
            ['theme-violet', commandText('themeViolet'), 'violet'],
            ['theme-sunset', commandText('themeSunset'), 'sunset'],
            ['theme-lunora', commandText('themeLunora'), 'lunora-theme'],
        ];

        return [
            makeCommand({
                id: 'new-note',
                title: commandText('newNoteTitle'),
                subtitle: commandText('newNoteSubtitle'),
                keywords: 'notiz note neu erstellen schreiben todo',
                icon: 'fa-regular fa-note-sticky',
                theme: 'note-result',
                badge: commandText('open'),
                url: noteCreateUrl,
                priority: 1,
                defaultVisible: true,
            }),
            makeCommand({
                id: 'upload-file',
                title: commandText('uploadFileTitle'),
                subtitle: commandText('uploadFileSubtitle'),
                keywords: 'datei upload hochladen teilen share file senden',
                icon: 'fa-solid fa-file-arrow-up',
                theme: 'file-result',
                badge: commandText('open'),
                url: fileUploadUrl,
                priority: 2,
                defaultVisible: true,
            }),
            makeCommand({
                id: 'open-chat',
                title: commandText('openChatTitle'),
                subtitle: commandText('openChatSubtitle'),
                keywords: 'chat nachricht dm gruppe oeffnen message',
                icon: 'fa-solid fa-comments',
                theme: 'chat',
                badge: commandText('open'),
                url: chatUrl,
                priority: 3,
                defaultVisible: true,
            }),
            makeCommand({
                id: 'open-games-menu',
                title: commandText('openGamesTitle'),
                subtitle: commandText('openGamesSubtitle'),
                keywords: 'spiel spiele game starten spielen library bibliothek',
                icon: 'fa-solid fa-gamepad',
                theme: 'game_2048',
                action: 'open-games-menu',
                priority: 4,
                defaultVisible: true,
            }),
            makeCommand({
                id: 'open-theme-editor',
                title: commandText('openThemeTitle'),
                subtitle: commandText('openThemeSubtitle'),
                keywords: 'theme design farbe farben wechseln anpassen editor',
                icon: 'fa-solid fa-palette',
                theme: 'roadmap-result',
                action: 'open-theme-editor',
                priority: 5,
                defaultVisible: true,
            }),
            makeCommand({
                id: 'open-tools-menu',
                title: commandText('openToolsTitle'),
                subtitle: commandText('openToolsSubtitle'),
                keywords: 'tool tools werkzeuge menu oeffnen',
                icon: 'fa-solid fa-table-cells-large',
                theme: 'home',
                action: 'open-tools-menu',
                priority: 6,
                defaultVisible: true,
            }),
            makeCommand({
                id: 'toggle-dark-mode',
                title: commandText('toggleDarkTitle'),
                subtitle: commandText('toggleDarkSubtitle'),
                keywords: 'dark mode dunkel hell light theme nacht',
                icon: 'fa-solid fa-circle-half-stroke',
                theme: 'clock',
                action: 'toggle-dark-mode',
                priority: 30,
            }),
            ...themePresets.map(([id, title, preset], index) => makeCommand({
                id,
                title,
                subtitle: commandText('themePresetSubtitle'),
                keywords: `theme design preset farbe anwenden wechseln ${title}`,
                icon: 'fa-solid fa-swatchbook',
                theme: id,
                badge: commandText('apply'),
                action: 'apply-theme-preset',
                value: preset,
                priority: 40 + index,
            })),
        ].filter((command) => !command.url || canShowUrlCommand(command.url));
    }

    function buildGameCommands() {
        const seenUrls = new Set();

        return [...document.querySelectorAll('#games-menu-dropdown a[data-game-card][href]')]
            .filter((link) => (
                !link.hidden
                && link.dataset.accessHidden !== 'true'
                && !link.classList.contains('is-access-hidden')
                && !link.classList.contains('is-access-locked')
                && canShowUrlCommand(link.getAttribute('href'))
            ))
            .map((link, index) => {
                const url = link.getAttribute('href');

                if (!url || seenUrls.has(url)) {
                    return null;
                }

                seenUrls.add(url);
                const title = link.dataset.gameName || link.querySelector('strong')?.textContent?.trim() || link.textContent.trim();
                const subtitle = link.querySelector('small')?.textContent?.trim() || commandText('gameSubtitle');
                const theme = link.dataset.gameTheme || link.dataset.gameName || 'game';
                const icon = link.querySelector('.game-menu-icon i')?.className || 'fa-solid fa-gamepad';

                return makeCommand({
                    id: `game-${index}`,
                    title: `${commandText('startGamePrefix')}: ${title}`,
                    subtitle,
                    keywords: `${title} ${subtitle} ${link.dataset.gameCategory || ''} spiel game starten spielen`,
                    icon,
                    theme,
                    badge: commandText('open'),
                    url,
                    priority: 70 + index,
                });
            })
            .filter(Boolean);
    }

    function getCommandResults(query) {
        const normalizedQuery = normalizeCommandText(query).trim();
        const queryTokens = normalizedQuery.split(/\s+/).filter(Boolean);
        const commands = [...buildStaticCommands(), ...buildGameCommands()];

        return commands
            .filter((command) => {
                if (!queryTokens.length) {
                    return command.defaultVisible;
                }

                const searchable = normalizeCommandText([
                    command.title,
                    command.subtitle,
                    command.keywords,
                    command.badge,
                ].join(' '));

                return queryTokens.every((token) => searchable.includes(token));
            })
            .sort((a, b) => a.priority - b.priority || a.title.localeCompare(b.title))
            .slice(0, queryTokens.length ? 10 : 6);
    }

    function setActiveGlobalSearchResult(index) {
        if (!globalSearchItems.length || !globalSearchResults) {
            globalSearchActiveIndex = 0;
            return;
        }

        globalSearchActiveIndex = (index + globalSearchItems.length) % globalSearchItems.length;

        globalSearchResults.querySelectorAll('.global-search-result').forEach((result) => {
            const isActive = Number(result.dataset.searchIndex) === globalSearchActiveIndex;
            result.classList.toggle('is-active', isActive);
            result.setAttribute('aria-selected', String(isActive));

            if (isActive) {
                result.scrollIntoView({ block: 'nearest' });
            }
        });
    }

    function executeGlobalSearchItem(item) {
        if (!item) {
            return;
        }

        if (item.action === 'open-games-menu') {
            closeGlobalSearch();
            clickMenuButtonAfterCurrentEvent(gamesMenuButton, { forceMobileHeaderHidden: true });
            return;
        }

        if (item.action === 'open-tools-menu') {
            closeGlobalSearch();
            clickMenuButtonAfterCurrentEvent(toolsMenuButton);
            return;
        }

        if (item.action === 'open-theme-editor') {
            closeGlobalSearch();
            document.getElementById('theme-editor-button')?.click();
            return;
        }

        if (item.action === 'toggle-dark-mode') {
            closeGlobalSearch();
            darkModeButton?.click();
            return;
        }

        if (item.action === 'apply-theme-preset') {
            saveThemePreset(item.value);
            closeGlobalSearch();
            return;
        }

        if (item.url) {
            window.location.href = item.url;
        }
    }

    function renderGlobalSearchResults(results, query = globalSearchInput?.value || '') {
        const commandResults = getCommandResults(query);
        const deviceResults = (results || [])
            .filter((item) => deviceTargetMatches(item.device_target))
            .map((item) => ({ ...item, source: 'search' }));
        globalSearchItems = [...commandResults, ...deviceResults].slice(0, 24);
        globalSearchActiveIndex = 0;
        if (!globalSearchResults) {
            return;
        }
        if (!globalSearchItems.length) {
            const emptyText = globalSearchOverlay?.dataset.commandEmpty || commandText('noResults');
            globalSearchResults.innerHTML = `
                <div class="global-search-empty">
                    <i class="fa-regular fa-face-meh"></i>
                    <p>${escapeHtml(emptyText)}</p>
                </div>
            `;
            return;
        }

        globalSearchResults.innerHTML = globalSearchItems.map((item, index) => {
            const theme = resolveGlobalSearchTheme(item.theme || item.kind);
            const element = item.action && !item.url ? 'button' : 'a';
            const behaviorAttributes = item.url
                ? `href="${escapeHtml(item.url)}"`
                : 'type="button"';
            const commandClass = item.source === 'command' ? ' is-command' : '';
            return `
            <${element} class="global-search-result${commandClass}${index === 0 ? ' is-active' : ''}" ${behaviorAttributes} data-search-index="${index}" data-search-theme="${escapeHtml(theme.key)}" aria-selected="${index === 0 ? 'true' : 'false'}" style="--search-result-rgb:${theme.rgb};--search-result-start:${theme.start};--search-result-end:${theme.end}">
                <span class="global-search-result-icon"><i class="${escapeHtml(item.icon || 'fa-solid fa-link')}"></i></span>
                <span class="global-search-result-copy">
                    <strong>${escapeHtml(item.title)}</strong>
                    <small>${escapeHtml(item.subtitle)}</small>
                </span>
                <span class="global-search-result-kind">${escapeHtml(item.badge || item.kind)}</span>
            </${element}>
        `;
        }).join('');
    }

    function runGlobalSearch(query = '') {
        if (!globalSearchUrl) {
            renderGlobalSearchResults([], query);
            return;
        }

        globalSearchController?.abort();
        globalSearchController = new AbortController();
        const url = `${globalSearchUrl}?q=${encodeURIComponent(query)}`;

        fetch(url, {
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
            signal: globalSearchController.signal,
        })
            .then((response) => response.ok ? response.json() : Promise.reject(response))
            .then((data) => renderGlobalSearchResults(data.results || [], query))
            .catch((error) => {
                if (error.name !== 'AbortError') {
                    renderGlobalSearchResults([], query);
                }
            });
    }

    function openGlobalSearch() {
        if (!globalSearchOverlay) {
            return;
        }
        closeAllDropdowns();
        globalSearchOverlay.hidden = false;
        body.classList.add('global-search-open');
        if (globalSearchInput) {
            globalSearchInput.placeholder = globalSearchOverlay.dataset.commandPlaceholder || globalSearchInput.placeholder;
        }
        const title = document.getElementById('global-search-title');
        if (title && globalSearchOverlay.dataset.commandTitle) {
            title.textContent = globalSearchOverlay.dataset.commandTitle;
        }
        const hint = globalSearchOverlay.querySelector('.global-search-meta span');
        if (hint && globalSearchOverlay.dataset.commandHint) {
            hint.textContent = globalSearchOverlay.dataset.commandHint;
        }
        window.setTimeout(() => {
            globalSearchInput?.focus({ preventScroll: true });
            globalSearchInput?.select();
        }, 30);
        runGlobalSearch(globalSearchInput?.value || '');
    }

    function closeGlobalSearch() {
        if (!globalSearchOverlay) {
            return;
        }
        globalSearchOverlay.hidden = true;
        body.classList.remove('global-search-open');
    }

    document.querySelectorAll('[data-open-global-search]').forEach((button) => {
        button.addEventListener('click', openGlobalSearch);
    });

    document.querySelectorAll('[data-close-global-search]').forEach((button) => {
        button.addEventListener('click', closeGlobalSearch);
    });

    globalSearchInput?.addEventListener('input', () => {
        renderGlobalSearchResults([], globalSearchInput.value);
        window.clearTimeout(globalSearchInput.searchTimeout);
        globalSearchInput.searchTimeout = window.setTimeout(() => runGlobalSearch(globalSearchInput.value), 120);
    });

    globalSearchInput?.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveGlobalSearchResult(globalSearchActiveIndex + (event.key === 'ArrowDown' ? 1 : -1));
            return;
        }

        if (event.key === 'Home' && globalSearchItems.length) {
            event.preventDefault();
            setActiveGlobalSearchResult(0);
            return;
        }

        if (event.key === 'End' && globalSearchItems.length) {
            event.preventDefault();
            setActiveGlobalSearchResult(globalSearchItems.length - 1);
            return;
        }

        if (event.key === 'Enter' && globalSearchItems[globalSearchActiveIndex]) {
            event.preventDefault();
            executeGlobalSearchItem(globalSearchItems[globalSearchActiveIndex]);
        }
    });

    globalSearchResults?.addEventListener('click', (event) => {
        const result = event.target.closest('.global-search-result');

        if (!result) {
            return;
        }

        const index = Number(result.dataset.searchIndex);
        const item = globalSearchItems[index];

        if (!item) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
        executeGlobalSearchItem(item);
    });

    globalSearchResults?.addEventListener('mousemove', (event) => {
        const result = event.target.closest('.global-search-result');

        if (!result) {
            return;
        }

        const index = Number(result.dataset.searchIndex);
        if (Number.isInteger(index) && index !== globalSearchActiveIndex) {
            setActiveGlobalSearchResult(index);
        }
    });

    document.querySelectorAll('[data-open-tools-menu]').forEach((button) => {
        button.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            closeGlobalSearch();
            clickMenuButtonAfterCurrentEvent(toolsMenuButton);
        });
    });

    document.querySelectorAll('[data-open-theme-editor]').forEach((button) => {
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            closeGlobalSearch();
            document.getElementById('theme-editor-button')?.click();
        });
    });

    document.addEventListener('click', () => {
        closeAllDropdowns();
    });

    document.addEventListener('keydown', (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
            event.preventDefault();
            openGlobalSearch();
            return;
        }
        if (event.key === 'Escape') {
            closeGlobalSearch();
        }
        if (event.key === 'Escape') {
            closeAllDropdowns();
        }
    });

    function setupSwipeCloseGestures() {
        enableSwipeDismiss(toolsMenuDropdown, closeAllDropdowns, { threshold: 88 });
        enableSwipeDismiss(document.querySelector('.global-search-panel'), closeGlobalSearch, { threshold: 96 });

        document.querySelectorAll('.avatar-crop-dialog, .clock-settings-modal').forEach((dialog) => {
            const closeButton = dialog.querySelector('[data-avatar-crop-close], [data-clock-settings-close], [data-modal-close]');
            enableSwipeDismiss(dialog, () => {
                closeButton?.click();
            }, { threshold: 92 });
        });
    }

    setupSwipeCloseGestures();

    function setupPwaInstallPrompt() {
        const installButton = document.getElementById('pwa-install-button');
        let deferredInstallPrompt = null;

        const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
        const isLocalhost = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
        const canRegisterServiceWorker = 'serviceWorker' in navigator && (window.isSecureContext || isLocalhost);

        if (canRegisterServiceWorker) {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('/service-worker.js').catch(() => {
                });
            });
        }

        if (!installButton) {
            return;
        }

        if (isStandalone) {
            installButton.hidden = true;
            installButton.classList.remove('is-visible');
            return;
        }

        const showInstallButton = () => {
            installButton.hidden = false;
            installButton.classList.add('is-visible');
        };

        if (canRegisterServiceWorker) {
            showInstallButton();
        }

        window.addEventListener('beforeinstallprompt', (event) => {
            event.preventDefault();
            deferredInstallPrompt = event;
            showInstallButton();
        });

        installButton.addEventListener('click', async () => {
            if (!deferredInstallPrompt) {
                const isIos = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
                const message = isIos
                    ? 'iPhone/iPad: Öffne diese Seite in Safari, tippe auf Teilen und dann auf „Zum Home-Bildschirm“.'
                    : 'Chrome/Edge: Nutze das Installieren-Symbol in der Adressleiste oder das Browser-Menü „App installieren“. Lokal funktioniert das über localhost, auf dem Server über HTTPS.';
                showAppToast(message, { level: 'info', duration: 9000 });
                return;
            }

            installButton.disabled = true;
            deferredInstallPrompt.prompt();

            try {
                const choice = await deferredInstallPrompt.userChoice;
                if (choice && choice.outcome === 'accepted') {
                    installButton.hidden = true;
                    installButton.classList.remove('is-visible');
                }
            } finally {
                deferredInstallPrompt = null;
                installButton.disabled = false;
            }
        });

        window.addEventListener('appinstalled', () => {
            deferredInstallPrompt = null;
            installButton.hidden = true;
            installButton.classList.remove('is-visible');
        });
    }

    setupPwaInstallPrompt();

});
document.addEventListener("submit", (event) => {
    const form = event.target.closest?.("form");
    if (!form || !form.action.includes("/accounts/logout/")) return;
    window.MyToolsShoppingOffline?.clearAll?.();
    if (!("indexedDB" in window) || window.MyToolsShoppingOffline) return;
    indexedDB.deleteDatabase("mytools-shopping-v1");
}, {capture: true});

document.addEventListener("change", (event) => {
    if (event.target.matches("[data-autosubmit]")) {
        event.target.form.submit();
    }
});
