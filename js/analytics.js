// Privacy-friendly visitor counts with GoatCounter (no cookies, no personal data).
// To turn it on: create a free site at https://www.goatcounter.com, then put your
// site code below, e.g. 'mapsandmathacademy'. While it is empty, nothing is loaded.
var GOATCOUNTER_CODE = '';

(function () {
  if (!GOATCOUNTER_CODE || location.protocol === 'file:') return;
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.setAttribute('data-goatcounter', 'https://' + GOATCOUNTER_CODE + '.goatcounter.com/count');
  document.head.appendChild(s);
})();
