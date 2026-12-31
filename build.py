"""Render a portable, static academic homepage from content.json."""
from pathlib import Path
import json,html,hashlib,re
from build_identity import render_identity
from build_blog_components import render_cloud, render_blog_footer, character_images
ROOT=Path(__file__).parent
# Validate daily source before writing any generated site output.
from build_daily import load_entries
load_entries(ROOT)
D=json.loads((ROOT/'content.json').read_text())
e=html.escape
PREVIEWS=json.loads((ROOT/'assets/image-previews.json').read_text())

# The Chinese PDF is embedded in its viewer. Version both routes into that
# viewer so switching languages and opening it from Home fetch the same file.
zh_cv_version = hashlib.sha256((ROOT/'cv/zh/index.html').read_bytes()).hexdigest()[:12]
en_viewer = ROOT/'cv/en/index.html'
en_html = en_viewer.read_text()
en_updated, count = re.subn(r'href="\.\./zh/(?:\?v=[0-9a-f]+)?"',
                            f'href="../zh/?v={zh_cv_version}"', en_html)
if count != 1:
 raise ValueError('Expected one link to the Chinese CV in the English viewer')
if en_updated != en_html:
 en_viewer.write_text(en_updated)
en_cv_version = hashlib.sha256(en_updated.encode()).hexdigest()[:12]

def preview_attrs(group, key, sizes):
 variants = PREVIEWS[group][key]['variants']
 def url(v):
  asset = ROOT/'assets'/v['src']
  version = hashlib.sha256(asset.read_bytes()).hexdigest()[:12]
  return f"assets/{v['src']}?v={version}"
 srcset = ', '.join(f"{url(v)} {v['width']}w" for v in variants)
 largest = variants[-1]
 return f'src="{url(variants[0])}" srcset="{srcset}" sizes="{sizes}" width="{largest["width"]}" height="{largest["height"]}"'

# Lazy images use the rendered size when supported. Fallback mirrors the paper grid.
PAPER_SIZES='auto, (max-width:540px) calc(100vw - 43px), (max-width:640px) 497px, (max-width:924px) calc(40vw - 19px), (max-width:1279px) 30vw, 394px'

def tr(en,zh,tag='span',cls=''):
 return f'<{tag}'+(f' class="{cls}"' if cls else '')+f' data-en="{e(en,quote=True)}" data-zh="{e(zh,quote=True)}">{en}</{tag}>'
def news(n):
 return f'<li><time datetime="{n[0]}">{n[0].replace("-",".")}</time><div>'+tr(n[1],n[2])+'</div></li>'
def internship(n):
 logo=''
 if n.get('logo'):
  asset=n['logo']
  version=hashlib.sha256((ROOT/asset['src']).read_bytes()).hexdigest()[:12]
  # Lighten only neutral ink; preserve the original red and transparent edges.
  dark_ink='<svg class="logo-color-filter" width="0" height="0" aria-hidden="true" focusable="false"><defs><filter id="simpleai-dark-ink" color-interpolation-filters="sRGB"><feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 -4 4 0 0 1"/><feComponentTransfer><feFuncA type="discrete" tableValues="0 1"/></feComponentTransfer><feComposite in2="SourceAlpha" operator="in" result="light-ink"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="light-ink"/></feMerge></filter></defs></svg>'
  logo=dark_ink+f'<a class="internship-logo" href="{e(asset["url"],quote=True)}" target="_blank" rel="noopener noreferrer" aria-label="{e(asset["alt"],quote=True)} official website"><img src="{e(asset["src"],quote=True)}?v={version}" alt="{e(asset["alt"],quote=True)}" width="{asset["width"]}" height="{asset["height"]}" loading="lazy" decoding="async"></a>'
 return '<li><em>'+tr(n['period_en'],n['period_zh'])+'</em>, '+tr(n['title_en'],n['title_zh'])+logo+'<p class="internship-description">'+tr(n['description_en'],n['description_zh'])+'</p></li>'

def paper_control(label, kind='link'):
 paths = {
  'link': '<path d="M5 15 15 5M5 5h10v10"/>',
  'disclosure': '<path d="m5 8 5 5 5-5"/>',
  'copy': '<rect x="7" y="7" width="10" height="11" rx="2"/><path d="M13 7V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
 }
 return f'<span class="paper-control-face"><span>{label}</span><svg class="paper-control-icon paper-control-icon--{kind}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">{paths[kind]}</svg></span>'

def paper(p):
 links=''.join(f'<a href="{e(url)}" target="_blank" rel="noopener noreferrer">{e(label)}</a>' for label,url in p['links'])
 citation=f'''<details class="citation"><summary>BibTeX</summary><div class="citation-content"><button type="button" class="copy-bib paper-control">{paper_control(tr('Copy citation','复制引用'), "copy")}</button><pre>{e(p['bib'])}</pre><span class="copy-status" role="status"></span></div></details>'''
 summary='<ul class="paper-summary"><li>'+tr(p['summary'],p['summary_zh'])+'</li></ul>' if p.get('summary') else ''
 title=e(p['title'])
 title_url=p.get('title_url') or (p['links'][0][1] if p['links'] else None)
 if title_url:title=f'<a href="{e(title_url)}" target="_blank" rel="noopener noreferrer">{title}</a>'
 venue=tr(p['venue'],p['venue_zh']) if p.get('venue') else ''
 if venue and p.get('highlight_venue'):venue=f'<span class="venue-accent">{venue}</span>'
 if p['id']=='road':venue+='<span class="award"> · '+tr('Best Paper Award','最佳论文奖')+'</span>'
 if p.get('compact'):
  status=f', <strong>{venue}</strong>' if venue else ''
  figure=f'<a href="assets/{e(p.get("image_full",p["image"]))}" target="_blank" rel="noopener noreferrer">{tr("Figure","配图")}</a>'
  return f'''<li id="{p['id']}"><details class="paper-record">
 <summary><span class="record-title">{title}</span>, <span class="authors">{p['authors']}</span>{status}</summary>
 <div class="paper-links">{links}{figure}{citation}</div>{summary}
 </details></li>'''
 venue_html=f'<p class="venue">{venue}</p>' if venue else ''
 if p.get('demo'):
  demo=p['demo']
  media=f'''<div class="demo-frame">
  <button class="figure-button" type="button" data-figure="assets/{e(demo['full'])}" data-caption="{e(p['title'])}" aria-label="Play full demo: {e(p['short'])}" aria-haspopup="dialog"><span class="figure-method" aria-hidden="true">{e(p.get("figure_label",p["short"]))}</span><video class="demo-preview" aria-hidden="true" muted autoplay playsinline loop preload="auto" width="640" height="360" poster="assets/{e(demo['poster'])}" src="assets/{e(demo['preview'])}"></video></button>
  <button class="demo-toggle" type="button" aria-label="Pause preview / 暂停预览" hidden><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path class="pause-icon" d="M3 2h3.5v12H3zM9.5 2H13v12H9.5z"/><path class="play-icon" d="M4 2l10 6-10 6z"/></svg></button>
 </div>'''
 else:
  media=f'''<button class="figure-button" type="button" data-figure="assets/{p.get('image_full',p['image'])}" data-caption="{e(p['title'])}" aria-label="Enlarge figure: {e(p['short'])}"><span class="figure-method" aria-hidden="true">{e(p.get("figure_label",p["short"]))}</span><img {preview_attrs("papers", p["id"], PAPER_SIZES)} alt="{e(p['short'])} overview" loading="lazy" decoding="async"></button>'''
 return f'''<article class="paper" id="{p['id']}">
 {media}
 <div class="paper-body"><h3>{title}</h3><p class="authors">{p['authors']}</p>{venue_html}
 <div class="paper-links">{links}{citation}</div>{summary}</div></article>'''

def publications(papers):
 featured=''.join(paper(p) for p in papers if not p.get('compact'))
 compact=''.join(paper(p) for p in papers if p.get('compact'))
 return featured+(f'<ul class="paper-list">{compact}</ul>' if compact else '')

nav=''.join(f'<a href="#{id}">'+tr(en,zh)+'</a>' for id,en,zh in [('about','About','关于'),('news','News','动态'),('publications','Publications','论文'),('education','Education','教育'),('honors','Honors','荣誉')])
icons={
'email':'<path d="M3 5h18v14H3z"/><path d="m3 5 9 7 9-7"/>',
'scholar':'<path d="m2 9 10-5 10 5-10 5-10-5Z"/><path d="M6 11v6c4 3 8 3 12 0v-6M22 9v8"/>',
'github':'<path d="M9 19c-5 2-5-2-7-2m14 5v-4c0-1-.3-2-1-2.5 3-.4 6-1.5 6-6A5 5 0 0 0 19.5 6c.2-1 .2-2-.2-3 0 0-1.3-.4-4.3 1a15 15 0 0 0-6 0C6 2.6 4.7 3 4.7 3c-.4 1-.4 2-.2 3A5 5 0 0 0 3 9.5c0 4.5 3 5.6 6 6-.7.5-1 1.5-1 2.5v4"/>',
'pin':'<path d="M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
'cv':'<path d="M5 2h10l4 4v16H5zM15 2v5h4M8 12h8M8 16h8"/>',
'linkedin':'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 10v7M7 7v.2M11 17v-7m0 3c0-4 6-4 6 0v4"/>'}
def icon(name):
 return '<svg class="contact-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>'
def portrait_layer(scene):
    def source(suffix=''):
        path = f'assets/previews/portrait-{scene}{suffix}.webp'
        version = hashlib.sha256((ROOT / path).read_bytes()).hexdigest()[:12]
        return f'{path}?v={version}'

    return (
        f'<span class="portrait-layer portrait-layer--{scene}" aria-hidden="true">'
        f'<img class="portrait portrait--photo" src="{source()}" width="560" height="996" alt="" fetchpriority="high" decoding="async">'
        '<span class="portrait-drift">'
        f'<img class="portrait portrait--illustration" src="{source("-illustration")}" width="560" height="995" alt="" decoding="async">'
        '</span></span>'
    )

SITE_URL = 'https://jerrysnow.me/'
SITE_TITLE = 'Yongxue Xu - Homepage'
SITE_DESCRIPTION = 'Yongxue Xu, undergraduate at Sun Yat-sen University. Research in video generation, world models, and multimodal spatiotemporal understanding.'
SITE_SCHEMA = json.dumps({'@context':'https://schema.org','@type':'WebSite','@id':SITE_URL+'#website','url':SITE_URL,'name':'Yongxue Xu','alternateName':['Yongxue Xu Homepage','徐永雪']}, ensure_ascii=False)
THEME_INIT = """(() => {
 let theme;
 try { theme = localStorage.getItem('academic-theme'); } catch {}
 if (theme !== 'light' && theme !== 'dark') theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
 document.documentElement.dataset.theme = theme;
 document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#1c1d20' : '#ffffff';
})();"""
HOME_ENTRY_INIT = """try {
 if (!location.hash && !matchMedia('(prefers-reduced-motion: reduce)').matches && performance.getEntriesByType('navigation')[0]?.type !== 'back_forward') {
  document.documentElement.dataset.homeEntry = 'ready';
  // Failed interaction downloads must never leave readable content hidden.
  document.addEventListener('DOMContentLoaded', () => {
   document.querySelectorAll('.home-companion:not([data-entry-state]), .page__content section:not(#about) > h2:not([data-entry-state]), .paper:not([data-entry-state])').forEach(node => { node.dataset.entryState = 'visible'; });
   const note = document.querySelector('.home-project-note:not([data-reveal])');
   if (note) note.dataset.reveal = 'settled';
  }, {once:true});
 }
} catch {}"""
THEME_BUTTON = '<button id="theme-toggle" type="button" aria-label="Switch to dark mode" title="Switch to dark mode"><svg class="theme-icon theme-icon--moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.9 13a9 9 0 0 1-9.9-9.9A9 9 0 1 0 20.9 13Z"/></svg><svg class="theme-icon theme-icon--sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg></button>'
SOUND_BUTTON = '<button class="icon-button" id="sound-toggle" type="button" aria-label="Enable sounds" title="Enable sounds" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4 6 8H3v8h3l5 4Z"/><path d="m16 9 5 6m0-6-5 6"/></svg></button>'
home_cloud = render_cloud(ROOT, 'homepage-clouds.svg', 'source-article-cloud')
home_footer_links = (
 '<a class="icon-button social-tool" data-blog-social="github" href="https://github.com/IamJerryXu" aria-label="GitHub">'+icon('github')+'</a>'
 '<a class="icon-button social-tool" data-blog-social="scholar" href="https://scholar.google.com/citations?user=8PtwUrkAAAAJ&amp;hl=en" aria-label="Google Scholar">'+icon('scholar')+'</a>'
 '<a class="icon-button social-tool" data-blog-social="linkedin" href="https://www.linkedin.com/in/%E6%B0%B8%E9%9B%AA-%E5%BE%90-6340a4415/" aria-label="LinkedIn">'+icon('linkedin')+'</a>'
)
home_footer = render_blog_footer(ROOT, tr, social_links=home_footer_links)
home_cat_art=(ROOT/'homepage-cat.svg').read_text()
body=f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{SITE_TITLE}</title>
<meta name="description" content="{e(SITE_DESCRIPTION,quote=True)}">
<meta name="theme-color" content="#ffffff">
<script>{THEME_INIT}</script><script>{HOME_ENTRY_INIT}</script>
<link rel="canonical" href="{SITE_URL}">
<meta property="og:title" content="{SITE_TITLE}">
<meta property="og:description" content="{e(SITE_DESCRIPTION,quote=True)}">
<meta property="og:site_name" content="Yongxue Xu">
<meta property="og:url" content="{SITE_URL}">
<meta property="og:type" content="website">
<script type="application/ld+json">{SITE_SCHEMA}</script>
<link rel="icon" href="/favicon.ico?v=cheese-1" sizes="16x16 32x32 48x48 64x64"><link rel="icon" type="image/svg+xml" href="/favicon.svg?v=cheese-1" sizes="any"><link rel="stylesheet" href="morin-base.css?v={hashlib.sha256((ROOT/'morin-base.css').read_bytes()).hexdigest()[:12]}"><link rel="stylesheet" href="style.css?v={hashlib.sha256((ROOT/'style.css').read_bytes()).hexdigest()[:12]}"><link rel="stylesheet" href="profile.css?v={hashlib.sha256((ROOT/'profile.css').read_bytes()).hexdigest()[:12]}"><link rel="stylesheet" href="homepage-figures.css?v={hashlib.sha256((ROOT/'homepage-figures.css').read_bytes()).hexdigest()[:12]}"><link rel="stylesheet" href="homepage-entry.css?v={hashlib.sha256((ROOT/'homepage-entry.css').read_bytes()).hexdigest()[:12]}"><link rel="stylesheet" href="homepage-visual.css?v={hashlib.sha256((ROOT/'homepage-visual.css').read_bytes()).hexdigest()[:12]}"><script src="homepage-entry.js?v={hashlib.sha256((ROOT/'homepage-entry.js').read_bytes()).hexdigest()[:12]}" defer></script><script src="profile.js?v={hashlib.sha256((ROOT/'profile.js').read_bytes()).hexdigest()[:12]}" defer></script><link rel="stylesheet" href="language-control.css?v={hashlib.sha256((ROOT/'language-control.css').read_bytes()).hexdigest()[:12]}"><link rel="stylesheet" href="homepage-nav.css?v={hashlib.sha256((ROOT/'homepage-nav.css').read_bytes()).hexdigest()[:12]}"><script src="homepage-nav.js?v={hashlib.sha256((ROOT/'homepage-nav.js').read_bytes()).hexdigest()[:12]}" defer></script><script src="language-control.js?v={hashlib.sha256((ROOT/'language-control.js').read_bytes()).hexdigest()[:12]}" defer></script><link rel="stylesheet" href="homepage-project.css?v={hashlib.sha256((ROOT/'homepage-project.css').read_bytes()).hexdigest()[:12]}"><script src="homepage-project.js?v={hashlib.sha256((ROOT/'homepage-project.js').read_bytes()).hexdigest()[:12]}" defer></script><link rel="stylesheet" href="homepage-cat.css?v={hashlib.sha256((ROOT/'homepage-cat.css').read_bytes()).hexdigest()[:12]}"><script src="homepage-cat.js?v={hashlib.sha256((ROOT/'homepage-cat.js').read_bytes()).hexdigest()[:12]}" defer></script><script src="paper-controls.js?v={hashlib.sha256((ROOT/'paper-controls.js').read_bytes()).hexdigest()[:12]}" defer></script><script src="site.js?v={hashlib.sha256((ROOT/'site.js').read_bytes()).hexdigest()[:12]}" defer></script><script src="assets/vendor/howler.min.js?v=2.2.4-{hashlib.sha256((ROOT/'assets/vendor/howler.min.js').read_bytes()).hexdigest()[:12]}" defer></script><script src="blog/tools.js?v={hashlib.sha256((ROOT/'blog/tools.js').read_bytes()).hexdigest()[:12]}" data-sound-scope="homepage" defer></script><script src="homepage-sounds.js?v={hashlib.sha256((ROOT/'homepage-sounds.js').read_bytes()).hexdigest()[:12]}" defer></script><link rel="stylesheet" href="blog/icons.css?v={hashlib.sha256((ROOT/'blog/icons.css').read_bytes()).hexdigest()[:12]}"><script src="blog/icons.js?v={hashlib.sha256((ROOT/'blog/icons.js').read_bytes()).hexdigest()[:12]}" data-icons-scope="homepage" defer></script><link rel="stylesheet" href="blog/character.css?v={hashlib.sha256((ROOT/'blog/character.css').read_bytes()).hexdigest()[:12]}"><link rel="stylesheet" href="blog/footer.css?v={hashlib.sha256((ROOT/'blog/footer.css').read_bytes()).hexdigest()[:12]}"><link rel="stylesheet" href="blog/identity.css?v={hashlib.sha256((ROOT/'blog/identity.css').read_bytes()).hexdigest()[:12]}"><link rel="stylesheet" href="homepage-icons.css?v={hashlib.sha256((ROOT/'homepage-icons.css').read_bytes()).hexdigest()[:12]}"><link rel="stylesheet" href="homepage-landscape.css?v={hashlib.sha256((ROOT/'homepage-landscape.css').read_bytes()).hexdigest()[:12]}"><script src="blog/reading.js?v={hashlib.sha256((ROOT/'blog/reading.js').read_bytes()).hexdigest()[:12]}" defer></script><link rel="stylesheet" href="blog/character-details.css?v={hashlib.sha256((ROOT/'blog/character-details.css').read_bytes()).hexdigest()[:12]}"><script src="blog/character-interaction.js?v={hashlib.sha256((ROOT/'blog/character-interaction.js').read_bytes()).hexdigest()[:12]}" defer></script><script src="homepage-landscape.js?v={hashlib.sha256((ROOT/'homepage-landscape.js').read_bytes()).hexdigest()[:12]}" defer></script><link rel="stylesheet" href="homepage-sections.css?v={hashlib.sha256((ROOT/'homepage-sections.css').read_bytes()).hexdigest()[:12]}"><script src="homepage-sections.js?v={hashlib.sha256((ROOT/'homepage-sections.js').read_bytes()).hexdigest()[:12]}" defer></script></head>
<body id="top" class="academic-home"><div class="home-atmosphere" aria-hidden="true"><div class="home-horizon">{home_cloud}</div></div><div class="home-companion"><button class="scene-portrait home-character character-interactive" type="button"><span class="visually-hidden">{tr('Say hi to Jerry and give the mouse some cheese','向 Jerry 打招呼，给小鼠一块奶酪')}</span>{character_images(ROOT, interactive=True)}</button></div><a class="skip-link" href="#content">Skip to content</a>
<div class="masthead"><div class="masthead__inner-wrap"><nav class="greedy-nav" aria-label="Main navigation"><ul class="visible-links"><li class="masthead__menu-item"><a href="#about">{tr('Homepage','主页')}</a></li>{''.join('<li class="masthead__menu-item"><a href="#'+i+'">'+tr(en,zh)+'</a></li>' for i,en,zh in [('about','About Me','关于我'),('news','News','动态'),('publications','Publications','论文'),('honors','Honors and Awards','荣誉与奖项'),('education','Education','教育经历'),('internships','Internships','实习经历')])}<li class="masthead__menu-item"><a href="daily/">{tr("Daily Papers","每日论文")}</a></li><li class="masthead__menu-item"><a class="blog-entry" href="blog/" aria-label="Playground"><span class="playground-word">Playground</span><svg class="playground-arrows" viewBox="0 0 36 12" aria-hidden="true"><path class="playground-arrow-main" d="M.75 6h10.5M6 .75 11.25 6 6 11.25"/><path class="playground-chevron playground-chevron--1" d="M15 10 19.5 5.5 15 1"/><path class="playground-chevron playground-chevron--2" d="M23 10 27.5 5.5 23 1"/><path class="playground-chevron playground-chevron--3" d="M31 10 35.5 5.5 31 1"/></svg></a></li></ul></nav>{SOUND_BUTTON}{THEME_BUTTON}<button id="language" type="button" aria-label="切换到中文">中文</button></div></div>
<div id="main"><aside class="sidebar sticky" aria-label="Profile"><div class="profile_box"><div class="author__avatar"><div class="portrait-scene">
<svg aria-hidden="true" focusable="false" width="0" height="0" style="position:absolute">
  <defs>
    <filter id="portrait-drift" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">
      <feGaussianBlur stdDeviation=".009 .0016" result="trail"/>
      <feOffset in="trail" dx=".0045" dy=".0009"/>
      <feComposite in2="SourceGraphic" operator="arithmetic" k2=".68" k3=".32"/>
    </filter>
  </defs>
</svg>
<button class="portrait-toggle" type="button" aria-label="Show cartoon portrait" aria-pressed="false"><span class="portrait-frame" role="img" aria-label="Yongxue Xu">{portrait_layer('day')}{portrait_layer('night')}</span></button></div></div>
<div class="author__content"><h1 class="author__name">{render_identity(homepage=True)}</h1></div>
<div class="author__urls-wrapper"><p class="research-interests">{tr('My research interests mainly include embodied intelligence, multimodal video understanding and generative video models.','我的研究兴趣主要包括具身智能、多模态视频理解与视频生成模型。')}</p><ul class="author__urls social-icons">
<li class="profile-location">{icon('pin')}{tr('Shenzhen, China','中国 · 深圳')}</li>
<li class="profile-university"><a href="https://www.sysu.edu.cn/" target="_blank" rel="noopener">{icon('pin')}{tr('Sun Yat-sen University','中山大学')}</a></li>
<li><a href="mailto:jiangjiangcheng753@gmail.com">{icon('email')}Email</a></li>
<li><a data-blog-social="scholar" href="https://scholar.google.com/citations?user=8PtwUrkAAAAJ&amp;hl=en" target="_blank" rel="noopener" aria-label="Google Scholar" title="Google Scholar">{icon('scholar')}Scholar</a></li>
<li><a data-blog-social="github" href="https://github.com/IamJerryXu" target="_blank" rel="noopener">{icon('github')}GitHub</a></li>
<li><a data-blog-social="linkedin" href="https://www.linkedin.com/in/%E6%B0%B8%E9%9B%AA-%E5%BE%90-6340a4415/" target="_blank" rel="noopener">{icon('linkedin')}LinkedIn</a></li>
<li><a href="cv/en/?v={en_cv_version}" target="_blank" rel="noopener">{icon('cv')}CV (EN)</a></li>
<li><a href="cv/zh/?v={zh_cv_version}" target="_blank" rel="noopener" lang="zh-CN">{icon('cv')}中文简历</a></li>
<li><button id="wechat-open" type="button" aria-haspopup="dialog" aria-controls="wechat-dialog"><img class="contact-icon" src="assets/wechat.svg" alt="" aria-hidden="true">{tr('WeChat','微信')}</button></li>
<li><a href="https://xhslink.cn/o/60IapESrKEh" target="_blank" rel="noopener noreferrer"><img class="contact-icon" src="assets/rednote.svg" alt="" aria-hidden="true">{tr('Rednote','小红书')}</a></li>
</ul></div>
<section class="home-project-note home-project-promo" aria-labelledby="home-project-heading"><button class="home-cat-button" type="button"><span class="visually-hidden">{tr("Pet the gray cat","摸摸小灰猫")}</span>{home_cat_art}</button><h2 id="home-project-heading" class="astra-promo-heading"><a class="astra-sticker" href="/blog/astradraw/"><img class="astra-word astra-sticker-image" src="assets/astradraw-sticker-soft-blue-v2.webp" width="1774" height="887" alt="AstraDraw" decoding="async"></a></h2><p class="astra-summary"><span class="astra-summary-lead">{tr('Draw research figures.','用 Astra 画科研图。')}</span><span class="astra-summary-detail">{tr('Refine in PowerPoint.','在 PowerPoint 中细修。')}</span></p><div class="astra-promo-action"><a class="astra-promo-link" href="/blog/astradraw/"><span aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13m-6-7 7 7-7 7"/></svg></span><span>{tr('Read more','了解更多')}</span></a></div></section>
</div></aside>
<main class="page" id="content"><div class="page__inner-wrap"><div class="page__content">
<section id="about" aria-label="About Me"><p>{' '.join(tr(x[0],x[1]) for x in D['bio'])} {tr('I welcome research collaborations in generative modeling and embodied intelligence. Feel free to <a href="mailto:jiangjiangcheng753@gmail.com">contact me</a>.','欢迎生成式模型与具身智能方向的科研合作，欢迎通过<a href="mailto:jiangjiangcheng753@gmail.com">邮件联系我</a>。')}</p></section>
<section id="news"><h2>{tr('News','动态')}</h2><ul class="news-list">{''.join(news(n) for n in D['news'])}</ul></section>
<section id="publications"><h2>{tr('Selected Publications','代表论文')}</h2><p class="publication-note">{tr('* Equal contribution; † Corresponding author','* 共同一作；† 通讯作者')}</p>{publications(D['papers'])}</section>
<section id="honors"><h2>{tr('Honors and Awards','荣誉与奖项')}</h2><ul class="honors-list">{''.join('<li><span>'+tr(h[0],h[1])+'</span><time>'+h[2]+'</time></li>' for h in D['honors'])}</ul></section>
<section id="education"><h2>{tr('Education','教育经历')}</h2><div class="education-row"><div><strong>{tr('Sun Yat-sen University','中山大学')}</strong><p>{tr('B.Eng. in Intelligent Science and Technology (in progress)','智能科学与技术 · 工学学士（在读）')}</p><p>{tr('School of Intelligent Systems Engineering','智能工程学院')}</p></div><span class="date">2023.09 – 2027.06<br><small>{tr('(expected)','（预计）')}</small></span></div></section>
<section id="internships"><h2>{tr('Internships','实习经历')}</h2><ul class="internship-list">{''.join(internship(n) for n in D['internships'])}</ul></section>
</div></div></main></div>
{home_footer}
<dialog id="figure-dialog" aria-labelledby="figure-caption"><button class="close-figure" type="button" aria-label="Close figure">×</button><img id="figure-full" alt=""><p id="figure-caption"></p><p id="figure-status" role="status"></p><a id="figure-original" target="_blank" rel="noopener">{tr("Open full-size image","查看原尺寸图片")}</a><a id="demo-original" hidden target="_blank" rel="noopener">{tr("Open 720p video","打开 720p 视频")}</a></dialog>
<dialog id="wechat-dialog" aria-labelledby="wechat-title"><button id="wechat-close" type="button" aria-label="Close WeChat QR code">×</button><h2 id="wechat-title">{tr('Connect on WeChat','添加微信')}</h2><img src="assets/wechat-card.webp" loading="lazy" decoding="async" alt="Yongxue Xu's WeChat QR code" width="720" height="917"><p>{tr('Scan the QR code to add me on WeChat.','扫描二维码，添加我的微信。')}</p></dialog>
<script>{(ROOT/"homepage-layout-init.js").read_text()}</script></body></html>'''
(ROOT/'index.html').write_text(body)
from build_blog import render_blog
render_blog(ROOT, tr, THEME_INIT, THEME_BUTTON)
print('Rendered index.html with',len(D['papers']),'publications and',len(D['news']),'news entries.')

# Only the current homepage belongs in search results. The ignored archive
# directory is a separate site's local preview and must never be modified here.
for page in ROOT.rglob('*.html'):
 if page == ROOT/'index.html' or page.relative_to(ROOT).parts[0] in {'.git', 'academic-homepage'}:
  continue
 source = page.read_text()
 robots = '<meta name="robots" content="noindex, follow">'
 pattern = r'<meta\s+[^>]*name=[\"\']robots[\"\'][^>]*>'
 if re.search(pattern, source, flags=re.I):
  source = re.sub(pattern, robots, source, flags=re.I)
 else:
  source = re.sub(r'</head>', robots + '</head>', source, count=1, flags=re.I)
 page.write_text(source)
