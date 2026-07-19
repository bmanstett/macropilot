/* MacroPilot — accessible SVG charts (line, bars) with tooltips.
   Global: window.CHARTS */
(function () {
  'use strict';

  const W = 640, H = 280, PAD = { t: 16, r: 14, b: 30, l: 46 };

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }

  function niceTicks(min, max, count) {
    if (min === max) { min -= 1; max += 1; }
    const span = max - min;
    const step0 = span / (count || 4);
    const mag = Math.pow(10, Math.floor(Math.log10(step0)));
    let step = mag;
    for (const m of [1, 2, 2.5, 5, 10]) { if (step0 <= m * mag) { step = m * mag; break; } }
    const lo = Math.floor(min / step) * step;
    const ticks = [];
    for (let v = lo; v <= max + step * 0.001; v += step) ticks.push(Math.round(v * 1000) / 1000);
    return ticks;
  }

  // series: [{name, color, points:[{x: dateISO or number, y}], dashed, area}]
  // opts: {yZero, yFmt, xIsDate, summary, height}
  function lineChart(container, series, opts) {
    opts = opts || {};
    const height = opts.height || H;
    const all = series.flatMap((s) => s.points);
    if (all.length === 0) {
      container.innerHTML = '<p class="empty">Not enough data yet.</p>';
      return;
    }
    const xs = all.map((p) => typeof p.x === 'string' ? new Date(p.x + 'T12:00').getTime() : p.x);
    const ys = all.map((p) => p.y);
    let xMin = Math.min(...xs), xMax = Math.max(...xs);
    if (xMin === xMax) { xMin -= 86400000; xMax += 86400000; }
    let yMin = opts.yZero ? 0 : Math.min(...ys), yMax = Math.max(...ys);
    if (!opts.yZero) { const padY = (yMax - yMin) * 0.12 || 1; yMin -= padY; yMax += padY; }
    else yMax *= 1.08;
    if (yMin === yMax) { yMin -= 1; yMax += 1; }

    const iw = W - PAD.l - PAD.r, ih = height - PAD.t - PAD.b;
    const X = (x) => PAD.l + (x - xMin) / (xMax - xMin) * iw;
    const Y = (y) => PAD.t + ih - (y - yMin) / (yMax - yMin) * ih;

    const yTicks = niceTicks(yMin, yMax, 4);
    const fmtY = opts.yFmt || ((v) => Math.round(v).toLocaleString());

    let g = '';
    for (const t of yTicks) {
      if (t < yMin - 0.001 || t > yMax + 0.001) continue;
      g += `<line x1="${PAD.l}" y1="${Y(t)}" x2="${W - PAD.r}" y2="${Y(t)}" stroke="var(--line)" stroke-width="1"/>`;
      g += `<text x="${PAD.l - 8}" y="${Y(t) + 4}" text-anchor="end" font-size="11" fill="var(--text-3)">${esc(fmtY(t))}</text>`;
    }
    // x labels: 4 evenly spaced
    const nLab = Math.min(4, all.length);
    for (let i = 0; i < nLab; i++) {
      const xv = xMin + (xMax - xMin) * (nLab === 1 ? 0 : i / (nLab - 1));
      const lab = opts.xIsDate === false ? String(Math.round(xv)) :
        new Date(xv).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      g += `<text x="${X(xv)}" y="${height - 8}" text-anchor="middle" font-size="11" fill="var(--text-3)">${esc(lab)}</text>`;
    }

    let paths = '';
    for (const s of series) {
      if (!s.points.length) continue;
      const pts = s.points.map((p) => {
        const xv = typeof p.x === 'string' ? new Date(p.x + 'T12:00').getTime() : p.x;
        return { X: X(xv), Y: Y(p.y), raw: p };
      });
      const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p.X.toFixed(1)},${p.Y.toFixed(1)}`).join('');
      if (s.area) {
        paths += `<path d="${d}L${pts[pts.length - 1].X},${Y(yMin)}L${pts[0].X},${Y(yMin)}Z" fill="${s.color}" opacity="0.08"/>`;
      }
      paths += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2.5}" ${s.dashed ? 'stroke-dasharray="6 5"' : ''} stroke-linejoin="round" stroke-linecap="round"/>`;
      if (s.dots && pts.length <= 120) {
        for (const p of pts) paths += `<circle cx="${p.X.toFixed(1)}" cy="${p.Y.toFixed(1)}" r="3" fill="${s.color}"/>`;
      }
    }

    const label = opts.summary || 'Chart';
    container.innerHTML =
      `<div style="position:relative">
        <svg viewBox="0 0 ${W} ${height}" role="img" aria-label="${esc(label)}">${g}${paths}</svg>
      </div>
      ${series.length > 1 ? `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>` : ''}
      ${opts.summary ? `<p class="tiny">${esc(opts.summary)}</p>` : ''}`;

    // Tap/hover tooltip: nearest point on first series with data
    const wrap = container.firstElementChild;
    const svg = wrap.querySelector('svg');
    const flat = series.flatMap((s) => s.points.map((p) => ({
      s, p, X: X(typeof p.x === 'string' ? new Date(p.x + 'T12:00').getTime() : p.x), Y: Y(p.y)
    })));
    let tip = null;
    function showTip(clientX, clientY) {
      const rect = svg.getBoundingClientRect();
      const px = (clientX - rect.left) / rect.width * W;
      let best = null, bd = Infinity;
      for (const f of flat) {
        const d = Math.abs(f.X - px);
        if (d < bd) { bd = d; best = f; }
      }
      if (!best || bd > 40) { hideTip(); return; }
      if (!tip) { tip = document.createElement('div'); tip.className = 'chart-tip'; wrap.appendChild(tip); }
      const dateLab = typeof best.p.x === 'string' ? CALC.fmtDate(best.p.x, 'short') : best.p.x;
      tip.textContent = `${dateLab}: ${(opts.yFmt || ((v) => Math.round(v)))(best.p.y)}${best.s.name ? ' · ' + best.s.name : ''}`;
      tip.style.left = (best.X / W * rect.width) + 'px';
      tip.style.top = (best.Y / (opts.height || H) * rect.height) + 'px';
    }
    function hideTip() { if (tip) { tip.remove(); tip = null; } }
    svg.addEventListener('pointerdown', (e) => showTip(e.clientX, e.clientY));
    svg.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'mouse') showTip(e.clientX, e.clientY); });
    svg.addEventListener('pointerleave', hideTip);
  }

  // Simple horizontal bar list: rows [{label, value, max, color, fmt}]
  function barList(container, rows, opts) {
    opts = opts || {};
    const max = opts.max || Math.max(...rows.map((r) => r.value), 1);
    container.innerHTML = rows.map((r) => `
      <div class="macro-row">
        <div class="spread"><span>${esc(r.label)}</span><span class="muted">${esc(r.display != null ? r.display : Math.round(r.value).toLocaleString())}</span></div>
        <div class="bar"><i style="width:${Math.min(100, r.value / max * 100).toFixed(1)}%;background:${r.color || 'var(--accent)'}"></i></div>
      </div>`).join('');
  }

  // Weekly vertical bars: points [{label, value}]
  function weekBars(container, points, opts) {
    opts = opts || {};
    const height = 180;
    const max = Math.max(...points.map((p) => p.value), opts.refLine || 1, 1);
    const bw = Math.min(48, (W - 60) / points.length - 8);
    let bars = '', labels = '';
    points.forEach((p, i) => {
      const x = 40 + i * ((W - 60) / points.length) + ((W - 60) / points.length - bw) / 2;
      const bh = Math.max(2, p.value / max * (height - 46));
      bars += `<rect x="${x}" y="${height - 26 - bh}" width="${bw}" height="${bh}" rx="5" fill="${p.color || 'var(--accent)'}" opacity="${p.faded ? 0.35 : 0.9}"/>`;
      labels += `<text x="${x + bw / 2}" y="${height - 10}" text-anchor="middle" font-size="10" fill="var(--text-3)">${esc(p.label)}</text>`;
      if (p.value > 0 && points.length <= 10) {
        labels += `<text x="${x + bw / 2}" y="${height - 30 - bh}" text-anchor="middle" font-size="10" fill="var(--text-2)">${Math.round(p.value).toLocaleString()}</text>`;
      }
    });
    let ref = '';
    if (opts.refLine) {
      const ry = height - 26 - opts.refLine / max * (height - 46);
      ref = `<line x1="36" y1="${ry}" x2="${W - 10}" y2="${ry}" stroke="var(--text-3)" stroke-dasharray="5 4" stroke-width="1.5"/>
             <text x="${W - 12}" y="${ry - 4}" text-anchor="end" font-size="10" fill="var(--text-3)">${esc(opts.refLabel || 'target')}</text>`;
    }
    container.innerHTML = `<svg viewBox="0 0 ${W} ${height}" role="img" aria-label="${esc(opts.summary || 'Bar chart')}">${bars}${ref}${labels}</svg>
      ${opts.summary ? `<p class="tiny">${esc(opts.summary)}</p>` : ''}`;
  }

  // SVG progress ring. pct 0..1+ (over 1 shows warn color)
  function ring(pct, size, color, centerHtml, label) {
    const r = (size - 12) / 2, c = size / 2, circ = 2 * Math.PI * r;
    const capped = Math.min(pct, 1);
    const col = pct > 1.02 ? 'var(--warn)' : color;
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(label || '')}">
      <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="var(--card-2)" stroke-width="9"/>
      <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${col}" stroke-width="9"
        stroke-linecap="round" stroke-dasharray="${(capped * circ).toFixed(1)} ${circ.toFixed(1)}"
        transform="rotate(-90 ${c} ${c})"/>
      <foreignObject x="0" y="0" width="${size}" height="${size}">
        <div xmlns="http://www.w3.org/1999/xhtml" style="width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">${centerHtml}</div>
      </foreignObject>
    </svg>`;
  }

  window.CHARTS = { lineChart, barList, weekBars, ring };
})();
