/*
 * Homepage pixel layer: the kittens' scroll glance. The card and portrait frame
 * styles are in assets/css/home-pixel.css.
 */
(() => {
  // ---- Cats glance the way the page is scrolling. homeCats.js is the only
  // listener for pointermove on window, so this reaches the cats and nothing else.
  function scrollGlance() {
    const cats = document.getElementById('cats');
    if (!cats) return;
    let lastY = window.scrollY;
    let queued = false;
    window.addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        const y = window.scrollY;
        const down = y > lastY;
        if (y === lastY) return;
        lastY = y;
        const rect = cats.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > window.innerHeight) return;
        window.dispatchEvent(new PointerEvent('pointermove', {
          clientX: rect.left + rect.width / 2,
          clientY: down ? rect.bottom + 400 : rect.top - 400,
          pointerType: 'mouse',
        }));
      });
    }, { passive: true });
  }

  function start() {
    scrollGlance();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
