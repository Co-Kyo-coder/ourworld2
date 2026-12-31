'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');

function pair(weapon,supplies={},mode='relay'){
  const a=tab(undefined,{seed:1}),b=tab(undefined,{seed:2});
  for(const t of [a,b]){
    const {g,ctx,net}=t;
    assert(g.award({[weapon]:1,...supplies}));
    ctx.Inventory.selectWeapon(g.own,g.pack(),weapon);g.tool=weapon;
    t.tick=ctx.Coop(g,{state:{room:{mode}},start:(...args)=>net.start(...args),send:m=>net.send(m)})
  }
  const team=link(a,b),h=a.g,v=b.g;
  h.start(a.ctx.Maps[0]);team.flush();h.run.c.enemies=[];
  team.host(.06,{});team.flush();
  const sounds=[];
  b.ctx.Sound.play=k=>sounds.push(k);
  return {a,b,h,v,...team,sounds}
}

for(const mode of ['p2p','relay'])test(mode+' guest sees and hears each royal punch and loses the echoes on impact',()=>{
  const {a,b,h,v,host,guest,flush}=pair('saber',{},mode),dt=1/60;
  const king=a.ctx.Combat.spawn(h.run.c,h.p.x,h.p.z-5,'goldLord');
  king.cooldown=.034; // Offset touchdown from the network snapshot.
  const heard=[],seen=new Set();
  b.ctx.Sound.play=id=>{
    if(id==='royalRing'){
      const slam=v.coopView.fx.find(f=>f.skill==='goldSlam');
      assert(slam&&slam.age<dt+1e-6);
      heard.push('slam')
    }
    if(id!=='royalImpact')return;
    const f=v.coopView.fx.find(f=>f.echo);
    assert(f&&f.age<dt+1e-6);
    heard.push(f.echo)
  };
  let air=false;
  for(let i=0;i<310;i++){
    h.tick(dt,{});host(dt,{});flush();guest(dt,{});flush();
    const view=v.coopView;
    const actor=view.enemies.find(e=>e.id===king.id);
    if(view.fx.some(f=>f.skill==='goldSlam')){
      assert(air&&!actor.rush);
      b.ctx.Combat.royalEchoes(actor,v.w.solid,()=>assert.fail('late echo'));
      continue
    }
    if(actor?.rush&&b.ctx.Combat.royalLeap(actor.rush)>0){
      const ids=[];
      b.ctx.Combat.royalEchoes(actor,v.w.solid,g=>ids.push(g.echo));
      assert.deepEqual(ids,[1,2,3]);
      air=true
    }
    for(const f of view.fx)if(f.echo&&!seen.has(f.echo)){
      const ghosts=[];
      b.ctx.Combat.royalEchoes(actor,v.w.solid,g=>ghosts.push(g));
      const pose=ghosts.find(g=>g.echo===f.echo);
      assert(pose&&Math.hypot(pose.fist.x-f.x,pose.fist.z-f.z)<.01);
      seen.add(f.echo)
    }
  }
  assert.deepEqual([...seen],[1,2,3]);
  assert.deepEqual(heard,[1,2,3,'slam'])
});

test('both saber combos advance every render tick despite jitter and delayed input acknowledgements',()=>{
  const {a,b,h,v,host,guest,sounds}=pair('saber'),dt=1/120;
  const queue=[],last=new Map(),chains=[[],[]],prev=[];
  for(let i=0;i<320;i++){
    for(const {at,to,body} of queue)if(at===i)to.net.receive(JSON.parse(body));
    const input={attack:i>=60&&i<145,tap:i===60};
    host(dt,{});guest(dt,input);
    if(i===60){
      assert.equal(v.coopView.hands[1].pose.attack,1);
      assert(!v.run.c.hands[1].swing&&!v.p.attack&&!h.peer.attack);
      assert.deepEqual(sounds,[])
    }
    h.tick(dt,{...input});v.tick(dt,input);
    for(const [slot,hand] of v.coopView.hands.entries()){
      if(!hand.swing)continue;
      const phase=hand.pose.attack;
      if(chains[slot].at(-1)!==hand.combo)chains[slot].push(hand.combo);
      else assert(phase<prev[slot]&&prev[slot]-phase<.05,'phase jump at tick '+i+' slot '+slot);
      prev[slot]=phase
    }
    for(const [from,to] of [[a,b],[b,a]])while(from.wire.length){
      const at=Math.max(i+12+Math.round(4*Math.sin(i/7)),last.get(to)||0);
      last.set(to,at);queue.push({at,to,body:from.wire.shift()})
    }
  }
  assert.deepEqual(chains,[[0,1,2],[0,1,2]]);
  assert.deepEqual(sounds,['slash','cleave','spin']);
  assert(v.coopView.hands.every(h=>!h.swing&&!h.pose.attack))
});

for(const mode of ['p2p','relay'])test(mode+' delayed roll frames cannot restart the next saber stroke',()=>{
  const {a,b,h,v,host,guest,sounds}=pair('saber',{},mode);
  // 100 ms round trip. Cancel the first stroke with a roll, then tap just
  // after landing on a direct link or hold through the roll on the relay.
  const queue=[],phases=[];
  for(let i=0;i<210;i++){
    while(queue[0]?.at===i){
      const {to,body}=queue.shift();
      to.net.receive(JSON.parse(body))
    }
    if(i%2===0)a.ctx.CoopSync.advance(h,host,1/60,{});
    const input={x:1,dash:i===60,tap:i===30||mode==='p2p'&&i===102,attack:mode==='relay'&&i>=30&&i<120};
    b.ctx.CoopSync.advance(v,guest,1/120,input);
    const hand=v.coopView.hands[1];
    if(i===59)assert(hand.swing);
    if(i===60)assert(v.p.dash&&!hand.swing&&!hand.pose.attack);
    if(i===102)assert(!v.p.dash&&hand.swing&&!h.run.c.hands[1].swing);
    if(i>=60&&hand.swing){
      assert(!v.p.dash);
      const phase=hand.pose.attack,prev=phases.at(-1);
      if(prev!=null)assert(phase<prev&&prev-phase<.05,'stroke restarted or skipped at tick '+i);
      phases.push(phase)
    }
    for(const [from,to] of [[a,b],[b,a]])for(const body of from.wire.splice(0))
      queue.push({at:i+6,to,body})
  }
  assert.equal(phases[0],1);
  assert(phases.at(-1)<.05);
  assert.equal(sounds.filter(s=>s==='slash').length,2);
  assert(!v.coopView.hands[1].swing)
});

test('an acknowledged rejection or a weapon change clears a predicted wind-up',()=>{
  const {g,ctx}=tab(),poses=ctx.CoopPoses(g);
  g.own.weapon='saber';
  const practice=g.practice=ctx.Combat.create({});
  const frame={a:g.visitor(),b:{...g.p},practice,actionId:0};
  poses.receive(frame);
  poses.tick(.01,{tap:true},1);
  assert(g.coopView.hands[1].swing);
  poses.receive({...frame,actionId:1});
  poses.tick(.01,{},2);
  assert(!g.coopView.hands[1].swing&&!g.coopView.hands[1].pose.attack);
  poses.tick(.01,{tap:true},2);
  assert(g.coopView.hands[1].swing);
  g.own.weapon='unarmed';
  poses.tick(.01,{},3);
  assert(!g.coopView.hands[1].swing&&!g.coopView.hands[1].pose.attack)
});

test('a full-energy guest predicts refresh for a nearby host without spending or restoring real resources',()=>{
  const {g,ctx}=tab();
  g.own.learned.push('magicBook','refresh');
  g.own.weapon='magicBook';g.own.bookSpell='refresh';
  for(const [energy,distance,hp,cast] of [[50,1,100,true],[100,1,100,false],[50,5,100,false],[50,1,0,false]]){
    const poses=ctx.CoopPoses(g),practice=g.practice=ctx.Combat.create({});
    const a={...g.visitor(),x:g.p.x+distance,z:g.p.z,energy,hp};
    const frame={a,b:{...g.p},practice,actionId:0},before=JSON.stringify(frame);
    poses.receive(frame);
    poses.tick(.01,{tap:true},1);
    const hand=g.coopView.hands[1];
    assert.equal(!!hand.pose.attack,cast);
    assert.equal(hand.cooldown>0,cast);
    assert.equal(JSON.stringify(frame),before);
    assert.equal(g.p.mana,frame.b.mana);
    assert.equal(g.p.energy,frame.b.energy)
  }
});

test('an accepted refresh corrects a missed gesture when only the host knows its higher energy cap',()=>{
  const {g,ctx}=tab(),poses=ctx.CoopPoses(g);
  g.own.learned.push('magicBook','refresh');
  g.own.weapon='magicBook';g.own.bookSpell='refresh';
  const practice=g.practice=ctx.Combat.create({});
  const a={...g.visitor(),x:g.p.x+1,z:g.p.z,energy:100},b={...g.p};
  poses.receive({a,b,practice,actionId:0});
  poses.tick(.01,{tap:true},1);
  assert(!g.coopView.hands[1].pose.attack);
  const host={...a},guest={...b},accepted=ctx.Combat.create({});
  const env={bag:{},solid:()=>false,notify(){},sound(){}};
  ctx.Combat.step(accepted,.01,{...env,weapon:'unarmed',player:host,profile:{learned:['endurance']},
    partner:{...env,weapon:'magicBook',player:guest,spell:'refresh',tap:true}});
  assert.equal(host.energy,110);
  poses.receive({a:host,b:guest,practice:accepted,actionId:1});
  poses.tick(.01,{},2);
  assert(g.coopView.hands[1].pose.attack>0);
  assert.equal(g.p.mana,b.mana)
});

test('the guest draws and releases immediately while only the host spends an arrow and produces a shot',()=>{
  const {v,h,host,guest,flush,sounds}=pair('bow',{stoneArrow:2}),dt=1/60;
  const advance=()=>{flush();h.tick(dt,{});host(dt,{});flush()};
  for(let i=0;i<55;i++){
    guest(dt,{attack:true,tap:i===0});
    const q=v.coopView.hands[1].charge;
    assert(Math.abs(q.level-Math.min(1,i*dt/.8))<1e-6);
    advance()
  }
  const authoritative=v.run.c;
  guest(dt,{});
  assert(!v.coopView.hands[1].charge);
  assert.equal(v.coopView.hands[1].pose.attack,1);
  assert.equal(authoritative.hands[1].charge.level,1);
  assert.equal(authoritative.shots.length,0);
  assert.equal(v.own.bag.stoneArrow,2);
  assert.deepEqual(sounds,[]);
  advance();
  const flight=[];
  for(let i=0;i<12;i++){
    guest(dt,{});advance();
    const arrow=v.coopView.shots.find(s=>s.kind==='bow'&&s.slot===1);
    if(arrow)flight.push(arrow.travel)
  }
  assert.equal(v.own.bag.stoneArrow,1);
  assert.deepEqual(sounds,['bow']);
  assert(flight.length>=2&&flight.every((n,i)=>!i||n>flight[i-1]))
});

test('dry firing, cancelling a draw and losing the connection cannot fire a predicted arrow',()=>{
  const {v,b,guest,sounds}=pair('bow');
  guest(.01,{attack:true,tap:true});
  assert(!v.coopView.hands[1].charge);
  v.run.pack=b.ctx.Inventory.quickInsert(v.run.pack,'stoneArrow',1).pack;
  v.run.loot.stoneArrow=1;
  guest(.01,{attack:true,tap:true});
  assert(v.coopView.hands[1].charge);
  guest(.01,{cancelAttack:true});
  assert(!v.coopView.hands[1].charge);
  guest(.01,{attack:true,tap:true});
  assert(v.coopView.hands[1].charge);
  for(let i=0;i<40;i++)guest(1/60,{attack:true});
  assert(!v.coopView.hands[1].charge&&!v.coopView.hands[1].pose.attack);
  assert.equal(v.run.loot.stoneArrow,1);
  assert.deepEqual(sounds,[])
});

test('the last round has one recoil and a death clears all pending attacks',()=>{
  const {v,h,host,guest,flush,sounds}=pair('carbine');
  const ammo=v.pack().items.find(i=>i.k==='ammo');
  v.bagOp({action:'leave',k:'ammo',id:ammo.id,n:ammo.n-1});flush();
  sounds.length=0;
  const before=JSON.stringify(v.run.c);
  let kick=Infinity;
  for(let i=0;i<16;i++){
    guest(1/60,{attack:true,tap:i===0});
    const hand=v.coopView.hands[1];
    assert(hand.kick>0&&hand.kick<kick);
    kick=hand.kick
  }
  assert.equal(v.own.bag.ammo,1);
  assert.equal(JSON.stringify(v.run.c),before);
  assert.deepEqual(sounds,[]);
  h.peer.hp=0;host(.06,{});flush();guest(.01,{attack:true,tap:true});
  assert.equal(v.p.hp,0);
  assert(!v.coopView.hands[1].swing&&!v.coopView.hands[1].pose.attack)
});

test('replaying input skips acknowledged taps and crossing the practice reset cannot rewind a pose',()=>{
  const {g,ctx}=tab(),poses=ctx.CoopPoses(g);
  const practice=ctx.Combat.create({});
  g.own.weapon='saber';
  practice.clock=5;practice.weapon='carbine';practice.hands[0].kick=.00001;
  const from={a:g.visitor(),b:{...g.p},practice,actionId:4,ack:2};
  const to={...from,practice:null};
  poses.receive(to);
  poses.tick(.01,{},6,0,{from,to,t:.75},[
    {id:4,dt:.02,input:{tap:true}},{id:5,dt:.02,input:{tap:true}}
  ]);
  const [remote,local]=g.coopView.hands;
  assert.equal(remote.pose.attack,0);
  assert(remote.kick<.001);
  assert(local.swing&&!local.buffered);
  assert(Math.abs(local.pose.attack-(1-.01/.34))<1e-6);
  assert.equal(g.p.attack,0)
});

test('home practice renders predicted strokes, buffered shots and effects independently of the latest snapshot',()=>{
  require('./canvas-fixture.cjs')();
  const g=Game.create(document.createElement('canvas'));
  g.guest=true;g.peer=g.visitor();g.peerSkin=Skins.builtins[1];g.remoteGear={};g.own.weapon='saber';
  const poses=CoopPoses(g);
  function frame(clock){
    const practice=Combat.create({});
    practice.clock=clock;practice.weapon='carbine';
    Object.assign(practice.hands[0],{cycle:.145,kick:.36*Math.exp(-clock*12)});
    practice.shots.push({slot:0,kind:'shot',weapon:'carbine',x:clock*10,z:1,dx:1,dz:0,range:9,travel:clock*10,speed:10,volley:0});
    practice.fx.push({type:'flash',x:.78,z:1,dx:1,dz:0,age:clock,life:.12,kind:'shot'});
    return {time:clock,a:{...g.peer,attack:1-clock/.145},b:{...g.p},practice}
  }
  const from=frame(.02),to=frame(.08),raw=JSON.stringify([from,to]);
  g.practice=to.practice;poses.receive(to);
  poses.tick(.01,{tap:true},1,.02,{from,to,t:0});
  poses.tick(.03,{},2,.05,{from,to,t:.5});
  assert.equal(g.coopView.shots.length,1);
  assert.equal(g.coopView.shots[0].x,.5);
  assert.equal(g.coopView.fx.length,1);
  assert.equal(g.coopView.fx[0].age,.05);
  const renders=[],draw=Skins.draw;
  Skins.draw=(ctx,skin,x,y,o)=>{renders.push(o);return draw(ctx,skin,x,y,o)};
  try{g.view.draw(g,1/60)}finally{Skins.draw=draw}
  assert(renders.some(o=>o.weapon==='saber'&&o.stroke.wind>0&&o.stroke.wind<1));
  assert(renders.some(o=>o.weapon==='carbine'&&Math.abs(o.attack-(1-.05/.145))<1e-6&&o.kick>0));
  assert.equal(JSON.stringify([from,to]),raw);
  poses.reset();assert(!g.coopView)
});
