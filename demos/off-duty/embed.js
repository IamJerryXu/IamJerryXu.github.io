(() => {
  const query = new URLSearchParams(location.search);
  if (window === window.parent) {
    if (!query.has('standalone')) {
      document.documentElement.classList.add('hobby-redirect');
      addEventListener('DOMContentLoaded', () => location.replace('/blog/#off-duty'), {once: true});
    }
    return;
  }
  document.documentElement.classList.add('hobby-embedded');
  // Apply the surrounding Playground palette before the first paint.
  try { document.documentElement.dataset.theme = parent.document.documentElement.dataset.theme || 'light'; } catch {}
  addEventListener('DOMContentLoaded', () => {
    const send = (type, extra = {}) => parent.postMessage({type, ...extra}, location.origin);
    let lastHeight = 0;
    function resize() {
      const main = document.querySelector('main');
      const height = Math.ceil(main.getBoundingClientRect().height + main.offsetTop);
      if (height > 0 && height !== lastHeight) { lastHeight = height; send('off-duty:height', {height}); }
    }
    new ResizeObserver(resize).observe(document.querySelector('main'));
    document.fonts.ready.then(resize);
    addEventListener('message', event => {
      if (event.origin !== location.origin || event.source !== parent) return;
      if (event.data?.type === 'off-duty:theme') {
        document.documentElement.dataset.theme = event.data.theme === 'dark' ? 'dark' : 'light';
        for (const key of ['bg', 'fg', 'muted', 'line', 'blue', 'accent', 'pill']) {
          const value = event.data.colors?.[key];
          if (typeof value === 'string' && CSS.supports('color', value)) document.documentElement.style.setProperty('--' + key, value);
        }
      }
      if (event.data?.type === 'off-duty:pause') {
        document.getElementById('audio').pause();
        const pause = document.getElementById('pause-game');
        if (!pause.disabled && pause.textContent.trim() === 'Pause') pause.click();
        document.dispatchEvent(new CustomEvent('site:interaction-sound', {detail: {kind: 'stop'}}));
      }
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); send('off-duty:close'); }
    });
    send('off-duty:ready');
    resize();
  });
})();
