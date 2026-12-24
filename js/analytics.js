// Privacy-friendly visitor counts with GoatCounter (no cookies, no personal data).
// To turn it on: create a free site at https://www.goatcounter.com, then put your
// site code below, e.g. 'mapsandmathacademy'. While it is empty, nothing is loaded.
var GOATCOUNTER_CODE = 'mapsandmathacademy';

// Besides page views, these clicks are counted as events (they show up in the
// GoatCounter dashboard under names like "open: lytegis.lytegis.com"):
//   open: <project>     a project card's button, i.e. which projects people open
//   demo: <app>         a "Try the Demo" button (LyteGIS, LyteRoute, LyteCAD...)
//   resume              the Resume / Download Resume links
//   linkedin            the LinkedIn links
//   contact: sent       the contact form was submitted
//   filter: <category>  a project category button
//   used: <page>        first time a visitor moves a control on a regression page
(function () {
  if (!GOATCOUNTER_CODE || location.protocol === 'file:' || /^(localhost|127\.|\[::1\])/.test(location.hostname)) return;
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.setAttribute('data-goatcounter', 'https://' + GOATCOUNTER_CODE + '.goatcounter.com/count');
  document.head.appendChild(s);

  // Events clicked before count.js has loaded wait in a short queue.
  var queue = [];
  function track(name) {
    if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: name, title: name, event: true });
    else queue.push(name);
  }
  s.addEventListener('load', function () { queue.splice(0).forEach(track); });

  function projectName(href) {
    try {
      var u = new URL(href, location.href);
      if (u.origin === location.origin) return u.pathname.replace(/^.*\//, '').replace(/\.html$/, '') || 'home';
      return (u.hostname + u.pathname).replace(/\/$/, '');
    } catch (e) { return href; }
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a, button.filter-btn');
    if (!a) return;
    if (a.matches('button.filter-btn')) { track('filter: ' + a.getAttribute('data-filter')); return; }
    var href = a.getAttribute('href') || '';
    if (/linkedin\.com/i.test(href)) track('linkedin');
    else if (/Resume\.pdf/i.test(href)) track('resume');
    else if (a.closest('#projectGrid .card-body') && href) track((/demo/i.test(a.textContent) || /[?&]demo\b/.test(href) ? 'demo: ' : 'open: ') + projectName(href));
  }, true);

  document.addEventListener('submit', function (e) {
    if (e.target && e.target.id === 'contactForm') track('contact: sent');
  }, true);

  // Regression pages: did the visitor actually play with the model?
  if (document.querySelector('.rg-head')) {
    var used = false;
    var markUsed = function (e) {
      if (used || !e.target.closest('input, .presets button, .btn-best, .bs-nav button, .bs-foot button')) return;
      used = true; track('used: ' + projectName(location.pathname));
    };
    document.addEventListener('input', markUsed, true);
    document.addEventListener('click', markUsed, true);
  }
})();
