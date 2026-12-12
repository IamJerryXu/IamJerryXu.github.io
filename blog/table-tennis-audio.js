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
  // Bake a few quiet, damped early reflections into each mono clip once.
  // This keeps the transient dry and lets mute stop the whole tail immediately.
  function room(context, clip) {
    if (!clip?.length) return clip;
    const rate = clip.sampleRate, dry = clip.getChannelData(0);
    const result = context.createBuffer(1, dry.length + Math.ceil(rate * .074), rate);
    const out = result.getChannelData(0);
    out.set(dry);
    for (const [delay, level] of [[.013,.09],[.027,-.055],[.044,.038],[.071,.021]]) {
      const offset = Math.round(delay * rate);
      let low = 0;
      for (let i=0; i<dry.length; i++) {
        low += .38 * (dry[i] - low);
        out[i+offset] += low * level;
      }
    }
    return result;
  }
  function prepare(context) {
    if (!context || states.has(context)) return;
    const state = {samples: [], noise: context.createBuffer(1, context.sampleRate * .25, context.sampleRate)};
    const data = state.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    states.set(context, state);
    assets().then(parts => Promise.all(parts.map(async part => {
      try { return part && await context.decodeAudioData(part.slice(0)); } catch { return null; }
    }))).then(samples => { state.samples = samples.map(clip => room(context, clip)); });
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
    const paddle = detail.kind === 'paddle', table = detail.kind === 'table';
    // Bounce speed is the normal component only, much lower than racket speed.
    const power = clamp(detail.speed / (table ? 3.8 : 8), .12, 1.15);
    const x = Number.isFinite(detail.x) ? detail.x : 0;
    const depth = Number.isFinite(detail.y) ? clamp((2.88 - detail.y) / 3.02, 0, 1) : Number(detail.side === 'opponent');
    const edge = paddle ? clamp(detail.edge, 0, 1) : clamp((Math.abs(x) - .55) / .21, 0, 1);
    const brush = clamp(detail.brush, 0, 1);
    const push = detail.stroke === 'short-push' || detail.stroke === 'long-push';
    const cut = detail.cut || detail.stroke === 'chop' || detail.stroke === 'side-chop';
    const bus = context.createGain();
    bus.gain.value = (.94 - depth * .29) * (.24 + power * .64) * (detail.stroke === 'short-push' ? .72 : 1);
    const pan = context.createStereoPanner();
    pan.pan.value = clamp(x / .76, -1, 1) * (.69 - depth * .24);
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
      source.playbackRate.value = .95 + Math.random() * .1;
      start(source, duration + .006, [filter, envelope]);
    }
    if (detail.kind === 'net') {
      // Near the posts the taut mesh has a shorter, brighter response.
      noise(.105 - edge * .046, .16 + power * .13, 830 + power * 590 + edge * 1240);
      return;
    }
    const sample = state.samples[paddle ? 0 : 1];
    if (sample) {
      const source = context.createBufferSource(); source.buffer = sample;
      const tone = paddle ? .94 + .105 * power + edge * .08 - brush * .045 : .95 + .085 * power + edge * .09;
      source.playbackRate.value = tone + (Math.random() - .5) * .035;
      const body = context.createBiquadFilter();
      body.type = 'peaking';
      body.frequency.value = paddle ? 980 + 720 * edge : 610 + 360 * edge;
      body.Q.value = 1.3;
      body.gain.value = paddle ? 2.6 - brush * 3.8 - edge : 2.2 - edge * 3;
      const air = context.createBiquadFilter();
      air.type = 'lowpass';
      air.Q.value = .55;
      air.frequency.value = (paddle ? 10800 - 3900 * brush : 6500) * (1 - depth * .36);
      const gain = context.createGain();
      gain.gain.value = paddle ? .91 - brush * .19 : .79;
      source.connect(body); body.connect(air); air.connect(gain); gain.connect(bus);
      start(source, sample.duration / source.playbackRate.value + .01, [body, air, gain]);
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
    if (paddle && brush > .08) {
      const flick = detail.stroke === 'banana-flick';
      const tail = push ? .044 : detail.stroke === 'side-chop' ? .106 : cut ? .089 : flick ? .034 : .055;
      const tone = push ? 2200 : detail.stroke === 'side-chop' ? 2750 : cut ? 1700 : flick ? 3700 : 2500;
      noise(.019 + brush * tail, .032 + brush * .19, tone + brush * 1450, true);
    }
  }
  window.TableTennisAudio = {prepare, play, stop};
  assets();
})();
