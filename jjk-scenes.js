(() => {
  'use strict';

  const GLYPH_SETS = {
    ascii: ' .,:;-~=+*#%@',
    braille: ' ⠁⠂⠃⠄⠅⠆⠇⠈⠉⠊⠋⠌⠍⠎⠏⠐⠑⠒⠓⠔⠕⠖⠗⠘⠙⠚⠛⠜⠝⠞⠟⠠⠡⠢⠣⠤⠥⠦⠧⠨⠩⠪⠫⠬⠭⠮⠯⠰⠱⠲⠳⠴⠵⠶⠷⠸⠹⠺⠻⠼⠽⠾⠿',
    blocks: ' ░▒▓█',
    katakana: ' ･ｰｦｧｨｩｪｫｬｭｮｯｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ'
  };

  const THEMES = {
    off: {
      id: 'off',
      name: 'Off (Stock)',
      subtitle: 'Original Antigravity look',
      bg: '#0d0e12',
      accent: '#64748b',
      secondary: '#94a3b8'
    },
    void: {
      id: 'void',
      name: 'Unlimited Void',
      subtitle: 'Gojo Satoru',
      jp: '領域展開',
      domain: 'UNLIMITED VOID',
      bg: '#060813',
      chrome: 'rgba(8, 11, 24, 0.84)',
      panel: 'rgba(13, 18, 38, 0.90)',
      card: 'rgba(19, 26, 54, 0.72)',
      border: 'rgba(56, 189, 248, 0.24)',
      fg: '#eaf2ff',
      muted: '#94a8c9',
      accent: '#38bdf8',
      secondary: '#a855f7'
    },
    shrine: {
      id: 'shrine',
      name: 'Malevolent Shrine',
      subtitle: 'Ryomen Sukuna',
      jp: '領域展開',
      domain: 'MALEVOLENT SHRINE',
      bg: '#090406',
      chrome: 'rgba(14, 6, 9, 0.86)',
      panel: 'rgba(22, 9, 13, 0.92)',
      card: 'rgba(34, 13, 18, 0.74)',
      border: 'rgba(220, 38, 38, 0.28)',
      fg: '#fdecec',
      muted: '#c2959a',
      accent: '#ef4444',
      secondary: '#f97316'
    },
    blackflash: {
      id: 'blackflash',
      name: 'Black Flash',
      subtitle: 'Kokusen Lightning',
      jp: '黒閃',
      domain: 'BLACK FLASH',
      bg: '#060508',
      chrome: 'rgba(10, 8, 14, 0.86)',
      panel: 'rgba(17, 12, 22, 0.92)',
      card: 'rgba(26, 16, 30, 0.74)',
      border: 'rgba(244, 63, 94, 0.28)',
      fg: '#fcecf0',
      muted: '#b996a4',
      accent: '#f43f5e',
      secondary: '#c026d3'
    },
    shadows: {
      id: 'shadows',
      name: 'Ten Shadows',
      subtitle: 'Megumi Fushiguro',
      jp: '十種影法術',
      domain: 'TEN SHADOWS',
      bg: '#060a0f',
      chrome: 'rgba(8, 14, 21, 0.86)',
      panel: 'rgba(12, 21, 31, 0.92)',
      card: 'rgba(18, 31, 44, 0.74)',
      border: 'rgba(45, 212, 191, 0.24)',
      fg: '#e6f7f5',
      muted: '#8fb4b3',
      accent: '#2dd4bf',
      secondary: '#6366f1'
    }
  };

  const imgCache = {};
  const sampleCache = {};
  let offscreen = null;
  let offCtx = null;

  function ensureImage(themeId) {
    if (imgCache[themeId]) return imgCache[themeId];
    const artMap = globalThis.__AGY_JJK_ART || {};
    const src = artMap[themeId];
    if (!src || typeof Image === 'undefined') return null;
    const entry = { img: new Image(), ready: false };
    entry.img.onload = () => {
      entry.ready = true;
      delete sampleCache[themeId];
    };
    entry.img.src = src;
    imgCache[themeId] = entry;
    return entry;
  }

  function getCoverCrop(imgW, imgH, targetW, targetH) {
    const imgRatio = imgW / imgH;
    const targetRatio = targetW / targetH;
    let sx = 0;
    let sy = 0;
    let sw = imgW;
    let sh = imgH;
    if (imgRatio > targetRatio) {
      sw = imgH * targetRatio;
      sx = (imgW - sw) * 0.5;
    } else {
      sh = imgW / targetRatio;
      sy = (imgH - sh) * 0.5;
    }
    return { sx, sy, sw, sh };
  }

  function getSampledPixels(themeId, cols, rows, viewW, viewH) {
    const entry = ensureImage(themeId);
    if (!entry || !entry.ready) return null;
    const key = `${cols}x${rows}`;
    if (sampleCache[themeId] && sampleCache[themeId].key === key) {
      return sampleCache[themeId].data;
    }
    if (!offscreen) {
      offscreen = document.createElement('canvas');
      offCtx = offscreen.getContext('2d', { willReadFrequently: true });
    }
    offscreen.width = cols;
    offscreen.height = rows;
    const img = entry.img;
    const crop = getCoverCrop(img.naturalWidth || 1280, img.naturalHeight || 720, viewW, viewH);
    offCtx.clearRect(0, 0, cols, rows);
    offCtx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, cols, rows);
    const data = offCtx.getImageData(0, 0, cols, rows).data;
    sampleCache[themeId] = { key, data };
    return data;
  }

  function hash2(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function drawHdParticles(themeId, ctx, viewW, viewH, t) {
    ctx.save();
    if (themeId === 'void') {
      for (let i = 0; i < 44; i++) {
        const x = hash2(i, 1.7) * viewW;
        const y = hash2(i, 8.3) * viewH;
        const tw = Math.sin(t * 2.1 + i * 2.3) * 0.5 + 0.5;
        if (tw < 0.25) continue;
        const radius = 0.8 + hash2(i, 4.1) * 1.8;
        ctx.fillStyle = i % 3 === 0
          ? `rgba(168, 85, 247, ${(tw * 0.78).toFixed(2)})`
          : `rgba(125, 211, 252, ${(tw * 0.82).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (themeId === 'shrine') {
      for (let i = 0; i < 52; i++) {
        const speed = 18 + hash2(i, 6.4) * 36;
        const y = viewH - ((t * speed + hash2(i, 2.9) * viewH) % viewH);
        const x = (hash2(i, 5.1) * viewW + Math.sin(t * 1.4 + i) * 18 + viewW) % viewW;
        const alpha = 0.35 + 0.55 * (Math.sin(t * 5.2 + i) * 0.5 + 0.5);
        const r = 1.0 + hash2(i, 9.5) * 2.0;
        ctx.fillStyle = i % 2 === 0
          ? `rgba(251, 146, 60, ${alpha.toFixed(2)})`
          : `rgba(239, 68, 68, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      const slashPhase = (t * 0.65) % 4.8;
      if (slashPhase < 0.26) {
        const p = slashPhase / 0.26;
        const fade = 1 - p;
        const x1 = viewW * (0.18 + p * 0.42);
        const y1 = viewH * (0.14 + p * 0.34);
        const x2 = x1 + viewW * 0.16;
        const y2 = y1 + viewH * 0.12;
        ctx.strokeStyle = `rgba(255, 95, 95, ${(fade * 0.75).toFixed(2)})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    } else if (themeId === 'blackflash') {
      const pulse = 0.04 + 0.05 * (Math.sin(t * 6.5) * 0.5 + 0.5);
      const grad = ctx.createRadialGradient(viewW * 0.5, viewH * 0.85, 20, viewW * 0.5, viewH * 0.85, viewW * 0.55);
      grad.addColorStop(0, `rgba(244, 63, 94, ${pulse.toFixed(3)})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);

      for (let i = 0; i < 34; i++) {
        const x = hash2(i + Math.floor(t * 8), 3.3) * viewW;
        const y = hash2(i + Math.floor(t * 8), 7.1) * viewH;
        if (x > viewW * 0.3 && x < viewW * 0.7 && y < viewH * 0.7) continue;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 220, 230, 0.85)' : 'rgba(255, 30, 66, 0.82)';
        ctx.beginPath();
        ctx.arc(x, y, 1.3 + hash2(i, 1.1) * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (themeId === 'shadows') {
      for (let i = 0; i < 36; i++) {
        const speed = 10 + hash2(i, 4.7) * 20;
        const y = viewH - ((t * speed + hash2(i, 1.9) * viewH) % (viewH * 0.75));
        const x = (hash2(i, 8.8) * viewW + Math.sin(t * 0.9 + i) * 24 + viewW) % viewW;
        const alpha = 0.25 + 0.45 * (Math.sin(t * 2.0 + i) * 0.5 + 0.5);
        ctx.fillStyle = i % 2 === 0
          ? `rgba(45, 212, 191, ${alpha.toFixed(2)})`
          : `rgba(99, 102, 241, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(x, y, 1.4 + hash2(i, 3.6) * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawAsciiOverlay(themeId, ctx, cols, rows, cellW, cellH, t) {
    if (themeId === 'void') {
      for (let i = 0; i < 36; i++) {
        const c = Math.floor(hash2(i, 1.3) * cols);
        const r = Math.floor(hash2(i, 7.9) * rows);
        const tw = Math.sin(t * 2.6 + i * 1.9) * 0.5 + 0.5;
        if (tw < 0.45) continue;
        ctx.fillStyle = i % 3 === 0 ? `rgba(168,85,247,${(tw * 0.9).toFixed(2)})` : `rgba(56,189,248,${(tw * 0.9).toFixed(2)})`;
        ctx.fillText(tw > 0.8 ? '✦' : '·', c * cellW, r * cellH);
      }
    } else if (themeId === 'shrine') {
      for (let i = 0; i < 42; i++) {
        const baseC = hash2(i, 3.1) * cols;
        const speed = 3 + hash2(i, 9.2) * 5;
        const r = rows - ((t * speed + hash2(i, 5.4) * rows) % rows);
        const c = Math.floor((baseC + Math.sin(t * 1.8 + i) * 2 + cols) % cols);
        const flick = 0.55 + 0.45 * Math.sin(t * 7 + i);
        ctx.fillStyle = i % 2 === 0 ? `rgba(251,146,60,${flick.toFixed(2)})` : `rgba(239,68,68,${flick.toFixed(2)})`;
        ctx.fillText(flick > 0.8 ? '*' : '·', c * cellW, Math.floor(r) * cellH);
      }
    } else if (themeId === 'blackflash') {
      const snap = Math.floor(t * 10);
      for (let i = 0; i < 30; i++) {
        const c = Math.floor(hash2(i + snap, 2.7) * cols);
        const r = Math.floor(hash2(i + snap, 6.1) * rows);
        if (c >= cols * 0.32 && c <= cols * 0.68 && r <= rows * 0.72) continue;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 210, 220, 0.95)' : 'rgba(255, 30, 66, 0.92)';
        ctx.fillText('*', c * cellW, r * cellH);
      }
    } else if (themeId === 'shadows') {
      for (let i = 0; i < 32; i++) {
        const c = Math.floor((hash2(i, 4.4) * cols + Math.sin(t * 0.9 + i) * 3 + cols) % cols);
        const r = Math.floor(rows - ((t * (1.8 + hash2(i, 8.1) * 2.5) + hash2(i, 2.2) * rows) % (rows * 0.65)));
        const pulse = 0.45 + 0.45 * Math.sin(t * 2.2 + i);
        ctx.fillStyle = i % 2 === 0 ? `rgba(45,212,191,${pulse.toFixed(2)})` : `rgba(99,102,241,${pulse.toFixed(2)})`;
        ctx.fillText(pulse > 0.75 ? '~' : '·', c * cellW, r * cellH);
      }
    }
  }

  function drawJjkScene(themeId, ctx, cols, rows, cellW, cellH, t, style, mode, viewW, viewH) {
    const theme = THEMES[themeId];
    if (!theme || themeId === 'off') return;

    const entry = ensureImage(themeId);
    if (mode === 'hd') {
      if (entry && entry.ready) {
        const img = entry.img;
        const crop = getCoverCrop(img.naturalWidth || 1280, img.naturalHeight || 720, viewW, viewH);
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, viewW, viewH);
        const scrim = ctx.createRadialGradient(viewW * 0.5, viewH * 0.5, viewW * 0.08, viewW * 0.5, viewH * 0.5, viewW * 0.65);
        scrim.addColorStop(0, 'rgba(4, 6, 12, 0.34)');
        scrim.addColorStop(1, 'rgba(4, 6, 12, 0.08)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, viewW, viewH);
        ctx.restore();
      }
      drawHdParticles(themeId, ctx, viewW, viewH, t);
      return;
    }

    if (mode !== 'ascii' && entry && entry.ready) {
      const img = entry.img;
      const crop = getCoverCrop(img.naturalWidth || 1280, img.naturalHeight || 720, viewW, viewH);
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, viewW, viewH);
      ctx.restore();
    }

    const pixels = getSampledPixels(themeId, cols, rows, viewW, viewH);
    const set = GLYPH_SETS[style] || GLYPH_SETS.ascii;
    const setLen = set.length;

    if (pixels) {
      const pulseBase = themeId === 'blackflash'
        ? 0.88 + 0.22 * Math.sin(t * 7.5)
        : 0.92 + 0.12 * Math.sin(t * 1.9);

      for (let r = 0; r < rows; r++) {
        const yPos = r * cellH;
        const rowOffset = r * cols * 4;
        for (let c = 0; c < cols; c++) {
          const idx = rowOffset + c * 4;
          const R = pixels[idx];
          const G = pixels[idx + 1];
          const B = pixels[idx + 2];
          const lum = (0.299 * R + 0.587 * G + 0.114 * B) / 255;
          if (lum < 0.055) continue;

          const wave = Math.sin(c * 0.11 - t * 2.1 + r * 0.07) * 0.08;
          const boosted = Math.min(0.999, Math.pow(lum, 0.82) * pulseBase + wave);
          if (boosted < 0.06) continue;

          const ch = set[Math.floor(boosted * setLen)];
          if (ch === ' ') continue;

          const gain = mode === 'ascii' ? 1.32 : 1.18;
          const cr = Math.min(255, Math.round(R * gain));
          const cg = Math.min(255, Math.round(G * gain));
          const cb = Math.min(255, Math.round(B * gain));
          ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
          ctx.fillText(ch, c * cellW, yPos);
        }
      }
    }

    drawAsciiOverlay(themeId, ctx, cols, rows, cellW, cellH, t);
  }

  globalThis.__AGY_JJK_THEMES = THEMES;
  globalThis.__AGY_JJK_DRAW = drawJjkScene;
})();
