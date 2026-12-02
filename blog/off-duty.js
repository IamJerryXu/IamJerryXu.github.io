(() => {
  const section = document.getElementById('off-duty');
  if (!section) return;
  const frame = section.querySelector('iframe');
  const summary = section.querySelector('summary');
  const origin = location.origin;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function send(type, extra = {}) {
    if (frame.hasAttribute('src')) frame.contentWindow?.postMessage({type, ...extra}, origin);
  }
  function syncTheme() {
    const css = getComputedStyle(document.documentElement);
    const colors = Object.fromEntries(['bg', 'fg', 'muted', 'line', 'blue', 'accent', 'pill'].map(key => [key, css.getPropertyValue('--' + key).trim()]));
    send('off-duty:theme', {theme: document.documentElement.dataset.theme || 'light', colors});
  }
  function open(scroll = true) {
    section.open = true;
    if (!frame.hasAttribute('src')) frame.src = frame.dataset.src;
    if (scroll) requestAnimationFrame(() => section.scrollIntoView({behavior: reduced.matches ? 'instant' : 'smooth', block: 'start'}));
  }
  section.addEventListener('toggle', () => {
    if (section.open) { open(false); syncTheme(); }
    else {
      send('off-duty:pause');
      if (document.activeElement === frame) summary.focus({preventScroll: true});
    }
  });
  document.addEventListener('click', event => {
    const link = event.target.closest('[data-open-off-duty]');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (location.hash !== '#off-duty') history.pushState(null, '', '#off-duty');
    const menu = document.getElementById('mobile-menu');
    if (menu && !menu.hidden) document.querySelector('.menu-toggle')?.click();
    open();
  });
  function readHash() { if (location.hash === '#off-duty') open(); }
  addEventListener('hashchange', readHash);
  addEventListener('message', event => {
    if (event.origin !== origin || event.source !== frame.contentWindow) return;
    if (event.data?.type === 'off-duty:ready') syncTheme();
    if (event.data?.type === 'off-duty:height' && Number.isFinite(event.data.height)) frame.style.height = Math.max(400, Math.min(4000, Math.ceil(event.data.height))) + 'px';
    if (event.data?.type === 'off-duty:close') { section.open = false; summary.focus({preventScroll: true}); }
  });
  new MutationObserver(syncTheme).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
  addEventListener('pagehide', () => send('off-duty:pause'));
  readHash();
})();
