(() => {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__AGY_JJK_LOADED) return;
  window.__AGY_JJK_LOADED = true;

  const STORAGE_KEY = 'agyJjkTheme.v3';
  const DEFAULTS = {
    theme: 'void',
    intensity: 85,
    paused: false,
    recolor: true,
    domainBar: true,
    glyphs: 'ascii',
    scale: 'fine',
    mode: 'hd'
  };

  const SCALE_CELL = {
    fine: 10,
    normal: 13,
    chunky: 17
  };

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULTS };
      const parsed = JSON.parse(raw);
      const themes = globalThis.__AGY_JJK_THEMES || {};
      return {
        theme: themes[parsed.theme] ? parsed.theme : DEFAULTS.theme,
        intensity: Number.isFinite(parsed.intensity) ? Math.max(15, Math.min(100, parsed.intensity)) : DEFAULTS.intensity,
        paused: Boolean(parsed.paused),
        recolor: parsed.recolor !== false,
        domainBar: parsed.domainBar !== false,
        glyphs: ['ascii', 'braille', 'blocks', 'katakana'].includes(parsed.glyphs) ? parsed.glyphs : DEFAULTS.glyphs,
        scale: ['fine', 'normal', 'chunky'].includes(parsed.scale) ? parsed.scale : DEFAULTS.scale,
        mode: ['hd', 'hybrid', 'ascii'].includes(parsed.mode) ? parsed.mode : DEFAULTS.mode
      };
    } catch {
      return { ...DEFAULTS };
    }
  }

  let prefs = loadPrefs();
  let panelOpen = false;
  let focused = true;
  let rafId = 0;
  let lastFrame = 0;
  let elapsed = 0;
  let canvas = null;
  let ctx = null;
  let styleTag = null;
  let shadowRoot = null;
  let domainBarHost = null;
  let domainBarShadow = null;
  let composerObserver = null;
  let reducedMotion = false;

  try {
    reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {}

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {}
  }

  function buildRecolorCss(t) {
    if (!t || t.id === 'off') {
      return `
        #agy-jjk-canvas {
          display: none !important;
        }
        #agy-jjk-domain-bar {
          display: none !important;
        }
      `;
    }

    const transparentShell = `
      html {
        background-color: ${t.bg} !important;
      }
      body,
      #root,
      #root > div,
      .agy-shell,
      .agy-inset-shell,
      .agy-sheet,
      .bg-sidebar,
      .agy-sheet[data-sheet-inset] [data-main-content-body],
      .md-sticky-message-bleed,
      .md-sticky-message-bleed::before,
      .md-sticky-message-bleed::after {
        background: transparent !important;
        background-color: transparent !important;
      }
      .agy-sheet [class*="bottom-0"][class*="pointer-events-none"] {
        background-image: none !important;
      }
      .agy-shell {
        position: relative !important;
        z-index: 1 !important;
        isolation: isolate !important;
      }
      #agy-jjk-canvas {
        position: fixed !important;
        inset: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        pointer-events: none !important;
        z-index: 0 !important;
        display: block !important;
        opacity: ${(prefs.intensity / 100).toFixed(2)} !important;
      }
    `;

    if (!prefs.recolor) {
      return transparentShell;
    }

    const tokens = {
      background: t.chrome,
      foreground: t.fg,
      'secondary-foreground': t.muted,
      'muted-foreground': t.muted,
      muted: t.card,
      card: t.card,
      'card-border': t.border,
      border: t.border,
      sidebar: t.chrome,
      'sidebar-muted': t.card,
      'sidebar-secondary': t.panel,
      'sidebar-accent': t.card,
      'sidebar-accent-foreground': t.fg,
      'sidebar-border': t.border,
      primary: t.accent,
      'primary-foreground': t.fg,
      popover: t.panel,
      'popover-foreground': t.fg,
      accent: t.card,
      'accent-foreground': t.fg,
      input: t.border,
      ring: t.accent,
      surface: t.chrome,
      'surface-base': t.chrome,
      'surface-elevated': t.panel,
      'surface-1': t.panel,
      'surface-2': t.card,
      'surface-3': t.card
    };
    const vars = Object.entries(tokens)
      .flatMap(([k, v]) => [`--${k}:${v}!important`, `--color-${k}:${v}!important`])
      .join(';');

    return `
      :root, body, #root, #root .dark, .agy-shell {
        ${vars};
        color: ${t.fg};
      }
      ${transparentShell}
      .agy-inset-shell > div:first-child > div:first-child,
      [aria-label="Sidebar"],
      nav.bg-sidebar {
        background-color: color-mix(in srgb, ${t.bg} 44%, transparent) !important;
        backdrop-filter: blur(10px) !important;
        -webkit-backdrop-filter: blur(10px) !important;
        border-right: 1px solid ${t.border} !important;
      }
      .agy-shell > .shrink-0 {
        background-color: color-mix(in srgb, ${t.bg} 46%, transparent) !important;
        backdrop-filter: blur(10px) !important;
        -webkit-backdrop-filter: blur(10px) !important;
      }
      .agy-inset-shell [data-side-panel-body] {
        background-color: color-mix(in srgb, ${t.bg} 62%, transparent) !important;
        backdrop-filter: blur(12px) !important;
        -webkit-backdrop-filter: blur(12px) !important;
        border-left: 1px solid ${t.border} !important;
      }
      @keyframes agyJjkEnergyFlow {
        0% { background-position: 0% 50%; }
        50% { background-position: 100% 50%; }
        100% { background-position: 0% 50%; }
      }
      .surface-composer {
        position: relative !important;
        background: color-mix(in srgb, ${t.bg} 56%, transparent) !important;
        border: 1px solid color-mix(in srgb, ${t.accent} 48%, ${t.border}) !important;
        box-shadow: 0 12px 34px rgba(0, 0, 0, 0.44), 0 0 0 1px color-mix(in srgb, ${t.accent} 20%, transparent), 0 0 24px color-mix(in srgb, ${t.accent} 18%, transparent) !important;
        backdrop-filter: blur(18px) saturate(135%) !important;
        -webkit-backdrop-filter: blur(18px) saturate(135%) !important;
        transition: border-color 0.2s ease, box-shadow 0.25s ease, background 0.2s ease !important;
      }
      .surface-composer::before {
        content: '' !important;
        position: absolute !important;
        top: -1px !important;
        left: 18px !important;
        right: 18px !important;
        height: 2px !important;
        border-radius: 999px !important;
        background: linear-gradient(90deg, transparent, ${t.accent}, ${t.secondary}, ${t.accent}, transparent) !important;
        background-size: 200% 100% !important;
        animation: agyJjkEnergyFlow 4.5s ease infinite !important;
        pointer-events: none !important;
        opacity: 0.9 !important;
      }
      .surface-composer:focus-within {
        background: color-mix(in srgb, ${t.bg} 66%, transparent) !important;
        border-color: ${t.accent} !important;
        box-shadow: 0 14px 38px rgba(0, 0, 0, 0.52), 0 0 0 1.5px ${t.accent}, 0 0 28px color-mix(in srgb, ${t.accent} 36%, transparent), 0 0 54px color-mix(in srgb, ${t.secondary} 18%, transparent) !important;
      }
      .surface-composer-card {
        background: color-mix(in srgb, ${t.card} 70%, transparent) !important;
        border-color: color-mix(in srgb, ${t.accent} 26%, transparent) !important;
      }
      .surface-composer button[type="submit"],
      .surface-composer button[aria-label*="Send" i],
      .surface-composer button[aria-label*="Submit" i],
      .surface-composer button[data-testid*="send" i] {
        background: linear-gradient(135deg, ${t.accent}, ${t.secondary}) !important;
        color: #ffffff !important;
        border: 0 !important;
        box-shadow: 0 0 14px color-mix(in srgb, ${t.accent} 48%, transparent) !important;
      }
      .agy-sheet {
        text-shadow: 0 1px 4px ${t.bg};
      }
      .surface-composer, .agy-user-bubble {
        text-shadow: none;
      }
    `;
  }

  function ensureDomainBar() {
    const composer = document.querySelector('.surface-composer');
    if (!composer || !composer.parentElement) return;

    if (!domainBarHost) {
      domainBarHost = document.createElement('div');
      domainBarHost.id = 'agy-jjk-domain-bar';
      domainBarHost.style.cssText = 'display:block;width:100%;margin-bottom:6px;pointer-events:auto;';
      domainBarShadow = domainBarHost.attachShadow({ mode: 'open' });
      domainBarShadow.innerHTML = `
        <style>
          * { box-sizing: border-box; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
          .bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 4px 12px;
            border-radius: 999px;
            border: 1px solid var(--bar-border, rgba(56,189,248,0.28));
            background: var(--bar-bg, rgba(8,11,24,0.68));
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            box-shadow: 0 4px 18px rgba(0,0,0,0.32);
          }
          .left {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
          }
          .pulse {
            width: 7px;
            height: 7px;
            border-radius: 50%;
            background: var(--bar-acc, #38bdf8);
            box-shadow: 0 0 10px var(--bar-acc, #38bdf8);
            flex-shrink: 0;
          }
          .jp {
            font-size: 10.5px;
            font-weight: 700;
            color: var(--bar-acc, #38bdf8);
            letter-spacing: 0.08em;
            white-space: nowrap;
          }
          .sep {
            color: rgba(255,255,255,0.24);
            font-size: 10px;
          }
          .domain {
            font-size: 10px;
            font-weight: 700;
            letter-spacing: 0.14em;
            color: var(--bar-fg, #eaf2ff);
            opacity: 0.92;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .right {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            flex-shrink: 0;
          }
          .qdot {
            width: 13px;
            height: 13px;
            border-radius: 50%;
            border: 1.5px solid rgba(255,255,255,0.24);
            padding: 0;
            cursor: pointer;
            transition: transform 0.14s ease, border-color 0.15s ease, box-shadow 0.15s ease;
          }
          .qdot:hover { transform: scale(1.18); border-color: #ffffff; }
          .qdot.active {
            border-color: #ffffff;
            transform: scale(1.15);
            box-shadow: 0 0 10px var(--dot-glow, #38bdf8);
          }
          .gear {
            margin-left: 2px;
            padding: 1px 6px;
            border-radius: 999px;
            border: 1px solid rgba(255,255,255,0.14);
            background: rgba(255,255,255,0.06);
            color: #cbd5e1;
            font-size: 10px;
            font-weight: 600;
            cursor: pointer;
          }
          .gear:hover { background: rgba(255,255,255,0.14); color: #ffffff; }
        </style>
        <div class="bar" id="jjk-bar">
          <div class="left">
            <span class="pulse"></span>
            <span class="jp" id="jjk-jp">領域展開</span>
            <span class="sep">·</span>
            <span class="domain" id="jjk-domain">UNLIMITED VOID</span>
          </div>
          <div class="right" id="jjk-qdots"></div>
        </div>
      `;
    }

    if (domainBarHost.parentElement !== composer.parentElement || domainBarHost.nextSibling !== composer) {
      composer.parentElement.insertBefore(domainBarHost, composer);
    }

    renderDomainBarState();
  }

  function renderDomainBarState() {
    if (!domainBarHost || !domainBarShadow) return;
    const themes = globalThis.__AGY_JJK_THEMES || {};
    const active = themes[prefs.theme];
    const visible = Boolean(active && active.id !== 'off' && prefs.domainBar);
    domainBarHost.style.display = visible ? 'block' : 'none';
    if (!visible) return;

    const bar = domainBarShadow.getElementById('jjk-bar');
    bar.style.setProperty('--bar-acc', active.accent);
    bar.style.setProperty('--bar-fg', active.fg);
    bar.style.setProperty('--bar-border', active.border);
    bar.style.setProperty('--bar-bg', `color-mix(in srgb, ${active.bg} 66%, transparent)`);

    domainBarShadow.getElementById('jjk-jp').textContent = active.jp || '領域展開';
    domainBarShadow.getElementById('jjk-domain').textContent = active.domain || active.name.toUpperCase();

    const qdots = domainBarShadow.getElementById('jjk-qdots');
    qdots.innerHTML = '';
    for (const id of ['void', 'shrine', 'blackflash', 'shadows']) {
      const t = themes[id];
      if (!t) continue;
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'qdot' + (prefs.theme === id ? ' active' : '');
      dot.title = `${t.name} (${t.subtitle})`;
      dot.style.background = `linear-gradient(135deg, ${t.accent}, ${t.secondary})`;
      dot.style.setProperty('--dot-glow', t.accent);
      dot.addEventListener('click', () => {
        prefs.theme = id;
        savePrefs();
        applyThemeStyles();
      });
      qdots.appendChild(dot);
    }

    const gear = document.createElement('button');
    gear.type = 'button';
    gear.className = 'gear';
    gear.title = 'Open JJK Themes (Ctrl+Alt+W)';
    gear.textContent = 'Themes';
    gear.addEventListener('click', () => {
      panelOpen = !panelOpen;
      renderPanelState();
    });
    qdots.appendChild(gear);
  }

  function applyThemeStyles() {
    if (!styleTag) {
      styleTag = document.createElement('style');
      styleTag.id = 'agy-jjk-theme-style';
      (document.head || document.documentElement).appendChild(styleTag);
    }
    const themes = globalThis.__AGY_JJK_THEMES || {};
    const active = themes[prefs.theme] || themes.off;
    styleTag.textContent = buildRecolorCss(active);
    if (canvas) {
      canvas.style.opacity = (prefs.intensity / 100).toFixed(2);
      canvas.style.display = prefs.theme === 'off' ? 'none' : 'block';
    }
    ensureDomainBar();
    renderPanelState();
  }

  function resizeCanvas() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function drawFrame(now) {
    rafId = requestAnimationFrame(drawFrame);
    if (!canvas || !ctx || prefs.theme === 'off' || document.hidden) return;
    const targetFps = focused ? 30 : 10;
    const minDelta = 1000 / targetFps;
    if (lastFrame && now - lastFrame < minDelta) return;
    const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0.016;
    lastFrame = now;

    if (!prefs.paused && !reducedMotion) {
      elapsed += dt;
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w < 2 || h < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.floor(w * dpr);
    const targetH = Math.floor(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const themes = globalThis.__AGY_JJK_THEMES || {};
    const active = themes[prefs.theme];
    if (!active) return;

    ctx.fillStyle = active.bg;
    ctx.fillRect(0, 0, w, h);

    const fontSize = SCALE_CELL[prefs.scale] || 10;
    const cellW = Math.max(6, Math.round(fontSize * 0.62));
    const cellH = fontSize;
    const cols = Math.ceil(w / cellW);
    const rows = Math.ceil(h / cellH);

    if (prefs.mode !== 'hd') {
      ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.textBaseline = 'top';
    }

    if (typeof globalThis.__AGY_JJK_DRAW === 'function') {
      globalThis.__AGY_JJK_DRAW(prefs.theme, ctx, cols, rows, cellW, cellH, elapsed, prefs.glyphs, prefs.mode, w, h);
    }
  }

  function createPanelDom() {
    const host = document.createElement('div');
    host.id = 'agy-jjk-host';
    host.style.cssText = 'position:fixed;bottom:0;right:0;z-index:2147483000;pointer-events:none;';
    document.body.appendChild(host);

    shadowRoot = host.attachShadow({ mode: 'open' });
    shadowRoot.innerHTML = `
      <style>
        * { box-sizing: border-box; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
        .toggle {
          position: fixed;
          bottom: 14px;
          right: 16px;
          pointer-events: auto;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 5px 11px;
          border-radius: 999px;
          border: 1px solid rgba(255,255,255,0.16);
          background: rgba(9, 11, 20, 0.78);
          color: #f1f5f9;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          backdrop-filter: blur(12px);
          opacity: 0.82;
          box-shadow: 0 6px 20px rgba(0,0,0,0.45);
          transition: opacity 0.15s ease, transform 0.12s ease, border-color 0.15s ease;
        }
        .toggle:hover { opacity: 1; transform: translateY(-1px); border-color: rgba(255,255,255,0.34); }
        .dot { width: 7px; height: 7px; border-radius: 50%; background: #38bdf8; box-shadow: 0 0 8px currentColor; }
        .panel {
          position: fixed;
          bottom: 48px;
          right: 16px;
          width: 316px;
          pointer-events: auto;
          border-radius: 16px;
          border: 1px solid rgba(255,255,255,0.14);
          background: rgba(10, 12, 22, 0.94);
          color: #f1f5f9;
          padding: 14px;
          box-shadow: 0 24px 60px rgba(0,0,0,0.68);
          backdrop-filter: blur(18px);
          display: none;
        }
        .panel.open { display: block; }
        .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
        .title { font-size: 13px; font-weight: 700; letter-spacing: 0.02em; }
        .badge { font-size: 10px; color: #94a3b8; border: 1px solid rgba(255,255,255,0.12); border-radius: 6px; padding: 2px 6px; }
        .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px; }
        .card {
          position: relative;
          overflow: hidden;
          border-radius: 11px;
          border: 1.5px solid rgba(255,255,255,0.10);
          background: #080a12;
          padding: 0;
          cursor: pointer;
          text-align: left;
          transition: transform 0.12s ease, border-color 0.15s ease, box-shadow 0.15s ease;
        }
        .card:hover { transform: translateY(-1px); border-color: rgba(255,255,255,0.28); }
        .card.active {
          border-color: var(--acc, #38bdf8);
          box-shadow: 0 0 0 1px var(--acc, #38bdf8), 0 6px 18px rgba(0,0,0,0.45);
        }
        .thumb {
          display: block;
          width: 100%;
          height: 76px;
          object-fit: cover;
          filter: brightness(0.95) contrast(1.05);
        }
        .card-foot {
          padding: 6px 8px;
          background: linear-gradient(180deg, rgba(8,10,18,0.85), rgba(8,10,18,0.98));
        }
        .card-name { font-size: 11px; font-weight: 700; color: #f8fafc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .card-sub { font-size: 9.5px; color: #94a3b8; margin-top: 1px; }
        .active-pill {
          position: absolute;
          top: 6px;
          right: 6px;
          padding: 2px 6px;
          border-radius: 999px;
          font-size: 8.5px;
          font-weight: 800;
          letter-spacing: 0.04em;
          color: #ffffff;
          background: var(--acc, #38bdf8);
          box-shadow: 0 2px 8px rgba(0,0,0,0.5);
          display: none;
        }
        .card.active .active-pill { display: inline-block; }
        .row { display: flex; justify-content: space-between; align-items: center; margin-top: 9px; font-size: 11px; color: #cbd5e1; }
        input[type="range"] { width: 100%; margin-top: 4px; accent-color: #38bdf8; }
        .chips { display: flex; gap: 5px; margin-top: 5px; flex-wrap: wrap; }
        .chip {
          padding: 4px 8px;
          border-radius: 7px;
          border: 1px solid rgba(255,255,255,0.12);
          background: rgba(255,255,255,0.04);
          color: #cbd5e1;
          font-size: 10.5px;
          cursor: pointer;
        }
        .chip.active { background: rgba(56, 189, 248, 0.22); border-color: #38bdf8; color: #ffffff; font-weight: 600; }
        .actions { display: flex; gap: 6px; margin-top: 12px; }
        .btn {
          flex: 1;
          padding: 6px 8px;
          border-radius: 8px;
          border: 1px solid rgba(255,255,255,0.14);
          background: rgba(255,255,255,0.06);
          color: #f8fafc;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        .btn:hover { background: rgba(255,255,255,0.12); }
        .hidden { display: none !important; }
      </style>
      <button class="toggle" type="button" id="jjk-toggle" title="Toggle JJK Themes (Ctrl+Alt+W)">
        <span class="dot" id="jjk-dot"></span>
        <span>JJK</span>
      </button>
      <div class="panel" id="jjk-panel">
        <div class="header">
          <div class="title">JJK Themes</div>
          <div class="badge">Ctrl+Alt+W</div>
        </div>
        <div class="grid" id="jjk-cards"></div>
        <div class="row">
          <span>Wallpaper Brightness</span>
          <span id="jjk-int-val">85%</span>
        </div>
        <input type="range" id="jjk-int" min="15" max="100" step="1" />
        <div class="row"><span>Display Mode</span></div>
        <div class="chips" id="jjk-modes"></div>
        <div id="jjk-ascii-opts">
          <div class="row"><span>Glyph Style</span></div>
          <div class="chips" id="jjk-glyphs"></div>
        </div>
        <div class="row">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input type="checkbox" id="jjk-recolor" />
            <span>Theme UI chrome (sidebar &amp; composer)</span>
          </label>
        </div>
        <div class="row">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input type="checkbox" id="jjk-domainbar" />
            <span>Domain bar above chat</span>
          </label>
        </div>
        <div class="actions">
          <button class="btn" type="button" id="jjk-pause">Pause</button>
          <button class="btn" type="button" id="jjk-off">Turn Off</button>
        </div>
      </div>
    `;

    shadowRoot.getElementById('jjk-toggle').addEventListener('click', () => {
      panelOpen = !panelOpen;
      renderPanelState();
    });

    const slider = shadowRoot.getElementById('jjk-int');
    slider.addEventListener('input', (e) => {
      prefs.intensity = Number(e.target.value);
      savePrefs();
      applyThemeStyles();
    });

    const recolorCb = shadowRoot.getElementById('jjk-recolor');
    recolorCb.addEventListener('change', (e) => {
      prefs.recolor = Boolean(e.target.checked);
      savePrefs();
      applyThemeStyles();
    });

    const domainBarCb = shadowRoot.getElementById('jjk-domainbar');
    domainBarCb.addEventListener('change', (e) => {
      prefs.domainBar = Boolean(e.target.checked);
      savePrefs();
      applyThemeStyles();
    });

    shadowRoot.getElementById('jjk-pause').addEventListener('click', () => {
      prefs.paused = !prefs.paused;
      savePrefs();
      renderPanelState();
    });

    shadowRoot.getElementById('jjk-off').addEventListener('click', () => {
      prefs.theme = 'off';
      savePrefs();
      applyThemeStyles();
    });

    renderPanelState();
  }

  function renderPanelState() {
    if (!shadowRoot) return;
    const themes = globalThis.__AGY_JJK_THEMES || {};
    const artMap = globalThis.__AGY_JJK_ART || {};
    const active = themes[prefs.theme] || themes.off;
    const panel = shadowRoot.getElementById('jjk-panel');
    const dot = shadowRoot.getElementById('jjk-dot');
    const cardsEl = shadowRoot.getElementById('jjk-cards');
    const modesEl = shadowRoot.getElementById('jjk-modes');
    const asciiOpts = shadowRoot.getElementById('jjk-ascii-opts');
    const glyphsEl = shadowRoot.getElementById('jjk-glyphs');
    const intVal = shadowRoot.getElementById('jjk-int-val');
    const intSlider = shadowRoot.getElementById('jjk-int');
    const recolorCb = shadowRoot.getElementById('jjk-recolor');
    const domainBarCb = shadowRoot.getElementById('jjk-domainbar');
    const pauseBtn = shadowRoot.getElementById('jjk-pause');

    panel.classList.toggle('open', panelOpen);
    dot.style.background = active ? active.accent : '#64748b';
    intVal.textContent = `${prefs.intensity}%`;
    intSlider.value = String(prefs.intensity);
    recolorCb.checked = prefs.recolor;
    domainBarCb.checked = prefs.domainBar;
    pauseBtn.textContent = prefs.paused ? 'Resume' : 'Pause';
    asciiOpts.classList.toggle('hidden', prefs.mode === 'hd');

    cardsEl.innerHTML = '';
    for (const id of ['void', 'shrine', 'blackflash', 'shadows']) {
      const t = themes[id];
      if (!t) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'card' + (prefs.theme === id ? ' active' : '');
      btn.style.setProperty('--acc', t.accent);
      const src = artMap[id] || '';
      btn.innerHTML = `
        <img class="thumb" src="${src}" alt="${t.name}" />
        <span class="active-pill">ACTIVE</span>
        <div class="card-foot">
          <div class="card-name">${t.name}</div>
          <div class="card-sub">${t.subtitle}</div>
        </div>
      `;
      btn.addEventListener('click', () => {
        prefs.theme = id;
        savePrefs();
        applyThemeStyles();
      });
      cardsEl.appendChild(btn);
    }

    modesEl.innerHTML = '';
    for (const [mId, mLabel] of [['hd', 'HD Wallpaper'], ['hybrid', 'ASCII + Glow'], ['ascii', 'Pure ASCII']]) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip' + (prefs.mode === mId ? ' active' : '');
      chip.textContent = mLabel;
      chip.addEventListener('click', () => {
        prefs.mode = mId;
        savePrefs();
        renderPanelState();
      });
      modesEl.appendChild(chip);
    }

    glyphsEl.innerHTML = '';
    for (const g of ['ascii', 'braille', 'blocks', 'katakana']) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip' + (prefs.glyphs === g ? ' active' : '');
      chip.textContent = g.charAt(0).toUpperCase() + g.slice(1);
      chip.addEventListener('click', () => {
        prefs.glyphs = g;
        savePrefs();
        renderPanelState();
      });
      glyphsEl.appendChild(chip);
    }
  }

  function boot() {
    if (!document.body) {
      setTimeout(boot, 100);
      return;
    }
    if (!document.getElementById('agy-jjk-canvas')) {
      canvas = document.createElement('canvas');
      canvas.id = 'agy-jjk-canvas';
      document.body.prepend(canvas);
      ctx = canvas.getContext('2d');
      resizeCanvas();
    }
    createPanelDom();
    applyThemeStyles();

    if (!composerObserver && typeof MutationObserver !== 'undefined') {
      composerObserver = new MutationObserver(() => {
        if (!domainBarHost || !domainBarHost.isConnected) {
          ensureDomainBar();
        }
      });
      composerObserver.observe(document.body, { childList: true, subtree: true });
    }

    window.addEventListener('resize', resizeCanvas, { passive: true });
    window.addEventListener('focus', () => { focused = true; });
    window.addEventListener('blur', () => { focused = false; });
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        panelOpen = !panelOpen;
        renderPanelState();
      } else if (e.key === 'Escape' && panelOpen) {
        panelOpen = false;
        renderPanelState();
      }
    });

    if (!rafId) {
      rafId = requestAnimationFrame(drawFrame);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
