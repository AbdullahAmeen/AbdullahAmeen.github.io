// Eclipse simulator: an animated, physically sensible Sun, Earth and Moon on a canvas.
// Used by the Solar Eclipse card on the home page (js/eclipse-card.js) and, full size with
// controls, on solareclipse.html.
//
// Why eclipses are rare: the Moon's orbit is tilted (about 5 degrees; exaggerated here so it can be
// seen). At most new moons the Moon's shadow passes above or below Earth, and at most full moons the
// Moon passes above or below Earth's shadow. Only when the Moon lines up while crossing Earth's orbital
// plane is there an eclipse. Earth is drawn pixel by pixel as a lit sphere with real continents; the
// Moon's shadow darkens exactly the part of Earth where the Moon blocks the Sun, and the Moon turns
// copper-red only while inside Earth's shadow.
//
//   var sim = EclipseSim.create(canvas, {
//     layout: 'card' | 'auto',     // 'card' = portrait (scene on top, sky below); 'auto' = wide when there is room
//     sizeEl: element,             // element whose box sets the canvas size (default: the canvas)
//     aspect: function (w) {},     // optional: canvas height for a given width (page version)
//     detail: true,                // extra labels and explanations (page version)
//     interactive: true,           // drag to change the viewing angle
//     onPass: function (e) {}      // called at each new / full moon: { kind: 'new'|'full', eclipse: 'Total solar eclipse'|... or null }
//   });
//   sim.play(); sim.pause(); sim.setSpeed(2); sim.next('solar'|'lunar'); sim.setTheta(x);
(function () {
  'use strict';

  // ---- world (Earth radius = 1). The Sun is far away along -x; +y is "up" from Earth's orbital plane.
  var R_ORBIT = 3.0, R_MOON = 0.32, H_MAX = 3.2;        // Moon orbit radius, Moon radius, max height (exaggerated tilt)
  var R_UMBRA = 0.25, R_PEN = 0.7;                      // Moon's shadow at Earth: dark core and soft edge (enlarged to be visible)
  var E_UMBRA = 0.78;                                   // radius of Earth's dark shadow where the Moon crosses it
  // The tilt's crossing line turns 72 deg per orbit: it lines up at a new moon (solar eclipse), then 2.5 orbits
  // later at a full moon (lunar eclipse), and so on. Every other new and full moon misses.
  var PRECESS = 0.4 * Math.PI;
  var NODE0 = -0.6 * Math.PI;                           // first new moon misses, the second is a total solar eclipse
  var SOLAR_AT = 3 * Math.PI, LUNAR_AT = 8 * Math.PI, CYCLE = 10 * Math.PI;   // where those eclipses fall

  var TEXT = {
    'Total solar eclipse': 'The Moon\u2019s shadow falls on Earth. Inside the dark spot, the Sun disappears.',
    'Partial solar eclipse': 'Only the soft edge of the Moon\u2019s shadow touches Earth.',
    'New Moon: shadow misses Earth': 'The tilted orbit carries the Moon above or below the Sun, so its shadow misses.',
    'Total lunar eclipse': 'Earth\u2019s shadow covers the Moon. Sunlight bent through Earth\u2019s air turns it red.',
    'Partial lunar eclipse': 'Part of the Moon slips into Earth\u2019s shadow.',
    'Full Moon: misses Earth\u2019s shadow': 'The Moon passes above or below Earth\u2019s shadow and stays bright.',
    'Sun \u00b7 Earth \u00b7 Moon': 'The Moon circles Earth about once a month on a slightly tilted path.'
  };

  var texData = null, texWaiting = [];
  function loadTexture(done) {
    if (texData) return done(texData);
    texWaiting.push(done);
    if (texWaiting.length > 1) return;
    var im = new Image();
    im.onload = function () {
      var c = document.createElement('canvas'); c.width = 384; c.height = 256;
      var g = c.getContext('2d'); g.drawImage(im, 0, 0, 384, 256);
      try { texData = g.getImageData(0, 0, 384, 256).data; } catch (e) { texData = null; }   // file:// pages can't read pixels
      texWaiting.forEach(function (f) { f(texData); }); texWaiting = [];
    };
    im.src = 'contents/web/continents.webp';
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function smooth(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
  function wrap(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }
  function moonPos(th) { var node = NODE0 + th / (2 * Math.PI) * PRECESS; return [R_ORBIT * Math.cos(th), H_MAX * Math.sin(th - node), R_ORBIT * Math.sin(th)]; }

  // what is happening at this moment, from the geometry
  function state(th) {
    var M = moonPos(th), az = Math.atan2(M[2], -M[0]), off = Math.sqrt(M[1] * M[1] + M[2] * M[2]);
    var nearNew = Math.abs(az) < 0.16, nearFull = Math.abs(wrap(az - Math.PI)) < 0.16, s, gold = false;
    if (nearNew) {
      if (off < 1 + R_UMBRA) { s = 'Total solar eclipse'; gold = true; }
      else if (off < 1 + R_PEN) { s = 'Partial solar eclipse'; gold = true; }
      else s = 'New Moon: shadow misses Earth';
    } else if (nearFull) {
      if (off + R_MOON < E_UMBRA) { s = 'Total lunar eclipse'; gold = true; }
      else if (off - R_MOON < E_UMBRA) { s = 'Partial lunar eclipse'; gold = true; }
      else s = 'Full Moon: misses Earth\u2019s shadow';
    } else s = 'Sun \u00b7 Earth \u00b7 Moon';
    return { M: M, az: az, off: off, status: s, gold: gold };
  }

  function create(canvas, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d');
    var sizeEl = opts.sizeEl || canvas;
    var detail = !!opts.detail;
    var yaw = 35, pitch = 12, CA, SA, CB, SB;
    function setCamera() { CA = Math.cos(yaw * Math.PI / 180); SA = Math.sin(yaw * Math.PI / 180); CB = Math.cos(pitch * Math.PI / 180); SB = Math.sin(pitch * Math.PI / 180); }
    setCamera();

    var W = 0, H = 0, dpr = 1, L = null, theta = opts.theta || 2.2, last = 0, clock = 0;
    var playing = opts.autoplay !== false, visible = false, running = false, speed = 1;
    var tex = null, earthBuf = document.createElement('canvas'), moonBuf = document.createElement('canvas');
    var stars = [], craters = [], prevAz = null;
    for (var i = 0; i < 180; i++) stars.push([Math.random(), Math.random(), Math.random() * 1.1 + 0.3, Math.random()]);
    for (i = 0; i < 22; i++) craters.push([Math.random() * 2 * Math.PI, (Math.random() - 0.5) * 2.6, 0.12 + Math.random() * 0.28, 0.55 + Math.random() * 0.3]);
    loadTexture(function (d) { tex = d; if (!running) draw(); });

    function toView(p) {
      var x1 = p[0] * CA + p[2] * SA, z1 = -p[0] * SA + p[2] * CA;
      return [x1, p[1] * CB - z1 * SB, p[1] * SB + z1 * CB];
    }
    function toWorld(v) {
      var y1 = v[1] * CB + v[2] * SB, z1 = -v[1] * SB + v[2] * CB;
      return [v[0] * CA - z1 * SA, y1, v[0] * SA + z1 * CA];
    }

    function layout() {
      var wide = opts.layout !== 'card' && W >= 640;
      if (!wide) {
        return { wide: false, sw: W, sh: H * 0.6, ex: 0.64 * W, ey: 0.335 * H, k: 0.068 * W,
          sx: -0.1 * W, sr: 0.29 * W, statusY: 0.085 * H, captionY: 0.585 * H, fs: Math.max(10, Math.round(W / 30)),
          panel: { x: 0.07 * W, y: 0.62 * H, w: 0.86 * W, h: 0.33 * H } };
      }
      var S = W * 0.66, k = Math.min(0.068 * S, 0.1 * H);
      return { wide: true, sw: S, sh: H, ex: 0.62 * S, ey: 0.54 * H, k: k,
        sx: -0.08 * S, sr: 0.27 * S, statusY: 0.085 * H, captionY: H - 12, fs: clamp(Math.round(S / 44), 11, 17),
        panel: { x: S + 0.02 * W, y: 0.17 * H, w: W - S - 0.05 * W, h: 0.66 * H } };
    }

    function size() {
      var r = sizeEl.getBoundingClientRect();
      W = r.width;
      H = opts.aspect ? opts.aspect(W) : r.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      L = layout();
    }

    function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); }

    function renderEarth(rpx, M, spin) {
      var n = Math.max(8, Math.round(rpx * dpr)), s2 = 2 * n;
      earthBuf.width = earthBuf.height = s2;
      var g = earthBuf.getContext('2d'), im = g.createImageData(s2, s2), d = im.data;
      for (var py = 0; py < s2; py++) {
        for (var px = 0; px < s2; px++) {
          var vx = (px + 0.5 - n) / n, vy = -(py + 0.5 - n) / n, rr = vx * vx + vy * vy;
          if (rr > 1) continue;
          var vz = Math.sqrt(1 - rr), w = toWorld([vx, vy, vz]);
          var lam = -w[0], day = smooth(-0.1, 0.2, lam);
          // the Moon's shadow: does the line from this point toward the Sun pass close to the Moon?
          var qx = M[0] - w[0], qy = M[1] - w[1], qz = M[2] - w[2], t = -qx;
          if (t > 0) day *= 0.06 + 0.94 * smooth(R_UMBRA, R_PEN, Math.sqrt(Math.max(0, qx * qx + qy * qy + qz * qz - t * t)));
          var lon = Math.atan2(w[2], w[0]) + spin, lat = Math.asin(clamp(w[1], -1, 1));
          var u = ((lon / (2 * Math.PI)) % 1 + 1) % 1, v = 0.5 - lat / Math.PI;
          var ti = ((Math.min(255, Math.floor(v * 256)) * 384) + Math.floor(u * 384)) * 4;
          var r = tex ? tex[ti] : 30, gg = tex ? tex[ti + 1] : 70, b = tex ? tex[ti + 2] : 140;
          var k = day * (0.25 + 0.75 * clamp(lam, 0, 1)), rim = Math.pow(1 - vz, 3), o = (py * s2 + px) * 4;
          d[o] = clamp(r * k + 6 + 60 * rim * day, 0, 255);
          d[o + 1] = clamp(gg * k + 9 + 110 * rim * day, 0, 255);
          d[o + 2] = clamp(b * k + 20 + 200 * rim * day, 0, 255);
          d[o + 3] = 255 * clamp((1 - Math.sqrt(rr)) * n, 0, 1);
        }
      }
      g.putImageData(im, 0, 0);
      return earthBuf;
    }

    function renderMoon(rpx, M) {
      var n = Math.max(5, Math.round(rpx * dpr)), s2 = 2 * n;
      moonBuf.width = moonBuf.height = s2;
      var g = moonBuf.getContext('2d'), im = g.createImageData(s2, s2), d = im.data;
      for (var py = 0; py < s2; py++) {
        for (var px = 0; px < s2; px++) {
          var vx = (px + 0.5 - n) / n, vy = -(py + 0.5 - n) / n, rr = vx * vx + vy * vy;
          if (rr > 1) continue;
          var vz = Math.sqrt(1 - rr), w = toWorld([vx, vy, vz]);
          var lam = -w[0], light = smooth(-0.08, 0.2, lam) * (0.35 + 0.65 * clamp(lam, 0, 1));
          var P0 = M[0] + w[0] * R_MOON, P1 = M[1] + w[1] * R_MOON, P2 = M[2] + w[2] * R_MOON, sh = 0;
          if (P0 > 0) sh = 1 - smooth(E_UMBRA - 0.1, E_UMBRA + 0.1, Math.sqrt(P1 * P1 + P2 * P2));
          var lon = Math.atan2(w[2], w[0]), lat = w[1], base = 0.78;
          for (var c = 0; c < craters.length; c++) {
            var cr = craters[c], dl = wrap(lon - cr[0]), dd = dl * dl + (lat - cr[1] * 0.5) * (lat - cr[1] * 0.5) * 3;
            if (dd < cr[2] * cr[2]) base = Math.min(base, cr[3]);
          }
          var k = light * (1 - 0.88 * sh), o = (py * s2 + px) * 4, grey = 235 * base, red = light * sh * 0.55;
          d[o] = clamp(grey * k + 120 * red, 0, 255);
          d[o + 1] = clamp(grey * k + 38 * red, 0, 255);
          d[o + 2] = clamp(grey * k + 14 * red, 0, 255);
          d[o + 3] = 255 * clamp((1 - Math.sqrt(rr)) * n, 0, 1);
        }
      }
      g.putImageData(im, 0, 0);
      return moonBuf;
    }

    function label(text, x, y, color, weight, sizeMul, align) {
      ctx.font = (weight || 600) + ' ' + Math.round(L.fs * (sizeMul || 1)) + 'px Calibri, "Segoe UI", sans-serif';
      ctx.textAlign = align || 'center'; ctx.fillStyle = color; ctx.fillText(text, x, y);
    }

    function draw() {
      if (!L) return;
      var t = clock / 1000, st = state(theta), M = st.M, az = st.az;
      var ex = L.ex, ey = L.ey, k = L.k, fs = L.fs;
      function scr(p) { var v = toView(p); return [ex + v[0] * k, ey - v[1] * k, v[2]]; }

      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#02040a'; ctx.fillRect(0, 0, W, H);
      stars.forEach(function (s) {
        ctx.globalAlpha = 0.3 + 0.35 * Math.sin(t * 1.3 + s[3] * 9);
        ctx.fillStyle = '#fff'; ctx.fillRect(s[0] * W, s[1] * (L.wide ? H : H * 0.6), s[2], s[2]);
      });
      ctx.globalAlpha = 1;

      // ---- the Sun ----
      var sx = L.sx, sy = ey - 0.01 * L.sw, sr = L.sr;
      var halo = ctx.createRadialGradient(sx, sy, sr * 0.85, sx, sy, sr * 1.9);
      halo.addColorStop(0, 'rgba(255,175,70,' + (0.5 + 0.05 * Math.sin(t * 2)) + ')'); halo.addColorStop(1, 'rgba(255,110,20,0)');
      circle(sx, sy, sr * 1.9); ctx.fillStyle = halo; ctx.fill();
      var sun = ctx.createRadialGradient(sx + sr * 0.25, sy - sr * 0.2, sr * 0.05, sx, sy, sr);
      sun.addColorStop(0, '#fffdf0'); sun.addColorStop(0.45, '#ffe27a'); sun.addColorStop(0.85, '#ffab2e'); sun.addColorStop(1, '#f2741a');
      circle(sx, sy, sr); ctx.fillStyle = sun; ctx.fill();
      if (detail) {                                             // a few slow-moving sunspots and a flickering limb
        ctx.save(); circle(sx, sy, sr); ctx.clip();
        ctx.fillStyle = 'rgba(170,70,10,0.25)';
        [[0.45, -0.3, 0.05], [0.6, 0.15, 0.035], [0.3, 0.45, 0.04]].forEach(function (p, j) {
          circle(sx + (p[0] + 0.02 * Math.sin(t * 0.2 + j)) * sr, sy + p[1] * sr, p[2] * sr); ctx.fill();
        });
        ctx.restore();
      }

      ctx.fillStyle = 'rgba(255,225,150,0.045)';
      ctx.beginPath(); ctx.moveTo(sx + sr * 0.7, sy - sr * 0.7); ctx.lineTo(ex, ey - k * 1.5); ctx.lineTo(ex, ey + k * 1.5); ctx.lineTo(sx + sr * 0.7, sy + sr * 0.7); ctx.fill();

      // shadow direction on screen (away from the Sun)
      var Dv = toView([1, 0, 0]), dxs = Dv[0], dys = -Dv[1], dl = Math.hypot(dxs, dys) || 1; dxs /= dl; dys /= dl;
      var nxs = -dys, nys = dxs;

      // Earth's shadow behind it
      var Lp = (R_ORBIT + 1.2) * k * dl;
      var eg = ctx.createLinearGradient(ex, ey, ex + dxs * Lp, ey + dys * Lp);
      eg.addColorStop(0, 'rgba(0,0,0,0.6)'); eg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = eg; ctx.beginPath();
      ctx.moveTo(ex + nxs * k, ey + nys * k); ctx.lineTo(ex + dxs * Lp + nxs * k * E_UMBRA, ey + dys * Lp + nys * k * E_UMBRA);
      ctx.lineTo(ex + dxs * Lp - nxs * k * E_UMBRA, ey + dys * Lp - nys * k * E_UMBRA); ctx.lineTo(ex - nxs * k, ey - nys * k); ctx.fill();

      // the Moon's shadow: soft edge (penumbra) widening, dark core (umbra) narrowing
      var ms = scr(M), mrp = R_MOON * k, L2 = (R_ORBIT + 1.6) * k * dl;
      var sunSide = smooth(0.05, 0.6, -M[0] / R_ORBIT);
      if (sunSide > 0.01) {
        var pg = ctx.createLinearGradient(ms[0], ms[1], ms[0] + dxs * L2, ms[1] + dys * L2);
        pg.addColorStop(0, 'rgba(0,0,0,' + (0.32 * sunSide) + ')'); pg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = pg; ctx.beginPath();
        ctx.moveTo(ms[0] + nxs * mrp, ms[1] + nys * mrp); ctx.lineTo(ms[0] + dxs * L2 + nxs * R_PEN * k * 1.5, ms[1] + dys * L2 + nys * R_PEN * k * 1.5);
        ctx.lineTo(ms[0] + dxs * L2 - nxs * R_PEN * k * 1.5, ms[1] + dys * L2 - nys * R_PEN * k * 1.5); ctx.lineTo(ms[0] - nxs * mrp, ms[1] - nys * mrp); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,' + (0.45 * sunSide) + ')'; ctx.beginPath();
        ctx.moveTo(ms[0] + nxs * mrp, ms[1] + nys * mrp); ctx.lineTo(ms[0] + dxs * L2 * 0.8, ms[1] + dys * L2 * 0.8); ctx.lineTo(ms[0] - nxs * mrp, ms[1] - nys * mrp); ctx.fill();
      }

      // orbit path and the plane of Earth's orbit
      var pts = [];
      for (var a = 0; a <= 72; a++) pts.push(scr(moonPos(theta + a / 72 * 2 * Math.PI)));
      function orbit(front) {
        ctx.setLineDash([3, 4]); ctx.lineWidth = detail ? 1.3 : 1; ctx.strokeStyle = front ? 'rgba(190,210,240,0.5)' : 'rgba(190,210,240,0.22)';
        ctx.beginPath();
        for (var j = 1; j < pts.length; j++) if ((pts[j][2] > 0) === front) { ctx.moveTo(pts[j - 1][0], pts[j - 1][1]); ctx.lineTo(pts[j][0], pts[j][1]); }
        ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.strokeStyle = 'rgba(255,220,150,0.14)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(L.sw, ey + (L.sw - ex) * (dys / (dxs || 1))); ctx.stroke();

      orbit(false);
      var moonImg = renderMoon(mrp, M);
      function drawMoon() { ctx.drawImage(moonImg, ms[0] - mrp, ms[1] - mrp, 2 * mrp, 2 * mrp); }
      if (ms[2] <= 0) drawMoon();
      var atm = ctx.createRadialGradient(ex, ey, k * 0.95, ex, ey, k * 1.22);
      atm.addColorStop(0, 'rgba(110,180,255,0.4)'); atm.addColorStop(1, 'rgba(110,180,255,0)');
      circle(ex, ey, k * 1.22); ctx.fillStyle = atm; ctx.fill();
      ctx.drawImage(renderEarth(k, M, t * 0.18), ex - k, ey - k, 2 * k, 2 * k);
      orbit(true);
      if (ms[2] > 0) drawMoon();

      // labels
      label('Sun', sx + sr * 0.62, sy + fs * 0.35, 'rgba(120,50,0,0.75)', 700, detail ? 1.25 : 1);
      label('Earth', ex, ey + k * 1.25 + fs, 'rgba(255,255,255,0.88)');
      if (Math.hypot(ms[0] - ex, ms[1] - ey) > k + mrp + fs) label('Moon', ms[0], ms[1] - mrp - fs * 0.45, 'rgba(255,255,255,0.88)');
      if (detail) {
        var shx = ex + dxs * Lp * 0.98, shy = ey + dys * Lp * 0.98 + k * 1.05 + fs;   // past the Moon's orbit
        label('Earth\u2019s shadow', shx, shy, 'rgba(200,210,225,0.65)', 600, 0.85);
        if (sunSide > 0.5 && Math.abs(az) < 0.9) {
          var ux = (ms[0] + ex) / 2, uy = (ms[1] + ey) / 2;
          label('umbra', ux, uy - k * 0.55, 'rgba(255,210,120,0.8)', 700, 0.8);
          label('penumbra', ux, uy - k * 0.55 - fs, 'rgba(200,210,225,0.6)', 600, 0.75);
        }
        // tilt marker: where the orbit rises highest above the plane
        var top = pts.reduce(function (b, p, j) { return pts[j][1] < b[1] ? p : b; }, pts[0]);
        label('Moon\u2019s orbit, tilted', top[0], top[1] - 8, 'rgba(190,210,240,0.7)', 600, 0.8);
      }
      label(detail ? 'Not to scale \u00b7 orbit tilt exaggerated (real tilt: about 5\u00b0) \u00b7 drag to turn the view' : 'Not to scale \u00b7 orbit tilt exaggerated',
        L.sw / 2, L.captionY, 'rgba(200,210,225,0.6)', 500, 0.78);

      // status (+ explanation on the page)
      label(st.status, L.sw / 2, L.statusY, st.gold ? '#f3e00f' : '#ffffff', 800, st.gold ? 1.5 : 1.25);
      if (detail) label(TEXT[st.status], L.sw / 2, L.statusY + fs * 1.45, 'rgba(225,232,242,0.85)', 500, 0.95);

      drawSky(st);
    }

    // ---- view from Earth: daytime sky (Sun) or night sky (Moon) ----
    function drawSky(st) {
      var M = st.M, az = st.az, offLine = st.off, p = L.panel, fs = L.fs;
      var cx = p.x + p.w / 2, cy = p.y + p.h * 0.5, dr = L.wide ? Math.min(0.11 * p.w, 0.11 * p.h) : 0.055 * W;
      var hs = L.wide ? p.w * 1.05 : W * 0.9, vs = L.wide ? p.w * 0.36 : W * 0.28;
      var el = Math.atan2(M[1], Math.hypot(M[0], M[2]));
      var dayW = smooth(-0.15, 0.35, Math.cos(az));
      ctx.save();
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(p.x, p.y, p.w, p.h, 10); else ctx.rect(p.x, p.y, p.w, p.h); ctx.clip();
      var ylim = p.h * 0.5 - dr * 1.05;
      var ddx = az * hs, ddy = clamp(-el * vs, -ylim, ylim);
      if (offLine > 1 + R_PEN && Math.abs(ddy) < dr * 2.25) ddy = (el > 0 ? -1 : 1) * Math.min(ylim, dr * 2.25);
      var cover = clamp(1 - Math.hypot(ddx, ddy) / (2 * dr), 0, 1), total = smooth(0.93, 0.995, cover), dk = cover * cover;
      var sky = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
      sky.addColorStop(0, 'rgb(' + Math.round(62 * (1 - dk) + 4) + ',' + Math.round(130 * (1 - dk) + 6) + ',' + Math.round(210 * (1 - dk) + 14) + ')');
      sky.addColorStop(1, 'rgb(' + Math.round(150 * (1 - dk) + 10) + ',' + Math.round(190 * (1 - dk) + 12) + ',' + Math.round(232 * (1 - dk) + 22) + ')');
      var night = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
      night.addColorStop(0, '#050a1a'); night.addColorStop(1, '#14223f');
      ctx.fillStyle = night; ctx.fillRect(p.x, p.y, p.w, p.h);
      if (dayW < 0.99) {                                         // a few stars in the night sky
        ctx.fillStyle = 'rgba(255,255,255,' + (0.7 * (1 - dayW)) + ')';
        for (var s = 0; s < 26; s++) ctx.fillRect(p.x + p.w * stars[s][0], p.y + p.h * 0.8 * stars[s][1], 1.2, 1.2);
      }
      ctx.globalAlpha = dayW; ctx.fillStyle = sky; ctx.fillRect(p.x, p.y, p.w, p.h);
      if (total > 0.01) {                                        // corona, and stars appearing at totality
        var cor = ctx.createRadialGradient(cx, cy, dr, cx, cy, dr * 2.8);
        cor.addColorStop(0, 'rgba(255,250,235,' + (0.95 * total) + ')'); cor.addColorStop(0.3, 'rgba(255,232,195,' + (0.35 * total) + ')'); cor.addColorStop(1, 'rgba(255,220,180,0)');
        ctx.beginPath(); ctx.arc(cx, cy, dr * 2.8, 0, 2 * Math.PI); ctx.fillStyle = cor; ctx.fill();
        if (L.wide) {
          ctx.strokeStyle = 'rgba(255,245,225,' + (0.35 * total) + ')'; ctx.lineWidth = 1;
          for (var q = 0; q < 14; q++) { var an = q / 14 * 2 * Math.PI + 0.3 * Math.sin(q * 3.1), l2 = dr * (1.6 + 0.9 * ((q * 37) % 10) / 10);
            ctx.beginPath(); ctx.moveTo(cx + Math.cos(an) * dr, cy + Math.sin(an) * dr); ctx.lineTo(cx + Math.cos(an) * l2, cy + Math.sin(an) * l2); ctx.stroke(); }
        }
        ctx.fillStyle = 'rgba(255,255,255,' + (0.8 * total) + ')';
        for (s = 0; s < 18; s++) ctx.fillRect(p.x + p.w * stars[s + 30][0], p.y + p.h * 0.75 * stars[s + 30][1], 1.3, 1.3);
      }
      var sg = ctx.createRadialGradient(cx, cy, dr * 0.8, cx, cy, dr * 2.3);
      sg.addColorStop(0, 'rgba(255,242,190,' + (0.75 * (1 - cover)) + ')'); sg.addColorStop(1, 'rgba(255,220,120,0)');
      ctx.beginPath(); ctx.arc(cx, cy, dr * 2.3, 0, 2 * Math.PI); ctx.fillStyle = sg; ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy, dr, 0, 2 * Math.PI); ctx.fillStyle = '#fff7d6'; ctx.fill();
      if (cover > 0.86 && cover < 0.99) {
        var ring = Math.sin((cover - 0.86) / 0.13 * Math.PI), ang = Math.atan2(-ddy, -ddx);
        var rx = cx + Math.cos(ang) * dr * 0.95, ry = cy + Math.sin(ang) * dr * 0.95;
        var dg = ctx.createRadialGradient(rx, ry, 0, rx, ry, dr * 0.9);
        dg.addColorStop(0, 'rgba(255,255,255,' + ring + ')'); dg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.beginPath(); ctx.arc(rx, ry, dr * 0.9, 0, 2 * Math.PI); ctx.fillStyle = dg; ctx.fill();
      }
      ctx.beginPath(); ctx.arc(cx + ddx, cy + ddy, dr * 1.03, 0, 2 * Math.PI);
      ctx.fillStyle = 'rgba(8,9,14,' + (0.35 + 0.65 * smooth(0.02, 0.2, cover)) + ')'; ctx.fill();
      ctx.globalAlpha = 1 - dayW;
      if (dayW < 0.99) {
        var naz = wrap(az - Math.PI), nmx = cx + naz * hs, nmy = cy + clamp(-el * vs, -ylim, ylim);
        var lunarRed = M[0] > 0 ? 1 - smooth(E_UMBRA - R_MOON, E_UMBRA + R_MOON, offLine) : 0;
        var mg = ctx.createRadialGradient(nmx, nmy, dr * 0.9, nmx, nmy, dr * 2);
        mg.addColorStop(0, 'rgba(220,225,255,' + (0.25 * (1 - lunarRed)) + ')'); mg.addColorStop(1, 'rgba(220,225,255,0)');
        ctx.beginPath(); ctx.arc(nmx, nmy, dr * 2, 0, 2 * Math.PI); ctx.fillStyle = mg; ctx.fill();
        ctx.beginPath(); ctx.arc(nmx, nmy, dr, 0, 2 * Math.PI);
        ctx.fillStyle = 'rgb(' + Math.round(232 - 92 * lunarRed) + ',' + Math.round(232 - 180 * lunarRed) + ',' + Math.round(222 - 196 * lunarRed) + ')'; ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.13)';
        [[-0.3, -0.25, 0.28], [0.25, 0.1, 0.2], [-0.1, 0.4, 0.16], [0.35, -0.35, 0.12]].forEach(function (c) { ctx.beginPath(); ctx.arc(nmx + c[0] * dr, nmy + c[1] * dr, c[2] * dr, 0, 2 * Math.PI); ctx.fill(); });
        var ph2 = Math.cos(naz);
        if (ph2 < 0.995) {
          ctx.save(); ctx.beginPath(); ctx.arc(nmx, nmy, dr, 0, 2 * Math.PI); ctx.clip();
          ctx.fillStyle = 'rgba(5,10,26,0.92)';
          var side = naz > 0 ? 1 : -1;
          ctx.beginPath(); ctx.arc(nmx, nmy, dr * 1.01, -Math.PI / 2, Math.PI / 2, side < 0);
          ctx.ellipse(nmx, nmy, dr * Math.abs(ph2) * 1.01, dr * 1.01, 0, Math.PI / 2, -Math.PI / 2, (ph2 > 0) === (side < 0));
          ctx.fill(); ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(6,10,8,0.95)';
      ctx.beginPath(); ctx.moveTo(p.x, p.y + p.h);
      for (var g = 0; g <= 24; g++) ctx.lineTo(p.x + p.w * g / 24, p.y + p.h * (0.87 + 0.045 * Math.sin(g * 1.9) + 0.02 * Math.sin(g * 4.3)));
      ctx.lineTo(p.x + p.w, p.y + p.h); ctx.fill();
      ctx.restore();
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(243,224,15,0.5)';
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(p.x, p.y, p.w, p.h, 10); else ctx.rect(p.x, p.y, p.w, p.h); ctx.stroke();
      ctx.font = '600 ' + Math.round(fs * 0.9) + 'px Calibri, "Segoe UI", sans-serif';
      ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(L.wide ? (dayW > 0.5 ? 'View from Earth: daytime sky' : 'View from Earth: night sky')
        : (dayW > 0.5 ? 'View from Earth \u00b7 daytime sky' : 'View from Earth \u00b7 night sky'), p.x + 10, p.y + fs * 1.3);
    }

    // report each new / full moon as it passes
    function checkPass() {
      if (!opts.onPass) return;
      var M = moonPos(theta), az = Math.atan2(M[2], -M[0]);
      if (prevAz !== null) {
        var kind = null;
        if (prevAz > 0 && az <= 0 && Math.abs(az) < 1) kind = 'new';
        else if (prevAz < -Math.PI / 2 && az > Math.PI / 2) kind = 'full';
        if (kind) { var s = state(theta).status; opts.onPass({ kind: kind, eclipse: /eclipse/.test(s) ? s : null, orbit: Math.floor(theta / (2 * Math.PI)) }); }
      }
      prevAz = az;
    }

    function frame(ts) {
      if (!visible || document.hidden || !playing) { running = false; return; }
      var dt = Math.min(64, ts - (last || ts)); last = ts; clock += dt;
      var az = state(theta).az, near = Math.min(Math.abs(az), Math.abs(wrap(az - Math.PI)));
      theta += dt * 0.00062 * speed * (0.22 + 0.78 * smooth(0.02, 0.45, near));
      checkPass();
      draw();
      requestAnimationFrame(frame);
    }
    function start() { if (visible && playing && !running) { running = true; last = 0; requestAnimationFrame(frame); } }

    // drag to turn the view
    if (opts.interactive) {
      var dragging = false, lx = 0, ly = 0;
      canvas.style.touchAction = 'pan-y'; canvas.style.cursor = 'grab';
      canvas.addEventListener('pointerdown', function (e) { dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
      canvas.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        yaw = clamp(yaw + (e.clientX - lx) * 0.25, -10, 75); pitch = clamp(pitch + (e.clientY - ly) * 0.2, 2, 40);
        lx = e.clientX; ly = e.clientY; setCamera(); if (!running) draw();
      });
      ['pointerup', 'pointercancel'].forEach(function (ev) { canvas.addEventListener(ev, function () { dragging = false; canvas.style.cursor = 'grab'; }); });
    }

    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) { if (!L) size(); draw(); start(); } }, { rootMargin: '100px 0px' }).observe(sizeEl);
    document.addEventListener('visibilitychange', start);
    window.addEventListener('resize', function () { size(); draw(); });
    size();

    return {
      play: function () { playing = true; start(); },
      pause: function () { playing = false; },
      isPlaying: function () { return playing; },
      setSpeed: function (s) { speed = s; },
      setTheta: function (th) { theta = th; prevAz = null; draw(); },
      // jump to just before the next solar or lunar eclipse, then let it play in
      next: function (kind) {
        var base = kind === 'lunar' ? LUNAR_AT : SOLAR_AT, target = base;
        while (target - 0.55 <= theta) target += CYCLE;
        theta = target - 0.55; prevAz = null; draw();
      },
      redraw: function () { draw(); }
    };
  }

  window.EclipseSim = { create: create };
})();
