/* Verify official playlist hand-off and local preview behavior, without network. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../playback.js'), 'utf8');
const tracks = ['a', 'b', 'c'].map(id => ({youtubeId: id, title: id, previewUrl: `preview-${id}`, artworkUrl: `cover-${id}`, fullSongUrl: `https://www.youtube.com/watch?v=${id}`}));
function fixture() {
  class Node extends EventTarget {
    constructor() { super(); this.paused = true; this.volume = .65; this.muted = false; this.currentTime = 0; this.duration = 30; this.ended = false; }
    setAttribute(k, v) { this[k] = v; }
    removeAttribute(k) { delete this[k]; }
    pause() { this.paused = true; }
    play() { this.paused = false; this.dispatchEvent(new Event('playing')); return Promise.resolve(); }
    load() {}
  }
  const nodes = Object.fromEntries(['audio', 'full-song-start', 'full-song-poster', 'play-toggle', 'auto-next'].map(id => [id, new Node()]));
  nodes['auto-next'].checked = true;
  const opened = [];
  const window = {HOBBY_TRACKS: tracks, open(...args) {opened.push(args);}};
  vm.runInNewContext(source, {window, encodeURIComponent, EventTarget, Event, CustomEvent: class extends Event {constructor(type, {detail} = {}) {super(type); this.detail = detail;}}, document: {getElementById: id => nodes[id]}});
  return {audio: window.HobbyPlayback, native: nodes.audio, nodes, opened};
}
(async () => {
  {
    const f = fixture(); assert.equal(f.audio.mode, 'preview'); assert.equal(f.audio.paused, true); f.audio.setMode('full'); f.audio.select(tracks[1]);
    assert.equal(f.audio.mode, 'full'); assert.equal(f.opened.length, 0, 'entry and selection must remain silent');
    assert.equal(f.audio.paused, true); assert.ok(Number.isNaN(f.audio.duration)); assert.equal(f.audio.currentTime, 0);
    let detail; f.audio.addEventListener('externalopen', event => detail = event.detail);
    const promise = f.audio.play();
    assert.equal(f.opened.length, 1, 'open must occur synchronously to preserve user activation');
    await promise;
    const url = new URL(f.opened[0][0]);
    assert.equal(url.pathname, '/watch_videos'); assert.equal(url.searchParams.get('video_ids'), 'b,c,a');
    assert.deepEqual(f.opened[0].slice(1), ['_blank', 'noopener,noreferrer']);
    assert.equal(detail.autoNext, true); assert.equal(detail.url, url.href);
    assert.equal(f.audio.paused, true, 'separate tab playback cannot be reported as locally playing');
  }
  {
    const f = fixture(); f.audio.setMode('full'); f.nodes['auto-next'].checked = false; f.audio.select(tracks[2]); await f.audio.play();
    assert.equal(f.opened[0][0], tracks[2].fullSongUrl, 'auto-next off opens the individual official song');
    f.nodes['auto-next'].checked = true;
    assert.equal(new URL(f.audio.fullSongUrl).searchParams.get('video_ids'), 'c,a,b', 'URL reflects checkbox immediately');
  }
  {
    const f = fixture(); let modes = 0, playing = 0;
    f.audio.addEventListener('modechange', () => modes++); f.audio.addEventListener('playing', () => playing++);
    f.audio.setMode('preview'); f.audio.select(tracks[0]); await f.audio.play();
    assert.equal(f.native.src, 'preview-a'); assert.equal(f.audio.paused, false); assert.equal(playing, 1);
    assert.equal(f.opened.length, 0); f.audio.currentTime = 12; assert.equal(f.audio.currentTime, 12);
    f.audio.pause(); assert.equal(f.native.paused, true);
    await f.audio.play(); f.audio.setMode('full'); f.audio.select(tracks[0]);
    assert.equal(f.native.paused, true); assert.equal(f.native.src, undefined); assert.equal(modes, 1);
    f.native.dispatchEvent(new Event('playing')); assert.equal(playing, 2, 'late native playback events ignored in full mode');
    f.audio.setMode('other'); assert.equal(f.audio.mode, 'full');
  }
  {
    const f = fixture(); f.audio.select(tracks[0]); f.audio.volume = .4; f.audio.muted = true;
    f.audio.setMode('preview'); assert.equal(f.audio.volume, .4); assert.equal(f.audio.muted, true);
    await f.audio.play(); f.audio.pause(); assert.equal(f.audio.paused, true);
  }
  console.log('Playback hand-off and preview: 4 scenarios passed.');
})().catch(error => {console.error(error); process.exitCode = 1;});
