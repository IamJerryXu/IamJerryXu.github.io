(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = (kind, group = 'hobby-control') => document.dispatchEvent(new CustomEvent('site:interaction-sound', { detail: { kind, group } }));
  const tracks = window.HOBBY_TRACKS;
  const audio = window.HobbyPlayback;
  let selected = 0, revision = 0, cuePending = false;
  const time = seconds => `${Math.floor((seconds || 0) / 60)}:${String(Math.floor((seconds || 0) % 60)).padStart(2, '0')}`;
  const useIcon = (node, name) => node.querySelector('use').setAttribute('href', '#' + name);
  const fillRange = range => range.style.setProperty('--progress', `${100 * Number(range.value) / Number(range.max)}%`);

  // Same short, self-restoring springs as Blog; labels and layout stay still.
  const activeSprings = new Set();
  let springFrame = 0, springTime = 0;
  function runSprings(now) {
    const dt = Math.min((now - (springTime || now - 16)) / 1000, .032);
    springTime = now;
    activeSprings.forEach(s => {
      s.v += ((s.target - s.x) * 380 - s.v * 18) * dt;
      s.x += s.v * dt;
      if (Math.abs(s.x - s.target) < .001 && Math.abs(s.v) < .001) { s.x = s.target; s.v = 0; activeSprings.delete(s); }
      if (s.draw) s.draw(s.x);
      else s.node.style.transform = `${s.base}scale(${s.x})`;
    });
    springFrame = activeSprings.size ? requestAnimationFrame(runSprings) : 0;
    if (!springFrame) springTime = 0;
  }
  function motionControl(button) {
    const node = button.querySelector('svg') || button;
    const s = {node, x: 1, v: 0, target: 1, base:node.classList.contains('previous-icon') ? 'rotate(180deg) ' : ''};
    let timer;
    function set(value) {
      s.target = value;
      if (reduced.matches) { s.x = 1; s.v = 0; node.style.transform = ''; activeSprings.delete(s); return; }
      activeSprings.add(s);
      if (!springFrame) springFrame = requestAnimationFrame(runSprings);
    }
    const release = () => {clearTimeout(timer); set(1);};
    button.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      set(1.12); clearTimeout(timer); timer = setTimeout(release, 150);
    });
    button.addEventListener('pointerdown', event => {if (event.button === 0) { clearTimeout(timer); set(.86); }});
    button.addEventListener('keydown', event => {if (['Enter', ' '].includes(event.key) && !event.repeat) set(.86);});
    button.addEventListener('keyup', release);
    button.addEventListener('pointerleave', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('blur', release);
    window.addEventListener('pointerup', release);
  }
  document.querySelectorAll('.icon-button,.play-button,.volume-button').forEach(motionControl);
  const playShapes = [
    [[8,5],[13,8.5],[13,15.5],[8,19]],
    [[13,8.5],[18,12],[18,12],[13,15.5]]
  ];
  const pauseShapes = [
    [[6,5],[10,5],[10,19],[6,19]],
    [[14,5],[18,5],[18,19],[14,19]]
  ];
  const playMorph = {x:0,v:0,target:0,draw: value => {
    $('play-toggle').querySelectorAll('.play-half').forEach((path, i) => {
      const points = playShapes[i].map((point,j) => point.map((n,k) => n+(pauseShapes[i][j][k]-n)*value));
      path.setAttribute('d', points.map((p,j)=>(j?'L':'M')+p.join(' ')).join('')+'Z');
    });
  }};
  function setPlayShape(playing) {
    const target=playing?1:0;
    if(playMorph.target===target)return;
    playMorph.target=target;
    if(reduced.matches){playMorph.x=target;playMorph.v=0;playMorph.draw(target);activeSprings.delete(playMorph);}
    else {activeSprings.add(playMorph);if(!springFrame)springFrame=requestAnimationFrame(runSprings);}
  }
  document.addEventListener('pointerdown', event => {
    const button = event.target.closest('button');
    if (event.button === 0 && button && !button.matches('#ping-stage,#sound-toggle,#theme-toggle,#playlist-toggle')) sound('down');
  });
  document.addEventListener('keydown',event=>{const button=event.target.closest('button');if(!event.repeat&&['Enter',' '].includes(event.key)&&button&&!button.matches('#ping-stage,#sound-toggle,#theme-toggle,#playlist-toggle'))sound('down');});
  window.addEventListener('pointercancel',()=>sound('stop'));
  window.addEventListener('blur',()=>sound('stop'));
  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button && !button.matches('#ping-stage,#sound-toggle,#theme-toggle,#playlist-toggle')) sound('on');
  });

  $('theme-toggle').addEventListener('click', () => {
    const dark = document.documentElement.dataset.theme !== 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('theme-toggle').setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    useIcon($('theme-toggle'), dark ? 'sun' : 'moon');
  });
  function reflectPlayback(playing) {
    $('turntable').classList.toggle('is-playing', playing);
    setPlayShape(playing);
    $('play-toggle').setAttribute('aria-pressed',String(playing));
    $('play-toggle').setAttribute('aria-label', audio.mode === 'full' ? 'Open full song on YouTube in a new tab' : (playing ? 'Pause song' : 'Play song'));
    $('record-toggle').setAttribute('aria-label', audio.mode === 'full' ? 'Open full song on YouTube in a new tab' : (playing ? 'Pause song' : 'Play song'));
    $('record-toggle').setAttribute('aria-pressed', String(playing));
    $('playing-label').textContent = playing ? 'Playing' : 'Paused';
    document.querySelector('.record-caption').textContent = playing ? 'Click to pause' : 'Click to play';
    $('playlist').querySelectorAll('.track').forEach((node, i) => {
      node.setAttribute('aria-current', String(i === selected));
      node.setAttribute('aria-label', `${i === selected && playing ? 'Pause' : 'Play'} ${tracks[i].title}`);
      useIcon(node, i === selected && playing ? 'pause' : 'play');
    });
  }
  function progress() {
    if ($('progress').dataset.dragging === 'true') return;
    const duration = Number.isFinite(audio.duration) ? audio.duration : (audio.mode === 'preview' ? (tracks[selected].previewDurationSeconds || 30) : 1);
    $('progress').max = duration;
    $('progress').value = audio.currentTime;
    $('elapsed').textContent = time(audio.currentTime);
    $('duration').textContent = audio.mode === 'full' && !Number.isFinite(audio.duration) ? '—:—' : time(duration);
    $('progress').setAttribute('aria-valuetext',`${time(audio.currentTime)} of ${time(duration)}`);
    fillRange($('progress'));
  }
  function cuePreview(){
    if(audio.mode !== 'preview' || !cuePending||!Number.isFinite(audio.duration)||audio.duration<=0)return;
    const start=Math.max(0,Math.min(tracks[selected].previewStartSeconds||0,audio.duration-.5));
    try{audio.currentTime=start;cuePending=false;}catch{ /* Retry once the media is seekable. */ }
  }
  function selectTrack(index) {
    revision++;
    audio.pause();
    selected = (index + tracks.length) % tracks.length;
    const track = tracks[selected];
    cuePending = true;
    audio.select(track);
    $('cover').src = track.artworkUrl;
    $('cover').alt = `${track.album} album cover`;
    $('record-art').src = track.artworkUrl;
    $('song-title').textContent = track.title;
    $('song-artist').textContent = `${track.artist} · ${track.album}`;
    $('full-track').href = audio.mode === 'full' ? track.fullSongUrl : track.trackViewUrl;
    $('full-track').textContent = audio.mode === 'full' ? 'Open song on YouTube ↗' : 'Full song on Apple Music';
    document.querySelector('.preview-badge').textContent = audio.mode === 'full' ? 'Full song ↗ YouTube' : 'Apple Music preview';
    $('audio-status').textContent = '';
    $('progress').disabled = true;
    progress();
    reflectPlayback(false);
  }
  async function play() {
    const request = ++revision;
    if(audio.ended||(Number.isFinite(audio.duration)&&audio.currentTime>=audio.duration-.05))cuePending=true;
    cuePreview();
    $('audio-status').textContent = audio.mode === 'full' ? '' : 'Loading preview…';
    try {
      await audio.play();
      if (request !== revision) return;
      // Playback state events, including blocked/error, own the status message.
    } catch (error) {
      if (request !== revision || error.name === 'AbortError') return;
      reflectPlayback(false);
      $('audio-status').textContent = audio.mode === 'full' ? 'Full-song playback is unavailable here. Try Previews or open the official song on YouTube.' : 'Preview unavailable. Try another song or open Apple Music.';
    }
  }
  function toggle() {
    if (!audio.paused) { revision++; audio.pause(); reflectPlayback(false); $('audio-status').textContent = ''; }
    else play();
  }
  tracks.forEach((track, index) => {
    const button = document.createElement('button');
    button.className = 'track';
    button.type = 'button';
    button.setAttribute('aria-label', `Play ${track.title}`);
    const img = document.createElement('img'); img.src = track.artworkUrl; img.alt = ''; img.loading = 'lazy';
    const text = document.createElement('span'); text.className = 'track-text'; text.textContent = track.title;
    const subtitle = document.createElement('small'); subtitle.textContent = [track.originalTitle !== track.title ? track.originalTitle : '', track.artist].filter(Boolean).join(' · '); text.append(subtitle);
    button.append(img, text);
    button.insertAdjacentHTML('beforeend', '<svg class="track-icon" aria-hidden="true"><use href="#play"/></svg>');
    button.addEventListener('click', () => {if (selected === index) toggle(); else {selectTrack(index); play();}});
    $('playlist').append(button);
  });
  $('play-toggle').addEventListener('click', toggle);
  $('record-toggle').addEventListener('click', toggle);
  $('previous').addEventListener('click', () => {const playing = !audio.paused; selectTrack(selected - 1); if (playing) play();});
  $('next-track').addEventListener('click', () => {const playing = !audio.paused; selectTrack(selected + 1); if (playing) play();});
  $('progress').addEventListener('input', () => {if (Number.isFinite(audio.duration)) {audio.currentTime = Number($('progress').value); $('elapsed').textContent=time(audio.currentTime);fillRange($('progress'));}});
  $('volume').addEventListener('input', () => {audio.volume = Number($('volume').value); fillRange($('volume'));});
  audio.volume = .65;
  audio.addEventListener('playing', () => {reflectPlayback(true); $('audio-status').textContent = '';});
  audio.addEventListener('pause', () => reflectPlayback(false));
  audio.addEventListener('ended', () => {
    reflectPlayback(false);
    if ($('auto-next').checked) { selectTrack(selected + 1); play(); }
    else $('audio-status').textContent = audio.mode === 'full' ? 'Song ended.' : 'Preview ended.';
  });
  audio.addEventListener('externalopen', () => { $('audio-status').textContent = 'Opened on YouTube. Playback controls are in the new tab.'; });
  audio.addEventListener('timeupdate', progress);
  audio.addEventListener('loadedmetadata', () => {cuePreview();$('progress').disabled = false; progress();});
  audio.addEventListener('canplay',cuePreview);
  let playbackFrame = 0;
  function smoothProgress(){playbackFrame=0;progress();if(!audio.paused&&!document.hidden)playbackFrame=requestAnimationFrame(smoothProgress);}
  audio.addEventListener('playing',()=>{if(!playbackFrame)playbackFrame=requestAnimationFrame(smoothProgress);});
  audio.addEventListener('pause',()=>{cancelAnimationFrame(playbackFrame);playbackFrame=0;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(playbackFrame);playbackFrame=0;}else if(!audio.paused&&!playbackFrame)playbackFrame=requestAnimationFrame(smoothProgress);});
  audio.addEventListener('error', () => {reflectPlayback(false); $('audio-status').textContent = audio.mode === 'full' ? 'Full-song playback is unavailable here. Try Previews or open the official song on YouTube.' : 'Preview unavailable. Try another song or open Apple Music.';});
  $('playlist-toggle').addEventListener('click', () => {
    const open = $('playlist-toggle').getAttribute('aria-expanded') !== 'true';
    $('playlist-toggle').setAttribute('aria-expanded', String(open));
    $('playlist-toggle').setAttribute('aria-label', open ? 'Close playlist' : 'Open playlist');
    $('playlist-panel').inert = !open;
    $('playlist-panel').classList.toggle('is-open', open);
    $('playlist').querySelectorAll('.track').forEach((node,i)=>{
      node.getAnimations().forEach(animation=>animation.cancel());
      if(open&&!reduced.matches)node.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:400,delay:100+i*60,fill:'backwards',easing:'cubic-bezier(.2,.8,.2,1)'});
    });
    sound(open ? 'open' : 'close', 'hobby-panel');
  });
  try { $('auto-next').checked = localStorage.getItem('hobby-auto-next') !== 'false'; } catch {}
  function updateFullAction() { $('full-song-action').textContent = $('auto-next').checked ? 'Play full playlist ↗' : 'Play full song ↗'; }
  updateFullAction();
  $('auto-next').addEventListener('change', () => { updateFullAction(); try { localStorage.setItem('hobby-auto-next', String($('auto-next').checked)); } catch {} });
  document.querySelectorAll('[data-playback-mode]').forEach(button => button.addEventListener('click', () => audio.setMode(button.dataset.playbackMode)));
  audio.addEventListener('modechange', () => {
    document.querySelectorAll('[data-playback-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.playbackMode === audio.mode)));
    $('full-song-panel').hidden = audio.mode !== 'full';
    $('turntable').classList.toggle('full-mode', audio.mode === 'full');
    $('volume-toggle').disabled = audio.mode === 'full';
    $('volume').disabled = audio.mode === 'full';
    $('music-source-credit').textContent = audio.mode === 'full' ? 'Official videos on YouTube' : 'Previews by Apple Music';
    selectTrack(selected);
  });
  $('turntable').classList.add('full-mode');
  $('volume-toggle').disabled = true; $('volume').disabled = true;
  selectTrack(tracks.findIndex(track => track.id === '905206479'));

  window.addEventListener('pagehide', () => {
    revision++; audio.pause(); reflectPlayback(false);
    cancelAnimationFrame(springFrame); springFrame = 0; springTime = 0;
  });
  window.addEventListener('pageshow', () => {
    if (activeSprings.size && !springFrame) springFrame = requestAnimationFrame(runSprings);
  });
  reduced.addEventListener('change', () => {if (reduced.matches) {activeSprings.forEach(s=>{s.x=s.draw?s.target:1;s.v=0;if(s.draw)s.draw(s.x);else{s.target=1;s.node.style.transform='';}});activeSprings.clear();}});
})();
