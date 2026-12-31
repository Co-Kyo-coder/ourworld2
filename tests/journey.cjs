'use strict';
const wh=require('./warehouse-fixture.cjs');
const {expand}=require('./game-fixture.cjs');
// node tests/journey.cjs
// Use the real maps, simulation and co-op message handlers. Only the renderer,
// sound, storage and wire are substituted. Each browser has its own globals.
const assert = require('node:assert/strict');
const {tab:browser,link}=require('./coop-fixture.cjs');
// Route assertions depend on the space left after optional weapon drops.
const tab=storage=>browser(storage,{seed:20891,rescueRandom:()=>0});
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
const {collectTarget}=require('./loot-actions.cjs');
function use(g,kind,item) {
  const o=object(g,kind,item);
  at(g,o.x,o.z+Number(kind==='door'||kind==='container'&&g.w.solid(o.x,o.z)));
  return collectTarget(g,o,d=>at(g,d.x,d.z),g.placeContents);
}
function collect(g,x,z) {
  const o=g.w.objects.find(o=>o.resource&&o.x===x&&o.z===z);
  assert(o,'missing resource '+[x,z]);
  g.interact(o);g.tick(g.task.duration,{holdWork:true});
  assert(!g.own.objects.includes(o),'resource not harvested');
}
function build(g,kind,x,z) {
  g.tool='hammer';
  g.build=kind;
  g.work({x,z,y:0});
  assert(g.has(kind),'failed to build '+kind);
}

// Every inventory item can leave the pack and return, including a starter
// weapon, a non-stackable key and a rare blueprint. Check both floor types.
for(const raid of [false,true]){
  const {g,ctx}=tab(),I=ctx.Inventory;
  if(raid)g.start(ctx.Maps[0]);
  for(const k of Object.keys(I.spec)){
    g.own.pack=I.empty();g.own.bag={};
    const n=Math.min(3,I.spec[k].max);
    const instance=I.isFish(k)?ctx.Fish.roll(()=>.5,k):k==='dish'?{dish:{recipe:'pudding'}}:0;
    assert(g.award({[k]:n},{},false,instance),k);
    if(raid)g.run.pack=I.copy(g.own.pack);
    const {id}=g.pack().items[0];
    if(ctx.World.weapons.includes(k)){
      assert(g.bagOp({action:'equip',k}));
      if(!raid)assert.equal(g.heldWeapon(),k);
      if(raid&&ctx.World.casters.includes(k)){
        g.tick(1/60,{attack:true});assert.equal(g.weapon,k);
        assert.equal(g.run.c.shots.length,0,'an unstudied focus cannot cast');
        assert.equal(g.p.mana,100);
        assert(!g.bagOp({action:'spell',k:'pulse'}));
        g.tick(1/60,{})
      }
    }
    assert(!g.bagOp({action:'leave',id,k,n:n+1}));
    assert(g.bagOp({action:'leave',id,k,n:1}),k);
    assert.equal(g.own.bag[k],n-1);
    assert.equal(g.own.weapon,ctx.World.throwable(k)&&n>1?k:'unarmed');
    assert.equal(g.groundDrops().length,1);
    const d=g.groundDrops()[0];
    assert(d.manual&&d.loot[k]===1&&d.y===g.p.y);
    assert.equal(g.find().drop,d,k);
    g.useNearby();
    if(I.spec[k].packType){
      assert.equal(g.container.packKey,k);
      assert(g.takeLoot({action:'pickupPack',key:g.container.key,rev:g.container.rev}))
    }else if(raid){
      assert(!g.container);
      assert(!g.run.loot[k])
    }
    assert.equal(g.groundDrops().length,0,k);
    assert.equal(g.own.bag[k],n,k);
    if(I.isFish(k))assert.equal(ctx.Fish.size(g.pack().items[0]),ctx.Fish.size(instance));
    assert(I.valid(g.own.pack,g.own.bag)&&I.valid(g.pack(),g.own.bag),k)
  }
}
{
  const {g,storage}=tab();
  for(const k of ['wood','stone','med','sword']){
    const {id}=g.pack().items.find(i=>i.k===k);
    assert(g.bagOp({action:'leave',id,k,n:1}))
  }
  const h=tab(storage).g,drops=h.groundDrops();
  assert.equal(drops.length,4);
  for(const d of drops){
    assert(Math.hypot(d.x-h.p.x,d.z-h.p.z)>.5);
    for(const other of drops)if(other!==d)assert(Math.hypot(d.x-other.x,d.z-other.z)>.4)
  }
  h.useNearby();assert(h.container.nearby);assert.equal(h.container.grid.items.length,4);
  h.placeContents();assert(!h.container);
  assert.equal(drops.length,0);
  assert.equal(h.own.bag.sword,1)
}

// Looted equipment is usable immediately. Dropping a different player's
// matching gear must leave the finder's weapon and armour equipped.
{
  const {g,ctx}=tab(),I=ctx.Inventory;
  g.peer=g.visitor();
  const pack=I.insert(I.empty(),{gun:1,helmet:1}).pack;
  g.coop={weapon:'unarmed',pack,bag:I.totals(pack),learned:[]};
  g.start(ctx.Maps[0]);
  const chest=object(g,'container');
  chest.loot={gun:1,helmet:1};
  at(g,chest.x,chest.z+1);g.interact();g.placeContents();
  assert(g.bagOp({action:'equip',k:'gun'}));
  assert(g.bagOp({action:'wear',slot:'head',id:g.pack().items.find(i=>i.k==='helmet').id}));
  assert.equal(g.playerGear().head,'helmet');
  g.tick(1/60,{attack:true});
  assert.equal(g.weapon,'gun');assert(g.run.c.shots.length);
  for(const k of ['gun','helmet']){
    assert.equal(I.totals(g.coop.cargo)[k],1);assert(!g.coop.loot[k]);
    const id=g.coop.cargo.items.find(i=>i.k===k).id;
    assert(g.bagOp({action:'leave',id,k,n:1},true));
    assert.equal(g.run.loot[k],1);assert.equal(I.totals(g.pack())[k],1);
    assert(!I.totals(g.coop.cargo)[k])
  }
  assert.equal(g.own.weapon,'gun');assert.equal(g.playerGear().head,'helmet');
  assert(I.valid(g.pack(),{...g.own.bag,...g.run.loot}))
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
// without changing the world, party, combat clock or collected loot.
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
  g.action('candidate',0); // The first character is a valid candidate even though its ID is falsy.
  g.action('equip','sword');
  g.start(snow);
  const ordinary=g.w.objects.find(o=>o.restraint);
  assert.equal(ordinary.characterId,0);
  const r=g.run;
  const first=use(g,'container','ammo');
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
  use(g,'container','blueprint');
  assert.equal(r.loot.pass,1);
  assert(!s.bag.pass && !s.blueprints.length);
  const enemies=r.c.enemies.length, radio=use(g,'radio');
  g.interact();
  assert.equal(r.c.enemies.length,enemies+radio.alarm.length);
  assert.equal(r.loot.core,2);

  at(g,...snow.spawn);
  const e=ctx.Combat.spawn(r.c,g.p.x,g.p.z-1.2);
  // Leave space for the first blow to push the target back inside combo range.
  e.charge={left:1,total:1,distance:1.2};
  frames(g,16,{attack:true});
  assert(e.hp>0&&e.hp<e.maxHp);
  assert.equal(e.maxHp,55);
  for(let i=0;i<65&&e.hp>0;i++)frames(g,1,{attack:true});
  assert.equal(e.hp,0);
  assert.equal(r.drops.length,1);
  const before=r.loot.iron, d=r.drops[0];
  assert(Object.keys(d.loot).some(k=>ctx.World.tradeLoot.includes(k)),'corpse has an extra trade item');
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
  at(g,ordinary.x,ordinary.z);g.interact();
  assert.equal(r.allies[0].characterId,0);
  at(g,snow.exit[0]-8,snow.exit[1]-3,r.allies[0]); // Last stretch of the escort route.
  use(g,'exit');
  assert(!r.exiting,'cannot leave the escort behind');
  frames(g,145);
  assert(ctx.World.dist(g.p,r.allies[0])<1.1);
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
  assert.equal(s.friends[0].id,0);
  assert(!s.queue.includes(0));
  assert(!s.blueprints.includes('blueprint'));
  assert(!g.bagOp({action:'useDiagram',id:s.pack.items.find(i=>i.k==='blueprint').id}));
  assert(ctx.World.buildLock(s,'factory'));
  while(s.level<ctx.World.skills.factory.level){
    assert(g.award(g.expandCost()));expand(g)
  }
  g.action('learn','factory');assert.equal(s.bag.blueprint,0);
  assert(!ctx.World.buildLock(s,'factory'));
  assert.equal(s.bag.pass,1);
  // Store the trade goods before crafting. A run can yield several two-cell artifacts.
  for(const i of [...s.pack.items])if(ctx.World.tradeLoot.includes(i.k))assert(wh.move(g,{id:i.id}));

  // Only the designated resident supplies the new seeds.
  at(g,0,1);
  for(const k of ['market','smithy']){
    assert(g.award(ctx.World.skills[k].cost));g.action('learn',k)
  }
  assert(g.award(ctx.World.recipes.market));build(g,'market',-2,1);
  g.action('worker',0,'trade');
  assert(g.award({scrap:3}));g.action('sellAll','scrap');
  g.action('buy','sulfurSeed');assert(!s.bag.sulfurSeed);
  g.start({...snow,enemies:[]});
  assert.equal(use(g,'friend').characterId,ctx.World.herbalist);
  Object.assign(g.run.allies[0],{x:snow.exit[0],z:snow.exit[1]});
  use(g,'exit');frames(g,151);
  assert(ctx.World.hasHerbalist(s));
  s.marketSeed=0;
  g.action('buy','sulfurSeed');assert(!s.bag.sulfurSeed);
  g.action('worker',0,'idle');
  g.action('worker',s.friends.findIndex(f=>f.id===ctx.World.herbalist),'trade');
  g.action('buy','sulfurSeed');assert.equal(s.bag.sulfurSeed,3);
  g.select('pick');g.work({x:-2,z:1,y:0,o:g.w.obstacle(-2,1)});
  assert(!g.has('market'));

  // Clear a real plot on the starting island and grow the crop for powder.
  at(g,5,4);
  collect(g,6,4); collect(g,4,5);
  at(g,1,3);
  const shelf=wh.building(s);
  shelf.grid=ctx.Inventory.insert(shelf.grid,ctx.World.recipes.factory).pack;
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
  const wood=ctx.World.available(s,'wood');
  g.action('sleep');
  assert.equal(ctx.World.available(s,'wood'),wood,'neither the trader nor an idle resident produces wood');
  assert(plot.water && plot.age===0,'sleep does not skip the growth cycle');
  g.tick(ctx.World.cropTime,{});
  g.work(plot);
  assert.equal(s.bag.sulfur,2);assert.equal(s.bag.sulfurSeed,2);
  g.action('learn','powder');g.action('craft','powder');
  const iron=s.bag.iron;
  g.action('craft','iron');assert.equal(s.bag.iron,iron+1);
  g.action('learn','ammo');
  assert(ctx.World.knows(s,'ammo'));
  assert(g.award(ctx.World.plans.gun));assert(g.award(ctx.World.skills.gun.cost));g.action('learn','gun');g.action('craft','gun');
  assert.equal(s.weapon,'gun');
  g.select('sulfurSeed');g.work(plot);g.select('water');g.work(plot);g.tick(ctx.World.cropTime,{});g.work(plot);
  g.action('craft','powder');
  const ammo=s.bag.ammo;
  g.action('craft','ammo');
  assert.equal(s.bag.ammo,ammo+ctx.World.count.ammo);
  g.action('worker',0,'farm');
  assert.equal(s.friends[0].job,'farm');
  g.select('seed');g.work(plot);
  frames(g,1);
  assert(plot.water,'farm worker waters new crops');

  // Second map accepts a key that came from the first expedition, even
  // after closing the game and restoring a separate browser instance.
  const b=tab(storage), h=b.g;
  assert(h.has('factory'));
  assert.equal(h.own.friends[0].id,0);
  assert(wh.unload(h),'store crops and crafting materials before the next voyage');
  h.own.pack=b.ctx.Inventory.change(h.pack(),'survey').pack;assert(h.own.pack,'make room for the second weapon and port loot');
  h.start(b.ctx.Maps.find(m=>m.id===port.id));
  assert(!h.run.loot.pass);
  assert(use(h,'door').open);
  use(h,'container','lens');
  use(h,'npc');
  use(h,'exit');
  frames(h,151,{attack:true});
  assert(h.w.home && h.own.bag.lens);
  assert.equal(h.own.bag.lens,1);
  assert(!ctx.World.buildingPlans.lens);
  assert.equal(h.own.cleared.length,2);
  at(h,0,-1);
  collect(h,.1,-3.2); collect(h,1,-3);
  at(h,1,1);
  assert(wh.unload(h),'clear contiguous space for the bow after random finds');
  h.action('craft','bow');assert(!h.own.bag.bow);
  assert(h.award(ctx.World.skills.stoneArrow.cost));h.action('learn','stoneArrow');
  assert(h.award(ctx.World.skills.bow.cost));h.action('learn','bow');assert(h.award(ctx.World.plans.bow));h.action('craft','bow');
  assert.equal(h.own.weapon,'bow');
}

// The hidden complex shares one inventory with the surface but keeps its
// combat, loot drops and one-shot machinery on the right floor.
{
  const {g,ctx,notices}=tab(),snow=ctx.Maps[0];
  g.action('equip','sword');
  g.start(snow);
  const surface=g.w, r=g.run, first=use(g,'container','ammo');
  assert(!r.found);
  const {x,z}=surface.hatch;
  at(g,x,z+2);frames(g,1);
  assert(r.found);
  const drop={x:snow.spawn[0],z:snow.spawn[1],loot:{stone:2}};
  r.drops.push(drop);
  use(g,'hatch');
  assert(r.below && g.w.map===snow.basement && !r.drops.length);
  const lab=g.w, guards=r.c.enemies.length;
  const eye=ctx.Combat.frostEye(r.c);
  assert(eye && eye.hp===eye.maxHp);
  const lock=use(g,'door');
  assert(!lock.open && notices.at(-1)===lock.hint);
  frames(g,120,{attack:true});
  assert(!eye.alert && !eye.charge && !g.sight().visible(eye),'no combat through the interlock');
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
  const box=use(g,'container','weatherLog');
  assert(!box.searched && !box.used && !r.loot.weatherLog);
  assert.match(notices.at(-1),/霜眼/);
  at(g,eye.x,eye.z+1.4);
  // Replay the original boss encounter independently of how many rolls
  // surface containers consume when the available diagrams change.
  ctx.seed=4220967194;
  // Force one successful boss roll through the actual death, loot and extraction path.
  const monsterDrop=ctx.World.monsterDrop;
  ctx.World.monsterDrop=kind=>{
    const rolls=[.9,.01,0,.9];
    return kind==='frostEye'?monsterDrop(kind,()=>rolls.shift()):monsterDrop(kind)
  };
  const seen=new Set();
  const range=a=>Math.hypot(a.x-g.p.x,a.z-g.p.z);
  for(let i=0;eye.hp>0 && i<4500;i++){
    if(eye.charge)seen.add(eye.charge.skill);
    // Clear the first wave, heal in the opening, then focus the
    // overloaded eye. Save sword durability while closing the distance.
    const adds=r.c.enemies.filter(a=>a.calledBy===eye.id).sort((a,b)=>range(a)-range(b));
    if(!adds.length&&g.p.hp<85)g.heal();
    const target=eye.enraged?eye:adds[0]||eye;
    const x=target.x-g.p.x,z=target.z-g.p.z,q=eye.charge;
    const danger=q&&q.left<.15&&!['overload','reinforce'].includes(q.skill)&&
      (!q.marks||q.marks.some(p=>range(p)<q.radius+.3&&range(p)>=(q.inner||0)));
    const dash=!g.p.dash&&(danger||adds.some(a=>a.charge?.left<.15&&a.charge.skill!=='mine'));
    const move=dash||Math.hypot(x,z)>1.38;
    // Step around the archive cabinet on the way back from a ranged guard.
    const across=target===eye&&g.p.z<4.7?-2:move?x:0;
    frames(g,1,{attack:range(target)<1.8,dash,x:across,z:move?z:0,look:{x,z},aim:{x:target.x,z:target.z}});
    assert(g.run,'timed dodges must still allow a clear with the starter loadout');
  }
  assert.equal(eye.hp,0);
  for(const skill of ['nova','barrage','hail','overload','reinforce'])assert(seen.has(skill),skill);
  const wrecks=r.drops.filter(d=>d.corpse?.kind==='frostEye');
  assert.equal(wrecks.length,1);
  const wreck=wrecks[0];
  assert.equal(wreck.corpse.kind,'frostEye');
  assert.equal(wreck.loot.med,1);
  assert(wreck.loot.magicCrystal && wreck.loot.castingCore && wreck.loot.core);
  at(g,wreck.x,wreck.z);g.interact();
  assert.equal(g.container.name,'霜眼残骸');
  const diagram=g.container.grid.items.find(i=>i.k==='wildCrossbowPlan');
  assert(diagram);
  assert(g.takeLoot({key:g.container.key,rev:g.container.rev,id:diagram.id,k:diagram.k,n:1,quick:true}));
  assert(!ctx.World.visibleSkill(g.own,'wildCrossbow'));
  use(g,'container','weatherLog');
  assert.equal(r.loot.weatherLog,1);
  assert(!g.own.bag.weatherLog);
  use(g,'lift');
  assert(!r.below && !r.exiting && g.w===surface && first.used);
  assert.deepEqual([g.p.x,g.p.z],Array.from(snow.returnAt));
  assert.equal(r.drops[0],drop);
  use(g,'hatch');
  assert(g.w===lab && box.used && lock.open && west.used && east.used);
  assert(!ctx.Combat.frostEye(r.c) && r.drops.includes(wreck),'returning does not respawn the guardian');
  use(g,'lift');
  use(g,'exit');frames(g,151);
  assert.equal(g.own.bag.weatherLog,1);
  assert.equal(g.own.bag.wildCrossbowPlan,1);
  assert(!ctx.World.visibleSkill(g.own,'wildCrossbow'));
  assert(g.bagOp({action:'useDiagram',id:g.pack().items.find(i=>i.k==='wildCrossbowPlan').id}));
  assert(ctx.World.visibleSkill(g.own,'wildCrossbow'));
  g.start(snow);
  use(g,'radio');assert(g.run.found);
  use(g,'hatch');
  assert(!g.run.signals && !object(g,'door').open);
  assert.equal(ctx.Combat.frostEye(g.run.c).hp,eye.maxHp);
  g.p.hp=0;frames(g,1);
  assert(g.w.home && !g.run && !g.own.log[0].success);
  assert(!g.own.bag.weatherLog);assert.equal(g.own.log[0].loot.weatherLog,1);
}

// A failed expedition must not register tech, deposit loot or remove the
// rescue candidate. A dead escort cannot become a resident on success.
{
  const {g,ctx,storage}=tab(), [snow,port]=ctx.Maps;
  g.action('sleep');
  assert.equal(g.own.day,2,'sleeping at dawn advances a day');
  const candidate=g.own.queue[0];
  g.start(snow);
  use(g,'npc');use(g,'door');use(g,'container','blueprint');use(g,'friend');
  g.p.hp=0;
  frames(g,1);
  assert(g.w.home && !g.run && !g.own.log[0].success);
  assert.equal(g.own.pack.type,'none');assert.equal(g.own.pack.items.length,0);
  g.own.pack.type='canvas';
  assert.equal(g.own.queue[0],candidate);
  assert(!tab(storage).g.own.blueprints.length);
  g.start(snow);
  use(g,'npc');use(g,'door');use(g,'container','pass');
  assert.equal(g.run.loot.pass,1);
  use(g,'radio');use(g,'friend');
  g.run.allies[0].hp=0;
  frames(g,1);
  assert.equal(g.run.allies.length,0);
  use(g,'exit');
  frames(g,151);
  assert.equal(g.own.returned,1);
  assert.equal(g.own.friends.length,0);
  assert.equal(g.own.queue[0],candidate);
  assert.equal(g.own.bag.pass,1);
  g.start(port);
  assert(use(g,'door').open,'a recovered pass opens the port even when the escort did not survive');
}

// Only the island owner runs the farm. Visitors see replanted crops without
// spending their own seeds or receiving a second harvest.
{
  const a=tab(),b=tab(),h=a.g,v=b.g;
  const store=wh.building(h.own);
  store.grid=a.ctx.Inventory.insert(store.grid,{wireSeed:1}).pack;
  h.own.friends.push({id:h.own.queue.shift(),job:'farm'});
  const {host,guest,flush}=link(a,b,'farmer');
  const personal=JSON.stringify(v.own);
  for(let i=0;i<3;i++){
    h.tick(.1,{});host(.1,{});flush();
    v.tick(.1,{});guest(.1,{});flush()
  }
  assert.equal(v.s.plots['4,1'].plant,'softWire');assert(v.s.plots['4,1'].water);
  assert.equal(v.s.plots['2,1'].age,h.s.plots['2,1'].age);
  assert.equal(h.own.crops,2);assert.equal(wh.count(h.own,'turnip'),4);
  assert.equal(wh.count(h.own,'wireSeed'),0);
  const walker=v.locals[0],before={x:walker.x,z:walker.z};
  h.share();flush();v.tick(.05,{});
  assert.equal(v.locals[0],walker,'an island update keeps the visiting client’s resident in place');
  assert(b.ctx.World.dist(walker,before)<=.0561);
  assert.equal(JSON.stringify(v.own),personal);
}

// The forge reflects the island owner's research, both on arrival and when
// the owner upgrades it during a visit. No skill transfers to the visitor.
{
  const a=tab(),h=a.g;
  h.s.minute=0;
  h.action('learn','smithy');
  assert(h.award(a.ctx.World.recipes.smithy));
  build(h,'smithy',-2,1);
  const cost=a.ctx.World.skills.furnace.cost;
  assert(h.award(cost));
  for(const upgraded of [false,true]){
    const b=tab(),v=b.g;
    v.own.learned=['stoneArrow'];
    const {host,flush}=link(a,b,'smith',{guestFirst:true,singleRound:true});
    assert(v.guest && v.s!==v.own && object(v,'smithy'));
    assert.equal(b.ctx.World.knows(v.s,'furnace'),upgraded);
    assert.equal(v.sight().at(-2,1)===1,upgraded);
    assert.deepEqual(v.own.learned,['stoneArrow']);
    if(!upgraded){
      const before={...h.own.bag};
      h.action('learn','furnace');
      assert(a.ctx.World.knows(h.s,'furnace'));
      for(const [k,n] of Object.entries(cost))assert.equal(h.own.bag[k],before[k]-n);
      host(.06,{});flush();
      assert(b.ctx.World.knows(v.s,'furnace'),'upgrade reaches the current visitor');
      assert.equal(h.sight().at(-2,1),1);
      assert.equal(v.sight().at(-2,1),1,'light follows the upgrade without rebuilding the island');
      assert.deepEqual(v.own.learned,['stoneArrow']);
      assert(h.planCraft('charcoal',2));flush();
      assert.equal(v.s.crafting.smithy.end,h.own.orders[0].end);
      assert.equal(v.s.crafting.smithy.duration,2700);
      assert(!v.s.orders&&!v.own.orders.length,'visitors see the marker without receiving the queue');
      assert(h.resolveOrder(h.own.orders[0],true));flush();
      assert(!v.s.crafting.smithy)
    }
    for(const side of [b,a])side.net.state({room:null,visits:[],requests:[]});
    assert.equal(v.s,v.own);
    assert.deepEqual(v.own.learned,['stoneArrow']);
  }
}

// Both see the same harvested node and drops. Only the collector picks them up.
{
  const a=tab(),b=tab(),h=a.g,v=b.g;
  assert(v.award({collector:1}));
  assert(v.award({hasteScroll:1}));
  assert(v.bagOp({action:'useDiagram',id:v.pack().items.find(i=>i.k==='hasteScroll').id}));
  const {host,guest,flush}=link(a,b,'miner');
  h.start(a.ctx.Maps[1]);flush();
  assert(h.coop.learned.includes('haste')&&!h.coop.learned.includes('magicBook'));
  h.s.minute=601; // Port fog gives way to rain.
  const beforeHost={...h.own.bag},wood=v.own.bag.wood;
  for(const [kind,key,count] of [['apple','wood',4],['pine','wood',5],['rock','stone',4],['ore','ironOre',4],['bush','bushSeed',1]]){
    const node=h.w.objects.find(o=>{
      if(o.kind!==kind||h.w.floor(o.x,o.z+1)!==o.y)return false;
      at(h,o.x,o.z+1,h.peer);
      return h.find(h.peer)===o
    });
    assert(node,kind);
    at(h,node.x,node.z+1);
    assert.notEqual(h.find(),node);
    const index=h.w.objects.indexOf(node);
    assert(h.w.solid(node.x,node.z));
    const before=h.coop.cargo.items.find(i=>i.k==='collector').durability;
    v.useNearby();flush();
    const ticks=Math.round(h.peer.gather.duration*30);
    frames(h,ticks);host(.1,{});flush();
    assert(!node.gone&&!v.container&&h.peer.gather.progress>.49);
    assert.equal(h.coop.cargo.items.find(i=>i.k==='collector').durability,before);
    frames(h,ticks);host(.1,{});flush();
    assert.equal(v.own.pack.items.find(i=>i.k==='collector').durability,before-1);
    assert(node.gone&&v.w.objects[index].gone);
    assert(!h.w.solid(node.x,node.z)&&!v.w.solid(node.x,node.z));
    assert(!h.container&&!v.container);
    assert.equal(h.run.drops[0].loot[key],count);
    assert.equal(v.run.drops[0].loot[key],count);
    if(kind==='apple'){
      assert.equal(h.run.drops[0].loot.appleFruit,2);
      assert.equal(v.run.drops[0].loot.appleFruit,2)
    }
    guest(.1,{});flush();
    assert(v.find().nearby);
    v.useNearby();flush();
    assert(v.container.nearby);
    assert.equal(v.container.goods[key],count);
    const weather=a.ctx.World.weather(h.s,h.w.map);
    assert(weather.rain>0&&weather.fog>0);
    assert.equal(weather.visibility,b.ctx.World.weather(v.s,v.w.map).visibility);
    v.placeContents(flush);
    v.container=null;v.send('closeBox');flush();
    assert.equal(h.run.drops.length,0);
    assert(!h.w.map.objects[index].gone)
  }
  assert.deepEqual({...h.run.loot},{});
  assert.deepEqual({...h.coop.loot},{...v.run.loot});
  h.finish(true,'test');flush();
  assert.deepEqual({...h.own.bag},beforeHost);
  assert.equal(v.own.bag.wood,wood+9);
  assert.equal(v.own.bag.turnip,1);
  assert.equal(v.own.bag.appleFruit,2);
  assert.equal(v.own.bag.ironOre,5);
  for(const seed of ['pineSeed','appleSeed','bushSeed'])assert.equal(v.own.bag[seed],1);
  assert.equal(v.own.bag.collector,1);
  assert.equal(v.own.pack.items.find(i=>i.k==='collector').durability,25);
  assert(!h.own.bag.collector)
}

// Host and guest exchange serialized actions and snapshots through the
// actual Coop code. The transport itself has separate HTTP tests.
{
  const a=tab(), b=tab(), h=a.g, v=b.g;
  // Keep cargo checks independent of random oversized bonus weapons.
  function baseCrate(item){
    const chest=object(h,'container',item);
    chest.loot={...h.w.map.objects.find(o=>o.kind==='container'&&o.x===chest.x&&o.z===chest.z).loot};
    return chest
  }
  v.own.learned=['vitality','elixir','book','magicBook','fireball','frost'];
  assert(v.award({gun:1}));
  v.action('equip','gun');
  const {host:ah,guest:bv,flush}=link(a,b,'mate');
  function both(n,remote={}) {
    for(let i=0;i<n;i++){
      const input={...remote};
      v.tick(1/60,input);bv(1/60,input);flush();
      h.tick(1/60,{});ah(1/60,{});flush();
    }
  }
  assert(v.guest && h.coop.weapon==='gun');
  h.action('equip','sword');
  assert(h.award({helmet:1}));
  const helmet=h.pack().items.find(i=>i.k==='helmet');
  h.bagOp({action:'wear',slot:'head',id:helmet.id});
  const leaveWood=g=>g.bagOp({action:'leave',k:'wood',id:g.pack().items.find(i=>i.k==='wood').id,n:2});
  assert(!leaveWood(v),'visitors cannot leave their belongings on the host island');
  assert(leaveWood(h));both(5);
  assert.equal(h.heldWeapon(true),'gun');assert.equal(v.heldWeapon(true),'sword');
  assert.equal(v.playerGear(true).head,'helmet');
  assert.equal(v.playerGear(true).back,h.pack().type);assert.equal(h.playerGear(true).back,v.pack().type);
  assert.equal(v.groundDrops()[0].loot.wood,2);
  v.useNearby();flush();assert.equal(h.groundDrops().length,1);
  h.useNearby();both(5);assert.equal(v.groundDrops().length,0);
  h.select('pick');both(4);assert.equal(v.heldWeapon(true),null);
  h.bagOp({action:'wear',slot:'head'});
  wh.move(h,{id:h.pack().items.find(i=>i.k==='helmet').id});
  h.action('equip','unarmed');
    h.own.learned.push('fenceGate');build(h,'fenceGate',1,2);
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
  // Both players can see the same physical bag. The first pickup closes it
  // on both ends, and a repeat sent before the next frame cannot duplicate it.
  const startPosition={...h.p};
  v.bagOp({action:'wear',slot:'back'});flush();
  assert.equal(v.pack().type,'none');assert(!v.own.bag.gun);
  const down=h.groundDrops()[0];
  assert.equal(down.packKey,'canvasPack');
  at(h,down.x,down.z);h.useNearby();v.useNearby();flush();
  assert.equal(v.container.key,h.container.key);assert.equal(v.container.goods.gun,1);
  const pickup={action:'wearPack',key:v.container.key,rev:v.container.rev};
  v.takeLoot(pickup);v.takeLoot(pickup);flush();
  assert(!h.container&&!v.container);
  assert(!h.takeLoot(pickup));assert.equal(h.groundDrops().length,0);
  assert.equal(v.pack().type,'canvas');assert.equal(v.own.bag.gun,1);
  assert(!h.own.bag.gun&&!h.run.loot.gun);
  assert(a.ctx.Inventory.valid(h.coop.cargo,h.coop.bag));
  Object.assign(h.p,startPosition);
  v.bagOp({action:'equip',k:'gun'});flush();
  // A guest's own weapon can be dropped, retrieved and re-equipped with
  // one copy total. Both the active cargo and persistent bag must agree.
  const guestGun=v.pack().items.find(i=>i.k==='gun');
  v.bagOp({action:'leave',k:'gun',id:guestGun.id,n:1});flush();both(5);
  assert.equal(v.own.weapon,'unarmed');assert(!v.own.bag.gun);
  assert.equal(v.groundDrops()[0].loot.gun,1);
  v.useNearby();flush();assert(!v.container);
  v.container=null;v.send('closeBox');flush();both(5);
  assert.equal(v.own.bag.gun,1);assert(!h.run.loot.gun&&!h.own.bag.gun);
  v.bagOp({action:'equip',k:'gun'});flush();both(5);
  assert.equal(h.coop.weapon,'gun');assert.equal(v.own.weapon,'gun');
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
  // The guest's full pack must not prevent the host taking a find.
  const original=h.coop.cargo;
  const full=a.ctx.Inventory.insert(original,{pass:42-a.ctx.Inventory.cells(original)});
  assert(full.pack);
  const crate=object(h,'container','ammo'),where={...h.p};
  const originalLoot=crate.loot;crate.loot={core:1};
  at(h,crate.x,crate.z+1);h.interact();
  const take={key:h.container.key,rev:0,k:'core',n:1,x:2,y:3,rot:false};
  const peerStart={...h.peer};at(h,crate.x,crate.z+1,h.peer);
  v.interact();flush();assert.equal(v.container.goods.core,1);
  h.coop.cargo=full.pack;
  assert.equal(h.takeLoot(take),1);
  assert(crate.used&&h.run.loot.core===1);
  assert.equal(h.coop.cargo,full.pack);
  h.coop.cargo=original;
  v.takeLoot(take);flush();
  assert.equal(v.container.goods.core,undefined);
  assert(!v.run.loot.core&&!h.coop.loot.core,'a concurrent drag cannot duplicate the last item');
  // A find can change hands through the crate. A guest's personal deposit
  // stays a single copy even if the panel closes before the reply arrives.
  const transfer=(action,i,n,x,y)=>v.takeLoot({action,id:i.id,k:i.k,n,x,y,rot:false,key:v.container.key,rev:v.container.rev});
  const core=h.pack().items.find(i=>i.k==='core');
  assert(h.takeLoot({action:'put',id:core.id,k:'core',n:1,x:0,y:0,rot:false,key:h.container.key,rev:h.container.rev}));flush();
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
  assert(crate.used&&!h.run.loot.core);
  assert.equal(h.coop.loot.core,1);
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
  const guestSounds=[],play=b.ctx.Sound.play;
  b.ctx.Sound.play=id=>guestSounds.push(id);
  const enemy=a.ctx.Combat.spawn(h.run.c,sx,sz-5);
  for(let i=0;i<75&&enemy.hp>0;i++)both(1,{attack:true,aim:{x:sx,z:sz-5}});
  assert.equal(enemy.hp,0);
  const iron=enemy.id%3===0?0:1;
  const wreckMeds=enemy.id%3===0?1:0;
  assert.equal(h.run.drops[0].loot.med||0,wreckMeds);
  assert.equal(h.run.drops[0].loot.iron||0,iron,'ranged attacks yield base loot');
  at(h,enemy.x,enemy.z,h.peer);
  both(6);assert(!v.run.loot.iron);
  b.ctx.Sound.play=play;
  assert.deepEqual(guestSounds.filter(s=>s.endsWith('Hit')),['rangedHit','rangedHit','rangedHit','killHit'],
    'the guest hears each hit and the final blow only once across repeated snapshots');
  assert.equal(v.run.drops[0].target,enemy.id);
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
  assert(!supply.used);
  assert.equal(v.run.loot.med||0,wreckMeds,'opening the supply does not add medicine');
  v.placeContents(flush);both(7);
  assert(supply.used&&v.w.objects[h.w.objects.indexOf(supply)].used);
  assert.equal(v.run.loot.med,wreckMeds+supply.loot.med);
  v.interact();flush();both(7);
  assert(!h.run.loot.med);
  assert.equal(h.coop.loot.med,wreckMeds+supply.loot.med);
  const material=Object.keys(supply.loot).find(k=>a.ctx.Inventory.spec[k].tags.includes('医疗材料'));
  assert(material);
  const npc=object(h,'npc');
  at(h,npc.x,npc.z,h.peer);
  v.interact();flush();assert(v.talk&&!npc.used);
  v.endTalk(false);flush();assert(!npc.used);
  v.interact();flush();v.endTalk(true);flush();
  assert(npc.used&&!npc.grid&&!h.run.loot.brassKey);
  const gifts=h.run.drops.filter(d=>d.gift);
  assert.equal(gifts.length,2);
  for(const d of gifts){
    if(!h.run.drops.includes(d))continue;
    at(h,d.x,d.z,h.peer);v.interact();flush();
    if(v.container?.nearby)v.placeContents(flush)
  }
  assert.equal(v.run.loot.brassKey,1);
  assert(!h.run.loot.brassKey);assert.equal(h.coop.loot.brassKey,1);
  assert(use(h,'door').open,'the guest can provide a key found during this trip');
  const plans=baseCrate('blueprint');
  for(const p of [h.p,h.peer])at(h,plans.x,plans.z+1,p);
  h.interact();v.interact();flush();
  const pass=v.container.grid.items.find(i=>i.k==='pass');
  v.takeLoot({...pass,quick:true,key:v.container.key,rev:v.container.rev});flush();
  h.placeContents();flush();
  assert.equal(v.run.loot.pass,1);assert(!h.run.loot.pass);
  use(h,'hatch');
  assert(!h.run.below,'cannot abandon a teammate on the surface');
  const hatch=h.w.hatch;
  at(h,hatch.x,hatch.z+1,h.peer);both(6);
  v.interact();flush();both(6);
  assert(v.run.below && v.w.map.id===h.w.map.id && h.run.below);
  assert(!v.run.loot.blueprint);assert.equal(h.run.loot.blueprint,1);
  use(h,'console');both(6);
  assert.equal(v.run.signals,1);
  assert(object(v,'console').used);
  const east=h.w.objects.find(o=>o.kind==='console'&&!o.used);
  at(h,east.x,east.z);h.interact();
  use(h,'door');
  const vault=object(h,'container','weatherLog'),boss=a.ctx.Combat.frostEye(h.run.c);
  at(h,vault.x,vault.z+1,h.peer);both(8);
  v.interact();flush();
  assert(!vault.searched && !v.container && !v.run.loot.weatherLog);
  assert.match(b.notices.at(-1),/霜眼/);
  boss.hp=boss.maxHp/2;both(9);
  const replica=b.ctx.Combat.frostEye(v.run.c);
  assert.equal(replica.hp,boss.hp);
  assert(replica.enraged && replica.charge.skill==='overload');
  boss.hp=1;both(24,{attack:true,aim:{x:boss.x,z:boss.z}});
  assert(!a.ctx.Combat.frostEye(h.run.c) && !b.ctx.Combat.frostEye(v.run.c));
  for(const player of [h,v])assert.equal(player.run.drops.filter(d=>d.corpse.kind==='frostEye').length,1);
  v.interact();flush();
  assert.equal(v.container.goods.weatherLog,1);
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
  v.heal();flush();both(60);
  assert.equal(h.peer.hp,60);
  both(255);
  assert.equal(h.peer.hp,120);assert.equal(v.p.hp,120);
  assert.equal(v.own.bag.med,meds);assert.equal(v.salveItem().durability,25);
  assert.equal(object(h,'friend').x,object(v,'friend').x);
  assert.equal(object(h,'friend').z,object(v,'friend').z);
  use(h,'friend');
  at(h,h.w.map.exit[0]-8,h.w.map.exit[1]-3,h.run.allies[0]);
  use(h,'exit');
  assert(!h.run.exiting);
  both(140);
  h.interact();
  assert(!h.run.exiting,'both players must be in the extraction zone');
  at(h,...h.w.map.exit,h.peer);
  v.interact();flush();
  assert(h.run.exiting);
  const finds=[{...h.run.loot},{...v.run.loot}];
  both(155);
  for(const side of [a,b]){
    const s=side.g.own;
    assert(!side.g.run && side.g.w.home);
    assert.equal(s.returned,1);
    assert.equal(s.friends.length,1);
    assert.deepEqual({...s.log[0].loot},finds[Number(side===b)]);
    assert.equal(s.bag.blueprint||0,Number(side===a));
    if(side===b)assert(s.bag[material]>=supply.loot[material]);
    assert(!s.blueprints.includes('blueprint'));
    for(const k of ['rapier','shell','rifle']){
      assert.equal(s.bag[k+'Plan']||0,Number(side===b));assert(!s.blueprints.includes(k+'Plan'));
      assert(!side.ctx.World.visibleSkill(s,k),'diagram waits for use')
    }
    assert(!side.ctx.World.knows(s,'rifle'));
    assert(!side.ctx.World.visibleSkill(s,'shotgun'));
  }
  assert(!h.own.bag.pass&&v.own.bag.pass===1);
  h.start(a.ctx.Maps[1]);flush();
  assert(use(h,'door').open,'the party can use a guest key');
  baseCrate('ammo');use(h,'container','ammo');
  const previous=h.own.bag.ammo;
  h.p.hp=h.peer.hp=0;
  both(2);
  assert(!h.run && !v.run && !h.own.log[0].success && !v.own.log[0].success);
  assert(!h.own.bag.ammo);assert(h.own.log[0].loot.ammo>=previous);
  h.own.pack.type=v.own.pack.type='canvas';
  assert.equal(v.own.returned,1);

  const C=a.ctx.Characters;
  const free=structuredClone(a.ctx.Skins.builtins[0]);free.name='海星';free.palette.G='#123456';
  const {look}=C.importLook(h,free,false);
  const resident=structuredClone(a.ctx.Skins.builtins[2]);resident.name='小潮';resident.palette.G='#876543';
  const {id}=C.importLook(h,resident,true,resident.name);
  h.own.friends.push({id:h.own.queue.shift(),job:'craft'});
  C.dress(h,0,look);flush();both(2);
  assert.equal(v.peerSkin.name,'海星');
  assert.equal(v.skin(v.locals[1].characterId).name,'小潮');
  C.dress(h,0,'almond');C.removeLook(h,look);flush();both(2);
  assert.equal(v.peerSkin.name,a.ctx.Skins.builtins[0].name);
  assert.equal(v.skin(v.locals[1].characterId).name,'小潮');
  C.dress(h,id,'peach');flush();both(2);
  assert.equal(v.skin(v.locals[1].characterId).name,'桃花雨');
  assert.equal(v.residentName(id),'小潮');
  assert.equal(v.s.friends[1].job,'craft');

  // A disconnected guest gets no expedition loot and returns to their own
  // island. The remaining owner can still use the single-player exit.
  h.start(a.ctx.Maps[0]);flush();
  use(h,'container','ammo');both(8);
  const guestAmmo=v.own.bag.ammo;
  const offline={room:null,visits:[],requests:[]};
  b.net.state(offline);a.net.state(offline);
  assert(!v.guest && !v.run && v.w.home && v.s===v.own);
  assert(!v.own.bag.ammo);assert.equal(v.own.pack.type,'none');
  assert(!h.peer && h.run);
  use(h,'exit');frames(h,151);
  assert.equal(h.own.returned,2);
}
// The host owns spell costs and potion consumption even when a guest changes spells mid-run.
{
  const a=tab(),b=tab(),h=a.g,v=b.g;
  v.own.learned=['book','magicBook','castingUnit','staff','fireball'];v.own.spell='fireball';
  assert(v.award({frostScroll:1}));
  assert(v.bagOp({action:'useDiagram',id:v.pack().items.find(i=>i.k==='frostScroll').id}));
  assert(v.award({riflePlan:1}));
  assert(v.bagOp({action:'useDiagram',id:v.pack().items.find(i=>i.k==='riflePlan').id}));
  assert(wh.move(v,{id:v.pack().items.find(i=>i.k==='sword').id}));
  assert(v.award({magicBook:1,staff:1,elixir:1,manaPotion:1}));
  v.action('equip','staff');
  const {host,guest,flush}=link(a,b,'mage');
  function rest(n){
    for(let i=0;i<n;i++){
      v.tick(1/60,{});guest(1/60,{});flush();
      h.tick(1/60,{});host(1/60,{});flush()
    }
  }
  h.start(a.ctx.Maps[0]);flush();
  v.bagOp({action:'spell',k:'lightning'});flush();
  assert.equal(h.coop.spell,'fireball');
  v.bagOp({action:'spell',k:'fireball',tool:'magicBook'});
  v.bagOp({action:'spell',k:'frost'});
  h.peer.hp=10;
  v.bagOp({action:'drink',id:v.pack().items.find(i=>i.k==='elixir').id});flush();
  assert.equal(h.peer.hp,10);rest(120);assert.equal(h.peer.hp,50);
  rest(120);assert.equal(h.peer.hp,90);
  guest(.06,{attack:true});flush();
  h.tick(.01,{});host(.06,{});flush();
  assert.equal(h.peer.hp,90);assert.equal(h.peer.energy,100);assert.equal(h.peer.mana,82);
  assert(h.run.c.shots.some(s=>s.kind==='frost'&&s.slot===1));
  assert.equal(v.own.bookSpell,'fireball');assert.equal(h.coop.bookSpell,'fireball');
  assert.equal(v.own.spell,'frost');assert.equal(v.own.bag.elixir,0);
  guest(.06,{});flush();
  v.bagOp({action:'drink',id:v.pack().items.find(i=>i.k==='manaPotion').id});flush();
  assert.equal(h.peer.mana,82);assert.equal(h.coop.bag.manaPotion,0);
  rest(185);assert.equal(h.peer.mana,100);assert.equal(v.p.mana,100);
  h.finish(true,'test');flush();
  assert.equal(v.own.weapon,'staff');assert.equal(v.own.bag.elixir??0,0);assert.equal(v.own.bag.manaPotion??0,0);
  assert(b.ctx.Inventory.valid(v.own.pack,v.own.bag));
  h.start(a.ctx.Maps[0]);flush();
  v.bagOp({action:'equip',k:'magicBook'});flush();
  guest(.06,{attack:true});flush();
  h.tick(.01,{});host(.06,{});flush();
  assert(h.run.c.shots.some(s=>s.kind==='fireball'&&s.slot===1));
  const chest=object(h,'container');
  chest.loot={castingCore:1,slimeScroll:1,longbowPlan:1};
  use(h,'container');flush();
  assert(!b.ctx.World.visibleSkill(v.own,'slime'));
  h.finish(true,'test');flush();
  for(const side of [a,b]){
    assert.equal(side.g.own.bag.castingCore||0,Number(side===a));
    assert(!side.g.own.blueprints.includes('slimeScroll')&&!side.g.own.blueprints.includes('longbowPlan'));
    assert.equal(side.g.own.bag.slimeScroll||0,Number(side===a));
    assert.equal(side.g.own.bag.longbowPlan||0,Number(side===a));
    assert(!side.ctx.World.visibleSkill(side.g.own,'slime'));
    assert(!side.ctx.World.visibleSkill(side.g.own,'longbow'));
    assert(!side.ctx.World.visibleSkill(side.g.own,'haste'))
  }
  h.start(a.ctx.Maps[0]);flush();
  v.bagOp({action:'equip',k:'unarmed'});flush();
  guest(.06,{attack:true});flush();
  h.tick(.01,{});host(.06,{});flush();
  assert.equal(h.run.c.hands[1].swing.weapon,'unarmed');
  assert.equal(v.weapon,'unarmed');assert.equal(v.own.weapon,'unarmed');
  h.finish(true,'test');flush();
  assert.equal(v.own.weapon,'unarmed');assert.equal(wh.count(v.own,'sword'),1);
  assert(!v.own.bag.sword);
}
// A guest can still rescue 芽芽 when the host already has her. Random
// rescues remain in sync but advance each island's own priority list.
{
  const a=tab(),b=tab(),h=a.g,v=b.g,snow=a.ctx.Maps[0];
  h.own.friends.push({id:1,job:'trade'});v.action('priority',3);
  const {host,flush}=link(a,b);
  h.start(snow);flush();
  const random=g=>g.w.objects.find(o=>o.restraint);
  assert.equal(object(h,'friend').characterId,1);assert.equal(object(v,'friend').characterId,1);
  assert.deepEqual({...random(h)},{...random(v)});
  const target=random(h);at(h,target.x,target.z,h.peer);
  v.interact();flush();use(h,'friend');host(.06,{});flush();
  assert(random(v).taken&&object(v,'friend').taken);
  assert.deepEqual(Array.from(v.run.allies,a=>a.characterId),[2,1]);
  h.finish(true,'test');flush();
  assert.deepEqual(Array.from(h.own.friends,f=>f.id),[1,2]);
  assert.equal(h.own.friends[0].job,'trade');assert(!h.own.log[0].herbalist);
  assert.deepEqual(Array.from(v.own.friends,f=>f.id),[1,3]);assert(v.own.log[0].herbalist);
  h.start(snow);flush();
  for(const g of [h,v])assert(!g.w.objects.some(o=>o.keyNpc));
  assert.deepEqual({...random(h)},{...random(v)});
  h.finish(false,'test');flush()
}
console.log('Solo and co-op expedition, rescue, production, extraction and failure passed.');
