/* Contact sounds only: no menu pops, score jingles, or sound on a missed swing. */
(() => {
  const base = new URL('../assets/sounds/table-tennis/', document.currentScript.src);
  const active = new Set(), states = new WeakMap();
  const clamp = (n, a, b) => Math.max(a, Math.min(b, Number.isFinite(n) ? n : a));
  let bytes;
  function assets() {
    return bytes ||= Promise.all(['paddle.wav', 'table.wav'].map(async name => {
      try { const response = await fetch(new URL(name, base)); return response.ok ? await response.arrayBuffer() : null; }
      catch { return null; }
    }));
  }
  function prepare(context) {
    if (!context || states.has(context)) return;
    const state = {samples: [], noise: context.createBuffer(1, context.sampleRate * .25, context.sampleRate)};
    const data = state.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    states.set(context, state);
    assets().then(parts => Promise.all(parts.map(async part => {
      try { return part && await context.decodeAudioData(part.slice(0)); } catch { return null; }
    }))).then(samples => { state.samples = samples; });
  }
  function stop() {
    for (const voice of active) { try { voice.stop(); } catch {} }
    active.clear();
  }
  function play(context, detail) {
    if (!context || context.state !== 'running') return;
    if (!['paddle', 'table', 'net'].includes(detail.kind)) return;
    prepare(context);
    const state = states.get(context), now = context.currentTime;
    const power = clamp(detail.speed / 8, .2, 1.2);
    const brush = clamp(detail.brush, 0, 1);
    const far = detail.side === 'opponent';
    const bus = context.createGain();
    bus.gain.value = (far ? .62 : .9) * (.45 + power * .5);
    const pan = context.createStereoPanner();
    pan.pan.value = clamp(detail.x / .76, -1, 1) * .55;
    bus.connect(pan); pan.connect(context.destination);
    let remaining = 0;
    function start(source, tail, nodes = []) {
      remaining++; active.add(source);
      source.onended = () => {
        active.delete(source); source.disconnect(); nodes.forEach(n => n.disconnect());
        if (--remaining === 0) { bus.disconnect(); pan.disconnect(); }
      };
      source.start(now); source.stop(now + tail);
    }
    function noise(duration, gain, frequency, highpass = false) {
      const source = context.createBufferSource(); source.buffer = state.noise;
      const filter = context.createBiquadFilter(); filter.type = highpass ? 'highpass' : 'bandpass'; filter.frequency.value = frequency; filter.Q.value = .7;
      const envelope = context.createGain(); envelope.gain.setValueAtTime(.0001, now);
      envelope.gain.exponentialRampToValueAtTime(Math.max(.0002, gain), now + .002);
      envelope.gain.exponentialRampToValueAtTime(.0001, now + duration);
      source.connect(filter); filter.connect(envelope); envelope.connect(bus);
      start(source, duration + .006, [filter, envelope]);
    }
    if (detail.kind === 'net') { noise(.055, .12, 1400); return; }
    const paddle = detail.kind === 'paddle';
    const sample = state.samples[paddle ? 0 : 1];
    if (sample) {
      const source = context.createBufferSource(); source.buffer = sample;
      source.playbackRate.value = (paddle ? .97 : 1.01) + (Math.random() - .5) * .07 + power * .025;
      const gain = context.createGain(); gain.gain.value = paddle ? .85 : .7;
      source.connect(gain); gain.connect(bus);
      start(source, sample.duration / source.playbackRate.value + .01, [gain]);
    } else {
      // A brief hollow contact fallback while the small recordings are loading.
      noise(paddle ? .022 : .014, .45, paddle ? 2600 : 3900);
      [paddle ? 1150 : 1750, paddle ? 2350 : 3400].forEach((frequency, i) => {
        const source = context.createOscillator(), envelope = context.createGain();
        source.frequency.value = frequency * (1 + (Math.random() - .5) * .045);
        envelope.gain.setValueAtTime(i ? .045 : .075, now);
        envelope.gain.exponentialRampToValueAtTime(.0001, now + (paddle ? .032 : .019));
        source.connect(envelope); envelope.connect(bus); start(source, .04, [envelope]);
      });
    }
    // Tangential brushing adds a short rubber hiss, proportional to this stroke's
    // brush, not the incoming ball's spin. Flat impacts have no friction layer.
    if (paddle && brush > .08) noise(.018 + brush * .052, .04 + brush * .21, 2100 + brush * 2400, true);
  }
  window.TableTennisAudio = {prepare, play, stop};
  assets();
})();
