'use strict';
// Run with node tests/maps.cjs. Includes every map, even before rebuilding the game.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const dir = path.join(__dirname, '../maps');
const code = ['shore','maps'].map(name=>fs.readFileSync(path.join(__dirname,'../src/'+name+'.js'),'utf8')).join('\n');
const raw = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()
  .map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
function validate(data, window={}) {
  window.MAP_DATA=data;
  vm.runInNewContext(code, {window}, {filename: 'src/maps.js'});
  return window.Maps;
}

const schema={};
const maps = validate(raw,schema);
// A new route must satisfy the same design contract before it enters the pack.
const expected=['timberland','windfarm','whitebay','goldrealm'];
assert.deepEqual(maps.filter(m=>m.stage===2).map(m=>m.id),expected);
for(const m of maps){
  const species=new Set(m.enemies.map(e=>e.kind));
  const other=new Set(maps.filter(v=>v!==m).flatMap(v=>v.enemies.map(e=>e.kind)));
  assert([...species].some(k=>other.has(k)),m.name+' 缺少通用怪物');
  assert([...species].filter(k=>!other.has(k)).length>=2,m.name+' 缺少两种专属怪物');
  assert.equal(m.basement?.stage??m.stage,m.stage);
  const levels=new Set();
  for(let z=0;z<m.h;z++)for(let x=0;x<m.w;x++)
    if('.:'.includes(m.grid[z][x]))levels.add(+m.elevation[z][x]);
  for(const y of [0,2,4])assert(levels.has(y),m.name+' 缺少平台层 '+y);
  if(m.stage===2){
    for(const k of ['crawler','drone','guard','repair','security'])assert(species.has(k),m.name+' 缺少 '+k);
    assert(m.places.some(p=>p.icon&&m.objects.some(o=>o.x===p.x&&o.z===p.z&&o.model===p.icon)));
    assert(m.houses.length>=10&&m.objects.filter(o=>o.kind==='container').length>=20);
    assert(m.objects.some(o=>o.kind==='npc'&&o.giftText)&&m.objects.some(o=>o.alarm));
  }
}
const simulation = {Iso: {}};
simulation.window = simulation;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/attacks.js'), 'utf8'), simulation);
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/world.js'), 'utf8'), simulation);
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/inventory.js'), 'utf8'), simulation);
for(const k of schema.MapRewards)assert(simulation.World.expeditionLoot.has(k),'联机结算遗漏地图奖励 '+k);
for(const k of simulation.World.diagrams)assert(!schema.MapRewards.has(k),'地图固定奖励不能包含 BOSS 图纸 '+k);
for(const k of simulation.World.expeditionLoot)assert(simulation.Inventory.spec[k],'奖励缺少背包定义 '+k);
const obstacles = ['prop','pine', 'apple', 'bush', 'ore', 'rock', 'radar', 'fan', 'tank','dome','boathouse','watchpost',
  'bunk','bedfoot','heater','shelf','recorder','microscope','receiver','freezer','monitor','dynamo','locker','firstaid'];
// Four-way paths are conservative for actual traversal. When probing for lock
// bypasses, allow diagonals across corners and interaction from tile edges.
function flood(map, locked, diagonals = false, world) {
  const blocked = new Set(map.objects.filter(o =>
    !o.storey&&(obstacles.includes(o.kind) || fixedStorage(o) || (locked && o.kind === 'door'))).map(o => String([o.x, o.z])));
  for(const {x,z,w,d} of map.vehicles||[])for(let j=z;j<z+d;j++)for(let i=x;i<x+w;i++)blocked.add([i,j].join());
  for(const h of map.houses||[])for(const x of h.flights?.slice(1)||(h.loft?[h.x]:[]))
    for(let i=-1;i<=1;i++)blocked.add([x+i,h.z-h.d+1].join());
  const queue = [map.spawn];
  const seen = new Set([String(map.spawn)]);
  const stairs=new Map(map.objects.filter(o=>o.kind==='stairs').map(o=>[[o.x,o.z].join(),o.to]));
  for (const [x, z] of queue) {
    const dest=stairs.get([x,z].join());
    if(dest&&!seen.has(String(dest))){assert(!blocked.has(String(dest))); seen.add(String(dest));queue.push(dest)}
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (dx && dz && !diagonals) continue;
      const next = [x + dx, z + dz], key = String(next);
      if (seen.has(key) || blocked.has(key) || !['.', ':', '=','i','f','m'].includes(map.grid[z + dz]?.[x + dx])) continue;
      if(world&&!world.connected(x,z,...next))continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return {reaches: pos => seen.has(String(pos)), cells: queue};
}
function fixedStorage(o){
  return o.kind==='container'&&!['pack','schoolbag','aid','case','creel'].includes(o.model)
}
function accessible(o,route){
  if(o.kind!=='ore'&&!fixedStorage(o))return route.reaches([o.x,o.z]);
  return [[1,0],[-1,0],[0,1],[0,-1]].some(([i,j])=>route.reaches([o.x+i,o.z+j]))
}
function reachableLoot(map, loot, reachable) {
  return map.objects.filter(o => o.loot?.[loot] && accessible(o,reachable));
}
for (const m of maps.flatMap(m=>m.basement?[m,m.basement]:[m])) {
  const game = simulation.World.raid(m);
  const locked = flood(m, true,false,game);
  const open = flood(m, false,false,game);
  const goldVeins=m.objects.filter(o=>o.gold);
  assert.equal(goldVeins.length,m.id==='goldrealm'?18:m.stage===2&&!['nursery','millvale'].includes(m.id)?6:0,m.name+' 金矿石数量错误');
  for(const o of goldVeins)assert(accessible(o,locked),m.name+' 金矿石无法直接抵达 '+[o.x,o.z]);
  const liberal = flood(m, true, true);
  for(const p of game.papers)if(p.y!==3)assert(locked.reaches([p.x,p.z]),p.id+' 纸页无法从入口抵达');
  if(m.inclines?.length){
    assert.equal(open.cells.length,flood(m,false).cells.length,m.name+' 新增高差隔断了原可达区域');
  }
  // A reachable hill can still have an inviting road ending abruptly at a cliff.
  // Check adjoining level road tiles separately from the actual incline flights.
  if(m.stage>=2&&m.theme!=='lab')for(const t of game.tiles){
    if(t.kind!=='path'||t.incline||t.house)continue;
    const {x,z}=t;
    for(const [a,b] of [[x+1,z],[x,z+1]]){
      const n=game.tile(a,b);
      if(['path','bridge'].includes(n?.kind)&&!n.incline&&!n.house)
        assert(game.connected(x,z,a,b),m.name+' 路面有断层 '+[x,z,a,b])
    }
  }
  if(m.elevation){
    let ground=0,peaks=0;
    for(const {x,z,y} of game.tiles){
      assert(game.tile(x,z).incline||Number.isInteger(y),m.name+' 平台必须使用整格高度 '+[x,z]);
      if(m.grid[z][x]==='^'){
        assert(y>0&&game.solid(x,z));
        peaks++;
      }else if(m.grid[z][x]!=='#'){
        assert.equal(Math.floor(y),parseInt(m.elevation[z][x],36));
        ground++;
      }
      if(!game.solid(x,z)){
        assert.equal(game.floor(x,z),y);
        const b=game.houseAt(x,z);
        const stair=b&&(b.flights?.slice(1)||(b.loft?[b.x]:[])).some(a=>Math.abs(x+.49-a)<1.8)&&z-.49<b.z-b.d+2;
        assert.equal(game.floor(x+.49,z-.49),stair?null:game.heightAt(x+.49,z-.49));
      }
    }
    if(['snowpost','tideport'].includes(m.id))assert(peaks>0&&ground>peaks*9);
    for(const o of game.objects){
      assert.equal(o.y,o.storey?(o.storey===2?1:o.storey)*simulation.World.flight.top:game.heightAt(o.x,o.z));
      if(o.kind==='station'){
        assert(open.reaches([o.x,o.z+4]),o.name+' 门前不可达');
        assert(open.reaches([o.x,o.z]),o.name+' 室内不可达');
        for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
          if(Math.max(Math.abs(i),Math.abs(j))===3)assert.equal(game.solid(o.x+i,o.z+j),i!==0||j!==3);
        }
        const furnishings=game.objects.filter(v=>v.room===o);
        const lab={weather:'microscope',relay:'receiver',ice:'freezer',rescue:'monitor',wind:'dynamo'}[o.role];
        for(const kind of ['recorder',lab,'locker','firstaid','heater','bunk','shelf']){
          const item=furnishings.find(v=>v.kind===kind);
          assert(item&&game.solid(item.x,item.z),o.name+' 缺失 '+kind);
          assert([[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>open.reaches([item.x+a,item.z+b])),o.name+' 无法接近 '+kind)
        }
      }else if(o.site)for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        assert(game.solid(o.x+i,o.z+j),m.name+' 建筑可穿过');
        assert.equal(game.heightAt(o.x+i,o.z+j),o.y);
      }
    }
    if(m.id==='snowpost'){
      const sites=game.objects.filter(o=>o.kind==='station');
      assert.equal(sites.length,6);
      assert.equal(new Set(sites.map(o=>o.role)).size,5);
      assert.equal(new Set(sites.map(o=>o.exterior)).size,6);
      const layouts=sites.map(o=>game.objects.filter(v=>v.room===o).map(v=>[v.kind,v.x-o.x,v.z-o.z].join()).sort().join('|'));
      assert.equal(new Set(layouts).size,6);
      assert(game.peak>=12);
      assert(game.objects.some(o=>o.kind==='dome'&&o.x===37&&o.z===76&&o.y===2&&locked.reaches([o.x,o.z+2])));
    }
  }
  const doors = game.objects.filter(o => o.kind === 'door');
  for (const door of doors) assert(game.solid(door.x, door.z));
  for (const [x, z] of locked.cells) assert(!game.solid(x, z), m.name + ' 实际地形与通路不符');
  for (const door of doors) door.open = true;
  for (const [x, z] of open.cells) assert(!game.solid(x, z), m.name + ' 开门后无法通行');
  const next = simulation.World.raid(m);
  for (const door of doors) assert(next.solid(door.x, door.z), m.name + ' 门锁状态污染下一局');
  assert(locked.reaches(m.exit), m.name + ' 无钥匙无法撤离');
  if(m.theme!=='lab'&&!['nursery','millvale'].includes(m.id)){
    const points=[m.spawn,m.exit,...m.objects.filter(o=>o.kind==='exit').map(o=>[o.x,o.z])];
    for(const [x,z] of points){
      assert(locked.reaches([x,z]),m.name+' 无钥匙无法到达海边 '+[x,z]);
      assert(schema.onShore(m,x,z));
      assert.equal(game.heightAt(x,z),0);
    }
  }else assert(!m.objects.some(o=>o.kind==='exit'));
  for (const [x,z] of [m.spawn,m.returnAt].filter(Boolean)) {
    for (const dx of [-1,0,1]) assert(locked.reaches([x+dx,z]),m.name+' 队伍落点被阻挡');
  }
  if (m.basement) assert(locked.reaches([game.hatch.x,game.hatch.z]));
  if(m.id==='nursery'){
    assert.equal(game.exit.kind,'lift');
    assert.deepEqual(m.enemies.map(e=>e.kind),['seven']);
    assert(locked.reaches([m.enemies[0].x,m.enemies[0].z]));
  }else if(m.id==='millvale'){
    assert.equal(game.exit.kind,'lift');
    const brake=m.objects.find(o=>o.millBrake);
    assert(locked.reaches([brake.x,brake.z]));
  }else if (m.theme==='lab') {
    assert.equal(game.exit.kind,'lift');
    if(m.id==='isobar'){
      const bosses=m.enemies.filter(e=>e.kind==='frostEye');
      assert.equal(bosses.length,1);
      const [eye]=bosses;
      assert(!liberal.reaches([eye.x,eye.z]),'the boss must be behind the interlock');
    }
    for (const o of m.objects.filter(o=>o.kind==='console')) assert(locked.reaches([o.x,o.z]));
    assert.equal(reachableLoot(m,m.id==='isobar'?'weatherLog':'portLog',liberal).length,0);
    assert.equal(reachableLoot(m,m.id==='isobar'?'weatherLog':'portLog',open).length,1);
  } else {
    assert(game.near(...m.spawn,20,'tiles').length < game.tiles.length/4);
    for(const o of game.objects) assert(game.near(o.x,o.z,2).includes(o));
    assert(game.rails.length&&game.bridgeLights.length);
    const road=['avenue','bridge','snowpath','gangway'];
    for(const o of game.objects){
      if(o.kind==='lamp'||o.roadside){
        const t=game.tile(o.x,o.z);
        assert(!road.includes(t.kind),m.name+' 路面有灯或街边陈设 '+[o.x,o.z]);
        if(o.roadside)assert(!t.house&&!t.room&&!t.porch);
      }
      if(o.kind==='ore')assert(accessible(o,open),m.name+' 矿石被包围 '+[o.x,o.z])
    }
    for(const t of game.tiles){
      if(t.cuts)assert(t.cuts.every(c=>c.d>.06),'桥栏切入可行走格中心 '+[t.x,t.z]);
      if(t.road&&road.includes(t.kind)){
        if(t.vehicle){
          assert(t.kind==='avenue'&&t.road.r===2&&!t.road.walk&&!t.road.junction&&Math.abs(t.road.across)>=1,
            '车辆占用主路中心、路口或人行横道 '+[t.x,t.z])
        }else assert(!game.solid(t.x,t.z),m.name+' 道路被占用 '+[t.x,t.z])
      }
    }
    if(m.id==='tideport'){
      assert.equal(reachableLoot(m,'quarantineLog',open).length,1);
      assert(!m.objects.some(o=>o.loot?.portLog));
      assert(!m.basement.objects.some(o=>o.loot?.quarantineLog));
      for(const [x,z,u,v,r] of m.roads){
        assert(x===u||z===v,'斜向捷径应使用草地石径');
        for(let i=Math.min(x,u)-r;i<=Math.max(x,u)+r;i++)for(let j=Math.min(z,v)-r;j<=Math.max(z,v)+r;j++){
          const tile=game.tile(i,j);
          assert(tile?.road&&!tile.house&&['bridge','avenue'].includes(tile.kind),'道路穿过建筑或中断 '+[i,j]);
          if(!tile.vehicle)assert(locked.reaches([i,j]),'道路无法抵达 '+[i,j])
        }
      }
      for(const [x,z,u,v] of m.footpaths){
        const len=Math.hypot(u-x,v-z);
        for(let i=0;i<=len;i+=.25){
          const a=Math.round(x+(u-x)*i/len),b=Math.round(z+(v-z)*i/len);
          const tile=game.tile(a,b);
          assert(locked.reaches([a,b])&&(tile.footpath||tile.kind==='avenue'),'石径断开 '+[a,b])
        }
      }
      for(const tile of game.tiles)if(tile.footpath&&Math.abs(tile.footpath.across)<1.7){
        assert(!game.solid(tile.x,tile.z)&&!game.objects.some(o=>o.x===tile.x&&o.z===tile.z&&o.kind==='lamp'))
      }
      assert(m.vehicles.some(v=>v.model==='ambulance'&&v.z>=100&&v.z<106&&v.x>=30&&v.x<60));
      assert(m.vehicles.some(v=>v.model==='boxTruck'&&v.x>185));
      assert(m.vehicles.some(v=>v.model==='sedan'&&v.x<70&&v.z>115));
      for(const {x,z,w,d} of m.vehicles){
        const car=game.tile(x,z).vehicle;
        for(let j=z;j<z+d;j++)for(let i=x;i<x+w;i++){
          assert(car&&game.tile(i,j).vehicle===car&&game.solid(i,j)&&!game.houseAt(i,j),'车辆碰撞错误 '+[i,j])
        }
      }
      for(const t of game.tiles)if(t.vehicle&&t.road){
        const {dx,dz,across}=t.road,side=Math.sign(across);
        for(let n=0;n<3;n++){
          const offset=across+side*n;
          assert(locked.reaches([t.x+offset*dz,t.z-offset*dx]),'车旁通道不足三格 '+[t.x,t.z])
        }
      }
    }
  }
  for (const e of m.enemies) {
    assert(open.reaches([e.x, e.z]), m.name + ' 敌人被困');
    assert(Math.hypot(e.x - m.spawn[0], e.z - m.spawn[1]) >= 7, m.name + ' 出生点离怪物过近');
  }
  for (const o of m.objects) {
    if(o.storey)continue;
    if (obstacles.includes(o.kind)) continue;
    assert(accessible(o,open), m.name + ' 无法抵达 ' + (o.name || o.kind));
    if(o.kind==='container')assert.equal(game.solid(o.x,o.z),fixedStorage(o),o.name);
    if (o.kind === 'door') {
      assert(locked.cells.some(([x, z]) => Math.abs(x - o.x) + Math.abs(z - o.z) === 1), m.name + ' 门前不可通行');
    }
    if (o.kind === 'friend') assert(locked.reaches([o.x, o.z]), m.name + ' 缺钥匙无法救人');
    for (const pos of o.alarm || []) assert(open.reaches(pos), m.name + ' 伏击点不可达');
  }
  // Keep bespoke progression checks independent of the general map schema.
  const vaultLoot = {snowpost: ['blueprint', 'pass', 'core'], tideport: ['lens'],
    timberland:['greataxe','core'],windfarm:['wireSeed','spore','castingCore'],whitebay:['trident','core'],
    goldrealm:['greatsword','magicCrystal','castingCore']}[m.id];
  if (vaultLoot) {
    const fixed=m.objects.filter(o=>o.kind==='friend').map(o=>[o.keyNpc,o.x,o.z]);
    assert.deepEqual(fixed,m.id==='snowpost'?[['herbalist',217,170]]:[]);
    const spot=game.rescueSpot(()=>0);
    assert(spot&&locked.reaches([spot.x,spot.z]),m.name+' 缺钥匙无法救援通常 NPC');
    const door = m.objects.find(o => o.kind === 'door');
    if(m.stage===1)assert.equal(door.key, m.id === 'snowpost' ? 'brassKey' : 'pass');
    if(door.key)assert(reachableLoot(m,door.key,locked).length,m.name+' 本岛缺少可达的钥匙');
    if(m.stage===2){
      assert(m.objects.filter(o=>o.kind==='exit'&&!o.needs).length>=1);
      for(const o of m.objects.filter(o=>o.grant||o.kind==='npc'))assert(locked.reaches([o.x,o.z]),m.name+' 关键交互被锁在门内');
      for(const [a,z,b] of m.crossings)for(let j=z-1;j<=z+1;j++)for(let x=a;x<=b;x++){
        if(m.grid[j][x]==='~')continue;
        assert(locked.reaches([x,j])&&game.floor(x,j)===0,m.name+' 浮桥接岸有断层 '+[x,j])
      }
    }
    const chests = m.objects.filter(o => o.kind === 'container' && vaultLoot.every(item => o.loot[item]));
    assert(chests.length, m.name + ' 库房奖励不完整');
    for (const chest of chests) {
      assert(!liberal.cells.some(([x, z]) => Math.hypot(
        Math.max(0, Math.abs(x - chest.x) - 0.5),
        Math.max(0, Math.abs(z - chest.z) - 0.5)
      ) <= 1.5), m.name + ' 可绕过门锁取物');
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        assert.equal(m.grid[chest.z + dz][chest.x + dx], '.', m.name + ' 库房容器贴墙');
      }
    }
  }
  console.log(`${m.name}  可到达 ${locked.cells.length} 格，解锁后 ${open.cells.length} 格`);
}
assert(maps.some(m => m.id === 'snowpost') && maps.some(m => m.id === 'tideport'));
assert.throws(() => validate([raw[0], raw[0]]), /重复/);
assert.throws(()=>validate([{...raw[0],stage:0}]),/阶段/);
const badLock=structuredClone(maps.find(m=>m.id==='windfarm'));
badLock.objects.find(o=>o.kind==='door').needs.push('missing');
assert.throws(()=>validate([badLock]),/联动设备/);
assert.throws(() => validate([{...raw[0], spawn: [-1, 0]}]), /不可通行/);
assert.throws(() => validate([{...raw[0], spawn:[32,164]}]), /紧邻外海/);
assert.throws(() => validate([{...raw[0], exit:[225,173]}]), /紧邻外海/);
const pond={w:7,h:5,grid:['~~~~~~~','~.....~','~..~..~','~.....~','~~~~~~~']};
assert(schema.onShore(pond,1,2));
assert(!schema.onShore(pond,2,2),'内陆池塘不通外海');
assert(!schema.onShore(pond,3,2),'水面不可放置信标');
assert.throws(() => validate([{...raw[0], w: raw[0].w + 1}]), /地形/);
const brokenLab = structuredClone(raw[0]);
brokenLab.basement.objects=brokenLab.basement.objects.filter(o=>o.kind!=='console');
assert.throws(() => validate([brokenLab]), /两台仪器/);
const extraBoss = structuredClone(raw[0]);
extraBoss.basement.enemies[0].kind='frostEye';
assert.throws(()=>validate([extraBoss]), /霜眼/);
const surfaceBoss = structuredClone(raw[0]);
surfaceBoss.enemies[0].kind='frostEye';
assert.throws(()=>validate([surfaceBoss]), /霜眼/);
const gold=maps.find(m=>m.id==='goldrealm');
const noThrone={...gold,objects:gold.objects.filter(o=>o.model!=='goldThrone')};
assert.throws(()=>validate([noThrone]), /王座/);
const misplacedLord=structuredClone(gold);
Object.assign(misplacedLord.enemies.find(o=>o.kind==='goldLord'),{x:112,z:134});
assert.throws(()=>validate([misplacedLord]), /黄金卿/);
const earlyChart=structuredClone(raw[0]);
earlyChart.objects.find(o=>o.kind==='container').loot.goldChart=1;
assert.throws(()=>validate([earlyChart]), /航线图纸/);
const earlyGold=structuredClone(raw[0]);
Object.assign(earlyGold.objects.find(o=>o.kind==='ore'),{gold:true,name:'金矿石'});
assert.throws(()=>validate([earlyGold]),/金矿石/);
const invalidVein=structuredClone(gold);
invalidVein.objects.find(o=>o.gold).kind='rock';
assert.throws(()=>validate([invalidVein]),/金矿石/);
assert.throws(() => validate([{...raw[0],elevation:[]}]), /高程/);
const misplaced=structuredClone(raw.find(m=>m.id==='tideport'));
const single=misplaced.houses.find(b=>b.debris&&!b.floors);
single.debris.push(['papers',1,1,0,2]);
assert.throws(()=>validate([misplaced]),/杂物位置/);
const magicLoot=structuredClone(raw[0]);
Object.assign(magicLoot.objects.find(o=>o.kind==='container').loot,
  Object.fromEntries([...simulation.World.magicLoot,'longbow','blastPlan','blueprint'].map(id=>[id,1])));
assert.doesNotThrow(()=>validate([magicLoot]));
const fixedDiagram=structuredClone(raw[0]);
fixedDiagram.objects.find(o=>o.kind==='container').loot.longbowPlan=1;
assert.throws(()=>validate([fixedDiagram]),/奖励无效 longbowPlan/);
const badLoot = structuredClone(raw[0]);
badLoot.objects.find(o => o.kind === 'container').loot.invalid = 3;
assert.throws(() => validate([badLoot]), /奖励无效/);
console.log('地图与任务路线验证通过');
