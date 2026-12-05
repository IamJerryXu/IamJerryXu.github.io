/* Official full songs open on YouTube; previews play locally and are labelled. */
(() => {
  const native = document.getElementById('audio');
  class Playback extends EventTarget {
    constructor() {
      super();
      this.mode = 'preview'; this.track = null;
      for (const type of ['playing', 'pause', 'ended', 'timeupdate', 'loadedmetadata', 'canplay', 'error', 'volumechange']) {
        native.addEventListener(type, () => { if (this.mode === 'preview') this.emit(type); });
      }
      document.getElementById('full-song-start')?.addEventListener('click', () => document.getElementById('play-toggle').click());
    }
    emit(type, detail) { this.dispatchEvent(new CustomEvent(type, {detail})); }
    get paused() { return this.mode === 'preview' ? native.paused : true; }
    get ended() { return this.mode === 'preview' ? native.ended : false; }
    get duration() { return this.mode === 'preview' ? native.duration : NaN; }
    get currentTime() { return this.mode === 'preview' ? native.currentTime : 0; }
    set currentTime(value) { if (this.mode === 'preview') native.currentTime = value; }
    get volume() { return native.volume; }
    set volume(value) { native.volume = value; this.emit('volumechange'); }
    get muted() { return native.muted; }
    set muted(value) { native.muted = value; this.emit('volumechange'); }
    // A temporary official playlist starts at the selected song, then wraps once.
    // YouTube owns full-song playback and its controls; this page does not pretend
    // to know whether the separate tab is playing or allow fake seek/pause actions.
    get fullSongUrl() {
      if (!this.track) return '';
      if (!document.getElementById('auto-next')?.checked) return this.track.fullSongUrl;
      const tracks = window.HOBBY_TRACKS;
      const index = tracks.findIndex(track => track.youtubeId === this.track.youtubeId);
      if (index < 0) return this.track.fullSongUrl;
      const ids = [...tracks.slice(index), ...tracks.slice(0, index)].map(track => track.youtubeId);
      return 'https://www.youtube.com/watch_videos?video_ids=' + ids.map(encodeURIComponent).join(',');
    }
    select(track) {
      this.pause(); this.track = track;
      if (this.mode === 'preview') native.src = track.previewUrl;
      else { native.removeAttribute('src'); native.load(); }
      const poster = document.getElementById('full-song-poster');
      if (poster) poster.src = track.artworkUrl;
      document.getElementById('full-song-start')?.setAttribute('aria-label', 'Open full song on YouTube: ' + track.title);
      this.emit('timeupdate');
    }
    setMode(mode) {
      if (!['full', 'preview'].includes(mode) || mode === this.mode) return;
      this.pause(); this.mode = mode; this.emit('modechange');
    }
    play() {
      if (this.mode === 'preview') return native.play();
      if (!this.track) return Promise.reject(new Error('Choose a song first.'));
      native.pause();
      const url = this.fullSongUrl;
      // Must run synchronously in the click handler so browsers permit the tab.
      window.open(url, '_blank', 'noopener,noreferrer');
      this.emit('externalopen', {url, autoNext: Boolean(document.getElementById('auto-next')?.checked)});
      return Promise.resolve();
    }
    pause() { native.pause(); this.emit('pause'); }
  }
  window.HobbyPlayback = new Playback();
})();
