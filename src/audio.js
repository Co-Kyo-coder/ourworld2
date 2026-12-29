// 潮汐小岛 · Original miniature scores and synthesized foley, all local.
window.Sound = (() => {
  'use strict';
  let ctx, output, lowpass, noise, keys, lead, mallet, drum, music, effects;
  let timer, next, tick, sleepTimer, musicLevel = 1, effectsLevel = 1;
  let enabled = true, unlocked = false, theme = 'home';
  const played = new Map();
  const intervals = new Map(Object.entries({
    click:.07, loot:.1, terraform:.09, alarm:.24, wreckLight:.11, wreckHeavy:.15,
    ring:.8, liner:5.9, surf:.6, tideRumble:1.4, tideBreak:1.4, royalCrown:1.2
  }));
  const impacts = new Set(['meleeHit','heavyHit','punchHit','rangedHit','magicHit','killHit']);
  let lastImpact = -Infinity;
  const pitch = note => 440 * 2 ** ((note - 69) / 12);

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
      score(next, tick++);
      next += 30 / scores[theme].bpm;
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
    if (id === theme || !Object.hasOwn(scores,id)) return;
    theme = id;
    stopScore();
    startScore();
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
      case 'pawSplash':
        air(1040,470,.16,.115); body(113,.106,.045);
        drop(348,.032,.026); break;
      case 'depart':
        air(420,880,.72,.15,0,.135); tune([50,57,62,69],.153,.74,.063); break;
      case 'success':
        tune([50,57,62,66,69,76,74],.114,.72,.06);
        tone(pitch(50),.92,.052,.689,drum,.024); tone(pitch(66),.89,.035,.695); break;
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
      case 'royalDrive':
        body(67,.32,.128); air(380,1150,.316,.159,0,.068);
        tone(219,.353,.063,.034,drum,.022,119); break;
      case 'royalSweep':
        air(1240,338,.311,.178,0,.027); body(107,.187,.089,.037);
        tone(587,.303,.037,.013,mallet,.015,438); break;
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
        tune([50,57,62,65,69,74],.168,.74,.046,.104); break;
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
  return {unlock, play, set, scene, levels};
})();
