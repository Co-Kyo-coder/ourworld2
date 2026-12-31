// 潮汐小岛 · Original miniature scores and synthesized foley, all local.
window.Sound = (() => {
  'use strict';
  let ctx, output, lowpass, noise, keys, lead, mallet, drum, brass, music, effects;
  let timer, next, tick, sleepTimer, musicLevel = 1, effectsLevel = 1;
  let enabled = true, unlocked = false, theme = 'home';
  const played = new Map();
  const intervals = new Map(Object.entries({
    click:.07, loot:.1, terraform:.09, alarm:.24, wreckLight:.11, wreckHeavy:.15,
    ring:.8, liner:5.9, surf:.6, tideRumble:1.4, tideBreak:1.4, royalCrown:1.2,
    casinoWin:.65, casinoJackpot:1.2
  }));
  const impacts = new Set(['meleeHit','heavyHit','punchHit','rangedHit','magicHit','killHit']);
  let lastImpact = -Infinity;
  const pitch = note => 440 * 2 ** ((note - 69) / 12);
  let opponent,secondPhase=false;
  const battles={
    quixote:{bpm:88,bars:[[33,40,48,55],[33,40,50,53],[29,36,48,52],[28,35,47,51]]},
    seven:{bpm:102,bars:[[38,45,65,69],[34,41,62,72],[36,43,64,67],[33,40,61,69]]},
    frostEye:{bpm:96,bars:[[35,54,71,78],[31,50,69,76],[33,52,67,74],[30,49,66,73]]},
    warden:{bpm:84,bars:[[33,40,45,48],[33,40,46,52],[29,36,41,48],[28,35,40,47]]},
    goldLord:{bpm:104,bars:[[38,45,53,62],[34,41,50,58],[36,43,52,60],[33,40,49,57]]}
  };
  function battleScore(t,i,song){
    const b=60/song.bpm,s=i%8,[root,fifth,third,top]=song.bars[(i>>3)%4];
    if(!s)note(music,t,pitch(root),b*4,.089,keys,pitch(root),.04);
    if(opponent==='quixote'){
      if(s%2===0||secondPhase&&s===7)note(music,t,94,.27,.096,drum,39);
      note(music,t,pitch([root,fifth,third,fifth,top,third,fifth,third][s]),b*.91,.053,mallet);
      if(!s||s===4)brush(t,170,740,.73,.052,music,.38)
    }else if(opponent==='seven'){
      if(!s||s===3||s===5||secondPhase&&s===7)note(music,t,102,.21,.086,drum,46);
      note(music,t,pitch([root+12,fifth,third,top,third,fifth,top,third][s]),b*.83,.046,keys);
      if(!s||s===4)brush(t,750,2150,.62,.043,music,.26)
    }else if(opponent==='frostEye'){
      if(!s)brush(t,530,1640,1.1,.057,music,.38);
      const n=[third,0,top,0,fifth,third,0,top][s];
      if(n)note(music,t,pitch(n),b*2,.035,mallet);
      if(secondPhase&&s%2)note(music,t,pitch(root+12),b*.64,.046,keys)
    }else if(opponent==='warden'){
      if(!s||s===3||s===6||secondPhase&&s===5){
        note(music,t,116,.29,.087,drum,48);
        note(music,t,pitch(s===6?fifth:third),.23,.049,keys)
      }
      if(s===4||secondPhase&&s%2)brush(t,1560,410,.14,.078,music)
    }else{
      if(!s||s===4)for(const n of [fifth,third,top])
        note(music,t,pitch(n),b*2,.032,lead,pitch(n),.052);
      if(s===2||s===7)note(music,t,pitch(top+12),b*2,.034,mallet);
      if(secondPhase)note(music,t,pitch(s%2?fifth:root),b*.72,.062,keys)
    }
  }

  // Each row is one bar: bass, three-note broken chord, then four melody
  // slots. Zero means rest. The second pass leaves more space between phrases.
  const scores = {
    tide: { bpm: 78, bars: [
      [33,45,52,58, 0,0,76,0], [29,41,48,55, 0,0,0,0],
      [28,40,47,53, 74,0,0,0], [26,38,45,52, 0,69,0,0]
    ]},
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
  function note(bus, at, hz, length, volume, waveform = 'sine', end = hz, attack = .006, sweep = length) {
    const osc = ctx.createOscillator();
    if (typeof waveform === 'string') osc.type = waveform;
    else osc.setPeriodicWave(waveform);
    osc.frequency.setValueAtTime(hz, at);
    if (end !== hz) osc.frequency.exponentialRampToValueAtTime(end, at + sweep);
    voice(bus, osc, at, length, volume, attack);
    osc.start(at);
    osc.stop(at + length + .015);
  }
  function brush(at, hz, end, length, volume, bus, attack = .007) {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.Q.value = .82;
    filter.frequency.setValueAtTime(hz, at);
    filter.frequency.exponentialRampToValueAtTime(end, at + length);
    source.connect(filter);
    voice(bus, filter, at, length, volume, attack);
    source.start(at, Math.random() * (noise.duration - length - .02));
    source.stop(at + length + .015);
  }
  function score(t, i) {
    const song = scores[theme], beat = 60 / song.bpm, step = i % 8;
    const bar = song.bars[(i >> 3) % song.bars.length], reprise = i % 128 >= 64;
    if(theme==='tide'){
      // Crossfade the filtered rain underneath a low swell and distant bell.
      brush(t,step%2?2100:1650,690,.68,.063,music,.16);
      if(!step)note(music,t,pitch(bar[0]),beat*3.95,.103,'sine',pitch(bar[0]-1),.5);
      if(step===4)note(music,t,pitch(bar[3]),beat*1.94,.034,keys,pitch(bar[3]-2),.28);
      const n=bar[4+(step>>1)];
      if(n&&!(step%2))note(music,t,pitch(n),beat*2,.021,'sine');
      return
    }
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
      if(opponent)battleScore(next,tick++,battles[opponent]);
      else score(next,tick++);
      next += 30 / (battles[opponent]||scores[theme]).bpm;
    }
  }
  function fadeOut(bus, decay) {
    bus.gain.setTargetAtTime(0, ctx.currentTime, decay);
    setTimeout(() => bus.disconnect(), decay * 8000);
  }
  function stopScore() {
    clearInterval(timer);
    if (!music) return;
    fadeOut(music, .06);
    music = null;
  }
  function startScore() {
    if (music || !ctx || !enabled || !musicLevel || document.hidden) return;
    music = ctx.createGain();
    music.gain.value = musicLevel;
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
    // Keep the score on its original path. Round off the residual top end of
    // friction/impact noise once per mix, without a resonant cutoff peak.
    lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 2150;
    lowpass.Q.value = -4;
    lowpass.connect(output);
    noise = ctx.createBuffer(1,2*ctx.sampleRate,ctx.sampleRate);
    const pcm = noise.getChannelData(0);
    for (let i=0;i<pcm.length;i++) pcm[i] = 2*Math.random()-1;
    const wave = harmonics => ctx.createPeriodicWave(new Float32Array(harmonics.length),new Float32Array(harmonics));
    keys = wave([0,1,.21,.115,.01,.027]);
    lead = wave([0,1,.075,.102,0,.035,0,.012]);
    mallet = wave([0,1,.13,.035,.057]);
    drum = wave([0,1,.34,.115,.04]);
    brass = wave([0,1,.78,.55,.39,.24,.16,.08,.036]);
  }
  function stopEffects() {
    // New taps after unmuting must not bring back an old phone call or jingle.
    if (effects) fadeOut(effects, .006);
    effects = null;
    played.clear();
    lastImpact = -Infinity;
  }
  function mix() {
    if (!effectsLevel) stopEffects();
    else if (!effects) {
      effects = ctx.createGain();
      effects.gain.value = effectsLevel;
      effects.connect(lowpass);
    } else effects.gain.setTargetAtTime(effectsLevel,ctx.currentTime,.008);
    if (!musicLevel) stopScore();
    else if (!music) startScore();
    else music.gain.setTargetAtTime(musicLevel,ctx.currentTime,.02);
  }
  function levels(sfx, bgm) {
    const scale = n => Number.isFinite(n) ? Math.max(0,Math.min(n,100)) / 100 : 1;
    effectsLevel = scale(sfx);
    musicLevel = scale(bgm);
    if (ctx && enabled && !document.hidden) mix();
  }
  function sync() {
    if (!unlocked) return;
    clearTimeout(sleepTimer);
    if (!enabled || document.hidden) {
      stopScore();
      stopEffects();
      if (ctx) {
        output.gain.setTargetAtTime(0,ctx.currentTime,.008);
        sleepTimer = setTimeout(() => ctx.suspend().catch(()=>{}), 64);
      }
      return;
    }
    if (!ctx) {
      try { create(); } catch { ctx = null; }
    }
    if (!ctx) return;
    output.gain.setTargetAtTime(.64,ctx.currentTime,.024);
    ctx.resume().catch(()=>{});
    mix();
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
    if ((id === theme&&!opponent) || !Object.hasOwn(scores,id)) return;
    opponent=undefined;
    theme = id;
    stopScore();
    startScore();
  }
  function encounter(kind,phase){
    secondPhase=!!phase;
    if(kind===opponent||kind&&!Object.hasOwn(battles,kind))return;
    opponent=kind;
    stopScore();startScore()
  }
  window.document?.addEventListener?.('visibilitychange', sync);

  function play(id) {
    if (!effects || !enabled || document.hidden || ctx.state === 'closed') return;
    const t = ctx.currentTime + .003;
    const elapsed = t - (played.get(id) ?? -Infinity);
    if (elapsed < (intervals.get(id) ?? .048)) return;
    // One attack edge per volley. A simultaneous kill adds a softer tail.
    const impact = impacts.has(id), stacked = impact && t - lastImpact < .055;
    if (stacked && id !== 'killHit') return;
    if (impact) lastImpact = t;
    const gain = stacked ? .48 : elapsed < .2 ? .78 : 1;
    const drift = .955 + Math.random()*.09;

    // Only physical sounds vary between strokes. Pitched cues stay in tune.
    const tone = (hz, length, volume, delay=0, wave='sine', attack=.008, end=hz, sweep=length) =>
      note(effects,t+delay,hz,length,volume*gain,wave,end,attack,sweep);
    const air = (hz, end, length, volume, delay=0, attack=.008) =>
      brush(t+delay,hz*drift,end*drift,length,volume*gain,effects,attack);
    const body = (hz, length, volume, delay=0) =>
      tone(hz*drift*1.75,length,volume,delay,drum,.004,hz*drift,.032);
    // Damped wood has a short, higher mode that dies before the hollow body.
    const knock = (hz, length, volume, delay=0) => {
      tone(hz*drift,length,volume,delay,mallet,.004,hz*drift*.97);
      tone(hz*drift*2.63,length*.48,volume*.32,delay,'sine',.003);
    };
    const drop = (hz, delay, volume) =>
      tone(hz*drift,.105,volume,delay,'sine',.005,hz*drift*1.38,.058);
    const tune = (notes, gap, length, volume, delay=0) =>
      notes.forEach((n,i) => tone(pitch(n),length,volume*(i ? .88 : 1),delay+i*gap,mallet,.012));
    switch (id) {
      // A wooden latch and a softly plucked pair of notes for everyday UI.
      case 'click':
        knock(346,.086,.052); air(980,490,.055,.045); break;
      case 'open':
        knock(247,.11,.037); tune([62,69],.054,.24,.046,.016); break;
      case 'loot':
        knock(302,.09,.04); tune([69,74],.063,.25,.05,.012); break;
      // Each grade builds on the same D / A motif. Higher grades gain
      // harmony and space, leaving the fast common-item scan short and dry.
      case 'reveal0':
        knock(282,.1,.056); air(940,460,.085,.063); break;
      case 'reveal1':
        knock(224,.097,.03); tune([62,66],.06,.18,.046,.012); break;
      case 'reveal2':
        tune([62,69],.074,.31,.055);
        tone(pitch(74),.28,.022,.082); break;
      case 'reveal3':
        air(480,1160,.31,.083,0,.08);
        tune([62,69,74],.074,.43,.053);
        tone(pitch(66),.45,.032,.15); break;
      case 'reveal4':
        body(112,.33,.068); air(430,1220,.45,.088,0,.11);
        tune([57,62,69,78],.08,.49,.059,.033);
        tone(pitch(74),.6,.04,.274); break;
      case 'reveal5':
        body(83,.46,.072); air(340,1020,.64,.095,0,.15);
        tune([50,57,62,66,69,76],.076,.58,.054,.025);
        tune([66,74],.026,.76,.044,.52); break;

      // Soil, wood, spray and water have different contact and decay times.
      case 'dig':
        body(105,.18,.097); air(820,260,.27,.16);
        air(1140,480,.105,.085,.054); knock(247,.083,.032,.08); break;
      case 'terraform':
        air(1100,570,.17,.104,0,.025); drop(276,.012,.036); break;
      case 'build':
        knock(233,.15,.081); knock(155,.24,.085,.076);
        body(85,.18,.06,.079); air(880,290,.15,.091,.075); break;
      case 'plant':
        air(1050,390,.21,.122); knock(173,.14,.051,.02); drop(323,.072,.033); break;
      case 'water':
        air(770,1190,.46,.126,0,.075); air(1050,430,.34,.087,.15,.038);
        drop(360,.025,.04); drop(483,.104,.03); drop(309,.238,.035); break;
      case 'fishCast':
        air(570,2950,.22,.118,.13,.08); air(2450,940,.22,.067,.30); break;
      case 'fishBite':
        air(1020,380,.18,.12); drop(293,0,.07); drop(444,.055,.043);
        tune([76,81],.083,.32,.063,.054); break;
      case 'fishReel':
        for(let i=0;i<4;i++)knock(430+i*54,.036,.026,i*.032);
        air(930,1710,.114,.061); break;
      case 'fishSlip':
        air(1580,450,.17,.09); tone(330,.18,.04,0,'triangle',.006,146); break;
      case 'harvest':
        air(740,1150,.18,.115); air(970,390,.19,.072,.061);
        tune([66,69,74],.06,.28,.047,.026); break;
      case 'heal':
        air(480,990,.47,.07,0,.125);
        tune([57,62,66,69],.092,.58,.054); tone(pitch(74),.63,.025,.285); break;
      case 'lift':
        air(440,840,.22,.099,0,.03); knock(167,.14,.061);
        knock(222,.17,.046,.063); break;
      case 'chop':
        knock(207,.185,.088); body(95,.145,.047,.008);
        air(1260,420,.14,.166,0,.004); air(790,320,.14,.09,.047);
        knock(310,.073,.028,.036); break;
      case 'break':
        body(78,.23,.1); air(1350,320,.245,.175);
        knock(269,.096,.059,.024); knock(183,.125,.048,.084);
        air(975,375,.19,.103,.118); break;
      case 'jump':
        air(410,1040,.195,.102,0,.026); body(135,.109,.042); break;
      case 'land':
        body(87,.127,.065); air(710,255,.135,.089); break;
      case 'roll':
        air(460,1120,.28,.145,0,.06); air(935,340,.28,.132,.108,.045); break;
      case 'rollLand':
        body(82,.165,.091); air(710,295,.158,.118); knock(183,.08,.036,.029); break;
      case 'hoofKnock':
        knock(228,.146,.081);knock(203,.182,.078,.36);
        body(90,.15,.045,.02);body(84,.16,.045,.39);break;
      case 'millBeat':
        for(const delay of [0,.18,.71]){body(60,.26,.16,delay);knock(146,.13,.082,delay);air(434,83,.32,.07,delay)}
        break;
      case 'millRupture':
        body(51,.28,.195);knock(126,.12,.143);air(188,1460,.15,.162);
        air(1680,185,.32,.148,.046);body(83,.19,.082,.061);
        for(const t of [.08,.139,.19])knock(166+790*t,.083,.067,t);
        air(650,94,.23,.082,.57,.06);break;
      case 'millCrush':
        body(48,.46,.23);knock(109,.21,.16);air(1490,124,.22,.205);
        for(const t of [.036,.072,.14,.19])knock(245-t*670,.128,.059,t);
        body(65,.33,.12,.09);air(470,65,.52,.104,.085);break;
      case 'millWhip':
        air(112,1860,.152,.19,0,.08);air(1730,88,.29,.225,.129,.06);
        knock(201,.092,.093,.14);body(67,.21,.14,.147);break;
      case 'millSail':
        air(115,1280,.38,.16,0,.12);air(640,77,.57,.18,.28,.09);body(58,.58,.14,.24);break;
      case 'woodStrain':
        for(const delay of [0,.08,.21,.32]){
          knock(136+delay*170,.12,.045,delay);air(730,240,.11,.04,delay)
        }
        body(68,.51,.077);break;
      case 'logCast':
        air(148,980,.49,.18,0,.12);air(830,166,.53,.115,.29,.14);
        body(89,.36,.135);knock(158,.21,.091);break;
      case 'antlerSnap':
        for(const delay of [0,.09,.15,.31]){
          knock(205+delay*270,.19,.091,delay);air(1620,430,.16,.17,delay)
        }
        body(58,.34,.13,.36);air(580,1340,.88,.13,.41,.19);break;
      case 'leafRush':
        air(1170,280,.47,.133);air(680,1620,.46,.104,.08);body(72,.14,.062);break;
      case 'door':
        knock(151,.245,.086); air(665,273,.41,.134,0,.032);
        knock(292,.128,.053,.146); body(84,.185,.067,.159); break;
      case 'rescue':
        tune([62,66,69,76,74],.116,.52,.06); tone(pitch(57),.72,.033,.467); break;

      // Long overlapping washes instead of short bursts of bright white noise.
      case 'surf':
        air(320,770,1.03,.15,0,.225); air(1040,440,1.09,.094,.28,.22);
        air(670,250,.82,.093,.78,.19); break;
      case 'tideRumble':
        tone(84,1.92,.099,0,drum,.145,44);
        air(310,96,1.25,.25,0,.17); body(55,.73,.088,.47); break;
      case 'tideBreak':
        body(61,.82,.145); air(280,1070,1.21,.238,0,.229);
        air(1280,310,1.43,.17,.316,.145); tone(191,2.36,.045,.17,drum,.34,98); break;
      case 'tideThunder':
        air(1840,310,.19,.14); air(620,103,.94,.28,.034,.026);
        body(72,.49,.093,.06); air(275,77,1.48,.21,.22,.11);
        tone(83,1.52,.061,.25,drum,.091,38);
        air(210,62,1.38,.16,.74,.18); break;
      case 'pawSplash':
        air(1040,470,.16,.115); body(113,.106,.045);
        drop(348,.032,.026); break;
      case 'depart':
        air(420,880,.72,.15,0,.135); tune([50,57,62,69],.153,.74,.063); break;
      case 'success':
        tune([50,57,62,66,69,76,74],.114,.72,.06);
        tone(pitch(50),.92,.052,.689,drum,.024); tone(pitch(66),.89,.035,.695); break;
      case 'casinoWin':
      case 'casinoJackpot':{
        // A confetti cannon, then a short D-major call. On a jackpot the
        // horns answer one another before the final salute and coin shower.
        const grand=id==='casinoJackpot',step=.115,finish=grand?1.38:.575;
        for(const at of grand?[0,finish]:[0]){
          body(78,.34,.098,at);
          air(1810,460,.19,.134,at,.003);
          air(640,160,.52,.103,at+.014,.02)
        }
        const call=grand?[69,69,74,78,0,81,0,78,76,81,0,73,74]:[69,74,78,0,76,74];
        call.forEach((n,i)=>{
          if(!n)return;
          const at=.032+i*step,hz=pitch(n),last=i===call.length-1;
          tone(hz*.973,last?.82:.38,.082,at,brass,.016,hz,.025);
          if(last||grand&&i%2===0)tone(hz*.5,last?.8:.43,.042,at+.009,brass,.021)
        });
        for(const n of [57,66])tone(pitch(n),.74,.033,finish+.05,keys,.018);
        // Each coin rings at two inharmonic frequencies, then bounces.
        const coins=grand?[86,90,93,86,93,90,86,81,90,86]:[86,90,93,86];
        coins.forEach((n,i)=>{
          const at=finish+.072+i*.053+i*i*.003,hz=pitch(n)*drift;
          tone(hz,.23,.029,at,mallet,.003);
          tone(hz*1.43,.108,.016,at,'sine',.002);
          tone(hz*.988,.11,.012,at+.079,mallet,.003)
        });
        break
      }
      case 'fail':
        tune([64,59,55,52],.212,.78,.062); tone(pitch(40),.93,.044,.635,drum,.045); break;
      case 'craft':
        knock(228,.14,.068); air(980,520,.12,.073);
        tune([66,73],.094,.37,.05,.048); break;
      case 'friend':
        tune([66,69,64],.097,.38,.051); break;
      case 'ring':
        tune([66,69,74],.102,.314,.059);
        tune([66,69,74],.102,.314,.047,.44); break;
      case 'dial':
        tune([69,66],.086,.235,.046); break;
      case 'liner':
        tune([62,66,69,73,71,69,66,64,62,57,61,64,69,68,64,62],.33,.96,.055); break;

      // The swing is mostly displaced air, leaving the low transient for contact.
      case 'punch':
        air(580,250,.16,.151,0,.026); body(107,.086,.039,.048); break;
      case 'slash':
        air(880,1360,.125,.137,0,.023); air(1080,285,.222,.198,.019,.018);
        tone(308*drift,.142,.028,.018,'sine',.014,148*drift); break;
      case 'cleave':
        air(840,310,.28,.184,0,.034); air(1320,415,.15,.104,.028);
        body(116,.18,.051,.049); break;
      case 'spin':
        air(480,1210,.203,.159,0,.053); air(1220,304,.314,.18,.111,.044);
        air(640,240,.18,.111,.183); break;
      case 'shot':
        // A burst of escaping gas, a short low report and the bolt closing.
        air(1440,420,.166,.303,0,.003); body(68,.192,.106);
        air(565,195,.4,.276,.008); air(870,460,.219,.12,.047);
        knock(329,.084,.047,.085); break;
      case 'bow':
        knock(241,.111,.059); tone(365*drift,.245,.046,.009,keys,.005,229*drift,.064);
        air(870,390,.21,.134,.014,.018); break;
      case 'hit':
        body(95,.161,.099); air(1060,320,.14,.129); break;
      case 'wreckLight':
        body(86,.153,.087); air(1050,340,.13,.131);
        knock(315,.121,.054,.031); knock(192,.12,.043,.095); break;
      case 'wreckHeavy':
        body(63,.298,.139); air(1060,235,.248,.186);
        knock(231,.174,.063,.018); air(1200,430,.18,.135,.094);
        body(91,.2,.076,.125); break;
      case 'heavyHit':
        body(64,.36,.167); air(1210,354,.152,.209,0,.004);
        knock(277,.116,.072,.005); tone(537*drift,.44,.038,.014);
        tone(824*drift,.254,.021,.018);
        air(710,240,.245,.15,.039); body(94,.152,.069,.073); break;
      case 'meleeHit':
        body(102,.18,.124); air(1380,420,.147,.213,0,.004);
        knock(331,.12,.062,.003); tone(741*drift,.284,.037,.005);
        tone(1050*drift,.125,.015,.009); break;
      case 'punchHit':
        body(89,.191,.147); air(643,231,.165,.24,0,.004);
        tone(236*drift,.089,.059,.004,drum,.004,147*drift,.053); break;
      case 'rangedHit':
        air(1520,680,.079,.185,0,.004); knock(372,.098,.071);
        body(118,.163,.098,.006); air(820,280,.142,.094,.018); break;
      case 'magicHit':
        body(104,.193,.103); air(1040,410,.19,.123);
        tone(440,.285,.05,.011); tone(659,.23,.034,.044); break;
      case 'killHit':
        // Keep the killing blow intact, with debris falling just behind it.
        if (!stacked) body(71,.271,.146);
        air(1260,275,.284,.193,.014); knock(341,.126,.069,.031);
        knock(237,.151,.052,.072); body(76,.225,.108,.102); break;
      case 'hurt':
        tone(205,.32,.105,0,drum,.006,97,.112);
        body(72,.264,.097,.076); air(540,245,.206,.106); break;

      // Enemies telegraph with a discrete rhythm, separate from player damage.
      case 'pounce':
        air(980,271,.192,.148,0,.016); body(96,.132,.061,.019); break;
      case 'ram':
        air(510,1040,.171,.11,0,.021); body(68,.233,.089);
        knock(159,.134,.036,.04); break;
      case 'pincer':
        knock(327,.088,.058); air(1280,540,.094,.098);
        knock(236,.106,.053,.045); break;
      case 'piston':
        air(1140,240,.238,.139); body(65,.215,.095);
        knock(226,.126,.046,.031); break;
      case 'sawSweep':
        air(1210,360,.257,.157,0,.018);
        for (let i=0;i<3;i++) knock(198-i*24,.092,.041,.036*i);
        break;
      case 'alarm':
        // A two-stroke muted horn, distinct from upward reward intervals.
        tone(349,.255,.055,0,drum,.026,330);
        tone(294,.296,.066,.137,drum,.026,278); break;
      case 'reinforce':
        body(75,.36,.12);air(430,1660,.35,.115,0,.05);
        for(let i=0;i<3;i++)knock(192+i*66,.19,.066,.085*i);
        tone(147,.51,.055,0,drum,.038,98);break;
      case 'ratchet':
        for(let i=0;i<5;i++)knock(365+44*i,.097,.045,i*.097);
        air(580,1770,.49,.092,0,.16);break;
      case 'winch':
        knock(231,.17,.085);body(85,.21,.098);
        for(let i=0;i<7;i++)knock(680-49*i,.05,.043,.024+i*.033);
        air(1850,360,.32,.116);break;
      case 'hydraulic':
        body(69,.25,.088);air(285,1280,.52,.154,0,.22);
        knock(197,.19,.066,.38);knock(304,.125,.047,.415);break;
      case 'pressHit':
        body(48,.52,.178);air(1470,168,.38,.17);
        knock(127,.37,.095);knock(215,.29,.06,.064);
        air(1160,435,.43,.081,.18,.04);break;
      case 'pressureDump':
        for(let i=0;i<2;i++){
          knock(143,.19,.073,.22*i);
          air(440,1980,.8,.139,.22*i,.07)
        }
        tone(192,.96,.076,.19,drum,.04,62);break;
      case 'frostDraw':
        air(490,2500,.56,.11,0,.32);
        tune([74,81,86],.107,.45,.035);break;
      case 'royalDrive':
        body(67,.32,.128); air(380,1150,.316,.159,0,.068);
        tone(219,.353,.063,.034,drum,.022,119); break;
      case 'royalImpact':
        body(64,.31,.127);tone(172,.19,.069,0,drum,.006,61);
        air(1900,340,.14,.133,0,.009);
        air(680,137,.35,.132,.033,.046);break;
      case 'royalSweep':
      case 'royalHook':{
        const heavy=id==='royalHook';
        body(heavy?69:91,heavy?.32:.21,.125);air(1490,179,.18,.133,0,.019);
        tone(heavy?163:219,.21,.055,0,drum,.009,89);
        tone(538,.22,.023,.035,mallet,.01,314);break
      }
      case 'royalFan':
        air(530,1350,.23,.136,0,.043); air(1230,540,.33,.128,.093,.039);
        for (const [i,n] of [74,69,65].entries()) {
          const hz=pitch(n);
          tone(hz,.233,.033,i*.047,mallet,.01,hz*.93);
        }
        break;
      case 'royalSpire':
        body(81,.31,.131); air(1240,335,.35,.162);
        tune([77,69,62],.06,.44,.046,.027); tone(294,.66,.035,.062); break;
      case 'royalRing':
        body(59,.45,.146); air(360,990,.43,.181,0,.085);
        air(995,250,.49,.129,.149,.057);
        tone(294,.63,.056,.042,mallet,.048,286); tone(440,.69,.034,.093); break;
      case 'royalCrown':
        air(267,970,1.25,.137,0,.31); tone(74,1.41,.077,0,drum,.16,148);
        // The floor splits just before each advancing row of gold erupts.
        for(let i=0;i<6;i++){
          const at=.33+i*.3;
          air(1410,240,.14,.042+.008*i,at-.041,.003);
          body(103-i*8,.15+.015*i,.038+.009*i,at)
        }
        tune([50,57,62,65,69,74],.3,.67,.046,.33); break;
      case 'royalAscend':
        body(61,.55,.123); air(1090,312,.68,.134,0,.048);
        for (const [hz,vol] of [[147,.077],[294,.052],[440,.036],[587,.02]])
          tone(hz,1.56,vol,.044,mallet,.08,hz*.994);
        break;
      case 'overload':
        tone(84,1.22,.094,0,drum,.076,199); air(340,1120,1.21,.157,0,.196);
        tune([47,54,59,66],.212,.42,.045); break;
      case 'iceCrack':
        body(75,.312,.107); air(1430,380,.323,.159);
        knock(415,.09,.047,.012); tune([76,71,64],.046,.324,.044,.021); break;
      case 'zap':
        air(1180,350,.171,.093); tone(543,.216,.062,0,mallet,.006,168,.11);
        knock(231,.094,.042,.067); break;
      case 'cast':
        air(490,1070,.274,.101,0,.074); tune([60,67,72],.06,.251,.041); break;
      default: return;
    }
    played.set(id,t);
  }
  return {unlock, play, set, scene, encounter, levels};
})();
