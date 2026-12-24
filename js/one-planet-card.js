// One Planet card on the home page: turns the globe in the thumbnail into a live, slowly rotating globe.
// It draws the same data as oneearth.html (country outlines + 8,200 population dots + Kabul -> Madison)
// on a canvas laid exactly over the globe in the picture. Nothing is downloaded until the card scrolls
// into view, drawing pauses whenever the card is off screen, and with "reduce motion" the picture stays still.
(function () {
  var img = document.querySelector('img[data-live-globe]');
  if (!img || !window.IntersectionObserver || !window.fetch) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // where the globe sits in the 800 x 914 thumbnail (centre and radius, as fractions of its width)
  var GX = 0.5, GY = 0.45, GR = 0.3875;
  var KABUL = [69.17, 34.53], MADISON = [-89.40, 43.07];

  var wrap = img.parentNode, canvas = document.createElement('canvas');
  canvas.className = 'live-globe';
  canvas.setAttribute('aria-hidden', 'true');
  wrap.appendChild(canvas);
  var ctx = canvas.getContext('2d');

  var dots = null, countries = null, loading = false, visible = false, running = false;
  var spin = 0, last = 0, W = 0, dpr = 1;

  function loadScript(src) {
    return new Promise(function (ok, bad) {
      var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = bad; document.head.appendChild(s);
    });
  }
  function load() {
    if (loading) return; loading = true;
    (window.d3 ? Promise.resolve() : loadScript('lib/d3.v5.min.js'))
      .then(function () { return Promise.all([fetch('data/one-earth-dots.json').then(function (r) { return r.json(); }), fetch('data/one-earth-countries.json').then(function (r) { return r.json(); })]); })
      .then(function (res) { dots = res[0]; countries = res[1]; canvas.classList.add('on'); start(); })
      .catch(function () { canvas.remove(); });   // keep the still picture
  }

  function size() {
    var r = img.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width;
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    canvas.style.width = r.width + 'px'; canvas.style.height = r.height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw() {
    var cx = W * GX, cy = W * GY, R = W * GR;
    var centerLon = -10 - spin;                       // starts like the picture (Atlantic), turns eastward
    var proj = d3.geoOrthographic().scale(R).translate([cx, cy]).rotate([-centerLon, -32]).clipAngle(90).precision(0.6);
    var path = d3.geoPath(proj, ctx), center = [centerLon, 32];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // the picture's "Kabul" label pokes past the globe's edge: cover it with sky taken from the same
    // distance from the globe a little further round the rim, so the glow matches
    var k = W / 800;
    ctx.drawImage(img, 700, 266, 22, 22, 675 * k, 201 * k, 22 * k, 22 * k);

    // ocean: solid first (hides the still globe underneath), then the same lighting as the page
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI);
    ctx.fillStyle = '#06162f'; ctx.fill();
    var sea = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
    sea.addColorStop(0, 'rgba(32, 86, 150, 0.95)'); sea.addColorStop(0.6, 'rgba(10, 40, 84, 0.95)'); sea.addColorStop(1, 'rgba(4, 16, 36, 0.95)');
    ctx.fillStyle = sea; ctx.fill();

    ctx.beginPath(); path(d3.geoGraticule10()); ctx.lineWidth = 0.4; ctx.strokeStyle = 'rgba(160, 200, 255, 0.12)'; ctx.stroke();
    ctx.beginPath(); path(countries);
    ctx.fillStyle = 'rgba(200, 225, 255, 0.10)'; ctx.fill();
    ctx.lineWidth = 0.35; ctx.strokeStyle = 'rgba(150, 200, 255, 0.22)'; ctx.stroke();

    // population dots as city lights, dimmer toward the rim
    var r = Math.max(0.8, W / 420);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var pass = 0; pass < 2; pass++) {
      var glow = pass === 0;
      ctx.fillStyle = glow ? 'rgba(255, 160, 30, 0.07)' : '#ffc93c';
      for (var i = 0; i < dots.length; i++) {
        var dist = d3.geoDistance(dots[i], center);
        if (dist > 1.5708) continue;
        var depth = Math.max(0, Math.cos(dist)), p = proj(dots[i]);
        if (!p) continue;
        var s = glow ? r * 3 * (0.5 + 0.5 * depth) : r * (0.6 + 0.5 * depth);
        if (!glow) ctx.globalAlpha = 0.35 + 0.65 * depth;
        ctx.fillRect(p[0] - s / 2, p[1] - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // rim shading + edge
    var rim = ctx.createRadialGradient(cx - R * 0.2, cy - R * 0.25, R * 0.55, cx, cy, R * 1.01);
    rim.addColorStop(0, 'rgba(0, 0, 0, 0)'); rim.addColorStop(1, 'rgba(0, 4, 14, 0.55)');
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fillStyle = rim; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(140, 200, 255, 0.55)'; ctx.stroke();

    // Kabul -> Madison
    ctx.save();
    ctx.setLineDash([4, 5]); ctx.lineDashOffset = -(last / 50) % 9;
    ctx.beginPath(); path({ type: 'LineString', coordinates: [KABUL, MADISON] });
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255, 150, 80, 0.85)'; ctx.stroke();
    ctx.setLineDash([]);
    [[KABUL, 'Kabul'], [MADISON, 'Madison']].forEach(function (c) {
      if (d3.geoDistance(c[0], center) > 1.5708) return;
      var q = proj(c[0]); if (!q) return;
      ctx.beginPath(); ctx.arc(q[0], q[1], 3.2, 0, 2 * Math.PI);
      ctx.fillStyle = '#ff8a3d'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.font = '600 ' + Math.max(10, Math.round(W / 36)) + 'px Calibri, "Segoe UI", sans-serif';
      ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 3;
      ctx.fillText(c[1], q[0] + 6, q[1] - 5); ctx.shadowBlur = 0;
    });
    ctx.restore();
  }

  function frame(t) {
    if (!visible || document.hidden) { running = false; return; }
    var dt = Math.min(64, t - (last || t)); last = t;
    spin = (spin + dt * 0.012) % 360;                 // one full turn every 30 seconds
    draw();
    requestAnimationFrame(frame);
  }
  function start() { if (dots && visible && !running) { running = true; last = 0; size(); requestAnimationFrame(frame); } }

  new IntersectionObserver(function (e) {
    visible = e[0].isIntersecting;
    if (visible) { load(); start(); }
  }, { rootMargin: '200px 0px' }).observe(img);
  document.addEventListener('visibilitychange', start);
  window.addEventListener('resize', function () { if (dots) { size(); if (!running) draw(); } });
})();
