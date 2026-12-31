'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
const maps=require('./routes-fixture.cjs');
const island=maps.find(m=>m.id==='goldrealm');

test('a fixed chart is available in each parallel stage-two route, never on its own island',()=>{
  const locations=[];
  for(const m of maps){
    const charts=m.objects.filter(o=>o.loot?.goldChart);
    for(const o of charts){
      assert.equal(m.stage,2);
      assert.equal(o.kind,'container');
      assert.equal(o.loot.goldChart,1);
      locations.push([m.id,o.name,o.storey??1])
    }
  }
  assert.deepEqual(locations,[
    ['timberland','索道值班室 · 档案柜',1],
    ['windfarm','泵站图纸室 · 档案柜',2],
    ['whitebay','海图室 · 档案柜',2]
  ])
});

function captain(seed){
  const a=tab(undefined,{maps,seed});
  a.g=a.ctx.Game.create(undefined,{resume:true});
  require('./route-research.cjs')(a.g,island);
  return a
}
test('existing memoir ids still lead to the gold seekers, the sacrifice and the coronation',()=>{
  const {g,ctx}=captain(77);
  g.own.readPapers=['fare','weigh','coat','bell','oar','audience'].map(key=>'goldrealm-'+key);
  g.start(island);
  const pages=Object.fromEntries(g.w.papers.filter(p=>ctx.World.hasReadPaper(g.own,p))
    .map(p=>[p.id,p.name+p.text+(p.note||'')]));
  assert.match(pages['goldrealm-fare'],/淘金/);
  assert.match(pages['goldrealm-weigh'],/阿顺/);
  assert.match(pages['goldrealm-coat'],/阿顺/);
  assert.match(g.w.objects.find(o=>o.kind==='npc').text,/阿顺.*尸鬼/s);
  assert.match(pages['goldrealm-bell'],/贤者之石.*活人/s);
  assert.match(pages['goldrealm-oar'],/吸食岛民的性命/);
  assert.equal(ctx.Combat.types.goldLord.name,'黄金卿 埃尔德里奇');
  assert.ok(pages['goldrealm-audience'].includes(ctx.Combat.types.goldLord.name))
});
test('the throne remains in the hall and all three gates lead into the same arena',()=>{
  const {g}=captain(77);
  g.start(island);
  const w=g.w,palace=w.houses.find(h=>h.style==='palace');
  const throne=w.objects.find(o=>o.model==='goldThrone');
  const [lord]=g.run.c.enemies.filter(e=>e.kind==='goldLord');
  assert.equal(w.houseAt(throne.x,throne.z),palace);
  assert.equal(w.houseAt(lord.x,lord.z),palace);
  assert.equal(throne.x,lord.x);assert(throne.z<lord.z);
  assert(!palace.loft&&palace.w>=15&&palace.d>=12);
  assert(w.solid(throne.x,throne.z));
  for(let j=-5;j<=5;j++)for(let i=-5;i<=5;i++)assert.equal(w.floor(lord.x+i,lord.z+j),4);
  // Walk in from the south and both wings while the vault door stays locked.
  for(const [dx,dz] of [[0,1],[1,0],[-1,0]]){
    let x=palace.x,z=palace.z;
    const n=(dx?palace.w:palace.d)+2;
    for(let i=0;i<n;i++){
      assert.equal(w.floor(x+dx,z+dz),4);
      assert(w.connected(x,z,x+dx,z+dz));
      x+=dx;z+=dz
    }
  }
  for(const bell of w.objects.filter(o=>o.grant==='sunBell'||o.grant==='moonBell')){
    assert(!w.objects.some(o=>['apple','bush','pine'].includes(o.kind)&&Math.abs(o.x-bell.x)<=5&&
      o.z>bell.z&&o.z-bell.z<=7),'keep the bell approach clear')
  }
  assert.equal(island.events.length,6);
  assert.equal(island.crossings.length,3);
  assert.equal(w.objects.filter(o=>o.kind==='exit'&&!o.needs).length,2)
});
const find=(g,k)=>g.w.objects.find(o=>o.kind===k||o.grant===k||o.name===k);
function face(g,k,p=g.p){
  const o=find(g,k);
  Object.assign(p,{x:o.x,z:o.z+Number(o.kind==='door'),y:o.y});
  assert.equal(g.find(p),o,k);
  return o
}
function use(g,k){
  const o=face(g,k);
  g.interact();
  return o
}
for(const [first,second] of [['sunBell','moonBell'],['moonBell','sunBell']]){
  test('both bells unlock the vault and ship across a checkpoint, starting with '+first,()=>{
    const a=captain(88),g=a.g;
    g.start(island);
    assert(!use(g,'door').open);
    const n=g.run.c.enemies.length;
    assert(use(g,first).used);
    assert.equal(g.run.c.enemies.length,n+2);
    assert(!use(g,'door').open);
    use(g,'东港御船');assert(!g.run.exiting);
    assert(g.save());
    const b=tab(a.storage,{maps}),h=b.ctx.Game.create(undefined,{resume:true});
    assert.equal(h.w.map.id,'goldrealm');
    assert.deepEqual([...h.w.missing(find(h,'door'))],[second]);
    assert(use(h,second).used);
    assert.equal(h.run.c.enemies.length,n+4);
    assert(use(h,'door').open);
    use(h,'东港御船');assert(h.run.exiting);
    h.finish(true);h.start(island);
    assert(!find(h,first).used&&!find(h,second).used&&!find(h,'door').open)
  })
}
test('a guest and a host can split up to ring one bell each',()=>{
  const a=captain(21),b=captain(42),team=link(a,b);
  const h=a.g,v=b.g;
  h.start(island);team.flush();
  const sync=()=>{team.host(.1,{});team.flush()};
  h.s.minute=720;
  face(h,'sunBell',h.peer);face(h,'moonBell');sync();
  v.interact();team.flush();sync();
  assert(find(h,'sunBell').used&&find(v,'sunBell').used);
  assert(!use(h,'door').open);
  use(h,'moonBell');assert(use(h,'door').open);sync();
  assert(find(v,'door').open&&!v.w.missing(find(v,'东港御船')).length)
});
