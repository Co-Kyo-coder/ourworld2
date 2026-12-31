// Version migration and validation shared by local, cloud and imported islands.
window.IslandSave=(()=>{
 'use strict';
 const {max,min}=Math;
 const {db,key,weaponDesigns,plans}=World;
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
   for(const owner of [trip.run,trip.coop]){
     delete owner?.loot?.ingot;
     if(Array.isArray(owner?.recovered))owner.recovered=owner.recovered.filter(keep)
   }
   for(const floor of rows(trip.floors)){
     cleanDrops(floor);
     // Empty containers keep their change record so they cannot respawn loot.
     for(const change of rows(floor?.changes))cleanLoot(change?.[1])
   }
 }
 // Overflow from old 5-per-cell stacks must live in the world, never in
 // a bigger invisible backpack. Keep a suspended raid's personal cargo
 // separate from that player's finds when assigning the new item IDs.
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
 function upgradeSupply(data,k,groups){
   const trip=data.expedition,split=p=>Inventory.unpackSupply(p,k);
   for(const island of [data,trip?.hostIsland]){
     if(!island)continue;
     for(const o of island.objects)if(o.kind==='warehouse')spillSupplies(island.drops,k,split(o.grid));
     for(const d of island.drops.slice()){
       if(d.parcel)continue;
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
   for(const [owner,party] of groups)upgradeCarriedSupply(trip,floor,k,owner,party)
 }
 function upgradeCarriedSupply(trip,floor,k,r,party){
   const legacy=i=>i?.k===k&&i.durability===undefined;
   if(party.some(([s,p])=>s.pack.items.some(legacy)||p.items.some(legacy))){
     const entries=party.map(([s,p,a])=>{
       Inventory.unpackSupply(p,k);Inventory.unpackSupply(s.pack,k);
       return {s,p,a,base:s.pack.items.filter(i=>i.k===k),items:p.items.filter(i=>i.k===k)}
     });
     const shared=r.loot[k]||0,kept=min(shared,...entries.map(e=>e.items.length));
     const ids=Array.from({length:kept},()=>++trip.sharedId);
     if(kept<shared){
       spillSupplies(floor.drops,k,shared-kept,party[0][2]);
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
 const validLoot=b=>b&&Object.entries(b).every(([k,n])=>Object.hasOwn(db,k)&&Number.isSafeInteger(n)&&n>=0);
 function upgradeSupplies(data){
   const trip=data.expedition,r=trip?.run,guest=trip?.coop;
   // Old saves recorded one set of finds in both packs. Migrate those
   // together before restoreRaid separates them. New saves already have
   // independent counts, even when one player's loot table is empty.
   const local=[[data,r?.pack,trip?.p]],groups=[[r,local]];
   if(guest?.cargo){
     const remote=[guest,guest.cargo,trip.peer];
     if(guest.loot==null)local.push(remote);
     else groups.push([guest,[remote]])
   }
   if(r?.pack){
     trip.sharedId??=0;
     for(const [owner] of groups){
       assert(typeof owner.loot==='object'&&!Array.isArray(owner.loot)&&validLoot(owner.loot));
       owner.knifeLoot??={};
       assert(typeof owner.knifeLoot==='object'&&!Array.isArray(owner.knifeLoot)&&Object.entries(owner.knifeLoot).every(([key,n])=>{
         const [k,q]=key.split(':'),quality=World.isKnife(k)?+q:undefined;
         const item={k,quality,coating:key.endsWith(':p')?1:undefined};
         return World.recoverable(k)&&Inventory.validQuality(k,quality)&&Inventory.validCoating(k,item)&&
           Inventory.stackKey(item)===key&&Number.isSafeInteger(n)&&n>=0
       }));
       // Older raids tracked uncoated arrows only in the per-type totals.
       for(const k of World.arrowOrder)if(owner.loot[k]){
         owner.knifeLoot[k]??=owner.loot[k]-(owner.knifeLoot[k+':p']||0);
         assert(owner.knifeLoot[k]>=0&&owner.knifeLoot[k]+(owner.knifeLoot[k+':p']||0)===owner.loot[k])
       }
       assert(owner.recovered==null||Array.isArray(owner.recovered))
     }
   }
   for(const k of Inventory.legacyStacks)upgradeSupply(data,k,groups);
   if(!r?.pack)return;
   for(const [owner,party] of groups)upgradeGear(trip,owner,party)
 }
 function upgradeGear(trip,r,party){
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
 // Keep paid research and individual placements for a future reactivation.
 // Dormant buildings must not reserve terrain or appear on a guest's island.
 function pauseGreenhouse(data){
   const objects=data.objects.filter(o=>o.kind==='greenhouse');
   const learned=data.learned.includes('greenhouse')||(data.forgeVersion??1)<=4&&
     (data.blueprints?.includes('lens')||objects.some(o=>o.built));
   if(learned||objects.length){
     data.pausedGreenhouse={learned,objects};
     data.objects=data.objects.filter(o=>o.kind!=='greenhouse')
   }
   const host=data.expedition?.hostIsland;
   if(Array.isArray(host?.objects))host.objects=host.objects.filter(o=>o.kind!=='greenhouse')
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
   if(data.displayVersion===undefined)data.displayVersion=0;
   assert(data.displayVersion===0||data.displayVersion===1);
   if(data.finishes===undefined)data.finishes={};
   if(data.shapes===undefined)data.shapes={};
   if(data.shake===undefined)data.shake=100;
   if(data.reduceFlash===undefined)data.reduceFlash=false;
   if(data.dynamicLighting===undefined)data.dynamicLighting=true;
   for(const {flag} of Object.values(World.gearVisibility)){
     if(data[flag]===undefined)data[flag]=false
   }
   if(data.learned===undefined)data.learned=[];
   assert(Array.isArray(data.learned));
   pauseGreenhouse(data);
   data.learned=World.migrateSkills(data.learned);
   const visitor=data.expedition?.coop;
   if(Array.isArray(visitor?.learned))visitor.learned=World.migrateSkills(visitor.learned);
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
   if(World.knows(data,'metallurgy'))assert(data.level>=World.skills.metallurgy.level);
   if(data.expansionEnd!==undefined)assert(data.level+1<World.islandLevels.length&&
     Number.isSafeInteger(data.expansionEnd)&&data.expansionEnd>0);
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
   const stage=data.trade.gearStage;
   assert(stage===undefined||Number.isSafeInteger(stage)&&stage>=1&&stage<=World.marketStage(data));
   assert(data.trade.gearGold===undefined||typeof data.trade.gearGold==='boolean'&&
     (!data.trade.gearGold||World.charted(data,'goldChart')));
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
     assert(order&&typeof order.k==='string'&&!World.recipeLock(data,order.k,true)&&Number.isSafeInteger(order.n)&&order.n>=1&&
       order.n<=World.maxBatches&&Number.isSafeInteger(order.end)&&order.end>=0);
     if(legacyCosts&&weaponDesigns.includes(order.k))order.legacyCost=true;
     // Older collectors paid steel, liquids used no water and knife composites
     // had no second-stage ingredients. Only refund materials actually paid.
     if((order.k==='collector'||plans[order.k].waterJug||World.accessories[order.k]?.legacy)&&order.legacyCost===undefined)order.legacyCost=true;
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
 // An older save tracked only the last collection and a fixed bonus every
 // eight cycles. Keep what the player had earned at their last save. Time
 // after that timestamp uses the new capacity and deterministic loot rolls.
 function upgradeWorksite(o,savedAt){
   if(o.kind==='expeditionPost'||o.siteSeed!=null||o.workSince==null)return;
   const {main}=World.worksiteRecipes[o.kind],bonus=o.kind==='quarry'?'ironOre':'pineSeed';
   const at=max(o.workSince,savedAt??o.workSince),stock=o.siteStock??={};
   const elapsed=at-o.workSince+(o.workProgress||0);
   const made=min(max(0,64-(stock[main]||0)),Math.floor(elapsed/World.siteInterval));
   const cycles=(o.sitePhase||0)+made;
   stock[main]=(stock[main]||0)+made;
   if(cycles>=8)stock[bonus]=min(64,(stock[bonus]||0)+Math.floor(cycles/8));
   o.sitePhase=cycles%8;
   o.workProgress=stock[main]>=64?0:elapsed%World.siteInterval;
   o.siteSeed=(Math.imul(o.site,2654435761)^o.workSince)>>>0;
   o.workSince=at
 }
 function validateExpeditionPost(o,data){
   assert(o.siteStock===undefined&&o.sitePhase===undefined);
   assert(o.workSince===undefined||o.siteSeed!==undefined&&o.postProgress!==undefined);
   if(o.postProgress!==undefined){
     const {blueprints,cleared}=o.postProgress;
     assert(Array.isArray(blueprints)&&blueprints.length<=World.routeItems.length&&
       blueprints.every(id=>World.routeItems.includes(id)&&World.charted(data,id)));
     assert(Array.isArray(cleared)&&cleared.length<=World.storyRoutes.length&&
       cleared.every(id=>World.storyRoutes.includes(id)&&data.cleared.includes(id)))
   }
   if(o.postStock===undefined)return;
   assert(Array.isArray(o.postStock)&&o.postStock.length<=World.expeditionCapacity);
   for(const batch of o.postStock){
     assert(Array.isArray(batch)&&batch.length>0&&batch.length<=World.postDraws);
     for(const item of batch){
       const {k,n,quality}=item;
       assert(typeof k==='string'&&Object.hasOwn(Inventory.spec,k)&&World.postEligible(k,data));
       assert(Number.isInteger(n)&&n>0&&n<=Inventory.spec[k].max);
       assert(Inventory.graded(k)===(quality!==undefined)&&Inventory.validQuality(k,quality));
       assert(World.isAccessory(k)?Inventory.validAccessory(item):item.affixes===undefined);
       assert(Object.keys(item).every(field=>['k','n','quality','affixes'].includes(field)))
     }
   }
 }
 function validateWorksites(data){
   assert(data.lastSite===undefined||Number.isSafeInteger(data.lastSite)&&data.lastSite>=0&&data.lastSite<1e9);
   const sites=new Map();
   for(const o of data.objects)if(World.isWorksite(o.kind)){
     const post=o.kind==='expeditionPost';
     assert(Number.isInteger(o.site)&&o.site>0&&o.site<1e9&&!sites.has(o.site));
     assert(o.workSince===undefined||Number.isSafeInteger(o.workSince)&&o.workSince>=0);
     assert(o.workProgress===undefined||Number.isInteger(o.workProgress)&&o.workProgress>=0&&o.workProgress<(post?World.expeditionInterval:World.siteInterval));
     assert(o.sitePhase===undefined||Number.isInteger(o.sitePhase)&&o.sitePhase>=0&&o.sitePhase<8);
     assert(o.siteSeed===undefined||Number.isInteger(o.siteSeed)&&o.siteSeed>=0&&o.siteSeed<=0xffffffff);
     if(post)validateExpeditionPost(o,data);
     else if(o.siteStock!==undefined){
       const {main,bonuses}=World.worksiteRecipes[o.kind];
       assert(o.siteStock&&typeof o.siteStock==='object'&&!Array.isArray(o.siteStock));
       for(const [k,n] of Object.entries(o.siteStock))assert((k===main||Object.hasOwn(bonuses,k))&&Number.isInteger(n)&&n>=0&&n<=World.siteCapacity)
     }
     sites.set(o.site,o)
   }
   // Only the resident assigned to this exact building can run its clock.
   for(const f of data.friends)if(World.isWorksite(f.job)){
     const o=sites.get(f.site);
     assert(o?.kind===f.job&&o.workSince!==undefined);
     sites.delete(f.site)
   }
   for(const o of sites.values())assert(o.workSince===undefined)
 }
 // Old tanks made one portion per jug. Preserve the stock at the last save,
 // then count offline production at the new rate. Spill excess at spawn in
 // normal stacks so the reduced capacity never destroys a player's salt.
 const oldSaltCapacity=64;
 function upgradePurifier(o,data){
   if(o.saltPhase!==undefined)return;
   const {count}=World.purifierState(o,data.cropSavedAt??o.waterSince);
   const stock=min(oldSaltCapacity,max(0,count+(o.saltOffset??0)));
   o.saltPhase=count%2;
   o.saltOffset=min(stock,World.saltCapacity)-Math.ceil(count/2);
   const stack=Inventory.spec.salt.max;
   for(let n=stock-World.saltCapacity;n>0;n-=stack){
     data.drops.push({x:0,z:1,y:0,manual:true,loot:{salt:min(n,stack)}})
   }
 }
 function validateCasino(o,data){
   const last=o.casinoLast,prize=o.casinoPending;
   assert(World.isCasino(o.kind)&&typeof last?.label==='string'&&last.label.length<=120);
   if(o.kind==='slotMachine')assert(Array.isArray(last.reels)&&last.reels.length===3&&
     last.reels.every(k=>['shell','anchor','beacon'].includes(k)));
   else assert(Number.isInteger(last.number)&&last.number>=0&&last.number<=36);
   if(prize===undefined)return;
   assert(Array.isArray(prize)&&(prize.length===1||prize.length===2));
   for(const item of prize){
     assert(item?.n===1&&World.postEligible(item.k,data));
     if(World.isAccessory(item.k))assert(Inventory.validAccessory(item)&&item.quality>=2&&
       Object.keys(item).every(key=>['k','n','quality','affixes'].includes(key)));
     else assert(World.accessoryPlans.includes(item.k)&&Object.keys(item).every(key=>key==='k'||key==='n'))
   }
   if(prize.length===2)assert(prize[0].quality===Inventory.gold&&prize[1].k===prize[0].k+'Plan')
 }
 function validateGoods(data,legacyCosts){
   const placed=o=>validPosition(o,data.level);
   assert(data.log.every(a=>a&&validLoot(a.loot)));
   assert(data.objects.every(o=>placed(o)&&Object.hasOwn(World.size,o.kind)&&
     (o.kind!=='waterPurifier'||Number.isSafeInteger(o.waterSince)&&o.waterSince>=0&&
       (o.saltPhase===undefined||o.saltPhase===0||o.saltPhase===1)&&
       (o.saltOffset===undefined||Number.isInteger(o.saltOffset)&&
         Math.abs(o.saltOffset)<=(o.saltPhase===undefined?oldSaltCapacity:World.saltCapacity)))&&
     (o.turn===undefined||Object.hasOwn(World.recipes,o.kind)&&Number.isInteger(o.turn)&&o.turn>=0&&o.turn<4)));
   // Refund only what was paid before the material costs increased.
   if(legacyCosts)for(const o of data.objects)if(o.built)o.legacyCost=true;
   World.markets(data);
   validateWorksites(data);
   assert(Pets.valid(data));
   for(const o of data.objects)if(o.casinoLast!==undefined||o.casinoPending!==undefined)validateCasino(o,data);
   assert(data.displays.every(d=>placed(d)&&d.kind==='display'&&World.collectibles.includes(d.k)&&
     (d.packed===undefined||typeof d.packed==='boolean')&&
     Number.isInteger(d.x)&&Number.isInteger(d.z)&&Number.isInteger(d.y)&&d.y>=0&&d.y<=6));
   assert(new Set(data.displays.map(d=>key(d.x,d.z))).size===data.displays.length);
   upgradeSupplies(data);
   for(const o of data.objects)if(o.kind==='warehouse'){
     assert(Number.isInteger(o.x)&&Number.isInteger(o.z)&&Number.isInteger(o.y)&&o.grid?.warehouse===true&&Inventory.valid(o.grid,null,true))
   }
   delete data.storage;delete data.storageDurability;delete data.nextSeed;
   // Drops have fractional positions up to the outer edge of a shoreline cell.
   for(const d of data.drops){
     assert(Number.isFinite(d?.x)&&Number.isFinite(d.z)&&placed({x:Math.round(d.x),z:Math.round(d.z)})&&
       d.manual===true&&Number.isInteger(d.y)&&d.y>=World.bottom&&d.y<=6&&validLoot(d.loot));
     delete d.sourceId;
     if(d.parcel===true){
       // A shipment keeps each copy and its condition, even after a partial pickup.
       assert(!d.kind&&!d.delivery&&!d.packKey&&!d.nearby&&!d.corpse&&!d.grid?.warehouse&&!d.grid?.packType&&
         Inventory.valid(d.grid,d.loot,true)&&d.grid.items.length>0);
       continue
     }
     assert(d.parcel===undefined&&Object.keys(d.loot).length===1);
     const [[k,n]]=Object.entries(d.loot);
     assert(n>0&&n<=Inventory.spec[k]?.max&&
       Inventory.validQuality(k,d.quality)&&Inventory.validPreparation(k,d)&&Inventory.validCatch(k,d)&&
       Inventory.validCondition({k,quality:d.quality,durability:d.durability,coating:d.coating,spell:d.spell})&&
       (k==='dish'?World.validDish(d.dish):d.dish===undefined)&&
       (!World.isAccessory(k)||Inventory.validAccessory({k,n,quality:d.quality,affixes:d.affixes}))&&
       (Inventory.spec[k].packType?d.packKey===k&&d.grid?.packType===Inventory.spec[k].packType&&Inventory.valid(d.grid,null,true):!d.packKey));
     if(!d.packKey)delete d.grid
   }
   assert(!Array.isArray(data.bag)&&validLoot(data.bag)&&Object.keys(data.bag).every(k=>Object.hasOwn(Inventory.spec,k)))
 }
 const validPosition=(o,level)=>Number.isFinite(o?.x)&&Number.isFinite(o?.z)&&!World.outside(o.x,o.z,level,1);
 function validateTerrain(data){
   assert(data.cropTime>0);
   assert(data.cropSavedAt===undefined||Number.isSafeInteger(data.cropSavedAt)&&data.cropSavedAt>=0);
   for(const [id,p] of Object.entries(data.plots)){
     assert(validPosition(p,data.level)&&id===key(p.x,p.z)&&(p.plant===null||Object.hasOwn(World.seedFor,p.plant))&&Number.isFinite(p.age));
     if(data.cropTime!==World.cropTime)p.age=p.plant?min(1,max(0,p.age/data.cropTime))*World.cropTime:0
   }
   data.cropTime=World.cropTime;
   for(const [id,c] of Object.entries(data.edits))assert(/^-?[0-9]+,-?[0-9]+$/.test(id)&&Array.isArray(c)&&c.every((h,i)=>Number.isInteger(h)&&h>=World.bottom&&h<=6&&(!i||h>c[i-1])));
   // Only old islands need more room. A later drop beside a properly
   // placed display must never cause it to be boxed on the next load.
   const expand=data.displayVersion?[]:data.displays.filter(d=>{
     const {w,h}=World.displayArea(d);
     return w>1||h>1
   });
   if(expand.length||Object.keys(data.finishes).length||Object.keys(data.shapes).length){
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
     // Reserve every original tile before expanding in save order. Once
     // boxed, a piece keeps its identity and stays boxed until collected.
     for(const d of expand)d.packed=true;
     for(const d of expand){
       delete d.packed;
       if(World.displayError(data,world,d,d.x,d.z,d.y))d.packed=true
     }
   }
   data.displayVersion=1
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
   for(const o of data.objects){
     if(o.kind==='waterPurifier')upgradePurifier(o,data);
     else if(World.isWorksite(o.kind))upgradeWorksite(o,data.cropSavedAt)
   }
   return Inventory.prepare(data)
 }
 function load(){try{return decode(JSON.parse(localStorage.getItem(SAVE)),true)}catch{return Inventory.prepare(World.initial())}}
 function persist(data){
   localStorage.setItem(SAVE,JSON.stringify(window.PortraitStore?PortraitStore.snapshot(data):data))
 }
 return {SAVE,decode,load,persist,spillSupplies}
})();
