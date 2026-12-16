'use strict';
const themeButton = document.querySelector('#theme-toggle');
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
let themePreference = null;
try {
  const stored = localStorage.getItem('academic-theme');
  if (stored === 'dark' || stored === 'light') themePreference = stored;
} catch {}
function updateThemeLabel() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const chinese = document.documentElement.lang.startsWith('zh');
  const label = chinese ? (dark ? '切换到浅色模式' : '切换到深色模式') : (dark ? 'Switch to light mode' : 'Switch to dark mode');
  themeButton.setAttribute('aria-label', label);
  themeButton.title = label;
}
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#1c1d20' : '#ffffff';
  updateThemeLabel();
}
applyTheme(themePreference || (systemTheme.matches ? 'dark' : 'light'));
themeButton.addEventListener('click', () => {
  themePreference = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(themePreference);
  try { localStorage.setItem('academic-theme', themePreference); } catch {}
});
systemTheme.addEventListener('change', event => {
  if (!themePreference) applyTheme(event.matches ? 'dark' : 'light');
});
const languageButton = document.querySelector('#language');
const languageControl = window.createLanguageControl(languageButton);
const languageLabel = languageControl.label;
function setLanguage(language) {
  const isChinese = language === 'zh';
  document.documentElement.lang = isChinese ? 'zh-CN' : 'en';
  document.querySelectorAll('[data-en][data-zh]').forEach(el => { el.innerHTML = el.dataset[language]; });
  languageLabel.textContent = isChinese ? 'EN' : '中文';
  languageButton.setAttribute('aria-label', isChinese ? 'Switch to English' : '切换到中文');
  updateThemeLabel();
  try { localStorage.setItem('academic-language', language); } catch {}
}
let rememberedLanguage = 'en';
try { rememberedLanguage = localStorage.getItem('academic-language') === 'zh' ? 'zh' : 'en'; } catch {}
setLanguage(rememberedLanguage);
languageButton.addEventListener('click', () => {
  languageControl.change(() => setLanguage(document.documentElement.lang === 'en' ? 'zh' : 'en'));
});
const dialog = document.querySelector('#figure-dialog');
let fullFigure = document.querySelector('#figure-full');
let lastFigureButton = null;
let figureRequest = 0;
const figureStatus = document.querySelector('#figure-status');
const originalLink = document.querySelector('#figure-original');
const demoLink = document.querySelector('#demo-original');
const pausedByUser = new WeakSet();
function startPreview(video) {
  if (!pausedByUser.has(video) && !dialog.open && !document.hidden) {
    video.muted = true;
    video.play().catch(() => {}); // The poster and play control remain available.
  }
}
const demoPreviews = document.querySelectorAll('.demo-preview');
demoPreviews.forEach(video => {
  const toggle = video.closest('.demo-frame').querySelector('.demo-toggle');
  function updateToggle() {
    toggle.classList.toggle('is-paused', video.paused);
    toggle.setAttribute('aria-label', video.paused ? 'Play preview / 播放预览' : 'Pause preview / 暂停预览');
  }
  video.addEventListener('play', updateToggle);
  video.addEventListener('pause', updateToggle);
  toggle.addEventListener('click', () => {
    if (video.paused) {
      pausedByUser.delete(video);
      startPreview(video);
    } else {
      pausedByUser.add(video);
      video.pause();
    }
  });
  toggle.hidden = false;
  updateToggle();
  startPreview(video);
  // Some mobile browsers defer autoplay until the first visible frame.
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && video.paused) startPreview(video);
    }).observe(video);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) video.pause();
    else startPreview(video);
  });
});
document.querySelectorAll('[data-figure]').forEach(button => button.addEventListener('click', () => {
  const request = ++figureRequest;
  lastFigureButton = button;
  demoPreviews.forEach(video => video.pause());
  const thumbnail = button.querySelector('img, video');
  // Reserve the image space while the full image decodes.
  const ratio = Number(thumbnail.getAttribute('width')) / Number(thumbnail.getAttribute('height'));
  dialog.style.setProperty('--frame-ratio', Number.isFinite(ratio) && ratio > 0 ? ratio : 1);
  const isDemo = thumbnail instanceof HTMLVideoElement;
  document.querySelector('#figure-caption').textContent = button.dataset.caption;
  figureStatus.textContent = '';
  originalLink.hidden = isDemo;
  demoLink.hidden = !isDemo;
  if (isDemo) {
    const player = document.createElement('video');
    player.id = 'figure-full';
    player.controls = true;
    player.playsInline = true;
    player.poster = thumbnail.poster;
    player.setAttribute('aria-label', button.dataset.caption);
    player.src = demoLink.href = button.dataset.figure;
    fullFigure.replaceWith(player);
    fullFigure = player;
    dialog.showModal();
    player.play().catch(() => {}); // Native controls allow manual playback.
    return;
  }
  // A fresh image node prevents the browser from painting the previous figure
  // while the newly selected image is still loading.
  const preview = new Image();
  preview.id = 'figure-full';
  preview.alt = button.dataset.caption;
  preview.src = thumbnail.currentSrc || thumbnail.src;
  fullFigure.replaceWith(preview);
  fullFigure = preview;
  originalLink.href = button.dataset.figure;
  dialog.showModal();
  if (new URL(button.dataset.figure, document.baseURI).href === preview.src) return;
  figureStatus.textContent = document.documentElement.lang === 'en' ? 'Loading full-size image…' : '正在加载高清图…';
  const highResolution = new Image();
  highResolution.fetchPriority = 'high';
  highResolution.src = button.dataset.figure;
  highResolution.decode().then(() => {
    if (request !== figureRequest || !dialog.open || fullFigure !== preview) return;
    highResolution.id = 'figure-full';
    highResolution.alt = preview.alt;
    preview.replaceWith(highResolution);
    fullFigure = highResolution;
    figureStatus.textContent = '';
  }).catch(() => {
    if (request !== figureRequest || !dialog.open) return;
    figureStatus.textContent = document.documentElement.lang === 'en' ? 'Full-size image could not load. Preview shown.' : '高清图暂时无法加载，当前显示预览图。';
  });
}));
function closeFigure() {
  ++figureRequest;
  dialog.close();
}
document.querySelector('.close-figure').addEventListener('click', closeFigure);
dialog.addEventListener('click', event => {
  const r = dialog.getBoundingClientRect();
  if (event.target === dialog && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)) closeFigure();
});
dialog.addEventListener('cancel', () => { ++figureRequest; });
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  ++figureRequest;
  figureStatus.textContent = '';
  if (fullFigure instanceof HTMLVideoElement) {
    fullFigure.pause();
    fullFigure.removeAttribute('src');
    fullFigure.load();
  }
  demoPreviews.forEach(startPreview);
  lastFigureButton?.focus({preventScroll:true});
});
document.querySelectorAll('.copy-bib').forEach(button => button.addEventListener('click', async () => {
  const block = button.closest('.citation-content');
  try {
    await navigator.clipboard.writeText(block.querySelector('pre').textContent);
    block.querySelector('.copy-status').textContent = document.documentElement.lang === 'en' ? 'Copied.' : '已复制。';
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(block.querySelector('pre'));
    selection.removeAllRanges(); selection.addRange(range);
    block.querySelector('.copy-status').textContent = document.documentElement.lang === 'en' ? 'Citation selected. Press Ctrl+C or ⌘C to copy.' : '引用已选中，请按 Ctrl+C 或 ⌘C 复制。';
  }
}));
const navLinks = [...document.querySelectorAll('nav a')];
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      navLinks.forEach(link => {
        const active = link.hash === '#' + entry.target.id;
        link.classList.toggle('active', active);
        if (active) link.setAttribute('aria-current', 'location'); else link.removeAttribute('aria-current');
      });
    }
  }, {rootMargin:'-10% 0px -65% 0px',threshold:0});
  document.querySelectorAll('.page__content > section[id]').forEach(section => observer.observe(section));
}

const wechatDialog = document.querySelector('#wechat-dialog');
const wechatButton = document.querySelector('#wechat-open');
wechatButton.addEventListener('click', () => wechatDialog.showModal());
document.querySelector('#wechat-close').addEventListener('click', () => wechatDialog.close());
wechatDialog.addEventListener('click', event => {
  const r = wechatDialog.getBoundingClientRect();
  if (event.target === wechatDialog && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)) wechatDialog.close();
});
wechatDialog.addEventListener('close', () => wechatButton.focus({preventScroll:true}));
