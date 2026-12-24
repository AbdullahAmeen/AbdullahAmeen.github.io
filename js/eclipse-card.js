// Solar Eclipse card on the home page: lays the eclipse simulator (js/eclipse-sim.js) over the card's
// photo. It starts when the card scrolls into view and pauses off screen; with "reduce motion" the photo stays.
(function () {
  var img = document.querySelector('img[data-live-eclipse]');
  if (!img || !window.IntersectionObserver || !window.EclipseSim) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var canvas = document.createElement('canvas');
  canvas.className = 'live-globe on';
  canvas.setAttribute('aria-hidden', 'true');
  img.parentNode.appendChild(canvas);
  EclipseSim.create(canvas, { layout: 'card', sizeEl: img });
})();
