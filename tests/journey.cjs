'use strict';
// node tests/journey.cjs
// Use the real maps, simulation and co-op message handlers. Only the renderer,
// sound, storage and wire are substituted. Each browser has its own globals.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const scripts = ['raster','skins','world','inventory','vision','maps','combat','game','coop'].map(name => {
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
  g.placeContents=flush=>require('./loot-actions.cjs')(g,ctx.Inventory,flush);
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
  if(o.sourceId&&g.container?.key===o.sourceId)g.placeContents();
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

// The aisle must reach the correct face of every unique instrument. Check
// the normal target picker as it also handles overlapping interaction ranges.
{
  const {g,ctx}=tab();
  g.start(ctx.Maps[0]);
  const stations=g.w.objects.filter(o=>o.kind==='station');
  for(const site of stations){
    // Test the interactions with the same empty loot allowance at each site.
    g.run.loot={};g.run.pack=ctx.Inventory.copy(g.own.pack);
    const gear=g.w.objects.filter(o=>o.room===site&&o.loot);
    assert.equal(gear.length,4);
    for(const o of gear){
      const dx=Math.sign(site.x-o.x);
      at(g,o.x+dx,o.z+Number(!dx));
      assert.equal(g.find(),o,site.name+' '+o.name);
    }
    for(const o of gear){
      const dx=Math.sign(site.x-o.x);
      at(g,o.x+dx,o.z+Number(!dx));
      g.interact();
      if(o.sourceId)g.placeContents();
      assert(o.used);
      if(['locker','firstaid'].includes(o.kind)&&g.find()===o){
        g.interact();assert.equal(g.container.grid.items.length,0)
      }else if(!['recorder','locker','firstaid'].includes(o.kind))assert.notEqual(g.find(),o)
    }
  }
}

// Crossing a road in either direction must never add a step or a bounce.
for(const route of [0,1]){
  const {g,ctx}=tab();
  g.start(ctx.Maps[route]);
  const path=g.w.tiles.find(t=>t.kind.endsWith('path')&&[0,1,2,3].every(i=>g.w.floor(t.x+i,t.z)===0));
  assert(path);
  at(g,path.x,path.z);
  for(const direction of [1,-1]){
    for(let i=0;i<36;i++){
      frames(g,1,{x:direction});
      assert.equal(g.p.y,0);
      assert.equal(g.p.lift,0);
      assert.equal(g.p.vy,0)
    }
    assert(direction===1?g.p.x>path.x+2:Math.abs(g.p.x-path.x)<.01);
  }
}

// Cross the door at normal walking speed, operate the equipment and leave
// without changing the world, party, combat clock or shared loot.
{
  const {g,ctx,notices}=tab();
  g.start(ctx.Maps[0]);
  const w=g.w,r=g.run,c=r.c,p=g.p;
  const hut=w.objects.find(o=>o.kind==='station'&&o.name==='白帆湾地面站');
  const {x,z}=hut;
  const device=k=>w.objects.find(o=>o.room===hut&&o.kind===k);
  at(g,x+2,z+4);frames(g,17,{z:-1});
  assert(g.p.z>z+3.5&&!g.find(),'walls stop entry and looting');
  at(g,x,z+5);frames(g,76,{z:-1});
  assert(w.roomAt(p.x,p.z)===hut&&Math.abs(p.z-z)<.1);
  assert(g.w===w&&g.run===r&&g.p===p&&r.c===c&&c.clock>1);
  at(g,x,z-1);assert.equal(g.find(),device('recorder'));
  g.interact();g.interact();
  assert(notices.at(-1).includes('hPa'));
  assert.equal(r.signals,0);
  for(const [k,i,j] of [['locker',1,2],['firstaid',-1,2],['microscope',1,-1]]){
    const o=device(k);
    at(g,x+i,z+j);
    assert.equal(g.find(),o);
    const old={...r.loot};
    g.interact();g.placeContents();g.interact();assert(o.used);
    for(const [item,n] of Object.entries(o.loot))assert.equal(r.loot[item],(old[item]||0)+n);
  }
  const loot=JSON.stringify(r.loot);
  at(g,x,z);frames(g,76,{z:1});assert(!w.roomAt(p.x,p.z));
  frames(g,76,{z:-1});assert(w.roomAt(p.x,p.z)===hut);
  at(g,x+1,z+2);g.interact();assert.equal(JSON.stringify(r.loot),loot);
  assert(w.objects.some(o=>o.kind==='locker'&&o.room!==hut&&!o.used));
  g.finish(false);g.start(ctx.Maps[0]);
  assert(g.w.objects.filter(o=>o.kind==='locker').every(o=>!o.used));
}

// First expedition: gates, one-shot interactions, an actual kill, delayed
// extraction, interruption and companion survival. Loot stays out of storage
// until extraction succeeds.
{
  const {g,ctx,notices,menus,storage}=tab(), s=g.own, [snow,port]=ctx.Maps;
  const originalIron=s.bag.iron;
  g.action('craft','gun');
  assert(!s.bag.gun);
  g.action('candidate',0); // The first skin is a valid model even though its ID is falsy.
  g.action('equip','sword');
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
  // Keep the target in range while the second hit winds up.
  e.charge={left:1,total:1,distance:1.75};
  frames(g,24,{attack:true});
  assert(e.hp>0&&e.hp<e.maxHp);
  frames(g,14);
  assert.equal(e.hp,0);
  assert.equal(r.drops.length,1);
  const before=r.loot.iron, d=r.drops[0];
  assert(Object.keys(d.loot).some(k=>ctx.World.sell[k]),'corpse has an extra trade item');
  assert.deepEqual({...d.corpse},{kind:e.kind,dx:e.dx,dz:e.dz});
  const droppedIron=d.loot.iron||0;
  assert.equal(droppedIron,e.id%3===0?0:1,'base crawler loot');
  at(g,d.x,d.z);
  frames(g,2);
  assert.equal(r.drops.length,1,'walking over loot never collects it');
  g.interact();
  assert.equal(g.container.name,'机械蟹残骸');
  const stack=g.pack().items.find(i=>i.k==='stone');
  assert.equal(g.takeLoot({key:g.container.key,rev:0,k:'stone',n:1,x:stack.x,y:stack.y,rot:false,pocket:!!stack.pocket}),1);
  assert.equal(g.find().drop,d,'partially searched corpse remains searchable');
  const dismantling=()=>r.c.fx.filter(f=>f.type==='dismantle');
  assert.equal(dismantling().length,0);
  g.interact();g.placeContents();
  assert.equal(r.drops.length,0);
  assert.equal(dismantling().length,1);
  assert.equal(g.takeLoot({action:'put',key:g.container.key,rev:g.container.rev,k:'stone',n:1,x:0,y:0,rot:false}),1);
  assert.equal(dismantling().length,0,'putting loot back cancels dismantling');
  assert.equal(g.find().drop,d);
  g.placeContents();
  g.container=null;
  frames(g,10);
  assert(dismantling()[0].age>0);
  assert.equal(dismantling()[0].corpse,d.corpse);
  frames(g,45);
  assert.equal(dismantling().length,0);
  assert.equal(r.loot.iron,before+droppedIron);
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
  at(g,snow.exit[0],snow.exit[1]-3);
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
  // Store the trade goods before crafting. A run can yield several two-cell artifacts.
  for(const i of [...s.pack.items])if(ctx.World.sell[i.k])assert(g.bagOp({action:'store',id:i.id}));

  // Only the designated resident supplies the new seeds.
  at(g,0,1);
  assert(g.award(ctx.World.recipes.market));build(g,'market',-2,1);
  assert(g.award({scrap:3}));g.action('sellAll','scrap');
  g.action('buy','sulfurSeed');assert(!s.bag.sulfurSeed);
  g.start({...snow,enemies:[]});
  assert.equal(g.run.candidate,ctx.World.herbalist);
  use(g,'friend');Object.assign(g.ally,{x:snow.exit[0],z:snow.exit[1]});
  use(g,'exit');frames(g,151);
  assert(ctx.World.hasHerbalist(s));
  g.action('buy','sulfurSeed');assert.equal(s.bag.sulfurSeed,3);
  g.select('pick');g.work({x:-2,z:1,y:0,o:g.w.obstacle(-2,1)});
  assert(!g.has('market'));

  // Clear a real plot on the starting island and grow the crop for powder.
  at(g,5,4);
  collect(g,6,4); collect(g,4,5);
  at(g,1,3);
  build(g,'factory',4,4);
  g.action('craft','gun');assert(!s.bag.gun);
  at(g,0,1);
  assert(g.award(ctx.World.recipes.smithy));build(g,'smithy',-2,1);
  assert(g.award(ctx.World.skills.furnace.cost));g.action('learn','furnace');
  g.action('learn','gun');assert(!ctx.World.knows(s,'gun'));
  at(g,1,3);
  const plot=s.plots['4,2'];
  g.select('sulfurSeed');g.work(plot);
  assert.equal(plot.plant,'sulfur');
  g.select('water');g.work(plot);
  const wood=s.bag.wood;
  g.action('sleep');
  assert.equal(s.bag.wood,wood+4);
  assert(plot.water && plot.age>=36);
  g.work(plot);
  assert.equal(s.bag.sulfur,2);assert.equal(s.bag.sulfurSeed,2);
  g.action('learn','powder');g.action('craft','powder');
  g.action('craft','ingot');g.action('learn','ammo');
  assert(ctx.World.knows(s,'ammo'));
  assert(g.award(ctx.World.skills.gun.cost));g.action('learn','gun');g.action('craft','gun');
  assert.equal(s.weapon,'gun');
  g.select('sulfurSeed');g.work(plot);g.select('water');g.work(plot);g.action('sleep');g.work(plot);
  g.action('craft','powder');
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
  assert.equal(h.own.friends[0].skin,0);
  assert(h.bagOp({action:'unload'}),'store crops and crafting materials before the next voyage');
  assert(h.bagOp({action:'change',type:'survey'}),'make room for the second weapon and port loot');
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
  assert(h.bagOp({action:'unload'}),'clear contiguous space for the bow after random finds');
  h.action('craft','bow');assert(!h.own.bag.bow);
  assert(h.award(ctx.World.skills.stoneArrow.cost));h.action('learn','stoneArrow');
  assert(h.award(ctx.World.skills.bow.cost));h.action('learn','bow');h.action('craft','bow');
  assert.equal(h.own.weapon,'bow');
}

// The hidden complex shares one inventory with the surface but keeps its
// combat, loot drops and one-shot machinery on the right floor.
{
  const {g,ctx,notices}=tab(),snow=ctx.Maps[0];
  g.start(snow);
  const surface=g.w, r=g.run, first=use(g,'crate','ammo');
  assert(!r.found);
  const {x,z}=surface.hatch;
  at(g,x,z+2);frames(g,1);
  assert(r.found);
  const drop={x:snow.spawn[0],z:snow.spawn[1],loot:{stone:2}};
  r.drops.push(drop);
  use(g,'hatch');
  assert(r.below && g.w.map===snow.basement && !r.drops.length);
  const lab=g.w, guards=r.c.enemies.length;
  const lock=use(g,'door');
  assert(!lock.open && notices.at(-1)===lock.hint);
  const west=use(g,'console');
  g.interact();
  assert.equal(r.signals,1);
  assert.equal(r.c.enemies.length,guards+west.alarm.length);
  assert(!use(g,'door').open);
  const east=lab.objects.find(o=>o.kind==='console'&&o!==west);
  at(g,east.x,east.z);g.interact();
  assert.equal(r.signals,2);
  assert.equal(r.c.enemies.length,guards+west.alarm.length+east.alarm.length);
  assert(use(g,'door').open);
  const box=use(g,'crate','weatherLog');
  assert.equal(r.loot.weatherLog,1);
  assert(!g.own.bag.weatherLog);
  use(g,'lift');
  assert(!r.below && !r.exiting && g.w===surface && first.used);
  assert.deepEqual([g.p.x,g.p.z],Array.from(snow.returnAt));
  assert.equal(r.drops[0],drop);
  use(g,'hatch');
  assert(g.w===lab && box.used && lock.open && west.used && east.used);
  use(g,'lift');
  use(g,'exit');frames(g,151);
  assert.equal(g.own.bag.weatherLog,1);
  g.start(snow);
  use(g,'radio');assert(g.run.found);
  use(g,'hatch');
  assert(!g.run.signals && !object(g,'door').open);
  g.p.hp=0;frames(g,1);
  assert(g.w.home && !g.run && !g.own.log[0].success);
  assert.equal(g.own.bag.weatherLog,1);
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
  v.own.learned=['vitality','elixir','book','magicBook','fireball','frost'];
  assert(v.award({gun:1}));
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
    build(h,'fenceGate',1,2);
    both(16);
    const gate=object(h,'fenceGate');
    assert.equal(v.find()?.kind,'fenceGate');
    v.useNearby();v.useNearby();flush();both(6);
    assert(gate.open&&object(v,'fenceGate').open,'repeated requests open the gate only once');
    at(h,1,2,h.peer);
    both(12);
    v.useNearby();flush();
    assert(gate.open,'cannot shut the gate on a visitor');
    at(h,1,3,h.peer);
    both(12);
    v.useNearby();flush();both(6);
    assert(!gate.open&&!object(v,'fenceGate').open);
    at(h,0,1,h.peer);
    a.net.receive({type:'use',scene:'home',x:1,z:2,open:true});
    assert(!gate.open,'host checks the actual position of the visitor');
    h.select('pick');h.work({x:1,z:2,y:0,o:gate});h.select(h.own.weapon);
  h.start(a.ctx.Maps[0]);flush();
  assert.equal(v.w.map.id,h.w.map.id);
  assert.equal(h.peer.maxHp,120);
  // Guest placements are validated by the host, not mirrored onto its own bag.
  const guestWood=v.pack().items.find(i=>i.k==='wood');
  v.bagOp({...guestWood,action:'move',x:5,y:4,rot:true});
  flush();both(5);
  assert(v.pack().items.find(i=>i.k==='wood').rot);
  assert(!h.pack().items.find(i=>i.k==='wood').rot);
  assert(a.ctx.Inventory.valid(h.coop.cargo,h.coop.bag));
  v.bagOp({...guestWood,action:'move',x:6,y:4,rot:true,n:999});
  flush();both(5);
  assert(a.ctx.Inventory.valid(h.coop.cargo,h.coop.bag));
  // A shared reward must fit both bags. Fill the guest's remaining cells
  // with non-stackable passes, then use the normal interaction to retry.
  const original=h.coop.cargo;
  const full=a.ctx.Inventory.insert(original,{pass:42-a.ctx.Inventory.cells(original)});
  assert(full.pack);
  h.coop.cargo=full.pack;
  const crate=object(h,'crate','ammo'),where={...h.p};
  const originalLoot=crate.loot;crate.loot={core:1};
  at(h,crate.x,crate.z);h.interact();
  const take={key:h.container.key,rev:0,k:'core',n:1,x:2,y:3,rot:false};
  assert(!h.takeLoot(take));
  assert(!crate.used&&!h.run.loot.core);
  h.coop.cargo=original;
  const peerStart={...h.peer};at(h,crate.x,crate.z,h.peer);
  v.interact();flush();assert.equal(v.container.goods.core,1);
  assert.equal(h.takeLoot(take),1);
  v.takeLoot(take);flush();
  assert.equal(v.container.goods.core,undefined);
  assert.equal(v.run.loot.core,1,'a concurrent drag cannot duplicate the last item');
  // Shared loot is removed from both packs. A guest's personal deposit must
  // stay a single copy, even if the panel closes before the reply arrives.
  const transfer=(action,i,n,x,y)=>v.takeLoot({action,id:i.id,k:i.k,n,x,y,rot:false,key:v.container.key,rev:v.container.rev});
  transfer('put',v.pack().items.find(i=>i.k==='core'),1,0,0);flush();
  for(const player of [h,v]){
    assert(!player.run.loot.core);assert(!player.pack().items.some(i=>i.k==='core'))
  }
  v.takeLoot({action:'take',quick:true,k:'core',id:v.container.grid.items[0].id,n:1,
    key:v.container.key,rev:v.container.rev});flush();
  assert.equal(v.run.loot.core,1);
  const woodCount=v.own.bag.wood,hostWood=h.own.bag.wood;
  transfer('put',guestWood,3,0,1);
  v.container=null;v.send('closeBox');flush();
  assert(!v.container);assert.equal(v.own.bag.wood,woodCount-3);
  assert.equal(h.own.bag.wood,hostWood);assert.equal(h.container.goods.wood,3);
  v.interact();flush();
  transfer('take',v.container.grid.items[0],3,5,4);flush();
  assert.equal(v.own.bag.wood,woodCount);
  assert.equal(h.own.bag.wood,hostWood);assert(!v.run.loot.wood);
  assert(a.ctx.Inventory.valid(h.coop.pack,h.coop.bag));
  assert(b.ctx.Inventory.valid(v.own.pack,v.own.bag));
  Object.assign(h.peer,peerStart);
  assert(crate.used&&h.run.loot.core===1);
  assert.equal(a.ctx.Inventory.totals(h.coop.cargo).core,1);
  crate.loot=originalLoot;Object.assign(h.p,where);
  // An isolated press between network frames must survive the release.
  both(1,{tap:true,aim:{x:h.peer.x,z:h.peer.z-5}});
  both(12);
  assert.equal(h.coop.bag.ammo,v.own.bag.ammo);
  assert(h.run.c.shots.some(s=>s.slot===1&&s.dz<-.99));
  both(24);
  const [sx,sz]=h.w.map.spawn;
  at(h,sx,sz-1,h.peer);
  const enemy=a.ctx.Combat.spawn(h.run.c,sx,sz-5);
  both(37,{attack:true,aim:{x:sx,z:sz-5}});
  assert.equal(enemy.hp,0);
  const iron=enemy.id%3===0?0:1;
  assert.equal(h.run.drops[0].loot.iron||0,iron,'ranged attacks yield base loot');
  at(h,enemy.x,enemy.z,h.peer);
  both(6);assert(!v.run.loot.iron);
  assert.deepEqual({...v.run.drops[0].corpse},{kind:enemy.kind,dx:enemy.dx,dz:enemy.dz});
  v.interact();flush();v.placeContents(flush);both(6);
  assert.equal(v.run.drops.length,0);
  const shards=()=>v.run.c.fx.find(f=>f.type==='dismantle');
  assert.equal(shards().age,0,'wait for guest to close the search panel');
  v.container=null;v.send('closeBox');flush();both(8);
  assert(shards().age>0);
  both(50);
  assert(!shards());
  assert.equal(v.run.loot.iron||0,iron);
  const supply=h.w.objects.find(o=>o.kind==='firstaid'&&o.room.name==='白帆湾地面站');
  supply.loot.rapierPlan=1;supply.loot.shellPlan=1;supply.loot.riflePlan=1;
  at(h,supply.x+1,supply.z,h.peer);both(7);
  assert(!h.w.roomAt(h.p.x,h.p.z)&&v.w.roomAt(v.p.x,v.p.z));
  v.interact();flush();both(7);
  assert(!supply.used&&!v.run.loot.med);
  v.placeContents(flush);both(7);
  assert(supply.used&&v.w.objects[h.w.objects.indexOf(supply)].used);
  assert.equal(v.run.loot.med,supply.loot.med);
  v.interact();flush();both(7);
  assert.equal(h.run.loot.med,supply.loot.med);
  const tradeKey=Object.keys(supply.loot).find(k=>a.ctx.World.sell[k]);
  assert(tradeKey);
  const npc=object(h,'npc');
  at(h,npc.x,npc.z,h.peer);
  v.interact();flush();v.placeContents(flush);
  assert.equal(h.run.loot.brassKey,1);
  use(h,'door');use(h,'crate','blueprint');
  use(h,'hatch');
  assert(!h.run.below,'cannot abandon a teammate on the surface');
  const hatch=h.w.hatch;
  at(h,hatch.x,hatch.z+1,h.peer);both(6);
  v.interact();flush();both(6);
  assert(v.run.below && v.w.map.id===h.w.map.id && h.run.below);
  assert.equal(v.run.loot.blueprint,1);
  use(h,'console');both(6);
  assert.equal(v.run.signals,1);
  assert(object(v,'console').used);
  at(h,...h.w.map.exit,h.peer);
  use(h,'lift');both(6);
  assert(!v.run.below && v.w.map.id===h.w.map.id && object(v,'door').open);
  at(h,...h.w.map.spawn);
  at(h,sx,sz-1,h.peer);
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
  assert.equal(h.peer.hp,90);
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
    assert(s.bag[tradeKey]>=supply.loot[tradeKey]);
    assert(s.blueprints.includes('blueprint'));
    assert(s.bag.rapierPlan>=1&&side.ctx.World.visibleSkill(s,'rapier'));
    assert(s.bag.shellPlan>=1&&side.ctx.World.visibleSkill(s,'shell'));
    assert(s.bag.riflePlan>=1&&side.ctx.World.visibleSkill(s,'rifle'));
    assert(!side.ctx.World.knows(s,'rifle'));
    assert(!side.ctx.World.visibleSkill(s,'shotgun'));
  }
  h.bagOp({action:'store',id:h.own.pack.items.find(i=>i.k==='pass').id}); // Only the guest carries a pass on the next visit.
  h.start(a.ctx.Maps[1]);flush();
  assert(use(h,'door').open,'the party can use a guest key');
  use(h,'crate','ammo');
  const previous=h.own.bag.ammo;
  h.p.hp=h.peer.hp=0;
  both(2);
  assert(!h.run && !v.run && !h.own.log[0].success && !v.own.log[0].success);
  assert.equal(h.own.bag.ammo,previous);
  assert.equal(v.own.returned,1);

  const first=a.ctx.Skins.builtins.length;
  h.own.custom.push({...a.ctx.Skins.builtins[0],name:'海星'},{...a.ctx.Skins.builtins[2],name:'小潮'});
  h.own.friends.push({skin:first+1,job:'stone'});
  h.action('skin',first);flush();
  h.action('deleteSkin',first);flush();both(2);
  assert.equal(v.peerSkin.name,a.ctx.Skins.builtins[0].name);
  assert.equal(v.skin(v.locals[1].skin).name,'小潮');
  h.action('deleteSkin',first);flush();both(2);
  assert.equal(v.skin(v.locals[1].skin).name,'小潮');
  assert.equal(v.s.friends[1].job,'stone');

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
// The host owns spell costs and potion consumption even when a guest changes spells mid-run.
{
  const a=tab(),b=tab(),h=a.g,v=b.g;
  v.own.learned=['book','magicBook','castingUnit','staff','fireball','frost'];v.own.spell='fireball';
  assert(v.bagOp({action:'store',id:v.pack().items.find(i=>i.k==='sword').id}));
  assert(v.award({magicBook:1,staff:1,elixir:1,manaPotion:1}));
  v.action('equip','staff');
  const host=a.ctx.Coop(h),guest=b.ctx.Coop(v);
  for(const [player,role] of [[a,'host'],[b,'guest']])
    player.net.state({room:{role,peer:{name:'mage'}},visits:[],requests:[]});
  function flush(){
    while(a.wire.length||b.wire.length){
      while(a.wire.length)b.net.receive(JSON.parse(a.wire.shift()));
      while(b.wire.length)a.net.receive(JSON.parse(b.wire.shift()));
    }
  }
  flush();h.start(a.ctx.Maps[0]);flush();
  v.bagOp({action:'spell',k:'lightning'});flush();
  assert.equal(h.coop.spell,'fireball');
  v.bagOp({action:'spell',k:'fireball',tool:'magicBook'});
  v.bagOp({action:'spell',k:'frost'});
  h.peer.hp=10;
  v.bagOp({action:'drink',id:v.pack().items.find(i=>i.k==='elixir').id});
  guest(.06,{attack:true});flush();
  h.tick(.01,{});host(.06,{});flush();
  assert.equal(h.peer.hp,90);assert.equal(h.peer.energy,100);assert.equal(h.peer.mana,82);
  assert(h.run.c.shots.some(s=>s.kind==='frost'&&s.slot===1));
  assert.equal(v.own.bookSpell,'fireball');assert.equal(h.coop.bookSpell,'fireball');
  assert.equal(v.own.spell,'frost');assert.equal(v.own.bag.elixir,0);
  v.bagOp({action:'drink',id:v.pack().items.find(i=>i.k==='manaPotion').id});flush();
  assert.equal(h.peer.mana,100);assert.equal(h.coop.bag.manaPotion,0);
  h.finish(false,'test');flush();
  assert.equal(v.own.weapon,'staff');assert.equal(v.own.bag.elixir,0);assert.equal(v.own.bag.manaPotion,0);
  assert(b.ctx.Inventory.valid(v.own.pack,v.own.bag));
  h.start(a.ctx.Maps[0]);flush();
  v.bagOp({action:'equip',k:'magicBook'});flush();
  guest(.06,{attack:true});flush();
  h.tick(.01,{});host(.06,{});flush();
  assert(h.run.c.shots.some(s=>s.kind==='fireball'&&s.slot===1));
  const chest=object(h,'crate');
  chest.loot={castingCore:1,slimeScroll:1,longbowPlan:1};
  use(h,'crate');flush();
  assert(!b.ctx.World.visibleSkill(v.own,'slime'));
  h.finish(true,'test');flush();
  for(const side of [a,b]){
    assert.equal(side.g.own.bag.castingCore,1);
    assert(side.ctx.World.visibleSkill(side.g.own,'slime'));
    assert(side.ctx.World.visibleSkill(side.g.own,'longbow'));
    assert(!side.ctx.World.visibleSkill(side.g.own,'haste'))
  }
  h.start(a.ctx.Maps[0]);flush();
  v.bagOp({action:'equip',k:'unarmed'});flush();
  guest(.06,{attack:true});flush();
  h.tick(.01,{});host(.06,{});flush();
  assert.equal(h.run.c.hands[1].swing.weapon,'unarmed');
  assert.equal(v.weapon,'unarmed');assert.equal(v.own.weapon,'unarmed');
  h.finish(true,'test');flush();
  assert.equal(v.own.weapon,'unarmed');assert.equal(v.own.storage.sword,1);
  assert(!v.own.bag.sword);
}
console.log('Solo and co-op expedition, rescue, production, extraction and failure passed.');
