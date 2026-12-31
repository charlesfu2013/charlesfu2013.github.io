/*
 * Small page-level navigation details.
 */
(function () {
  "use strict";

  const header = document.getElementById("site-header");
  if (!header) {
    return;
  }

  let ticking = false;

  function updateHeader() {
    header.classList.toggle("is-scrolled", window.scrollY > 24);
    ticking = false;
  }

  function requestUpdate() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(updateHeader);
    }
  }

  updateHeader();
  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", requestUpdate, { passive: true });
})();
