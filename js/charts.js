/* =========================================================
   charts.js — رسومات SVG مكتوبة بإيدنا (من غير أي مكتبة)
   كل دالة بترجّع نص SVG جاهز يتحط في الصفحة.
   ========================================================= */
window.TolCharts = (function () {
  const MONTHS_SHORT = ['ينا', 'فبر', 'مار', 'أبر', 'ماي', 'يون', 'يول', 'أغس', 'سبت', 'أكت', 'نوف', 'ديس'];
  const AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  const ar = n => String(n).replace(/[0-9]/g, d => AR[+d]);

  /* منحنى ناعم (Catmull-Rom → Bezier) */
  function smoothPath(points) {
    if (!points.length) return '';
    if (points.length === 1) return 'M' + points[0].x + ' ' + points[0].y;
    let d = 'M' + points[0].x + ' ' + points[0].y;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i - 1] || points[i];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[i + 2] || p2;
      const t = 0.18;
      const c1x = p1.x + (p2.x - p0.x) * t;
      const c1y = p1.y + (p2.y - p0.y) * t;
      const c2x = p2.x - (p3.x - p1.x) * t;
      const c2y = p2.y - (p3.y - p1.y) * t;
      d += ' C' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) + ', ' +
                 c2x.toFixed(1) + ' ' + c2y.toFixed(1) + ', ' +
                 p2.x.toFixed(1) + ' ' + p2.y.toFixed(1);
    }
    return d;
  }

  /* ---------- كيرف السعادة والإنجاز ---------- */
  function lineChart(opts) {
    const W = 820, H = 300;
    const pad = { t: 26, r: 18, b: 34, l: 46 };
    const innerW = W - pad.l - pad.r;
    const innerH = H - pad.t - pad.b;
    const yMax = opts.yMax || 5;
    const labels = opts.labels || MONTHS_SHORT;

    const x = i => pad.l + (innerW / (labels.length - 1)) * i;
    const y = v => pad.t + innerH - (Math.max(0, Math.min(yMax, v)) / yMax) * innerH;

    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="كيرف السنة">';

    /* شبكة أفقية */
    svg += '<g class="chart-grid">';
    for (let v = 0; v <= yMax; v++) {
      svg += '<line x1="' + pad.l + '" y1="' + y(v).toFixed(1) + '" x2="' + (W - pad.r) + '" y2="' + y(v).toFixed(1) + '"' +
             (v === 0 ? ' stroke-opacity="1"' : ' stroke-dasharray="3 5"') + '/>';
    }
    svg += '</g>';

    /* أرقام المحور الرأسي */
    svg += '<g class="chart-axis">';
    for (let v = 1; v <= yMax; v++) {
      svg += '<text x="' + (pad.l - 12) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + ar(v) + '</text>';
    }
    svg += '</g>';

    /* أسماء الشهور */
    svg += '<g class="chart-axis">';
    labels.forEach((lbl, i) => {
      svg += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 12) + '" text-anchor="middle">' + lbl + '</text>';
    });
    svg += '</g>';

    /* السلاسل */
    (opts.series || []).forEach((s, si) => {
      const pts = s.values.map((v, i) => ({ x: x(i), y: y(v) }));
      const path = smoothPath(pts);
      if (s.area) {
        svg += '<path class="chart-area" d="' + path + ' L' + x(labels.length - 1) + ' ' + y(0) +
               ' L' + x(0) + ' ' + y(0) + ' Z" fill="' + s.color + '"/>';
      }
      svg += '<path class="chart-line" d="' + path + '" stroke="' + s.color + '" pathLength="1000" ' +
             'style="stroke-dasharray:1000;stroke-dashoffset:1000;animation:draw 1.4s ' + (0.15 + si * 0.18) + 's var(--ease-out) forwards"/>';
      pts.forEach((p, i) => {
        if (!s.values[i]) return;
        svg += '<circle class="chart-dot" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="4.2" fill="' + s.color + '"/>';
      });
    });

    svg += '</svg>';
    return svg;
  }

  /* ---------- دونات توزيع المزاج ---------- */
  function donut(opts) {
    const values = opts.values || [];
    const colors = opts.colors || [];
    const labels = opts.labels || [];
    const total = values.reduce((a, b) => a + b, 0) || 1;
    const R = 66, SW = 24, C = 2 * Math.PI * R;
    const cx = 90, cy = 90;

    let svg = '<svg viewBox="0 0 180 180" width="180" height="180" role="img" aria-label="توزيع المزاج">';
    svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="none" stroke="var(--surface-3)" stroke-width="' + SW + '"/>';

    let offset = 0;
    values.forEach((v, i) => {
      const len = (v / total) * C;
      svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="none" stroke="' + colors[i] + '" ' +
             'stroke-width="' + SW + '" stroke-linecap="butt" ' +
             'stroke-dasharray="' + len.toFixed(1) + ' ' + (C - len).toFixed(1) + '" ' +
             'stroke-dashoffset="' + (-offset).toFixed(1) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/>';
      offset += len;
    });

    svg += '<text x="' + cx + '" y="' + (cy - 2) + '" text-anchor="middle" style="font:700 22px var(--font-display);fill:var(--ink)">' + ar(total) + '</text>';
    svg += '<text x="' + cx + '" y="' + (cy + 18) + '" text-anchor="middle" style="font:600 10px var(--font-body);fill:var(--ink-3)">' + (opts.centerLabel || 'يوم') + '</text>';
    svg += '</svg>';

    return { svg: svg, labels: labels, values: values, colors: colors, total: total };
  }

  /* ---------- أعمدة أفقية (عدد الأيام في كل شهر) ---------- */
  function bars(opts) {
    const values = opts.values || [];
    const labels = opts.labels || MONTHS_SHORT;
    const max = Math.max.apply(null, values.concat([1]));
    let html = '<div class="hbars">';
    values.forEach((v, i) => {
      const pct = Math.round((v / max) * 100);
      html += '<div class="hrow">' +
        '<span class="hrow__label">' + labels[i] + '</span>' +
        '<span class="hrow__track"><span class="hrow__fill" style="width:' + pct + '%"></span></span>' +
        '<span class="hrow__val">' + ar(v) + '</span>' +
      '</div>';
    });
    html += '</div>';
    return html;
  }

  return { lineChart, donut, bars, MONTHS_SHORT };
})();
