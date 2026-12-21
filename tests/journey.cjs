'use strict';
// node tests/journey.cjs
// Use the real maps, simulation and co-op message handlers. Only the renderer,
// sound, storage and wire are substituted. Each browser has its own globals.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const scripts = ['raster','skins','world','maps','combat','game','coop'].map(name => {
  const filename = 'src/' + name + '.js';
  return new vm.Script(read(filename), {filename});
});
function tab(storage = new Map()) {
  const wire = [], notices = [], menus = [];
  const net = {
    start(state, receive) { this.state = state; this.receive = receive; },
    send(message) { wire.push(JSON.stringify(message)); }
  };
  const ctx = vm.createContext({
    TextEncoder, console, Net: net,
    MAP_DATA: ['01-snowpost','02-tideport'].map(n => JSON.parse(read('maps/'+n+'.json'))),
    Sound: { play(){}, scene(){} },
    View: { create: () => ({ fx(){}, invalidate(){} }) },
    localStorage: { getItem:k=>storage.get(k), setItem:(k,v)=>storage.set(k,v) }
  });
  ctx.window = ctx;
  for (const s of scripts) s.runInContext(ctx);
  const g = ctx.Game.create();
  g.notice = text => notices.push(text);
  g.menu = id => menus.push(id);
  return {ctx,g,net,wire,storage,notices,menus};
}
function frames(g,n,input={}) {
  for(let i=0;i<n;i++) g.tick(1/60,{...input});
}
function at(g,x,z,p=g.p) {
  const y = g.w.floor(x,z,p.y);
  assert.notEqual(y,null,'unreachable test cell '+[x,z]);
  if(g.w.home) assert(!g.w.obstacle(x,z,.14),'obstacle at '+[x,z]);
  Object.assign(p,{x,z,y});
}
function object(g,kind,item) {
  const o=g.w.objects.find(o=>o.kind===kind&&(!item||o.loot?.[item]));
  assert(o,'missing '+kind+' '+(item||''));
  return o;
}
function use(g,kind,item) {
  const o=object(g,kind,item);
  at(g,o.x,o.z+Number(kind==='door'));
  assert.equal(g.find(),o,'unexpected target '+kind);
  g.interact();
  return o;
}
function collect(g,x,z) {
  const o=g.w.objects.find(o=>o.resource&&o.x===x&&o.z===z);
  assert(o,'missing resource '+[x,z]);
  g.interact(o);
  assert(!g.own.objects.includes(o),'resource not harvested');
}
function build(g,kind,x,z) {
  g.tool='hammer';
  g.build=kind;
  g.work({x,z,y:0});
  assert(g.has(kind),'failed to build '+kind);
}

// First expedition: gates, one-shot interactions, an actual kill, delayed
// extraction, interruption and companion survival. Loot stays out of storage
// until extraction succeeds.
{
  const {g,ctx,notices,menus,storage}=tab(), s=g.own, [snow,port]=ctx.Maps;
  const originalIron=s.bag.iron;
  g.action('job','gunner');
  g.action('craft','gun');
  assert.equal(s.job,'scout');
  assert(!s.bag.gun);
  g.action('candidate',0); // The first skin is a valid model even though its ID is falsy.
  g.start(snow);
  assert.equal(g.run.candidate,0);
  const r=g.run;
  const first=use(g,'crate','ammo');
  assert(first.used);
  g.interact();
  assert.equal(r.loot.ammo,first.loot.ammo);
  const door=use(g,'door');
  assert.equal(notices.at(-1),door.hint);
  assert(g.w.solid(door.x,door.z));
  use(g,'npc');
  g.interact();
  assert.equal(r.loot.brassKey,1);
  use(g,'door');
  assert(!g.w.solid(door.x,door.z));
  use(g,'crate','blueprint');
  assert.equal(r.loot.pass,1);
  assert(!s.bag.pass && !s.blueprints.length);
  const enemies=r.c.enemies.length, radio=use(g,'radio');
  g.interact();
  assert.equal(r.c.enemies.length,enemies+radio.alarm.length);
  assert.equal(r.loot.core,2);

  at(g,...snow.spawn);
  const e=ctx.Combat.spawn(r.c,g.p.x,g.p.z-1.75);
  frames(g,24,{attack:true});
  assert.equal(e.hp,0);
  assert.equal(r.drops.length,1);
  const before=r.loot.iron, d=r.drops[0];
  assert.equal(d.loot.iron,2,'scout finds one extra iron');
  at(g,d.x,d.z);
  frames(g,2);
  assert.equal(r.drops.length,0);
  assert.equal(r.loot.iron,before+d.loot.iron);
  assert.equal(s.bag.iron,originalIron);
  use(g,'friend');
  assert.equal(g.ally.skin,0);
  use(g,'exit');
  assert(!r.exiting,'cannot leave the escort behind');
  frames(g,145);
  assert(ctx.World.dist(g.p,g.ally)<1.1);
  g.interact();
  frames(g,60);
  assert(r.exiting && !s.returned);
  at(g,23,17);
  frames(g,1);
  assert(!r.exiting);
  use(g,'exit');
  frames(g,151);
  assert(g.w.home && !g.run);
  assert.equal(menus.at(-1),'result');
  assert.equal(s.bag.iron,originalIron+r.loot.iron);
  assert.equal(s.returned,1);
  assert.equal(s.friends[0].skin,0);
  assert(!s.queue.includes(0));
  assert(s.blueprints.includes('blueprint'));
  assert.equal(s.bag.pass,1);

  // Clear a real plot on the starting island, build the factory and grow
  // the ingredient for ammunition. Time advancement also pays the resident.
  at(g,5,4);
  collect(g,6,4); collect(g,4,5);
  at(g,1,3);
  build(g,'factory',4,4);
  g.action('job','gunner');
  g.action('craft','gun');
  assert.equal(s.job,'gunner');
  assert.equal(s.weapon,'gun');
  const plot=s.plots['4,2'];
  g.select('spore');g.work(plot);
  assert.equal(plot.plant,'herb');
  g.select('water');g.work(plot);
  const wood=s.bag.wood;
  g.action('sleep');
  assert.equal(s.bag.wood,wood+2);
  assert(plot.water && plot.age>=36);
  g.work(plot);
  const ammo=s.bag.ammo;
  g.action('craft','ammo');
  assert.equal(s.bag.ammo,ammo+ctx.World.count.ammo);
  g.action('worker',0);g.action('worker',0);
  assert.equal(s.friends[0].job,'farm');
  g.select('seed');g.work(plot);
  frames(g,1);
  assert(plot.water,'farm worker waters new crops');

  // Second map accepts a key that came from the first expedition, even
  // after closing the game and restoring a separate browser instance.
  const b=tab(storage), h=b.g;
  assert(h.has('factory'));
  assert.equal(h.own.job,'gunner');
  assert.equal(h.own.friends[0].skin,0);
  h.start(b.ctx.Maps.find(m=>m.id===port.id));
  assert(!h.run.loot.pass);
  assert(use(h,'door').open);
  use(h,'crate','lens');
  use(h,'npc');
  use(h,'exit');
  frames(h,151,{attack:true});
  assert(h.w.home && h.own.blueprints.includes('lens'));
  assert.equal(h.own.cleared.length,2);
  at(h,0,-1);
  collect(h,.1,-3.2); collect(h,1,-3);
  at(h,1,1);
  build(h,'greenhouse',1,-2);
  h.action('job','ranger');h.action('craft','bow');
  assert.equal(h.own.weapon,'bow');
  assert.equal(h.own.job,'ranger');
}

// A failed expedition must not register tech, deposit loot or remove the
// rescue candidate. A dead escort cannot become a resident on success.
{
  const {g,ctx,storage}=tab(), [snow,port]=ctx.Maps;
  g.action('sleep');
  assert.equal(g.own.day,2,'sleeping at dawn advances a day');
  const bag=JSON.stringify(g.own.bag), candidate=g.own.queue[0];
  g.start(snow);
  use(g,'npc');use(g,'door');use(g,'crate','blueprint');use(g,'friend');
  g.p.hp=0;
  frames(g,1);
  assert(g.w.home && !g.run && !g.own.log[0].success);
  assert.equal(JSON.stringify(g.own.bag),bag);
  assert.equal(g.own.queue[0],candidate);
  assert(!tab(storage).g.own.blueprints.length);
  g.start(snow);
  use(g,'radio');use(g,'friend');
  g.ally.hp=0;
  frames(g,1);
  assert.equal(g.ally,null);
  use(g,'exit');
  frames(g,151);
  assert.equal(g.own.returned,1);
  assert.equal(g.own.friends.length,0);
  assert.equal(g.own.queue[0],candidate);
  g.action('craft','pass');
  assert.equal(g.own.bag.pass,1);
  g.start(port);
  assert(use(g,'door').open,'workshop pass also opens the port');
}

// Host and guest exchange serialized actions and snapshots through the
// actual Coop code. The transport itself has separate HTTP tests.
{
  const a=tab(), b=tab(), h=a.g, v=b.g;
  h.action('job','warden');
  Object.assign(v.own.bag,{gun:1});
  v.action('equip','gun');
  const ah=a.ctx.Coop(h), bv=b.ctx.Coop(v);
  function flush() {
    let rounds=0;
    while (a.wire.length||b.wire.length) {
      assert(++rounds<=20,'message loop');
      while(a.wire.length) b.net.receive(JSON.parse(a.wire.shift()));
      while(b.wire.length) a.net.receive(JSON.parse(b.wire.shift()));
    }
  }
  function both(n,remote={}) {
    for(let i=0;i<n;i++){
      const input={...remote};
      v.tick(1/60,input);bv(1/60,input);flush();
      h.tick(1/60,{});ah(1/60,{});flush();
    }
  }
  for(const [player,role] of [[a,'host'],[b,'guest']])
    player.net.state({room:{role,peer:{name:'mate'}},visits:[],requests:[]});
  flush();
  assert(v.guest && h.coop.weapon==='gun');
  h.start(a.ctx.Maps[0]);flush();
  assert.equal(v.w.map.id,h.w.map.id);
  at(h,5,18,h.peer);
  const enemy=a.ctx.Combat.spawn(h.run.c,5,14);
  both(37,{attack:true,aim:{x:5,z:14}});
  assert.equal(enemy.hp,0);
  assert.equal(h.run.drops[0].loot.iron,2,'ranged loot uses the shooter profession');
  at(h,enemy.x,enemy.z,h.peer);
  both(6);
  assert.equal(v.run.loot.iron,2);
  const npc=object(h,'npc');
  at(h,npc.x,npc.z,h.peer);
  v.interact();flush();
  assert.equal(h.run.loot.brassKey,1);
  use(h,'door');use(h,'crate','blueprint');
  at(h,...h.w.map.spawn);
  at(h,5,18,h.peer);
  h.p.hp=0;
  both(6);
  assert(v.peer.hp===0 && v.run);
  v.interact();flush();
  assert(h.p.hp>0 && h.p.inv>0);
  h.peer.hp=0;
  h.interact();
  assert(h.peer.hp>0 && h.peer.inv>0);
  const meds=v.own.bag.med;
  v.heal();flush();both(6);
  assert.equal(v.own.bag.med,meds-1);
  use(h,'friend');
  use(h,'exit');
  assert(!h.run.exiting);
  both(140);
  h.interact();
  assert(!h.run.exiting,'both players must be in the extraction zone');
  at(h,...h.w.map.exit,h.peer);
  v.interact();flush();
  assert(h.run.exiting);
  both(155);
  for(const side of [a,b]){
    const s=side.g.own;
    assert(!side.g.run && side.g.w.home);
    assert.equal(s.returned,1);
    assert.equal(s.friends.length,1);
    assert.equal(s.bag.blueprint,1);
    assert(s.blueprints.includes('blueprint'));
  }
  h.own.bag.pass=0; // Only the guest carries a pass on the next visit.
  h.start(a.ctx.Maps[1]);flush();
  assert(use(h,'door').open,'the party can use a guest key');
  use(h,'crate','ammo');
  const previous=h.own.bag.ammo;
  h.p.hp=h.peer.hp=0;
  both(2);
  assert(!h.run && !v.run && !h.own.log[0].success && !v.own.log[0].success);
  assert.equal(h.own.bag.ammo,previous);
  assert.equal(v.own.returned,1);

  // A disconnected guest gets no expedition loot and returns to their own
  // island. The remaining owner can still use the single-player exit.
  h.start(a.ctx.Maps[0]);flush();
  use(h,'crate','ammo');both(8);
  const guestAmmo=v.own.bag.ammo;
  const offline={room:null,visits:[],requests:[]};
  b.net.state(offline);a.net.state(offline);
  assert(!v.guest && !v.run && v.w.home && v.s===v.own);
  assert.equal(v.own.bag.ammo,guestAmmo);
  assert(!h.peer && h.run);
  use(h,'exit');frames(h,151);
  assert.equal(h.own.returned,2);
}
console.log('Solo and co-op expedition, rescue, production, extraction and failure passed.');
