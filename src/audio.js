// 潮汐小岛 · Original miniature scores and synthesized foley, all local.
window.Sound = (() => {
  'use strict';
  let ctx, output, noise, keys, lead, music, timer, next, tick;
  let enabled = true, unlocked = false, theme = 'home';
  const played = Object.create(null);
  const pitch = note => 440 * 2 ** ((note - 69) / 12);

  // Each row is one bar: bass, three-note broken chord, then four melody
  // slots. Zero means rest. The second pass leaves more space between phrases.
  const scores = {
    lab: { bpm: 72, bars: [
      [35,54,59,62, 0,0,78,0], [35,54,57,62, 0,73,0,0],
      [31,50,57,62, 0,0,74,71], [33,52,59,61, 0,0,0,0]
    ]},
    home: { bpm: 82, bars: [
      [38,57,64,66,  0,69,74,76], [43,59,62,66, 78, 0,74,71],
      [47,57,62,66, 69, 0,66, 0], [45,57,61,64, 64, 0, 0, 0],
      [43,59,62,69,  0,71,74,78], [42,57,62,66, 76, 0,69, 0],
      [40,55,59,66, 67,69,71, 0], [45,57,62,64, 69, 0, 0, 0]
    ]},
    snow: { bpm: 94, bars: [
      [40,59,64,67,  0, 0,76,71], [36,55,59,64, 74, 0, 0, 0],
      [43,59,62,66,  0, 0,69,71], [38,57,62,64, 66, 0, 0, 0],
      [40,59,64,67,  0,67,71,78], [36,55,59,64, 76, 0,74, 0],
      [45,57,60,64,  0,72, 0,69], [47,57,62,66, 71, 0, 0, 0]
    ]},
    forest: { bpm: 90, bars: [
      [45,57,60,64, 69, 0,72,76], [41,57,60,64,  0, 0,72, 0],
      [38,57,62,65, 69, 0,74, 0], [43,55,59,62, 71, 0, 0, 0],
      [36,55,60,64,  0,67,72,74], [40,55,59,62, 76, 0, 0,71],
      [41,57,60,64, 69, 0,67, 0], [43,57,62,67,  0, 0, 0, 0]
    ]}
  };
  function voice(bus, source, at, length, volume, attack) {
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(volume, at + attack);
    amp.gain.exponentialRampToValueAtTime(.0001, at + length);
    amp.gain.linearRampToValueAtTime(0, at + length + .01);
    source.connect(amp);
    amp.connect(bus);
  }
  function note(bus, at, hz, length, volume, waveform = 'sine', end = hz, attack = .006) {
    const osc = ctx.createOscillator();
    if (typeof waveform === 'string') osc.type = waveform;
    else osc.setPeriodicWave(waveform);
    osc.frequency.setValueAtTime(hz, at);
    if (end !== hz) osc.frequency.exponentialRampToValueAtTime(end, at + length);
    voice(bus, osc, at, length, volume, attack);
    osc.start(at);
    osc.stop(at + length + .015);
  }
  function brush(at, hz, end, length, volume, bus = output) {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.Q.value = .82;
    filter.frequency.setValueAtTime(hz, at);
    filter.frequency.exponentialRampToValueAtTime(end, at + length);
    source.connect(filter);
    voice(bus, filter, at, length, volume, .007);
    source.start(at, Math.random() * .3);
    source.stop(at + length + .015);
  }
  function score(t, i) {
    const song = scores[theme], beat = 60 / song.bpm, step = i % 8;
    const bar = song.bars[(i >> 3) % song.bars.length], reprise = i % 128 >= 64;
    if (step === 0) {
      note(music,t,pitch(bar[0]),beat*3.9,.058,keys, pitch(bar[0]),.065);
      if (theme !== 'home') note(music,t,105,.26,.048,'sine',54);
    }
    if (theme !== 'home' && step === 4) {
      note(music,t,pitch(bar[0]+12),beat*1.4,.023,keys);
      brush(t,1300,530,.19,.031,music);
    }
    const arp = (reprise ? [0,0,2,0,0,3,0,1] : [0,1,0,2,0,0,3,0])[step];
    if (arp) note(music,t,pitch(bar[arp]),beat*2.35,.026,keys, pitch(bar[arp]),.018);
    const n = bar[4 + (step >> 1)];
    if (!(step%2) && n && (!reprise || step===0 || step===6)) {
      const hz = pitch(reprise ? n-12 : n);
      note(music,t,hz,beat*2.4,.033,lead,hz,.026);
      note(music,t+beat*.72,hz,.69,.007,'sine',hz,.018);
    }
  }
  // AudioContext time is independent of display FPS. Keep only a small
  // look-ahead queued, so pausing or switching maps cannot replay a backlog.
  function schedule() {
    if (!music || !enabled || document.hidden || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (next < now) next = now + .025;
    while (next < now + .18) {
      score(next, tick++);
      next += 30 / scores[theme].bpm;
    }
  }
  function stopScore() {
    clearInterval(timer);
    if (!music) return;
    const old = music;
    old.gain.setTargetAtTime(0, ctx.currentTime, .06);
    setTimeout(() => old.disconnect(), 480);
    music = null;
  }
  function startScore() {
    if (music || !ctx || !enabled || document.hidden) return;
    music = ctx.createGain();
    music.connect(output);
    tick = 0;
    next = ctx.currentTime + .14;
    timer = setInterval(schedule, 90);
    schedule();
  }
  function create() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    ctx = new Audio();
    const master = ctx.createDynamicsCompressor();
    master.threshold.value = -17;
    master.ratio.value = 3;
    output = ctx.createGain();
    output.gain.value = .64;
    output.connect(master);
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
    const pcm = noise.getChannelData(0);
    for (let i=0;i<pcm.length;i++) pcm[i] = 2*Math.random()-1;
    const wave = harmonics => ctx.createPeriodicWave(new Float32Array(harmonics.length),new Float32Array(harmonics));
    keys = wave([0,1,.21,.115,.01,.027]);
    lead = wave([0,1,.075,.102,0,.035,0,.012]);
  }
  function sync() {
    if (!unlocked) return;
    if (!enabled || document.hidden) {
      stopScore();
      if (ctx) {
        output.gain.setTargetAtTime(0,ctx.currentTime,.008);
        ctx.suspend().catch(()=>{});
      }
      return;
    }
    if (!ctx) {
      try { create(); } catch { ctx = null; }
    }
    if (!ctx) return;
    output.gain.setTargetAtTime(.64,ctx.currentTime,.024);
    ctx.resume().catch(()=>{});
    startScore();
  }
  function unlock() {
    if (unlocked && (!enabled || ctx?.state === 'running')) return;
    unlocked = true;
    sync();
  }
  function set(on) {
    if (enabled === !!on) return;
    enabled = !!on;
    sync();
  }
  function scene(id) {
    if (id === theme || !Object.hasOwn(scores,id)) return;
    theme = id;
    stopScore();
    startScore();
  }
  window.document?.addEventListener?.('visibilitychange', sync);

  function play(id) {
    if (!ctx || !enabled || document.hidden || ctx.state !== 'running') return;
    const t = ctx.currentTime + .003;
    if (t - played[id] < .048) return;
    played[id] = t;
    const blip = (hz, end, length, volume=.095, delay=0, wave=keys) =>
      note(output,t+delay,hz,length,volume,wave,end);
    const tune = (notes, gap=.078, length=.32, volume=.092) =>
      notes.forEach((n,i)=>note(output,t+i*gap,pitch(n),length,volume,lead));
    const hiss = (hz,end,len,volume,delay=0) => brush(t+delay,hz,end,len,volume);
    switch (id) {
      case 'click': blip(760,580,.074,.07); break;
      case 'open': tune([69,76],.055,.16,.073); break;
      case 'loot': tune([78,81,86],.055,.31,.08); break;
      case 'dig': hiss(1200,150,.26,.24); blip(165,75,.17,.125); break;
      case 'build': blip(244,94,.13,.14); blip(370,142,.16,.12,.12); hiss(800,230,.16,.18,.11); break;
      case 'plant': blip(242,520,.14); hiss(1700,350,.14,.1); break;
      case 'water': hiss(1900,820,.45,.12); blip(426,734,.14,.066,.06); blip(613,986,.11,.046,.19); break;
      case 'harvest': hiss(630,1300,.22,.12); tune([66,69,74],.058,.25); break;
      case 'heal': tune([62,69,74,78],.087,.47,.075); break;
      case 'lift': blip(204,430,.14,.066); blip(388,540,.15,.047,.084); break;
      case 'chop': blip(167,82,.12,.195); hiss(1900,480,.18,.21); break;
      case 'break': hiss(1460,240,.24,.24); blip(264,74,.17,.13); hiss(740,215,.15,.12,.1); break;
      case 'jump': blip(156,367,.12,.045); hiss(490,1500,.1,.05); break;
      case 'land': hiss(450,170,.105,.073); blip(125,66,.075,.035); break;
      case 'dash': hiss(450,2600,.26,.18); break;
      case 'door': blip(148,66,.26,.14); blip(739,635,.12,.08,.14); hiss(1230,225,.34,.18); break;
      case 'rescue': tune([69,74,78,81,78],.104,.48); break;
      case 'depart': hiss(380,1030,.58,.16); tune([57,62,69,74],.156,.62,.1); break;
      case 'success': tune([62,66,69,74,76,78,81,86],.106,.63,.087); blip(147,147,.92,.1,.53); break;
      case 'fail': tune([67,64,59,52],.21,.74,.1); break;
      case 'craft': blip(328,225,.12,.11); tune([76,83],.115,.38,.082); break;
      case 'friend': tune([71,74,69],.088,.34,.08); break;
      case 'punch': hiss(900,180,.12,.12); blip(170,65,.09,.06,.06); break;
      case 'slash': hiss(2200,280,.24,.21); blip(375,113,.13,.063); break;
      case 'cleave': hiss(3200,160,.28,.23); blip(510,86,.17,.09,.07); break;
      case 'spin': hiss(940,3400,.21,.18); hiss(2700,225,.29,.22,.16); blip(285,78,.31,.085,.09); break;
      case 'shot': hiss(2380,180,.18,.36); blip(188,55,.23,.17); break;
      case 'bow': blip(364,160,.23,.12,0,'triangle'); hiss(820,1750,.16,.12); break;
      case 'hit': blip(215,68,.135,.155); hiss(1660,375,.125,.21); break;
      case 'hurt': blip(235,67,.34,.16,0,'triangle'); blip(140,50,.23,.13,.056); break;
      case 'break': hiss(2400,170,.43,.26); blip(290,56,.36,.12); tune([78,71,57],.069,.21,.061); break;
      case 'alarm': tune([74,74],.138,.18,.071); break;
      case 'zap': blip(816,166,.27,.087,0,'triangle'); break;
      case 'cast': blip(320,1060,.2,.085,0,'sine');tune([72,79],.05,.19,.035);break;
    }
  }
  return {unlock, play, set, scene};
})();
