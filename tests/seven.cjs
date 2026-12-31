'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
const maps=require('./routes-fixture.cjs'),route=maps.find(m=>m.id==='timberland'),room=route.basement;
require('./game-fixture.cjs').install();
function open(a){
  const g=a.g=a.ctx.Game.create(undefined,{resume:true});
  require('./route-research.cjs')(g,route);g.start(route);
  g.s.minute=720;
  return g
}
function approach(g,o,p=g.p){
  Object.assign(p,{x:o.x,z:o.z+1,y:o.y});
  assert.equal(g.find(p),o)
}
function arena(){
  const c=Combat.create(room),w=World.raid(room,false),e=Combat.frostEye(c);
  Seven.sync(c,w);
  const player={x:e.x,z:e.z+8,dx:0,dz:-1,hp:5000,maxHp:5000,energy:100,inv:0,y:0};
  const env={player,weapon:'unarmed',pack:{},bag:{},solid:w.solid,building:w,sound(){},notify(){},drops:[],drop(x,z,loot){this.drops.push(loot)}};
  return {c,w,e,env,player}
}
function run({c,env},seconds,fps=60,check=()=>{}){
  for(let i=0;i<Math.round(seconds*fps);i++){
    env.player.inv=Math.max(0,env.player.inv-1/fps);
    Combat.step(c,1/fps,env);check()
  }
}
test('the gate answers the first knock and the enclosure round-trips with a living, wounded Seven',()=>{
  const a=tab(undefined,{maps}),g=open(a);
  approach(g,g.w.hatch);g.interact();
  assert(g.run.knocked&&!g.run.below);g.interact();
  assert.equal(g.w.map.id,'nursery');assert.equal(g.run.c.stage,2);
  const e=a.ctx.Combat.frostEye(g.run.c);assert.equal(e.hp,1950);
  e.hp=942;g.s.minute=0;
  const coat=g.w.objects.find(o=>o.raincoat);
  approach(g,coat);g.interact();assert(coat.used);
  g.tick(1/60,{});assert.equal(e.seven.skill,'coat');
  approach(g,g.w.exit);g.interact();assert.equal(g.w.map.id,'timberland');
  approach(g,g.w.hatch);g.interact();assert.equal(g.run.c.enemies[0],e);
  assert(g.save());
  const b=tab(a.storage,{maps}),h=b.ctx.Game.create(undefined,{resume:true});
  assert.equal(h.w.map.id,'nursery');assert.equal(h.run.c.enemies[0].hp,942);
  assert(h.w.objects.find(o=>o.raincoat).used)
});
test('the return gate straddles the trail with solid rails and a clear approach from spawn',()=>{
  const {w}=arena(),[x,z]=room.exit;
  for(const side of [-1,1])for(let i=2;i<=4;i++){
    const u=x+i*side;
    assert(room.objects.some(o=>o.x===u&&o.z===z&&o.model==='fence'&&!o.turn));
    assert(w.solid(u,z))
  }
  for(let j=room.spawn[1];j<=z+1;j++)for(const i of [x-1,x,x+1])assert(!w.solid(i,j));
  for(let j=z-1;j<=z+3;j++)assert.equal(room.grid[j][x],':')
});
test('all damaging actions finish at 30 and 60 Hz, trees are finite and actual hits follow their warnings',()=>{
  for(const fps of [30,60]){
    for(const skill of ['plow','hunt','gore','timber','lash']){
      const f=arena(),{e,env,player,c,w}=f;
      if(skill==='timber')Object.assign(player,{x:29,z:29});
      if(skill==='gore')player.z=e.z+2.8;
      if(skill==='lash'){e.hp=975;e.enraged=true}
      Seven.start(c,e,env,player,skill);
      let peak=0,first,events=0;
      run(f,Seven.span[skill]/(e.enraged?1.12:1)+.06,fps,()=>{
        peak=Math.max(peak,e.air);assert(Number.isFinite(e.x+e.z+e.air));
        if(player.hp<5000)first??=c.clock;
        if(e.seven)events++
      });
      assert(events>fps);assert(!e.seven);assert(!w.solid(e.x,e.z));
      assert(first>.4,skill+' failed to connect or hit before tell at '+first);
      if(skill==='hunt')assert(peak>4);
      if(skill==='plow')assert.equal(c.grove.tracks.length,1);
      if(skill==='timber'){
        assert.equal(c.grove.logs.length,1);
        Seven.start(c,e,env,player,skill);run(f,Seven.span.timber+.1,fps);
        assert.equal(c.grove.logs.length,2);
        Seven.start(c,e,env,player,skill);run(f,Seven.span.timber+.1,fps);
        assert.equal(c.grove.logs.length,3);assert(c.grove.trees.every(t=>t.down));
        Seven.start(c,e,env,player,skill);assert.equal(e.seven.skill,'gore');
        const saved=JSON.parse(JSON.stringify(c)),world=World.raid(room,false);
        Seven.sync(saved,world);
        for(const l of c.grove.logs)for(const cell of l.cells)assert(world.solid(cell%c.w,Math.floor(cell/c.w)));
        assert(!world.solid(e.x,e.z))
      }
    }
  }
});
test('a living Seven uses one tree per 30% lost, with no early casts or repeats',()=>{
  const f=arena(),{c,e}=f;
  run(f,30);assert.equal(c.grove.logs.length,0);
  for(const [i,n] of [7,4,1].entries()){
    e.hp=e.maxHp*n/10+1;
    run(f,14);assert.equal(c.grove.logs.length,i);assert.notEqual(e.seven?.skill,'timber');
    e.hp--;
    run(f,24);assert.equal(c.grove.logs.length,i+1);
    assert.equal(c.grove.trees.filter(t=>t.down).length,i+1);
    assert.equal(c.enemies.length,1)
  }
});
test('a burst of damage during another move queues three separate trees even across a reload',()=>{
  const f=arena(),{e,c}=f;
  Seven.start(c,e,f.env,f.player,'plow');
  e.hp=100;run(f,.2);assert.equal(e.seven.skill,'plow');
  c.grove=JSON.parse(JSON.stringify(c.grove));
  let last;
  const order=[];
  run(f,68,30,()=>{
    if(e.seven&&last!==e.seven)order.push(e.seven.skill);
    last=e.seven
  });
  assert.equal(order.filter(k=>k==='shed').length,1);
  assert.equal(order[order.indexOf('shed')+1],'lash');
  assert.equal(order.filter(k=>k==='timber').length,3);
  assert(!order.some((k,i)=>k==='timber'&&order[i+1]===k));
  assert.equal(c.grove.logs.length,3);assert(!c.grove.crown)
});
test('melee transforms once and the swept rack strikes each exposed player once, leaving the rear safe',()=>{
  for(const fps of [5,30,60]){
    const {c,env,player,e}=arena();
    e.alert=5;player.z=e.z+2.3;
    const hits=[],step=party=>Seven.step(c,e,env,party,1/fps,p=>hits.push(p),(_,p)=>!p.covered);
    step([player]);assert.equal(e.seven.skill,'gore');
    Seven.start(c,e,env,player,'shed');
    while(e.seven.skill==='shed')step([player]);
    assert(e.enraged);assert.equal(e.seven.skill,'lash');assert.equal(hits.length,0);
    assert(!c.grove.crown);
    const target=(x,z)=>({x:e.x+x,z:e.z+z,hp:100});
    const party=[player,target(9,0),target(-9,0),target(0,9.9),target(0,-3),target(0,12),{...target(0,6),covered:true}];
    while(e.seven)step(party);
    assert.equal(hits.length,4);assert(party.slice(0,4).every(p=>hits.includes(p)));
    Seven.start(c,e,env,player,'gore');assert.equal(e.seven.skill,'lash')
  }
});
test('pain travels from shoulder to antlers without moving the hitbox or masking an attack',()=>{
  const f=arena(),{e,player}=f;
  player.z=room.spawn[1];
  const start=[e.x,e.z,player.hp];
  run(f,.24);
  const spasm=Seven.flinch(e,.24);
  assert(spasm.spasm>.9&&spasm.brace>0);
  assert(Seven.flinch(e,.29).twist>0&&Seven.flinch(e,.53).twist<0);
  assert(Seven.flinch(e,.66).droop>.9);
  assert.equal(Seven.flinch(e,.24,true).spasm,0);
  assert.equal(Seven.flinch(e,1.4).spasm,0);
  run(f,2);
  assert.deepEqual([e.x,e.z,player.hp],start);
  Object.assign(e,{alert:5,lastSkill:'plow',recovery:.91});
  assert(Seven.flinch(e,1.4).spasm>.9);
  e.enraged=true;
  assert(Seven.flinch(e,1.4).spasm<.5);
  Seven.start(f.c,e,f.env,player,'plow');
  assert.equal(Seven.flinch(e,.24).spasm,0)
});
test('landings stay in the glade beyond the creek, trees and bends in the path',()=>{
  const f=arena(),{w,env,e}=f;
  for(let z=0;z<room.h;z++)for(let x=0;x<room.w;x++){
    if(room.clearing[z][x]==='#')assert(w.solid(x,z));
    if(x%3||z%3)continue;
    const p=Seven.land(env,{x,z},e.anchor);
    assert(!w.solid(p.x,p.z));
    assert.equal(room.clearing[Math.round(p.z)][Math.round(p.x)],'.')
  }
  for(const o of w.objects.filter(o=>o.raincoat||o.kind==='paper'||o.kind==='container'||o.kind==='sign'))
    assert.equal(room.clearing[o.z][o.x],'.');
  assert.equal(room.timber.length,3);
  assert(room.objects.filter(o=>['pine','apple'].includes(o.kind)).length<80);
  assert(w.peak>=5);
  for(let z=0;z<room.h;z++)for(let x=0;x<room.w;x++)
    if(room.clearing[z][x]==='.')assert.equal(w.heightAt(x,z),0);
  Seven.start(f.c,e,env,f.player,'hunt');
  run(f,Seven.span.hunt+.05,60,()=>assert.equal(w.heightAt(e.x,e.z),0));
  assert.equal(e.air,0)
});
test('the ear tag drops from the actual kill, never from a general crate',()=>{
  const f=arena(),{c,e,player,env}=f;
  Object.assign(player,{z:e.z+1});Object.assign(env,{weapon:'sword',attack:true});
  e.hp=1;run(f,1);
  assert(!Combat.frostEye(c));assert.equal(env.drops.length,1);
  assert.equal(env.drops[0].sevenTag,1);
  assert(!World.crateGear.includes('sevenTag'));
  assert.equal(World.monsterDrop('seven',()=>0,2).sevenTagPlan,1)
});
test('two players enter by the same gate, share the uprooted tree and share the tethered antlers',()=>{
  const a=tab(undefined,{maps}),b=tab(undefined,{maps});
  for(const {g} of [a,b])require('./route-research.cjs')(g,route);
  const team=link(a,b),h=a.g,v=b.g;
  h.start(route);team.flush();h.run.c.enemies=[];
  const sync=()=>{h.tick(.08,{});team.host(.08,{});team.flush();team.guest(.08,{});team.flush()};
  approach(h,h.w.hatch);h.interact();h.interact();assert(!h.run.below);
  approach(h,h.w.hatch,h.peer);sync();h.interact();sync();
  assert(h.run.below&&v.run.below);
  const c=h.run.c,e=c.enemies[0];
  assert.equal(e.hp,2925);
  a.ctx.Seven.start(c,e,{solid:h.w.solid},h.p,'timber');
  for(let i=0;i<Math.ceil((Seven.span.timber+.1)/.08);i++)sync();
  assert.equal(v.run.c.grove.logs.length,1);
  e.hp=1200;
  for(let i=0;i<85;i++)sync();
  assert(v.run.c.enemies[0].enraged);
  assert.equal(v.run.c.enemies[0].seven.skill,'lash');
  assert(!v.run.c.grove.crown);
  assert.deepEqual([...h.w.groveCells],[...v.w.groveCells])
});
