'use strict';
// Use the normal interaction picker, including the server-authoritative guest path.
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
const maps=require('./routes-fixture.cjs');
const route=id=>maps.find(m=>m.id===id);
function enter(id){
  const a=tab(undefined,{maps,seed:277});
  const g=a.g=a.ctx.Game.create(undefined,{resume:true});
  require('./route-research.cjs')(g,route(id));
  g.start(route(id));g.s.minute=720;
  assert.equal(g.w.map.id,id);
  assert.equal(g.run.c.stage,2);
  assert.equal(g.own.cleared.length,0);
  return a
}
const locate=(g,what)=>g.w.objects.find(o=>o.kind===what||o.name===what||o.grant===what);
function face(g,what,actor=g.p){
  const o=locate(g,what);
  assert(o,what);
  const z=o.z+Number(o.kind==='door');
  assert(!g.w.solid(o.x,z),what);
  Object.assign(actor,{x:o.x,z,y:o.y});
  assert.equal(g.find(actor),o,what);
  return o
}
function use(g,what){
  const o=face(g,what);g.interact();return o
}
function restore(a){
  assert(a.g.save());
  const b=tab(a.storage,{maps});
  const g=b.ctx.Game.create(undefined,{resume:true});
  assert(g.run);
  assert.equal(g.w.map.id,a.g.w.map.id);
  assert.equal(g.w.map.report,a.g.w.map.report);
  assert.equal(g.run.c.stage,2);
  assert.equal(g.run.c.enemies.length,a.g.run.c.enemies.length);
  return g
}
{
  const a=enter('timberland'),{g}=a;
  assert(!use(g,'door').open);
  use(g,'东滩木筏');assert(!g.run.exiting);
  const key=g.w.objects.find(o=>o.loot?.brassKey);
  Object.assign(g.p,{x:key.x+1,z:key.z,y:key.y});
  assert.equal(g.find(),key);g.interact();
  const {grid,rev}=g.container,item=grid.items.find(i=>i.k==='brassKey');
  assert(g.takeLoot({key:g.container.key,rev,k:item.k,n:1,id:item.id,quick:true}));
  g.closeSearch();
  assert(use(g,'door').open);
  const n=g.run.c.enemies.length;
  assert(use(g,'winch').used);
  use(g,'winch');assert.equal(g.run.c.enemies.length,n+2);
  const h=restore(a);
  assert(locate(h,'door').open);
  use(h,'东滩木筏');assert(h.run.exiting);
  h.run.c.enemies=[];
  for(let i=0;i<90&&h.run;i++)h.tick(1/30,{});
  assert(!h.run&&h.own.cleared.includes('timberland'));
  h.start(route('timberland'));
  assert(!locate(h,'winch').used&&!locate(h,'door').open)
}
for(const [first,second] of [['west','east'],['east','west']]){
  const a=enter('windfarm');
  assert(use(a.g,first).used);
  const g=restore(a);
  assert(!use(g,'door').open);
  assert.deepEqual([...g.w.missing(locate(g,'door'))],[second]);
  use(g,second);assert(use(g,'door').open)
}
for(const source of ['接通备用电缆','启动发电机']){
  const a=enter('whitebay'),{g}=a;
  const survivor='白鸥号水手 · 阿屿';
  use(g,survivor);assert(!g.talk);
  use(g,'灯下渡船');assert(!g.run.exiting);
  assert(!use(g,'door').open&&!use(g,'beacon').used);
  use(g,source);
  assert(use(g,'beacon').used);
  const h=restore(a);
  assert(h.w.beaconRadio.used);
  assert(use(h,'door').open);
  const crew=use(h,survivor);assert.equal(h.talk,crew);
  assert.match(crew.text,/海流/);h.endTalk(false);assert(!crew.used);
  use(h,survivor);h.endTalk(true);
  assert(crew.used&&h.run.drops.some(o=>o.loot.watch));
  const count=h.run.drops.length;
  assert.equal(h.interactionChoice(1).o,crew);h.interact();assert.equal(h.talk,crew);
  h.endTalk(true);assert.equal(h.run.drops.length,count);
  use(h,'灯下渡船');assert(h.run.exiting)
}
// A guest can operate one sluice while the host is at the far end of the island.
{
  const a=tab(undefined,{maps}),b=tab(undefined,{maps});
  for(const {g} of [a,b])require('./route-research.cjs')(g,route('windfarm'));
  const team=link(a,b);
  const h=a.g,g=b.g;
  h.start(route('windfarm'));team.flush();
  h.run.c.enemies=[];h.s.minute=720;
  const sync=()=>{team.host(.1,{});team.flush()};
  face(h,'west',h.peer);face(h,'east');sync();
  g.interact();team.flush();sync();
  assert(locate(h,'west').used&&locate(g,'west').used);
  assert(!use(h,'door').open);
  use(h,'east');assert(use(h,'door').open);sync();
  assert(locate(g,'door').open);
  assert(!g.w.missing(locate(g,'door')).length)
}
console.log('Stage II: local keys, independent power routes, shared sluices, survivor, checkpoint and extraction passed.');
