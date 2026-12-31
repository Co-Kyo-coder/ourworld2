'use strict';
// Validate the authored routes and replay the same departure in independent sessions.
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
require('./canvas-fixture.cjs')();
const maps=require('./routes-fixture.cjs');
const [snow,port]=maps;
const kinds=m=>new Set(m.enemies.map(e=>e.kind));
assert.deepEqual([...kinds(snow)].filter(k=>kinds(port).has(k)).sort(),['crawler','drone','guard','repair','security']);
// Cap all medicines together when a source is created. Neither the
// original map data nor later deposits into the same container are capped.
const medicines=['med',...World.potions,'traumaKit','stimulant','adrenaline'];
const medicineCount=loot=>medicines.reduce((n,k)=>n+(loot[k]||0),0);
{
  const supplies={herb:5,ammo:20,repairKit:2,flare:2};
  for(const k of medicines){
    const goods={...supplies,[k]:3};
    World.limitMedicineLoot(goods);
    assert.deepEqual(goods,{...supplies,[k]:1})
  }
  const loot={...supplies,elixir:3,med:1,traumaKit:2},map={...snow.basement};
  map.objects=map.objects.map(o=>o.kind==='container'?{...o,loot}:o);
  const box=World.raid(map,false).objects.find(o=>o.kind==='container');
  assert.deepEqual(box.loot,{...supplies,elixir:1});
  World.add(box.loot,{med:2,elixir:4});
  assert.deepEqual(box.loot,{...supplies,elixir:5,med:2});
  assert.deepEqual(loot,{...supplies,elixir:3,med:1,traumaKit:2})
}
for(const m of maps){
  for(const floor of [m,m.basement].filter(Boolean)){
    for(const o of [...floor.objects,...floor.vehicles||[],...floor.events||[]])
      if(o.loot)assert(medicineCount(o.loot)<=1,floor.id+' '+(o.name||o.model))
  }
  const reports=new Set(),templates=JSON.stringify(m);
  for(let i=0;i<120;i++){
    const seed=Math.imul(i+1,0x9e3779b9)>>>0,run=World.voyage(m,seed);
    assert.deepEqual(run,World.voyage(m,seed));
    if(!reports.has(run.report)&&reports.size<12){
      const w=World.raid(run,false);
      for(const point of [run.spawn,run.exit,...run.objects.filter(o=>o.kind==='exit').map(o=>[o.x,o.z])]){
        assert(onShore(run,...point)&&!w.solid(...point),run.id+' coastal access '+point)
      }
      const [a,z,b]=m.crossings.find(([,row])=>row===run.crossing.z);
      for(let i=a;i<=b;i++)assert(!w.solid(i,z),m.id+' crossing '+i+','+z);
      assert(w.rails.some(r=>r.key.startsWith(m===snow?'post:ice:':'post:pontoon:')));
      assert(!run.objects.some(o=>o.kind==='lamp'&&run.grid[o.z][o.x]==='='))
    }
    reports.add(run.report);
    assert.equal(run.objects.filter(o=>o.event==='aid').length,1);
    assert.equal(run.objects.filter(o=>o.event==='alarm').length,1);
    for(const o of run.objects.filter(o=>o.loot)){
      for(const id of Object.keys(o.loot))assert(World.expeditionLoot.has(id),id);
      assert(medicineCount(o.loot)<=1,m.id+' '+o.name+' after event bonuses')
    }
    for(const e of run.enemies)assert(Combat.types[e.kind],e.kind);
    assert(run.enemies.some(e=>e.patrol));
    if(m.stage>1){
      assert.deepEqual(kinds(run),kinds(m),m.id+' must retain the authored roster on every departure');
      assert(run.enemies.some(e=>e.patrol&&Combat.elite(e.kind)),m.id+' missing elite patrol');
      for(const [j,e] of m.enemies.entries())if(Combat.elite(e.kind))
        assert.deepEqual(run.enemies[j],e,m.id+' changed a fixed elite post')
    }
  }
  assert.equal(reports.size,27);
  assert.equal(JSON.stringify(m),templates);
  assert(!/深渊之母|渊母|原海|母源|电台少女|小满/.test(templates));
  const w=World.raid(m);
  assert.equal(w.objects.filter(o=>o.kind==='exit').length,3);
  for(const o of w.objects.filter(o=>o.kind==='stairs')){
    for(const dx of [-1,0,1])assert(!w.solid(o.to[0]+dx,o.to[1]));
    assert(!w.solid(o.to[0],o.to[1]-.7));
  }
}
// Specialty drops share the normal weapon roll without displacing it.
for(const [kind,item,chance,n] of [
  ['repair','bearing',1,1],['security','optic',.35,1],['plow','sealRing',1,2],['carrier','hawser',1,2],
  ['alpha','wolfBell',.5,1],['frostEye','barometer',.3,1],['rockcrab','conch',.14,1],['warden','portLamp',.3,1]
]){
  assert.equal(World.monsterDrop(kind,()=>chance-.001)[item],n);
  if(chance<1)assert(!World.monsterDrop(kind,()=>chance)[item]);
  assert(World.expeditionLoot.has(item)&&Inventory.spec[item]&&World.sell[item]>0);
}
for(const item of Object.keys(World.partSources)){
  assert(Object.values(World.plans).some(plan=>plan[item]),item);
  assert.equal(Inventory.spec[item].group,'material');
}
for(const item of World.collectibles)assert(!Object.values(World.plans).some(plan=>plan[item]));
assert.equal(World.batchCost('fanbow',3).plume,9);
assert.equal(World.batchCost('trident',2).hawser,2);
assert.equal(World.batchCost('trident',2).carapace,4);
assert(!World.batchCost('trident',2,false,false).hawser);
const a=tab(),b=tab(),team=link(a,b);
a.g.start(a.ctx.Maps[1]);team.flush();
assert.equal(a.g.w.map.report,b.g.w.map.report);
assert.equal(JSON.stringify(a.g.w.map.enemies),JSON.stringify(b.g.w.map.enemies));
const fresh=({g,ctx}=tab())=>{g.start({...ctx.Maps[1],enemies:[]});return g};
// Every rear bumper must work from the adjacent lane, in each cardinal
// orientation. Opening it must not disable the solid body or roll extra loot.
{
  const g=fresh(),{w}=g;
  assert.equal(w.vehicles.length,22);
  const template=JSON.stringify(port.vehicles);
  for(const [i,car] of w.vehicles.entries()){
    const {storage:o}=car,{model,heading,loot,w:width,d}=port.vehicles[i];
    const dx=[1,0,-1,0][heading],dz=[0,1,0,-1][heading];
    assert(w.flags.includes(w.objects.indexOf(o)));
    assert(Object.keys(loot).every(k=>World.expeditionLoot.has(k)&&Inventory.spec[k]));
    if(model==='ambulance')assert(loot.med&&loot.herb);
    else if(model==='sedan')assert.match(o.name,/后备箱/);
    else assert(loot.scrap||loot.iron||loot.wire);
    const park=side=>Object.assign(g.p,{x:car.x+side*dx*(width+1)/2,z:car.z+side*dz*(d+1)/2,y:o.y});
    park(1);assert.notEqual(g.find(),o);
    park(-1);assert(!w.solid(g.p.x,g.p.z));assert.equal(g.find(),o);
    g.useNearby();assert.equal(g.container.name,o.name);
    assert.deepEqual({...g.container.goods},loot);assert(o.searched&&!o.used);
    assert(w.solid(car.x,car.z));g.closeSearch();
    const turn=Iso.turn;
    Iso.rotate(-1.2-heading-turn); // look through the open rear doors
    const original=Iso.model(car.key),open=Iso.model(car.key+':searched');
    assert(open.up>0&&!Buffer.from(original.pixels.buffer).equals(Buffer.from(open.pixels.buffer)));
    assert(!Buffer.from(open.pixels.buffer).equals(Buffer.from(Iso.model(car.key+':empty').pixels.buffer)),o.name);
    Iso.rotate(turn-Iso.turn)
  }
  assert.equal(JSON.stringify(port.vehicles),template);
  const broken=w.objects.filter(o=>o.broken);
  assert(broken.length>0&&w.fixtures.some(o=>o.roadside));
  for(const o of broken){
    assert(!w.fixtures.includes(o));
    const t=w.tile(o.x+Number(!o.turn),o.z-o.turn);
    assert(t&&!t.road&&!t.house&&!t.vehicle&&!w.solid(t.x,t.z));
    assert(Iso.model('prop:'+o.broken+':'+o.turn).up>0)
  }
}
{
  const host=tab(),guest=tab(),team=link(host,guest),h=host.g,v=guest.g;
  h.start(host.ctx.Maps[1]);team.flush();h.run.c.enemies=[];
  const {x,z,loot}=h.w.vehicles[0].storage;
  for(const p of [h.p,h.peer])Object.assign(p,{x:x+.49,y:0,z});
  team.host(.1,{});team.flush();h.interact();v.interact();team.flush();
  const take=c=>({...c.grid.items[0],key:c.key,rev:c.rev,quick:true});
  const stale=take(h.container);
  v.takeLoot(take(v.container));team.flush();
  assert(!h.takeLoot(stale));assert.equal(loot.med,1);assert(!h.container.goods.med);
  assert.equal(h.container.grid.items.filter(i=>i.k==='med').length,loot.med-1);
  for(const i of [...h.container.grid.items]){
    assert(h.takeLoot({...i,key:h.container.key,rev:h.container.rev,quick:true}));team.flush()
  }
  team.host(.1,{});team.flush();
  const {med,...rest}=loot;
  assert.deepEqual({...h.run.loot},rest);
  assert.deepEqual({...h.coop.loot},{med});
  assert.deepEqual({...v.run.loot},{med});
  for(const g of [h,v]){
    const {storage:o}=g.w.vehicles[0];
    assert(o.used&&o.searched);assert(!g.container.grid.items.length)
  }
}
function use(g,predicate){
  const obj=g.w.objects.find(predicate);
  assert(obj);
  Object.assign(g.p,{x:obj.x,z:obj.z+Number(obj.kind==='door'||obj.kind==='container'&&g.w.solid(obj.x,obj.z)),y:obj.y});
  assert.equal(g.find(),obj,obj.name);
  g.interact();
  return obj
}
{
  const {g,ctx}=tab();g.start({...ctx.Maps[0],enemies:[]});
  const panel=use(g,o=>o.name==='矿井配电柜');g.closeSearch();assert(!g.run.found);
  assert.equal(panel,g.w.minePower);assert(panel.searched);
  assert.equal(g.run.c.enemies.length,panel.alarm.length);
  for(const [x,z,side] of snow.mine.frames){
    assert(!g.w.solid(x,z));
    for(const s of [-1,1]){
      assert(!g.w.solid(x+(side?0:s),z+(side?s:0)));
      assert(g.w.solid(x+(side?0:2*s),z+(side?2*s:0)))
    }
  }
  use(g,o=>o.name==='旧气象台');assert(g.run.found)
}
const prison=tab(undefined,{seed:20891}),g=fresh(prison);
use(g,o=>o.kind==='hatch');assert(!g.run.below);
// All three companionways share the world coordinates of the saloon.
{
  const host=tab(),{g,ctx}=host,guest=tab(),team=link(host,guest);
  g.start(ctx.Maps[1]);team.flush();g.s.minute=720;
  g.run.c.enemies=[];
  const w=g.w,ship=w.houseAt(126,69),p=g.p,peer=g.peer;
  assert.deepEqual(Array.from(ship.decks),['动力舱','客舱','宴会厅','船长室']);
  assert(!w.objects.some(o=>o.kind==='stairs'));
  for(const [u,s,width,len] of port.liner.gangways)for(let j=0;j<=len;j++){
    for(let i=-(width-1)/2;i<width/2;i++)assert(!w.solid(ship.x+u+i,ship.z+s*(8+j)))
  }
  for(const o of w.objects.filter(o=>o.berth))assert.equal(w.tile(Math.round(o.berth[0]),Math.round(o.berth[1])),undefined);
  Object.assign(p,{x:141.4,z:65.25,y:0});
  Object.assign(peer,{x:109.6,z:65.25,y:0});
  g.run.allies.push({...p,x:142.2},{...p,x:143.2});
  function run(n,x=0,z=0){
    for(let i=0;i<n;i++){
      const actors=[p,peer,...g.run.allies],before=actors.map(a=>[a.x,a.y,a.z]);
      g.tick(1/60,{x,z});
      actors.forEach((a,j)=>{
        const [u,y,v]=before[j];
        assert(Math.hypot(a.x-u,a.y-y,a.z-v)<.14,'jump between decks');
        assert.equal(w.houseAt(a.x,a.z),ship)
      })
    }
  }
  const near=(a,b)=>assert(Math.abs(a-b)<.08,a+' expected '+b);
  g.remote={x:1};run(36,-1);near(p.y,-1.5);near(peer.y,1.5);
  g.remote={};const halfway=p.y;
  run(15);run(12,0,1);assert.equal(p.y,halfway);assert(p.z<66);
  run(12,0,-1);run(9,1);assert(p.y>halfway);
  g.remote={x:1};run(36,-1);g.remote={};run(9,-1);
  assert.equal(p.y,-3);assert.equal(peer.y,3);
  run(160);assert(g.run.allies.every(a=>a.y===-3),'escorts to cabins');
  run(270,-1);assert(p.x<119&&p.x>118);assert.equal(p.y,-6);
  run(180);assert(g.run.allies.every(a=>a.y===-6),'escorts to engines');
  team.host(.07,{});team.flush();team.guest(.07,{});team.flush();
  assert.equal(guest.g.p.y,3);assert.equal(guest.g.peer.y,-6);
  for(const a of [p,peer])assert(w.deckSolid(126,74,a.y));
  run(342,1);run(180);assert.equal(p.y,0);assert.equal(peer.y,3);
  assert(g.run.allies.every(a=>a.y===0),'escorts back to saloon');
  g.remote={x:-1};run(72);g.remote={};assert.equal(peer.y,0);
  const stack=w.objects.filter(o=>o.x===120&&o.z===70&&o.kind==='container');
  assert.equal(stack.length,3);
  for(const o of stack){
    Object.assign(p,{x:120,z:69,y:o.y});assert.equal(g.find(),o);g.interact();assert(g.container);g.closeSearch()
  }
}
use(g,o=>o.grant==='isolation');g.closeSearch();
use(g,o=>o.kind==='hatch');assert(g.run.below);
const warden=Combat.frostEye(g.run.c);assert.equal(warden.kind,'warden');
use(g,o=>o.requires==='clear');assert(!g.run.exiting&&g.run.below);
use(g,o=>o.kind==='console');use(g,o=>o.kind==='console'&&!o.used);
assert.equal(g.run.signals,2);assert(use(g,o=>o.kind==='door').open);
use(g,o=>o.loot?.portLog);assert(!g.container);
Object.assign(g.p,{x:34,z:14,hp:10000,maxHp:10000});
// Reinforcement positions can prevent the close-range steam attack. Keep
// this combat scenario independent of the number of rolls on both floors.
prison.ctx.seed=20891;
const skills=new Set();
for(let i=0;i<1200;i++){
  if(i===580)warden.hp=400;
  g.tick(1/60,{});
  if(warden.charge)skills.add(warden.charge.skill);
}
for(const k of ['hook','slam','reinforce','overheat','steam','dash'])assert(skills.has(k),k);
g.run.c.enemies=[];use(g,o=>o.loot?.portLog);assert(g.container);g.closeSearch();
const lift=use(g,o=>o.requires==='clear');assert(g.run.exiting&&!g.run.below);
assert.equal(g.w.map.id,'tideport');
assert.deepEqual([g.run.exitPoint.x,g.run.exitPoint.z],Array.from(lift.to));
assert(onShore(g.w.map,...lift.to));
for(let i=0;i<155;i++)g.tick(1/60,{});
assert(g.w.home);
// A team must assemble before the emergency lift moves either player.
{
  const a=tab(),b=tab(),team=link(a,b),h=a.g,v=b.g;
  h.start(a.ctx.Maps[1]);team.flush();
  const sync=()=>{team.host(.07,{});team.flush();team.guest(.07,{});team.flush()};
  h.run.c.enemies=[];h.changeFloor(true);h.run.c.enemies=[];sync();
  assert(v.run.below);
  const lift=use(h,o=>o.requires==='clear');assert(h.run.below&&!h.run.exiting);
  Object.assign(h.peer,{x:lift.x,z:lift.z+1});
  h.interact();sync();
  for(const game of [h,v]){
    assert(!game.run.below&&game.run.exiting);
    assert(onShore(game.w.map,game.run.exitPoint.x,game.run.exitPoint.z));
    for(const p of [game.p,game.peer]){
      assert(!game.w.solid(p.x,p.z));assert(World.dist(p,game.run.exitPoint)<=2.4)
    }
  }
}
for(const name of ['东堤维修船','西岸救生艇']){
  const g=fresh();
  if(name==='东堤维修船'){
    use(g,o=>o.name===name);assert(!g.run.exiting);
    use(g,o=>o.grant==='fuel');g.closeSearch()
  }
  use(g,o=>o.name===name);assert(g.run.exiting);
  for(let i=0;i<155;i++)g.tick(1/60,{});
  assert(g.w.home)
}
const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
// Release at full speed on the lake. Drift should be finite and monotone
// with resting feet, and the idle pose should be independent of frame rate.
{
  const {g,ctx}=tab();
  g.start({...ctx.Maps[0],enemies:[]});
  const w=g.w,p=g.p;
  assert.equal(w.tile(101,141).kind,'snow');
  assert(w.solid(111,144)&&w.solid(124,148));
  for(let j=144;j<=155;j++)assert(!w.solid(118,j),'cargo aisle blocked at '+j);
  for(const fps of [30,60,144]){
    Object.assign(p,{x:118,z:155,y:g.w.heightAt(118,155)});
    for(let i=0;i<fps;i++)g.tick(1/fps,{x:1});
    const start=p.x;
    assert(p.moving&&p.skateX>.95);
    for(let i=0;i<fps;i++){
      const last=p.x;
      g.tick(1/fps,{});
      assert(!p.moving&&p.x>=last);
      assert(Math.hypot(p.leanX,p.leanZ)<=1.01)
    }
    assert(p.x>start+.19&&p.x<start+.37);
    assert.deepEqual([p.skateX,p.skateZ,p.leanX,p.leanZ],[0,0,0,0]);
    const rest=p.x;
    for(let i=0;i<fps;i++)g.tick(1/fps,{});
    assert.equal(p.x,rest);
    // A tap from rest should slide along the roll even if the player
    // releases movement and turns to look behind them mid-roll.
    Object.assign(p,{x:118,z:155,energy:60});
    g.tick(1/fps,{x:1,dash:true});
    assert(p.dash>0);
    while(p.dash>0)g.tick(1/fps,{look:{x:-1,z:0}});
    const landing=p.x;
    assert(p.skateX>1&&p.skateZ===0);
    for(let i=0;i<fps;i++){
      const last=p.x;
      g.tick(1/fps,{});
      assert(!p.moving&&p.x>=last)
    }
    assert(p.x>landing+.34&&p.x<landing+.55);
    assert.equal(p.skateX,0);
    Object.assign(p,{x:101,z:141,y:w.heightAt(101,141),energy:60});
    g.tick(1/fps,{x:-1,dash:true});
    while(p.dash>0)g.tick(1/fps,{});
    const snow=p.x;
    g.tick(1/fps,{});
    assert.equal(p.x,snow)
  }
  Object.assign(p,{x:109,z:152});
  for(let i=0;i<50;i++)g.tick(1/60,{x:1});
  assert(p.x>109.24&&p.x<109.33);
  const stopped=p.x;
  for(let i=0;i<70;i++)g.tick(1/60,{});
  assert(p.x>=stopped&&p.x<109.33)
}
for(const [i,map] of maps.entries()){
  const a=tab(undefined,{maps}),b=tab(undefined,{maps});
  for(const {g} of [a,b])require('./route-research.cjs')(g,map);
  const team=link(a,b);
  a.g.start(a.ctx.Maps[i]);team.flush();
  const game=a.g,world=game.w;
  game.run.c.enemies=[];
  game.run.allies.push({...game.p},{...game.p});
  const houses=world.houses.filter(h=>h.floors===2);
  assert.equal(houses.length,map.stage===2?2:map.id==='tideport'?5:4);
  for(const h of houses){
    const {x,z,d}=h,mid=z-d+1.25,top=World.flight.top;
    const chest=world.objects.find(o=>o.kind==='container'&&o.storey===2&&world.houseAt(o.x,o.z)===h);
    assert(chest?.loot);
    assert(!world.objects.some(o=>o.kind==='stairs'&&world.houseAt(o.x,o.z)===h));
    const p=game.p,other=game.peer;
    Object.assign(p,{x:x-2.4,z:mid,y:0,inv:0});
    Object.assign(other,{x,z:z+2,y:0});
    Object.assign(game.run.allies[0],{x:x-2.65,z:mid+.93,y:0});
    Object.assign(game.run.allies[1],{x:x-1.42,z:mid+1.76,y:0});
    game.remote={};
    function step(input={},n=1){
      for(let j=0;j<n;j++){
        const actors=[p,other,...game.run.allies],before=actors.map(a=>[a.x,a.y,a.z]);
        game.tick(1/60,input);
        actors.forEach((a,t)=>{
          const [u,y,v]=before[t];
          assert(Math.hypot(a.x-u,a.y-y,a.z-v)<.14,h.name+' discontinuous movement');
          assert.equal(world.houseAt(a.x,a.z),h)
        })
      }
    }
    step({x:1},36);
    assert(p.y>1.3&&p.y<1.6);
    const half=[p.x,p.y,p.z];
    step({},18);step({z:1},16);
    assert.equal(p.x,half[0]);assert.equal(p.y,half[1]);
    assert(p.z<z-d+2,'cannot cross a side rail');
    step({x:-1},7);assert(p.y<half[1]);
    step({x:1},43);assert.equal(p.y,top);assert.equal(p.inv,0);
    assert.deepEqual([other.x,other.z,other.y],[x,z+2,0]);
    team.host(.07,{});team.flush();team.guest(.07,{});team.flush();
    assert.equal(b.g.p.y,0);assert.equal(b.g.peer.y,top);
    step({},96);
    assert(game.run.allies.every(a=>a.y===top),h.name+' followers failed to climb');
    // Walk away from the landing, then return down the same flight.
    step({z:1},16);assert.equal(p.y,top);step({z:-1},16);
    step({x:-1},72);step({},100);
    assert.equal(p.y,0);
    assert(game.run.allies.every(a=>a.y===0),h.name+' followers failed to descend');
    Object.assign(other,{x:x-2.4,z:mid,y:0});
    game.remote={x:1};step({},72);game.remote={};
    assert.equal(other.y,top);assert.equal(p.y,0);
    // A box at the same horizontal coordinates belongs to just one storey.
    const approach=chest.x+Math.sign(x-chest.x);
    assert(!world.upperSolid(approach,chest.z));
    Object.assign(p,{x:approach,z:chest.z,y:0});
    assert.notEqual(game.find(),chest);
    p.y=top;
    assert.equal(game.find(),chest);
    game.interact();assert(chest.searched);game.closeSearch();
    assert(world.upperSolid(x,z+d));assert(!world.solid(x,z+d))
  }
  if(map.id==='tideport'){
    const gate=world.objects.find(o=>o.name==='珠宝行卷闸');
    assert(!world.openHouse(gate.x,gate.z+1));
    gate.open=true;assert.equal(world.openHouse(gate.x,gate.z+1).name,'珠宝行')
  }
  for(const house of world.houses){
    for(const open of [false,true]){
      Buildings.street(house,i===0,open,.2,.84,key=>{
        const m=Iso.model(key);
        assert(m.r>0&&m.up>0&&m.pixels.some(Boolean),key)
      })
    }
  }
}
// Identical shop plans can have different wear. The front and the room
// must agree on the broken pane even after rotating to look out of it.
{
  const keys=(b,open=false,snow=false)=>{
    const parts=[];
    Buildings.street(b,snow,open,-.2,-.84,key=>parts.push(key));
    return parts
  };
  assert(snow.houses.every(b=>['frost','blizzard','collapse'].includes(b.wear)));
  const land=port.houses.filter(b=>b.style!=='liner');
  assert(land.every(b=>b.wear));
  assert.equal(new Set(land.map(b=>b.wear)).size,5);
  const shop=land.find(b=>b.name==='花店'),toy=land.find(b=>b.name==='玩具店');
  assert.equal(shop.style,toy.style);
  assert.notEqual(keys(shop)[0],keys(toy)[0]);
  const office=land.find(b=>b.name==='货运办公室');
  const bare={...office,wear:undefined};
  for(const open of [false,true]){
    const face=keys(office,open)[0],base=keys(bare,open)[0];
    const pixels=k=>Buffer.from(Iso.model(k).pixels.buffer);
    Iso.rotate(2);
    const back=pixels(face);
    assert(!back.equals(pixels(base)));
    Iso.rotate(-2);pixels(face);Iso.rotate(2);
    assert(back.equals(pixels(face)));Iso.rotate(-2);
    assert.deepEqual(keys(office,open,true),keys(bare,open,true))
  }
  for(const b of land.filter(h=>h.w>6)){
    const parts=keys(b);
    assert(parts.some(k=>k.startsWith('wingRoof:')&&k.endsWith(':worn')));
    assert(parts.some(k=>k.startsWith('arcade:')&&k.endsWith(':broken')));
    assert(!keys(b,true).some(k=>k.startsWith('wingRoof:')))
  }
  // The cutaway removes the nearest wall but must leave exactly the
  // same glass on the floor. Inspect geometry before sprite projection.
  function inspect(b,dir,winter=false){
    const shards=[],spills=[],drifts=[];
    Buildings.street(b,winter,true,.3*dir,.8*dir,(key,x,z,y=0,upper=false)=>{
      const floor=key.startsWith('debris:');
      if(!floor&&!/^(room|arcade):/.test(key))return;
      if(floor)spills.push(key);
      assert.equal(y,upper?World.flight.top:0);
      Buildings.make(key,{box(){},face(points,color){
        const pile=points.length===4&&points.every(([,h])=>h>0&&h<.6);
        if(!floor&&!pile&&color!=='#effff2')return;
        for(const [i,,j] of points){
          const dx=x+i-b.x,dz=z+j-b.z;
          assert(Math.abs(dx)<b.w-.37&&Math.abs(dz)<b.d-.37,b.name+' outside wall');
          if(upper)assert(Math.abs(dx)>=World.flight.half||dz>=World.flight.front-b.d,b.name+' stairwell');
          if(!floor)(pile?drifts:shards).push([dx,dz,y])
        }
      }})
    });
    assert.equal(spills.length,b.debris.length);
    return {shards,drifts}
  }
  for(const b of land){
    assert(b.debris.length&&!keys(b).some(k=>k.startsWith('debris:')));
    if(b.floors===2)assert(b.debris.some(e=>e[4]===2));
    const {shards:pieces,drifts}=inspect(b,1);
    assert.deepEqual({shards:pieces,drifts},inspect(b,-1));
    assert.equal(drifts.length,0,b.name);
    if(b.wear==='salt')assert.equal(pieces.length,0);
    if(b.w>6||['storm','ruin','boards'].includes(b.wear))assert(pieces.length,b.name);
    if(b.name==='旧公寓'||b.name==='临时医疗中心')assert(pieces.some(([,,y])=>y===World.flight.top))
  }
  for(const b of snow.houses){
    const view=inspect(b,1,true);
    assert.deepEqual(view,inspect(b,-1,true));
    assert(!keys(b,false,true).some(k=>k.startsWith('debris:')||k.includes('ivy')));
    for(let i=0;i<(b.floors||1);i++){
      assert(b.debris.some(e=>(e[4]||1)===i+1));
      for(const marks of [view.shards,view.drifts])assert(marks.some(p=>p[2]===i*World.flight.top),b.name)
    }
  }
  for(const o of snow.objects.filter(o=>o.kind==='station')){
    function remnants(mask){
      const points=[];
      Buildings.make('stationCut'+mask+':'+o.role+':'+o.kit,{box(){},face(ps,color){
        if(color==='#effff2'||color==='#accce6')points.push([color,ps])
      }});
      assert.equal(new Set(points.map(([color])=>color)).size,2,o.name);
      return points
    }
    assert.deepEqual(remnants(3),remnants(12))
  }
  for(const m of maps)for(const o of m.objects.filter(o=>o.model?.startsWith('fallen'))){
    assert.equal(o.kind,'prop');
    assert(!o.loot);
    assert(Iso.model('prop:'+o.model+':'+(o.turn||0)).up>0)
  }
}
// Test the actual interaction picker from a walkable square beside every
// authored container, including the two underground areas and upper rooms.
const fixtures=new Set();
for(const [i,m] of maps.entries())for(const below of m.basement?[false,true]:[false]){
  const {g,ctx}=tab(undefined,{maps});require('./route-research.cjs')(g,m);g.start(ctx.Maps[i]);if(below)g.changeFloor(true);
  g.run.c.enemies=[];g.s.minute=720;
  const w=g.w,dirs=[[1,0],[0,1],[-1,0],[0,-1]];
  const reachable=new Set();
  for(const b of w.houses.filter(b=>b.loft||b.decks)){
    for(const [start,y] of b.decks?[[b.flights[2]+2,3],[b.flights[1]-2,-3],[b.flights[0]-2,-6]]:[[b.x+2,3]]){
      const q=[[start,b.z-b.d+1]];
      for(const [x,z] of q){
        const key=[x,z,y].join();
        if(reachable.has(key)||w.deckSolid(x,z,y))continue;
        reachable.add(key);
        for(const [u,v] of dirs)q.push([x+u,z+v])
      }
    }
  }
  for(const o of w.objects.filter(o=>o.kind==='container')){
    fixtures.add(o.model);
    assert(dirs.some(([u,v])=>{
      const x=o.x+u,z=o.z+v;
      if(o.storey?!reachable.has([x,z,o.y].join()):w.solid(x,z))return false;
      Object.assign(g.p,{x,z,y:o.y});
      return g.find()===o
    }),o.name+' has no usable face')
  }
}
for(const model of fixtures){
  const render=state=>Iso.model('container:'+model+':0:'+state);
  const a=render('closed'),b=render('empty');
  assert(a.up>0&&b.up>0&&render('open').up>0,model);
  assert(!Buffer.from(a.pixels.buffer).equals(Buffer.from(b.pixels.buffer)),model+' missing searched state')
}
for(const m of maps){
  const scene=Game.create(canvas);require('./route-research.cjs')(scene,m);scene.start(m);
  for(const obj of m.objects.filter(o=>o.kind==='prop'))assert(Iso.model('prop:'+obj.model).up>0);
  for(const area of m.places){
    Object.assign(scene.p,{x:area.x,z:area.z});scene.view.invalidate();scene.view.draw(scene,.1)
  }
  if(m.basement){scene.changeFloor(true);scene.view.draw(scene,.1)}
}
for(const kind of Object.keys(Combat.types)){
  const c=Combat.create({w:32,h:32,enemies:[{x:15,z:14,kind}]});
  const e=c.enemies[0],p={x:15,z:15,dx:0,dz:1,hp:10000,maxHp:10000,inv:0,attack:0};
  const env={player:p,bag:{},sound(){},notify(){},drop(){},solid:(x,z)=>x<1||z<1||x>30||z>30};
  for(let i=0;i<210;i++){
    p.inv=0;Combat.step(c,1/60,env);
    if(i%16===0){
      Combat.drawEnemy(ctx,e,40,60,c.clock);
      Combat.drawFX(ctx,c,(x,z)=>[x*5,z*5],c.clock)
    }
    assert(Number.isFinite(e.x+e.z+e.hp+p.hp),kind)
  }
  Machines.drawCorpse(ctx,e,40,60);
  Machines.drawFall(ctx,e,{contact:.4,age:.25,hit:{power:1,dx:0,dz:1},at:0,target:1,pose:e},40,60)
}
console.log('Expeditions: ice braking, continuous stair traversal, independent co-op floors, escorts, quarantine and extractions passed.');
