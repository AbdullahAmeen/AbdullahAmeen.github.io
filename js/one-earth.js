// One Planet: population dots -> country borders -> rotating globe, driven by scrolling.
(function () {
  var canvas = document.getElementById('earth');
  var ctx = canvas.getContext('2d');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var KABUL = [69.17, 34.53], MADISON = [-89.40, 43.07];
  var route = { type: 'LineString', coordinates: [KABUL, MADISON] };
  var sphere = { type: 'Sphere' };

  var W = 0, H = 0, dpr = 1;
  var dots = null, countries = null;

  // animated state (current) and where it is heading (target)
  var cur = { borders: 0, globe: 0, route: 0, top7: 0 };
  var target = { borders: 0, globe: 0, route: 0, top7: 0 };

  // the 7 most populous countries, home to about half of humanity (UN WPP 2024, 2025 estimates)
  var TOP7 = {
    'India': '1.46B', 'China': '1.42B', 'United States of America': '347M', 'Indonesia': '286M',
    'Pakistan': '255M', 'Nigeria': '238M', 'Brazil': '213M'
  };
  var SHORT = { 'United States of America': 'U.S.' };
  // label positions [lon, lat] where the centroid doesn't work: the U.S. centroid drifts toward Alaska,
  // and Pakistan's label sits west of the country so it doesn't cover India's
  var LABEL_AT = { 'United States of America': [-98, 39], 'Pakistan': [58, 31], 'India': [79, 19], 'China': [103, 34] };
  var inTop7 = null;    // per dot: true if it falls inside one of the 7 (computed once)
  var top7 = null;      // FeatureCollection of just those 7, built once the data loads
  var spin = 0;            // globe rotation in degrees
  var lastTime = 0;

  var flatRaw = d3.geoNaturalEarth1Raw, globeRaw = d3.geoOrthographicRaw;

  function resize() {
    var r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // A projection part-way between the flat map (t = 0) and the globe (t = 1)
  function makeProjection(t) {
    var raw = function (l, p) {
      var a = flatRaw(l, p), b = globeRaw(l, p);
      return [a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t];
    };
    var flatScale = Math.min(W / 5.6, (H * 0.78) / 2.9);     // Natural Earth is ~5.4 x 2.8 units wide
    var globeScale = Math.min(W, H * 0.74) / 2.15;
    var centerLon = 70 - spin;                                // starts over Kabul, turns west toward Madison
    var lambda = -centerLon * t;
    var proj = d3.geoProjection(raw)
      .scale(flatScale * (1 - t) + globeScale * t)
      .translate([W / 2, H * (0.47 - 0.07 * t)])
      .rotate([lambda, -32 * t])
      .precision(0.5);
    // flat map: cut at the date line; globe: hide the far side
    proj.clipAngle(t < 0.001 ? null : 180 - 90 * t);
    proj.center_ = [-lambda, 32 * t];
    return proj;
  }

  var graticule = d3.geoGraticule10();

  function draw() {
    if (!dots) return;
    ctx.clearRect(0, 0, W, H);
    var t = cur.globe;
    var proj = makeProjection(t);
    var path = d3.geoPath(proj, ctx);
    var center = proj.center_;
    var cx = W / 2, cy = H * (0.47 - 0.07 * t);
    var R = proj.scale();                          // globe radius in pixels (when t = 1)
    var visibleAngle = (180 - 90 * t) * Math.PI / 180;

    // atmosphere: a soft blue glow around the globe
    if (t > 0.02) {
      var halo = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.25);
      halo.addColorStop(0, 'rgba(90, 170, 255, ' + (0.45 * t) + ')');
      halo.addColorStop(0.35, 'rgba(60, 140, 255, ' + (0.16 * t) + ')');
      halo.addColorStop(1, 'rgba(40, 110, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(cx, cy, R * 1.25, 0, 2 * Math.PI); ctx.fill();
    }

    // ocean: flat map is a soft panel; the globe gets 3D lighting from the upper left
    ctx.beginPath(); path(sphere);
    if (t > 0.02) {
      var sea = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
      sea.addColorStop(0, 'rgba(32, 86, 150, ' + (0.35 + 0.6 * t) + ')');
      sea.addColorStop(0.6, 'rgba(10, 40, 84, ' + (0.35 + 0.6 * t) + ')');
      sea.addColorStop(1, 'rgba(4, 16, 36, ' + (0.35 + 0.6 * t) + ')');
      ctx.fillStyle = sea;
    } else {
      ctx.fillStyle = 'rgba(9, 32, 64, 0.35)';
    }
    ctx.fill();

    // graticule: faint lines of latitude and longitude
    ctx.beginPath(); path(graticule);
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = 'rgba(160, 200, 255, ' + (0.05 + 0.07 * t) + ')';
    ctx.stroke();

    // land + faint coastlines
    ctx.beginPath(); path(countries);
    ctx.fillStyle = 'rgba(200, 225, 255, ' + (0.06 + 0.04 * t) + ')';
    ctx.fill();
    if (cur.borders > 0.01) {
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = 'rgba(243, 224, 15, ' + (0.85 * cur.borders) + ')';
      ctx.stroke();
    } else if (t > 0.02) {
      ctx.lineWidth = 0.4;
      ctx.strokeStyle = 'rgba(150, 200, 255, ' + (0.22 * t) + ')';
      ctx.stroke();
    }

    // "half of humanity": light up the 7 most populous countries
    if (cur.top7 > 0.01 && top7) {
      ctx.beginPath(); path(top7);
      ctx.fillStyle = 'rgba(243, 224, 15, ' + (0.28 * cur.top7) + ')';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(255, 240, 120, ' + cur.top7 + ')';
      ctx.stroke();
    }

    // dots as city lights: a soft glow pass, then bright cores; fainter and smaller toward the globe's edge
    var r = Math.max(1, Math.min(2.2, W / 700));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var pass = 0; pass < 2; pass++) {
      var glow = pass === 0;
      if (glow && t < 0.05) continue;                // glow only on the globe
      ctx.fillStyle = glow ? 'rgba(255, 160, 30, 0.06)' : '#ffc93c';
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i], depth = 1;
        if (t > 0 && center) {
          var dist = d3.geoDistance(d, center);
          if (dist > visibleAngle) continue;          // far side of the globe
          depth = 1 - t + t * Math.max(0, Math.cos(dist));   // 1 facing us, 0 at the rim
        }
        var p = proj(d);
        if (!p) continue;
        var s2 = glow ? r * 3.2 * (0.5 + 0.5 * depth) : r * (0.6 + 0.5 * depth);
        // "half of humanity" step: dots outside the 7 countries fade back
        var dim = cur.top7 > 0.01 && inTop7 && !inTop7[i] ? 1 - 0.8 * cur.top7 : 1;
        if (glow && dim < 1) continue;
        if (!glow) ctx.globalAlpha = (0.35 + 0.65 * depth) * dim;
        ctx.fillRect(p[0] - s2 / 2, p[1] - s2 / 2, s2, s2);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // rim shading so the globe reads as a sphere
    if (t > 0.02) {
      var rim = ctx.createRadialGradient(cx - R * 0.2, cy - R * 0.25, R * 0.55, cx, cy, R * 1.01);
      rim.addColorStop(0, 'rgba(0, 0, 0, 0)');
      rim.addColorStop(1, 'rgba(0, 4, 14, ' + (0.55 * t) + ')');
      ctx.fillStyle = rim;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(140, 200, 255, ' + (0.55 * t) + ')';
      ctx.stroke();
    } else {
      ctx.beginPath(); path(sphere);
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(120, 180, 255, 0.25)'; ctx.stroke();
    }

    // labels for the 7 countries: name + population (skipped on phones, where the map is too small;
    // the step's text lists the countries there)
    if (cur.top7 > 0.01 && top7 && W >= 600) {
      ctx.save();
      ctx.globalAlpha = cur.top7;
      var fs = Math.max(11, Math.min(16, W / 80));
      ctx.textAlign = 'center';
      top7.features.forEach(function (f) {
        var at = LABEL_AT[f.properties.n];
        var c = proj(at || d3.geoCentroid(f));
        if (!c) return;
        var name = SHORT[f.properties.n] || f.properties.n;
        ctx.font = '700 ' + fs + 'px Calibri, "Segoe UI", sans-serif';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(2, 8, 20, 0.9)'; ctx.fillStyle = '#fff';
        ctx.strokeText(name, c[0], c[1] - 2); ctx.fillText(name, c[0], c[1] - 2);
        ctx.font = '800 ' + Math.round(fs * 1.05) + 'px Calibri, "Segoe UI", sans-serif';
        ctx.fillStyle = '#f3e00f';
        ctx.strokeText(TOP7[f.properties.n], c[0], c[1] + fs); ctx.fillText(TOP7[f.properties.n], c[0], c[1] + fs);
      });
      ctx.restore();
    }

    // Kabul -> Madison, with a bright point travelling along it
    if (cur.route > 0.01) {
      ctx.save();
      ctx.globalAlpha = cur.route;
      ctx.setLineDash([5, 7]);
      ctx.lineDashOffset = -(lastTime / 40) % 12;
      ctx.beginPath(); path(route);
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255, 150, 80, 0.85)'; ctx.stroke();
      ctx.setLineDash([]);
      var f = (lastTime / 6000) % 1;                     // one trip every 6 seconds
      var pos = travel(f);
      if (!(t > 0 && center && d3.geoDistance(pos, center) > visibleAngle)) {
        var q = proj(pos);
        if (q) {
          var g = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], 12);
          g.addColorStop(0, 'rgba(255, 240, 200, 1)');
          g.addColorStop(0.3, 'rgba(255, 160, 70, 0.8)');
          g.addColorStop(1, 'rgba(255, 120, 40, 0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(q[0], q[1], 12, 0, 2 * Math.PI); ctx.fill();
        }
      }
      [[KABUL, 'Kabul'], [MADISON, 'Madison']].forEach(function (c) {
        if (t > 0 && center && d3.geoDistance(c[0], center) > visibleAngle) return;
        var p = proj(c[0]); if (!p) return;
        ctx.beginPath(); ctx.arc(p[0], p[1], 4.5, 0, 2 * Math.PI);
        ctx.fillStyle = '#ff8a3d'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
        ctx.font = '600 13px Calibri, "Segoe UI", sans-serif';
        ctx.fillStyle = '#fff';
        ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 4;
        ctx.fillText(c[1], p[0] + 8, p[1] - 6);
        ctx.shadowBlur = 0;
      });
      ctx.restore();
    }
  }
  var travel = d3.geoInterpolate(KABUL, MADISON);

  function frame(time) {
    var dt = Math.min(64, time - (lastTime || time));
    lastTime = time;
    var k = reduceMotion ? 1 : 1 - Math.pow(0.9, dt / 16);   // ease toward the target
    var moving = false;
    for (var key in cur) {
      var diff = target[key] - cur[key];
      if (Math.abs(diff) > 0.001) { cur[key] += diff * k; moving = true; } else cur[key] = target[key];
    }
    if (cur.globe > 0.98 && !reduceMotion && !dragging) { spin = (spin + dt * 0.006) % 360; moving = true; }
    if (dragging) moving = true;
    if (cur.route > 0.01) moving = true;      // keeps the route dashes flowing
    draw();
    if (moving) requestAnimationFrame(frame); else running = false;
  }
  var running = false;
  function kick() { if (!running) { running = true; lastTime = 0; requestAnimationFrame(frame); } }

  // which step is on screen
  var counted = false;
  function setStep(n) {
    target.borders = n === 1 || n === 2 ? 1 : 0;
    target.top7 = n === 2 ? 1 : 0;           // "half of humanity" step
    target.globe = n >= 3 ? 1 : 0;           // the last two steps show the globe
    target.route = n >= 3 ? 1 : 0;
    if (n === 3 && cur.globe < 0.5) spin = 0;  // start the globe over Kabul (keep turning if already a globe)
    document.querySelectorAll('.step').forEach(function (s) {
      s.classList.toggle('is-active', +s.dataset.step === n);
    });
    if (n === 1 && !counted) { counted = true; countUp(); }
    kick();
  }
  function countUp() {
    var el = document.getElementById('nationCount');
    if (reduceMotion) return;
    var start = null;
    function tick(ts) {
      if (!start) start = ts;
      var f = Math.min(1, (ts - start) / 1400);
      el.textContent = Math.round(197 * (1 - Math.pow(1 - f, 3)));
      if (f < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  var obs = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) setStep(+e.target.dataset.step); });
  }, { rootMargin: '-45% 0px -45% 0px' });
  document.querySelectorAll('.step').forEach(function (s) { obs.observe(s); });

  // drag (or swipe) sideways to spin the globe yourself
  var dragging = false, lastX = 0;
  canvas.style.touchAction = 'pan-y';          // vertical swipes still scroll the page
  canvas.addEventListener('pointerdown', function (e) {
    if (cur.globe < 0.9) return;
    dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; kick();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (cur.globe > 0.9) canvas.style.cursor = dragging ? 'grabbing' : 'grab';
    if (!dragging) return;
    spin = (spin + (e.clientX - lastX) * 0.35 + 360) % 360; lastX = e.clientX;
  });
  ['pointerup', 'pointercancel'].forEach(function (ev) {
    canvas.addEventListener(ev, function () { dragging = false; canvas.style.cursor = 'grab'; kick(); });
  });

  window.addEventListener('resize', function () { resize(); draw(); });
  resize();

  Promise.all([d3.json('data/one-earth-dots.json'), d3.json('data/one-earth-countries.json')]).then(function (res) {
    dots = res[0]; countries = res[1];
    top7 = { type: 'FeatureCollection', features: countries.features.filter(function (f) { return TOP7[f.properties.n]; }) };
    setStep(0);
    // tag each dot with whether it lies in one of the 7 countries (bounding box first, then the exact shape)
    setTimeout(function () {
      var boxes = top7.features.map(function (f) { return { f: f, b: d3.geoBounds(f) }; });
      inTop7 = dots.map(function (d) {
        return boxes.some(function (x) {
          var b = x.b, inLon = b[0][0] <= b[1][0] ? d[0] >= b[0][0] && d[0] <= b[1][0] : d[0] >= b[0][0] || d[0] <= b[1][0];
          return inLon && d[1] >= b[0][1] && d[1] <= b[1][1] && d3.geoContains(x.f, d);
        });
      });
    }, 0);
  });
})();
