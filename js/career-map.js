// Career map: where Abdullah has worked and studied, with a clickable timeline.
// Roles and dates follow the December 2026 résumé; locations come from the earlier Resume Map.
(function () {
  if (!window.L || !document.getElementById('careerMap')) return;

  var places = [
    { id: 'tds', ll: [43.0724, -89.5250], region: 'us', type: 'work',
      org: 'TDS (Telephone and Data Systems)', where: 'Madison, Wisconsin',
      roles: [
        { title: 'Manager, GIS Data Analytics', dates: 'Oct 2025 – Present',
          points: ['Leads a team of 20 GIS analysts delivering GIS solutions for network planning, route optimization and infrastructure projects.',
                   'Applies GIS analytics to network strategy and site selection.'] },
        { title: 'Lead GIS Data Analyst', dates: 'Oct 2019 – Oct 2025',
          points: ['Researched and analyzed 500+ fiber network projects for Route Acquisition and Outside Plant Engineering.',
                   'Architected the department’s GIS system; built SOPs, web maps, Python tools and dashboards; led a team of 15.'] }
      ] },
    { id: 'uw', ll: [43.0766, -89.4125], region: 'us', type: 'edu',
      org: 'University of Wisconsin–Madison', where: 'Madison, Wisconsin',
      roles: [{ title: 'M.S., Cartography and GIS', dates: 'Graduated 2020', points: [] }] },
    { id: 'fsc', ll: [43.0976, -89.3543], region: 'us', type: 'work',
      org: 'Forward Service Corporation', where: 'Madison, Wisconsin',
      roles: [{ title: 'Math/Science Instructor, Upward Bound', dates: 'May 2018 – Aug 2019',
                points: ['Developed the Upward Bound curriculum for Madison East High School students.',
                         'Tutored 60 students in math, physics, geometry and trigonometry, and ran ACT preparation.'] }] },
    { id: 'porchlight', ll: [43.1098, -89.3089], region: 'us', type: 'work',
      org: 'Porchlight Inc.', where: 'Madison, Wisconsin',
      roles: [{ title: 'Case Manager', dates: 'Aug 2016 – Mar 2018',
                points: ['Helped clients obtain and keep stable housing and employment.',
                         'Provided case management to 10 permanent and up to 20 walk-in clients daily.'] }] },
    { id: 'aecom', ll: [34.5408, 69.1805], region: 'af', type: 'work',
      org: 'AECOM – USAID Stability in Key Areas', where: 'Kabul, Afghanistan',
      roles: [{ title: 'Field Program Director', dates: 'Feb 2012 – Sep 2014',
                points: ['Led a 250-person field team on a USAID-funded program in southeastern Afghanistan.',
                         'Served as acting COP/DCOP and worked with community leaders to address sources of instability.'] }] },
    { id: 'asia', ll: [34.5379, 69.1669], region: 'af', type: 'work',
      org: 'The Asia Foundation – PBGF (USAID)', where: 'Kabul, Afghanistan',
      roles: [{ title: 'Regional Manager', dates: 'Jan 2010 – Feb 2012',
                points: ['Planned, budgeted and coordinated the Performance Based Governors’ Fund for the central and southern regions.',
                         'Assisted provincial governors with quarterly and annual budgeting.'] }] },
    { id: 'worldbank', ll: [34.5310, 69.1735], region: 'af', type: 'work',
      org: 'The World Bank', where: 'Kabul, Afghanistan',
      roles: [{ title: 'Engineering Management Officer', dates: 'Jun 2009 – Jan 2010',
                points: ['Helped Afghanistan’s justice institutions plan, budget and implement infrastructure projects.',
                         'Served as technical liaison between the justice sector and the World Bank.'] }] },
    { id: 'irc', ll: [34.5282, 69.1944], region: 'af', type: 'work',
      org: 'International Rescue Committee (IRC)', where: 'Kabul, Afghanistan',
      roles: [{ title: 'Environmental Health Senior Engineering Manager', dates: 'Mar 2005 – Jun 2009',
                points: ['Led 25 engineers surveying, designing and building community infrastructure in 5 provinces and 18 districts.',
                         'Established 300 Community Development Councils.'] }] },
    { id: 'irc-logar', ll: [34.0007, 69.0183], region: 'af', type: 'work',
      org: 'IRC field office', where: 'Logar Province, Afghanistan',
      roles: [{ title: 'Field Engineering Manager', dates: 'Sep 2005 – Jun 2007',
                points: ['Supported district engineers and inspected infrastructure construction in Logar.'] }] },
    { id: 'dacaar', ll: [34.5534, 69.1653], region: 'af', type: 'work',
      org: 'DACAAR', where: 'Kabul, Afghanistan',
      roles: [{ title: 'Water Supply Design Engineer', dates: 'Jan 2004 – Mar 2005',
                points: ['Surveyed and designed water supply networks using GPS, GIS and Excel.'] }] },
    { id: 'kabul-uni', ll: [34.5170, 69.1330], region: 'af', type: 'edu',
      org: 'Kabul University', where: 'Kabul, Afghanistan',
      roles: [{ title: 'B.S., Civil Engineering', dates: 'U.S. credential evaluated', points: [] }] }
  ];

  var map = L.map('careerMap', { scrollWheelZoom: false, worldCopyJump: true });
  // Esri basemaps: free with attribution, no API key needed
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Basemap &copy; <a href="https://www.esri.com/">Esri</a>, HERE, Garmin, &copy; OpenStreetMap contributors',
    maxZoom: 16
  }).addTo(map);
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 16, pane: 'overlayPane', interactive: false
  }).addTo(map);

  // Great-circle line from Kabul to Madison
  function greatCircle(a, b, n) {
    var r = Math.PI / 180, out = [];
    var lat1 = a[0] * r, lon1 = a[1] * r, lat2 = b[0] * r, lon2 = b[1] * r;
    var d = 2 * Math.asin(Math.sqrt(Math.pow(Math.sin((lat2 - lat1) / 2), 2) +
            Math.cos(lat1) * Math.cos(lat2) * Math.pow(Math.sin((lon2 - lon1) / 2), 2)));
    for (var i = 0; i <= n; i++) {
      var f = i / n, A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
      var x = A * Math.cos(lat1) * Math.cos(lon1) + B * Math.cos(lat2) * Math.cos(lon2);
      var y = A * Math.cos(lat1) * Math.sin(lon1) + B * Math.cos(lat2) * Math.sin(lon2);
      var z = A * Math.sin(lat1) + B * Math.sin(lat2);
      out.push([Math.atan2(z, Math.sqrt(x * x + y * y)) / r, Math.atan2(y, x) / r]);
    }
    return out;
  }
  L.polyline(greatCircle([34.53, 69.17], [43.07, -89.40], 64),
    { color: '#f3a600', weight: 2.5, dashArray: '2 7', lineCap: 'round', opacity: 0.95, interactive: false }).addTo(map);

  function popupHtml(p) {
    var html = '<div class="cm-popup"><div class="cm-org">' + p.org + '</div><div class="cm-where">' + p.where + '</div>';
    p.roles.forEach(function (r) {
      html += '<div class="cm-role"><b>' + r.title + '</b><span>' + r.dates + '</span>';
      if (r.points.length) html += '<ul><li>' + r.points.join('</li><li>') + '</li></ul>';
      html += '</div>';
    });
    return html + '</div>';
  }

  var markers = {};
  function setActive(id) {
    document.querySelectorAll('.cm-item').forEach(function (el) {
      el.classList.toggle('active', el.dataset.place === id);
    });
  }
  places.forEach(function (p) {
    var base = { radius: 9, color: '#ffffff', weight: 2.5, fillOpacity: 1,
                 fillColor: p.type === 'edu' ? '#f3e00f' : '#1c7ed6' };
    var m = L.circleMarker(p.ll, base)
      .bindPopup(popupHtml(p), { maxWidth: 320, className: 'cm-popup-wrap' })
      .bindTooltip(p.org, { direction: 'top', offset: [0, -8], className: 'cm-tip' })
      .addTo(map);
    m.on('popupopen', function () { m.setStyle({ radius: 12, color: '#f3e00f', weight: 5 }); m.bringToFront(); setActive(p.id); });
    m.on('popupclose', function () { m.setStyle(base); setActive(null); });
    markers[p.id] = m;
  });

  var views = {
    all: L.latLngBounds(places.map(function (p) { return p.ll; })).pad(0.15),
    us: L.latLngBounds(places.filter(function (p) { return p.region === 'us'; }).map(function (p) { return p.ll; })).pad(0.6),
    af: L.latLngBounds(places.filter(function (p) { return p.region === 'af'; }).map(function (p) { return p.ll; })).pad(0.35)
  };
  map.fitBounds(views.all);

  document.querySelectorAll('.cm-view').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('.cm-view').forEach(function (b) {
        b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', b === btn);
      });
      map.closePopup();
      map.flyToBounds(views[btn.dataset.view], { duration: 1.2 });
    });
  });

  // Timeline: newest first; clicking an entry flies to it and opens its details
  var list = document.getElementById('careerList');
  var entries = [];
  places.forEach(function (p) {
    p.roles.forEach(function (r) { entries.push({ p: p, r: r }); });
  });
  var order = ['tds', 'uw', 'fsc', 'porchlight', 'aecom', 'asia', 'worldbank', 'irc', 'irc-logar', 'dacaar', 'kabul-uni'];
  entries.sort(function (a, b) { return order.indexOf(a.p.id) - order.indexOf(b.p.id); });
  entries.forEach(function (e) {
    var li = document.createElement('li');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cm-item' + (e.p.type === 'edu' ? ' edu' : '');
    btn.dataset.place = e.p.id;
    btn.innerHTML = '<span class="cm-dates">' + e.r.dates + '</span><b>' + e.r.title + '</b><span class="cm-sub">' + e.p.org + ' &middot; ' + e.p.where + '</span>';
    btn.addEventListener('click', function () {
      map.flyTo(e.p.ll, e.p.region === 'us' ? 12 : 11, { duration: 1.2 });
      map.once('moveend', function () { markers[e.p.id].openPopup(); });
      if (window.innerWidth < 992) document.getElementById('careerMap').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    li.appendChild(btn);
    list.appendChild(li);
  });
})();
