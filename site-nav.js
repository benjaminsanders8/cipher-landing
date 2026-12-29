/* Cipher site nav: the "See Cipher in Action" drop-down.
   On a mouse it also opens on hover (CSS). This adds click/tap, Escape and
   click-outside, and keeps aria-expanded in step. In the phone menu the two
   links are always shown, so the button there is only a label. */
(function () {
  'use strict';
  var dds = document.querySelectorAll('.nav-dd');
  Array.prototype.forEach.call(dds, function (dd) {
    var btn = dd.querySelector('.nav-dd-btn');
    if (!btn) return;
    function set(open) {
      dd.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      set(!dd.classList.contains('open'));
    });
    document.addEventListener('click', function (e) { if (!dd.contains(e.target)) set(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && dd.classList.contains('open')) { set(false); btn.focus(); }
    });
  });
})();
