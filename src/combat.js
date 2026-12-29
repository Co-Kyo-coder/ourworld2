// 潮汐小岛 · 遗迹守卫。所有碰撞、寻路和弹道均在地图的 x/z 平面计算。
(function () {
  'use strict';
  const { hypot, abs, round, sin, cos, atan2, min, max, PI } = Math;
  const TAU = PI * 2;
  const Damage=WeaponDamage;
  const {magic,spellCost,wears,factor,attackSpec}=Damage;
  const goldLimit=20;
  const goldSpeed=a=>1-.02*min(goldLimit,max(0,a.goldCurse||0));
  function gild(c,a){
    if(a.goldCurse>=goldLimit)return;
    a.goldCurse=(a.goldCurse||0)+1;
    effect(c,'goldDust',a,.45,{})
  }
  const TYPES = {
    crawler: { hp: 44, radius: .27, speed: 3.2, sight: 6, reach: 1.27, tell: .32, delay: 1.05, damage: 10, skill:'claw' },
    drone:   { hp: 48, radius: .28, speed: 2.7, sight: 8, reach: 6.5, tell: .56, delay: 1.5, damage: 12, skill:'bolt' },
    guard:   { hp: 134,radius: .34, speed: 2.6, sight: 7, reach: 1.72, tell: .51, delay: 1.45, damage: 22, skill:'claw' },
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
    goldDigger:['掘金者',82,3.8,8.6,6.5,.48,1.36,12,'goldFan'],
    goldRider:['亡灵骑士',164,4.65,9.5,7,.56,1.56,24,'dash'],
    goldLord:['黄金卿',1540,2.18,15,15,.67,.94,31,'goldFan']
  };
  const coastalTide=['tideRay','tideBell','tideMaw'];
  const tideKinds=['tideHound','tideBloom','tideGiant',...coastalTide];
  const wild=new Set(['wolf','boar','bear','owl','alpha','deer','hare','gull','rockcrab','hermit','stag','thornboar','tern','reefcrab',...tideKinds]);
  const trophies=k=>k==='owl'||k==='gull'?{plume:2}:k==='rockcrab'||k==='hermit'?{carapace:k==='rockcrab'?4:1}:
    k==='stag'?{pelt:3}:k==='thornboar'?{pelt:2,fang:2}:k==='tern'?{plume:3}:k==='reefcrab'?{carapace:5}:
    k==='tideRay'?{pelt:1,fang:1}:k==='tideBell'?{magicCrystal:1}:k==='tideMaw'?{carapace:2}:
    k==='tideHound'?{pelt:2,fang:2}:k==='tideBloom'?{magicCrystal:1,herb:2}:k==='tideGiant'?{carapace:3,fang:2}:
    k==='alpha'||k==='bear'?{pelt:4,fang:2}:k==='wolf'||k==='boar'?{pelt:1,fang:1}:{pelt:1};
  const isBoss=k=>k==='frostEye'||k==='warden'||k==='goldLord';
  const elite=k=>TYPES[k]?.hp>=120||k==='medic';
  for(const [kind,[name,hp,speed,sight,reach,tell,delay,damage,skill]] of Object.entries(roster))
    TYPES[kind]={name,hp,speed,sight,reach,tell,delay,damage,skill,radius:isBoss(kind)?.7:kind==='goldRider'?.5:hp>=120?.4:.29};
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
    down:false, buffered:null, swing:null,kick:0,drift:0 });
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
  function drawPose(charge,elapsed){
    return {level:elapsed+1e-8>=charge.seconds?1:elapsed/charge.seconds,fullAge:max(0,elapsed-charge.seconds)}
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
      if(t<hold)return {charge:drawPose(charge,t),attack:0};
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
    const c = { w: map.w, h: map.h, stage:map.stage??1, expedition:!!map.id,snow:map.theme==='snow', enemies: [], shots: [], fx: [], summons:[], clock: 0, serial: 0,
      weapon: 'unarmed', weapon2: 'unarmed', hands: [attackState(), attackState()] };
    if(map.id==='goldrealm')c.goldrealm=true;
    for (const e of map.enemies || []) {
      const enemy = spawn(c, e.x, e.z, e.kind);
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
    if(c.goldrealm)e.goldCurse=min(goldLimit,max(1,round(24-hypot(x-112,z-92)/4)));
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
    const n = Math.ceil(dist(a, b) * 7);
    let u=a.x,v=a.z;
    for (let i = 1; i <= n; i++) {
      const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n;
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
    const h=w.houseAt(a.x,a.z);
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
    const hand=c.hands[slot],spell=magic[kind];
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
    const sound=kind==='punch'?'punchHit':spell?'magicHit':heavy?'heavyHit':melee?'meleeHit':'rangedHit';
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
    if(spell?.life)return; // Autonomous summons should not kick the player's camera.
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
  function triggerHeater(p,pack,before){
    if(p.hp<=0||p.heaterCd>0||before<p.maxHp*.3||p.hp>=p.maxHp*.3||!wears(pack,'pocketHeater'))return;
    p.heaterCd=60;
    p.heater={left:5,next:1,total:round(30*factor(pack,'healing'))}
  }
  function tickAccessories(c,env,dt){
    const {player:p,pack}=env;
    if(p.clipTime>0)p.clipTime=max(0,p.clipTime-dt);
    if(p.cuffsCd>0)p.cuffsCd=max(0,p.cuffsCd-dt);
    if(p.heaterCd>0)p.heaterCd=max(0,p.heaterCd-dt);
    const h=p.heater;
    if(!h)return;
    if(p.hp<=0||!wears(pack,'pocketHeater')){delete p.heater;return}
    h.next-=dt;
    while(h.left&&h.next<=1e-8){
      // Distribute whole HP across five ticks without losing small bonuses.
      const heal=round(h.total/h.left);
      h.next++;h.left--;h.total-=heal;
      p.hp=min(p.maxHp,p.hp+heal);
      if(c)effect(c,'aura',p,.4,{kind:'mend'})
    }
    if(!h.left)delete p.heater
  }
  function cuffsHit(c,env,slot){
    const p=env.player;
    if(p.cuffsCd>0||!wears(env.pack,'brokenCuffs'))return;
    p.resentment=(p.resentment||0)+1;
    if(p.resentment<3)return;
    p.resentment=0;p.cuffsCd=12;
    effect(c,'blast',p,.4,{radius:3});env.sound('heavyHit');
    for(const e of c.enemies){
      if(e.hp<=0||dist(e,p)>3||!clear(p,e,env.solid))continue;
      const [dx,dz]=unit(e.x-p.x,e.z-p.z);
      if(!strike(c,env,e,60,false,{kind:'brokenCuffs',slot,dx,dz,volley:c.clock}))continue;
      stagger(e,dx,dz,.09,.94,c.clock,slot)
    }
  }
  function directHit(c,env,actor,damage,impact){
    const {player:p,pack}=env;
    if(!pack||magic[impact.kind]?.life)return damage;
    // One roll per target and attack. Pellets sharing a volley also share
    // the damage number created by hitFeedback on the first impact.
    if(wears(pack,'goldElixir')&&(actor.goldCurse||0)<goldLimit&&
       !c.fx.some(f=>f.type==='number'&&f.target===actor.id&&f.slot===impact.slot&&f.volley===impact.volley)&&
       Math.random()<.25)gild(c,actor);
    if(p.clipTime>0&&p.hp>0&&!p.dash&&wears(pack,'climbClip')){
      p.energy=min(World.maxEnergy(pack,env.profile),p.energy+12);
      p.clipTime=0;
      effect(c,'aura',p,.3,{kind:'haste'})
    }
    if(impact.melee&&wears(pack,'captainTassel')){
      const hand=c.hands[impact.slot];
      const stacks=hand.tasselUntil>=c.clock?hand.tassel:0;
      damage*=1+stacks*Damage.tasselBonus;
      hand.tassel=min(Damage.tasselCap,stacks+1);hand.tasselUntil=c.clock+2
    }
    if(actor.poisonTicks&&Damage.vulnerable(pack,impact.weapon))damage*=1+Damage.poisonBonus;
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
  const spreadsPoison=pack=>wears(pack,'sampleVial')||wears(pack,'lethalBelt');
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
      const damage=min(tick,c?actor.hp:max(0,actor.hp-1));
      if(!damage)continue;
      actor.hp-=damage;
      if(!env)triggerHeater(actor,pack,actor.hp+damage);
      if(c)effect(c,'number',actor,.7,{damage,damageType:World.poison.type,poison:true,hostile:!env,y:env?2.2:1.75});
      if(env&&!actor.hp){
        actor.hitReact={dx:0,dz:0,power:0,hold:0,age:0,at:c.clock,before:damage};
        spreadPoison(c,actor.poisonSlot===1?env.partner:env,actor,actor.poisonSlot??0);
        defeat(c,env,actor)
      }
    }
    if(!actor.hp||!actor.poisonTicks){
      delete actor.poisonTicks;
      delete actor.poisonNext;
      delete actor.poisonSlot;delete actor.poisonTotal;delete actor.poisonCarry
    }
  }
  // Flat armour applies once per hit after stage and weapon modifiers.
  // A shield can absorb the last point. Negative affixes increase the hit.
  const afterArmor=(damage,armor)=>max(1,damage-armor);
  function braced(e){
    return (e.kind==='warden'||e.kind==='frostEye')&&e.alert>0&&!e.recovery&&!e.frozen&&
      e.charge?.skill!=='overload'&&e.charge?.skill!=='overheat'
  }
  function strike(c, env, actor, damage, hostile, impact) {
    if (actor.hp <= 0 || actor.inv > 0) return;
    if(hostile&&env.godMode&&actor===env.player)return;
    if(!hostile&&impact&&impact.kind!=='brokenCuffs'){
      damage=directHit(c,env,actor,damage,impact);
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
      if(owner)triggerHeater(actor,owner.pack,before);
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
        if(actor.kind==='goldLord')effect(c,'goldBloom',actor,.93,{radius:2.8,skill:'fall'});
        else effect(c,actor.kind==='warden'?'blast':'iceBurst', actor, .75, {radius:2.8});
      }
      const loot = boss ? { core: 3, castingCore: 2, magicCrystal: 2, med: 1 }
        : actor.kind==='goldGuardian'?{pelt:2,fang:2}
        : actor.kind==='goldDigger'?{iron:2,knife:3}
        : actor.kind==='goldRider'?{iron:3,core:1,bearing:1}
        : wild.has(actor.kind) ? trophies(actor.kind) : elite(actor.kind) ? { core: 1, iron: 2, med: 1 }
        : actor.kind === 'drone' ? { iron: 1, ammo: 5 }
        : actor.id % 3 === 0 ? { stone: 2, med: 1 } : { iron: 1, stone: 1 };
      if(actor.kind==='goldLord')loot.goldElixir=1;
      dropEnemy(env,actor,loot)
  }
  function dropEnemy(env,actor,loot){
    if(actor.goldCurse>0)loot.cursedGold=1;
    const {x,z,kind,dx,dz,id}=actor;
    env.drop(x,z,loot,{kind,dx,dz},id)
  }
  function shoot(c, pos, kind, dx, dz, speed, range, damage, slot = 0,weapon=kind) {
    const shot = { kind, x: pos.x, z: pos.z, dx, dz, speed, range, damage, travel: 0, slot };
    if(kind!=='zap'){shot.weapon=weapon;shot.volley=c.clock}
    if (isBoss(pos.kind)) shot.owner = pos.id;
    if(pos.fromTide){
      shot.fromTide=true;
      if(pos.kind==='tideBloom')shot.spore=true
    }
    c.shots.push(shot);
    if(pos.kind!=='goldLord'&&kind!=='sentinel')effect(c, 'flash', { x: pos.x + dx * .78, z: pos.z + dz * .78 }, .12, { dx,dz,kind,hostile: kind === 'zap' });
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
    // Charge is consumed on a confirmed hit, never by a wall or a missed shot.
    if(landed&&s.frostReady&&env.player.frostMana>=40&&wears(env.pack,'frostPupil')){
      env.player.frostMana-=40;
      effect(c,'iceBurst',victim,.55,{radius:3});env.sound('iceCrack');
      for(const e of c.enemies)if(e.hp>0&&dist(victim,e)<=3&&clear(victim,e,env.solid)){
        e.frozen=max(e.frozen||0,isBoss(e.kind) ? .3 : 1.5)
      }
    }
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
  function projectileTarget(s,targets,solid,hostile,anchor){
    const padding=anchor ? .32 : .07,limit=hostile ? .34 : maxEnemyRadius+padding;
    for(const a of targets){
      if(!inBox(s,a,limit)||!alive(a)||(s.passed!=null&&s.passed===a.id))continue;
      const radius=hostile?limit:TYPES[a.kind].radius+padding;
      if(dist(s,a)<=radius&&clear(s,a,solid))return a
    }
  }
  function projectiles(c, env, dt, party) {
    if(!c.shots.length)return;
    const first=c.fx.length;
    for (const s of c.shots) {
      if (s.done) continue;
      const hostile = s.kind === 'zap', travel = min(s.range - s.travel, s.speed * dt);
      const count = Math.ceil(travel / .1),anchor=s.kind==='anchor';
      for (let i = 0; i < count; i++) {
        const x=s.x+s.dx*travel/count,z=s.z+s.dz*travel/count;
        if (env.solid(x,z)||env.solid.connected&&!env.solid.connected(s.x,s.z,x,z)||anchor&&!free(env.solid,x,z,.18)) {
          s.done = true;
          effect(c, 'spark', s, .16, { hostile,dx:-s.dx,dz:-s.dz,kind:s.kind });
          break;
        }
        s.x=x;s.z=z;s.travel+=travel/count;
        const victim=projectileTarget(s,hostile?party:c.enemies,env.solid,hostile,anchor);
        if (victim) {
          impact(c,s.slot===1&&env.partner?env.partner:env,s,victim);
          if(s.through&&s.passed==null){
            s.passed=victim.id;
            s.damage=round(s.damage*Damage.throughPower);
            // One explosive head only detonates once, even on a piercing arrow.
            if(s.explosive)s.explosive=false;
            continue
          }
          s.done = true;
          break;
        }
      }
      if(s.kind==='anchor'&&(s.done||s.travel>=s.range-.00001))env.landAnchor?.(s)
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
    return [dx, dz];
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
    const s=hand.swing,p=env.player;
    s.cut=q;
    const m=move.motion,vertical=move.kind==='cleave',spin=move.kind==='spin';
    const contact=m?.type==='thrust' ? .68 : .62;
    if(vertical&&(prev>=contact||q<contact))return;
    const arc=m?.turn??(spin?TAU:2.8),mid=(m?.start??(spin?-.94:-1.4))+arc*(prev+q)*.5;
    for(const e of c.enemies){
      if(!inBox(p,e,s.range+maxEnemyRadius*.5))continue;
      const d=dist(p,e),radius=TYPES[e.kind].radius;
      if(e.hp<=0||d>s.range+radius*.5)continue;
      if(s.rotating?q+1e-8<(s.nextHit[e.id]??0):s.hit.includes(e.id))continue;
      const x=e.x-p.x,z=e.z-p.z;
      const front=x*s.dx+z*s.dz,side=x*s.dz-z*s.dx;
      if(vertical){
        if(front<0||abs(side-front*(m?.tilt||0))>(m?.width??.29)+radius)continue
      }else{
        const delta=atan2(side,front)-mid;
        const pad=Math.asin(min(1,(radius+.07)/max(d,.01)));
        if((!m&&!spin&&front<0)||abs(atan2(sin(delta),cos(delta)))>abs(arc)*(q-prev)*.5+pad)continue
      }
      if(!clear(p,e,env.solid,.035))continue;
      const kind=s.weapon==='unarmed'?'punch':m?.type==='thrust'?'thrust':move.kind;
      if(!strike(c,env,e,s.damage,false,{kind,slot,melee:true,weapon:s.weapon,volley:s.at,dx:d?x:s.dx,dz:d?z:s.dz}))continue;
      // Count a full turn from contact, even when the arc straddles the starting angle.
      if(s.rotating){s.nextHit[e.id]=q+1;continue}
      s.hit.push(e.id);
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
      hand.combo=0;
      attackSound(c,hand,env,'spin')
    }
    if(env.aim)s.aim={x:env.aim.x,z:env.aim.z};
    if(env.attack){
      p.attack=1;
      if(s.spent)return;
      const elapsed=min(dt,p.energy/drain);
      if(!env.godMode)p.energy=max(0,p.energy-elapsed*drain);
      const end=s.cut+elapsed*factor(env.pack,'haste')*goldSpeed(p)/period;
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
      damage:s.throwDamage,volley:c.clock,cargo});
    c[slot?'weapon2':'weapon']=env.weapon;
    attackSound(c,hand,env,'slash')
  }
  function attackSound(c,hand,env,sound){
    hand.attackSound={at:c.clock,sound};
    env.sound(sound)
  }
  function cast(c,env,slot,hand,party,dx,dz,press,bonus){
    const {player:p,spell:k}=env,spell=magic[k];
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
      const shot=shoot(c,p,k,dx,dz,spell.speed,8.5,power(spell.damage),slot,env.weapon);
      if(spell.splash)shot.splash=power(spell.splash);
      if(p.frostMana>=40&&wears(env.pack,'frostPupil'))shot.frostReady=true
    }
    if(wears(env.pack,'frostPupil'))p.frostMana=round(((p.frostMana||0)+cost)*10)/10;
    hand.exhausted=false;p.attack=1;p.mana=max(0,p.mana-cost);hand.cooldown=spell.delay;
    env.wearWeapon?.(env.weapon,env.weaponId);
    attackSound(c,hand,env,k==='lightning'?'zap':k==='mend'?'heal':'cast')
  }
  function summons(c,env,dt){
    c.summons=c.summons.filter(a=>{
      const owner=a.slot?env.partner:env,spell=magic[a.kind];
      if(!owner||owner.player.hp<=0||(a.life-=dt)<=0)return false;
      if(a.kind==='slime'){
        // Follow the caster around walls using the same ground navigation as an escort.
        escort(c,a,owner.player,env,dt)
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
        shoot(c,a,a.kind,dx,dz,spell.speed,8,a.damage??spell.damage,a.slot)
      }
      a.cooldown=target?spell.interval:.15;
      return true
    })
  }
  function attack(c, env, slot, dt, party) {
    const { player: p, bag } = env;
    const hand = c.hands[slot];
    tickAccessories(c,env,dt);
    if(hand.impact&&c.clock-hand.impact.at>.22)hand.impact=null;
    if(hand.received&&c.clock-hand.received.at>.24)delete hand.received;
    if(hand.attackSound&&c.clock-hand.attackSound.at>.22)delete hand.attackSound;
    const haste=factor(env.pack,'haste')*goldSpeed(p);
    const attackDt=dt*haste*(p.adrenaline>0?1.3:1);
    hand.cooldown -= attackDt;
    p.hurt = max(0, (p.hurt || 0) - dt * 4.2);
    hand.kick*=Math.exp(-dt*12);
    hand.drift*=Math.exp(-dt*3.7);
    // Keep the last shot's recoil visible until the gun is ready again.
    const previous=c[slot?'weapon2':'weapon'];
    const stock=k=>env.stock?env.stock(k):bag[k]||0;
    const ammo=Damage.ammoFor(env.weapon,stock);
    const empty = ammo && !stock(ammo) && (hand.cooldown<=1e-8||previous!==env.weapon);
    // Breaking removes the item immediately. Keep its current swing (and
    // visible model) through recovery so the rest of its arc still connects.
    const finishing=hand.swing?.broken&&hand.cooldown>1e-8;
    const weapon = finishing ? hand.swing.weapon : empty ? (stock('sword')?'sword':'unarmed') : (env.weapon || 'unarmed');
    const weaponId=empty?undefined:env.weaponId??undefined;
    const spec=attackSpec(weapon),profile=World.attacks[weapon];
    // Switching copies during wind-up cancels that swing. Once it has landed,
    // changing to a spare of the same kind must not charge it for the follow-through.
    if(previous!==weapon||hand.equippedId!==(weaponId??null)){
      if(previous!==weapon||hand.swing?.rotating||!hand.swing?.hit.length){hand.swing=null;p.attack=0}
      hand.equippedId=weaponId??null;
      hand.buffered=null;hand.lastSwing=-10;hand.exhausted=false;
      delete hand.watchUntil;
      hand.charge=null
    }
    c[slot ? 'weapon2' : 'weapon'] = weapon;
    if (!env.attack||previous!==weapon||(!empty&&spec?.branch!=='弓弩')) hand.warned=false;
    if(p.hp<=0||onDeck(env.building,p)){
      if(hand.swing||hand.buffered||hand.down||hand.charge||hand.lastSwing>=0)c.hands[slot]=attackState();
      p.attack=0;
      return
    }
    const melee=profile?.mode==='melee',charge=profile?.charge;
    const reset=melee?(profile.reset??(spec.delay+.4))/min(1,haste):0;
    const linked=melee&&hand.lastSwing>=0&&(c.clock-hand.lastSwing<reset||
      hand.watchUntil>=c.clock&&wears(env.pack,'slowWatch'));
    // Rolling always cancels the hit arc. A watch only keeps a live combo,
    // never a stale step from a different weapon or an earlier fight.
    if(p.dash>0){
      if(linked&&wears(env.pack,'slowWatch'))hand.watchUntil=c.clock+p.dash+1;
      else hand.lastSwing=-10;
      hand.swing=null;hand.charge=null;hand.down=false;p.attack=0;
      if(p.dash>.09)hand.buffered=null;
      else if(env.tap)hand.buffered=[{aim:env.aim&&{...env.aim}}];
      return
    }
    if(env.cancelAttack){
      hand.charge=null;hand.buffered=null;hand.down=false
    }
    // Buffer separate presses only, up to the remaining steps in a chain.
    const press=env.tap||env.attack&&!hand.down;
    hand.down=!!env.attack;
    if(profile?.spinThrow)return spinThrow(c,env,slot,hand,dt,profile,spec,press);
    if(!melee){hand.swing=null;hand.lastSwing=-10}
    if(hand.swing)advanceSwing(c,env,hand,slot);
    else p.attack=max(0,(p.attack||0)-attackDt/(spec?.speed?min(.64,hand.cycle||spec.delay):.28));
    const remaining=melee&&hand.swing&&!hand.swing.broken&&hand.lastSwing>=0?profile.steps.length-1-hand.combo:0;
    const link=remaining>0&&profile.link&&hand.cooldown<=profile.link+1e-8;
    if(hand.cooldown>1e-8){
      if(press&&(melee||hand.cooldown<=.09)){
        const limit=max(1,remaining);
        hand.buffered??=[];
        if(hand.buffered.length<limit)hand.buffered.push({aim:env.aim?{x:env.aim.x,z:env.aim.z}:null})
      }
      if(!link)return
    }
    const queued=hand.buffered?.shift();
    if(!hand.buffered?.length)hand.buffered=null;
    if (!env.attack && !press && !queued && !hand.charge) return;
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
    let aim=queued&&(!env.attack||hand.buffered)?queued.aim:env.aim;
    let velocity=1,through=false;
    if(charge){
      const draw=hand.charge;
      aim=aim||draw?.aim;
      // Slow the draw while the bow is being pulled. The hunter ring's
      // 0.3-second window after the bow is fully drawn stays in real time.
      const start=draw?draw.start+(draw.level<1?dt*(1-goldSpeed(p)):0):c.clock;
      const pose=drawPose(charge,c.clock-start);
      // A new press can arrive in the same network packet as the release.
      if(env.attack&&!(draw&&env.tap)){
        hand.charge={start,...pose,aim:aim?{x:aim.x,z:aim.z}:null};
        [p.dx,p.dz]=facing(c,{...env,aim},false,spec.reach);
        p.attack=0;
        return
      }
      hand.charge=null;
      through=pose.level===1&&pose.fullAge<=.3+1e-8&&wears(env.pack,'hunterRing');
      velocity+=pose.level*(charge.maxSpeed-1)
    }
    // Look up the firing copy once per attack, before it can be consumed.
    const bonus=env.damageBonus?.(weapon,weaponId)||0;
    if(arrows||!empty&&ammo){
      for(let i=0;i<(arrows||1);i++){
        const item=ammo||volley[i];
        if(env.spendAmmo){
          if(!env.spendAmmo(item))return
        }else bag[item]--
      }
      hand.warned=false
    }
    const [dx,dz]=facing(c,aim===env.aim?env:{...env,aim},melee,weapon==='sword'?undefined:spec?.reach);
    p.dx = dx;
    p.dz = dz;
    if(World.casters.includes(weapon))return cast(c,env,slot,hand,party,dx,dz,press||!!queued,bonus);
    if (melee) {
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
      delete hand.watchUntil;
      if(!hand.combo)hand.saved=0;
      if(link)hand.saved+=hand.cooldown;
      hand.lastSwing=c.clock;
      const move=steps[hand.combo];
      const range=spec.reach+(move.reach??0);
      const damage=Damage.melee(weapon,bonus,env.pack,env.meleeBonus,move,env.profile);
      hand.cooldown=(move.duration??spec.delay)+(hand.combo===steps.length-1?hand.saved:0);
      hand.swing={weapon,at:c.clock,dx,dz,range,damage,duration:hand.cooldown,cut:0,hit:[]};
      if(from)hand.swing.from=from;
      if(weaponId!=null)hand.swing.weaponId=weaponId;
      p.attack=1;
    } else if(spec?.speed){
      p.attack=1;
      const {kick,speed,reach}=spec;
      // Use the previous shot's residual drift after aim assist. A rested first shot is exact.
      const rested=kick&&(hand.lastShot==null||c.clock-hand.lastShot>=Damage.lensDelay-1e-8)&&wears(env.pack,'beaconLens');
      const aim=kick&&!rested?hand.drift:0;
      const shot=Damage.ranged(weapon,bonus,env.pack,rested,env.profile);
      const {knife,toxin,pellets,spread}=shot;
      hand.cycle=hand.cooldown=shot.delay;
      attackSound(c,hand,env,kick?'shot':'bow');
      // Put the highest-priority arrow in the middle of a three-shot volley.
      if(arrows===3)[volley[0],volley[1]]=[volley[1],volley[0]];
      for(let i=0;!env.poseOnly&&i<pellets;i++){
        const a=aim+(i-(pellets-1)/2)*spread;
        const arrow=volley?.[i];
        const fired=toxin&&Math.random()<Damage.poisonChance?'poisonKnife':weapon;
        const projectile=shoot(c,p,knife?'knife':kick?'shot':'bow',dx*cos(a)-dz*sin(a),dz*cos(a)+dx*sin(a),speed*velocity,reach,Damage.projectile(shot,arrow),slot,fired);
        if(through)projectile.through=true;
        if(ammo==='armorRound')projectile.piercing=true;
        if(arrow==='blastArrow'){projectile.explosive=true;projectile.splash=Damage.arrowSplash(shot)}
        if(World.armory[fired]?.poison||Damage.toxicArrow(arrow)){
          projectile.poison=true;
          projectile.poisonTotal=Damage.poisonTotal(env.pack)
        }
      }
      if(!knife)env.wearWeapon?.(weapon,weaponId);
      if(kick){
        hand.lastShot=c.clock;
        if(c.expedition)soundAlarm(c,p,9);
        hand.kick=min(1.5,hand.kick+kick);
        hand.drift=rested?0:min(.21,hand.drift+kick*.16);
        env.recoil?.(-dx*kick,-dz*kick)
      }
    }
  }

  // Replay the same combo, charge and recoil timers on a private hand and
  // actor. Only aiming can see real targets. No projectile or hit simulation,
  // inventory callbacks, sound or random rolls run on the visitor.
  function predictHand(c,player,dt,env){
    c.clock+=dt;
    attack(c,{...env,player,poseOnly:true,notify:()=>{},sound:()=>{}},1,dt,[player]);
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
  function volley(e, fire) {
    const mid = atan2(e.dz, e.dx);
    const count=e.kind==='goldDigger'?1:e.kind==='goldLord'?(e.enraged?4:3):e.enraged?3:2;
    for (let i = -count; i <= count; i++) {
      const a = mid + i * (e.kind==='goldLord'?.26:.32);
      fire(cos(a), sin(a));
    }
  }
  const turningStrikes=new Set(['claw','bite','sweep','rake','twinCut']);
  function windUp(e, skill, total, props = {}) {
    const q=e.charge={skill,total,left:total,...props};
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
    const {skill, marks, radius,inner=0} = e.charge;
    e.lastSkill = skill;
    e.attack = 1;
    e.charge = null;
    e.cooldown = e.enraged ? .64 : .91;
    e.recovery=.36;
    if (skill === 'overload') {
      e.recovery=.24;
      effect(c, 'iceBurst', e, .5, {radius:1.8});
      e.cooldown = .25;
    } else if (skill === 'barrage') {
      volley(e, (dx,dz) => shoot(c,e,'zap',dx,dz,e.enraged ? 6.8 : 5.8,TYPES.frostEye.sight,TYPES.frostEye.damage));
      // A short reset between the fan and falling ice leaves time to
      // change direction. The second tell still samples a visible target.
      e.cooldown=e.enraged?.39:.55;
      env.sound('zap');
    } else {
      if(skill==='nova'){
        e.followUp='iceRing';e.recovery=.32
      }else if(skill==='iceRing'){
        e.recovery=.78;e.cooldown=e.enraged?1.05:1.35
      }
      for (const point of marks) {
        if(!clear(e,point,env.solid,.035))continue;
        effect(c, 'iceBurst', point, .46, {radius,inner});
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
      e.enraged = true;e.recovery=0;e.followUp='';e.attack=0;
      windUp(e,'overload',1.2);
      env.sound('overload');
    }
    if (e.charge) {
      if ((e.charge.left -= dt) <= 0) releaseEye(c,e,env,party);
      return;
    }
    // Track living explorers. An escort can take damage but is never targeted.
    const targets = party.filter(a => a.hp > 0 && !env.allies?.includes(a) &&
      dist(e,a) <= stats.sight && clear(e,a,env.solid,.035));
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
        env.sound('alarm')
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
    if (e.lastSkill === 'barrage' || e.lastSkill === 'overload') {
      const marks = targets.map(a => {
        const {x,z}=a===goal?intercept(e,a,env.solid,fast?.7:.82):a;
        return {x,z}
      });
      if (fast) for (const side of [-1,1]) {
        const spot = {x:goal.x+e.dz*side*2.5, z:goal.z-e.dx*side*2.5};
        if (clear(e,spot,env.solid) && marks.every(p => dist(p,spot)>1.6)) marks.push(spot);
      }
      windUp(e,'hail',fast ? .87 : 1.04,{marks,radius:fast ? 1.35 : 1.15});
    } else if (d <= 2.45 && e.lastSkill !== 'nova' && e.lastSkill !== 'iceRing') {
      windUp(e,'nova',fast ? .86 : 1.02,{marks:[{x:e.x,z:e.z}],radius:fast ? 2.8 : 2.55});
    } else {
      const at=intercept(e,goal,env.solid,fast?.76:.97,fast?6.8:5.8);
      [e.dx,e.dz]=unit(at.x-e.x,at.z-e.z);
      windUp(e,'barrage',fast ? .76 : .97);
    }
    env.sound('alarm');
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
        dropEnemy(env,a,wild.has(a.kind)?trophies(a.kind):{scrap:1})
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
      if(e.kind==='warden'){e.recovery=.9;e.cooldown=1.3}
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
      if(e.kind==='warden'){e.recovery=.88;e.cooldown=1.2}
    }
  }
  // Commit to an aim before the warning. Decisions use only visible
  // positions and the previous cast, never controls, invulnerability or HP use.
  const royalArena=9,driveWidth=.9;
  function royalRest(e,rest,steps,follow=''){
    e.recovery=rest;e.cooldown=rest+steps;e.followUp=follow;
    e.orbit=-(e.orbit||1)
  }
  function royalAdvance(e,solid,x,z){
    if(dist(e.anchor,{x,z})>royalArena||!free(solid,x,z,TYPES.goldLord.radius*.69))return false;
    return !solid.connected||solid.connected(e.x,e.z,x,z)
  }
  function driveRange(e,d,solid){
    const limit=min(8.5,d-.58),r=TYPES.goldLord.radius*.69;
    let length=0,x=e.x,z=e.z;
    while(length<limit){
      const next=min(limit,length+.12),u=e.x+e.dx*next,v=e.z+e.dz*next;
      if(dist(e.anchor,{x:u,z:v})>royalArena||!free(solid,u,v,r)||solid.connected&&!solid.connected(x,z,u,v))break;
      x=u;z=v;length=next
    }
    return length
  }
  function royalDrive(c,e,env,party,dt){
    const q=e.rush;
    // A sidestep / roll through the fist counts as evading this entire pass.
    for(let go=min(q.left,dt*q.speed);go>0;){
      const step=min(go,.09),x=e.x+step*e.dx,z=e.z+step*e.dz;
      if(!royalAdvance(e,env.solid,x,z)){q.left=0;break}
      e.x=x;e.z=z;e.moving=true;e.stride+=step*2;
      q.left-=step;go-=step;
      for(const a of party){
        const slot=targetSlot(env,a);
        if(q.hit.includes(slot)||dist(e,a)>q.radius||!clear(e,a,env.solid,.035))continue;
        q.hit.push(slot);enemyHit(c,env,e,a,q.damage)
      }
    }
    if(q.left>.001)return;
    e.rush=null;
    effect(c,'goldBloom',e,.27,{skill:'goldDrive',dx:e.dx,dz:e.dz,radius:q.radius});
    royalRest(e,.2,0,'sweep')
  }
  function royalSweep(e,env,reverse=false,chain=false){
    // The return blow hangs in the air. Both arcs stay fixed through release.
    const fast=e.enraged;
    windUp(e,'goldSweep',reverse?(fast?.49:.58):(fast?.32:.39),{
      radius:reverse?3.55:3.15,halfAngle:reverse?1.55:1.22,damage:reverse?44:31,reverse,chain
    });
    env.sound('alarm')
  }
  function inArc(e,a,radius,halfAngle){
    const d=dist(e,a);
    return d<=radius&&(a.x-e.x)*e.dx+(a.z-e.z)*e.dz>=d*cos(halfAngle)
  }
  function royalFollow(e,env,party){
    const a=e.royalTarget===1?env.partner?.player:env.player;
    const reverse=e.followUp==='reverse';
    // No blind pivot on a sidestep, ally swap or roll through the king.
    if(!a||!party.includes(a)||a.hp<=0||!inArc(e,a,reverse?3.38:3.03,1.22)||!clear(e,a,env.solid,.04)){
      royalRest(e,.54,.39);
      return
    }
    e.followUp='';
    royalSweep(e,env,reverse,true)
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
      const distance=press&&!(e.driveLock>0)?driveRange(e,d,env.solid):0;
      if(distance>=2.4&&distance>=min(6,d-1)){
        windUp(e,'goldDrive',fast?.42:.51,{distance,radius:driveWidth,damage:35});
        env.sound('alarm');return
      }
      skill=last==='goldFan'||last==='goldRing'&&flank>1?'goldSpire':'goldFan'
    }
    if(skill==='goldSweep')return royalSweep(e,env);
    if(skill==='goldSpire'){
      const marks=[];
      for(const a of party){
        if(!a.hp||env.allies?.includes(a)||dist(e,a)>TYPES.goldLord.sight||!clear(e,a,env.solid,.04))continue;
        marks.push({x:a.x,z:a.z});
        if(fast){
          const [dx,dz]=unit(a.x-e.x,a.z-e.z);
          for(const side of [-1,1]){
            const at={x:a.x+side*dz*2.35,z:a.z-side*dx*2.35};
            if(clear(e,at,env.solid,.04))marks.push(at)
          }
        }
      }
      windUp(e,skill,fast?.55:.68,{marks,radius:1.24,damage:39})
    }else if(skill==='goldRing'){
      windUp(e,skill,fast?.54:.69,{
        marks:[{x:e.x,z:e.z}],radius:fast?4.1:3.6,inner:1.05,damage:48
      })
    }else{
      const s=TYPES.goldLord;
      windUp(e,skill,fast?.45:s.tell,{distance:s.sight,damage:s.damage})
    }
    env.sound('alarm')
  }
  const royalSounds={goldFan:'royalFan',goldSpire:'royalSpire',goldRing:'royalRing',coronation:'royalAscend',
    goldSweep:'royalSweep',goldDrive:'royalDrive'};
  function releaseRoyal(c,e,env,party,q){
    const king=e.kind==='goldLord';
    e.lastSkill=q.skill;
    env.sound(king?royalSounds[q.skill]:'zap');
    if(king){
      const fast=e.enraged;
      e.lastReverse=!!q.reverse;
      e.rangedCount=q.skill==='goldFan'||q.skill==='goldSpire'?(e.rangedCount||0)+1:0;
      if(q.skill==='coronation'){
        effect(c,'goldBloom',e,.66,{radius:2.7,skill:q.skill});
        royalRest(e,.23,0);return
      }
      if(q.skill==='goldDrive'){
        e.rush={left:q.distance,total:q.distance,radius:q.radius,speed:fast?20:17,damage:q.damage,hit:[]};
        e.driveLock=2.5;return
      }
      if(q.skill==='goldSweep'){
        const {radius,halfAngle,reverse}=q;
        effect(c,'goldBloom',e,.32,{skill:q.skill,dx:e.dx,dz:e.dz,radius,halfAngle,reverse});
        for(const a of party)if(inArc(e,a,radius,halfAngle)&&clear(e,a,env.solid,.035))enemyHit(c,env,e,a,q.damage);
        if(!reverse&&(!q.chain||fast))royalRest(e,.21,0,'reverse');
        else royalRest(e,reverse?.65:.53,fast?.32:.46);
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
      volley(e,(dx,dz)=>{
        const shot=shoot(c,e,'zap',dx,dz,king?(e.enraged?7.5:6.6):shotSpeed(q.skill),q.distance,q.damage);
        shot.gilded=true
      });
      if(e.kind==='goldLord')effect(c,'goldBloom',e,.28,{skill:q.skill,radius:1.6,dx:e.dx,dz:e.dz});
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
      e.enraged=true;e.rush=null;e.attack=0;e.followUp='';e.recovery=0;
      windUp(e,'coronation',.92);env.sound('royalCrown');return
    }
    if(e.rush)return royalDrive(c,e,env,party,dt);
    if(e.charge){
      const q=e.charge;
      if((q.left-=dt)>0)return;
      e.charge=null;e.attack=1;
      return releaseRoyal(c,e,env,party,q)
    }
    if(e.recovery>0){
      e.recovery=max(0,e.recovery-dt);
      if(e.recovery>0)return
    }
    if(e.followUp)return royalFollow(e,env,party);
    if(e.attack>.1)return;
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
    // The throne curse still slows attacks, footwork and recovery. Free
    // turning uses real time so it can keep up with close circling.
    const error=turnToward(e,goal,(e.enraged?10.5:8.6)*elapsed);
    if(error>.65)return;
    if(e.cooldown<=0){
      if(!error)royalTell(e,env,party,goal,d);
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
    env.sound('alarm')
  }
  const nearbyRepair=(c,e,solid)=>c.enemies.some(a=>a.kind==='repair'&&a.hp>0&&dist(e,a)<6&&clear(e,a,solid));
  function wardenTell(c,e,env,goal,d,i){
    const fast=e.enraged,last=e.lastSkill,s=TYPES.warden;
    const close=d<=3,deploy=!fast&&i%4===1&&!nearbyRepair(c,e,env.solid);
    let skill;
    if(deploy)skill='deploy';
    else if(fast&&(last==='overheat'||i%4===0)&&d<7.5)skill='dash';
    else if(!close)skill=last==='hook'||last==='dash'?'crate':'hook';
    else if(d>=1.85&&i%4===0)skill='hook';
    else if(fast&&d<2.65&&(last==='dash'||last==='sweep'))skill='steam';
    else if(last==='sweep'||last==='steam'||!last&&!i)return wardenSlam(e,env);
    else skill='sweep';

    const tells={hook:s.tell,deploy:.9,dash:.61,crate:.84,sweep:fast?.44:.57,steam:.74};
    const props={distance:s.reach,damage:s.damage};
    if(skill==='hook'||skill==='crate'||skill==='dash'){
      const at=intercept(e,goal,env.solid,tells[skill],skill==='dash'?dashSpeed(e.kind):0,1.05);
      if(at!==goal)turnToward(e,at,PI);
      if(skill==='crate')Object.assign(props,{marks:[{x:at.x,z:at.z}],radius:1.7});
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
    windUp(e,skill,tells[skill],props);
    env.sound('alarm')
  }
  function fieldAI(c,e,env,party,dt,elapsed){
    const k=e.kind,s=TYPES[k],boss=isBoss(k),solid=env.solid;
    if(k==='goldLord')return royalAI(c,e,env,party,dt,elapsed);
    if(boss&&!e.enraged&&e.hp<=e.maxHp*.5){
      e.enraged=true;e.rush=null;e.followUp='';e.recovery=0;e.attack=0;
      windUp(e,'overheat',1.35);env.sound('overload');return
    }
    if(e.rush)return dashStep(c,e,env,party,dt);
    if(e.burst&&(e.burst.wait-=dt)<=0){
      const a=e.burst.left*.08-.12;
      shoot(c,e,'zap',e.dx*cos(a)-e.dz*sin(a),e.dz*cos(a)+e.dx*sin(a),shotSpeed('burst'),s.reach+2.5,8);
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
        e.recovery=skill==='slam'?.83:skill==='hook'?.72:skill==='sweep'?.56:.48;
        if(skill==='overheat'){e.cooldown=.48;return}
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
      if(skill==='deploy'){
        if(!nearbyRepair(c,e,solid)&&free(solid,e.x-1,e.z,.3)&&clear(e,{x:e.x-1,z:e.z},solid,.3))
          spawn(c,e.x-1,e.z,'repair');
        return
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
        env.sound('piston');
        let hooked=false;
        for(const a of party){
          const x=a.x-e.x,z=a.z-e.z,along=x*e.dx+z*e.dz;
          if(along<=0||along>q.distance||abs(x*e.dz-z*e.dx)>.57||!clear(e,a,solid)||a.inv>0)continue;
          hooked=true;
          effect(c,'hook',e,.3,{toX:a.x,toZ:a.z});
          if(enemyHit(c,env,e,a,24)){
            a.pushX=-e.dx*max(0,along-1);a.pushZ=-e.dz*max(0,along-1);
            if(!env.allies?.includes(a)&&!e.followUp){
              e.hooked=targetSlot(env,a);e.followUp='slam';e.recovery=.3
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
          effect(c,'hook',e,.31,{toX:x,toZ:z})
        }
        return
      }
      if(skill==='barrage'){
        volley(e,(dx,dz)=>shoot(c,e,'zap',dx,dz,shotSpeed(skill),q.distance,damage));
        env.sound('zap');return
      }
      if(['bolt','burst','snipe','net','dart'].includes(skill)){
        if(target){if(clear(e,target,solid))contact(c,env,e,target,damage,party);return}
        const shot=shoot(c,e,'zap',e.dx,e.dz,shotSpeed(skill),max(q.distance||0,s.reach+1),damage);
        if(skill==='net'||skill==='dart')shot.bind=skill==='net'?2:1.1;
        if(skill==='burst')e.burst={left:k==='suppressor'?4:2,wait:.16};
        env.sound('zap');return
      }
      if(marks){
        for(const point of marks){
          if(boss&&!clear(e,point,solid,.035))continue;
          if(['mine','steam','spray'].includes(skill)){
            effect(c,'hazard',point,skill==='mine'?5:2.4,{radius,damage,arm:.4,mine:skill==='mine'});continue
          }
          const pound=skill==='slam'||skill==='maul'||skill==='crate';
          effect(c,'blast',point,pound?.42:.3,{radius,pound});
          for(const a of target?[...party,target]:party)if(dist(point,a)<=radius&&clear(point,a,solid))contact(c,env,e,a,damage,party)
        }
        env.sound('heavyHit');return
      }
      const range=skill==='claw'?s.reach+.34:skill==='sweep'?3.1:skill==='twinCut'||skill==='rake'?q.distance:1.65;
      const cue=k==='warden'?'heavyHit':k==='guard'?'piston':skill==='sweep'||skill==='twinCut'?'sawSweep':skill==='bite'?'pounce':'pincer';
      swingEffect(c,env,e,'slash',.23,cue,{range,hostile:true,reverse:!!q.follow,claws:skill==='rake'});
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
    if(boss)return wardenTell(c,e,env,goal,d,i);
    const tell=skill==='howl'?.55:k==='bear'&&skill==='bite'?.36:k==='stag'&&skill==='bite'?.4:s.tell;
    const dash=skill==='dash',shot=gunner.has(skill)&&!['alert','mine','rocket','crate'].includes(skill);
    const speed=dash?dashSpeed(k)*goldSpeed(e):shot?shotSpeed(skill):0;
    const delay=tell/goldSpeed(e)+(skill==='mine'||skill==='spray'?.4:0);
    const aimed=watching&&(speed||['mine','rocket','crate','pincer','spray'].includes(skill));
    const at=aimed?intercept(e,goal,solid,delay,speed,skill==='snipe'?1.7:dash?1.1:1.42):goal;
    if(at!==goal)[e.dx,e.dz]=unit(at.x-e.x,at.z-e.z);
    const distance=dash?min(reach+2.25,dist(e,at)+1.3):shot?reach+2.5:reach;
    const props={distance,damage:s.damage};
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
    if(partner){env.otherPack=partner.pack;partner.otherPack=env.pack}
    c.clock += dt;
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
    attack(c, env, 0, dt,party);
    if (partner) attack(c, partner, 1, dt,party);
    if(c.summons.length)summons(c,env,dt);
    for(const f of c.fx)if(f.type==='hazard'&&f.age>=(f.arm||0)&&f.age<f.life){
      for(const a of party)if(a.hp>0&&dist(a,f)<=f.radius&&clear(f,a,env.solid)){
        if(f.slow)a.slow=max(a.slow||0,.6);
        else if(strike(c,env,a,f.damage,true)&&f.mine){f.age=f.life;effect(c,'blast',f,.28,{});break}
      }
    }
    for(const e of c.enemies)if(e.poisonTicks)tickPoison(e,dt,c,env);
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
  function drawEnemy(ctx, e, x, y, time, occlude,reduceFlash=false) {
    if(e.kind==='goldLord')royalSun(ctx,e,x,y,time,reduceFlash);
    const body = Machines.draw(ctx,e,x,y,time,occlude,reduceFlash);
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
      ctx.fillStyle=e.poisonTicks?'#a4ef61':e.frozen>0?'#74efff':'#ef6650';ctx.fillRect(left,y,hp,3);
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
    if (e.charge) {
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
      const ink=f.guarded?'#91bcde':magic[f.kind]?.color||(f.hostile?'#ff503e':f.kind==='cleave'?'#6caaff':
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
  function eachArrow(c,stamp){
    for(const s of c.shots)if(s.kind==='bow'||s.kind==='anchor')stamp(s);
    for(const f of c.fx)if(arrowFlash(f))stamp(f)
  }
  function trajectory(s,project){
    // The bolt leaves the floating crystal, then levels out at hit height.
    const pos=n=>project(s.x-s.dx*n,s.z-s.dz*n,.64+(s.kind==='sentinel'?1.34*max(0,1-(s.travel-n)/2):0));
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
      burst(s,...project(s.x,s.z,s.y||.6),q,1-(1-q)**2)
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
      if((pillar||dying)&&!reduceFlash){
        radiance(ctx,cx,cy-8,43,'#ffedacfb','#ff7546ac');
        radiance(ctx,cx,cy-round(rise*56),34,'#fff7b693','#ff476950')
      }
      const n=ring?16:pillar?6:fan?9:20;
      const r=ring?inner+(radius-inner)*min(1,.14+t*1.38):radius*(.34+.62*t);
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
  const royalGroundHit=f=>f.type==='goldBloom'&&(f.skill==='goldSpire'||f.skill==='goldRing');

  // The seal is painted on the floor, under characters. Use the same positions,
  // sight lines and radii as the host; a turning camera never changes the aim.
  function drawRoyalFloor(ctx,c,project,solid,visible,quiet){
    // Only the scorched floor and warnings live here. The displaced rock
    // and weapons are rendered with actor and terrain depth in RoyalMesh.
    function fracture(p,r,t){
      const {line}=fxBrush(ctx,quiet);
      for(let i=0;i<8;i++){
        const a=i*TAU/8+sin(p.x*3+p.z+i)*.22;
        let prev=project(p.x,p.z,.04);
        for(let j=1;j<=4;j++){
          const d=r*t*j*.25,k=a+(j%2?.16:-.12);
          const x=p.x+d*cos(k),z=p.z+d*sin(k);
          if(!visible({x,z})||!clear(p,{x,z},solid,.035))break;
          const pt=project(x,z,.04);
          line(prev,pt,'#361736',6-j);
          if(j<4)line(prev,pt,quiet?'#f4904c':'#ff5391');
          prev=pt
        }
      }
    }
    let art;
    for(const f of c.fx)if(royalGroundHit(f)&&visible(f)){
      art??=royalEffects(ctx,project,solid,visible,quiet,null,fxBrush(ctx,quiet));
      const q=f.age/f.life;
      ctx.save();
      ctx.globalAlpha=min(1,(1-q)*3.4);
      art.goldBloom(f,q,1-(1-q)**2);
      if(f.skill==='goldSpire')fracture(f,f.radius*1.48,min(1,.52+q*4));
      ctx.restore()
    }
    const e=frostEye(c);
    if(e?.kind!=='goldLord'||!e.charge&&!e.rush)return;
    const {skill,left,total,marks,radius,inner=0,distance}=e.charge||{skill:'goldDrive',left:0,total:1,radius:e.rush.radius,distance:e.rush.left};
    const k=min(1,max(0,1-left/total)),{dot,line}=fxBrush(ctx,quiet);
    const gold=quiet?'#ffdc85':'#fff8be',ink='#4b123a',hot=k>.77?'#fffadd':'#ff8c36';
    ctx.save();
    // Trace the committed arc or capsule in world space. Keep the outline
    // static, and let the inner line advance until it meets the hit edge.
    if(skill==='goldDrive'||skill==='goldSweep'){
      const at=(along,side)=>{
        const x=e.x+along*e.dx-side*e.dz,z=e.z+along*e.dz+side*e.dx;
        if(!visible({x,z})||!clear(e,{x,z},solid,.035))return;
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
      }else{
        for(const side of [-1,1]){
          let prev;
          const n=Math.ceil(distance*4);
          for(let i=0;i<=n;i++){
            const edge=at(distance*i/n,side*radius);
            segment(prev,edge);prev=edge
          }
          segment(at(distance*k-.5,side*radius*.79),at(distance*k,0),true)
        }
        for(const end of [-1,1]){
          const origin=end>0?distance:0;
          let prev=at(origin,radius);
          for(let i=1;i<=16;i++){
            const a=PI*i/16,edge=at(origin+end*radius*sin(a),radius*cos(a));
            segment(prev,edge);prev=edge
          }
        }
      }
      ctx.restore();return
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
        timer.push(at(hole+(r-hole)*(1-k)));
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
        trace(timer,'#862338',2);trace(timer,gold);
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
    };
    if(marks){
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
    if(!charge&&!e.enraged)return;
    const p=charge?min(1,max(0,1-charge.left/charge.total)):0;
    const {line,dot,flare}=fxBrush(ctx,quiet);
    const r=ascending?40+28*p:e.enraged?48+5*p:35+11*p;
    const spin=quiet?0:clock*.23;
    const at=(a,d)=>[x+cos(a)*d,y-69+sin(a)*d*.92];
    const edge='#4b1239',light=quiet?'#ffde87':'#fff8bc';
    ctx.save();
    if(!quiet){
      radiance(ctx,x,y-69,r+28,'#77153ffc','#8f1532d6');
      for(let i=0;i<12;i++){
        const [u,v]=at(i*TAU/12+spin,r);
        radiance(ctx,u,v,ascending?29:18,'#fff9aef5','#ffac2d91')
      }
    }
    ctx.globalAlpha=ascending?1:charge?.95:.8;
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
        const [u,v]=at(a,r+6+(ascending?30:16)*t);
        const size=sin(t*PI);
        ctx.globalAlpha=size;
        if(i%6===0)flare(u,v,0,3+size*5,'#ffb728');
        else dot(u,v,i%2?light:'#ffc743',i%3?2:3)
      }
    }
    ctx.restore()
  }

  function drawFX(ctx, c, project, time, illuminate = () => true, solid = () => false, visible = () => true, reduceFlash=false, sortedArrows=false) {
    ctx.save();
    if(!sortedArrows)drawRoyalFloor(ctx,c,project,solid,visible,reduceFlash);
    const brush=fxBrush(ctx,reduceFlash),{dot,line,flare,burst}=brush;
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
    function iceBurst(f,q,t) {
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
      if (e.kind==='frostEye'||e.charge.marks||['overheat','barrage','goldFan'].includes(e.charge.skill)) { warning(e,k); continue; }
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
    for(const a of c.summons){
      if(a.kind==='sentinel'||!illuminate(a))continue;
      const color=magic[a.kind].color;
      if(a.kind==='slime'){
        const hop=abs(sin(time*(a.moving?7:4))),[x,y]=project(a.x,a.z,.1+hop*(a.moving ? .38 : .12));
        const height=round(9+hop*3),width=round(8-hop);
        for(let i=0;i<height;i++){
          const r=round(width*Math.sqrt(1-((i-height*.25)/(height*.78))**2));
          line([x-r-1,y-i],[x+r+1,y-i],OUT);
          if(i&&i<height-1)line([x-r,y-i],[x+r,y-i],i<3?'#53b76c':color)
        }
        for(const side of [-1,1])line([x+side*3,y-4],[x+side*3,y-6],OUT,2);
        dot(x-3,y-height+2,'#f2ffd2',3);dot(x,y-3,'#328950',2);
        continue
      }
      const [x,y]=project(a.x,a.z,1.2+.17*sin(time*6));
      dot(x,y,OUT,11);dot(x,y,color,9);dot(x,y,'#fffdf5',5);
      flare(x,y,time*2,10,color);
      for(const side of [-1,1])dot(x+side*8,y+sin(time*8)*3,color,3)
    }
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
      if (f.type === 'dismantle') continue; // Drawn at ground depth with the drops.
      if (sortedArrows && arrowFlash(f)) continue;
      if (royalGroundHit(f)) continue;
      if (!illuminate(f,undefined,undefined,f.type==='goldBloom')) continue;
      const q = f.age/f.life, t = 1-(1-q)**2;
      const [x,y] = project(f.x,f.z,f.y||.6);
      ctx.globalAlpha = min(1,(1-q)*3.4);
      if(f.type==='takeoff'){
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
        const color=f.poison?'#a4ef61':f.guarded?'#97bcdf':f.hostile?'#ff8365':f.damageType==='spell'?'#ceb0ff':f.big?'#ffbb48':pop?'#fffef7':GLOW;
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
  window.Combat = { braced,volley,royalReach:(a,b,solid)=>clear(a,b,solid,.035),goldSpeed,poison,tickPoison,tickAccessories,soundAlarm,types:TYPES,elite,wild,isBoss,magic,spellCost,stageStats,tideKinds,tideWave,create, spawn, step, drawEnemy, eachArrow, drawArrow, drawFX, drawRoyalFloor, royalSounds, stroke, attackPose, preview, predictHand, resetHands, frostEye, eyeInView };
})();
