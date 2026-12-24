/* Regression kit — shared by aadt-regression.html and stormwater-regression.html.
   Ordinary least squares (OLS) linear regression, fitted in the browser, plus small
   D3 chart helpers. No data leaves the page. */
(function () {
  'use strict';

  // ── Ordinary least squares ───────────────────────────────────────────────
  // rows: array of objects; yKey: the column to predict; xKeys: predictor columns.
  // Solves the "normal equations" (XᵀX)·b = Xᵀy, which give the coefficients b that
  // make the sum of squared errors as small as possible.
  function ols(rows, yKey, xKeys) {
    const n = rows.length, k = xKeys.length + 1;           // +1 for the intercept
    const X = rows.map(r => [1].concat(xKeys.map(c => +r[c])));
    const y = rows.map(r => +r[yKey]);
    // XᵀX (k×k) and Xᵀy (k)
    const A = Array.from({ length: k }, () => new Array(k).fill(0));
    const v = new Array(k).fill(0);
    for (let i = 0; i < n; i++) {
      for (let a = 0; a < k; a++) {
        v[a] += X[i][a] * y[i];
        for (let b = 0; b < k; b++) A[a][b] += X[i][a] * X[i][b];
      }
    }
    const coef = solve(A, v);
    if (!coef) return null;                                  // predictors perfectly overlap
    const yhat = X.map(row => row.reduce((s, x, j) => s + x * coef[j], 0));
    const resid = y.map((yy, i) => yy - yhat[i]);
    const mean = y.reduce((s, x) => s + x, 0) / n;
    const sse = resid.reduce((s, e) => s + e * e, 0);
    const sst = y.reduce((s, x) => s + (x - mean) * (x - mean), 0);
    const r2 = 1 - sse / sst;
    return {
      coef, xKeys, yhat, resid, n, k,
      r2,
      adjR2: 1 - (1 - r2) * (n - 1) / (n - k),
      rmse: Math.sqrt(sse / (n - k)),                         // typical size of an error
      predict: obj => coef[0] + xKeys.reduce((s, c, j) => s + coef[j + 1] * (+obj[c]), 0)
    };
  }

  // Gauss–Jordan elimination with partial pivoting (fine for a handful of predictors).
  function solve(A, v) {
    const n = v.length, M = A.map((row, i) => row.concat([v[i]]));
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-10) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c] / M[c][c];
        for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j];
      }
    }
    return M.map((row, i) => row[n] / row[i]);
  }

  function corr(a, b) {
    const n = a.length, ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n;
    let sab = 0, saa = 0, sbb = 0;
    for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
    return sab / Math.sqrt(saa * sbb);
  }

  // ── Formatting ───────────────────────────────────────────────────────────
  const fmt = (x, d = 0) => Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const signed = (x, d = 0) => (x >= 0 ? '+' : '−') + fmt(Math.abs(x), d);

  // ── Tooltip ──────────────────────────────────────────────────────────────
  function tooltip() {
    let el = document.querySelector('.rk-tip');
    if (!el) { el = document.createElement('div'); el.className = 'rk-tip'; el.setAttribute('role', 'tooltip'); document.body.appendChild(el); }
    return {
      show(html, evt) {
        el.innerHTML = html; el.style.display = 'block';
        const pad = 14, w = el.offsetWidth, h = el.offsetHeight;
        let x = evt.clientX + pad, y = evt.clientY - h - pad;
        if (x + w > window.innerWidth - 8) x = evt.clientX - w - pad;
        if (y < 8) y = evt.clientY + pad;
        el.style.left = x + 'px'; el.style.top = y + 'px';
      },
      hide() { el.style.display = 'none'; }
    };
  }

  // Responsive SVG with margins; returns { svg, g, w, h }.
  function frame(container, height, margin) {
    const box = d3.select(container);
    box.selectAll('*').remove();
    const width = Math.max(320, container.clientWidth || 640);
    const m = Object.assign({ top: 18, right: 22, bottom: 44, left: 64 }, margin || {});
    const svg = box.append('svg').attr('viewBox', `0 0 ${width} ${height}`).attr('width', '100%').attr('role', 'img');
    const g = svg.append('g').attr('transform', `translate(${m.left},${m.top})`);
    return { svg, g, w: width - m.left - m.right, h: height - m.top - m.bottom, m };
  }

  function axes(g, x, y, w, h, opts) {
    const o = opts || {};
    g.append('g').attr('class', 'rk-grid').call(d3.axisLeft(y).ticks(o.yTicks || 5).tickSize(-w).tickFormat(''));
    g.append('g').attr('class', 'rk-axis').attr('transform', `translate(0,${h})`)
      .call(d3.axisBottom(x).ticks(o.xTicks || 8).tickFormat(o.xFormat || null).tickSizeOuter(0));
    g.append('g').attr('class', 'rk-axis').call(d3.axisLeft(y).ticks(o.yTicks || 5).tickFormat(o.yFormat || null).tickSizeOuter(0));
    if (o.xLabel) g.append('text').attr('class', 'rk-axis-label').attr('x', w / 2).attr('y', h + 38).attr('text-anchor', 'middle').text(o.xLabel);
    if (o.yLabel) g.append('text').attr('class', 'rk-axis-label').attr('transform', 'rotate(-90)').attr('x', -h / 2).attr('y', -48).attr('text-anchor', 'middle').text(o.yLabel);
  }

  // Step-by-step walkthrough: a row of numbered step buttons and one pane that shows the chosen step.
  // steps: [{ title, html: () => string }]. Returns { refresh } to redraw the open step (e.g. after a refit).
  function stepper(container, steps) {
    let current = 0;
    container.innerHTML = '<div class="bs-nav" role="tablist"></div><div class="bs-pane" role="tabpanel" aria-live="polite"></div>' +
      '<div class="bs-foot"><button type="button" class="bs-prev">&larr; Previous</button><span class="bs-count"></span><button type="button" class="bs-next">Next step &rarr;</button></div>';
    const nav = container.querySelector('.bs-nav'), pane = container.querySelector('.bs-pane');
    const prev = container.querySelector('.bs-prev'), next = container.querySelector('.bs-next'), count = container.querySelector('.bs-count');
    steps.forEach((s, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'tab');
      b.innerHTML = `<span>${i + 1}</span>${s.title}`;
      b.addEventListener('click', () => show(i));
      nav.appendChild(b);
    });
    function show(i) {
      current = Math.max(0, Math.min(steps.length - 1, i));
      [...nav.children].forEach((b, j) => { b.classList.toggle('on', j === current); b.classList.toggle('done', j < current); b.setAttribute('aria-selected', j === current); });
      pane.innerHTML = `<h3>Step ${current + 1}. ${steps[current].title}</h3>` + steps[current].html();
      prev.disabled = current === 0; next.disabled = current === steps.length - 1;
      count.textContent = `${current + 1} of ${steps.length}`;
    }
    prev.addEventListener('click', () => show(current - 1));
    next.addEventListener('click', () => show(current + 1));
    show(0);
    return { refresh: () => show(current) };
  }

  window.RegressionKit = { ols, corr, fmt, signed, tooltip, frame, axes, stepper };
})();
