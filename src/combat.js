// 潮汐小岛 · 遗迹守卫。寻路在地图的 x/z 平面计算，枪弹、箭矢和飞刀另计飞行高度。
(function () {
  'use strict';
  const { hypot, abs, round, sin, cos, atan2, min, max, PI } = Math;
  const TAU = PI * 2;
  const Damage=WeaponDamage;
  const {magic,spellCost,wears,factor,attackSpec}=Damage;
  const goldLimit=20;
  const goldSpeed=a=>a.kind==='goldLord'?1:1-.02*min(goldLimit,max(0,a.goldCurse||0));
  function gild(c,a){
    if(a.kind==='goldLord'||a.goldCurse>=goldLimit)return;
    a.goldCurse=(a.goldCurse||0)+1;
    effect(c,'goldDust',a,.45,{})
  }
  const TYPES = {
    crawler: { name:'机械蟹',hp: 44, radius: .27, speed: 3.2, sight: 6, reach: 1.27, tell: .32, delay: 1.05, damage: 10, skill:'claw' },
    drone:   { name:'无人机',hp: 48, radius: .28, speed: 2.7, sight: 8, reach: 6.5, tell: .56, delay: 1.5, damage: 12, skill:'bolt' },
    guard:   { name:'重装守卫',hp: 134,radius: .34, speed: 2.6, sight: 7, reach: 1.72, tell: .51, delay: 1.45, damage: 22, skill:'claw' },
    frostEye:{ name:'霜眼', hp: 1440,radius: .69, speed: 1.72, sight: 14, damage: 32 }
  };
  // Stats in map cells and seconds. The host owns all movement, damage and faction targeting.
  const roster={
    // name, hp, speed, sight, reach, wind-up, recovery, damage, behaviour
    security:['安保机器人',66,2.8,8,6.6,.52,1.8,8,'burst'],
    repair:['维修蜘蛛',39,3.3,7,2,.46,2,14,'repair'],
    wolf:['雪狼',39,4.55,7.2,3.55,.38,1.3,10,'dash'],
    boar:['野猪',70,3.5,6.4,4.5,.64,2,16,'dash'],
    owl:['雪鸮',36,4.35,8,4.8,.51,1.6,12,'dash'],
    hound:['军用机械犬',64,4.8,7.8,4,.4,1.45,13,'dash'],
    sled:['侦察雪橇',61,3.7,8,6.2,.46,2.5,15,'mine'],
    sniper:['狙击无人机',54,2.2,10,9,.94,2.3,24,'snipe'],
    bear:['雪原巨熊',170,2.75,7.5,3.5,.69,1.65,24,'maul'],
    plow:['除雪者',162,2.55,8.5,6.5,.79,2,26,'dash'],
    suppressor:['极地镇压者',185,2.25,9,7.8,.85,2.5,24,'rocket'],
    alpha:['白狼王',126,4.8,8.5,4.2,.43,1.2,16,'dash'],
    hare:['雪兔',18,3.9,4,0,0,0,0,'flee'],deer:['驯鹿',50,3.5,4.5,0,0,0,0,'flee'],
    sweeper:['清洁机器人',43,3.9,6,3.7,.38,1.5,8,'dash'],
    scanner:['巡检探照机',38,3,8.5,7,.72,3,0,'alert'],
    fork:['机械叉车',87,2.9,8.4,6.5,.72,2.4,21,'dash'],
    hermit:['寄居蟹',42,2.9,2.8,1.45,.29,1.3,12,'bite'],
    gull:['海鸥',31,4.3,7,4.25,.44,1.7,9,'dash'],
    fisher:['捕捞机械',63,2.65,8,6.5,.61,2.5,8,'net'],
    riot:['防暴执行者',130,3.25,7.5,3.45,.53,1.9,19,'dash'],
    carrier:['重型搬运机',159,2.35,8.5,6.5,.82,2.1,26,'crate'],
    medic:['医疗处置机',97,3.15,8,6.5,.58,2.3,12,'dart'],
    rockcrab:['岩壳巨蟹',145,2.75,7,4.5,.63,2,22,'dash'],
    warden:['典狱长',1500,2.06,14,11,.66,1.12,38,'lockdown'],
    quixote:['堂吉诃德',1560,0,36,12,1.4,1.1,25,'wing'],
    seven:['七号',1500,5.6,32,3,.75,1.15,26,'plow'],
    stag:['枝角鹿',65,4.55,8.3,5.1,.53,1.62,15,'dash'],
    sawbot:['伐木机',152,3.15,8.4,2.86,.65,1.95,26,'sweep'],
    thornboar:['棘背野猪',84,3.95,7.8,4.55,.6,1.85,17,'dash'],
    reaper:['收割机',137,2.5,9,7,.74,2.2,17,'barrage'],
    tern:['白尾燕鸥',38,4.75,8.5,5.2,.45,1.56,10,'dash'],
    reefcrab:['礁钳蟹',146,2.85,7.5,3.2,.68,2.12,23,'pincer'],
    tideRay:['幽帆鳐',38,3.6,10,3.45,.56,1.95,10,'dash'],
    tideBell:['鸣灯水母',32,2.3,10,4.35,.75,2.6,7,'dart'],
    tideMaw:['裂潮螯',68,2.5,10,2.25,.72,2.12,14,'pincer'],
    tideHound:['缝脊猎犬',59,4.65,10,4.35,.47,1.58,15,'dash'],
    tideBloom:['肉蕊花',51,1.95,10,6.3,.81,2.48,12,'barrage'],
    tideGiant:['抱臂巨躯',138,2.66,10,2.42,.91,2.24,26,'maul'],
    goldGuardian:['金爪守卫兽',104,4.85,8.6,5.2,.42,1.25,17,'dash'],
    goldDigger:['掘金尸鬼',82,3.8,8.6,6.5,.48,1.36,12,'goldFan'],
    goldRider:['亡灵骑士',164,4.65,9.5,7,.56,1.56,24,'dash'],
    goldLord:['黄金卿 埃尔德里奇',1540,2.18,15,15,.67,.94,31,'goldFan']
  };
  const coastalTide=['tideRay','tideBell','tideMaw'];
  const tideKinds=['tideHound','tideBloom','tideGiant',...coastalTide];
  const wild=new Set(['seven','wolf','boar','bear','owl','alpha','deer','hare','gull','rockcrab','hermit','stag','thornboar','tern','reefcrab',...tideKinds]);
  const trophies=k=>k==='owl'||k==='gull'?{plume:2}:k==='rockcrab'||k==='hermit'?{carapace:k==='rockcrab'?4:1}:
    k==='stag'?{pelt:3}:k==='thornboar'?{pelt:2,fang:2}:k==='tern'?{plume:3}:k==='reefcrab'?{carapace:5}:
    k==='tideRay'?{pelt:1,fang:1}:k==='tideBell'?{magicCrystal:1}:k==='tideMaw'?{carapace:2}:
    k==='tideHound'?{pelt:2,fang:2}:k==='tideBloom'?{magicCrystal:1,herb:2}:k==='tideGiant'?{carapace:3,fang:2}:
    k==='alpha'||k==='bear'?{pelt:4,fang:2}:k==='wolf'||k==='boar'?{pelt:1,fang:1}:{pelt:1};
  const isBoss=k=>k==='quixote'||k==='seven'||k==='frostEye'||k==='warden'||k==='goldLord';
  const elite=k=>TYPES[k]?.hp>=120||k==='medic';
  for(const [kind,[name,hp,speed,sight,reach,tell,delay,damage,skill]] of Object.entries(roster))
    TYPES[kind]={name,hp,speed,sight,reach,tell,delay,damage,skill,radius:kind==='quixote'?2.28:isBoss(kind)?.7:kind==='goldRider'?.5:hp>=120?.4:.29};
  const frostEye = c => c.enemies.find(e => isBoss(e.kind) && e.hp>0);

  const dist = (a, b) => hypot(a.x - b.x, a.z - b.z);
  // Reject distant bodies before measuring exact range. Keep the original
  // roster order for ties, piercing shots and same-tick reinforcements.
  const inBox = (a,b,r) => abs(a.x-b.x)<=r && abs(a.z-b.z)<=r;
  const maxEnemyRadius = max(...Object.values(TYPES).map(s=>s.radius));
  const alive = a => a.hp>0;
  const eyeInView = (e,p,sight) => e?.alert > 0 && dist(e,p) <= TYPES[e.kind].sight && sight.visible(e);
  // Navigation is host-only. Keep the combat snapshot plain JSON for co-op.
  const navigation = new WeakMap();
  const swingSound=(kind,weapon)=>weapon==='unarmed'?'punch':kind==='sweep'?'slash':kind;
  const attackState = () => ({ cooldown: 0, combo: 0, saved:0, lastSwing: -10, warned: false,
    down:false, altDown:false, side:0, buffered:null, swing:null,kick:0,drift:0 });
  function resetHands(c){c.hands=[attackState(),attackState()]}
  // Animation and collision share one clock. Sweep the interval between
  // physics ticks so a fast tip doesn't skip a target on a slow frame.
  function stroke(combo,attack,weapon='sword',swing){
    if(!attack)return null;
    const profile=World.attacks[weapon],move=profile.steps[combo];
    if(swing?.rotating)return {kind:'spin',motion:move.motion,wind:1,cut:swing.cut,recover:swing.spent?1:0,step:0};
    // The cooldown already accounts for combo timing and attack speed. Map
    // each swing to 8 parts anticipation, 3 parts contact and 10 parts recovery.
    const {motion,kind}=move,phase=(1-attack)*21;
    const wind=min(1,phase/8),cut=max(0,min(1,(phase-8)/3)),recover=max(0,(phase-11)/10);
    const from=swing?.from;
    return {kind,wind,cut,recover,motion,tip:motion?.tip??profile.tip,step:combo,chain:!!from,link:from?wind:0,
      previous:from&&profile.steps[combo-1],fromCut:from?.cut??0,fromRecover:from?.recover??0,fromTurn:from?.turn??0}
  }
  function drawPose(seconds,elapsed){
    return {seconds,level:elapsed+1e-8>=seconds?1:elapsed/seconds,fullAge:max(0,elapsed-seconds)}
  }
  function preview(t,weapon='sword'){
    const profile=World.attacks[weapon],spec=attackSpec(weapon);
    const {steps,link=0,charge}=profile,delay=spec?.delay??.48;
    if(profile.spinThrow){
      const {period}=profile.spinThrow;
      t%=2*period+1;
      return t<2*period?{attack:1,stroke:stroke(0,1,weapon,{rotating:true,cut:t/period})}:
        {attack:0,weapon:null,flight:t-2*period}
    }
    if(profile.mode!=='melee'){
      const duration=min(.64,delay),hold=charge?charge.seconds+.32:0;
      t%=hold+duration+.56;
      if(t<hold)return {charge:drawPose(charge.seconds,t),attack:0};
      t-=hold;
      return {attack:max(0,1-t/duration),kick:(spec?.kick||0)*Math.exp(-12*t)}
    }
    t%=steps.reduce((sum,step)=>sum+(step.duration??delay),0)+.53;
    let from;
    for(const [i,step] of steps.entries()){
      const last=i===steps.length-1,duration=(step.duration??delay)+(last?i*link:0);
      const d=duration-(last?0:link);
      if(t+1e-8<d){
        const attack=1-t/duration;
        return {attack,stroke:stroke(i,attack,weapon,{duration,from})}
      }
      if(link&&!last)from=stroke(i,link/duration,weapon);
      t=max(0,t-d)
    }
    return {attack:0,stroke:null}
  }
  function unit(x, z) {
    const n = hypot(x, z);
    return n > .00001 ? [x / n, z / n] : [0, 1];
  }
  // Keep the stage in the shared snapshot. Legacy saves have no stage.
  // Enemy HP is scaled once at spawn, damage only on impact (including
  // delayed hazards, volleys in flight and machine/wildlife skirmishes).
  const stageStats=(stage=1)=>({hp:1.3**(stage-1),damage:1.2**(stage-1)});
  const enemyDamage=(c,base)=>round(base*stageStats(c.stage).damage);
  function create(map, paired = false) {
    const c = { w: map.w, h: map.h, stage:map.stage??1, expedition:!!map.id,snow:map.theme==='snow', enemies: [], shots: [], fx: [], summons:[], pools:[], clock: 0, serial: 0,
      weapon: 'unarmed', weapon2: 'unarmed', hands: [attackState(), attackState()] };
    if(map.id==='windfarm'&&map.mill)c.mill={x:map.mill[0],z:map.mill[1],released:false};
    if(map.id==='nursery')c.grove=Seven.create(map);
    if(map.id==='goldrealm')c.goldrealm=true;
    for (const e of map.enemies || []) {
      const enemy = spawn(c, e.x, e.z, e.kind);
      if(e.kind==='seven'){enemy.dx=-.35;enemy.dz=.937}
      if(e.patrol)enemy.patrol={x:e.x,z:e.z};
      if (paired && isBoss(e.kind)) enemy.hp = enemy.maxHp = enemy.hp * 1.5;
    }
    return c;
  }
  function spawn(c, x, z, kind = 'crawler') {
    const hp = round(TYPES[kind].hp*(c.snow&&kind!=='frostEye'?1.25:1)*stageStats(c.stage).hp), id = ++c.serial;
    const e = { kind, x, z, hp, maxHp: hp, id, dx: 0, dz: 1, moving: false,
      hurt: 0, attack: 0, alert: 0, cooldown: .35, charge: null, stride: id * 3.7 };
    if (isBoss(kind)) Object.assign(e, { anchor: {x,z}, enraged:false, lastSkill:'' });
    // Count the gold at the spawn point only. Chasing a player to the beach
    // must not clear stacks, and reinforcements follow the same rule.
    if(c.goldrealm&&kind!=='goldLord')e.goldCurse=min(goldLimit,max(1,round(24-hypot(x-112,z-92)/4)));
    c.enemies.push(e);
    return e;
  }

  // Search a small ring of connected outdoor tiles. Never place an attacker
  // behind a sealed door, across a cliff or on top of a second player.
  function tideApproaches(w,p,party,rotation){
    const start=w.tile(round(p.x),round(p.z));
    if(!start)return [];
    const queue=[start],visited=new Set(queue),sectors=[],[sx,sz]=w.map.spawn;
    function visit(t,x,z){
      const next=w.tile(x,z);
      if(!next||visited.has(next)||w.solid(x,z)||w.sheltered(x,z)||
        !w.connected(t.x,t.z,x,z)||dist(next,p)>9)return;
      visited.add(next);queue.push(next)
    }
    for(const t of queue){
      const {x,z}=t;
      visit(t,x-1,z);visit(t,x+1,z);visit(t,x,z-1);visit(t,x,z+1);
      const d=dist(t,p);
      if(d<5.5||t.incline||hypot(x-sx,z-sz)<7||party.some(a=>dist(t,a)<5))continue;
      const angle=(atan2(z-p.z,x-p.x)-rotation)*8/TAU;
      const i=round(angle)&7,score=abs(d-7)+abs(angle-round(angle))*2;
      if(!sectors[i]||score<sectors[i].score)sectors[i]={x,z,score}
    }
    return [0,4,2,6,1,5,3,7].map(i=>sectors[i]).filter(Boolean)
  }
  // Only the host schedules waves. Saving the next deadline on the combat
  // clock avoids burst spawns after a reload or time spent underground.
  function tideWave(c,w,sky,players,allies){
    if(c.tideEvent&&(sky.kind!=='highTide'||c.tideEvent.id!==sky.tideId)){
      c.enemies=c.enemies.filter(e=>!e.fromTide);
      c.shots=c.shots.filter(s=>!s.fromTide);
      delete c.tideEvent
    }
    if(sky.kind!=='highTide'||w.home)return;
    const event=c.tideEvent??={id:sky.tideId,wave:0,next:c.clock+2};
    for(const e of c.enemies)if(e.fromTide){
      e.opacity=min(1,c.clock-e.arrival,sky.tideLeft/1.5);
      // Break off before becoming hard to see. Do not release a queued
      // attack while the last of the creature is fading into the rain.
      if(sky.tideLeft<=1.5&&!e.withdrawing){
        const p=players[e.pursuit]||players[0];
        [e.dx,e.dz]=unit(e.x-p.x,e.z-p.z);
        e.charge=e.rush=null;e.withdrawing=true
      }
    }
    if(c.clock<event.next||sky.tideLeft<10)return;
    const outdoors=players.filter(p=>p.hp>0&&!w.sheltered(p.x,p.z));
    if(!outdoors.length){event.next=c.clock+2;return}
    const party=players.concat(allies);
    c.enemies=c.enemies.filter(e=>!e.fromTide||party.some(a=>dist(a,e)<22));
    const active=c.enemies.filter(e=>e.fromTide);
    const remaining=(players.length===2?7:5)-active.length;
    // Alternate who gets the fourth pursuer when both players are exposed.
    // The pair still shares a single cap, including survivors of earlier waves.
    if(outdoors.length===2&&event.wave%2)outdoors.reverse();
    const perPlayer=outdoors.length===2?4:5;
    // Stagger the heavy arrival across waves. Co-op gets the same one
    // giant limit, even if the players are standing on opposite beaches.
    const pool=c.stage>=2?tideKinds:coastalTide;
    let giant=active.some(e=>e.kind==='tideGiant');
    let cursor=c.stage>=2?(event.wave*5)%pool.length:event.wave%pool.length;
    let count=0;
    for(const p of outdoors){
      const limit=min(remaining,count+perPlayer);
      if(count>=limit)break;
      const rotation=(event.wave*2.4+.3)+players.indexOf(p)*PI/4;
      for(const t of tideApproaches(w,p,party,rotation)){
        if(c.enemies.some(e=>dist(t,e)<1.65)||w.near(t.x,t.z,1).some(o=>!o.gone&&dist(t,o)<.8))continue;
        let kind=pool[cursor++%pool.length];
        if(kind==='tideGiant'&&giant)kind=pool[cursor++%pool.length];
        if(kind==='tideGiant')giant=true;
        const e=spawn(c,t.x,t.z,kind);
        [e.dx,e.dz]=unit(p.x-t.x,p.z-t.z);
        Object.assign(e,{fromTide:true,arrival:c.clock,opacity:0,alert:7,pursuit:players.indexOf(p),cooldown:1.5});
        if(++count>=limit)break
      }
    }
    if(count)event.wave++;
    event.next=c.clock+(count?22:4)
  }

  // Test the actual body width so a follower cannot slide through diagonal gaps.
  function free(solid, x, z, r) {
    return !solid(x - r, z - r) && !solid(x + r, z - r)
        && !solid(x - r, z + r) && !solid(x + r, z + r);
  }
  function clear(a, b, solid, radius = 0) {
    // The three-by-three foundation is the target itself. Preserve
    // intervening cover and the height check outside the masonry.
    const tower=a.kind==='quixote'?a:b.kind==='quixote'?b:null;
    const n = Math.ceil(dist(a, b) * 7);
    let u=a.x,v=a.z;
    for (let i = 1; i <= n; i++) {
      const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n;
      if(tower&&max(abs(x-tower.x),abs(z-tower.z))<1.5+radius){u=x;v=z;continue}
      if (radius ? !free(solid, x, z, radius) : solid(x, z)) return false;
      if(solid.connected&&!solid.connected(u,v,x,z))return false;
      u=x;v=z;
    }
    return true;
  }
  // A single reverse flood per target is shared by every pursuer. The nearest
  // visible waypoint is recomputed as doors open or the target changes tile.
  function field(c, goal, solid, origin) {
    const w = c.w, h = c.h, start = round(goal.z) * w + round(goal.x);
    if (!navigation.has(c)) navigation.set(c, new WeakMap());
    const fields = navigation.get(c);
    let cached = fields.get(goal);
    if (!cached) {
      cached = { next:new Int32Array(w*h), queue:new Int32Array(w*h) };
      fields.set(goal,cached);
    }
    const {next,queue}=cached;
    if (cached.start !== start || cached.until <= c.clock) {
      next.fill(-1);
      next[start]=queue[0]=start;
      Object.assign(cached,{start,until:c.clock+.45,head:0,tail:1});
    }
    // Stop as soon as this pursuer has a route. Later pursuers can resume
    // the same breadth-first search without visiting the full island.
    let {head,tail}=cached;
    while (head < tail && next[origin]===-1) {
      const pos = queue[head++], x = pos % w, z = (pos / w) | 0;
      for (let i = 0; i < 4; i++) {
        const a = x + (i === 0) - (i === 1), b = z + (i === 2) - (i === 3);
        if (a < 0 || b < 0 || a >= w || b >= h) continue;
        const key = a + b * w;
        if (next[key] !== -1) continue;
        if (solid(a, b)) { next[key] = -2; continue; }
        if(solid.connected&&!solid.connected(x,z,a,b))continue;
        next[key] = pos;
        queue[tail++] = key;
      }
    }
    cached.head=head;cached.tail=tail;
    return next;
  }
  function waypoint(c, a, b, solid, radius) {
    if (!c.w||clear(a, b, solid, radius)) return b;
    let i = round(a.x) + round(a.z) * c.w, to = { x: round(a.x), z: round(a.z) };
    const next = field(c, b, solid, i);
    if (next[i] < 0) return a;
    for (let n = 0; n < 5 && i !== next[i]; n++) {
      i = next[i];
      const p = { x: i % c.w, z: (i / c.w) | 0 };
      if (!clear(a, p, solid, radius)) break;
      to = p;
    }
    return to;
  }
  function move(a, vx, vz, solid, radius) {
    const x = a.x, z = a.z;
    if (free(solid, x + vx, z, radius)&&(!solid.connected||solid.connected(x,z,x+vx,z))) a.x += vx;
    if (free(solid, a.x, z + vz, radius)&&(!solid.connected||solid.connected(a.x,z,a.x,z+vz))) a.z += vz;
    a.moving = abs(a.x - x) + abs(a.z - z) > .00001;
    if (a.moving) [a.dx, a.dz] = unit(a.x - x, a.z - z);
  }
  function follow(c, f, p, solid, dt, gap=.83) {
    f.inv = max(0, (f.inv || 0) - dt);
    f.hurt = max(0, (f.hurt || 0) - dt * 4);
    f.moving = false;
    const d = dist(p, f);
    if (d < gap && clear(f, p, solid)) return;
    const to = waypoint(c, f, p, solid, .17), step = min(dist(f, to), dt * goldSpeed(f) * min(5.8, 2.1 + d * 1.42));
    const [x, z] = unit(to.x - f.x, to.z - f.z);
    move(f, x * step, z * step, solid, .17);
  }

  // A follower navigates to the correct end of the stairs on its own floor,
  // then uses the same slope and rail constraints as the person ahead.
  const landings=new WeakMap();
  function onDeck(w,a){
    if(!w||!a.y)return false;
    const h=w.houseAt?.(a.x,a.z);
    return !!(h?.loft||h?.decks)
  }
  function escort(c,f,p,env,dt){
    followLeader(c,f,p,env,dt);
    const w=env.building;
    if(w?.heightAt&&!onDeck(w,f))f.y=w.heightAt(f.x,f.z)
  }
  function followLeader(c,f,p,env,dt){
    const w=env.building;
    const upstairs=onDeck(w,f);
    if(!upstairs&&!onDeck(w,p))return follow(c,f,p,env.solid,dt);
    const {half,top}=World.flight;
    const h=upstairs?w.houseAt(f.x,f.z):w.houseAt(p.x,p.z);
    const together=w.houseAt(p.x,p.z)===h;
    const y=upstairs?f.y:0,target=together?p.y||0:0,wall=y?(x,z)=>w.deckSolid(x,z,y):env.solid;
    // Clear the last riser before switching back to the wider navigation
    // probe. Otherwise the trailing corner can catch the edge of the well.
    if(h.decks&&y%top===0&&f.z<h.z-h.d+2){
      const at=h.flights.find((x,i)=>Math.abs(f.x-x)<half+.19&&
        (y===(i-2)*top&&f.x<x&&target<=y||y===(i-1)*top&&f.x>x&&target>=y));
      if(at!=null){
        const dx=Math.sign(f.x-at),x=f.x+dx*min(.08,4.15*dt*goldSpeed(f));
        if(w.footing(f,x,f.z)===y){Object.assign(f,{x,dx,dz:0,moving:true});return}
      }
    }
    if(y===target&&y%top===0)return follow(c,f,p,wall,dt);
    if(!landings.has(h))landings.set(h,(h.flights||[h.x]).map(x=>
      [-1,1].map(s=>({x:x+s*(half+.54),z:h.z-h.d+1.21}))));
    const stair=y%top?Math.floor(y/top):y/top-(target<y?1:0);
    const ends=landings.get(h)[stair+(h.decks?2:0)],start=ends[+(target<y)];
    if(y%top===0&&dist(f,start)>.55)return follow(c,f,start,wall,dt,.1);
    f.inv=max(0,(f.inv||0)-dt);f.hurt=max(0,(f.hurt||0)-dt*4);f.moving=false;
    const to=target>stair*top&&target<(stair+1)*top?p:ends[+(target>y)];
    if(to===p&&dist(f,p)<.76)return;
    const [dx,dz]=unit(Math.abs(start.z-f.z)>.26?0:to.x-f.x,start.z-f.z);
    for(let left=dt*4.15*goldSpeed(f);left>0;left-=.065){
      const d=min(.065,left),x=f.x+dx*d,z=f.z+dz*d,y=w.footing(f,x,z);
      if(y==null)break;
      Object.assign(f,{x,z,y,dx,dz,moving:true})
    }
  }

  function effect(c, type, pos, life, attrs) {
    c.fx.push({ type, x: pos.x, z: pos.z, life, age: 0, ...attrs });
  }
  // Only confirmed enemy hits create feedback. The pose holds for a few frames
  // while the collision sweep, cooldown and buffered input keep their own timing.
  function attackPose(hand,attack,clock){
    const stop=hand?.swing?.stop;
    if(!stop)return attack;
    const t=min(1,max(0,(clock-stop.at-stop.hold)/stop.release));
    return stop.pose+(attack-stop.pose)*t*t*(3-2*t)
  }
  // A pellet spread may strengthen an impulse, but cannot restart the
  // stagger. The archive guardian holds its position and its cast timing.
  function stagger(e,dx,dz,hold,travel,volley,slot){
    if(!e.hp||e.frozen>0||isBoss(e.kind))return;
    const r=e.recoil;
    if(r){
      if(r.slot===slot&&r.volley===volley){
        r.dx=dx;r.dz=dz;
        r.travel=max(r.travel,travel);
        r.hold=max(r.hold,hold)
      }
      return
    }
    e.recoil={dx,dz,hold,travel,volley,slot,age:0,moved:0}
  }
  function recoil(e,solid,dt){
    const r=e.recoil;
    const start=max(0,r.age-r.hold);
    r.age+=dt;
    const end=max(0,r.age-r.hold);
    if(end>start&&r.travel){
      const mobility=e.kind==='guard' ? .44 : e.kind==='drone'?1.15:1;
      const distance=max(0,r.travel*mobility*(1-Math.exp(-23*end))-r.moved);
      r.moved+=distance;
      // Sweep in short steps even on a slow frame. Do not turn an enemy
      // away from the direction it locked when its attack began.
      const steps=Math.ceil(distance/.045),radius=TYPES[e.kind].radius*.69;
      for(let i=0;i<steps;i++){
        const x=e.x+r.dx*distance/steps,z=e.z+r.dz*distance/steps;
        if(solid(x,z)||!free(solid,x,z,radius)||solid.connected&&!solid.connected(e.x,e.z,x,z)){r.travel=0;break}
        e.x=x;e.z=z
      }
    }
    if(r.age>=.22)e.recoil=null;
    return end-start
  }
  function hitFeedback(c,env,e,damage,before,impact){
    const {kind,slot=0,melee=false,weapon=kind,volley=c.clock}=impact,dead=!e.hp;
    const hand=c.hands[slot],spell=magic[kind],pupil=kind==='frostPupil';
    let [dx,dz]=unit(impact.dx,impact.dz);
    const sameVolley=f=>f.target===e.id&&f.slot===slot&&f.kind===kind&&f.volley===volley&&f.age<.13;
    const number=c.fx.find(f=>f.type==='number'&&sameVolley(f));
    const spark=number&&c.fx.find(f=>f.type==='spark'&&sameVolley(f));
    if(spark){
      // Match the net direction of a spread rather than its first pellet.
      [dx,dz]=unit(spark.dx*number.damage+dx*damage,spark.dz*number.damage+dz*damage)
    }
    const total=damage+(number?.damage||0);
    const light=!!spell?.life||total<22||weapon==='dagger';
    const heavy=!light&&(total>=54||kind==='spin'||kind==='fireball'||World.armory[weapon]?.branch==='重武器');
    const sound=kind==='punch'?'punchHit':spell||pupil?'magicHit':heavy?'heavyHit':melee?'meleeHit':'rangedHit';
    const hold=light ? .012 : heavy ? .09 : kind==='cleave' ? .058 : .045;
    const power=min(1.5,(light ? .52 : heavy?1.06:.78)+total*.005+(melee ? .095 : 0)+(dead ? .18 : 0));
    const travel=power*(light ? .15 : heavy ? .48 : kind==='cleave' ? .35 : .265);
    const attrs={target:e.id,slot,kind,volley};
    if(impact.guarded)attrs.guarded=true;
    const boss=isBoss(e.kind),drone=e.kind==='drone',guard=e.kind==='guard';
    const y=boss ? 1.44 : drone ? 1.03 : guard ? .92 : .46;
    const old=e.hitReact;
    e.hitReact={dx,dz,power,hold,heavy,light,age:0,at:c.clock,before:old&&old.age<.07?old.before:before};
    stagger(e,dx,dz,hold,travel,volley,slot);
    if(number){
      // Pellets still deal their individual damage. Share the readout and the burst.
      number.damage=total;number.big=dead;number.power=power;
      if(spark){Object.assign(spark,{power,hold,sound,dx,dz,big:dead});if(dead)spark.life=.42}
    }else{
      const last=c.fx.findLast(f=>f.type==='number'&&f.target===e.id);
      const lane=last&&last.age<.36?(last.lane===1?-1:1):0;
      effect(c,'spark',e,dead ? .42 : .27,{...attrs,dx,dz,y,power,hold,sound,melee,big:dead,hostile:false});
      effect(c,'number',e,.65,{...attrs,damage,damageType:Damage.typeOf(kind),lane,power,big:dead,hostile:false,y:boss?4.0:guard||drone?2.82:2.06});
      if(melee&&!hand.swing?.stop)env.sound(sound)
    }
    if(dead&&(melee||number?.age>0))env.sound('killHit');
    // An autonomous hit must never freeze the wielder's current swing.
    if(spell?.life||pupil||impact.echo)return;
    const prev=hand.impact;
    if(melee&&hand.swing){
      if(hand.swing.stop&&prev?.volley!==volley)return;
      hand.swing.stop??={at:c.clock,pose:env.player.attack,hold,release:light ? .035 : heavy ? .092 : .065}
    }
    if(prev&&prev.volley===volley){
      // Upgrade the same camera impulse in place, without kicking it twice.
      prev.dead||=dead;
      if(power>prev.power)Object.assign(prev,{power,hold,sound,heavy,light,dx,dz})
    }else if(!prev||c.clock-prev.at>.055||dead&&!prev.dead||power>prev.power&&!prev.dead){
      hand.impact={at:c.clock,dx,dz,power,sound,dead,weapon,kind,melee,light,heavy,hold,volley}
    }
  }
  // Timed item effects live on the wearer, not the inventory or one dungeon
  // floor. Changing a slot or taking the lift must not reset a cooldown.
  function tickAccessories(c,env,dt){
    const {player:p,pack}=env;
    if(p.cuffsCd>0)p.cuffsCd=max(0,p.cuffsCd-dt);
    if(p.pupilCd>0)p.pupilCd=max(0,p.pupilCd-dt);
    if(p.hp<=0||p.hp>=p.maxHp||!wears(pack,'pocketHeater')){
      delete p.warmth;
      return
    }
    p.warmth=(p.warmth||0)+dt;
    if(p.warmth>=2-1e-8){
      const heal=Math.floor((p.warmth+1e-8)/2);
      p.hp=min(p.maxHp,p.hp+heal);
      p.warmth=p.hp===p.maxHp?0:max(0,p.warmth-2*heal)
    }
  }
  function cuffsHit(c,env,slot){
    const p=env.player;
    if(p.cuffsCd>1e-8||!wears(env.pack,'brokenCuffs'))return;
    p.cuffsCd=5;
    const damage=World.scaledDamage(20,World.bonus(env.pack,'physical')+World.foodBonus(env.profile).damage);
    effect(c,'blast',p,.4,{radius:3});env.sound('heavyHit');
    for(const e of c.enemies){
      if(e.hp<=0||dist(e,p)>3||!clear(p,e,env.solid))continue;
      const [dx,dz]=unit(e.x-p.x,e.z-p.z);
      if(!strike(c,env,e,damage,false,{kind:'brokenCuffs',slot,dx,dz,volley:c.clock}))continue;
      stagger(e,dx,dz,.09,.94,c.clock,slot)
    }
  }
  function outgoingDamage(c,env,actor,damage,impact){
    const {pack}=env;
    if(!pack)return damage;
    const direct=!impact.echo&&!magic[impact.kind]?.life&&impact.kind!=='frostPupil'&&impact.kind!=='brokenCuffs';
    // One roll per target and attack. Pellets sharing a volley also share
    // the damage number created by hitFeedback on the first impact.
    if(direct&&actor.kind!=='goldLord'&&wears(pack,'goldElixir')&&(actor.goldCurse||0)<goldLimit&&
       !c.fx.some(f=>f.type==='number'&&f.target===actor.id&&f.slot===impact.slot&&f.volley===impact.volley)&&
       Math.random()<.5)gild(c,actor);
    if(direct&&impact.melee&&wears(pack,'captainTassel')){
      const hand=c.hands[impact.slot];
      const stacks=hand.tasselUntil>=c.clock?hand.tassel:0;
      damage*=1+stacks*Damage.tasselBonus;
      hand.tassel=min(Damage.tasselCap,stacks+1);hand.tasselUntil=c.clock+2
    }
    if(actor.poisonTicks)damage*=1+Damage.poisonBonus(pack,impact.weapon);
    return round(damage)
  }
  // Refresh the remaining ticks without postponing the next one on rapid hits.
  // Keep the originating player's index, never an actor reference in saved state.
  function poison(actor,slot,total){
    // Snapshot the applied dose. Refreshes preserve the tick clock and
    // fractional progress, so fast knives cannot reset small bonuses.
    if(total!=null){
      actor.poisonTotal=total;
      actor.poisonCarry??=0
    }else{
      delete actor.poisonTotal;delete actor.poisonCarry
    }
    actor.poisonTicks=World.poison.seconds;
    if(slot!=null)actor.poisonSlot=slot;
    actor.poisonNext??=1
  }
  const spreadsPoison=pack=>wears(pack,'sampleVial');
  function spreadPoison(c,env,actor,slot){
    if(!env)return;
    // A teammate landing the finishing blow must not suppress the poisoner's
    // effect. Check the current equipment of the two relevant players only.
    if(!spreadsPoison(env.pack)){
      if(actor.poisonSlot==null||actor.poisonSlot===slot||!spreadsPoison(env.otherPack))return;
      slot=actor.poisonSlot
    }
    for(const e of c.enemies){
      if(e===actor||e.hp<=0||dist(actor,e)>2||!clear(actor,e,env.solid))continue;
      poison(e,slot,actor.poisonTotal);
      effect(c,'aura',e,.38,{kind:'slime'})
    }
  }
  // Periodic hits share kill attribution and do not stagger or proc on-hit effects.
  function periodicDamage(actor,tick,c,env,source,kind='poisonPotion'){
    const damage=min(tick,c?actor.hp:max(0,actor.hp-1));
    if(!damage)return;
    actor.hp-=damage;
    if(c)effect(c,'number',actor,.7,{damage,damageType:Damage.typeOf(kind),hostile:!env,y:env?2.2:1.75,
      ...(kind==='burn'?{kind,slot:source.slot,target:actor.id,lane:-1}:{poison:true})});
    if(env&&!actor.hp){
      actor.hitReact={dx:0,dz:0,power:0,hold:0,age:0,at:c.clock,before:damage};
      const slot=source?.slot??actor.poisonSlot??0;
      if(actor.poisonTicks!=null)spreadPoison(c,slot===1?env.partner:env,actor,slot);
      defeat(c,source?.slot===1&&env.partner?env.partner:env,actor)
    }
  }
  function ignite(c,e,slot,total){
    // Keep the next tick and rounding remainder through rapid strikes. Only
    // the newest torch supplies the damage and receives credit for the kill.
    const burn=e.burn??={next:c.clock+1,carry:0};
    burn.slot=slot;burn.total=total;burn.ticks=World.armory.torch.burnSeconds
  }
  function tickBurn(c,env,e){
    const burn=e.burn,seconds=World.armory.torch.burnSeconds;
    while(e.hp>0&&burn.ticks&&burn.next<=c.clock+1e-8){
      burn.next++;burn.ticks--;
      const due=burn.total+burn.carry,tick=round(due/seconds);
      burn.carry=due-tick*seconds;
      periodicDamage(e,tick,c,env,burn,'burn')
    }
    if(!e.hp||!burn.ticks)delete e.burn
  }
  function tickPoison(actor,dt,c,env,pack,immune=false){
    if(!actor.poisonTicks)return;
    actor.poisonNext-=dt;
    while(actor.hp>0&&actor.poisonTicks&&actor.poisonNext<=1e-8){
      actor.poisonNext+=1;
      actor.poisonTicks--;
      if(immune)continue;
      let tick=World.poison.damage;
      if(actor.poisonTotal!=null){
        const due=actor.poisonTotal+(actor.poisonCarry||0);
        tick=round(due/World.poison.seconds);
        actor.poisonCarry=due-tick*World.poison.seconds
      }
      periodicDamage(actor,tick,c,env)
    }
    if(!actor.hp||!actor.poisonTicks){
      delete actor.poisonTicks;
      delete actor.poisonNext;
      delete actor.poisonSlot;delete actor.poisonTotal;delete actor.poisonCarry
    }
  }
  function practiceSolid(w,p){
    return (x,z)=>{
      const floor=w.floor(x,z,p.y);
      if(floor==null||floor>p.y)return true;
      const o=w.obstacle(x,z,0);
      return !!o&&o.y<=p.y+1
    }
  }
  // An explicit click names a patch of ground. Without one, choose an enemy
  // as other ranged weapons do, or throw straight ahead if none is in sight.
  function poisonArc(c,env,aim){
    const {player:p,solid,building}=env;
    if(p.hp<=0||onDeck(building,p)||aim&&(!Number.isFinite(aim.x)||!Number.isFinite(aim.z)))return;
    const {range,radius}=World.poison;
    if(!aim&&c)aim=facing(c,{...env,aim:null},false,range)[2];
    const [dx,dz]=aim?unit(aim.x-p.x,aim.z-p.z):unit(p.dx,p.dz);
    const reach=aim?min(range,dist(p,aim)):range,steps=Math.ceil(reach*10);
    let {x,z}=p;
    for(let i=1;i<=steps;i++){
      const u=p.x+dx*reach*i/steps,v=p.z+dz*reach*i/steps;
      if(solid(u,v)||solid.connected&&!solid.connected(x,z,u,v))break;
      x=u;z=v
    }
    const duration=.29+hypot(x-p.x,z-p.z)*.067;
    const y=building?.heightAt?.(x,z)??p.y??0;
    const flight={x:p.x,z:p.z,y:(p.y??building?.heightAt?.(p.x,p.z)??0)+1.05,duration};
    return {x,z,y,radius,flight}
  }
  // The landing time also drives the guest's animation, so neither the
  // bottle nor the pool needs a per-frame packet.
  function throwPoison(c,env,slot,hand,side,weaponId,aim){
    const arc=poisonArc(c,env,aim);
    if(!arc)return;
    if(!env.poseOnly&&!env.practice){
      if(env.spendAmmo){
        if(!env.spendAmmo('poisonPotion',weaponId))return
      }else env.bag.poisonPotion--
    }
    commitSide(hand,side);
    const p=env.player;
    if(dist(p,arc)>.01)[p.dx,p.dz]=unit(arc.x-p.x,arc.z-p.z);
    p.attack=1;
    hand.cycle=hand.cooldown=World.poison.delay;
    attackSound(c,hand,env,'fishCast');
    if(!env.poseOnly)(c.pools??=[]).push({...arc,slot,at:c.clock+arc.flight.duration,
      life:World.poison.poolSeconds,damage:Damage.poolDamage(env.pack)})
  }
  function tickPools(c,dt,env){
    const heightAt=env.building?.heightAt;
    for(const f of c.pools){
      const age=c.clock-f.at+1e-8;
      if(age<0)continue;
      if(age<dt)env.sound('pawSplash');
      // Count whole seconds crossed, including the final one on expiration.
      const ticks=Math.floor(min(f.life,age))-Math.floor(max(0,age-dt));
      if(ticks<=0)continue;
      for(const e of c.enemies){
        if(e.hp<=0||dist(f,e)>f.radius||abs((e.y??heightAt?.(e.x,e.z)??0)-f.y)>.65||!clear(f,e,env.solid))continue;
        periodicDamage(e,f.damage*ticks,c,env,f)
      }
    }
    c.pools=c.pools.filter(f=>c.clock+1e-8<f.at+f.life)
  }
  // Flat armour applies once per hit after stage and weapon modifiers.
  // A shield can absorb the last point. Negative affixes increase the hit.
  const afterArmor=(damage,armor)=>max(1,damage-armor);
  function braced(e){
    return (e.kind==='warden'||e.kind==='frostEye')&&e.alert>0&&!e.recovery&&!e.frozen&&
      e.charge?.skill!=='overload'&&e.charge?.skill!=='overheat'
  }
  function strike(c, env, actor, damage, hostile, impact) {
    if(hostile&&actor.dash>0&&impact?.melee&&!actor.tagDodge){
      const owner=actor===env.player?env:actor===env.partner?.player?env.partner:null;
      if(owner&&wears(owner.pack,'sevenTag')){
        actor.tagDodge=true;
        actor.energy=min(World.maxEnergy(owner.pack,owner.profile),actor.energy+6)
      }
    }
    if (actor.hp <= 0 || actor.inv > 0 || actor.kind==='seven'&&actor.air>1.7&&impact?.melee) return;
    if(hostile&&env.godMode&&actor===env.player)return;
    if(!hostile&&impact)damage=outgoingDamage(c,env,actor,damage,impact);
    if(!hostile&&impact&&impact.kind!=='brokenCuffs'){
      const face=impact.dx*actor.dx+impact.dz*actor.dz;
      if(face<-.4*hypot(impact.dx,impact.dz)){
        if((actor.kind==='riot'||actor.kind==='rockcrab')&&!actor.attack)damage=afterArmor(damage,16);
        if(actor.kind==='reefcrab'&&!actor.charge&&!actor.attack)damage=afterArmor(damage,15);
        if(braced(actor)){
          damage=afterArmor(damage,16);
          impact.guarded=true
        }
      }
      if(actor.kind==='plow'&&face>.45)damage=round(damage*1.6);
      if(actor.kind==='wolf'||actor.kind==='alpha')soundAlarm(c,actor,7,true)
    }
    const owner=hostile&&(actor===env.player?env:actor===env.partner?.player?env.partner:null);
    let incoming;
    if(hostile){
      damage=enemyDamage(c,damage);
      if(actor.defense)damage=afterArmor(damage,actor.defense);
      if(!owner&&env.allies?.includes(actor)&&[env,env.partner].some(member=>
          member?.player.hp>0&&wears(member.pack,'rescueWhistle')))damage=round(damage/2);
      // A guarded hit still breaks concentration. Invulnerability and
      // dodge frames already returned above, before the attack connected.
      if(owner){owner.onHit?.();cuffsHit(c,owner,owner===env?0:1)}
      // Temporary shields are consumed before the persistent spell barrier.
      incoming=damage;
      damage=World.absorbWard(actor,damage);
      if(actor.shield>0){
        const absorbed=min(damage,actor.shield);
        actor.shield-=absorbed;damage-=absorbed
      }
      if(damage<incoming)effect(c,'aura',actor,.32,{kind:'barrier'});
      if(!damage){actor.inv=.62;return}
    }
    const before=actor.hp;
    actor.hp = max(0, before - damage);
    actor.hurt = 1;
    if (hostile) {
      if(c.goldrealm)gild(c,actor);
      actor.inv = .62;
      env.sound('hurt');
      effect(c,'number',actor,.68,{damage,hostile:true,y:1.75});
      // Keep this separate from the attacker's weapon stop. In co-op the
      // local camera only responds to the player who actually lost health.
      let feedback;
      if(owner&&impact){
        const [dx,dz]=unit(impact.dx,impact.dz);
        const heavy=impact.heavy||incoming>=22,light=!heavy&&incoming<13;
        const power=heavy?1.1:light?.58:.85,slot=owner===env?0:1;
        c.hands[slot].received={at:c.clock,dx,dz,power,heavy,light,melee:!!impact.melee};
        feedback={dx,dz,power,melee:!!impact.melee,target:slot,y:1.05}
      }
      effect(c,'spark',actor,actor.hp ? .26 : .44,{big:!actor.hp,hostile:true,...impact,...feedback});
      return true
    }
    actor.alert=5;
    if(!isBoss(actor.kind)){
      // A ranged hit provides a position to investigate, not permanent sight.
      actor.track={x:env.player.x,z:env.player.z};
      if(actor.returning)delete actor.returning;
      actor.provokedUntil=c.clock+2.5
    }
    hitFeedback(c,env,actor,damage,before,impact);
    if(!actor.hp){
      if(actor.poisonTicks)spreadPoison(c,env,actor,impact.slot);
      defeat(c,env,actor)
    }
    return true
  }
  function defeat(c,env,actor){
      const boss=isBoss(actor.kind);
      if (boss) {
        for (const s of c.shots) if (s.owner === actor.id) s.done = true;
        if(actor.kind==='quixote'){
          env.sound('wreckHeavy');
          if(c.mill)c.mill.fall={at:c.clock,pose:Mill.pose(actor,c.clock)}
        }else if(actor.kind==='seven')env.sound('hoofKnock');
        else if(actor.kind==='goldLord')effect(c,'goldBloom',actor,1.42,{radius:2.8,skill:'fall'});
        else if(actor.kind==='warden')effect(c,'vent',actor,1.12,{warden:'overheat',dx:actor.dx,dz:actor.dz});
        else effect(c,'iceBurst',actor,.91,{radius:2.8});
      }
      const loot = boss ? { core: 3, castingCore: 2, magicCrystal: 2, med: 1 }
        : actor.kind==='goldGuardian'?{pelt:2,fang:2}
        : actor.kind==='goldDigger'?{iron:2,knife:3}
        : actor.kind==='goldRider'?{iron:3,core:1,bearing:1}
        : wild.has(actor.kind) ? trophies(actor.kind) : elite(actor.kind) ? { core: 1, iron: 2, med: 1 }
        : actor.kind === 'drone' ? { iron: 1, ammo: 5 }
        : actor.id % 3 === 0 ? { stone: 2, med: 1 } : { iron: 1, stone: 1 };
      if(actor.kind==='goldLord'){
        loot.goldElixir=1;
        // Keep the throne's original trophy independent of curse immunity.
        if(c.goldrealm)loot.cursedGold=1
      }
      if(actor.kind==='quixote'){
        Object.assign(loot,{bearing:4,wireSeed:3,spore:3});
        if(c.mill)actor.z=c.mill.z+2
      }
      if(actor.kind==='seven'){
        Seven.dropTree(c,actor,env,[env.player,env.partner?.player,...(env.allies||[])].filter(Boolean));
        Object.assign(loot,{sevenTag:1,heartwood:4,pelt:3});
        if(!free(env.solid,actor.x,actor.z,.18))Object.assign(actor,Seven.land(env,actor,actor.anchor))
      }
      dropEnemy(c,env,actor,loot)
  }
  function dropEnemy(c,env,actor,loot){
    if(actor.kind!=='goldLord'&&actor.goldCurse>0)loot.cursedGold=1;
    const {x,z,kind,dx,dz,id}=actor;
    const corpse={kind,dx,dz};
    if(kind==='seven')corpse.enraged=actor.enraged;
    env.drop(x,z,c.expedition?World.newLoot(loot,c.stage):loot,corpse,id)
  }
  // Lock the vertical aim with the horizontal aim. Free fire stays level.
  // Travel is horizontal distance, including when a guest interpolates a shot.
  const muzzleHeight=.64;
  function bulletRise(env,pos,target){
    const heightAt=env.building?.heightAt;
    if(!heightAt||!target)return 0;
    const distance=dist(pos,target);
    return distance?(heightAt(target.x,target.z)-heightAt(pos.x,pos.z))/distance:0
  }
  const bulletY=(s,d=s.travel)=>s.flight.startY+s.flight.rise*d;
  function shoot(c, pos, kind, dx, dz, speed, range, damage, {slot=0,weapon=kind,env,rise=0}) {
    const shot = { kind, x: pos.x, z: pos.z, dx, dz, speed, range, damage, travel: 0, slot };
    if(kind==='shot'||kind==='zap'||kind==='bow'||kind==='knife'){
      // A shooter can be pushed along a ramp during a wind-up or burst.
      const base=env.building?.heightAt?.(pos.x,pos.z)??pos.y??0;
      shot.flight={startY:base+muzzleHeight,rise}
    }
    if(kind!=='zap'){shot.weapon=weapon;shot.volley=c.clock}
    if (isBoss(pos.kind)) shot.owner = pos.id;
    if(pos.fromTide){
      shot.fromTide=true;
      if(pos.kind==='tideBloom')shot.spore=true
    }
    c.shots.push(shot);
    if(!isBoss(pos.kind)&&!magic[kind]?.life&&kind!=='frostPupil'){
      const flash={dx,dz,kind,hostile:kind==='zap'};
      if(shot.flight)flash.worldY=bulletY(shot,.78);
      // Keep projectile physics centred. Only the flash follows the firing wrist.
      const hand=c.hands[slot],offset=kind==='shot'&&hand?.offhand?(hand.side ? .28 : -.28):0;
      effect(c,'flash',{x:pos.x+dx*.78+dz*offset,z:pos.z+dz*.78-dx*offset},.12,flash)
    }
    return shot
  }
  function impact(c,env,s,victim){
    const hit=(e,n,from)=>strike(c,env,e,n,s.kind==='zap',{
      dx:from?e.x-from.x:s.dx,dz:from?e.z-from.z:s.dz,kind:s.kind,slot:s.slot,
      weapon:s.weapon||s.kind,volley:s.volley??c.clock
    });
    const armored=elite(victim.kind)&&!wild.has(victim.kind);
    const landed=hit(victim,s.piercing&&armored?round(s.damage*(1+Damage.armorBonus)):s.damage);
    if(landed&&s.bind)victim.slow=max(victim.slow||0,s.bind);
    if(landed&&s.poison&&victim.hp>0)poison(victim,s.slot,s.kind==='zap'?undefined:s.poisonTotal);
    if(s.kind==='frost'&&victim.hp>0)victim.frozen=max(victim.frozen||0,isBoss(victim.kind) ? .2 : 1);
    if(landed&&s.kind==='frostPupil'&&victim.hp>0&&!isBoss(victim.kind))
      victim.frozen=max(victim.frozen||0,1);
    if(s.kind==='fireball'||s.explosive){
      effect(c,'blast',victim,.32,{});
      if(c.expedition)soundAlarm(c,victim,10);
      // Older saves may have explosive arrows in flight without a splash value.
      const splash=s.splash??(s.explosive?World.fieldGoods.blastArrow.splash:magic.fireball.splash);
      for(const e of c.enemies){
        if(e!==victim&&e.hp>0&&dist(victim,e)<=1.8&&clear(victim,e,env.solid))hit(e,splash,victim)
      }
    }
    if(s.kind==='lightning'){
      const struck=[victim];
      while(struck.length<3){
        const last=struck.at(-1);
        let next,range=3.21;
        for(const e of c.enemies){
          if(e.hp<=0||struck.includes(e))continue;
          const d=dist(last,e);
          if(d<range&&clear(last,e,env.solid)){next=e;range=d}
        }
        if(!next)break;
        effect(c,'arc',last,.25,{toX:next.x,toZ:next.z});
        struck.push(next);hit(next,s.damage,last)
      }
    }
  }
  function projectileTarget(s,targets,solid,hostile,anchor,heightAt){
    const padding=anchor ? .32 : .07,limit=hostile ? .34 : maxEnemyRadius+padding;
    for(const a of targets){
      if(!inBox(s,a,limit)||!alive(a)||(s.passed!=null&&s.passed===a.id))continue;
      const radius=hostile?limit:TYPES[a.kind].radius+padding;
      if(dist(s,a)>radius)continue;
      if(s.flight&&heightAt&&abs(bulletY(s)-heightAt(a.x,a.z)-muzzleHeight)>muzzleHeight)continue;
      if(clear(s,a,solid))return a
    }
  }
  function projectiles(c, env, dt, party) {
    if(!c.shots.length)return;
    const first=c.fx.length,heightAt=env.building?.heightAt;
    for (const s of c.shots) {
      if (s.done) continue;
      const owner=s.slot===1&&env.partner?env.partner:env;
      const hostile = s.kind === 'zap', travel = min(s.range - s.travel, s.speed * dt);
      const count = Math.ceil(travel / .1),anchor=s.kind==='anchor';
      for (let i = 0; i < count; i++) {
        const x=s.x+s.dx*travel/count,z=s.z+s.dz*travel/count;
        if (env.solid(x,z)||env.solid.connected&&!env.solid.connected(s.x,s.z,x,z)||anchor&&!free(env.solid,x,z,.18)||
            s.flight&&heightAt&&bulletY(s,s.travel+travel/count)<=heightAt(x,z)) {
          s.done = true;
          const spark={hostile,dx:-s.dx,dz:-s.dz,kind:s.kind};
          if(s.flight)spark.worldY=bulletY(s);
          effect(c,'spark',s,.16,spark);
          break;
        }
        s.x=x;s.z=z;s.travel+=travel/count;
        // The pattern opens at the muzzle, outside the caster's core.
        if((s.frost||s.gilded&&s.owner)&&s.travel<.78)continue;
        const victim=projectileTarget(s,hostile?party:c.enemies,env.solid,hostile,anchor,heightAt);
        if (victim) {
          impact(c,owner,s,victim);
          // A legacy shot already in flight may still carry a piercing head.
          // New full draws only change damage and velocity at launch.
          if(s.through&&s.passed==null){
            s.passed=victim.id;
            s.damage=round(s.damage*.7);
            if(s.explosive)s.explosive=false;
            continue
          }
          s.done = true;
          break;
        }
      }
      if(s.done||s.travel>=s.range-.00001){
        if(anchor)env.landAnchor?.(s);
        // A wall leaves the tip at the last clear sample. A miss reaching
        // full range lands intact, with no extra damage or breakage roll.
        if(s.ammo&&owner.recoverAmmo&&(!s.done||Math.random()>=World.breakChance(s.ammo.k,s.ammo.quality))){
          owner.recoverAmmo(s.ammo,{x:s.x,z:s.z,y:heightAt?.(s.x,s.z)??0})
        }
      }
    }
    // Choose a single hit sound from the combined damage of this frame's
    // pellets. Later hits in the same burst may still score a kill.
    for(let i=first;i<c.fx.length;i++){
      const f=c.fx[i];
      if(f.type!=='spark'||!f.sound)continue;
      const shooter=f.slot===1&&env.partner?env.partner:env;
      shooter.sound(f.sound);
      if(f.big)shooter.sound('killHit')
    }
    c.shots = c.shots.filter(s => !s.done && s.travel < s.range - .00001);
  }
  // Keyboard attacks choose a visible enemy. Mouse aim snaps within a small
  // cone, favouring the cursor's actual target over enemies at the same angle.
  function facing(c, env, melee, reach) {
    const { player: p, aim, solid } = env;
    const manual = aim && dist(p, aim) > .15;
    const range=(reach||(melee?2.35:8))*(melee?1:env.visibility?.(p)??1);
    let [dx, dz] = manual ? unit(aim.x - p.x, aim.z - p.z) : unit(p.dx, p.dz);
    let best = Infinity, target;
    for (const e of env.aimTargets||c.enemies) {
      if(!inBox(p,e,range))continue;
      const d = dist(p, e);
      if (!manual&&TYPES[e.kind].skill==='flee')continue;
      if (d > range || e.hp <= 0 || (env.visible && !env.visible(e))) continue;
      const dot = ((e.x - p.x) * dx + (e.z - p.z) * dz) / max(d, .001);
      if (manual && dot < (melee ? .22 : .94) && dist(e, aim) > .76) continue;
      const score = manual ? (1 - dot) * 4 + dist(e, aim) : d;
      if (score < best && clear(p, e, solid)) { best = score; target = e; }
    }
    if (target) [dx, dz] = unit(target.x - p.x, target.z - p.z);
    return [dx, dz, target];
  }
  // One charge buys the entire stroke, including a miss, all its contacts
  // and a spinning anchor's final throw. Charge the copy in this hand.
  function coatSwing(env,s){
    if(!env.poseOnly&&s.weapon!=='unarmed'&&env.useCoating?.(s.weapon,s.weaponId)){
      s.poisonTotal=Damage.poisonTotal(env.pack,s.weapon)
    }
  }
  function advanceSwing(c,env,hand,slot){
    const s=hand.swing,p=env.player,move=World.attacks[s.weapon].steps[hand.combo];
    p.attack=max(0,hand.cooldown/s.duration);
    const pose=stroke(hand.combo,p.attack,s.weapon,s);
    if(pose&&pose.wind<1)return;
    const prev=s.cut,q=pose?pose.cut:1;
    if(q>prev){
      if(!prev)attackSound(c,hand,env,swingSound(move.kind,s.weapon));
      sweepHit(c,env,hand,slot,move,prev,q)
    }
    if(!pose)hand.swing=null
  }
  function sweepHit(c,env,hand,slot,move,prev,q){
    const s=hand.swing,p=s.echo?s:env.player;
    s.cut=q;
    const m=move.motion,vertical=move.kind==='cleave',spin=move.kind==='spin';
    const contact=m?.type==='thrust' ? .68 : .62;
    if(vertical&&(prev>=contact||q<contact))return;
    // Record one active stroke per swing (or anchor turn), even on a miss.
    // Store only the endpoints. Stopping mid-stroke must not grant a full sweep.
    if(!s.echo&&!env.poseOnly&&wears(env.pack,'slowWatch')){
      const end=vertical?1:q-Math.floor(prev);
      if(vertical||Number.isInteger(prev)){
        effect(c,'afterimage',p,1.25,{slot,y:p.y,weapon:s.weapon,side:s.side||0,combo:hand.combo,dx:s.dx,dz:s.dz,
          range:s.range,damage:round(s.damage*.35),poisonTotal:s.poisonTotal,burnTotal:s.burnTotal,at:s.at,first:end,end,span:0,cut:0,hit:[]})
      }else{
        const f=c.fx.findLast(f=>f.type==='afterimage'&&f.slot===slot&&f.at===s.at);
        if(f){
          // The last frame can overshoot the arc. Use the previous rate to
          // recover its true end time, rather than slowing down the replay.
          f.span=end===1&&f.span?min(f.age,f.span*(end-f.first)/(f.end-f.first)):f.age;
          f.end=end;f.life=1.25+f.span
        }
      }
    }
    const arc=m?.turn??(spin?TAU:2.8),mid=(m?.start??(spin?-.94:-1.4))+arc*(prev+q)*.5;
    for(const e of c.enemies){
      if(!inBox(p,e,s.range+maxEnemyRadius*.5))continue;
      const d=dist(p,e),radius=TYPES[e.kind].radius;
      if(e.hp<=0||d>s.range+radius*.5)continue;
      if(s.rotating?q+1e-8<(s.nextHit[e.id]??0):s.hit.includes(e.id))continue;
      const x=e.x-p.x,z=e.z-p.z;
      const front=x*s.dx+z*s.dz,side=(x*s.dz-z*s.dx)*(s.side?-1:1);
      if(vertical){
        if(front<0||abs(side-front*(m?.tilt||0))>(m?.width??.29)+radius)continue
      }else{
        const delta=atan2(side,front)-mid;
        const pad=Math.asin(min(1,(radius+.07)/max(d,.01)));
        if((!m&&!spin&&front<0)||abs(atan2(sin(delta),cos(delta)))>abs(arc)*(q-prev)*.5+pad)continue
      }
      if(!clear(p,e,env.solid,.035))continue;
      const kind=s.weapon==='unarmed'?'punch':m?.type==='thrust'?'thrust':move.kind;
      if(!strike(c,env,e,s.damage,false,{kind,slot,melee:true,echo:s.echo,weapon:s.weapon,volley:s.at,dx:d?x:s.dx,dz:d?z:s.dz}))continue;
      if(s.poisonTotal&&e.hp>0)poison(e,slot,s.poisonTotal);
      if(s.burnTotal&&e.hp>0)ignite(c,e,slot,s.burnTotal);
      // Count a full turn from contact, even when the arc straddles the starting angle.
      if(s.rotating){s.nextHit[e.id]=q+1;continue}
      s.hit.push(e.id);
      if(s.echo)continue;
      // One swing wears the blade only once, even when it catches a crowd.
      if(s.hit.length===1&&s.weapon!=='unarmed'&&env.wearWeapon?.(s.weapon,s.weaponId)===true)s.broken=true
    }
  }
  function spinThrow(c,env,slot,hand,dt,profile,spec,press){
    const p=env.player,{period,drain,range,speed}=profile.spinThrow;
    let s=hand.swing;
    if(env.cancelAttack){hand.swing=null;p.attack=0;return}
    if(!s){
      if(!press||hand.cooldown>1e-8)return;
      if(p.energy<1){env.notify('体力不足',{bolt:0});return}
      const [dx,dz]=facing(c,env,false,range);
      const hit=Damage.anchor(env.weapon,env.damageBonus?.(env.weapon,env.weaponId),env.pack,env.profile);
      s=hand.swing={weapon:env.weapon,weaponId:env.weaponId,at:c.clock,rotating:true,
        dx,dz,cut:0,nextHit:{},range:spec.reach,damage:hit.spin,throwDamage:hit.thrown};
      coatSwing(env,s);
      hand.combo=0;
      attackSound(c,hand,env,'spin')
    }
    if(env.aim)s.aim={x:env.aim.x,z:env.aim.z};
    if(env.attack){
      p.attack=1;
      if(s.spent)return;
      const elapsed=min(dt,p.energy/drain);
      if(!env.godMode)p.energy=max(0,p.energy-elapsed*drain);
      const end=s.cut+elapsed*(factor(env.pack,'haste')+Damage.meleeHaste(env.pack,p.trailTime))*goldSpeed(p)/period;
      while(s.cut<end){
        const next=Math.floor(s.cut)+1;
        sweepHit(c,env,hand,slot,profile.steps[0],s.cut,min(next,end));
        if(s.cut===next){
          s.at=c.clock;delete s.stop;
          attackSound(c,hand,env,'spin')
        }
      }
      if(p.energy<1e-8){p.energy=0;s.spent=true}
      return
    }
    // Use the release aim, independent of which way the rotating model faces.
    const aim=s.aim;
    const [dx,dz]=aim&&dist(p,aim)>.15?unit(aim.x-p.x,aim.z-p.z):facing(c,env,false,range);
    hand.swing=null;hand.cooldown=.35;p.attack=0;p.dx=dx;p.dz=dz;
    const broken=env.wearWeapon?.(s.weapon,s.weaponId)===true;
    const cargo=!broken&&env.throwAnchor?.(s.weaponId);
    if(!broken&&env.throwAnchor&&!cargo)return;
    c.shots.push({kind:'anchor',weapon:s.weapon,slot,x:p.x,z:p.z,dx,dz,range,speed,travel:0,
      damage:s.throwDamage,volley:c.clock,cargo,poison:!!s.poisonTotal,poisonTotal:s.poisonTotal});
    c[slot?'weapon2':'weapon']=env.weapon;
    attackSound(c,hand,env,'slash')
  }
  function attackSound(c,hand,env,sound){
    hand.attackSound={at:c.clock,sound};
    env.sound(sound)
  }
  function cast(c,env,slot,hand,party,dx,dz,press,bonus,side){
    const p=env.player,k=side?env.altSpell:env.spell,spell=magic[k];
    const weapon=side?env.offhand:env.weapon,weaponId=side?env.offhandId:env.weaponId;
    p.attack=0;
    if(!spell||(!spell.speed||spell.life)&&!press)return;
    const cost=env.godMode?0:spellCost(k,env.pack);
    const power=n=>Damage.spellDamage(n,bonus,env.pack,env.profile);
    if(!(p.mana+1e-8>=cost)){
      if(press||!hand.exhausted)env.notify('魔力不足',{mana:0});
      hand.exhausted=true;return
    }
    if(spell.life){
      // One active summon per caster. No player references in replicated state.
      c.summons=c.summons.filter(a=>a.slot!==slot);
      const summon={x:p.x,z:p.z,slot,kind:k,life:spell.life,cooldown:0,damage:power(spell.damage)};
      if(k==='sentinel')summon.y=p.y;
      else {summon.dx=dx;summon.dz=dz}
      if(k==='slime'){
        for(const offset of [.75,-.75]){
          const side={x:p.x-offset*dz,z:p.z+offset*dx};
          if(clear(p,side,env.solid,.17)){Object.assign(summon,side);break}
        }
      }
      c.summons.push(summon)
    }else if(k==='haste'){
      if(p.haste>0){env.notify('神行术仍在生效',{haste:null});return}
      p.haste=spell.duration;
      effect(c,'aura',p,.6,{kind:k})
    }else if(k==='refresh'){
      let restored=false;
      for(const a of party){
        if(!Number.isFinite(a.energy)||dist(p,a)>4||!clear(p,a,env.solid))continue;
        const cap=a===p?World.maxEnergy(env.pack,env.profile):World.maxEnergy(env.otherPack,env.otherProfile);
        if(a.energy>=cap)continue;
        a.energy=min(cap,a.energy+spell.energy);
        restored=true;
        effect(c,'aura',a,.6,{kind:k})
      }
      if(!restored){env.notify('范围内体力已满',{[k]:null});return}
    }else if(k==='mend'||k==='barrier'){
      const heal=k==='mend';
      const targets=party.filter(a=>a.hp>0&&dist(p,a)<=4&&clear(p,a,env.solid)&&
        (heal?a.hp<a.maxHp:!(a.shield>=spell.shield)));
      if(!targets.length){env.notify(heal?'范围内生命已满':'范围内护盾已满',{[k]:null});return}
      for(const a of targets){
        if(heal)a.hp=min(a.maxHp,a.hp+Damage.healing(env.pack));
        else a.shield=spell.shield;
        effect(c,'aura',a,.6,{kind:k})
      }
    }else{
      const count=spell.blades??1,damage=power(spell.damage);
      for(let i=0;i<count;i++){
        const angle=(i-(count-1)/2)*(spell.spread??0);
        const vx=dx*cos(angle)-dz*sin(angle),vz=dz*cos(angle)+dx*sin(angle);
        const shot=shoot(c,p,k,vx,vz,spell.speed,spell.range??8.5,damage,{slot,weapon});
        if(spell.splash)shot.splash=power(spell.splash);
      }
    }
    // A cast can fire several blades or affect multiple allies. Award one
    // ward only after all checks succeed, alongside the single mana payment.
    const ward=Damage.castWard(env.pack);
    if(ward&&!env.poseOnly)World.addWard(p,'tideWard',ward);
    commitSide(hand,side);
    hand.exhausted=false;p.attack=1;p.mana=max(0,p.mana-cost);hand.cooldown=spell.delay;
    env.wearWeapon?.(weapon,weaponId);
    attackSound(c,hand,env,k==='lightning'?'zap':k==='mend'||k==='refresh'?'heal':'cast')
  }
  // World-space patrol shared by the island and expeditions. As the wearer
  // accelerates the jets bank and the orbit contracts into a trailing position.
  function pupilPose(p,slot,time){
    const angle=time*1.12+slot*PI,ax=p.leanX||0,az=p.leanZ||0;
    const speed=min(1,hypot(ax,az)),r=.55-.29*speed;
    const heading=atan2(p.dx||0,p.dz??1)+.62*sin(angle*1.43)*(1-speed);
    return {slot,x:p.x+r*cos(angle)-ax*.16,z:p.z+r*sin(angle)-az*.16,y:p.y||0,
      // Leave room for the jets even on the near side of the orbit.
      h:3+.11*sin(time*3.7+slot*PI)+.9*(p.lift||0),dx:sin(heading),dz:cos(heading),
      pitch:.06+.09*cos(angle*2)-.21*speed,bank:.12*sin(angle)+.27*(ax*cos(heading)-az*sin(heading))}
  }
  // The host owns tracking and the firing clock. No summon slot is consumed.
  function frostPupil(c,env,slot,dt,previous){
    const p=env.player;
    if(p.hp<=0||!wears(env.pack,'frostPupil')||onDeck(env.building,p))return;
    const eye=pupilPose(p,slot,c.clock),old=previous?.find(a=>a.slot===slot);
    if(!clear(p,eye,env.solid)){eye.x=p.x;eye.z=p.z}
    (c.pupils??=[]).push(eye);
    let target,range=6;
    for(const e of c.enemies){
      if(e.hp<=0||e.opacity===0||!inBox(p,e,range)||TYPES[e.kind].skill==='flee')continue;
      const d=dist(p,e);
      if(d>range||env.visible&&!env.visible(e)||!clear(p,e,env.solid))continue;
      range=d;target=e
    }
    if(target){
      // Retract over the wearer if the barrel would point through a corner.
      if(!clear(eye,target,env.solid)){eye.x=p.x;eye.z=p.z}
      [eye.dx,eye.dz]=unit(target.x-eye.x,target.z-eye.z);
      const floor=env.building?.heightAt?.(target.x,target.z)??target.y??0;
      eye.pitch=atan2(floor+muzzleHeight-eye.y-eye.h,max(.55,dist(eye,target)));
      eye.charge=max(0,1-(p.pupilCd||0)/.55)
    }
    // Traverse the short arc between bearings. Converge exactly on the
    // firing frame, including a new target entering range with no cooldown.
    if(!target||p.pupilCd>1e-8){
      if(old?.lastShot!=null&&c.clock-old.lastShot<.45)eye.lastShot=old.lastShot;
      if(old?.dx!=null){
        const turn=atan2(eye.dx*old.dz-eye.dz*old.dx,eye.dx*old.dx+eye.dz*old.dz);
        const amount=1-Math.exp(-dt*(target?17:6)),a=atan2(old.dx,old.dz)+turn*amount;
        eye.dx=sin(a);eye.dz=cos(a);eye.pitch=old.pitch+(eye.pitch-old.pitch)*amount
      }
      return
    }
    const {dx,dz,pitch}=eye;
    eye.lastShot=c.clock;eye.charge=0;
    // The extended rails end half a cell forward. Never skip a point-blank
    // victim or lengthen the original travel budget by the barrel length.
    const reach=min(.5*cos(pitch),dist(eye,target)*.5);
    const muzzle={x:eye.x+dx*reach,z:eye.z+dz*reach};
    const damage=Damage.spellDamage(18,0,env.pack,env.profile);
    const shot=shoot(c,muzzle,'frostPupil',dx,dz,magic.frost.speed,6.55-reach,damage,{slot});
    shot.launch={y:eye.y+eye.h+reach*Math.tan(pitch),slope:Math.tan(pitch),span:dist(muzzle,target)};
    p.pupilCd=3
  }
  function summons(c,env,dt){
    c.summons=c.summons.filter(a=>{
      const owner=a.slot?env.partner:env,spell=magic[a.kind];
      if(!owner||owner.player.hp<=0||(a.life-=dt)<=0)return false;
      if(a.kind==='slime'){
        // Let the feet keep following while the body finishes its recoil.
        const {dx,dz}=a;
        escort(c,a,owner.player,env,dt);
        if(a.lastShot!=null&&c.clock-a.lastShot<.24){a.dx=dx;a.dz=dz}
      }else if(a.kind==='wisp'){
        const {x,z}=owner.player,angle=c.clock*2.8;
        a.x=x+.62*cos(angle);a.z=z+.62*sin(angle);
        if(!clear(owner.player,a,env.solid)||env.solid(a.x,a.z)){a.x=x;a.z=z}
      }
      if(onDeck(env.building,a)||a.kind==='wisp'&&onDeck(env.building,owner.player)||(a.cooldown-=dt)>0)return true;
      let target,range=a.kind==='sentinel'?7:5;
      for(const e of c.enemies){
        const d=dist(a,e);
        if(e.hp>0&&TYPES[e.kind].skill!=='flee'&&d<range&&clear(a,e,env.solid)){target=e;range=d}
      }
      if(target){
        const [dx,dz]=unit(target.x-a.x,target.z-a.z);
        const shot=shoot(c,a,a.kind,dx,dz,spell.speed,8,a.damage??spell.damage,{slot:a.slot});
        if(a.kind!=='sentinel'){
          a.dx=dx;a.dz=dz;a.lastShot=c.clock;
          // Visual launch only. The wisp orbits at the caster's elevation.
          const wisp=a.kind==='wisp',base=wisp?owner.player:a;
          const floor=env.building?.heightAt;
          const y=(base.y??floor?.(base.x,base.z)??owner.player.y??0)+(wisp?1.2:.33);
          const hitY=(floor?.(target.x,target.z)??target.y??0)+muzzleHeight;
          shot.launch={y,slope:(hitY-y)/max(.01,range),span:range}
        }
      }
      a.cooldown=target?spell.interval:.15;
      return true
    })
  }
  // A player owns one attack clock, recoil and accessory state. Only the
  // combo cursor belongs to each weapon. Pause the other cursor while busy.
  function commitSide(hand,side){
    if(!hand.offhand)return;
    hand.started=true;
    if(hand.side===side)return;
    const other=hand.otherCombo;
    hand.otherCombo=hand.lastSwing>=0?{combo:hand.combo,lastSwing:hand.lastSwing,saved:hand.saved}:null;
    hand.combo=other?.combo??0;
    hand.saved=other?.saved??0;
    hand.lastSwing=other?other.lastSwing+hand.otherPause:-10;
    hand.otherPause=0;
    hand.side=side
  }
  function attack(c, env, slot, dt, party) {
    const { player: p, bag } = env;
    const hand = c.hands[slot];
    tickAccessories(c,env,dt);
    if(hand.impact&&c.clock-hand.impact.at>.22)hand.impact=null;
    if(hand.received&&c.clock-hand.received.at>.24)delete hand.received;
    if(hand.attackSound&&c.clock-hand.attackSound.at>.22)delete hand.attackSound;
    // A switch must not turn the bracer into a faster gun reload.
    const previous=c[slot?'weapon2':'weapon'],timed=hand.recovering??hand.swing?.weapon??(hand.side?hand.offhand:previous);
    const bracer=timed!=='unarmed'&&World.attacks[timed]?.mode==='melee'?Damage.meleeHaste(env.pack,p.trailTime):0;
    const haste=(factor(env.pack,'haste')+bracer)*goldSpeed(p);
    const attackDt=dt*haste*(p.adrenaline>0?1.3:1);
    if(hand.otherCombo&&hand.cooldown>0)hand.otherPause+=attackDt>hand.cooldown?dt*hand.cooldown/attackDt:dt;
    hand.cooldown -= attackDt;
    if(hand.cooldown<=1e-8)delete hand.recovering;
    // Guest snapshots clamp negative cooldowns to zero. Expire the pair on
    // the host so a fresh simultaneous press still starts with the main hand.
    if(hand.started&&hand.cooldown<-.4)hand.started=false;
    p.hurt = max(0, (p.hurt || 0) - dt * 4.2);
    hand.kick*=Math.exp(-dt*12);
    hand.drift*=Math.exp(-dt*3.7);
    // Breaking removes the item immediately. Keep its current swing (and
    // visible model) through recovery so the rest of its arc still connects.
    const finishing=hand.swing?.broken&&hand.cooldown>1e-8;
    const paired=env.offhand&&World.weaponTags[env.weapon]?.[2]==='单手'&&World.weaponTags[env.offhand]?.[2]==='单手'&&
      (env.weaponId==null||env.weaponId!==env.offhandId);
    const offhand=finishing?hand.offhand??null:paired?env.offhand:null;
    const offhandId=finishing?hand.offhandId??null:offhand?env.offhandId??null:null;
    const stock=(k,id)=>env.stock?env.stock(k,id):bag[k]||0;
    // A single gun can fall back to a blade. Paired weapons stay in place so
    // running dry never swings a blade or borrows the other hand's copy.
    const singleAmmo=!offhand&&Damage.ammoFor(env.weapon,stock);
    const empty=singleAmmo&&!stock(singleAmmo,World.throwable(singleAmmo)?env.weaponId:undefined)&&
      (hand.cooldown<=1e-8||previous!==env.weapon);
    const main=finishing?previous:empty?(stock('sword')?'sword':'unarmed'):env.weapon||'unarmed';
    const mainId=finishing?hand.equippedId:empty?null:env.weaponId??null;
    // Switching copies during wind-up cancels that swing. Once it has landed,
    // changing to a spare of the same kind must not charge it for the follow-through.
    // Pre-dual-wield saves have only the original hand and may be mid-swing.
    hand.side??=0;
    if(previous!==main||hand.equippedId!==mainId||(hand.offhand??null)!==offhand||(hand.offhandId??null)!==offhandId){
      if(hand.cooldown>1e-8)hand.recovering=timed;
      if(previous!==main||hand.side||hand.swing?.rotating||!hand.swing?.hit.length){hand.swing=null;p.attack=0}
      hand.equippedId=mainId;hand.offhand=offhand;hand.offhandId=offhandId;
      hand.side=0;hand.started=false;hand.otherCombo=null;hand.otherPause=0;
      hand.buffered=null;hand.lastSwing=-10;hand.exhausted=false;hand.warned=false;
      hand.charge=null
    }
    c[slot ? 'weapon2' : 'weapon'] = main;
    if(!env.attack&&!env.altAttack)hand.warned=false;
    if(p.hp<=0||onDeck(env.building,p)){
      if(hand.swing||hand.buffered||hand.down||hand.altDown||hand.charge||hand.lastSwing>=0||hand.started)c.hands[slot]=attackState();
      p.attack=0;
      return
    }
    if(p.dash>0){
      hand.lastSwing=-10;hand.otherCombo=null;hand.started=false;
      hand.swing=null;hand.charge=null;hand.down=hand.altDown=false;p.attack=0;
      if(p.dash>.09)hand.buffered=null;
      else if(env.tap||offhand&&env.altTap)hand.buffered=[{aim:env.aim&&{...env.aim},side:env.tap?0:1}];
      return
    }
    if(env.cancelAttack){
      hand.charge=null;hand.buffered=null;hand.down=hand.altDown=false
    }
    const primary=!env.cancelAttack&&(env.tap||env.attack&&!hand.down);
    const secondary=!env.cancelAttack&&offhand&&(env.altTap||env.altAttack&&!hand.altDown);
    hand.down=!env.cancelAttack&&!!env.attack;
    hand.altDown=!env.cancelAttack&&!!(offhand&&env.altAttack);
    const press=primary||secondary;
    const mainProfile=World.attacks[main],mode=mainProfile.mode;
    if(mainProfile.spinThrow)return spinThrow(c,env,slot,hand,dt,mainProfile,attackSpec(main),press);
    const alternating=hand.down&&hand.altDown&&(mode==='melee'||mode==='pistol')&&World.attacks[offhand].mode===mode;
    const wantsOffhand=!primary&&(secondary||hand.altDown&&!hand.down);
    const requested=alternating?(hand.started?1-hand.side:0):wantsOffhand?1:0;
    // Finish the previous gesture before looking at the next input. Pressing
    // the other button during wind-up must not redirect or cancel a hit.
    const active=hand.side?offhand:main,activeSpec=attackSpec(active),activeProfile=World.attacks[active];
    if(activeProfile.mode!=='melee'){hand.swing=null;hand.lastSwing=-10}
    if(hand.swing)advanceSwing(c,env,hand,slot);
    else p.attack=max(0,(p.attack||0)-attackDt/(activeSpec?.speed||active==='poisonPotion'?min(.64,hand.cycle||activeSpec.delay):.28));
    const remaining=hand.swing&&!hand.swing.broken&&hand.lastSwing>=0?activeProfile.steps.length-1-hand.combo:0;
    // Only the same blade can start its next wind-up early.
    const link=(hand.buffered?.[0]?.side??requested)===hand.side&&remaining>0&&activeProfile.link&&hand.cooldown<=activeProfile.link+1e-8;
    if(hand.cooldown>1e-8){
      if(press&&(activeProfile.mode==='melee'||hand.cooldown<=.09)){
        const limit=max(1,remaining);
        hand.buffered??=[];
        if(hand.buffered.length<limit)hand.buffered.push({side:requested,aim:env.aim?{x:env.aim.x,z:env.aim.z}:null})
      }
      if(!link)return
    }
    const queued=hand.buffered?.shift();
    if(!hand.buffered?.length)hand.buffered=null;
    if(!hand.down&&!hand.altDown&&!press&&!queued&&!hand.charge)return;
    const side=queued?.side??requested,weapon=side?offhand:main,weaponId=(side?offhandId:mainId)??undefined;
    const spec=attackSpec(weapon),profile=World.attacks[weapon],melee=profile.mode==='melee',charge=profile.charge;
    const tempo=alternating&&hand.started&&side!==hand.side?1.1:1;
    const ammo=offhand?Damage.ammoFor(weapon,stock):singleAmmo;
    if(offhand&&ammo&&!stock(ammo,World.throwable(ammo)?weaponId:undefined)){
      if(!hand.warned)env.notify(World.db[ammo]+'耗尽',{[ammo]:0});
      hand.warned=true;
      return
    }
    if (empty && !hand.warned) {
      hand.warned=true;
      env.notify(World.db[ammo]+'耗尽，改用'+World.db[weapon],{[ammo]:0,[weapon]:null})
    }
    // Check the entire volley before spending any personal or shared arrows.
    const arrows=spec?.branch==='弓弩'?spec.pellets:0;
    const volley=arrows?Damage.arrowsFor(arrows,stock):null;
    if(arrows&&volley.length<arrows){
      hand.charge=null;
      const warning=arrows>1?World.db[weapon]+'需要 '+arrows+' 支箭':'没有箭矢，请携带普通箭、淬毒箭或高爆箭';
      if(!hand.warned)env.notify(warning,{stoneArrow:0,ironArrow:0});
      hand.warned=true;
      return
    }
    let aim=queued&&(!(side?hand.altDown:hand.down)||hand.buffered)?queued.aim:env.aim;
    if(weapon==='poisonPotion')return throwPoison(c,env,slot,hand,side,weaponId,aim);
    let velocity=1,charged=false;
    if(charge){
      const draw=hand.charge;
      aim=aim||draw?.aim;
      // A full draw retains its bonus for as long as the archer holds it.
      const start=draw?draw.start+(draw.level<1?dt*(1-goldSpeed(p)):0):c.clock;
      const pose=drawPose(Damage.drawTime(charge,env.pack),c.clock-start);
      // A new press can arrive in the same network packet as the release.
      if(env.attack&&!(draw&&env.tap)){
        hand.charge={start,...pose,aim:aim?{x:aim.x,z:aim.z}:null};
        [p.dx,p.dz]=facing(c,{...env,aim},false,spec.reach);
        p.attack=0;
        return
      }
      hand.charge=null;
      charged=pose.level===1&&wears(env.pack,'hunterRing');
      velocity+=pose.level*(charge.maxSpeed-1)
    }
    // Look up the firing copy once per attack, before it can be consumed.
    const bonus=env.damageBonus?.(weapon,weaponId)||0;
    const spent=arrows||World.isKnife(weapon)?[]:null;
    if(arrows||!empty&&ammo){
      for(let i=0;i<(arrows||1);i++){
        const item=ammo||volley[i];
        const info=env.spendAmmo?env.spendAmmo(item,World.isKnife(item)?weaponId:undefined):bag[item]--;
        if(!info)return;
        if(spent)spent.push(typeof info==='object'?info:{k:item})
      }
      hand.warned=false
    }
    const [dx,dz,target]=facing(c,aim===env.aim?env:{...env,aim},melee,weapon==='sword'?undefined:spec?.reach);
    p.dx = dx;
    p.dz = dz;
    if(World.casters.includes(weapon))return cast(c,env,slot,hand,party,dx,dz,press||!!queued,bonus,side);
    commitSide(hand,side);
    if (melee) {
      const reset=(profile.reset??(spec.delay+.4))/min(1,haste);
      const linked=hand.lastSwing>=0&&c.clock-hand.lastSwing<reset;
      let from;
      if(link){
        // Start on the outgoing blade pose (including any contact hold).
        // The next wind-up carries the blade into the new aim direction.
        const s=hand.swing,pose=attackPose(hand,p.attack,c.clock);
        const {cut,recover}=stroke(hand.combo,pose,s.weapon,s);
        from={cut,recover,turn:atan2(s.dx*dz-s.dz*dx,s.dx*dx+s.dz*dz)||0}
      }
      const {steps}=profile;
      hand.combo=linked?(hand.combo+1)%steps.length:0;
      if(!hand.combo)hand.saved=0;
      if(link)hand.saved+=hand.cooldown;
      hand.lastSwing=c.clock;
      const move=steps[hand.combo];
      const range=spec.reach+(move.reach??0);
      const damage=Damage.melee(weapon,bonus,env.pack,move,env.profile);
      hand.cooldown=(move.duration??spec.delay)/tempo+(hand.combo===steps.length-1?hand.saved:0);
      hand.swing={weapon,side,at:c.clock,dx,dz,range,damage,duration:hand.cooldown,cut:0,hit:[]};
      if(weapon==='torch')hand.swing.burnTotal=Damage.burnTotal(bonus,env.pack,env.profile);
      if(from)hand.swing.from=from;
      if(weaponId!=null)hand.swing.weaponId=weaponId;
      coatSwing(env,hand.swing);
      p.attack=1;
    } else if(spec?.speed){
      p.attack=1;
      const {kick,speed,reach}=spec;
      // Use the previous shot's residual drift after aim assist. A rested first shot is exact.
      const rested=kick&&(hand.lastShot==null||c.clock-hand.lastShot>=Damage.lensDelay-1e-8)&&wears(env.pack,'beaconLens');
      const steady=kick&&wears(env.pack,'patrolSling');
      const aim=kick&&!rested&&!steady?hand.drift:0;
      const shot=Damage.ranged(weapon,bonus,env.pack,rested||charged,env.profile);
      const {knife,toxin,pellets,spread,side:extraKnives}=shot;
      const rise=bulletRise(env,p,target);
      hand.cycle=hand.cooldown=shot.delay/tempo;
      attackSound(c,hand,env,kick?'shot':'bow');
      // Put the highest-priority arrow in the middle of a three-shot volley.
      for(let i=0;!env.poseOnly&&i<pellets;i++){
        const a=aim+(i-(pellets-1)/2)*spread;
        const index=knife?0:arrows===3&&i<2?1-i:i;
        const info=spent?.[index],arrow=volley?.[index];
        const sideKnife=extraKnives&&(i===0||i===pellets-1);
        const fired=toxin&&!info?.coating&&Math.random()<toxin?'poisonKnife':weapon;
        const damage=Damage.projectile(shot,arrow??ammo,sideKnife);
        const projectile=shoot(c,p,knife?'knife':kick?'shot':'bow',dx*cos(a)-dz*sin(a),dz*cos(a)+dx*sin(a),speed*velocity,reach,damage,{slot,weapon:fired,env,rise});
        if(info&&!sideKnife&&env.recoverAmmo)projectile.ammo=info;
        if(ammo==='armorRound')projectile.piercing=true;
        if(arrow==='blastArrow'){projectile.explosive=true;projectile.splash=Damage.arrowSplash(shot)}
        if(info?.coating>0||World.armory[fired]?.poison||Damage.toxicArrow(arrow)){
          projectile.poison=true;
          projectile.poisonTotal=Damage.poisonTotal(env.pack,fired)
        }
      }
      if(!knife)env.wearWeapon?.(weapon,weaponId);
      if(kick){
        hand.lastShot=c.clock;
        if(c.expedition)soundAlarm(c,p,9);
        hand.kick=min(1.5,hand.kick+kick);
        hand.drift=rested||steady?0:min(.21,hand.drift+kick*.16);
        if(!steady)env.recoil?.(-dx*kick,-dz*kick)
      }
    }
  }

  // Replay the same combo, charge and recoil timers on a private hand and
  // actor. Only aiming can see real targets. No projectile or hit simulation,
  // inventory callbacks, sound or random rolls run on the visitor.
  function predictHand(c,player,dt,env){
    c.clock+=dt;
    const party=[player],host=env.teammate;
    // A full-energy guest can cast for the host. Keep the snapshot immutable.
    if((env.spell==='refresh'||env.altSpell==='refresh')&&host?.hp>0&&!onDeck(env.building,host))party.push({...host});
    attack(c,{...env,player,poseOnly:true,notify:()=>{},sound:()=>{}},1,dt,party);
    c.fx.length=c.shots.length=c.summons.length=0
  }
  function pursue(c, e, target, solid, dt, lead) {
    const stats = TYPES[e.kind], radius = stats.radius * .69;
    // A predicted point is useful only if the whole body fits. Otherwise
    // navigate to the actual target. Never build a route to a transient lead.
    const to = lead && lead!==target && clear(e,lead,solid,radius)
      ? lead : waypoint(c,e,target,solid,radius);
    const d = dist(to, e);
    let [vx, vz] = unit(to.x - e.x, to.z - e.z);
    if (d < .001) return;
    // Encourage flanking without treating other units as walls in tight doors.
    for (const other of c.enemies) {
      if(e===other||!inBox(e,other,.78))continue;
      const gap = dist(e, other);
      if (gap > .78 || gap < .001) continue;
      const force = (.78 - gap) * 1.45 / gap;
      vx += (e.x - other.x) * force;
      vz += (e.z - other.z) * force;
    }
    // Keep a forward component even when two pursuers share a doorway.
    const x=(to.x-e.x)/d,z=(to.z-e.z)/d,forward=max(0,.45-vx*x-vz*z);
    vx+=x*forward;vz+=z*forward;
    const speed = min(d, stats.speed * dt) / max(1, hypot(vx, vz));
    move(e, vx * speed, vz * speed, solid, radius);
    if (e.moving) e.stride += dt * stats.speed * 6.5;
  }
  // Turn along the shortest arc. Facing never advances the attack clock
  // or displaces the body. Keep the old heading when centres overlap.
  function turnToward(e,goal,limit){
    const x=goal.x-e.x,z=goal.z-e.z;
    if(x*x+z*z<.0001)return 0;
    const error=atan2(e.dx*z-e.dz*x,e.dx*x+e.dz*z);
    if(abs(error)<=limit){
      [e.dx,e.dz]=unit(x,z);
      return 0
    }
    const a=atan2(e.dz,e.dx)+Math.sign(error)*limit;
    e.dx=cos(a);e.dz=sin(a);
    return abs(error)
  }
  function recoverFacing(e,goal,elapsed){
    // Finish the impact pose before looking back. An active burst still
    // uses its original barrel direction for every remaining round.
    if(!goal||e.burst)return;
    const heavy=elite(e.kind);
    if(e.attack<=(heavy ? .68 : .8))turnToward(e,goal,(heavy?22:25)*elapsed)
  }
  // The rays and locked floor marks are also used by the guest renderer.
  // No live actor references or client-side aiming during a charge.
  function volley(e, fire, wave=0) {
    const mid = atan2(e.dz, e.dx);
    if(e.kind==='frostEye'||e.kind==='goldLord'){
      // Ice leaves a fixed refuge behind the eye for a roll through the
      // caster. The crown's opening rotates with the entire wheel.
      const king=e.kind==='goldLord',arms=e.enraged?6:5;
      const step=king?TAU/arms:.85;
      const spin=king?.21:e.enraged?-.08:-.18;
      for(let i=0;i<arms;i++){
        const a=mid+(king?i:i+4-arms)*step+spin*wave;
        fire(cos(a),sin(a))
      }
      return
    }
    const count=e.kind==='goldDigger'?1:e.enraged?3:2;
    for (let i = -count; i <= count; i++) {
      const a = mid + i * .32;
      fire(cos(a), sin(a));
    }
  }
  function salvoStep(c,e,env,dt){
    const s=e.salvo,king=e.kind==='goldLord',speed=king?(e.enraged?7.5:6.6):(e.enraged?6.8:5.8);
    s.wait-=dt;
    while(s.wait<=0){
      volley(e,(dx,dz)=>{
        const shot=shoot(c,e,'zap',dx,dz,speed,TYPES[e.kind].sight,s.damage,{env,rise:s.rise});
        if(king)shot.gilded=true;
        else shot.frost=true
      },s.wave);
      if(++s.wave===s.count){e.salvo=null;break}
      s.wait+=s.interval
    }
  }
  function startSalvo(c,e,env,rise,damage){
    const count=e.enraged?12:10,interval=e.enraged?.175:.2;
    // Less than one tile between consecutive tips reads as a solid beam.
    // Keep the stance and aim fixed for the entire rotating cast.
    e.salvo={wave:0,wait:0,count,interval,rise,damage};
    salvoStep(c,e,env,0)
  }
  const markedPlayers=(e,env,party)=>party.filter(a=>a.hp>0&&!env.allies?.includes(a)&&
    dist(e,a)<=TYPES[e.kind].sight&&clear(e,a,env.solid,.035));
  // Underground rooms and the trial hall inherit the boss's home roster.
  const reinforcements={
    frostEye:['sled','sniper','plow'],
    warden:['sweeper','fork','medic'],
    goldLord:['goldGuardian','goldDigger','goldRider']
  };
  function callSlots(c,e,env){
    let open=3;
    for(const a of c.enemies)if(a.calledBy===e.id&&a.hp>0)open--;
    return min(open,(env.enemyLimit??Infinity)-c.enemies.length)
  }
  function callSiteOpen(c,e,env,party,p){
    const w=env.building;
    if(p.x<.5||p.z<.5||p.x>c.w-1.5||p.z>c.h-1.5)return false;
    if(w?.roomAt&&w.roomAt(p.x,p.z)!==w.roomAt(e.x,e.z))return false;
    if(w?.heightAt&&abs(w.heightAt(p.x,p.z)-w.heightAt(e.x,e.z))>.5)return false;
    return !party.some(a=>dist(a,p)<2.1)&&!c.enemies.some(a=>a.hp>0&&dist(a,p)<1.36)&&
      !env.solid(p.x,p.z)&&clear(e,p,env.solid,.48)
  }
  function callGuards(c,e,env,party){
    const phase=e.enraged?2:1;
    if(e.calledPhase===phase||e.hp>e.maxHp*(e.enraged?.3:.75)&&!(e.callTime>=12))return false;
    const open=callSlots(c,e,env);
    if(open<2)return false;
    const count=min(open,Math.random()<.5?2:3),pool=reinforcements[e.kind].slice();
    const seed=Math.floor(Math.random()*0x1000000),sites=[];
    for(let i=0;i<96&&sites.length<count;i++){
      const a=TAU*Iso.hash(i,4,seed),r=2.6+2.35*Iso.hash(i,9,seed);
      const p={x:e.x+r*cos(a),z:e.z+r*sin(a)};
      if(sites.some(other=>dist(p,other)<2.3)||!callSiteOpen(c,e,env,party,p))continue;
      p.kind=pool.splice(Math.floor(Math.random()*pool.length),1)[0];
      sites.push(p)
    }
    if(sites.length<2)return false;
    windUp(e,'reinforce',1.25,{sites});
    env.sound('alarm');
    return true
  }
  function releaseGuards(c,e,env,party){
    // An explorer can move onto a sign or shut a door during the tell.
    // Never relocate to an unmarked square or spend the call on one guard.
    const open=callSlots(c,e,env);
    const sites=e.charge.sites.filter(p=>callSiteOpen(c,e,env,party,p)).slice(0,max(0,open));
    e.charge=null;e.lastSkill='reinforce';e.attack=1;
    e.recovery=e.returnSpan;e.cooldown=1.1;
    if(sites.length<2)return;
    e.calledPhase=e.enraged?2:1;
    const targets=markedPlayers(e,env,party);
    for(const p of sites){
      const a=spawn(c,p.x,p.z,p.kind);
      a.calledBy=e.id;a.emerging=c.clock;a.alert=5;a.cooldown=.72;
      const goal=targets.reduce((near,o)=>!near||dist(o,p)<dist(near,p)?o:near,null);
      if(goal)[a.dx,a.dz]=unit(goal.x-a.x,goal.z-a.z);
      effect(c,'arrival',p,.56,{boss:e.kind,source:e.id,at:c.clock,cue:p===sites[0]?'reinforce':undefined})
    }
    env.sound('reinforce')
  }
  // Roll once on the host. The charge holds actual coordinates, so a
  // warning, a resumed save and the eventual hit all use the same points.
  function scatterMarks(e,solid,targets,radius,budget){
    const marks=[];
    for(const {x,z} of targets)if(!marks.some(p=>p.x===x&&p.z===z))marks.push({x,z});
    const fixed=marks.length;
    if(!fixed)return marks;
    const seed=Math.floor(Math.random()*0x1000000),limit=TYPES[e.kind].sight+1;
    const extent=(e.enraged?12.9:9.7)+max(0,radius-1.25);
    const count=fixed+(e.enraged?Math.ceil(budget*1.7):budget);
    // Bounded rejection sampling around all visible players. Keep extra
    // room around each original mark to allow a sidestep in any direction.
    for(let i=0;marks.length<count&&i<40*budget;i++){
      const centre=marks[i%fixed],angle=TAU*Iso.hash(i,1,seed);
      const r=radius*2.7+(extent-radius*2.7)*Iso.hash(i,2,seed);
      const p={x:centre.x+r*cos(angle),z:centre.z+r*sin(angle)};
      if(dist(e,p)>limit||solid(p.x,p.z))continue;
      if(marks.some((m,j)=>dist(m,p)<radius*(j<fixed?2.7:2.15)))continue;
      if(clear(e,p,solid,.04))marks.push(p)
    }
    return marks
  }
  const turningStrikes=new Set(['claw','bite','sweep','rake','twinCut']);
  function windUp(e, skill, total, props = {}) {
    const q=e.charge={skill,total,left:total,...props};
    // Contact is frame 14 (10 anticipation + 4 delivery). The return
    // stroke occupies the next ten frames, including on chained attacks.
    if(isBoss(e.kind))e.returnSpan=skill==='overload'?.24:skill==='coronation'?.23:skill==='overheat'?.48:total*10/14;
    // The first part of a melee wind-up is footwork. Commit before drawing
    // the red arc, keeping at least 240 ms to dodge the final direction.
    if(turningStrikes.has(skill)&&total>.24&&!q.rival&&e.track?.slot!=null){
      q.pivot={slot:e.track.slot,left:min(.16,total*.32,total-.24)}
    }
  }
  function adjustStrike(c,e,env,party,dt){
    const q=e.charge,pivot=q.pivot;
    const step=min(dt,pivot.left);
    const goal=party.find(a=>a.hp>0&&targetSlot(env,a)===pivot.slot);
    if(goal&&dist(e,goal)<=TYPES[e.kind].sight*(env.visibility?.(e)??1)&&clear(e,goal,env.solid,.04)){
      observe(c,e,env,goal);
      const at=intercept(e,goal,env.solid,min(.18,q.left));
      turnToward(e,at,step*8)
    }
    if((pivot.left-=dt)<=1e-8||q.left-dt<.24+dt)delete q.pivot
  }
  function releaseEye(c, e, env, party) {
    const {skill, marks, radius,inner=0,rise} = e.charge;
    e.lastSkill = skill;
    e.attack = 1;
    e.charge = null;
    e.cooldown = e.enraged ? .64 : .91;
    e.recovery=e.returnSpan||.36;
    if (skill === 'overload') {
      e.recovery=.24;
      effect(c, 'iceBurst', e, .5, {radius:1.8,skill,source:e.id});
      e.cooldown = .25;
    } else if (skill === 'barrage') {
      startSalvo(c,e,env,rise,22);
      // A short reset between the fan and falling ice leaves time to
      // change direction. The second tell still samples a visible target.
      e.cooldown=e.enraged?.39:.55;
      env.sound('zap');
    } else {
      if(skill==='nova'){
        e.followUp='iceRing'
      }else if(skill==='iceRing'){
        e.recovery=.78;e.cooldown=e.enraged?1.05:1.35
      }
      for (const point of marks) {
        if(!clear(e,point,env.solid,.035))continue;
        effect(c, 'iceBurst', point, .46, {radius,inner,skill,source:e.id});
        for (const a of party) {
          const d=dist(a,point);
          if (d <= radius && d>=inner && clear(point,a,env.solid,.035))
            enemyHit(c,env,e,a,skill==='nova'?48:skill==='iceRing'?44:41,point);
        }
      }
      env.sound('iceCrack');
    }
  }
  function guardArchive(c, e, env, party, dt, elapsed) {
    const stats = TYPES.frostEye;
    if (!e.enraged && e.hp <= e.maxHp / 2) {
      // Interrupt the old tell. Overload is a safe window to punish the boss.
      e.enraged = true;e.recovery=0;e.followUp='';e.attack=0;e.salvo=null;
      windUp(e,'overload',1.2);
      env.sound('overload');
    }
    if (e.charge) {
      if ((e.charge.left -= dt) <= 0) releaseEye(c,e,env,party);
      return;
    }
    // Track living explorers. An escort can take damage but is never targeted.
    const targets=markedPlayers(e,env,party);
    if(e.recovery>0){
      e.recovery=max(0,e.recovery-dt);
      if(e.recovery>0)return
    }
    if(e.followUp==='iceRing'){
      // Only punish a retreat into the outer band. The inner safe zone
      // stays fixed, so rolling in beats both attacks without auto-aim.
      e.followUp='';
      const radius=e.enraged?5.45:4.9,inner=2.3;
      if(targets.some(a=>dist(a,e)>=inner&&dist(a,e)<=radius+.55)){
        windUp(e,'iceRing',e.enraged?.58:.73,{marks:[{x:e.x,z:e.z}],radius,inner,chain:true});
        env.sound('frostDraw')
      }else e.recovery=.48;
      return
    }
    if (!targets.length) { e.alert = max(0,e.alert-elapsed); return; }
    const goal = targets.reduce((a,b) => dist(e,a) <= dist(e,b) ? a : b);
    const d = dist(e,goal);
    e.alert = 3;
    if (e.attack > 0) return recoverFacing(e,goal,elapsed);
    observe(c,e,env,goal);
    if(turnToward(e,goal,e.lastSkill?elapsed*10:PI))return;
    if (e.cooldown > 0) {
      // Stay on the archive platform even if a player retreats down the shaft.
      const step = min(d-1.7,stats.speed*dt);
      const x = e.dx*step, z = e.dz*step;
      if (step > 0 && hypot(e.x+x-e.anchor.x,e.z+z-e.anchor.z) <= 3) {
        move(e,x,z,env.solid,stats.radius*.69);
        if (e.moving) e.stride += 6.5*step;
      }
      return;
    }
    const fast = e.enraged;
    if(e.lastSkill!=='barrage'&&e.lastSkill!=='overload'&&callGuards(c,e,env,party))return;
    if (e.lastSkill === 'barrage' || e.lastSkill === 'overload') {
      const radius=fast?1.35:1.15;
      windUp(e,'hail',fast ? .87 : 1.04,{marks:scatterMarks(e,env.solid,targets,radius,15),radius});
    } else if (d <= 2.45 && e.lastSkill !== 'nova' && e.lastSkill !== 'iceRing') {
      windUp(e,'nova',fast ? .86 : 1.02,{marks:[{x:e.x,z:e.z}],radius:fast ? 2.8 : 2.55});
    } else {
      const at=intercept(e,goal,env.solid,fast?.76:.97,fast?6.8:5.8);
      [e.dx,e.dz]=unit(at.x-e.x,at.z-e.z);
      windUp(e,'barrage',fast ? .76 : .97,{rise:bulletRise(env,e,at)});
    }
    env.sound(e.charge.skill==='nova'?'frostDraw':'alarm');
  }
  // Noise and a glimpse have different lifetimes. Remember positions, never a
  // live player reference. An alarm cannot recursively wake the entire island.
  function investigate(e,p,seconds){
    if(e.returning||e.alert>0&&e.track?.slot!=null)return;
    e.alert=max(e.alert,seconds);
    e.track={x:p.x,z:p.z}
  }
  function soundAlarm(c,p,range,pack=false){
    for(const e of c.enemies){
      if(isBoss(e.kind)||e.hp<=0||dist(e,p)>range)continue;
      if(pack?!['wolf','alpha'].includes(e.kind):wild.has(e.kind))continue;
      investigate(e,p,3.6)
    }
  }
  const targetSlot=(env,a)=>a===env.player?0:a===env.partner?.player?1:2+(env.allies||[]).indexOf(a);
  function observe(c,e,env,a){
    const slot=targetSlot(env,a),prev=e.track;
    const dt=prev&&c.clock-prev.at;
    let vx=0,vz=0;
    if(prev?.slot===slot&&dt>0&&dt<.16){
      const dx=(a.x-prev.x)/dt,dz=(a.z-prev.z)/dt;
      // Ignore jumps in position, rolls and knockback. Aim is based only on
      // motion already visible to this enemy, never on movement inputs.
      if(hypot(dx,dz)<6){
        const blend=1-Math.exp(-dt*23);
        vx=prev.vx+(dx-prev.vx)*blend;vz=prev.vz+(dz-prev.vz)*blend
      }
    }
    if(!e.alert&&c.expedition&&!isBoss(e.kind)){
      const pack=e.kind==='wolf'||e.kind==='alpha';
      if(pack||!wild.has(e.kind))for(const other of c.enemies){
        if(other===e||other.hp<=0||other.alert||isBoss(other.kind)||dist(other,e)>(pack?8:7))continue;
        if(pack?!['wolf','alpha'].includes(other.kind):wild.has(other.kind))continue;
        if(clear(e,other,env.solid))investigate(other,a,3.6)
      }
    }
    e.track={slot,x:a.x,z:a.z,vx,vz,at:c.clock};
    e.alert=4
  }
  // Break the chase outside the defended area. Never reset HP, teleport,
  // or turn away in the middle of a committed attack or a close exchange.
  function returnToPost(c,e,env,goal,dt){
    const post=e.post;
    if(!post)return false;
    const distance=dist(e,post),bound=e.patrol?22:wild.has(e.kind)?20:16;
    if(distance<.8||e.provokedUntil>c.clock||goal&&(distance<bound+2&&dist(e,goal)<2.5||dist(goal,post)<bound*.7)){
      delete e.returning;
      if(distance<.8&&!e.alert)delete e.post;
      return false
    }
    if(!e.returning){
      if(e.alert>0&&distance<bound)return false;
      e.alert=0;delete e.track;
      e.returning={x:e.x,z:e.z,check:c.clock+1.5}
    }
    const r=e.returning;
    if(c.clock>=r.check){
      // A closed door can cut off a previous post. Hold the current side.
      if(dist(e,r)<.25){delete e.returning;delete e.post;return false}
      r.x=e.x;r.z=e.z;r.check=c.clock+1.5
    }
    pursue(c,e,post,env.solid,dt*.78);
    return true
  }
  function targetInSight(e,env,party){
    const boss=isBoss(e.kind),s=TYPES[e.kind];
    const range=boss?s.sight:(s.sight+(e.patrol?1:0)+(e.alert>0?2:0))*(env.visibility?.(e)??1);
    let goal,best=Infinity;
    for(const a of party){
      if(a.hp<=0)continue;
      const escort=env.allies?.includes(a);
      if(boss&&escort)continue;
      const d=dist(e,a);
      const score=d+(escort ? .8 : 0)-(e.track?.slot===targetSlot(env,a) ? .9 : 0);
      if(d>range||score>=best||!clear(e,a,env.solid,.04))continue;
      goal=a;best=score
    }
    return goal
  }
  // Solve a short intercept from sampled velocity. Cap the lead and reject
  // guesses across a corner. Once the tell appears the aim never homes.
  function intercept(e,goal,solid,delay,speed=0,cap=1.45){
    const t=e.track;
    if(!t||(!t.vx&&!t.vz))return goal;
    let at=goal;
    for(let i=0;i<(speed?4:1);i++){
      const seconds=min(cap,delay+(speed?dist(e,at)/speed:0));
      at={x:goal.x+t.vx*seconds,z:goal.z+t.vz*seconds}
    }
    return clear(goal,at,solid,.05)&&clear(e,at,solid,.05)?at:goal
  }
  const dashSpeed=k=>k==='goldRider'?13.5:k==='tern'||k==='goldGuardian'||k==='hound'||k==='tideHound'?12:k==='sweeper'?9:10.5;
  const shotSpeed=skill=>skill==='snipe'?17:skill==='burst'?10:skill==='barrage'||skill==='goldFan'?8:9;
  const gunner=new Set(['bolt','burst','snipe','net','dart','barrage','goldFan','mine','rocket','crate','alert']);
  function reposition(c,e,goal,solid,dt,d){
    const s=TYPES[e.kind],r=s.radius*.69;
    if(!gunner.has(s.skill)){
      // Close after recovery, but leave room to see and dodge the next blow.
      const gap=s.skill==='dash'?1.65:s.reach*.73;
      if(d>gap)pursue(c,e,goal,solid,min(dt,(d-gap)/s.speed));
      return
    }
    // Alternate the firing lane between shots, backing off if crowded.
    const [x,z]=unit(goal.x-e.x,goal.z-e.z);
    const step=s.speed*dt*.8,radial=d<min(3,s.reach*.55)?-.87:d>s.reach*.84?.65:0;
    const side=(e.id+(e.turn||0))%2?1:-1;
    for(const sign of [side,-side]){
      const dx=step*(radial*x+sign*z*.68),dz=step*(radial*z-sign*x*.68);
      const next={x:e.x+dx,z:e.z+dz};
      if(!clear(e,next,solid,r)||!clear(next,goal,solid,.04))continue;
      move(e,dx,dz,solid,r);
      e.stride+=hypot(dx,dz)*6.5;
      break
    }
  }
  function rival(c,e,env,party){
    if(!c.expedition||isBoss(e.kind)||!party.some(a=>dist(a,e)<13))return;
    let best=4.3,mark;
    for(const a of c.enemies){
      if(a===e||!inBox(e,a,best)||a.hp<=0||isBoss(a.kind))continue;
      const d=dist(e,a);
      if(d>=best)continue;
      const hunt=['wolf','alpha','bear'].includes(e.kind)&&['boar','deer','hare'].includes(a.kind)
        ||e.kind==='bear'&&a.kind==='wolf';
      if(!hunt&&(wild.has(a.kind)===wild.has(e.kind)||!['security','hound','guard','suppressor'].some(k=>e.kind===k||a.kind===k)))continue;
      if(clear(e,a,env.solid,.05)){best=d;mark=a}
    }
    return mark
  }
  // Fighting machines and wildlife never grant remote player kills or weapon experience.
  function enemyHit(c,env,e,a,damage,origin=e){
    const radial=origin!==e,dx=a.x-origin.x,dz=a.z-origin.z;
    const centered=hypot(dx,dz)<.1;
    return strike(c,env,a,damage,true,{
      dx:centered?e.dx:dx,dz:centered?e.dz:dz,
      melee:!radial,heavy:isBoss(e.kind)&&e.lastSkill!=='hook'
    })
  }
  function contact(c,env,e,a,damage,party){
    if(!a||a.hp<=0)return;
    if(party.includes(a)){
      if(!enemyHit(c,env,e,a,damage))return;
      if(['medic','fisher','sweeper','plow'].includes(e.kind))a.slow=max(a.slow||0,e.kind==='fisher'?2:1.25);
      if(['riot','bear','fork','warden','tideGiant'].includes(e.kind)){
        a.pushX=(a.pushX||0)+e.dx*.94;a.pushZ=(a.pushZ||0)+e.dz*.94
      }
    }else{
      a.hp=max(0,a.hp-enemyDamage(c,damage));a.hurt=1;
      if(!a.hp){
        if(a.poisonTicks)spreadPoison(c,a.poisonSlot===1?env.partner:env,a,a.poisonSlot??0);
        dropEnemy(c,env,a,wild.has(a.kind)?trophies(a.kind):{scrap:1})
      }
    }
  }
  function swingEffect(c,env,e,type,life,cue,attrs={}){
    // The guest can be on the opposite end of the island. Carry the sound
    // with the short-lived effect and let each listener test their distance.
    effect(c,type,e,life,{dx:e.dx,dz:e.dz,cue,at:c.clock,source:e.id,...attrs});
    if(dist(e,env.player)<12)env.sound(cue)
  }
  function dashStep(c,e,env,party,dt){
    const d=e.rush,go=min(d.left,dt*d.speed),r=TYPES[e.kind].radius*.69;
    const stop=()=>{
      e.rush=null;e.attack=1;e.cooldown=max(e.cooldown,1.1);
      if(e.kind==='warden'){
        e.recovery=.9;e.cooldown=1.3;
        effect(c,'brake',e,.39,{warden:'brake',dx:e.dx,dz:e.dz})
      }
      effect(c,'spark',e,.28,{dx:-e.dx,dz:-e.dz,big:true,hostile:true})
    };
    for(let n=0;n<go;n+=.1){
      const step=min(.1,go-n),x=e.x+e.dx*step,z=e.z+e.dz*step;
      if(!free(env.solid,x,z,r)||env.solid.connected&&!env.solid.connected(e.x,e.z,x,z))return stop();
      e.x=x;e.z=z;e.moving=true;e.stride+=step*6;
      if(d.struck)continue;
      for(const a of (e.kind==='fork'||e.kind==='plow'||d.rival?[...party,...c.enemies]:party)){
        if(a===e||a.hp<=0||dist(e,a)>r+.45||!clear(e,a,env.solid))continue;
        if(!party.includes(a)&&(isBoss(a.kind)||a.id!==d.rival&&!['fork','plow'].includes(e.kind)))continue;
        contact(c,env,e,a,d.damage,party);
        // These charges continue beyond the target but only hit once.
        if(e.kind==='tern'||e.kind==='goldRider'||e.kind==='tideHound'){d.struck=true;break}
        return stop()
      }
    }
    d.left-=go;
    if(d.left<.001){
      e.rush=null;e.attack=1;
      if(e.kind==='warden'){
        e.recovery=.88;e.cooldown=1.2;
        effect(c,'brake',e,.39,{warden:'brake',dx:e.dx,dz:e.dz})
      }
    }
  }
  // Commit to an aim before the warning. Decisions use only visible
  // positions and the previous cast, never controls, invulnerability or HP use.
  const royalArena=9,driveWidth=1,slamRadius=4.6;
  function royalRest(e,rest,steps,follow=''){
    e.recovery=max(rest,e.attack&&e.returnSpan||0);e.cooldown=e.recovery+steps;e.followUp=follow;
    e.orbit=-(e.orbit||1)
  }
  function royalAdvance(e,solid,x,z){
    if(dist(e.anchor,{x,z})>royalArena||!free(solid,x,z,TYPES.goldLord.radius*.69))return false;
    return !solid.connected||solid.connected(e.x,e.z,x,z)
  }
  // The king must land inside his arena, independently of the echoes.
  function driveRange(e,solid,limit){
    const r=TYPES.goldLord.radius*.69;
    let length=0,x=e.x,z=e.z;
    while(length<limit){
      const next=min(limit,length+.12),u=e.x+e.dx*next,v=e.z+e.dz*next;
      if(dist(e.anchor,{x:u,z:v})>royalArena||!free(solid,u,v,r)||solid.connected&&!solid.connected(x,z,u,v))break;
      x=u;z=v;length=next
    }
    return length
  }
  // Echoes are poses. Replicate each aim and the shared clock so a guest
  // never has to guess where the host saw the player.
  const bounded=t=>max(0,min(1,t));
  function drivePoint(e,q,d){
    return {x:q.x+e.dx*d,z:q.z+e.dz*d}
  }
  const echoes=[
    {start:0,flight:.62,linger:.4,share:.3},
    {start:.76,flight:.62,linger:.4,share:.3},
    {start:1.54,flight:.76,linger:.46,share:.4}
  ];
  const echoSpan=2.76,echoLock=.38;
  function echoFrame(q,time,i){
    const beat=echoes[i];
    // Finish an old save already in flight on its original clock.
    const age=q.echoes?time*2*echoSpan-beat.start:time-i*.13;
    const flight=q.echoes?beat.flight:.18,linger=q.echoes?beat.linger:.06;
    return {age,flight,linger,t:bounded(age/flight)**1.24}
  }
  function echoTarget(e,env,party){
    const a=e.royalTarget===1?env.partner?.player:env.player;
    if(a?.hp>0&&party.includes(a)&&dist(e,a)<=TYPES.goldLord.sight&&clear(e,a,env.solid,.04))return a
  }
  const echoAim=({x,z})=>({x,z,tx:x,tz:z});
  function aimEcho(e,q,i,env,party,dt){
    const a=echoTarget(e,env,party);
    const aim=q.echoes[i];
    if(!aim){
      const prev=q.echoes[i-1];
      q.echoes[i]=echoAim(a||{x:prev.tx,z:prev.tz});
    }else if(a){
      // Track ordinary running but don't snap a flying echo across a dash.
      const x=a.x-aim.tx,z=a.z-aim.tz,k=min(1,8.5*dt/(hypot(x,z)||1));
      aim.tx+=k*x;aim.tz+=k*z
    }
  }
  function echoPose(e,q,i,t){
    const origin=q.x==null?e:q,reach=2.35,aim=q.echoes?.[i];
    const d=aim?dist(origin,aim):q.echoDistance??q.distance+.58;
    const [ux,uz]=aim&&d>.01?unit(aim.x-origin.x,aim.z-origin.z):[e.dx,e.dz];
    // Bend out to opposite flanks, then come over the top on the last
    // punch. The last tangent of the quadratic points at the locked mark.
    const flank=i===0?-.76:i===1?.86:-.43,front=Math.sqrt(1-flank*flank);
    const end=d-front*reach,bow=min(3.6,max(1.15,end*.76/front));
    const sweep=2*t*(1-t);
    const along=end*t*t+max(0,end-front*bow)*sweep;
    const side=flank*(reach*t*t+(reach+bow)*sweep);
    // Bend only the untravelled part of the curve. The launch segment is
    // invariant while tracking, including the fist sweep and its wake.
    const swing=bounded((t-echoLock)/(1-echoLock)),progress=swing*swing*(3-2*swing);
    const x=origin.x+along*ux+side*uz+(aim?progress*(aim.tx-aim.x):0);
    const z=origin.z+along*uz-side*ux+(aim?progress*(aim.tz-aim.z):0);
    const goal=aim?{x:aim.tx,z:aim.tz}:drivePoint(e,origin,d),[dx,dz]=unit(goal.x-x,goal.z-z);
    const fist={x:x+dx*reach*progress,z:z+dz*reach*progress};
    const rise=sin(PI*bounded(t/.93));
    return {x,z,dx,dz,fist,progress,travel:t,lift:.08+(i===0?.71:i===1?1.18:2.14)*rise*rise}
  }
  // Sample the body and the striking arm together. A wall across the bow
  // must stop that punch even if a straight ray to the target is clear.
  function traceEcho(e,q,i,solid,until,visit){
    const end=min(until,q.echoEnds?.[i]??1);
    let a=echoPose(e,q,i,0);
    for(let j=1;a.travel<end;j++){
      const b=echoPose(e,q,i,min(j/24,end));
      if(!clear(a,b,solid,.035)||!clear(a.fist,b.fist,solid,.035)||!clear(b,b.fist,solid,.035))break;
      visit?.(a,b);
      a=b
    }
    return a
  }
  // The first half of the replicated clock still belongs to the echoes.
  // Map the second half linearly to seconds so saves, co-op interpolation
  // and the shrinking seal all use the same single countdown.
  const ascent=.4,hover=.48,descent=.26,airSpan=ascent+hover+descent;
  const airProgress=q=>q?.distance?bounded(1-2*q.left/q.total):0;
  // Follow the same visible target from the third punch into the overhead
  // wind-up. The last .52s remain committed so a late roll can escape.
  const steerUntil=airSpan-.52,steerSpeed=10;
  const royalLocked=q=>airProgress(q)*airSpan>=steerUntil-1e-8;
  function guideLanding(e,q,env,party,seconds){
    const target=echoTarget(e,env,party);
    if(!target)return;
    // Preserve the gap for the follow-up punch. Project the current target
    // back inside the throne arena before rate-limiting the steering mark.
    const u=target.x-.58*e.dx-e.anchor.x,v=target.z-.58*e.dz-e.anchor.z;
    const scale=min(1,(royalArena-.001)/(hypot(u,v)||1));
    const dx=e.anchor.x+u*scale-q.landing.x,dz=e.anchor.z+v*scale-q.landing.z;
    const length=hypot(dx,dz);
    if(length<1e-6)return;
    const f=min(1,steerSpeed*seconds/length);
    const next={x:q.landing.x+dx*f,z:q.landing.z+dz*f};
    if(dist(e.anchor,next)<=royalArena&&clear(e,next,env.solid,TYPES.goldLord.radius*.69))
      q.landing=next
  }
  function leap(q){
    const time=airProgress(q)*airSpan;
    if(time<ascent)return .44*time/ascent;
    if(time<ascent+hover)return .44+.21*(time-ascent)/hover;
    return 1-.35*(airSpan-time)/descent
  }
  function drawBack(t){
    const lift=bounded((t-.38)/.24),drop=bounded((t-.62)/.16);
    return lift*lift*(3-2*lift)*(1-drop*drop*(3-2*drop))
  }
  // The third echo masks the crouch. Reach the seal at the apex, hold
  // there while drawing both fists back, then strike straight down.
  function royalJump(q,groundY){
    const t=leap(q),wind=bounded(1-(q.left-q.total/2)/(q.echoes?.29:q.total*.12));
    const rise=bounded(t/.44),cross=bounded((t-.08)/.36);
    // Keep the mask, raised fists and sun in frame. Screen clearance
    // only limits the rendered height, never the world-space trajectory.
    const peak=groundY==null?5.1:min(5.1,max(0,(groundY-163)/Iso.Y));
    const fall=bounded((t-.65)/.35);
    const height=peak*(rise*(2-rise)-fall*fall);
    return {t,height,overhead:drawBack(t),advance:cross*cross*(3-2*cross),
      crouch:wind*wind*(3-2*wind)*(1-bounded(t/.15))**2,fall}
  }
  function royalEchoes(e,solid,draw){
    const q=e.rush;
    if(!q?.distance||q.left<=0)return;
    const time=1-q.left/q.total;
    for(let i=0;i<3;i++){
      const {age,flight,linger,t}=echoFrame(q,time,i);
      if(age<0||(q.echoes?!q.echoes[i]:age>=flight+linger))continue;
      const end=q.echoEnds?.[i]??1,clipped=t>end;
      const cutoff=clipped?bounded((age-flight*end**(1/1.24))/.38):0;
      if(cutoff>=1||end===0)continue;
      // Once a punch has landed, hold that exact pose at its own mark.
      // The caster is moving now. Never resweep a finished attack.
      const pose=clipped?echoPose(e,q,i,end):t===1?echoPose(e,q,i,1):traceEcho(e,q,i,solid,t);
      if(!clipped&&pose.travel<t)continue;
      const settle=bounded(((age-flight)/linger-.3)/.7);
      const echoRecoil=q.echoes?.2*settle:settle;
      const fade=settle*settle*(3-2*settle);
      // Fade in launch order, fully transparent at touchdown. Derive it
      // from the shared jump clock so a replay or guest sees the same fade.
      const delay=.12*i;
      const out=max(cutoff,q.echoes?bounded((airProgress(q)-delay)/(1-delay)):0);
      const dissolve=out*out*(3-2*out);
      const opacity=(.7+i*.05)*bounded(age/(flight*.12))*(1-fade*(q.echoes?.56:1))*(1-dissolve);
      draw({...e,...pose,echo:i+1,echoRecoil,dissolve,clipped,hurt:0,hitReact:null,opacity,moving:false})
    }
  }
  function crystalFront(f){
    return 1.55+(f.radius-1.55)*bounded(f.age/f.spread)
  }
  function crystalHit(c,e,env,party,f){
    const edge=crystalFront(f);
    for(const a of party){
      const slot=targetSlot(env,a),d=dist(f,a);
      if(d>edge||d<f.previous||f.hit.includes(slot)||!clear(f,a,env.solid,.035))continue;
      f.hit.push(slot);
      enemyHit(c,env,e,a,f.damage,f)
    }
    f.previous=edge
  }
  function royalDrive(c,e,env,party,dt){
    const q=e.rush;
    if(!q.distance){e.rush=null;royalRest(e,.5,0);return} // old single-pass save
    const before=1-q.left/q.total;
    // Split a tick crossing takeoff so no frame is lost at the seam.
    const half=q.total/2,ground=min(dt,max(0,q.left-half));
    const trackStart=half*echoes[2].start/echoSpan;
    const trackGround=min(ground,max(0,q.total-q.left+ground-trackStart));
    const trackAir=min(dt-ground,max(0,steerUntil-airProgress(q)*airSpan));
    q.left=max(0,q.left-ground-(dt-ground)*half/airSpan);
    if(q.left<1e-9)q.left=0;
    const now=1-q.left/q.total;
    for(let i=0;i<3;i++){
      const {t:from}=echoFrame(q,before,i),{age,t:to}=echoFrame(q,now,i);
      if(q.echoes&&age>=0&&from<echoLock)aimEcho(e,q,i,env,party,dt);
      if(to===from)continue;
      // Clip the first chord to the previous frame, then sweep every
      // intervening chord. A long tick cannot cut across a curved path.
      const tip=traceEcho(e,q,i,env.solid,to,(a,b)=>{
        if(b.travel<=from)return;
        const p=a.travel<from?echoPose(e,q,i,from).fist:a.fist;
        const dx=b.fist.x-p.x,dz=b.fist.z-p.z,len=hypot(dx,dz)||1;
        for(const target of party){
          const slot=targetSlot(env,target);
          if(q.hit[i].includes(slot))continue;
          // The full width is lateral. Keep the front close to the
          // knuckles until they reach the round impact mark.
          const along=((target.x-p.x)*dx+(target.z-p.z)*dz)/len;
          if(b.travel<1&&along>len+.2)continue;
          const t=bounded(along/len);
          const hit={x:p.x+t*dx,z:p.z+t*dz};
          if(dist(hit,target)>q.radius||!clear(hit,target,env.solid,.035))continue;
          // Spaced punches can all connect outside the invulnerability
          // window. Share the former single-hit damage across the combo.
          const damage=q.echoes?Math.round(q.damage*echoes[i].share):q.damage;
          q.hit[i].push(slot);enemyHit(c,env,e,target,damage,b)
        }
      });
      if(tip.travel<to){
        (q.echoEnds??=[1,1,1])[i]=tip.travel
      }else if(to===1){
        effect(c,'goldBloom',tip.fist,.42,{skill:'goldDrive',echo:i+1,dx:tip.dx,dz:tip.dz,radius:1.55,
          cue:'royalImpact',source:e.id,at:c.clock});
        env.sound('royalImpact')
      }
    }
    if(q.landing&&trackGround+trackAir>1e-8)guideLanding(e,q,env,party,trackGround+trackAir);
    const mark=q.landing||drivePoint(e,q,q.distance),advance=royalJump(q).advance;
    const startX=e.x,startZ=e.z;
    const dx=q.x+(mark.x-q.x)*advance-startX,dz=q.z+(mark.z-q.z)*advance-startZ;
    const steps=Math.ceil(hypot(dx,dz)/.1);
    for(let j=1;j<=steps;j++){
      const x=startX+dx*j/steps,z=startZ+dz*j/steps;
      if(!royalAdvance(e,env.solid,x,z)){
        if(advance===1)q.landing={x:e.x,z:e.z};
        break
      }
      e.x=x;e.z=z
    }
    if(q.left>0)return;
    e.rush=null;e.attack=1;
    const f={type:'goldBloom',skill:'goldSlam',x:e.x,z:e.z,age:0,life:1.16,
      source:e.id,at:c.clock,cue:'royalRing',radius:slamRadius,spread:.62,previous:0,damage:46,hit:[]};
    c.fx.push(f);crystalHit(c,e,env,party,f);
    env.sound('royalRing');
    royalRest(e,.8,0,'sweep')
  }
  // The second blow hangs, the third snaps back, then a committed finisher.
  // Leave enough time after every contact for the player's hit immunity.
  const punches=[
    {wind:32,rage:27,step:.32,damage:23,radius:3.15,halfAngle:1.22},
    {wind:62,rage:52,step:.26,damage:31,radius:3.55,halfAngle:1.55},
    {wind:28,rage:27,step:.16,damage:17,radius:3.05,halfAngle:1.16},
    {wind:56,rage:47,step:.24,damage:36,radius:3.55,halfAngle:1.55}
  ];
  const punchLink=.2;
  function royalSweep(e,env,index=0,chain=false){
    const {wind,rage,step,damage,radius,halfAngle}=punches[index];
    const a=e.royalTarget===1?env.partner?.player:env.player;
    const room=a?max(0,dist(e,a)-1.16):0;
    const stride=driveRange(e,env.solid,min(room,step));
    // A landing or inner-ring counter already starts with another attack.
    // Give those a two-punch finish. Standalone combinations get all four.
    const count=index?e.boxing?.count||2:chain?2:punches.length;
    e.boxing={index,count,stride,previous:index?e.boxing?.stride||0:0,reach:a?dist(e,a)-stride:2.35};
    windUp(e,'goldSweep',(e.enraged?rage:wind)/60,{
      radius,halfAngle,damage,reverse:!!(index%2),chain,
      plant:{x:e.x,z:e.z,dx:e.dx,dz:e.dz}
    });
    e.returnSpan=index+1===count?.87:.67;
    env.sound('alarm')
  }
  function inArc(e,a,radius,halfAngle){
    const d=dist(e,a);
    return d<=radius&&(a.x-e.x)*e.dx+(a.z-e.z)*e.dz>=d*cos(halfAngle)
  }
  function royalFollow(e,env,party){
    const a=e.royalTarget===1?env.partner?.player:env.player;
    const index=e.followUp==='sweep'?0:(e.boxing?.index??0)+1;
    const next=punches[index];
    // No blind pivot on a sidestep, ally swap or roll through the king.
    if(!next||!a||!party.includes(a)||a.hp<=0||!inArc(e,a,next.radius-.12,min(1.22,next.halfAngle))||!clear(e,a,env.solid,.04)){
      royalRest(e,.54,.39);
      return
    }
    e.followUp='';
    royalSweep(e,env,index,true)
  }
  function royalTell(e,env,party,goal,d){
    const fast=e.enraged,last=e.lastSkill;
    const slot=targetSlot(env,goal),read=e.lastMark;
    const same=read&&read.slot===slot;
    const drift=same?(goal.x-read.x)*read.dx+(goal.z-read.z)*read.dz:0;
    const flank=same?abs((goal.x-read.x)*read.dz-(goal.z-read.z)*read.dx):0;
    e.lastMark={slot,x:goal.x,z:goal.z,dx:e.dx,dz:e.dz};
    e.royalTarget=slot;
    let skill;
    if(last==='coronation')skill='goldSpire';
    else if(d<=3.08){
      if(d>1.1&&(!last||last!=='goldRing'&&(flank>1.4||last==='goldSweep')))skill='goldRing';
      else if(last==='goldSweep'&&d<=1.1)skill='goldSpire';
      else skill='goldSweep'
    }else if(d<=3.55&&last!=='goldRing'&&drift<1)skill='goldRing';
    else{
      // Chase a retreat, intercept a mid-range opponent, or close after
      // sustained ranged pressure. A blocked lane falls back to a cast.
      const press=drift>1.05||d<5.55&&last!=='goldFan'||e.rangedCount>=2||last==='goldSpire'&&d<7.8;
      const distance=press&&!(e.driveLock>0)?driveRange(e,env.solid,min(8.5,d-.58)):0;
      if(distance>=2.4&&distance>=min(6,d-1)){
        windUp(e,'goldDrive',fast?.77:.98,{distance,echoDistance:d,radius:driveWidth,damage:20});
        e.charge.echoes=[echoAim(goal)];
        env.sound('alarm');return
      }
      skill=last==='goldFan'||last==='goldRing'&&flank>1?'goldSpire':'goldFan'
    }
    if(skill==='goldSweep')return royalSweep(e,env);
    if(skill==='goldSpire'){
      const marks=scatterMarks(e,env.solid,markedPlayers(e,env,party),1.24,18);
      windUp(e,skill,fast?.82:1.02,{marks,radius:1.24,damage:39})
    }else if(skill==='goldRing'){
      windUp(e,skill,fast?.54:.69,{
        marks:[{x:e.x,z:e.z}],radius:fast?4.1:3.6,inner:1.05,damage:48
      })
    }else{
      const s=TYPES.goldLord;
      windUp(e,skill,fast?.84:1.05,{distance:s.sight,damage:24,rise:bulletRise(env,e,goal)})
    }
    env.sound('alarm')
  }
  const royalSounds={goldFan:'royalFan',goldSpire:'royalSpire',goldRing:'royalRing',coronation:'royalAscend',
    goldSweep:'royalSweep',goldDrive:'royalDrive'};
  function releaseRoyal(c,e,env,party,q){
    const king=e.kind==='goldLord';
    e.lastSkill=q.skill;
    env.sound(king?q.skill==='goldSweep'&&q.reverse?'royalHook':royalSounds[q.skill]:'zap');
    if(king){
      const fast=e.enraged;
      e.lastReverse=!!q.reverse;
      e.rangedCount=q.skill==='goldFan'||q.skill==='goldSpire'?(e.rangedCount||0)+1:0;
      if(q.skill==='coronation'){
        effect(c,'goldBloom',e,.66,{radius:2.7,skill:q.skill,seed:q.seed});
        royalRest(e,.23,0);return
      }
      if(q.skill==='goldDrive'){
        const total=2*echoSpan*(fast?.9:1);
        const echoes=q.echoes||[echoAim(drivePoint(e,e,q.echoDistance??q.distance+.58))];
        e.rush={left:total,total,x:e.x,z:e.z,distance:q.distance,echoDistance:q.echoDistance??q.distance+.58,echoes,
          landing:drivePoint(e,e,q.distance),
          radius:q.radius,damage:q.damage,hit:[[],[],[]]};
        e.driveLock=total/2+airSpan+2.5;return
      }
      if(q.skill==='goldSweep'){
        const {radius,halfAngle,reverse}=q,origin=q.plant||e;
        effect(c,'goldBloom',origin,.32,{skill:q.skill,dx:e.dx,dz:e.dz,radius,halfAngle,reverse});
        for(const a of party)if(inArc(origin,a,radius,halfAngle)&&clear(origin,a,env.solid,.035))enemyHit(c,env,e,a,q.damage);
        if(e.boxing&&e.boxing.index+1<e.boxing.count){
          // The follow-through becomes the wind-up for the other shoulder.
          e.recovery=e.cooldown=punchLink;e.followUp=reverse?'jab':'reverse'
        }else royalRest(e,.87,fast?.32:.46);
        return
      }
      // In phase two the safe centre invites a *frontal* follow-up.
      // The king cannot pivot or change targets to catch a roll behind him.
      if(q.skill==='goldRing'&&fast){
        const a=e.royalTarget===1?env.partner?.player:env.player;
        if(a&&party.includes(a)&&inArc(e,a,q.inner,1.12)&&clear(e,a,env.solid,.04)){
          royalRest(e,.34,0,'sweep');return
        }
      }
      if(q.skill==='goldRing')royalRest(e,.48,fast?.29:.41);
      else royalRest(e,fast?.23:.31,fast?.34:.49)
    }
    if(q.skill==='goldFan'){
      if(king){
        startSalvo(c,e,env,q.rise,q.damage);
        effect(c,'goldBloom',e,.28,{skill:q.skill,radius:1.6,dx:e.dx,dz:e.dz})
      }else volley(e,(dx,dz)=>{
        shoot(c,e,'zap',dx,dz,shotSpeed(q.skill),q.distance,q.damage,{env,rise:q.rise}).gilded=true
      });
      return
    }
    for(const point of q.marks){
      if(!clear(e,point,env.solid,.035))continue;
      effect(c,'goldBloom',point,q.skill==='goldSpire'?.8:.56,{skill:q.skill,radius:q.radius,inner:q.inner||0});
      for(const a of party){
        const d=dist(point,a);
        if(d<=q.radius&&d>=(q.inner||0)&&clear(point,a,env.solid,.035))enemyHit(c,env,e,a,q.damage,point)
      }
    }
  }
  function royalAI(c,e,env,party,dt,elapsed){
    const solid=env.solid,stats=TYPES.goldLord;
    e.strafe=0;e.retreat=false;
    e.driveLock=max(0,(e.driveLock||0)-dt);
    if(!e.enraged&&e.hp<=e.maxHp*.5){
      e.enraged=true;e.rush=null;e.attack=0;e.followUp='';e.recovery=0;e.salvo=null;delete e.boxing;
      // One pattern per coronation, shared by both players and the release.
      windUp(e,'coronation',2.2,{seed:Math.floor(Math.random()*0x1000000)});
      env.sound('royalCrown');return
    }
    if(e.rush)return royalDrive(c,e,env,party,dt);
    if(e.charge){
      const q=e.charge;
      q.left-=dt;
      if(q.echoes){
        const a=echoTarget(e,env,party);
        if(a)q.echoes[0]=echoAim(a)
      }
      if(q.plant&&e.boxing){
        const p=q.plant,t=bounded((.184-q.left)/.183),d=e.boxing.stride*t*t*(3-2*t);
        const x=p.x+p.dx*d,z=p.z+p.dz*d;
        if(royalAdvance(e,solid,x,z)){e.x=x;e.z=z}
      }
      if(q.left>1e-8)return;
      e.charge=null;e.attack=1;
      return releaseRoyal(c,e,env,party,q)
    }
    if(e.recovery>0){
      e.recovery=max(0,e.recovery-dt);
      if(e.recovery>1e-8)return
    }
    if(e.followUp)return royalFollow(e,env,party);
    if(e.attack>.1)return;
    if(e.boxing)delete e.boxing;
    // Keep the current opponent through small distance changes in co-op.
    let goal,score=Infinity;
    for(const a of party){
      if(a.hp<=0||env.allies?.includes(a))continue;
      const d=dist(e,a),bias=e.royalTarget===targetSlot(env,a)?1.15:0;
      if(d>stats.sight||d-bias>=score||!clear(e,a,solid,.04))continue;
      goal=a;score=d-bias
    }
    if(!goal){
      e.alert=max(0,e.alert-elapsed);
      if(e.alert)return;
      e.lastMark=null;e.royalTarget=null;e.rangedCount=0;e.lastSkill='';
      if(dist(e,e.anchor)>.18)pursue(c,e,e.anchor,solid,dt);
      return
    }
    e.alert=3;
    const d=dist(e,goal),[x,z]=d>.001?unit(goal.x-e.x,goal.z-e.z):[e.dx,e.dz];
    // Face the target before committing to a lane or arc.
    const error=turnToward(e,goal,(e.enraged?10.5:8.6)*elapsed);
    if(error>.65)return;
    if(e.cooldown<=0){
      if(!error&&(e.lastSkill==='coronation'||!callGuards(c,e,env,party)))royalTell(e,env,party,goal,d);
      return
    }
    // Face the player while circling. Hold the opening distance on the
    // initial approach, then take a longer step back after a melee exchange.
    const pace=stats.speed*(e.enraged?1.22:1)*dt;
    const back=d<2.7&&!!e.lastSkill,forward=d>5.1&&!!e.lastSkill;
    const radial=back?-1.34:forward?.96:0,side=back?.44:forward?.52:.95;
    e.orbit||=1;
    for(const sign of [e.orbit,-e.orbit]){
      const u=e.x+pace*(radial*x+sign*side*z),v=e.z+pace*(radial*z-sign*side*x);
      if(!royalAdvance(e,solid,u,v))continue;
      e.orbit=sign;e.strafe=sign*side;e.retreat=back;e.moving=true;
      e.stride+=dist(e,{x:u,z:v})*5.3;e.x=u;e.z=v;return
    }
    // When crowded against a pillar or at the leash, peel back inwards.
    const [u,v]=unit(e.anchor.x-e.x,e.anchor.z-e.z);
    if(dist(e,e.anchor)>.2&&royalAdvance(e,solid,e.x+pace*u,e.z+pace*v)){
      e.x+=pace*u;e.z+=pace*v;e.stride+=pace*5.3;e.moving=true;e.retreat=true
    }
  }
  // The warden's fists hit the floor just ahead of the tracks. The hook
  // can lead directly into this pose but must not redirect the slam.
  function wardenSlam(e,env,chain=false){
    const mark={x:e.x+e.dx*1.46,z:e.z+e.dz*1.46};
    if(!clear(e,mark,env.solid,.035)){
      e.recovery=.55;e.cooldown=.84;return
    }
    windUp(e,'slam',chain?(e.enraged?.55:.69):(e.enraged?.75:.96),
      {marks:[mark],radius:1.71,damage:49,chain});
    env.sound('hydraulic')
  }
  function wardenTell(c,e,env,goal,d,i,party){
    const fast=e.enraged,last=e.lastSkill,s=TYPES.warden;
    const close=d<=3;
    let skill;
    if(fast&&(last==='overheat'||i%4===0)&&d<7.5)skill='dash';
    else if(!close)skill=last==='hook'||last==='dash'?'crate':'hook';
    else if(d>=1.85&&i%4===0)skill='hook';
    else if(fast&&d<2.65&&(last==='dash'||last==='sweep'))skill='steam';
    else if(last==='sweep'||last==='steam'||!last&&!i)return wardenSlam(e,env);
    else skill='sweep';

    const tells={hook:s.tell,dash:.61,crate:.84,sweep:fast?.44:.57,steam:.74};
    const props={distance:s.reach,damage:s.damage};
    if(skill==='crate'){
      const marks=scatterMarks(e,env.solid,markedPlayers(e,env,party),1.7,12);
      Object.assign(props,{marks,radius:1.7})
    }
    if(skill==='hook'||skill==='dash'){
      const at=intercept(e,goal,env.solid,tells[skill],skill==='dash'?dashSpeed(e.kind):0,1.05);
      if(at!==goal)turnToward(e,at,PI);
      if(skill==='dash'){
        // Preview only the pass the chassis can make, including its leash.
        let length=0;
        const limit=min(8,d+1.45);
        while(length<limit){
          const r=min(limit,length+.15),p={x:e.x+e.dx*r,z:e.z+e.dz*r};
          if(dist(p,e.anchor)>7||!clear(e,p,env.solid,s.radius*.69))break;
          length=r
        }
        if(length<.6){
          if(close)return wardenSlam(e,env);
          skill='hook'
        }else props.distance=length
      }
    }
    if(skill==='steam')Object.assign(props,{marks:[{x:e.x,z:e.z}],radius:2.65,damage:17});
    if(skill==='hook')props.spool=min(d,props.distance);
    windUp(e,skill,tells[skill],props);
    env.sound(skill==='hook'?'ratchet':'alarm')
  }
  function fieldAI(c,e,env,party,dt,elapsed){
    const k=e.kind,s=TYPES[k],boss=isBoss(k),solid=env.solid;
    if(k==='goldLord')return royalAI(c,e,env,party,dt,elapsed);
    if(boss&&!e.enraged&&e.hp<=e.maxHp*.5){
      e.enraged=true;e.rush=null;e.followUp='';e.recovery=0;e.attack=0;
      windUp(e,'overheat',1.35);env.sound('pressureDump');return
    }
    if(e.rush)return dashStep(c,e,env,party,dt);
    if(e.burst&&(e.burst.wait-=dt)<=0){
      const a=e.burst.left*.08-.12;
      shoot(c,e,'zap',e.dx*cos(a)-e.dz*sin(a),e.dz*cos(a)+e.dx*sin(a),shotSpeed('burst'),s.reach+2.5,8,{env,rise:e.burst.rise});
      e.attack=1;
      if(--e.burst.left<=0)e.burst=null;else e.burst.wait=.16
    }
    if(e.charge){
      const q=e.charge;
      if(q.pivot)adjustStrike(c,e,env,party,dt);
      if((q.left-=dt)>0)return;
      // Older crawler, drone and guard snapshots only stored a timer.
      const {skill=s.skill,marks,radius,damage=s.damage}=q;
      e.lastSkill=skill;
      const target=q.rival==null?null:c.enemies.find(a=>a.id===q.rival&&a.hp>0);
      e.charge=null;e.attack=1;e.cooldown=e.enraged?.92:s.delay;
      if(skill==='goldFan')return releaseRoyal(c,e,env,party,q);
      if(boss){
        e.recovery=max(e.returnSpan||0,skill==='slam'?.83:skill==='hook'?.72:skill==='sweep'?.56:.48);
        if(skill==='overheat'){
          effect(c,'vent',e,.76,{warden:skill,dx:e.dx,dz:e.dz});
          e.cooldown=.48;return
        }
      }
      if(skill==='repair'){
        const ally=c.enemies.find(a=>a.id===q.ally&&a.hp>0);
        if(ally&&dist(e,ally)<4&&clear(e,ally,solid)){
          ally.hp=min(ally.maxHp,ally.hp+(k==='medic'?21:14));
          effect(c,'arc',e,.36,{toX:ally.x,toZ:ally.z});effect(c,'aura',ally,.39,{kind:'mend'})
        }
        return
      }
      if(skill==='alert'||skill==='howl'){
        soundAlarm(c,e,11,skill==='howl');env.sound('alarm');
        effect(c,'blast',e,.32,{});return
      }
      if(skill==='dash'){
        e.rush={left:q.distance,total:q.distance,speed:dashSpeed(k),damage,rival:q.rival??null};
        swingEffect(c,env,e,'takeoff',.23,wild.has(k)?'pounce':'ram',{heavy:elite(k)});
        if(k==='sweeper'||k==='plow')effect(c,'hazard',e,3,{radius:1.65,slow:true});
        return
      }
      if(skill==='lance'){
        effect(c,'lance',e,.27,{dx:e.dx,dz:e.dz,range:q.distance});
        for(const a of party){
          const x=a.x-e.x,z=a.z-e.z,along=x*e.dx+z*e.dz;
          if(along<0||along>q.distance||abs(x*e.dz-z*e.dx)>.55||!clear(e,a,solid))continue;
          enemyHit(c,env,e,a,damage)
        }
        env.sound('slash');return
      }
      if(skill==='hook'){
        env.sound('winch');
        let hooked=false;
        for(const a of party){
          const x=a.x-e.x,z=a.z-e.z,along=x*e.dx+z*e.dz;
          if(along<=0||along>q.distance||abs(x*e.dz-z*e.dx)>.57||!clear(e,a,solid)||a.inv>0)continue;
          hooked=true;
          effect(c,'hook',e,.32,{toX:a.x,toZ:a.z,dx:e.dx,dz:e.dz,warden:skill,caught:true});
          if(enemyHit(c,env,e,a,24)){
            a.pushX=-e.dx*max(0,along-1);a.pushZ=-e.dz*max(0,along-1);
            if(!env.allies?.includes(a)&&!e.followUp){
              e.hooked=targetSlot(env,a);e.followUp='slam';e.recovery=e.returnSpan||.3
            }
          }
        }
        if(!hooked){
          let x=e.x,z=e.z;
          for(let d=.1;d<=q.distance;d+=.1){
            const u=e.x+e.dx*d,v=e.z+e.dz*d;
            if(solid(u,v)||solid.connected&&!solid.connected(x,z,u,v))break;
            x=u;z=v
          }
          effect(c,'hook',e,.31,{toX:x,toZ:z,dx:e.dx,dz:e.dz,warden:skill})
        }
        return
      }
      if(skill==='barrage'){
        volley(e,(dx,dz)=>shoot(c,e,'zap',dx,dz,shotSpeed(skill),q.distance,damage,{env,rise:q.rise}));
        env.sound('zap');return
      }
      if(['bolt','burst','snipe','net','dart'].includes(skill)){
        if(target){if(clear(e,target,solid))contact(c,env,e,target,damage,party);return}
        const shot=shoot(c,e,'zap',e.dx,e.dz,shotSpeed(skill),max(q.distance||0,s.reach+1),damage,{env,rise:q.rise});
        if(skill==='net'||skill==='dart')shot.bind=skill==='net'?2:1.1;
        if(skill==='burst')e.burst={left:k==='suppressor'?4:2,wait:.16,rise:q.rise??0};
        env.sound('zap');return
      }
      if(marks){
        for(const point of marks){
          if(boss&&!clear(e,point,solid,.035))continue;
          if(['mine','steam','spray'].includes(skill)){
            effect(c,'hazard',point,skill==='mine'?5:2.4,{radius,damage,arm:.4,mine:skill==='mine',
              ...boss&&{warden:skill,dx:e.dx,dz:e.dz}});continue
          }
          const pound=skill==='slam'||skill==='maul'||skill==='crate';
          effect(c,'blast',point,pound?.42:.3,{radius,pound,...boss&&{warden:skill,dx:e.dx,dz:e.dz}});
          for(const a of target?[...party,target]:party)if(dist(point,a)<=radius&&clear(point,a,solid))contact(c,env,e,a,damage,party)
        }
        env.sound(boss&&skill==='slam'?'pressHit':'heavyHit');return
      }
      const range=skill==='claw'?s.reach+.34:skill==='sweep'?3.1:skill==='twinCut'||skill==='rake'?q.distance:1.65;
      const cue=k==='warden'?'heavyHit':k==='guard'?'piston':skill==='sweep'||skill==='twinCut'?'sawSweep':skill==='bite'?'pounce':'pincer';
      swingEffect(c,env,e,'slash',.23,cue,{range,hostile:true,reverse:!!q.follow,claws:skill==='rake',...boss&&{warden:skill}});
      if(skill==='twinCut'&&!q.follow)windUp(e,'twinCut',.66,{damage,distance:range,follow:true});
      for(const a of target?[...party,target]:party)if(dist(e,a)<range&&(a.x-e.x)*e.dx+(a.z-e.z)*e.dz>-.05&&clear(e,a,solid))contact(c,env,e,a,damage,party);
      return
    }
    if(boss&&e.recovery>0){
      e.recovery=max(0,e.recovery-dt);
      if(e.recovery>0)return
    }
    if(e.followUp==='slam'){
      const a=e.hooked===1?env.partner?.player:env.player;
      e.followUp='';delete e.hooked;
      if(a&&party.includes(a)&&a.hp>0&&inArc(e,a,2.9,1.15)&&clear(e,a,solid,.035))
        return wardenSlam(e,env,true);
      e.recovery=.58;e.cooldown=1;return
    }
    e.alert=max(0,e.alert-elapsed);
    if(!e.alert&&e.track)delete e.track;
    if(e.attack>.05)return recoverFacing(e,targetInSight(e,env,party),elapsed);
    if(!party.length){
      if(e.post)returnToPost(c,e,env,null,dt);
      return
    }
    let goal=targetInSight(e,env,party),ally;
    if(s.skill==='flee'){
      if(goal){const [x,z]=unit(e.x-goal.x,e.z-goal.z);move(e,x*dt*s.speed,z*dt*s.speed,solid,.19);e.stride+=dt*18}
      return
    }
    if(c.expedition&&!boss){
      if(returnToPost(c,e,env,goal,dt))return;
      if(goal||e.alert)e.post??=e.patrol||{x:e.x,z:e.z}
    }
    if(goal)observe(c,e,env,goal);
    if(k==='repair'||k==='medic'){
      ally=c.enemies.find(a=>a!==e&&a.hp>0&&!wild.has(a.kind)&&a.hp<a.maxHp&&dist(a,e)<6&&clear(e,a,solid));
      if(ally)goal=ally
    }
    if(!goal&&!e.alert)goal=rival(c,e,env,party);
    if(!goal){
      if(e.patrol&&!e.alert&&party.some(a=>dist(a,e)<18)){
        const a=c.clock*.5+e.id;
        const x=e.patrol.x+cos(a)*2.3,z=e.patrol.z+sin(a)*2.3;
        if(!solid(x,z)){const [u,v]=unit(x-e.x,z-e.z);move(e,u*dt,v*dt,solid,.28);e.stride+=dt*5}
      }
      if(e.alert&&!boss){
        // A scripted ambush or legacy save can have an alert without a mark.
        const to=env.lure&&dist(e,env.lure)<16?env.lure:e.track||party[e.pursuit]||party[0];
        if(to&&dist(e,to)>.18)pursue(c,e,to,solid,dt)
      }
      return
    }
    const d=dist(e,goal),foe=!ally&&!party.includes(goal),watching=!ally&&!foe;
    if(boss&&e.lastSkill&&turnToward(e,goal,elapsed*10))return;
    if(boss&&watching&&e.cooldown<=0&&e.lastSkill!=='overheat'&&callGuards(c,e,env,party))return;
    if(k==='hermit')e.uncovered=true;
    const reach=ally?2.6:k==='repair'?1.2:s.reach;
    const charging=s.skill==='dash'||k==='bear';
    // Don't start a charge through a gap narrower than the attacker's body.
    // Stop checking just short of the target, who may be backed against a wall.
    const pathBlocked=charging&&d>.6&&!clear(e,
      {x:goal.x+(e.x-goal.x)*.4/d,z:goal.z+(e.z-goal.z)*.4/d},solid,s.radius*.69);
    if(d>reach||pathBlocked||e.cooldown>0&&boss&&d>2.4){
      if(!boss||dist(e,e.anchor)<7){
        const lead=watching&&!pathBlocked&&!boss&&d>reach&&e.track
          ? intercept(e,goal,solid,min(.56,d*.12)) : null;
        pursue(c,e,goal,solid,dt*(k==='bear'&&e.hp<e.maxHp/2?1.5:1),lead)
      }
      // Navigation may aim ahead, slide around a companion, or be blocked
      // by the arena leash. Keep watching the visible target independently.
      if(watching)turnToward(e,goal,PI);
      return
    }
    turnToward(e,goal,PI);
    if(e.cooldown>0){
      if(e.turn&&watching&&!boss&&!e.burst){
        reposition(c,e,goal,solid,dt,d);
        turnToward(e,goal,PI)
      }
      return
    }
    if(k==='goldGuardian'&&d<=2)return windUp(e,'rake',.41,{distance:2.15,damage:s.damage});
    if(k==='goldDigger'&&d<=2)return windUp(e,'twinCut',.4,{distance:2.12,damage:s.damage});
    if(k==='goldRider'&&d<=3.2)return windUp(e,'lance',.49,{distance:3.5,damage:s.damage});
    const i=e.turn||0;e.turn=i+1;
    let skill=ally?'repair':k==='repair'?'bite':s.skill;
    if(k==='stag'&&d<1.5)skill='bite';
    if(k==='thornboar'&&d<2.2)skill='maul';
    if(k==='alpha'&&i%4===0)skill='howl';
    if(k==='bear'&&(i%3!==2||d>2.6))skill=d>1.6?'dash':'bite';
    if(k==='suppressor'&&i%2)skill='burst';
    if(k==='medic'&&!ally&&i%3===2)skill='spray';
    if(k==='carrier'&&d<2.3)skill='maul';
    if(boss)return wardenTell(c,e,env,goal,d,i,party);
    const tell=skill==='howl'?.55:k==='bear'&&skill==='bite'?.36:k==='stag'&&skill==='bite'?.4:s.tell;
    const dash=skill==='dash',shot=gunner.has(skill)&&!['alert','mine','rocket','crate'].includes(skill);
    const speed=dash?dashSpeed(k)*goldSpeed(e):shot?shotSpeed(skill):0;
    const delay=tell/goldSpeed(e)+(skill==='mine'||skill==='spray'?.4:0);
    const aimed=watching&&(speed||['mine','rocket','crate','pincer','spray'].includes(skill));
    const at=aimed?intercept(e,goal,solid,delay,speed,skill==='snipe'?1.7:dash?1.1:1.42):goal;
    if(at!==goal)[e.dx,e.dz]=unit(at.x-e.x,at.z-e.z);
    const distance=dash?min(reach+2.25,dist(e,at)+1.3):shot?reach+2.5:reach;
    const props={distance,damage:s.damage};
    if(shot)props.rise=bulletRise(env,e,at);
    if(foe)props.rival=goal.id;
    if(ally)props.ally=ally.id;
    if(skill==='pincer'){
      // The two claws close across the predicted line of travel.
      props.radius=1.18;
      props.marks=[-1,1].map(side=>{
        const p={x:at.x+side*.88*e.dz,z:at.z-side*.88*e.dx};
        return clear(e,p,solid,.04)?p:{x:at.x,z:at.z}
      });
    }
    if(['maul','crate','rocket','spray','mine'].includes(skill)){
      const radial=skill==='maul',point=radial?e:at;
      props.radius=radial?2.65:skill==='mine'?1.05:1.7;
      props.marks=[{x:point.x,z:point.z}];
    }
    windUp(e,skill,tell,props);
    if(tell>=.7||k==='guard'||k==='drone')env.sound('alarm')
  }
  // Normalized return stroke. The AI, the live rig and the guest all use
  // the same clock. Ranged bursts can re-kick without resuming locomotion.
  function returnTime(e){
    if(e.returnSpan)return e.returnSpan;
    if(!e.lastSkill)return .25; // old snapshots
    if(e.kind==='goldLord')return e.lastReverse?.54:.42;
    if(e.kind==='warden')return e.lastSkill==='slam'?.58:.45;
    if(e.kind==='frostEye')return e.lastSkill==='overload'?.24:e.lastSkill==='nova'?.52:.36;
    if(gunner.has(e.lastSkill))return .28;
    return elite(e.kind)?.44:.32
  }
  function think(c, e, env, party, dt) {
    const {solid}=env;
    e.moving = false;
    if(e.emerging!=null){
      e.opacity=min(1,.23+2.2*(c.clock-e.emerging));
      if(e.opacity<1)return;
      delete e.emerging;delete e.opacity
    }
    if(e.hitReact){
      e.hitReact.age=c.clock-e.hitReact.at;
      if(e.hitReact.age>=.22)e.hitReact=null
    }
    e.hurt = max(0, e.hurt - dt * 5);
    if(e.frozen>0){e.frozen=max(0,e.frozen-dt);if(e.recoil)e.recoil=null;return}
    if(e.recoil){
      dt=recoil(e,solid,dt);
      if(dt<=0)return
    }
    // Only locomotion and attack phases run more slowly. Alertness,
    // freeze, hit reactions and poison retain their real-time durations.
    const elapsed=dt;
    dt*=goldSpeed(e);
    if(e.kind==='quixote')return Mill.step(c,e,env,party,dt,(p,damage,origin)=>enemyHit(c,env,e,p,damage,origin),clear);
    if(e.kind==='seven')return Seven.step(c,e,env,party,dt,(p,damage,origin)=>enemyHit(c,env,e,p,damage,origin),clear);
    if(isBoss(e.kind)){
      // Phase changes always interrupt a call. Resume legacy warden
      // deployments by selecting fresh sites before showing the new tell.
      if(e.charge?.skill==='deploy'){e.charge=null;e.callTime=12}
      if(!e.enraged&&e.hp<=e.maxHp*.5)e.callTime=0;
      else if(e.charge?.skill==='reinforce'){
        if((e.charge.left-=dt)<=1e-8)releaseGuards(c,e,env,party);
        return
      }else if(e.alert>0&&e.calledPhase!==(e.enraged?2:1))e.callTime=min(12,(e.callTime||0)+elapsed)
    }
    if(e.salvo&&!e.enraged&&e.hp<=e.maxHp*.5)e.salvo=null;
    if(e.salvo){
      salvoStep(c,e,env,dt);
      return
    }
    // Keep a single attack edge for co-op audio through the entire charge.
    if(e.attack&&!e.rush)e.attack=max(0,e.attack-dt/returnTime(e));
    e.cooldown -= dt;
    if(e.withdrawing){
      const stride=dt*TYPES[e.kind].speed;
      move(e,e.dx*stride,e.dz*stride,solid,TYPES[e.kind].radius*.69);
      e.stride+=stride*6.5;
      return
    }
    if(e.kind==='frostEye')return guardArchive(c,e,env,party,dt,elapsed);
    return fieldAI(c,e,env,party,dt,elapsed)
  }
  function canSleep(e,party){
    if(isBoss(e.kind)||e.post||e.patrol||e.rush||e.burst||e.frozen||e.alert||
       e.charge||e.hurt||e.attack||e.moving||!(e.cooldown<=0))return false;
    for(const a of party)if(inBox(a,e,11))return false;
    return true
  }
  function removeDefeated(c){
    if(!c.enemies.every(alive))c.enemies=c.enemies.filter(alive)
  }
  function step(c, dt, env) {
    const { player: p, allies=[], partner } = env;
    if(partner){
      env.otherPack=partner.pack;partner.otherPack=env.pack;
      env.otherProfile=partner.profile;partner.otherProfile=env.profile
    }
    c.clock += dt;
    if(c.grove)Seven.sync(c,env.building);
    if(c.fx.length)c.fx = c.fx.filter(fx => {
      // In co-op the clock keeps running behind both search panels.
      if (fx.type === 'dismantle' && (fx.key === env.searchKey || fx.key === partner?.searchKey)) return true;
      return (fx.age += dt) < fx.life;
    });
    const living = [p, partner?.player].filter(a => a && a.hp > 0);
    // Walk in single file through narrow doors and bridges.
    let leader=living[0];
    for (const f of allies) if (f.hp > 0 && leader) {
      escort(c,f,leader,env,dt);
      living.push(f);
      leader=f;
    }
    // The encounter simulation occupies the ground floor. No projectiles,
    // melee attacks or area damage can pass through a ceiling.
    const party=env.building?living.filter(a=>!onDeck(env.building,a)):living;
    for(const f of c.fx)if(f.skill==='goldSlam'&&f.previous<f.radius){
      const owner=c.enemies.find(e=>e.id===f.source&&e.hp>0);
      if(owner)crystalHit(c,owner,env,party,f)
    }
    // Settle existing flames before a simultaneous swing refreshes their duration.
    for(const e of c.enemies)if(e.burn)tickBurn(c,env,e);
    attack(c, env, 0, dt,party);
    if (partner) attack(c, partner, 1, dt,party);
    const previous=c.pupils;
    if(previous?.length)c.pupils=[];
    frostPupil(c,env,0,dt,previous);
    if(partner)frostPupil(c,partner,1,dt,previous);
    for(const f of c.fx)if(f.type==='afterimage'&&f.cut<f.end&&f.age+1e-8>=1){
      const owner=f.slot?partner:env;
      if(!owner||owner.player.hp<=0)continue;
      const move=World.attacks[f.weapon].steps[f.combo];
      const elapsed=max(0,f.age-1);
      const q=elapsed+1e-8>=f.span?f.end:f.first+(f.end-f.first)*elapsed/f.span;
      if(q<=f.cut)continue;
      sweepHit(c,owner,{swing:{...f,echo:true}},f.slot,move,f.cut,q);
      f.cut=q
    }
    if(c.summons.length)summons(c,env,dt);
    for(const f of c.fx)if(f.type==='hazard'&&f.age>=(f.arm||0)&&f.age<f.life){
      for(const a of party)if(a.hp>0&&dist(a,f)<=f.radius&&clear(f,a,env.solid)){
        if(f.slow)a.slow=max(a.slow||0,.6);
        else if(strike(c,env,a,f.damage,true)&&f.mine){f.age=f.life;effect(c,'blast',f,.28,{});break}
      }
    }
    for(const e of c.enemies)if(e.poisonTicks)tickPoison(e,dt,c,env);
    if(c.pools?.length)tickPools(c,dt,env);
    projectiles(c, env, dt, party);
    // Defeated actors must stop blocking movement before the first AI tick.
    // Rival attacks can then kill actors that already took their turn.
    removeDefeated(c);
    for (const e of c.enemies) {
      if(e.hp<=0||canSleep(e,party))continue;
      think(c, e, env, party, dt);
    }
    removeDefeated(c);
  }

  const OUT = '#192638', GLOW = '#fff5b7';
  function drawEnemy(ctx, e, x, y, time, occlude,reduceFlash=false,still=false) {
    if(e.kind==='goldLord'&&!e.echo)royalSun(ctx,e,x,y,time,reduceFlash);
    const body = Machines.draw(ctx,e,x,y,time,occlude,reduceFlash,null,still);
    if(e.echo)return;
    if ((!e.charge && e.hp >= e.maxHp && !(e.goldCurse&&e.alert)) || !body.height) return;
    const charge = e.charge ? 1 - e.charge.left / e.charge.total : 0;
    x=round(x); y=round(y)-body.height-5;
    if (e.hp < e.maxHp||e.goldCurse) {
      const w=isBoss(e.kind)?46:elite(e.kind)?31:24;
      const left=x-(w>>1),hp=max(1,round(w*e.hp/e.maxHp));
      ctx.fillStyle=OUT;ctx.fillRect(left-1,y-1,w+2,5);
      if(e.hitReact){
        const {age,before}=e.hitReact;
        const lag=min(1,max(0,(.22-age)/.15));
        const lost=max(1,round(w*(before-e.hp)/e.maxHp));
        ctx.fillStyle=age<.07?'#fff6d2':'#ffb75c';
        ctx.fillRect(left+hp,y,min(w-hp,round(lost*lag)),3)
      }
      ctx.fillStyle=e.poisonTicks?'#a4ef61':e.burn?'#ff9b32':e.frozen>0?'#74efff':'#ef6650';ctx.fillRect(left,y,hp,3);
      if(e.goldCurse){
        const count=String(e.goldCurse),x0=left+w+3;
        ctx.fillStyle=OUT;ctx.fillRect(x0-1,y-2,7+4*count.length,7);
        ctx.fillStyle='#fda426';ctx.fillRect(x0+1,y-1,3,5);ctx.fillRect(x0,y,5,3);
        ctx.fillStyle=GLOW;ctx.fillRect(x0+1,y,2,2);
        for(let n=0;n<count.length;n++){
          const digit=digits[count[n]];
          for(let j=0;j<5;j++)for(let i=0;i<3;i++)if(digit[j]&(4>>i))ctx.fillRect(x0+6+4*n+i,y-1+j,1,1)
        }
      }
      y-=5;
    }
    if(e.charge?.skill==='overload'||e.charge?.skill==='overheat'){
      ctx.fillStyle=OUT;ctx.fillRect(x-5,y-8,11,8);
      ctx.fillStyle='#83ffdb';
      for(let i=0;i<4;i++)ctx.fillRect(x-4+i,y-7+i,9-i*2,1);
    }else if (e.charge) {
      ctx.fillStyle=OUT; ctx.fillRect(x-2,y-7,5,8);
      ctx.fillStyle=charge>.7?'#fff7c4':'#ff9d41'; ctx.fillRect(x-1,y-6,3,3);
      ctx.fillRect(x,y-3,1,1); ctx.fillRect(x,y-1,1,1);
    }
  }

  // Tiny hand-set damage digits remain crisp on the native pixel canvas.
  const digits = ['75557','26227','71747','71717','55711','74717','74757','71122','75757','75717'];
  function fxBrush(ctx,reduceFlash){
    const dot = (x, y, color, size = 1) => {
      ctx.fillStyle = color;
      ctx.fillRect(round(x) - (size >> 1), round(y) - (size >> 1), size, size);
    };
    function line(a, b, color, size = 1) {
      const n = max(1, Math.ceil(max(abs(b[0]-a[0]), abs(b[1]-a[1]))));
      for (let i=0;i<=n;i++) dot(a[0]+(b[0]-a[0])*i/n, a[1]+(b[1]-a[1])*i/n, color, size);
    }
    function flare(x,y,angle,length,ink){
      for(let i=0;i<4;i++){
        const a=angle+i*PI/2,r=length*(i%2?.55:1);
        for(let j=0;j<r;j++){
          const u=x+j*cos(a),v=y+j*sin(a);
          dot(u,v,ink,1+round((1-j/r)**3*5));
          if(j<r*.8)dot(u,v,reduceFlash?'#c9c5ae':'#ffffef',j<r*.33?3:1)
        }
      }
    }
    function burst(f,x,y,q,t){
      const flash=f.type==='flash',down=f.kind==='cleave';
      const sweep=f.kind==='sweep'||f.kind==='spin';
      const [u,v]=sweep?Iso.project(f.dz,-f.dx):Iso.project(f.dx||0,f.dz||0);
      const axis=down?PI/2:atan2(v,u);
      const ink=f.guarded?'#91bcde':f.kind==='frostPupil'?magic.frost.color:magic[f.kind]?.color||(f.hostile?'#ff503e':f.kind==='cleave'?'#6caaff':
        f.kind==='bow'||f.kind==='sweep'?'#2adacf':'#ff9d29');
      const power=f.power||1;
      const radius=flash?12:f.big?32:down?26:19+6*(power-1);
      const count=flash?6:f.big?18:10;
      if(f.power&&q<.32){
        const r=(f.big?11:8)*power*(.65+q*2);
        const rim=f.melee?'#166c9b':'#b75032';
        for(let i=0;i<8;i++){
          const a=axis+.25+i*PI/4;
          const dx=cos(a)*r,dy=sin(a)*r;
          const from=[x+dx*.62,y+dy*.62],to=[x+dx*1.52,y+dy*1.52];
          line(from,to,rim,3);
          line(from,to,ink,2)
        }
      }
      if(f.power&&q<.62){
        // Metal fragments follow the incoming stroke or projectile. Gunfire
        // leaves a brief entry streak instead of a second muzzle flash.
        const [du,dv]=Iso.project(f.dx,f.dz);
        const a=atan2(dv,du),reach=(f.big?35:24)*power;
        if(!f.melee&&q<.32){
          const d=reach*(1-q/.32);
          line([x-d*cos(a),y-d*sin(a)],[x,y],ink,3);
          line([x-d*cos(a),y-d*sin(a)],[x,y],reduceFlash?'#ccc3a8':'#fffdea')
        }
        for(let i=-2;i<=2;i++){
          const angle=a+i*.38+.11*sin(i*6.1+f.target);
          const r=reach*(.8+.18*cos(i*4.5)),end=1-(1-min(1,q/.62))**3;
          const start=max(0,end-(.41-q*.62)),sx=cos(angle)*r,sy=sin(angle)*r;
          line([x+sx*start,y+sy*start],[x+sx*end,y+sy*end],i%2?ink:'#fff5bd',q<.28?2:1)
        }
      }
      if(q<.72&&(down||sweep)){
        // A short, tapered glint on the impact surface keeps the contact
        // readable even when a tall enemy hides the actual blade.
        const angle=down?PI*.46:axis;
        const r=(down?27:21)*(1-q*.63),dx=cos(angle),dy=sin(angle);
        for(let j=-r;j<=r;j++){
          const px=x+j*dx,py=y+j*dy;
          const w=1+round((1-abs(j/r))*(1-q)*4);
          dot(px,py,ink,w);
          if(w>1)dot(px,py,reduceFlash?'#afccd3':'#fffdeb',w-1)
        }
      }
      for(let i=0;i<count;i++){
        const a=axis+(flash?(i-2.5)*.21:i*2.4);
        const reach=radius*(.52+.48*abs(cos(i*7.42)));
        const dx=cos(a)*reach,dy=sin(a)*reach*.75;
        const drift=flash?0:q*q*radius*.69;
        const px=x+dx*t,py=y+dy*t+drift;
        const tail=max(0,t-(1-q)*.32);
        const glow=i%3===0?'#fffbd1':i%2?ink:'#ffbc44';
        line([x+dx*tail,y+dy*tail+drift],[px,py],glow,i%3===0&&q<.55?2:1);
        if(q<.74)dot(px,py,reduceFlash?'#cfbea0':'#fffde5')
      }
      if(q<.42)flare(x,y,axis+.26,(flash?8:f.power?17*power:14)*(1-q*1.9),ink);
      if(!flash&&(down||f.big)){
        for(let i=0;i<42;i++){
          if((i+2)%7<2)continue;
          const a=TAU*i/42;
          dot(x+cos(a)*t*radius,y+10+sin(a)*t*radius*.5,i%3?ink:'#fffacb')
        }
      }
    }
    return {dot,line,flare,burst}
  }

  // The shaft and its short trail share the tip's depth, so the tail cannot
  // paint over the shooter's back as they step forward. A release flash stays
  // at the bow. Impact sparks and damage numbers remain above the target.
  const arrowFlash=f=>f.type==='flash'&&f.kind==='bow';
  const projectEffect=(f,project)=>f.worldY==null?project(f.x,f.z,f.y||.6):project(f.x,f.z,f.worldY,true);
  function eachArrow(c,stamp){
    for(const s of c.shots)if(s.kind==='bow'||s.kind==='anchor')stamp(s);
    for(const f of c.fx)if(arrowFlash(f))stamp(f)
  }
  function trajectory(s,project){
    // The bolt leaves the floating crystal, then levels out at hit height.
    const pos=n=>{
      const x=s.x-s.dx*n,z=s.z-s.dz*n;
      if(s.flight)return project(x,z,bulletY(s,s.travel-n),true);
      if(s.launch)return project(x,z,s.launch.y+s.launch.slope*min(s.launch.span,s.travel-n),true);
      return project(x,z,muzzleHeight+(s.kind==='sentinel'||s.kind==='frostPupil'?1.34*max(0,1-(s.travel-n)/2):0))
    };
    const [x,y]=pos(0),from=pos(min(s.travel,.58)),tail=pos(min(s.travel,1.35));
    const [dx,dy]=unit(x-from[0],y-from[1]);
    return {x,y,from,tail,dx,dy}
  }
  function drawArrow(ctx,s,project,reduceFlash=false){
    ctx.save();
    const {dot,line,burst}=fxBrush(ctx,reduceFlash);
    if(s.kind==='anchor'){
      const {x,y,tail,dx,dy}=trajectory(s,project);
      const scale=s.scale??1,a=s.travel*3.8,cs=cos(a)*scale,sn=sin(a)*scale;
      const point=(u,v)=>[x+cs*u-sn*v,y+sn*u+cs*v];
      const bar=(a,b,c,d,color,width)=>line(point(a,b),point(c,d),color,round(width*scale));
      line(tail,[x-dx*7,y-dy*7],'#fac5758a',3);
      for(const border of [true,false]){
        const metal=border?OUT:'#80a7c3',rim=border?OUT:'#effcff',edge=border?2:0;
        bar(0,-12,0,11,metal,4+edge);
        bar(-7,-5,7,-5,border?OUT:'#f1bc57',3+edge);
        for(const side of [-1,1]){
          bar(0,11,side*9,7,metal,4+edge);
          bar(side*9,7,side*10,2,rim,3+edge)
        }
        dot(...point(0,-12),metal,round((7+edge)*scale))
      }
      dot(...point(0,-12),OUT,round(3*scale));
      bar(-1,-2,-1,8,'#d5efff',1)
    }else if(arrowFlash(s)){
      const q=s.age/s.life;
      ctx.globalAlpha=min(1,(1-q)*3.4);
      burst(s,...projectEffect(s,project),q,1-(1-q)**2)
    }else{
      const {x,y,from,tail,dx,dy}=trajectory(s,project);
      line(tail,from,s.poison?'#a4ef61bb':'#54ffce88',3);line(from,[x,y],OUT,3);line(from,[x,y],'#e7bd68');
      for(const side of [-1,1]){
        line(from,[from[0]-dx*3-dy*side*2,from[1]-dy*3+dx*side*2],'#1abbaa',2);
        line([x-dx*4-dy*side*2,y-dy*4+dx*side*2],[x,y],s.poison?'#99f441':'#a8ffef',2)
      }
      dot(x,y,GLOW,2)
    }
    ctx.restore()
  }

  function radiance(ctx,x,y,r,core,mid){
    if(!ctx.createRadialGradient)return;
    const light=ctx.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0,core);light.addColorStop(.45,mid);light.addColorStop(1,'#ff971000');
    ctx.fillStyle=light;ctx.fillRect(x-r,y-r,r*2,r*2)
  }

  function royalEffects(ctx,project,solid,visible,reduceFlash,illuminate,brush){
    const {dot,line}=brush;
    // Gold against gold needs a dark edge. The diamonds share the enamel
    // colours of the breastplate, with a smaller solid core in low-flash mode.
    const enamel='#591337',sun=reduceFlash?'#ffda81':'#fffee1';
    function glint(x,y,r){
      const n=max(1,round(r));
      if(!reduceFlash&&n>5)radiance(ctx,x,y,n*1.65,'#ffffd5f0','#ffbf479e');
      line([x,y-n],[x,y+n],'#ffb83c',2);
      line([x-n*.7,y],[x+n*.7,y],sun);
      line([x,y-n*.75],[x,y+n*.75],sun);
      dot(x,y,sun,3)
    }
    function royalTellFX(e,k){
      const {skill,marks,radius}=e.charge;
      ctx.globalAlpha=1;
      if(skill==='goldSpire'){
        for(const p of marks){
          if(!visible(p)||!illuminate(p,undefined,undefined,true))continue;
          const [x,y]=project(p.x,p.z,.08);
          // The suspended point drops towards the same fixed centre, even
          // when the target has already rolled away from this spot.
          const h=round(43+24*(1-k)-22*k**5);
          const pulse=round(7*k);
          if(!reduceFlash)radiance(ctx,x,y-h,10+pulse,'#ffcf64fc','#ff72369a');
          line([x,y-h-16-pulse],[x,y-h-8],enamel,3);
          line([x,y-h-16-pulse],[x,y-h-8],sun);
          for(const side of [-1,1]){
            const a=[x+side*9,y-h-5],b=[x+side*4,y-h+4];
            line(a,b,enamel,3);line(a,b,'#ffd057')
          }
          if(!reduceFlash)for(let i=0;i<6;i++)
            dot(x,y-h+(h-4)*((k*2+i/6)%1),'#fff7b6',2);
          for(let i=0;i<4;i++){
            const a=TAU*i/4+.36,dir=r=>({x:p.x+r*cos(a),z:p.z+r*sin(a)});
            const o=dir(radius);
            if(!visible(o)||!clear(p,o,solid,.035))continue;
            const pt=project(o.x,o.z,.07);
            line(pt,[pt[0],pt[1]-3-8*k],enamel,3);
            line(pt,[pt[0],pt[1]-3-8*k],sun)
          }
        }
        return
      }
      if(skill!=='goldRing'||!visible(e)||!illuminate(e,undefined,undefined,true))return;
      // Keep the safe edge readable even behind the mantle.
      let prev;
      for(let i=0;i<=36;i++){
        const a=i*TAU/36,d=e.charge.inner;
        const at={x:e.x+d*cos(a),z:e.z+d*sin(a)};
        if(!visible(at)||!clear(e,at,solid,.035)){prev=null;continue}
        const p=project(at.x,at.z,.055);
        if(prev){line(prev,p,'#153952',3);line(prev,p,'#69ffec')}
        prev=p
      }
    }
    function goldBloom(f,q,t){
      const {skill,inner=0,radius}=f;
      const ring=inner>0,fan=skill==='goldFan',pillar=skill==='goldSpire'||!skill&&!ring&&radius<1.4;
      const dying=skill==='fall',alpha=ctx.globalAlpha*(reduceFlash?.8:1);
      const [cx,cy]=project(f.x,f.z,.08);
      const rise=min(1,.28+q*6)*(1-max(0,(q-.27)/.73)**1.3);
      ctx.globalAlpha=alpha;
      if(dying){
        // The crown breaks into individual rays around the kneeling body.
        // Keep the face and the space in front of the hands clear.
        for(let i=0;i<16;i++){
          const a=i*TAU/16,d=(1.45+t*1.53),x=f.x+d*cos(a),z=f.z+d*sin(a);
          if(!visible({x,z})||!clear(f,{x,z},solid,.035))continue;
          const v=bounded((q-.025*(i%5))/.83);
          const h=.08+(3.5+(i%3)*.46)*(1-v*v);
          const p=project(x,z,h),b=project(x,z,h+(1-v)*.61);
          line(p,b,enamel,4);line(p,b,i%2?sun:'#ffb128',2);
          if(!reduceFlash&&i%4===0)glint(...p,4*(1-v))
        }
        return
      }
      if(pillar&&!reduceFlash){
        radiance(ctx,cx,cy-8,43,'#ffedacfb','#ff7546ac');
        radiance(ctx,cx,cy-round(rise*56),34,'#fff7b693','#ff476950')
      }
      const n=ring?16:pillar?6:fan?9:20;
      const r=skill==='goldSlam'?crystalFront(f):ring?inner+(radius-inner)*min(1,.14+t*1.38):radius*(.34+.62*t);
      const mid=fan?atan2(f.dz,f.dx):0;
      for(let i=0;i<n;i++){
        const a=fan?mid+(i-4)*.23:i*TAU/n,dx=cos(a),dz=sin(a);
        const pos={x:f.x+dx*r,z:f.z+dz*r};
        if(!clear(f,pos,solid,.035)||!visible(pos))continue;
        const [x,y]=project(pos.x,pos.z,.06);
        const h=rise*(ring?i%2?17:32:pillar?i%2?30:48:fan?12:24+26*sin(2*i)**2);
        if(ring||pillar){
          if(ring&&!reduceFlash)radiance(ctx,x,y-6,18,'#ffed7eeb','#ffa53a50');
          if(pillar&&!reduceFlash)radiance(ctx,x,y,16,'#ff6c84bc','#c72d5350')
        }else{
          const end=[x+dx*h*.37,y-h];
          line([x,y],end,'#ff9d275c',4);line([x,y],end,sun);
          if(i%2)glint(...end,5)
        }
        if(reduceFlash)continue;
        // Metal shavings coast outward, then fall back after the flash.
        for(let m=0;m<2;m++){
          const angle=a+q*(m?1:-1),v=cos(i*7+m*9);
          const u=x+round(cos(angle)*t*(7+4*v)),b=y-round((21+v*13+13*m)*4*q*(1-q));
          if(i%3===0&&m)glint(u,b,3);
          else{dot(u,b,'#dd521d',3);dot(u-1,b-1,sun,2)}
        }
      }
      // Visible shock front. The inner edge never paints the safe eye.
      if(!fan){
        let prev;
        const count=ring?96:40;
        for(let i=0;i<=count;i++){
          const a=TAU*i/count,pos={x:f.x+r*cos(a),z:f.z+r*sin(a)};
          if(!visible(pos)||!clear(f,pos,solid,.035)){prev=null;continue}
          const p=project(pos.x,pos.z,.12);
          if(prev){
            line(prev,p,'#db4820',4);line(prev,p,sun,2)
          }
          prev=p
        }
      }
      ctx.globalAlpha=alpha
    }
    return {glint,royalTellFX,goldBloom}
  }
  const royalGroundHit=f=>f.type==='goldBloom'&&(f.skill==='goldSpire'||f.skill==='goldRing'||f.skill==='goldSlam');

  // Stress fractures sit underneath the actors and the depth-tested
  // crystals. The outer ice ring never crosses its safe inner boundary.
  function frostFloor(f,q,line,project,solid,visible){
    const hail=f.skill==='hail',hot=f.skill==='overload',inner=f.inner||0;
    // The entire band cracks on the hit tick. Only the debris has travel.
    const edge=f.radius;
    const count=hail?24:96,rays=hail?6:12;
    const rim='#2d99ef',core='#c9ffff';
    function at(a,r){
      const p={x:f.x+r*cos(a),z:f.z+r*sin(a)};
      if(visible(p)&&clear(f,p,solid,.035))return project(p.x,p.z,.08)
    }
    if(hot){
      for(let j=0;j<6;j++){
        const a=j*TAU/6,p=at(a,1.2),b=at(a+.32,1.42);
        if(p&&b)line(p,b,'#99e6ff',2)
      }
      return
    }
    let last;
    for(let i=0;i<=count;i++){
      const p=at(i*TAU/count,edge);
      if(last&&p){
        line(last,p,'#193d69',3);
        line(last,p,q<.19||!(i%4)?core:rim,2)
      }
      last=p
    }
    for(let j=0;j<rays;j++){
      const a=j*TAU/rays+sin(f.x*3+f.z)*.39;
      let prev=at(a,inner);
      for(let i=1;i<=4;i++){
        const p=at(a+((i+j)%2?.072:-.062),inner+(edge-inner)*i/4);
        if(p&&prev){
          line(prev,p,'#285597',3);
          line(prev,p,core)
        }
        prev=p
      }
    }
  }

  // The seal is painted on the floor, under characters. Use the same positions,
  // sight lines and radii as the host; a turning camera never changes the aim.
  const callColors={frostEye:['#24418f','#6fe8ff'],warden:['#7b271a','#ffa143'],goldLord:['#722253','#ffdb57']};
  // Distinct from a red damage radius. A frost seal, striped landing
  // pad or gilt star fills inward at each committed arrival site.
  function callSeal(p,kind,k,brush,project,solid,visible,quiet){
    if(!visible(p)||solid(p.x,p.z))return;
    const [edge,color]=callColors[kind],{line,dot}=brush;
    const guard=kind==='warden',n=guard?4:kind==='frostEye'?6:8;
    const spin=guard?PI/4:quiet?0:k*.8;
    const at=(a,r)=>{
      const x=p.x+cos(a)*r,z=p.z+sin(a)*r;
      if(visible({x,z})&&clear(p,{x,z},solid,.035))return project(x,z,.07)
    };
    function draw(a,b,light){
      if(!a||!b)return;
      line(a,b,edge,4);line(a,b,light?'#fffee2':color,2)
    }
    for(let j=0;j<n;j++){
      const a=spin+j*TAU/n,b=a+TAU/n;
      const tip=at(a,.96);
      if(guard){
        draw(tip,at(b,.96),false);
        for(let l=0;l<3;l++){
          const t=a+(.19+.29*l)*PI/2;
          draw(at(t,.67),at(t+.14,.46),k*3>l)
        }
      }else{
        const mid=at((a+b)/2,kind==='goldLord'?.59:.78);
        draw(tip,mid,false);draw(mid,at(b,.96),false);
        draw(at(a,.70),at(a,.56-.4*k),j<n*k);
        if(kind==='frostEye')for(const sign of [-1,1])draw(at(a,.47),at(a+sign*.29,.67),false)
      }
    }
    dot(...project(p.x,p.z,.10),quiet?color:'#fffdeb',2+round(4*k))
  }
  // The liquid sits below feet. Clip each radial sample to the same walls,
  // cliffs and height limits used for damage, including doors that reopen.
  function drawPoisonFloor(ctx,c,project,solid,visible,quiet,heightAt,preview){
    const {dot,line}=fxBrush(ctx,quiet),pools=c?.pools||[];
    for(const f of preview?[...pools,preview]:pools){
      const aiming=f===preview,age=aiming?1:c.clock-f.at;
      if(!aiming&&(age<0||age>=f.life)||!visible(f))continue;
      const [cx,cy]=project(f.x,f.z,.04);
      if(ctx.canvas&&(cx< -56||cx>ctx.canvas.width+56||cy< -48||cy>ctx.canvas.height+48))continue;
      ctx.save();
      const size=f.radius*(1-.86*(1-min(1,age/.24))**3);
      const fade=aiming?1:min(1,(f.life-age)/.8),time=quiet?0:age,edge=[];
      for(let i=0;i<48;i++){
        const a=i*TAU/48,r=aiming?size:size*(.96+.024*cos(7*a+time)+.016*sin(11*a-time));
        const dx=r*cos(a)/13,dz=r*sin(a)/13;
        let x=f.x,z=f.z;
        for(let j=0;j<13;j++){
          const u=x+dx,v=z+dz;
          if(solid(u,v)||solid.connected&&!solid.connected(x,z,u,v)||heightAt&&abs(heightAt(u,v)-f.y)>.65)break;
          x=u;z=v
        }
        edge.push({x:x-f.x,z:z-f.z})
      }
      const point=(d,r=1,h=.04)=>project(f.x+d.x*r,f.z+d.z*r,h);
      function wash(r,ink,opacity){
        ctx.globalAlpha=fade*opacity;
        ctx.beginPath();
        for(const d of edge)ctx.lineTo(...point(d,r));
        ctx.closePath();ctx.fillStyle=ink;ctx.fill()
      }
      if(aiming){
        wash(1,'#b2ff58',.28);
        ctx.globalAlpha=1;
        for(let i=0;i<edge.length;i+=2){
          const a=point(edge[i]),b=point(edge[i+1]);
          line(a,b,'#184033',3);line(a,b,'#ddff93')
        }
        dot(cx,cy,OUT,7);dot(cx,cy,'#c4ff51',5);dot(cx,cy,'#ffffff',2);
        ctx.restore();
        continue
      }
      wash(1,'#1c403d',.72);
      wash(.96,'#beff76',.92);
      wash(.91,'#388b50',.88);
      wash(.73+.035*sin(time*4),'#70c93f',.72);
      ctx.globalAlpha=fade;
      for(let i=0;i<12;i++){
        const d=edge[i*4];
        if(hypot(d.x,d.z)<.28)continue;
        const q=(time*.9+i*.37)%1;
        const [x,y]=point(d,.31+.49*Iso.hash(i,3),.04+q*.16);
        dot(x,y,'#2e6a44',q<.72?4:2);
        dot(x,y-1,'#dcff9e',q<.72?2:1);
        if(!quiet&&age<.36){
          const s=age/.36,h=(.62+.42*Iso.hash(i,2))*4*s*(1-s);
          line(point(d,s*.9,h),point(d,s*.9,h+.13),'#c1ff66',3);
          dot(...point(d,s*.9,h+.13),'#edffd2',2)
        }
      }
      ctx.restore()
    }
  }
  function drawPoisonFlight(c,project,illuminate,{line,dot}){
    for(const f of c.pools){
      const a=f.flight,q=1+(c.clock-f.at)/a.duration;
      if(q<0||q>=1)continue;
      const dx=f.x-a.x,dz=f.z-a.z;
      if(!illuminate({x:a.x+q*dx,z:a.z+q*dz}))continue;
      const arc=.6+.15*hypot(dx,dz);
      const at=u=>project(a.x+u*dx,a.z+u*dz,a.y+(f.y-a.y)*u+arc*4*u*(1-u),true);
      const [x,y]=at(q),angle=q*TAU,cs=cos(angle),sn=sin(angle);
      const neck=d=>[x+sn*d,y-cs*d];
      line(at(max(0,q-.17)),[x,y],'#b9ff7955',3);
      line(neck(0),neck(8),OUT,6);
      line(neck(0),neck(6),'#c7ffe4',4);
      dot(...neck(8),'#e6a35e',4);
      dot(x,y,OUT,10);dot(x,y,'#b2ffdf',8);
      dot(x,y+1,'#56a332',6);dot(x-1,y,'#bdff56',4);
      dot(x-2,y-2,'#ffffff',2)
    }
  }
  function drawRoyalFloor(ctx,c,project,solid,visible,quiet){
    // Only the scorched floor and warnings live here. The displaced rock
    // and weapons are rendered with actor and terrain depth in RoyalMesh.
    function fracture(p,r,t,deep=false){
      const {line}=fxBrush(ctx,quiet);
      const rays=deep?14:8;
      for(let i=0;i<rays;i++){
        const a=i*TAU/rays+sin(p.x*3+p.z+i)*.22;
        let prev=project(p.x,p.z,.04);
        for(let j=1;j<=4;j++){
          const d=r*t*j*.25,k=a+(j%2?.16:-.12);
          const x=p.x+d*cos(k),z=p.z+d*sin(k);
          if(!visible({x,z})||!clear(p,{x,z},solid,.035))break;
          const pt=project(x,z,.04);
          line(prev,pt,'#361736',(deep?9:6)-j);
          if(deep)line(prev,pt,'#ffac39',3);
          if(j<4)line(prev,pt,quiet?'#f4904c':'#ff5391');
          prev=pt
        }
      }
    }
    let art,floorBrush;
    for(const f of c.fx)if(f.type==='iceBurst'&&f.skill&&visible(f)){
      floorBrush??=fxBrush(ctx,quiet);
      ctx.save();
      ctx.globalAlpha=min(1,(1-f.age/f.life)*3.4);
      frostFloor(f,f.age/f.life,floorBrush.line,project,solid,visible);
      ctx.restore()
    }
    for(const f of c.fx)if(royalGroundHit(f)&&visible(f)){
      art??=royalEffects(ctx,project,solid,visible,quiet,null,fxBrush(ctx,quiet));
      const q=f.age/f.life;
      ctx.save();
      ctx.globalAlpha=min(1,(1-q)*3.4);
      art.goldBloom(f,q,1-(1-q)**2);
      if(f.skill==='goldSlam')fracture(f,crystalFront(f),1,true);
      if(f.skill==='goldSpire')fracture(f,f.radius*1.48,min(1,.52+q*4));
      ctx.restore()
    }
    for(const e of c.enemies){
      if(e.charge?.skill==='reinforce'){
        const q=e.charge;
        floorBrush??=fxBrush(ctx,quiet);
        for(const p of q.sites)callSeal(p,e.kind,1-q.left/q.total,floorBrush,project,solid,visible,quiet);
        continue
      }
      if(e.kind==='goldLord'&&e.hp>0&&(e.charge||e.rush))
        drawRoyalTell(ctx,e,project,solid,visible,quiet,fracture)
      const q=e.charge;
      if(e.kind==='frostEye'&&(q?.skill==='nova'||q?.skill==='iceRing')&&visible(e)){
        floorBrush??=fxBrush(ctx,quiet);
        const k=bounded(1-q.left/q.total),inner=q.inner||0;
        // Feathers form on the dangerous side only. The hollow eye of
        // the second cast stays clear even after a camera turn.
        for(let i=0;i<12;i++){
          const a=i*TAU/12;
          let prev;
          for(let j=0;j<=5;j++){
            const r=q.radius-(q.radius-inner)*(.05+.86*k*j/5);
            const b=a+(j%2?.045:-.045)*k,p={x:e.x+r*cos(b),z:e.z+r*sin(b)};
            if(!visible(p)||!clear(e,p,solid,.035))break;
            const pt=project(p.x,p.z,.05);
            if(prev)floorBrush.line(prev,pt,j===5?'#e5ffff':'#80dfffaa',j===5?2:1);
            prev=pt
          }
        }
      }
    }
  }
  function drawRoyalTell(ctx,e,project,solid,visible,quiet,fracture){
    const {skill,left,total,marks,radius,inner=0,distance}=e.charge||{skill:'goldDrive',...e.rush,distance:e.rush.distance??e.rush.left};
    const k=min(1,max(0,1-left/total)),{dot,line}=fxBrush(ctx,quiet);
    const gold=quiet?'#ffdc85':'#fff8be',ink='#4b123a',hot=k>.77?'#fffadd':'#ff8c36';
    ctx.save();
    // Trace the committed arc or capsule in world space. Keep the outline
    // static, and let the inner line advance until it meets the hit edge.
    if(skill==='goldDrive'||skill==='goldSweep'){
      const at=(along,side)=>{
        const origin=e.charge?.plant||e;
        const x=origin.x+along*e.dx-side*e.dz,z=origin.z+along*e.dz+side*e.dx;
        if(!visible({x,z})||!clear(origin,{x,z},solid,.035))return;
        return project(x,z,.06)
      };
      function segment(a,b,thin=false){
        if(!a||!b)return;
        line(a,b,ink,thin?2:4);
        if(!thin)line(a,b,'#ec3e42',2);
        line(a,b,thin?gold:hot)
      }
      if(skill==='goldSweep'){
        const half=e.charge.halfAngle;
        let prev,inner;
        for(let i=0;i<=40;i++){
          const a=(2*i/40-1)*half,x=radius*cos(a),z=radius*sin(a);
          const edge=at(x,z),tick=at(x*k,z*k);
          segment(prev,edge);segment(inner,tick,true);
          if(i%10===0)segment(at(x*.86,z*.86),edge,true);
          if(!i||i===40)segment(at(0,0),edge);
          prev=edge;inner=tick
        }
        ctx.restore();return
      }
      // Follow the same curved knuckle paths as the damage sweep. Each
      // path clears behind its own punch, leaving the landing seal alone.
      const q=e.charge||e.rush;
      if(!q.distance){ctx.restore();return}
      const floor=(p,u,v)=>{
        const x=p.x+u,z=p.z+v;
        if(visible({x,z})&&clear(p,{x,z},solid,.035))return project(x,z,.06)
      };
      let mark;
      for(let i=0;i<3;i++){
        const {t,age}=echoFrame(q,k,i),start=e.rush?t:0;
        if(start===1||q.echoes&&(!q.echoes[i]||e.rush&&age<0))continue;
        const active=e.rush&&start>=echoLock;
        let edges=[];
        const end=traceEcho(e,q,i,solid,1,(a,b)=>{
          if(b.travel<=start)return;
          const p=a.travel<start?echoPose(e,q,i,start).fist:a.fist,r=b.fist;
          if(!visible(p)||!visible(r)){edges=[];return}
          const dx=r.x-p.x,dz=r.z-p.z,len=hypot(dx,dz)||1;
          const u=dz/len,v=-dx/len;
          const x=project(p.x,p.z,.06),y=project(r.x,r.z,.06);
          line(x,y,ink,3);line(x,y,active?gold:'#ff8c36');
          for(const side of [-1,1]){
            const h=side*radius;
            const l=edges[side+1]??floor(p,h*u,h*v),m=floor(r,h*u,h*v);
            edges[side+1]=m;
            if(l&&m)line(l,m,active?'#ffda86':'#ed4144');
            if(b.travel===.5||b.travel===.75){
              const wing=floor(p,side*.24*u+.32*v,side*.24*v-.32*u);
              segment(wing,y,true)
            }
          }
        });
        if(end.travel===1)mark=end.fist
      }
      if(mark){
        let prev;
        for(let i=0;i<=24;i++){
          const a=TAU*i/24,p=floor(mark,radius*cos(a),radius*sin(a));
          segment(prev,p);prev=p
        }
      }
      if(!e.rush||echoFrame(q,k,2).t<1){ctx.restore();return}
    }
    if(skill==='goldFan'){
      // Stream a row of arrowheads along each actual lane, stopping at a wall.
      volley(e,(dx,dz)=>{
        let u=e.x,v=e.z,prev;
        for(let i=1;i<=distance*5;i++){
          const x=e.x+dx*i/5,z=e.z+dz*i/5;
          if(solid(x,z)||solid.connected&&!solid.connected(u,v,x,z)||!visible({x,z}))break;
          u=x;v=z;
          const p=project(x,z,.06);
          if(prev&&i>4){
            line(prev,p,'#5c103bc4',3);
            line(prev,p,i%4===0?'#ff662a':gold);
            if((i+Math.floor(10*(1-k)))%10===0){
              for(const s of [-1,1]){
                const a=project(x-dx*.26+s*dz*.16,z-dz*.26-s*dx*.16,.06);
                line(a,p,ink,3);line(a,p,hot)
              }
            }
          }
          prev=p
        }
      })
    }
    const seal=(o,r,hole,warning)=>{
      const slam=skill==='goldDrive',countdown=slam?airProgress(e.rush):k;
      const large=r>2,n=large?96:48,step=TAU/n,spin=quiet?0:k*.36;
      // Cache visibility along spokes for concentric arcs. If a wall cuts the
      // outer edge, the countdown can still be visible on this side of it.
      const edge=[],rune=[],timer=[],safe=[],points=[];
      for(let i=0;i<n;i++){
        const a=i*step,dx=cos(a),dz=sin(a);
        const dest=d=>({x:o.x+dx*d,z:o.z+dz*d});
        const far=dest(r),open=clear(o,far,solid,.035);
        const at=d=>{
          const p=dest(d);
          return (open||clear(o,p,solid,.035))&&visible(p)?project(p.x,p.z,.045):null
        };
        points.push(at);
        edge.push(at(r));rune.push(at(r*.78));
        timer.push(at(hole+(r-hole)*(1-countdown)));
        if(hole)safe.push(at(hole))
      }
      function trace(arr,col,size=1){
        for(let i=0;i<n;i++){
          const a=arr[i],b=arr[(i+1)%n];
          if(a&&b)line(a,b,col,size)
        }
      }
      // Dark inset bands retain the shape against the gold mosaic at noon.
      if(!quiet)trace(edge,warning?'#ff53283b':'#e663f63b',9);
      trace(edge,ink,5);trace(edge,warning?'#ed4144':'#b444a5',3);
      trace(edge,warning?hot:gold);
      trace(rune,'#6e214d',3);trace(rune,'#ffd779');
      if(warning){
        if(!slam){trace(timer,'#862338',2);trace(timer,gold)}
        if(hole){
          trace(safe,'#113944',4);trace(safe,'#4ffddd',2)
        }
      }
      for(let i=0;i<n;i+=2){
        const p=edge[i],q=rune[i],mark=i%8===0;
        if(!p||!q)continue;
        const t=points[i](r*(mark?.78:.92));
        if(t)line(p,t,mark?gold:'#ffbd56',mark?2:1);
        if(mark){
          const a=rune[(i+n-2)%n],b=rune[(i+2)%n],d=points[i](r*.63);
          if(!a||!b||!d)continue;
          for(const corner of [a,b]){
            line(p,corner,ink,3);line(corner,d,ink,3);
            line(p,corner,gold);line(corner,d,gold)
          }
          dot(...q,ink,5);dot(...q,warning?'#ff4859':'#bf69ff',3);dot(...q,gold)
        }
      }
      for(let i=0;i<8;i++){
        const j=(i*n/8+round(n*spin/TAU))%n;
        const a=points[j](r*.58),b=points[(j+n/4)%n](r*.58);
        if(!a||!b)continue;
        line(a,b,'#651a4399',2);line(a,b,'#ffe8a9')
      }
      // The king is above the viewport at the apex. Give the entire leap
      // to this shrinking circle while the outer danger line stays fixed.
      if(slam){
        trace(timer,ink,5);trace(timer,'#ff8343',3);trace(timer,gold);
        for(let i=0;i<n;i+=n/4){
          const p=timer[i];
          if(!p)continue;
          for(const side of [-1,1]){
            const wing=points[(i+side*4+n)%n](min(r,r*(1-countdown)+.45));
            if(wing){line(wing,p,ink,4);line(wing,p,gold,2)}
          }
        }
      }
    };
    if(skill==='goldDrive'){
      const p=e.rush.landing||drivePoint(e,e.rush,e.rush.distance);
      if(visible(p)&&clear(e,p,solid,.035)){
        seal(p,slamRadius,0,true);
        fracture(p,1.55,leap(e.rush))
      }
    }else if(marks){
      for(const p of marks)if(visible(p)){
        if(skill==='goldSpire'&&k>.45)fracture(p,radius,(k-.45)*1.4);
        seal(p,radius,inner,true)
      }
    }else if(visible(e))seal(e,skill==='coronation'?2.1+.7*k:1.32,0,false);
    ctx.restore()
  }

  // A radial crown behind the armour: long crystal rays alternate with
  // shorter facets. It stays upright at every viewing angle.
  function royalSun(ctx,e,x,y,clock,quiet){
    const charge=e.charge,ascending=charge?.skill==='coronation';
    const flight=leap(e.rush);
    if(!charge&&!e.enraged&&!flight)return;
    const p=charge?min(1,max(0,1-charge.left/charge.total)):0;
    const {line,dot,flare}=fxBrush(ctx,quiet);
    const open=ascending?bounded((p-.27)/.55):1;
    const halo=flight?bounded(flight*3)*bounded((1-flight)*3):0;
    const snap=bounded((flight-.60)/.065)*bounded((.80-flight)/.10);
    const r=flight?36+17*halo+11*drawBack(flight)-13*snap:
      ascending?20+47*open:e.enraged?48+5*p:35+11*p;
    const spin=quiet?0:clock*.23+(ascending?open*PI*.5:0);
    const centre=y-(flight?64:69);
    const at=(a,d)=>[x+cos(a)*d,centre+sin(a)*d*.92];
    const edge='#4b1239',light=quiet?'#ffde87':'#fff8bc';
    ctx.save();
    const alpha=flight?halo:ascending?.15+.85*open:charge?.95:.8;
    ctx.globalAlpha=alpha;
    if(!quiet){
      radiance(ctx,x,centre,r+28,'#77153ffc','#8f1532d6');
      for(let i=0;i<12;i++){
        const [u,v]=at(i*TAU/12+spin,r);
        radiance(ctx,u,v,ascending?29:18,'#fff9aef5','#ffac2d91')
      }
    }
    ctx.globalAlpha=alpha;
    for(let i=0;i<64;i++){
      const a=i*TAU/64,b=a+TAU/64;
      line(at(a,r),at(b,r),edge,5);
      line(at(a,r),at(b,r),'#ffaf2a',3);
      line(at(a,r),at(b,r),light);
      line(at(a,r-6),at(b,r-6),'#ffdb78',2);
      if(i%4)continue;
      const h=a+spin,long=i%8===0;
      const tip=at(h,r+(long?13:5)+(ascending?p*12:0));
      const base=at(h,r-10);
      line(base,tip,edge,4);
      line(base,tip,'#ffc12d',2);
      for(const d of [-1,1]){
        const side=at(h+.087*d,r-1);
        line(base,side,edge,3);line(side,tip,edge,3);
        line(base,side,light);line(side,tip,d===1?'#f68d1b':light)
      }
      dot(...at(h,r),edge,5);dot(...at(h,r),long?'#ff394d':'#77fff4',3);
      if(long)dot(...tip,light,3)
    }
    if(!quiet){
      for(let i=0;i<36;i++){
        const a=i*2.4,t=(clock*.72+i*.38)%1;
        const [u,v]=at(a,r+6+(ascending?54*(1-t):16*t));
        const size=sin(t*PI);
        ctx.globalAlpha=size*alpha;
        if(i%6===0)flare(u,v,0,3+size*5,'#ffb728');
        else dot(u,v,i%2?light:'#ffc743',i%3?2:3)
      }
    }
    ctx.restore()
  }

  // The warden's machinery shares the host's attack and effect clocks.
  // Local X runs across the treads, local Z follows the locked aim.
  function wardenFX(f,skill,q,{line,dot},project,solid,visible,quiet){
    const amber=quiet?'#ffc05b':'#ffdf74',hot=quiet?'#fb8344':'#fff1aa',steel='#abc6d1';
    const at=(x,z,y)=>{
      const p={x:f.x+x*f.dz+z*f.dx,z:f.z+z*f.dz-x*f.dx};
      if(visible(p)&&clear(f,p,solid,.035))return project(p.x,p.z,y)
    };
    function bar(a,b,ink,width=2){
      if(!a||!b)return;
      line(a,b,OUT,width+2);line(a,b,ink,width)
    }
    if(skill==='hook'&&(!f.charge||q>.71)){
      // The last part of the tell pays out cable along the locked lane.
      // A caught claw follows the same exponential pull as Game.knockback.
      const launch=!!f.charge,spool=f.charge?.spool||2;
      const x=launch?f.dx*spool:f.toX-f.x,z=launch?f.dz*spool:f.toZ-f.z,length=hypot(x,z);
      const reach=launch?.92*bounded((q-.71)/.29)**2:f.caught?
        (1+max(0,length-1)*Math.exp(-19*f.age))/max(1,length)*(1-bounded((q-.66)/.34)):
        1-bounded((q-.1)/.88)**1.6;
      const n=Math.ceil(length*reach*6);
      let prev,tip;
      if(!n)return;
      for(let i=0;i<=n;i++){
        const t=i/n*reach,p={x:f.x+x*t,z:f.z+z*t};
        if(!visible(p)||!clear(f,p,solid,.035))break;
        const point=project(p.x,p.z,.94-.16*t-(f.caught?0:.21)*sin(PI*i/n)*q);
        if(prev){
          bar(prev,point,i%3?steel:amber,i%2?2:4);
          tip=[prev,point]
        }
        prev=point
      }
      if(!tip)return;
      const [a,b]=tip,[dx,dy]=unit(b[0]-a[0],b[1]-a[1]);
      for(const side of [-1,1]){
        const span=f.caught?8-5*bounded(q*6):8;
        const elbow=[b[0]-5*dx-span*dy*side,b[1]-5*dy+span*dx*side];
        bar(b,elbow,amber,4);
        bar(elbow,[b[0]-12*dx-(span-4)*dy*side,b[1]-12*dy+(span-4)*dx*side],steel,3)
      }
      dot(...b,hot,4);return
    }
    if(skill==='slam'||skill==='crate'){
      if(skill==='crate'&&f.charge)return;
      const mark=f.charge?.marks?.[0];
      const r=f.charge?.radius||f.radius;
      if(!r)return;
      const center=mark?dist(f,mark):0,slam=skill==='slam';
      const t=f.charge?1:1-(1-q)**5;
      if(slam&&f.charge)for(const side of [-1,1]){
        const pressure=bounded(q/.7);
        for(let i=0;i<5;i++){
          const z=-.75+i*.26;
          bar(at(side*.86,z,.08),at(side*1.09,z,.08),pressure*5>i?hot:steel)
        }
      }
      // Black and yellow die teeth close around the marked circle.
      for(let j=0;j<(slam?16:8);j++){
        const a=j*TAU/(slam?16:8),x=cos(a),z=sin(a);
        const point=(d,h=.1)=>at(x*r*d,center+z*r*d,h);
        if(f.charge||!slam){
          bar(point(t),point(t*(f.charge?.94-.17*q:.76)),j%2?'#ec6a35':amber);
          continue
        }
        if(quiet&&j%2)continue;
        // Short trails of incandescent metal peel away from the die.
        const h=.1+q*(1-q)*(4.8+2.6*(j%4));
        const p=point(t*(.8+.06*(j%4)),h),tail=point(t*.65,h*(.46+q));
        if(p&&tail){
          line(tail,p,'#f0651b99',3);
          line(tail,p,hot);dot(...p,amber,2)
        }
      }
      return
    }
    if(skill==='sweep'){
      let prev;
      const radius=f.charge?3.1:f.range;
      for(let i=0;i<=56;i++){
        const t=i/56,a=PI*(t-.5);
        if(!f.charge&&(t>.53+q*2||t<q*1.4-.22))continue;
        const p=at(radius*sin(a),radius*cos(a),f.charge?.08:1-.42*t);
        if(prev&&p){
          if(f.charge)bar(prev,p,i%6<3?amber:'#ee5433',1);
          else{
            line(prev,p,'#a43627',6);line(prev,p,amber,3);line(prev,p,hot)
          }
        }
        prev=p
      }
      return
    }
    if(skill==='steam'||skill==='overheat'){
      const steam=skill==='steam',jets=steam&&!f.charge?10:2;
      for(let i=0;i<jets;i++){
        const a=TAU*i/jets;
        for(let j=0;j<(quiet?4:8);j++){
          const age=(q*(steam&&!f.charge?5:1)+j/8+i*.37)%1;
          const pressure=f.charge?q:1-q*.5;
          const r=jets===2?.51+.59*age:f.radius*(.34+.62*age);
          const p=at(r*cos(a),jets===2?-.41:r*sin(a),jets===2?1.38+2.6*pressure*age:.16+age*.95);
          if(!p)continue;
          const size=round((quiet?5:10)*pressure*sin(PI*age))+2;
          dot(...p,'#7a8a9d88',size+2);
          dot(p[0]-1,p[1]-1,age<.24?'#ff9941c0':'#d8f1f3b8',size)
        }
      }
      return
    }
    if(skill==='brake'||skill==='dash'||skill==='hook'){
      for(const side of [-1,1]){
        if(f.charge){
          const r=skill==='hook'?.57:TYPES.warden.radius*.69+.45;
          for(let d=1;d<=f.charge.distance;d+=1.2){
            const z=d+(q*3%1)*.74;
            if(z>f.charge.distance)break;
            bar(at(r*side*.81,z-.43,.08),at(0,z,.08),amber,1)
          }
        }else for(let i=0;i<(quiet?4:9);i++){
          const t=skill==='dash'?(q*4+i/9)%1:q;
          const x=side*(.7+t*(.28+.19*(i%4))),z=(skill==='dash'?-1:1)*t*(.77+.31*(i%5));
          const h=.08+t*(1-t)*(1.1+i%3);
          bar(at(x,z,h),at(x*1.13,z*1.21,h+.09),i%2?hot:'#ff8b31',1)
        }
      }
    }
  }
  function drawPupil(ctx,x,y,time,eye,occlude,reduceFlash,steady){
    const age=time-eye.lastShot;
    return Machines.drawPupil(ctx,x,y,eye,age>=0?age:Infinity,steady?0:time,occlude,reduceFlash,steady)
  }
  function drawFX(ctx, c, project, time, illuminate = () => true, solid = () => false, visible = () => true, reduceFlash=false, sortedArrows=false) {
    ctx.save();
    if(!sortedArrows)drawRoyalFloor(ctx,c,project,solid,p=>visible(p)&&illuminate(p,undefined,undefined,true),reduceFlash);
    const brush=fxBrush(ctx,reduceFlash),{dot,line,flare,burst}=brush;
    if(c.pools?.length){
      if(!sortedArrows)drawPoisonFloor(ctx,c,project,solid,visible,reduceFlash);
      drawPoisonFlight(c,project,illuminate,brush)
    }
    let art;
    const royal=()=>art??=royalEffects(ctx,project,solid,visible,reduceFlash,illuminate,brush);
    // Keep the outer danger boundary fixed. The inner ring counts down to
    // impact and the four brackets mark the exact, already locked centre.
    function warning(e,k) {
      const {skill,marks,radius,inner=0} = e.charge;
      const hot = k>.75 ? '#fff399' : '#ff7344';
      ctx.globalAlpha = .78+.22*k;
      if (marks) {
        for (const p of marks) {
          if (!illuminate(p,undefined,undefined,true)) continue;
          const count = Math.ceil(radius*51);
          for (let i=0;i<count;i++) {
            const a = TAU*i/count, dx=cos(a), dz=sin(a);
            const at = r => ({x:p.x+dx*r,z:p.z+dz*r});
            const edge = at(radius);
            if (clear(p,edge,solid,.035) && visible(edge)) {
              const [x,y] = project(edge.x,edge.z,.06);
              dot(x,y,'#a6213a',4);
              dot(x,y,i%8<6 ? hot : '#fffbe1',2);
            }
            if (i%2) continue;
            if(inner){
              const safe=at(inner);
              if(clear(p,safe,solid,.035)&&visible(safe))dot(...project(safe.x,safe.z,.06),'#4ffddd',2)
            }
            const tick = at(radius-(radius-inner)*k);
            if (clear(p,tick,solid) && visible(tick)) dot(...project(tick.x,tick.z,.05),'#ffcca1',2);
          }
          if(inner)continue;
          if(skill==='crate'||skill==='hail'){
            // The suspended objects drop during the same four frames
            // as the caster's arms. Keep the ground brackets visible.
            const fall=bounded((k*14-10)/4)**3;
            const [x,y]=project(p.x,p.z,.18+(1-fall)*((skill==='hail'?3.6:2.9)+.45*cos(p.x+p.z)));
            const tip=[x,y],top=[x,y-22];
            if(skill==='hail'){
              // A blue refraction plane and a narrow white ridge keep the
              // suspended tip visible against snow and pale flooring.
              const w=2+round(4*bounded(k*2));
              for(let j=0;j<=22;j++){
                const r=round(w*min(j/17,(22-j)/5));
                ctx.fillStyle='#172d59';ctx.fillRect(round(x)-r-1,round(y)-j,r*2+3,1);
                ctx.fillStyle='#3276cd';ctx.fillRect(round(x),round(y)-j,r+1,1);
                ctx.fillStyle='#7ee2ff';ctx.fillRect(round(x)-r,round(y)-j,r,1)
              }
              line(top,tip,'#f2ffff');
              if(!reduceFlash)for(const s of [-1,1]){
                const a=[x+s*w,y-17];
                line(a,[x+s*w,y-20-32*fall],'#72e9ff94',2);
                dot(...a,'#e2ffff',3)
              }
            }else{
              for(let j=0;j<21;j++){
                const dy=j<5?j:5;
                line([x-2*dy,y-24+j],[x+2*dy,y-24+j],j<5?'#ffcf75':'#773f35',3)
              }
              for(const s of [-1,1]){
                line([x+s*10,y-18],[x+s*10,y-3],OUT,4);
                line([x+s*8,y-18],[x-s*8,y-4],'#ffb954',3)
              }
              line([x-10,y-3],[x+10,y-3],OUT,3)
            }
          }
          for(let i=0;i<4;i++){
            const a=PI*i/2, dx=cos(a), dz=sin(a);
            const mark=r=>project(p.x+dx*r,p.z+dz*r,.07);
            line(mark(.12),mark(.43),'#ad2738',3);
            line(mark(.12),mark(.43),hot);
          }
        }
      } else if (illuminate(e,undefined,undefined,true)) {
        if (skill==='barrage'||skill==='goldFan') volley(e,(dx,dz)=>{
          let u=e.x,v=e.z;
          for(let i=1;i<=(e.charge.distance??TYPES.frostEye.sight)*6;i++){
            const x=e.x+dx*i/6,z=e.z+dz*i/6;
            if(solid(x,z)||solid.connected&&!solid.connected(u,v,x,z)||!visible({x,z}))break;
            u=x;v=z;
            if(i<4||i%4===0)continue;
            const p=project(x,z,.18);
            dot(...p,'#ac233a',3); dot(...p,skill==='goldFan'?'#ffe672':hot,2);
          }
        });
        else for(let i=0;i<32;i++){
          const a=TAU*i/32+time*2, r=2.1-k;
          const [x,y]=project(e.x+r*cos(a),e.z+r*sin(a),.3+k*1.6+.25*sin(a*3));
          dot(x,y,'#e6492b',4); dot(x,y,i%4 ? '#ffb132' : '#fffad3',2);
        }
      }
    }
    // Draw the vortex in world space. All spokes, wisps and warning
    // fragments respect the same occluders as the hit that follows.
    function frostPoint(o,a,r,h){
      const p={x:o.x+r*cos(a),z:o.z+r*sin(a)};
      if(visible(p)&&clear(o,p,solid,.035))return project(p.x,p.z,h)
    }
    function frostFocus(e){
      const s=e.salvo,charge=e.charge;
      const k=charge?bounded(1-charge.left/charge.total):1;
      const overload=charge?.skill==='overload',ring=charge?.skill==='iceRing';
      const wave=s?s.wave-s.wait/s.interval:0;
      const swell=s?sin(PI*(1-s.wait/s.interval))**2:bounded(k*1.4);
      const spin=reduceFlash?0:s?-wave*.18:k*k*(overload?5.4:2.3);
      const h=s?2.24+.18*swell:1.48+k*(overload?2.12:1.34);
      const [x,y]=project(e.x,e.z,h);
      const rim=overload?'#ff5e32':'#4fcaff',core=overload?'#fff4a8':'#eaffff';
      const size=3+round(6*swell);
      if(overload){
        // An exposed lens and falling scales signal a safe opening.
        const [u,v]=project(e.x+e.dx*.64,e.z+e.dz*.64,1.16);
        if(!reduceFlash)radiance(ctx,u,v,23,'#ffda89cf','#f7592480');
        dot(u,v,OUT,13);dot(u,v,rim,10);dot(u,v,core,5);
        for(let i=0;i<(reduceFlash?6:16);i++){
          const t=bounded((k-(i%5)*.09)/.62),a=i*2.4;
          const pt=frostPoint(e,a,.6+t*.99,1.85*(1-t*t)+.08);
          if(pt&&t>0&&t<1)dot(...pt,i%2?'#7ad8fa':'#edffff',2+round(3*(1-t)))
        }
        return
      }
      if(!reduceFlash)radiance(ctx,x,y,size*2.6,core+'af',rim+'56');
      // Six strands close around a bright aperture. During the sustained
      // attack the rotating streams peel out towards the firing lanes.
      for(let j=0;j<6;j++){
        const a=j*PI/3+spin;
        let last;
        const length=reduceFlash?3:9;
        for(let n=0;n<=length;n++){
          const u=n/length;
          const r=.18+u*(s?1.32:ring?1.7:2.27-k);
          const p=frostPoint(e,a+u*(s?-.91:1.18),r,h-u*(h-.22));
          if(p&&last)line(last,p,u<.34?core:rim+'92',n===1?2:1);
          last=p
        }
        if(last)dot(...last,core,2)
      }
      if(!reduceFlash)flare(x,y,spin,size*1.7,rim);
      dot(x,y,rim,size);dot(x,y,core,max(2,size-3));
    }
    function frostImpact(f,q){
      if(reduceFlash)return;
      const hail=f.skill==='hail',hot=f.skill==='overload';
      const inner=f.inner||0,r=f.radius,grow=1-(1-bounded(q*2.4))**3;
      const edge=inner+(r-inner)*grow;
      const rays=hail?6:12,core=hot?'#fff6bf':'#c9ffff';
      for(let j=0;j<rays;j++){
        const a=j*TAU/rays+sin(f.x*3+f.z)*.39;
        // Ground mist fans out below the crystal tips, while chips
        // accelerate upward then arc back down. No per-frame randomness.
        const size=1+round(3*sin(q*PI)),v=sin(j*7+f.x);
        const d=inner+(edge-inner)*(.71+.18*v+.11*q);
        const p=frostPoint(f,a+.16*q,d,.16+.36*q);
        if(p){
          const [x,y]=p;
          line([x-size,y],[x+size,y-1],hot?'#ffc48c70':'#a2ebff87',size+1);
          dot(x+size,y-2,core,size)
        }
        const chip=frostPoint(f,a-.18*q,d,.17+q*(1-q)*(hail?3:6+v*2.5));
        if(chip)dot(...chip,core,j%2?2:3)
      }
    }
    function iceBurst(f,q,t) {
      if(f.skill)return frostImpact(f,q);
      for (let i=0;i<80;i++) {
        const inner=f.inner||0;
        const a=TAU*i/80, r=inner+(f.radius-inner)*t;
        const x=f.x+cos(a)*r,z=f.z+sin(a)*r;
        if (!visible({x,z})||!clear(f,{x,z},solid,.035)) continue;
        const foot=project(x,z,.08);
        dot(...foot,i%4 ? '#4bc5ff' : '#e8ffff',3);
        if (i%5) continue;
        const h=(.38+abs(sin(7*i)))*sin(PI*q);
        const tip=project(x+cos(a)*h*.27,z+sin(a)*h*.27,h+.08);
        for(let j=0;j<=12;j++){
          const w=round((1-j/12)*3),u=foot[0]+(tip[0]-foot[0])*j/12,v=foot[1]+(tip[1]-foot[1])*j/12;
          dot(u,v,'#2879c7',2*w+1);
          dot(u-w*.5,v,'#84eaff',w+1);
          dot(u-w,v,'#f7ffff',2);
        }
        dot(...project(x,z,h+.28+q*.35),'#c5ffff',2);
      }
    }
    for (const e of c.enemies) {
      if(e.charge?.skill==='reinforce')continue;
      if(e.kind==='frostEye'&&(e.charge||e.salvo)&&visible(e)&&illuminate(e,undefined,undefined,true))frostFocus(e);
      if(e.salvo&&illuminate(e)){
        const s=e.salvo,king=e.kind==='goldLord';
        // Follow the next set of firing lanes continuously between waves.
        volley(e,(dx,dz)=>{
          for(let j=0;j<4;j++){
            const d=1.1+j*.23,p={x:e.x+d*dx,z:e.z+d*dz};
            if(!visible(p)||!clear(e,p,solid,.035))break;
            const pos=project(p.x,p.z,.65);
            dot(...pos,king?'#852535':'#192d63',4);
            dot(...pos,j===3?'#fffddd':king?'#ffb033':'#67edff',2)
          }
        },s.wave-s.wait/s.interval)
      }
      if(e.kind==='warden'&&(e.charge||e.rush)&&visible(e)&&illuminate(e)){
        const q=e.charge||e.rush;
        ctx.globalAlpha=1;
        wardenFX(e,q.skill||'dash',1-q.left/q.total,brush,project,solid,visible,reduceFlash)
      }
      if(e.rush&&e.kind!=='goldLord'&&illuminate(e)){
        // Use the actual travelled segment. A creature stopped on a wall
        // cannot paint a trail through it, even at low frame rates.
        const span=min(1.1,(e.rush.total||e.rush.left)-e.rush.left);
        for(const side of [-1,1]){
          const r=TYPES[e.kind].radius+.1;
          for(let i=1;i<=8&&span>.1;i++){
            const d=span*i/8;
            const at={x:e.x-e.dx*d+side*e.dz*r,z:e.z-e.dz*d-side*e.dx*r};
            if(!visible(at)||!clear(e,at,solid))break;
            dot(...project(at.x,at.z,.26+d*.16),i<4?'#fff4c4':'#f8995a',i<6?2:1)
          }
        }
      }
      if (!e.charge||e.charge.pivot) continue;
      const k = 1-e.charge.left/e.charge.total;
      if(e.kind==='goldLord'){royal().royalTellFX(e,k);continue}
      if(e.charge.skill==='overheat'||e.charge.skill==='overload')continue;
      if (e.kind==='frostEye'||e.charge.marks||['barrage','goldFan'].includes(e.charge.skill)) { warning(e,k); continue; }
      if (!illuminate(e)) continue;
      ctx.globalAlpha = .45+k*.5;
      const skill=e.charge.skill;
      if(['alert','howl','repair','deploy'].includes(skill)){
        // Distinguish a call or a repair from an incoming melee hit.
        const color=skill==='repair'?'#88ffbe':'#ffd778';
        for(let i=0;i<20;i++){
          const angle=TAU*i/20,r=.4+.65*((k*2)%1);
          const p={x:e.x+r*cos(angle),z:e.z+r*sin(angle)};
          if(visible(p)&&clear(e,p,solid))dot(...project(p.x,p.z,.5+.65*k),color,2)
        }
      }else if(skill==='lance'||skill==='dash'||skill==='hook'){
        const width=skill==='dash'?TYPES[e.kind].radius*.69+.45:skill==='hook'?.57:.55;
        for(const side of [-width,width])for(let n=.22;n<=e.charge.distance;n+=.24){
          const edge={x:e.x+e.dx*n+e.dz*side,z:e.z+e.dz*n-e.dx*side};
          if(!clear(e,edge,solid)||!visible(edge))break;
          dot(...project(edge.x,edge.z,.07),k<.65?'#ee472b':'#ffe990',2)
        }
      }else if (e.kind === 'drone'||['burst','snipe','net','dart'].includes(skill)) {
        let u=e.x,v=e.z;
        for (let n=.48; n<=e.charge.distance; n+=.26) {
          const x=e.x+e.dx*n,z=e.z+e.dz*n;
          if(solid(x,z)||solid.connected&&!solid.connected(u,v,x,z)||!visible({x,z}))break;
          u=x;v=z;
          const p = project(x,z,.53);
          dot(p[0],p[1],k<.7?'#ea3d35':'#ff773d',2);
        }
      } else {
        const r = ['twinCut','rake'].includes(e.charge.skill)?e.charge.distance:
          e.charge.skill==='sweep'?3.1:e.charge.skill==='bite'?1.65:min(4,TYPES[e.kind].reach+.34);
        for (let i=-14; i<=14; i++) {
          const a = atan2(e.dz,e.dx)+PI*i/28;
          const edge={x:e.x+r*cos(a),z:e.z+r*sin(a)};
          if(!clear(e,edge,solid)||!visible(edge))continue;
          const [x,y] = project(edge.x,edge.z,.04);
          dot(x,y,'#c43938',2);
          dot(x,y,i%3===Math.floor(time*15)%3?'#fff7b2':'#ff8c57');
        }
      }
    }
    ctx.globalAlpha = 1;
    for (const s of c.shots) {
      if(s.kind==='bow'||s.kind==='anchor'){
        if(!sortedArrows&&illuminate(s))drawArrow(ctx,s,project,reduceFlash);
        continue
      }
      if (!illuminate(s)) continue;
      const {x,y,from,tail,dx,dy}=trajectory(s,project);
      if(s.kind==='sentinel'){
        const kink=min(3,s.travel*5);
        const bend=[(tail[0]+from[0])*.5-dy*kink,(tail[1]+from[1])*.5+dx*kink];
        for(const size of [4,1]){
          const ink=size===4?'#ffac39ac':'#fffbd1';
          line(tail,bend,ink,size);line(bend,from,ink,size);line(from,[x,y],ink,size)
        }
        dot(x,y,magic.sentinel.color,6);dot(x,y,'#fffdf3',4)
      }else if(s.kind==='gust'){
        const color=magic.gust.color;
        line(from,[x,y],color+'66',3);
        for(const side of [-1,1]){
          const wing=[x-dx*2-dy*side*6,y-dy*2+dx*side*6];
          const tip=[x-dx*7-dy*side*10,y-dy*7+dx*side*10];
          line([x,y],wing,color,4);line(wing,tip,color,2);line([x,y],wing,'#efffff',2)
        }
      }else if(magic[s.kind]){
        const color=magic[s.kind].color;
        line(tail,from,color+'77',3);line(from,[x,y],color,4);
        dot(x,y,color,8);dot(x,y,'#fffdf3',4);flare(x,y,time*7,8,color)
      } else if (s.kind === 'zap' && s.gilded) {
        if(s.owner&&sortedArrows){
          line(tail,from,'#ec427dac',3);line(tail,from,'#fff2a1');
          continue
        }
        const enamel='#591337',sun=reduceFlash?'#ffda81':'#fffee1';
        if(!reduceFlash)radiance(ctx,x,y,13,'#ffef86e6','#ff953392');
        line(tail,from,'#93345698',4);line(tail,from,'#ffce56',2);
        line(from,[x,y],enamel,6);line(from,[x,y],'#ff9b27',4);line(from,[x,y],sun,2);
        for(const side of [-1,1]){
          const barb=[x-dx*9-dy*side*4,y-dy*9+dx*side*4];
          line(barb,[x,y],enamel,4);line(barb,[x,y],'#ffe469',2);
          line(barb,from,'#ff9036')
        }
        dot(x,y,sun,3);
        if(s.owner&&!reduceFlash)royal().glint(x-dx*6,y-dy*6,4+sin(s.travel*4));
      } else if (s.frost||s.kind==='frostPupil') {
        line(tail,from,'#43b9ffc4',3);
        line(from,[x,y],'#162953',7);
        for(const side of [-1,1]){
          const barb=[x-dx*8-dy*side*3,y-dy*8+dx*side*3];
          line(barb,[x,y],side>0?'#71eaff':'#339bff',3)
        }
        line(from,[x,y],'#eeffff',2)
      } else if (s.spore) {
        line(tail,from,'#ba23568c',4);
        line(from,[x,y],'#fc7968',3);
        dot(x,y,'#381338',9);dot(x,y,'#d53651',7);
        dot(x-1,y-1,'#ffdca5',4);dot(x,y,'#671542',2)
      } else if (s.fromTide) {
        line(tail,from,'#40cffe88',4);line(from,[x,y],'#45eadd',3);
        dot(x,y,'#191d54',9);dot(x,y,'#36e3ff',7);dot(x,y,'#ffffff',4);
      } else if (s.kind === 'zap' && s.owner) {
        line(tail,from,'#4ecdff99',3);
        line(from,[x,y],'#b41f39',7);
        line(from,[x,y],'#ff5342',5);
        line(from,[x,y],'#a9f7ff',3);
        dot(x,y,'#ffffff',3);
      } else if (s.kind === 'zap') {
        line(tail,from,'#fc622c66',3);line(from,[x,y],'#ed5241',2);
        dot(x,y,'#852535',6); dot(x,y,'#ff503d',5); dot(x,y,'#ffb440',3); dot(x,y,GLOW,2);
      } else if (s.kind === 'knife') {
        line(tail,from,s.poison?'#a4ef61bb':'#badcfa77',3);line(from,[x,y],OUT,5);line(from,[x,y],s.poison?'#99f441':'#d3edf7',3);
        line(from,[from[0]-dx*4,from[1]-dy*4],'#e05c42',3);
        dot(x,y,GLOW,2)
      } else {
        line(tail,[x,y],'#ff952753',5);line(tail,[x,y],'#ffcc5988');
        line(from,[x,y],'#ec9131',3);line(from,[x,y],GLOW);
        flare(x,y,atan2(dy,dx),4,'#ffb730')
      }
    }
    for (const f of c.fx) {
      if (f.type === 'dismantle'||f.type==='afterimage'||f.type==='hoof') continue; // Sorted in the world renderer.
      if (sortedArrows && arrowFlash(f)) continue;
      if (royalGroundHit(f)) continue;
      if (!illuminate(f,undefined,undefined,f.type==='goldBloom')) continue;
      const q = f.age/f.life, t = 1-(1-q)**2;
      const [x,y] = projectEffect(f,project);
      ctx.globalAlpha = min(1,(1-q)*3.4);
      if(f.warden){
        if(!visible(f))continue;
        wardenFX(f,f.warden,q,brush,project,solid,visible,reduceFlash);
        if(f.warden==='slam'||f.type==='hook'||f.type==='slash'||f.type==='vent'||f.type==='brake')continue
      }
      if(f.type==='arrival'){
        if(!visible(f))continue;
        const [edge,color]=callColors[f.boss],n=reduceFlash?4:10;
        for(let i=0;i<n;i++){
          const a=TAU*i/n+t*.55,r=.47+.61*t;
          const p={x:f.x+r*cos(a),z:f.z+r*sin(a)};
          if(!visible(p)||!clear(f,p,solid,.035))continue;
          const h=(.9+1.7*Iso.hash(i,7,f.source))*(reduceFlash?.52:1);
          const tip=project(p.x,p.z,.07+h*t),base=project(p.x,p.z,.07+h*q*q);
          line(base,tip,edge,4);line(base,tip,color,2);
          if(!reduceFlash)dot(...tip,'#fffbe7',3)
        }
      }else if(f.type==='takeoff'){
        for(let i=0;i<(f.heavy?12:7);i++){
          const side=(i%2?1:-1)*(.18+t*(.16+.14*(i%3)));
          const back=t*(.34+.14*(i%5));
          const at={x:f.x-f.dx*back+f.dz*side,z:f.z-f.dz*back-f.dx*side};
          if(!visible(at)||!clear(f,at,solid))continue;
          const h=.08+sin(PI*q)*(.12+.09*(i%4));
          dot(...project(at.x,at.z,h),i%3?'#dfb285':'#fff2c0',q>.64?1:f.heavy?3:2)
        }
      }else if(f.type==='hazard'){
        for(let i=0;i<52;i++){
          const a=i*TAU/52,r=f.radius*(i%3?1:.6+.25*sin(time*5));
          const p={x:f.x+r*cos(a),z:f.z+r*sin(a)};
          if(visible(p)&&clear(f,p,solid))dot(...project(p.x,p.z,.1),f.slow?'#9aeaf4':i%2?'#ffb449':'#ff4439',3)
        }
      }else if(f.type==='iceBurst'){
        iceBurst(f,q,t)
      }else if(f.type==='goldBloom'){
        if(f.skill!=='goldSweep'&&f.skill!=='goldDrive')royal().goldBloom(f,q,t)
      }else if(f.type==='goldDust'){
        for(let j=0;j<10;j++){
          const a=TAU*j/10+q*1.6;
          const p=project(f.x+.43*cos(a),f.z+.43*sin(a),.3+(1.4+.3*sin(j*7))*t);
          dot(...p,'#a94a22',4);dot(...p,j%2?'#ffdf4d':'#fffdcb',2)
        }
      }else if(f.type==='hook'){
        const reach=1-min(1,q*1.13)**2;
        const a=project(f.x,f.z,.92);
        const b=project(f.x+(f.toX-f.x)*reach,f.z+(f.toZ-f.z)*reach,.8);
        const d=hypot(b[0]-a[0],b[1]-a[1]);
        if(d<2)continue;
        const dx=(b[0]-a[0])/d,dy=(b[1]-a[1])/d;
        line(a,b,OUT,4);line(a,b,'#8198ae',2);
        for(let i=2;i<d;i+=6)dot(a[0]+dx*i,a[1]+dy*i,'#f5c469',3);
        for(const sign of [-1,1]){
          const end=[b[0]-dx*6-sign*dy*5,b[1]-dy*6+sign*dx*5];
          line(b,end,OUT,5);line(b,end,'#ffc647',3)
        }
      }else if(f.type==='lance'){
        const n=f.range*(1-q*q);
        const p=project(f.x,f.z,1.15),at={x:f.x+f.dx*n,z:f.z+f.dz*n};
        if(!clear(f,at,solid)||!visible(at))continue;
        const end=project(at.x,at.z,.85);
        line(p,end,'#b13c25',5);line(p,end,'#ffbd39',3);line(p,end,'#fff8c2');
        flare(...end,0,5,'#ff9e37')
      }else if(f.type==='aura'){
        for(let j=0;j<32;j++){
          const a=j*TAU/32;
          dot(x+cos(a)*14,y+sin(a)*7+12-t*29,magic[f.kind].color,2)
        }
        flare(x,y,0,12*(1-q),magic[f.kind].color)
      }else if(f.type==='blast'){
        for(let j=0;j<56;j++){
          const a=j*TAU/56;
          const radius=(f.radius??1.8)*(f.pound?1-(1-q)**6:t);
          const edge={x:f.x+radius*cos(a),z:f.z+radius*sin(a)};
          if(!visible(edge)||!clear(f,edge,solid))continue;
          const [u,v]=project(edge.x,edge.z,.15);
          dot(u,v,f.pound?'#dcb693':j%3?'#ff772c':'#fff493',f.pound&&q>.5?1:3)
        }
        if(f.pound){
          // Rock chips kick up from the stamped ground on a ballistic arc.
          for(let i=0;i<18;i++){
            const a=i*2.4,r=f.radius*(.12+.15*(i%5))*t;
            const p={x:f.x+r*cos(a),z:f.z+r*sin(a)};
            if(!visible(p)||!clear(f,p,solid))continue;
            const h=.05+4*q*(1-q)*(.24+.23*(i%4));
            const [u,v]=project(p.x,p.z,h);
            dot(u,v,'#493547',q<.61?4:3);
            dot(u-1,v-1,i%3?'#b6a2a3':'#ffe0a9',2)
          }
        }
      }else if(f.type==='arc'){
        const [u,v]=project(f.toX,f.toZ,.6);
        let prev=[x,y];
        for(let j=1;j<=6;j++){
          const next=[x+(u-x)*j/6,y+(v-y)*j/6+(j===6?0:sin(j*4+time*37)*5)];
          line(prev,next,'#984cf8',4);line(prev,next,'#edfdff',2);prev=next
        }
      }else if (f.type === 'number') {
        const str=String(f.damage),pop=!f.hostile&&q<.13;
        const size=f.hostile?1:pop&&f.big?3:2;
        const left=x-str.length*2*size+(f.lane||0)*(8+7*t);
        const top=y-t*(f.hostile?13:23)+q*q*4-(size-1)*4-(pop?2:0);
        const color=f.poison?'#a4ef61':f.kind==='burn'?'#ffad42':f.guarded?'#97bcdf':f.hostile?'#ff8365':f.damageType==='spell'?'#ceb0ff':f.big?'#ffbb48':pop?'#fffef7':GLOW;
        for(const outline of [true,false]){
          for(let i=0;i<str.length;i++){
            const mask=digits[str[i]];
            for(let j=0;j<5;j++)for(let k=0;k<3;k++)if(mask[j]&(4>>k)){
              dot(left+(i*4+k)*size,top+j*size,outline?OUT:color,outline?size+2:size)
            }
          }
        }
      } else if (f.type === 'spark' || f.type === 'flash') {
        burst(f,x,y,q,t);
      } else if (f.type === 'slash') {
        // Enemy blade telegraphs stay red and distinct from player strokes.
        const mid=atan2(f.dz,f.dx),edge='#f86444',count=45;
        for (let i=0;i<=count;i++) {
          const r=i/count;
          // The blade is at centre on contact. The afterimage follows
          // it through the rest of the arc instead of starting a swing late.
          const pinch=f.cue==='pincer',punch=f.cue==='piston';
          if(pinch?abs(r-.5)>.5*(1-q):r>.53+q*2||r<q*1.4-.22)continue;
          const a=mid+PI*(punch?.47:.95)*(r-.5)*(f.reverse?-1:1);
          const h=(punch?.94:pinch?.4:.59)+.23*(.5-r);
          const n=f.range*(.86+.14*t);
          const end={x:f.x+n*cos(a),z:f.z+n*sin(a)};
          if(!visible(end)||!clear(f,end,solid))continue;
          const [u,v]=project(end.x,end.z,h);
          dot(u,v,edge,3);
          dot(u,v,'#ffdc8c',2);
          if(f.claws)for(const side of [-1,1])dot(u,v+side*4,'#ffb13b',2);
          if (i%3===0) {
            const [j,k]=project(f.x+n*.83*cos(a),f.z+n*.83*sin(a),h);
            dot(j,k,edge);
          }
        }
      }
    }
    ctx.restore();
  }
  window.Combat = { echoPose,royalEchoes,royalJump,royalLocked,royalLeap:leap,braced,volley,bulletY,royalReach:(a,b,solid)=>clear(a,b,solid,.035),goldSpeed,poison,tickPoison,practiceSolid,poisonArc,drawPoisonFloor,tickAccessories,soundAlarm,types:TYPES,elite,wild,isBoss,magic,spellCost,stageStats,tideKinds,tideWave,create, spawn, step, drawEnemy, eachArrow, drawArrow, pupilPose, drawPupil, drawFX, drawRoyalFloor, royalSounds, stroke, attackPose, preview, predictHand, resetHands, frostEye, eyeInView };
})();
