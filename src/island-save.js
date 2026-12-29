// Version migration and validation shared by local, cloud and imported islands.
window.IslandSave=(()=>{
 'use strict';
 const {max,min}=Math;
 const {db,key,weapons,plans}=World;
 const SAVE='tidehaven.island.v2';
 // Remove the retired item before validating counts and grids. Keep surviving
 // stack IDs and coordinates intact, including those in a paused expedition.
 function retireIngots(data){
   const rows=list=>Array.isArray(list)?list:[];
   const keep=item=>item?.k!=='ingot';
   function clearGrid(grid){
     if(rows(grid?.items).some(i=>!keep(i))){
       grid.items=grid.items.filter(keep);
       return !grid.items.length
     }
   }
   function cleanLoot(o){
     const hadIngot=Object.hasOwn(o?.loot??{},'ingot');
     delete o?.loot?.ingot;
     delete o?.personal?.ingot;
     delete o?.grades?.ingot;
     const emptied=clearGrid(o?.grid);
     if(emptied&&!o.packKey)o.used=true;
     return !o?.packKey&&hadIngot&&!Object.keys(o.loot).length&&!o.grid?.items?.length
   }
   function cleanDrops(owner){
     if(Array.isArray(owner?.drops))owner.drops=owner.drops.filter(d=>!cleanLoot(d))
   }
   const trip=data.expedition;
   for(const s of [data,trip?.hostIsland,trip?.coop]){
     if(!s)continue;
     delete s.bag?.ingot;
     clearGrid(s.pack);clearGrid(s.cargo);
     for(const o of rows(s.objects))if(o?.kind==='warehouse')clearGrid(o.grid);
     if(Array.isArray(s.displays))s.displays=s.displays.filter(keep);
     cleanDrops(s);
     for(const entry of rows(s.log))delete entry?.loot?.ingot;
     for(const day of rows(s.trade?.sales))delete day?.ingot;
     for(const [id,stock] of Object.entries(s.trade?.armSales??{})){
       if(Array.isArray(stock))s.trade.armSales[id]=stock.filter(k=>k!=='ingot');
       else delete stock?.ingot
     }
   }
   if(!trip)return;
   clearGrid(trip.run?.pack);
   delete trip.run?.loot?.ingot;
   if(Array.isArray(trip.run?.recovered))trip.run.recovered=trip.run.recovered.filter(keep);
   for(const floor of rows(trip.floors)){
     cleanDrops(floor);
     // Empty containers keep their change record so they cannot respawn loot.
     for(const change of rows(floor?.changes))cleanLoot(change?.[1])
   }
 }
 // Overflow from old 5-per-cell stacks must live in the world, never in
 // a bigger invisible backpack. Keep a suspended raid's personal cargo
 // separate from its shared finds when assigning the new item IDs.
 function spillSupplies(drops,k,n,{x=0,z=1,y=0}={},personal=0){
   if(!Number.isSafeInteger(n)||n<0||n>5*Inventory.warehouse.w*Inventory.warehouse.h)throw Error('补给品数量无效');
   for(let j=0;j<n;j++){
     const d={x,z,y,manual:true,loot:{[k]:1}};
     if(j<personal){
       d.personal={[k]:1};
       d.grid=Inventory.insert(Inventory.empty('box'),d.loot).pack;
       d.grid.items[0].personal=true
     }
     drops.push(d)
   }
 }
 function upgradeSupply(data,k,party){
   const trip=data.expedition,split=p=>Inventory.unpackSupply(p,k);
   const legacy=i=>i?.k===k&&i.durability===undefined;
   for(const island of [data,trip?.hostIsland]){
     if(!island)continue;
     for(const o of island.objects)if(o.kind==='warehouse')spillSupplies(island.drops,k,split(o.grid));
     for(const d of island.drops.slice()){
       if(d.packKey)spillSupplies(island.drops,k,split(d.grid),d);
       else if(d.loot?.[k]>1&&d.loot[k]<=5&&Number.isInteger(d.loot[k])&&d.durability===undefined){
         spillSupplies(island.drops,k,d.loot[k]-1,d);d.loot[k]=1
       }
     }
   }
   const r=trip?.run,floor=trip?.floors?.[r?.below?1:0];
   if(!r?.pack||!floor){
     const extra=split(data.pack);
     if(extra){data.bag[k]-=extra;spillSupplies(data.drops,k,extra)}
     return
   }
   if(party.some(([s,p])=>s.pack.items.some(legacy)||p.items.some(legacy))){
     const entries=party.map(([s,p,a])=>{
       split(p);split(s.pack);
       return {s,p,a,base:s.pack.items.filter(i=>i.k===k),items:p.items.filter(i=>i.k===k)}
     });
     const shared=r.loot[k]||0,kept=min(shared,...entries.map(e=>e.items.length));
     const ids=Array.from({length:kept},()=>++trip.sharedId);
     if(kept<shared){
       spillSupplies(floor.drops,k,shared-kept,trip.p);
       if(kept)r.loot[k]=kept;else delete r.loot[k]
     }
     for(const {s,p,a,base,items} of entries){
       const personal=s.bag[k]||0,n=min(personal,base.length,items.length-kept);
       for(let j=0;j<kept;j++)items[j].shared=ids[j];
       for(let j=0;j<n;j++){
         const i=items[j+kept];
         if(i.id===base[j].id)continue;
         i.id=base[j].id=max(p.next,s.pack.next);
         p.next=s.pack.next=i.id+1
       }
       for(const i of base.slice(n))Inventory.take(s.pack,k,1,i.id);
       for(const i of items.slice(n+kept))Inventory.take(p,k,1,i.id);
       if(personal>n){s.bag[k]=n;spillSupplies(floor.drops,k,personal-n,a,personal-n)}
     }
   }
   if(r.recovered)r.recovered=r.recovered.flatMap(i=>legacy(i)&&i.n>1&&i.n<=3?
     Array.from({length:i.n},()=>({...i,n:1})):i);
 }
 function upgradeSupplies(data){
   const trip=data.expedition,r=trip?.run,party=[[data,r?.pack,trip?.p]];
   if(trip?.coop?.cargo)party.push([trip.coop,trip.coop.cargo,trip.peer]);
   for(const k of Inventory.legacyStacks)upgradeSupply(data,k,party);
   if(!r?.pack)return;
   // Before armour had condition, ownership was counted per type.
   for(const [kind,count] of Object.entries(r.loot)){
     const slot=Inventory.gearSlot(kind);
     if(!slot)continue;
     const copies=party.map(([,pack])=>{
       const a=pack.items.filter(i=>i.k===kind);
       if(pack.gear?.[slot]===kind)a.push(Inventory.gearItem(pack,slot));
       return a
     });
     if(copies.some(a=>a.some(i=>i.shared)))continue;
     for(let j=0;j<min(count,...copies.map(a=>a.length));j++){
       const id=++trip.sharedId;
       copies.forEach((a,t)=>{
         if(a[j].id)a[j].shared=id;
         else (party[t][1].gearShared??={})[slot]=id
       })
     }
   }
 }
 function assert(ok){
   if(!ok)throw Error('存档格式无效')
 }
 function upgradeIsland(data,local){
   assert(data?.version===2);
   if(!local)delete data.expedition;
   retireIngots(data);
   if(data.coins===undefined)data.coins=0;
   if(data.trade===undefined)data.trade=World.newTrade(data.day);
   if(data.orders===undefined)data.orders=[];
   // Discard 7×5 cabins, including those already marked by an earlier load.
   data.objects=data.objects.filter(o=>o.kind!=='largeCabin'||data.cabinVersion===2&&!o.compact);
   data.cabinVersion=2;
   // Keep charted voyages and in-flight expeditions from before the lighthouse update.
   if(data.routeVersion===undefined){
     assert(Array.isArray(data.blueprints)&&Array.isArray(data.cleared));
     data.routeVersion=1;
     const oldRoutes=[...World.storyRoutes,'goldrealm'];
     if(World.charted(data,'goldChart')||oldRoutes.some(id=>data.cleared?.includes(id))||
        (oldRoutes.includes(data.expedition?.map)&&!data.expedition.run?.temporaryRoute)){
       for(const id of ['weatherLog','portLog'])if(!World.charted(data,id))data.blueprints.push(id)
     }
   }
   assert(data.routeVersion===1);
   // Store identifiers only. Text is always taken from the current map data.
   data.readPapers??=[];
   assert(Array.isArray(data.readPapers)&&data.readPapers.length<=1024&&
     data.readPapers.every(id=>typeof id==='string'&&/^[a-z0-9_-]{3,64}$/.test(id)));
   if(data.drops===undefined)data.drops=[];
   if(data.displays===undefined)data.displays=[];
   if(data.finishes===undefined)data.finishes={};
   if(data.shapes===undefined)data.shapes={};
   if(data.shake===undefined)data.shake=100;
   if(data.reduceFlash===undefined)data.reduceFlash=false;
   if(data.dynamicLighting===undefined)data.dynamicLighting=true;
   for(const {flag} of Object.values(World.gearVisibility)){
     if(data[flag]===undefined)data[flag]=false
   }
   if(data.learned===undefined)data.learned=[];
   if(Array.isArray(data.learned))data.learned=data.learned.map(k=>typeof k==='string'&&Object.hasOwn(World.oldSkills,k)?World.oldSkills[k]:k);
   assert(Array.isArray(data.learned));
   if(data.forgeVersion===undefined){
     for(const k of ['bow','gun']){
       if(!data.bag?.[k]&&!World.stored(data,k))continue;
       for(const id of ['furnace',k])if(!data.learned.includes(id))data.learned.push(id)
     }
     data.forgeVersion=1
   }
   assert(Array.isArray(data.blueprints));
   if(data.forgeVersion===1||data.forgeVersion===2){
     // Old gun diagrams stay paid for, but never grant a harvest or a hidden discovery.
     data.learned=data.learned.filter(k=>{
       if(World.armory[k]?.branch!=='枪械')return true;
       if(!World.hidden.includes(k))data.blueprints.push(k+'Plan');
       return false
     })
   }
   if(data.forgeVersion===1){
     // Keep existing diagrams usable without granting unrelated hidden discoveries.
     const addOnce=(a,k)=>{if(!a.includes(k))a.push(k)};
     for(const k of data.learned){
       if(k==='saber')addOnce(data.learned,'blastFurnace');
       if(k==='fiber'){
         if(!data.learned.includes('crossbow'))addOnce(data.learned,'bow');
         addOnce(data.blueprints,'softWire')
       }
       if(k==='blastFurnace'){addOnce(data.blueprints,'blastPlan');addOnce(data.learned,'furnace')}
       if(World.skills[k]?.building==='smithy')for(const p of World.parents(k))addOnce(data.learned,p)
     }
     data.forgeVersion=2
   }
   if(data.forgeVersion===2)data.forgeVersion=3;
   if(data.forgeVersion===3)data.forgeVersion=4;
   if(data.forgeVersion===4){
     // Preserve buildings the player paid for, including former expedition
     // unlocks. Scenery on the starting island is not a learned blueprint.
     const keep=k=>{if(!data.learned.includes(k))data.learned.push(k)};
     for(const o of data.objects)if(o.built&&Object.hasOwn(World.trees.cabin.nodes,o.kind))keep(o.kind);
     if(data.blueprints.includes('blueprint'))keep('factory');
     if(data.blueprints.includes('lens'))keep('greenhouse');
     if(data.learned.includes('saber')){keep('furnace');keep('sword')}
     data.forgeVersion=5
   }
   if(data.forgeVersion===5||data.forgeVersion===6){
     // Preserve paid research. Old evidence of finding a weapon is no longer a recipe.
     data.blueprints=data.blueprints.filter(id=>!World.hidden.includes(id)&&!World.diagrams.includes(id));
     for(const id of World.diagrams)if(data.learned.includes(World.diagramTargets[id]))data.blueprints.push(id);
     data.forgeVersion=7
   }
   assert(data.forgeVersion===7);
   // An unset slot uses the spell included with the magic book.
   for(const tool of World.casters){
     const slot=World.spellSlot(tool);
     if(data[slot]===undefined)data[slot]='pulse';
     const k=data[slot];
     assert(k==='pulse'||World.canCast(data,k))
   }
   assert(Number.isSafeInteger(World.cents(data.coins))&&World.cents(data.coins)/100===data.coins&&World.validSkills(data.learned,data.blueprints)&&data.learned.every(k=>!World.missingSkill(data,k)));
   if(data.gymLevels===undefined)data.gymLevels={};
   const legacyCosts=data.forgeLevels===undefined;
   if(legacyCosts)data.forgeLevels={};
   assert(data.forgeLevels&&typeof data.forgeLevels==='object'&&!Array.isArray(data.forgeLevels)&&
     Object.entries(data.forgeLevels).every(([k,n])=>World.canForge(k)&&World.knows(data,k)&&Number.isInteger(n)&&n>=0&&n<=World.maxForgeLevel));
   delete data.showPortrait; // Retire the HUD toggle without removing skin attachments.
   delete data.clock;delete data.lastWork; // Former resident production timer.
   data.cropTime??=36; // Saves before crop durations were recorded.
   return legacyCosts
 }
 function validateIsland(data){
   for(const [k,v] of Object.entries(World.initial())){
     if(k==='playerId')continue;
     const a=data[k];assert(a!=null&&typeof a===typeof v&&Array.isArray(a)===Array.isArray(v));
     if(typeof v==='number')assert(Number.isFinite(a)&&a>=0)
   }
   assert(Number.isInteger(data.level)&&data.level<World.islandLevels.length&&data.minute<1440&&data.shake<=100);
   delete data.job; // Retired player class. Resident work assignments are separate.
   assert(World.isCombatTool(data.weapon));
   Kitchen.migrate(data);
   assert(Kitchen.valid(data));
   assert(data.breadBuff===undefined||typeof data.breadBuff==='boolean');
   for(const owner of [data,data.expedition?.coop]){
     if(owner?.gymLevels!==undefined)assert(World.validGymLevels(owner,owner.gymLevels));
     if(owner?.dishBuff!==undefined)assert(!owner.breadBuff&&World.validDish(owner.dishBuff))
   }
   assert(Number.isSafeInteger(data.day)&&data.day>=1);
 }
 function validateTrade(data){
   const counts=(values,items)=>values&&typeof values==='object'&&!Array.isArray(values)&&
     Object.entries(values).every(([k,n])=>Object.hasOwn(items,k)&&Number.isSafeInteger(n)&&n>=0);
   const {day,bought,sales}=data.trade;
   assert(Number.isSafeInteger(day)&&day>=1&&day<=data.day&&counts(bought,World.shop)&&
     Array.isArray(sales)&&sales.length===4&&sales.every(a=>counts(a,World.sell)));
   assert(data.marketSeed===undefined||Number.isSafeInteger(data.marketSeed));
   assert(data.lastStall===undefined||Number.isSafeInteger(data.lastStall)&&data.lastStall>=0&&data.lastStall<1e9);
   const stock=data.trade.armSales;
   if(stock!==undefined){
     assert(stock&&!Array.isArray(stock)&&typeof stock==='object');
     for(const [id,items] of Object.entries(stock)){
       assert(/^[1-9]\d*$/.test(id));
       // Older shops stored just the item ids, one purchase per offer.
       if(Array.isArray(items))stock[id]=Object.fromEntries(items.map(k=>[k,1]));
       assert(counts(stock[id],World.sell)&&Object.values(stock[id]).every(n=>n<=World.stockMultiplier))
     }
   }
   World.tradeDay(data);
 }
 function validateOrders(data,legacyCosts){
   const filled={};
   for(const order of data.orders){
     assert(order&&typeof order.k==='string'&&!World.recipeLock(data,order.k)&&Number.isSafeInteger(order.n)&&order.n>=1&&
       order.n<=World.maxBatches&&Number.isSafeInteger(order.end)&&order.end>=0);
     if(legacyCosts&&weapons.includes(order.k))order.legacyCost=true;
     // Older collector orders paid steel. Refund their original inputs on cancellation.
     if(order.k==='collector'&&order.legacyCost===undefined)order.legacyCost=true;
     if(plans[order.k].goldIngot)assert(Number.isSafeInteger(order.cursedPaid)&&order.cursedPaid>=0&&
       order.cursedPaid<=plans[order.k].goldIngot*order.n);
     else assert(order.cursedPaid===undefined);
     if(order.ironPaid!==undefined)assert(order.k==='steel'&&Number.isSafeInteger(order.ironPaid)&&
       order.ironPaid>=0&&order.ironPaid<=plans.steel.ironOre*order.n);
     if(Inventory.gearSlot(order.k)&&order.qualities===undefined)
       order.qualities=Array.from({length:order.n},()=>Inventory.rollQuality(Math.random,World.forgeLevel(data,order.k)));
     if(order.qualities!==undefined)assert(Inventory.rolledEquipment(order.k)&&Array.isArray(order.qualities)&&
       order.qualities.length===order.n&&order.qualities.every(q=>Number.isInteger(q)&&Inventory.validQuality(order.k,q)));
      if(World.isAccessory(order.k))assert(Array.isArray(order.accessories)&&order.accessories.length===order.n&&
        order.accessories.every(i=>Inventory.validAccessory(i)&&i.k===order.k));
      else assert(order.accessories===undefined);
     const parts=Object.keys(plans[order.k]).filter(World.isAccessory);
     if(parts.length){
       assert(order.parts&&typeof order.parts==='object'&&!Array.isArray(order.parts)&&Object.keys(order.parts).length===parts.length);
       for(const id of parts)assert(Array.isArray(order.parts[id])&&order.parts[id].length===order.n*plans[order.k][id]&&
         order.parts[id].every(i=>i?.k===id&&Inventory.validAccessory(i)))
     }else assert(order.parts===undefined);
     // Preserve the duration of orders booked before recipe-specific timings.
     if(order.base===undefined)order.base=1350;
     assert(Number.isSafeInteger(order.base)&&order.base>0&&Number.isSafeInteger(order.base*order.n));
     const kind=World.recipeStation(order.k);
     filled[kind]=(filled[kind]||0)+1;assert(filled[kind]<=World.queueSize)
   }
 }
 function validateResidents(data,local){
   Characters.prepare(data,local);
   for(const f of data.friends){
     if(f.job==='wood'||f.job==='stone')f.job='idle';
     assert(f.job==='idle'||typeof f.job==='string'&&Object.hasOwn(World.jobs,f.job))
   }
 }
 function validateGoods(data,legacyCosts){
   const placed=o=>validPosition(o,data.level);
   const validLoot=b=>b&&Object.entries(b).every(([k,n])=>Object.hasOwn(db,k)&&Number.isSafeInteger(n)&&n>=0);
   assert(data.log.every(a=>a&&validLoot(a.loot)));
   assert(data.objects.every(o=>placed(o)&&Object.hasOwn(World.size,o.kind)&&
     (o.turn===undefined||Object.hasOwn(World.recipes,o.kind)&&Number.isInteger(o.turn)&&o.turn>=0&&o.turn<4)));
   // Refund only what was paid before the material costs increased.
   if(legacyCosts)for(const o of data.objects)if(o.built)o.legacyCost=true;
   World.markets(data);
   assert(data.displays.every(d=>placed(d)&&d.kind==='display'&&World.collectibles.includes(d.k)&&
     Number.isInteger(d.x)&&Number.isInteger(d.z)&&Number.isInteger(d.y)&&d.y>=0&&d.y<=6));
   assert(new Set(data.displays.map(d=>key(d.x,d.z))).size===data.displays.length);
   upgradeSupplies(data);
   for(const o of data.objects)if(o.kind==='warehouse'){
     assert(Number.isInteger(o.x)&&Number.isInteger(o.z)&&Number.isInteger(o.y)&&o.grid?.warehouse===true&&Inventory.valid(o.grid,null,true))
   }
   delete data.storage;delete data.storageDurability;delete data.nextSeed;
   // Drops have fractional positions up to the outer edge of a shoreline cell.
   assert(data.drops.every(d=>Number.isFinite(d?.x)&&Number.isFinite(d.z)&&
     placed({x:Math.round(d.x),z:Math.round(d.z)})&&d.manual===true&&Number.isInteger(d.y)&&d.y>=World.bottom&&d.y<=6&&
     validLoot(d.loot)&&Object.keys(d.loot).length===1&&Object.entries(d.loot).every(([k,n])=>n>0&&n<=Inventory.spec[k]?.max&&
       Inventory.validQuality(k,d.quality)&&Inventory.validPreparation(k,d)&&Inventory.validCatch(k,d)&&
       Inventory.validCondition({k,quality:d.quality,durability:d.durability})&&
       (k==='dish'?World.validDish(d.dish):d.dish===undefined)&&
        (!World.isAccessory(k)||Inventory.validAccessory({k,n,quality:d.quality,affixes:d.affixes}))&&
       (Inventory.spec[k].packType?d.packKey===k&&d.grid?.packType===Inventory.spec[k].packType&&Inventory.valid(d.grid,null,true):!d.packKey))));
   for(const d of data.drops){
     delete d.sourceId;
     if(!d.packKey)delete d.grid
   }
   assert(!Array.isArray(data.bag)&&validLoot(data.bag)&&Object.keys(data.bag).every(k=>Object.hasOwn(Inventory.spec,k)))
 }
 const validPosition=(o,level)=>Number.isFinite(o?.x)&&Number.isFinite(o?.z)&&!World.outside(o.x,o.z,level,1);
 function validateTerrain(data){
   assert(data.cropTime>0);
   for(const [id,p] of Object.entries(data.plots)){
     assert(validPosition(p,data.level)&&id===key(p.x,p.z)&&(p.plant===null||Object.hasOwn(World.seedFor,p.plant))&&Number.isFinite(p.age));
     if(data.cropTime!==World.cropTime)p.age=p.plant?min(1,max(0,p.age/data.cropTime))*World.cropTime:0
   }
   data.cropTime=World.cropTime;
   for(const [id,c] of Object.entries(data.edits))assert(/^-?[0-9]+,-?[0-9]+$/.test(id)&&Array.isArray(c)&&c.every((h,i)=>Number.isInteger(h)&&h>=World.bottom&&h<=6&&(!i||h>c[i-1])));
   if(Object.keys(data.finishes).length||Object.keys(data.shapes).length){
     const world=World.home(data);
     for(const [id,kind] of Object.entries(data.shapes)){
       const [x,z,y]=id.split(',').map(Number),col=world.get(x,z);
       assert(id===World.finishKey(x,z,y)&&[x,z,y].every(Number.isInteger)&&
         col?.includes(y)&&!col.includes(y+1)&&y>World.bottom&&!World.protectedCell(x,z)&&
         data.plots[key(x,z)]?.y!==y&&typeof kind==='string'&&
         (kind==='slab'?World.knows(data,'shapeSlab'):Object.hasOwn(World.stairDirs,kind)&&World.knows(data,'shapeStairs')))
     }
     for(const [id,kind] of Object.entries(data.finishes)){
       const [x,z,y]=id.split(',').map(Number);
       assert(id===World.finishKey(x,z,y)&&[x,z,y].every(Number.isInteger)&&
         world.get(x,z)?.includes(y)&&y>World.bottom&&typeof kind==='string'&&
         Object.hasOwn(World.surfaces,kind)&&World.knows(data,World.surfaces[kind].skill))
     }
   }
 }
 // Decode in place. Only local and authenticated profiles may resume a trip.
 function decode(data,local=false){
   const legacyCosts=upgradeIsland(data,local);
   validateIsland(data);
   validateTrade(data);
   validateOrders(data,legacyCosts);
   validateResidents(data,local);
   validateGoods(data,legacyCosts);
   validateTerrain(data);
   return Inventory.prepare(data)
 }
 function load(){try{return decode(JSON.parse(localStorage.getItem(SAVE)),true)}catch{return Inventory.prepare(World.initial())}}
 function persist(data){
   localStorage.setItem(SAVE,JSON.stringify(window.PortraitStore?PortraitStore.snapshot(data):data))
 }
 return {SAVE,decode,load,persist,spillSupplies}
})();
