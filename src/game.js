// Simulation runs locally in solo play and on the island owner's client in co-op.
window.Game=(()=>{
 'use strict';
 const {max,min,round:R,hypot,floor,cos,sin}=Math;
 const {db,add,key,afford,dist,recipes,weapons,potions,plans,isHomeDoor}=World;
 const {SAVE,decode,load,persist,spillSupplies}=IslandSave;
 const {rolledEquipment}=Inventory;
 const actor=(x,z,hp=100,owner)=>({x,z,y:0,lift:0,vy:0,dx:.716,dz:.698,leanX:0,leanZ:0,moving:false,attack:0,hurt:0,hp,maxHp:hp,inv:0,energy:World.maxEnergy(owner?.pack,owner),mana:World.maxMana(owner?.pack,owner),dash:0});
 // Residents walk on the island's ground level. Half-tile steps catch rails
 // between cell centres, including the off-grid fences on the starting island.
 function residentRoutes(w){
   const rows=new Map();
   const directions=[[.5,0],[-.5,0],[0,.5],[0,-.5],[.5,.5],[.5,-.5],[-.5,.5],[-.5,-.5]];
   function free(x,z){
     if(w.floor(x,z,-1)!==0)return false;
     const o=w.obstacle(x,z,.14);
     return !o||o.y>2
   }
   function node(x,z){
     // A neighbour is visited from several directions. Index both half-tile
     // coordinates numerically and cache blocked cells as null.
     let row=rows.get(z);
     if(!row)rows.set(z,row=new Map());
     let point=row.get(x);
     if(point===undefined){
       point=free(x,z)?{x,z}:null;
       row.set(x,point)
     }
     return point
   }
   function neighbors(p){
     if(p.near)return p.near;
     const {x,z}=p,near=[];
     for(const [dx,dz] of directions){
       // Both sides of a diagonal must be open. Never cut a fence corner.
       if(dx&&dz&&(!node(x+dx,z)||!node(x,z+dz)))continue;
       const q=node(x+dx,z+dz);
       if(q)near.push(q)
     }
     return p.near=near
   }
   function path(from,goal){
     // After a layout change a resident may be partway between two nodes.
     let start=node(R(from.x*2)/2,R(from.z*2)/2);
     if(!start){
       const x=floor(from.x*2)/2,z=floor(from.z*2)/2;
       start=[node(x,z),node(x+.5,z),node(x,z+.5),node(x+.5,z+.5)]
         .filter(Boolean).sort((a,b)=>dist(a,from)-dist(b,from))[0]
     }
     // Only recover a position invalidated by building or digging underfoot.
     if(!free(from.x,from.z)){
       start??=node(0,1);
       if(start){from.x=start.x;from.z=start.z}
     }
     if(!start)return [];
     const end=node(R(goal.x*2)/2,R(goal.z*2)/2);
     const queue=[start],prev=new Map([[start,null]]);
     let best=start,score=dist(start,goal);
     for(let i=0;i<queue.length;i++){
       const p=queue[i];
       if(p===end){best=p;break}
       // A blocked destination or sealed garden should still give the
       // resident somewhere reachable to walk instead of pushing a wall.
       const d=dist(p,goal);
       if(d<score){best=p;score=d}
       for(const q of neighbors(p))if(!prev.has(q)){prev.set(q,p);queue.push(q)}
     }
     const steps=[];
     for(let p=best;p;p=prev.get(p))if(p.x!==from.x||p.z!==from.z)steps.push({x:p.x,z:p.z});
     return steps
   }
   return {world:w,path}
 }
 const seating=['sofa','chair','bench'];
 const isBoardingPoint=kind=>kind==='dock'||kind==='boat';
 const actions={
   dropped:['bag','查看物资'],firstaid:['med','搜查急救箱'],locker:['search','搜查补给柜'],recorder:['monitor','读取气象数据'],
   microscope:['flask','分析冰芯'],receiver:['monitor','检查接收机'],freezer:['flask','取出样品'],
   monitor:['heart','取医疗物资'],dynamo:['bolt','拆取零件'],container:['search','搜查'],
   hatch:['lift','进入研究院'],lift:['lift','返回地面'],door:['lock','开门'],exit:['exit','撤离'],
   npc:['people','交谈'],radio:['monitor','收听电台'],friend:['heart','救援'],revive:['med','扶起队友'],
   tower:['map','航线科技树'],
   lamp:['carry','查看路灯'],fence:['carry','查看木栅栏'],pine:['axe','伐木'],apple:['axe','采集苹果树'],
   bush:['herb','采集灌木'],rock:['pick','采石'],ore:['pick','采矿']
 };
 const gravity=31.5,jumpSpeed=9;
 // Keep the dash field on the wire. Integrate distance from the roll clock,
 // so short and long frames cover the same ground before collision checks.
 const rollTime=.34,rollLength=2.1,rollDistance=t=>rollLength*t*(1.7-t*(.5+.2*t));
 const reconnectMs=180000;
 // Identical motion on either screen. Only stepWork can commit an action.
 function workPose(a,progress){
   a.progress=min(1,progress);
   if(!a.hold)return;
   if(a.progress+1e-9>=a.impact){
     a.progress=max(a.progress,a.impact);
     a.swing=.5+.5*(a.progress-a.impact)/(1-a.impact)
   }else a.swing=(a.progress*(a.hold-.5)/a.impact)%1
 }
 function create(canvas,{vision,rescueRandom=Math.random,resume=false,profile}={}){
   const own=profile?(profile.island||Inventory.prepare(World.initial())):load(),view=View.create(canvas),checkpoint=own.expedition;
   delete own.expedition;
   // Restore crop progress once per session. Decode is also used for profile
   // validation, so merely inspecting a save must not age its crops.
   const cropsAway=new Set();
   function resumeCrops(now=Date.now()){
     const elapsed=max(0,floor((now-(own.cropSavedAt??now))/1000));
     if(own.cropSavedAt==null||now<own.cropSavedAt||elapsed)own.cropSavedAt=now;
     if(!elapsed)return;
     const farmers=World.jobCount(own,'farm');
     for(const plot of Object.values(own.plots)){
       if(!plot.plant)continue;
       if(farmers)plot.water=true;
       if(plot.water)plot.age=min(World.cropTime,plot.age+elapsed)
     }
   }
   resumeCrops();
   const skin=id=>Characters.face(own,id);
   let g={s:own,own,task:null,carry:null,display:null,w:World.home(own),p:actor(0,1,World.health(own),own),view,t:0,run:null,peer:null,guest:false,locals:[],hover:null,tool:own.weapon,build:null,buildGroup:'',finishType:null,weapon:own.weapon,skin,get mySkin(){return skin(own.playerId??0)},peerSkin:null,seed:'seed',notice:()=>{},menu:()=>{},dirty:()=>{},share:()=>{},send:()=>{},coop:null,rev:1,
     paused:false,modal:false,get inputLocked(){return this.paused||this.modal}};
   // Visits and hidden tabs can overlap. Credit the time away once, after
   // both have ended, even if the browser saved the island in the meantime.
   g.setCropsAway=(reason,away)=>{
     if(away){
       if(!cropsAway.size)own.cropSavedAt=Date.now();
       cropsAway.add(reason)
     }else if(cropsAway.delete(reason)&&!cropsAway.size){
       resumeCrops();
       g.rev++;view.invalidate();g.dirty()
     }
   };
   g.profile=profile;
   g.bindings=Keybinds.create();
   const homeKey=tool=>g.bindings.slot(Inventory.homeKey(own,tool));
   g.fishing=null;
   g.kitchen=Kitchen.attach(g);
   g.needsHerbalist=()=>!World.hasHerbalist(own)||!!g.peer&&!g.coop?.hasHerbalist;
   const sight=g.sight=Vision.create(g,vision);
   const residentName=g.residentName=id=>g.s.characters?.[id]?.name||g.skin(id).name;
   g.renameResident=(id,name)=>{
     try{Characters.rename(g,id,name);return true}
     catch(e){msg(e.message,{people:null});return false}
   };
   const msg=(t,cue,brief)=>g.notice(t,cue,brief),snd=id=>Sound.play(id);
   // The tile beside the protected spawn may have been built on or dug out.
   const visitor=()=>actor(g.w.floor(1.2,1)===0&&!g.w.obstacle(1.2,1,.14)?1.2:0,1);
   // Trial combat can spend ammo, wear equipment and change the selected weapon.
   // Keep the original island for saves and exports, including portrait identities.
   let trialHome;
   function trialSnapshot(){
     for(const k of ['audio','musicVolume','effectsVolume','shake','dynamicLighting','reduceFlash'])trialHome[k]=own[k];
     return trialHome
   }
   function save(closing=false){
     // pagehide/visibilitychange may run after the replacement save is committed.
     if(g.restoring)return false;
     const start=g.trace?.active?performance.now():null;
     try{
       if(!cropsAway.size)own.cropSavedAt=Date.now();
       const data=resume&&g.run&&!trialHome?{...own,expedition:snapshotRaid()}:g.homeSnapshot();
       if(profile){if(profile.save(data,closing)===false)return false}
       else persist(data);
       g.failed=false;return true
     }
     catch{if(!g.failed){g.failed=true;msg('本地存档空间不足，请导出存档备份')}return false}
     finally{g.trace?.cost('save',start)}
   }
   function changed(rebuild=false){
     if(rebuild){
       const start=g.trace?.active?performance.now():null;
       g.w=World.home(own);g.rev++;
       g.trace?.cost('world',start);
       // A dropped item follows a dug-out floor, and cannot be buried by a new building.
       for(const d of own.drops){
         const y=g.w.floor(d.x,d.z,d.y);
         if(y==null||!openFloor(d.x,d.z,y))Object.assign(d,dropPoint(g.p));
         else d.y=y
       }
     }
     save();g.dirty()
   }
   function stopMotion(p){
     Object.assign(p,{dash:0,dashBuffer:0,jumpBuffer:0,lift:0,vy:0,leanX:0,leanZ:0,
       skateX:0,skateZ:0,pushX:0,pushZ:0,moving:false})
   }
   const returnHome=p=>{stopMotion(p);return Object.assign(p,{x:0,z:1,y:0})};
   const shaping=()=>g.tool==='hammer'&&g.buildGroup==='塑造';
   function buildError(tile){
     if(shaping())return shapeError(shapeTarget(tile));
     const {x,z}=workTarget(tile);
     return World.buildError(own,g.w,g.p,g.build,x,z,g.peer,g.locals,g.buildTurn)
   }
   g.canTurnPlacement=()=>!g.run&&!g.guest&&!g.display&&
     (g.tool==='hammer'&&Object.hasOwn(recipes,g.build)||g.tool==='carry'&&Object.hasOwn(recipes,g.carry?.kind));
   g.placementTurn=tile=>{
     const c=g.carry,turn=c?c.turn:g.buildTurn;
     if(turn!=null)return turn;
     if(!tile)return c?.o?g.w.turnOf(c.o):0;
     return g.w.turnAt(c?.kind||g.build,tile.x,tile.z,g.w.floor(tile.x,tile.z),c?.o)
   };
   g.rotatePlacement=()=>{
     if(!g.canTurnPlacement()||g.inputLocked||g.task&&!g.task.hit&&g.task.mode!=='take')return;
     const tile=g.pointerEvent&&view.pointer(g.pointerEvent,g.p.y);
     const turn=(g.placementTurn(tile)+1)%4;
     if(g.carry)g.carry.turn=turn;
     else g.buildTurn=turn;
     snd('click');g.dirty()
   };
   const has=kind=>own.objects.some(o=>kind==='cabin'?World.isCabin(o.kind):o.kind===kind);
   const pack=()=>g.run?.pack||own.pack;
   // Keep the offline switch out of the island and expedition snapshots.
   g.canGodMode=()=>(window.Net?.standalone===true||window.location?.protocol==='file:')&&
     !window.Net?.state?.online&&!g.profile&&!g.guest&&!g.peer&&!g.coop&&!g.roomKey&&!g.reconnect;
   g.godMode=false;
   function restoreVitals(){
     g.p.hp=g.p.maxHp;g.p.energy=World.maxEnergy(pack(),own);g.p.mana=World.maxMana(pack(),own)
   }
   g.setGodMode=enabled=>{
     g.godMode=!!enabled&&g.canGodMode();
     if(g.godMode)restoreVitals()
   };
   g.canTravelAll=()=>g.godMode&&g.canGodMode();
   g.routeAccess=(map,guest=false)=>{
     if(map.trial&&(guest||!window.TIDEHAVEN_OFFLINE||!g.canGodMode()))return {lock:'仅限离线单人试玩',temporary:false};
     const required=World.routeLock(map,own,!guest&&g.peer?g.coop:null);
     const temporary=!!required&&!guest&&g.canTravelAll();
     return {lock:temporary?'':required,temporary}
   };
   const partnerPack=()=>g.peer&&g.coop?.cargo;
   const groundDrops=()=>g.run?.drops||g.s.drops;
   // On the host, each travelling pack has its own ledger. The guest sees
   // only its own ledger in g.run, just like a solo player.
   const raidCargo=owner=>g.run&&(owner===own?g.run:owner);
   const stock=(owner,k)=>(owner.bag[k]||0)+(raidCargo(owner)?.loot?.[k]||0);
   g.setGearHidden=(part,hidden)=>{
     if(typeof part!=='string'||!Object.hasOwn(World.gearVisibility,part)||typeof hidden!=='boolean')return false;
     const key=World.gearVisibility[part].flag;
     if(own[key]!==hidden){own[key]=hidden;save();g.dirty()}
     return true
   };
   // Filter only the model. Inventory, defence and capacity use the actual pack.
   function playerGear(peer=false){
     if(peer&&g.guest)return g.remoteGear||{};
     const p=peer?(g.run?partnerPack():g.coop?.pack):pack();
     const prefs=peer?g.remoteVisibility:own;
     const visible={...p?.gear,back:prefs?.hideBackpack?'none':p?.type||'none'};
     if(prefs?.hideHelmet)delete visible.head;
     if(prefs?.hideEquipment)delete visible.body;
     if(World.hasAccessory(p,'frostPupil'))visible.frostPupil=true;
     const owner=peer?g.coop:own;
     const main=Inventory.mounted(p,'main')?.k,off=Inventory.mounted(p,'off')?.k,sling=Inventory.mounted(p,'sling')?.k;
     if(main||off||sling){
       const active=owner?.weaponGroup;
       visible.mounts={main,off,sling,active,offhand:active==='waist'?owner.offhand:undefined}
     }
     return visible
   }
   function heldWeapon(peer=false){
     if(g.run)return null;
     const state=peer?(g.guest?g.remoteHand:g.coop):hand();
     const k=peer&&!g.guest?state?.weapon:state?.tool;
     return !state?.held&&!state?.job&&weapons.includes(k)?k:null
   }
   // A stowed torch stays dark. Both visibility and wear follow the same
   // hands, including when the other player is using a tool on the island.
   g.torchLit=(peer=false)=>{
     const p=peer?g.peer:g.p;
     if(!p||p.hp<=0||p.gather||p.itemUse)return false;
     if(peer&&g.guest){
       const main=g.run?g.peerWeapon:heldWeapon(true);
       return main==='torch'||!!main&&g.remoteGear?.mounts?.offhand==='torch'
     }
     const owner=peer?g.coop:own;
     if(owner?.weapon!=='torch'&&owner?.offhand!=='torch')return false;
     return !!g.run||(peer?!g.remote?.repairing:heldWeapon()===owner.weapon)
   };
   // Bag IDs survive moves. Two weapons of the same kind can have different
   // condition, so only fall back to another copy when this one is gone.
   function activePack(owner){return owner===own?pack():partnerPack()||owner?.pack}
   function clampVitals(p,profile,refill=false){
     if(!p||!profile)return;
     const carried=activePack(profile);
     p.maxHp=World.health(profile,carried);
     World.tickWard(p,0);
     if(g.godMode&&p===g.p)return restoreVitals();
     const energy=World.maxEnergy(carried,profile),mana=World.maxMana(carried,profile);
     // Only a fresh arrival refills vitals. Gear changes must not heal the player.
     p.hp=refill?p.maxHp:min(p.maxHp,p.hp);
     p.energy=refill?energy:min(energy,p.energy);
     p.mana=refill?mana:min(mana,p.mana)
   }
   g.updateVisitorVitals=joining=>clampVitals(g.peer,g.coop,joining);
   function selectWeapon(owner,k,id){
     Inventory.selectWeapon(owner,activePack(owner),k,id)
   }
   // A copy moved onto a mount now has its own fixed key. Release only
   // that copy's former shortcut, including after a host confirmation.
   g.bindNewMounts=(before,after)=>{
     if(!own.raidCopies)return;
     for(const i of after.items)if(i.mount&&own.raidCopies?.[i.k]===i.id&&
       before.items.some(a=>a.id===i.id&&a.k===i.k&&!a.mount)){
       const belt=[own.raidBelt,own.raidExtra].find(b=>b.includes(i.k));
       if(belt)belt[belt.indexOf(i.k)]=null;
       delete own.raidCopies[i.k]
     }
   };
   function checkWeapon(owner){
     if(!owner||owner.weapon==='unarmed')return;
     const previous=owner.weapon;
     if(owner.weaponGroup)Inventory.selectGroup(owner,activePack(owner),owner.weaponGroup);
     else selectWeapon(owner,previous,owner.weaponId);
     if(owner===own&&g.tool===previous)g.tool=owner.weapon
   }
   function spentWeapon(owner,k,id,mount){
     if(!owner||owner.weaponId!==id&&owner.offhandId!==id&&owner.weapon!==k)return;
     const previous=owner.weaponId;
     let replaced=false;
     if(mount){
       const p=activePack(owner),spare=p.items.find(i=>i.k===k&&!i.mount);
       if(spare&&!Inventory.mounted(p,mount)){
         const plan=Inventory.mountWeapon(p,spare.id,mount);
         if(plan.pack){
           if(owner===own)g.bindNewMounts(p,plan.pack);
           p.items=plan.pack.items;replaced=true
         }
       }
     }
     checkWeapon(owner);
     if(!mount&&previous!==id&&owner.weapon===k)return;
     if(owner.weapon==='unarmed')selectWeapon(owner,'sword');
     if(owner===own)g.tool=owner.weapon;
     const text=(World.throwable(k)?db[k]+'已用尽':db[k]+'已损坏')+'，'+
       (replaced||!mount&&owner.weapon===k?'换上备用'+db[k]:'切换为'+db[owner.weapon]);
     if(owner===own)msg(text,{[k]:0},text);
     else g.send('notice',{text,brief:text,cue:{[k]:0},sound:'click'})
   }
   // Island production and overflowing expedition rewards have a physical
   // destination even without a warehouse. Never add them to a travelling bag.
   function deliver(items,condition,quality,instance){
     for(const [k,count] of Object.entries(items)){
       let left=count;
       for(const o of World.warehouses(own)){
         while(left){
           const plan=Inventory.quickInsert(o.grid,k,min(left,Inventory.spec[k].max),undefined,false,instance??quality);
           if(!plan.pack)break;
           if(condition!==undefined)plan.pack.items.find(i=>i.id===plan.id).durability=condition;
           o.grid=plan.pack;left-=plan.n
         }
         if(!left)break
       }
       for(const d of own.drops){
         if(!left)break;
         if(!d.delivery||!d.loot[k]||d.quality!==quality||d.coating!==instance?.coating||!Inventory.samePreparation(d,instance))continue;
         const n=min(left,Inventory.spec[k].max-d.loot[k]);d.loot[k]+=n;left-=n;
         if(n)delete d.grid
       }
       while(left){
         const n=min(left,Inventory.spec[k].max);
         const floor=g.run?World.home(own):g.w;
         own.drops.push({x:0,z:1,y:floor.floor(0,1),manual:true,delivery:true,loot:{[k]:n},durability:condition,quality,
           affixes:instance?.affixes,coating:instance?.coating,spell:instance?.spell,dish:instance?.dish,...Inventory.preparation(instance),mm:instance?.mm,g:instance?.g});
         left-=n;g.rev++
       }
     }
     refreshStores()
   }
   function award(items,cost={},overflow=false,q=0,pack=own.pack){
     const result=Inventory.exchange(pack,cost,items,q);
     if(result.error){
       if(overflow&&(!items.dish||World.validDish(q?.dish))&&Object.keys(items).every(k=>
         Inventory.validCatch(k,q)&&Inventory.validPreparation(k,q))){
         const prepared=Object.keys(items).every(Inventory.preparedFood);
         const grade=prepared?(typeof q==='number'?q:q?.quality):undefined;
         deliver(items,undefined,grade||undefined,items.dish||Object.keys(items).some(Inventory.isFish)||Inventory.hasPreparation(q)?q:undefined);
         return true
       }
       msg(result.error+'，按 '+g.bindings.slot('B')+' 整理背包',{bag:null},result.error);return false
     }
     own.pack=result.pack;
     add(own.bag,cost,-1);add(own.bag,items);
     return true
   }
   // The home player cannot pick up a flying batch with F. Store its final
   // inventory state in saves so a reload mid-flight never loses or duplicates it.
   g.homeLoot=[];
   function receiveBatch(state,items){
     const result=Inventory.insert(state.pack,items);
     if(result.pack){
       state.pack=result.pack;add(state.bag,items);
       return true
     }
     // The player may have filled or changed the pack since impact.
     for(const [k,count] of Object.entries(items)){
       const limit=Inventory.spec[k].max;
       for(let left=count;left>0;left-=limit){
         state.drops.push({...dropPoint(g.p,null,state.drops),manual:true,loot:{[k]:min(limit,left)}})
       }
     }
     return false
   }
   g.homeSnapshot=(exported=false)=>{
     if(trialHome)return trialSnapshot();
     if(exported&&!cropsAway.size)own.cropSavedAt=Date.now();
     if(!g.homeLoot.length)return own;
     const state={...own,bag:{...own.bag},drops:own.drops.slice()};
     for(const batch of g.homeLoot)receiveBatch(state,batch.items);
     return state
   };
   function scatter(origin,items){
     const {error}=Inventory.insert(g.homeSnapshot().pack,items);
     if(error){msg(error+'，按 '+g.bindings.slot('B')+' 整理背包',{bag:null},error);return false}
     const {x,z,y=0}=origin;
     g.homeLoot.push({x,z,y,items,age:0,duration:1.1});
     return true
   }
   function stepHomeLoot(dt){
     if(!g.homeLoot.length)return;
     for(const batch of g.homeLoot)batch.age+=dt;
     let received=false;
     while(g.homeLoot.length&&g.homeLoot[0].age+1e-8>=g.homeLoot[0].duration){
       const {items}=g.homeLoot.shift();
       if(receiveBatch(own,items)){
         msg(World.names(items),items);snd('loot')
       }else{
         g.rev++;msg('背包装不下，材料在脚边，按 '+g.bindings.slot('F')+' 拾取',{bag:null},'材料留在脚边')
       }
       received=true
     }
     if(received)changed()
   }
   g.finishHomeLoot=()=>stepHomeLoot(Infinity);
   // Pay only after the output fits. Trade and expedition supplies still
   // use the carried inventory exclusively.
   function spendMaterials(cost,items={},q=0,parts={}){
     if(g.run||g.guest)return false;
     if(!afford(own,cost)){msg('材料不足');return false}
     const carried={},stored={},chosen=[];
     for(const [k,n] of Object.entries(cost)){
       if(World.isAccessory(k)||k==='med'){
         const inputs=World.assemblyInputs(own,k,n);
         if(inputs.length!==n){msg('材料不足');return false}
         // Keep the exact rolls until the order is collected or cancelled.
         if(World.isAccessory(k))parts[k]=inputs.map(({item})=>({k,n:1,quality:item.quality,affixes:item.affixes}));
         chosen.push(...inputs);continue
       }
       const take=min(n,own.bag[k]||0);
       if(take)carried[k]=take;
       if(take<n)stored[k]=n-take
     }
     let draw;
     if(stored.waterJug||stored.salt){
       const need={};
       for(const k of ['waterJug','salt'])if(stored[k]){
         const short=stored[k]-World.stored(own,k);
         if(short>0){need[k]=short;stored[k]-=short}
       }
       if(need.waterJug||need.salt){
         draw=World.planPurifierDraw(own,need);
         if(!draw){msg('材料不足');return false}
       }
     }
     const pack=chosen.length?Inventory.copy(own.pack):own.pack;
     for(const {item,store} of chosen)if(!store)Inventory.take(pack,item.k,1,item.id);
     if(!award(items,carried,false,q,pack))return false;
     if(carried.poisonPotion)checkWeapon(own);
     draw?.();
     for(const {item,store} of chosen){
       if(store)Inventory.take(store.grid,item.k,1,item.id);
       else own.bag[item.k]--
     }
     const missing=Object.entries(stored);
     if(!missing.length&&!chosen.length)return true;
     const shelves=World.warehouses(own);
     for(const [k,count] of missing){
       let left=count;
       for(const o of shelves){
         if(!left)break;
         const n=min(left,Inventory.totals(o.grid)[k]||0);
         if(n){Inventory.take(o.grid,k,n);left-=n}
       }
     }
     refreshStores();
     return true
   }
   function useSupply(who,k,id){
     const raid=raidCargo(who),carried=raid&&activePack(who);
     if(carried&&k==='dish'){
       // Dishes have individual recipes. Remove exactly the selected serving
       // from both the travelling layout and the owner's saved inventory.
       const item=carried.items.find(i=>i.id===id&&i.k===k);
       if(!item)return false;
       const next=Inventory.copy(carried),cargo=cargoPlan(who!==own);
       if(!Inventory.take(next,k,1,id)||item.shared&&!cargo.release(item,1)||!cargo.commit(next,!item.shared))return false;
       if(who!==own)g.send('loadout');
       g.dirty();return true
     }
     const items=(carried||who.pack).items;
     const thrown=World.throwable(k)?Inventory.equipped(carried||who.pack,k,id??who.weaponId):null;
     if(thrown&&id!=null&&thrown.id!==id)return false;
     // The bow chooses a type first. Within that type, fire coated stacks first.
     const ammo=World.isKnife(k)?thrown:Object.hasOwn(World.arrows,k)&&(items.findLast(i=>i.k===k&&i.coating)||items.findLast(i=>i.k===k));
     if(thrown||ammo)id=(thrown||ammo).id;
     if(id!=null&&!items.some(i=>i.id===id&&i.k===k))return false;
     const eligible=i=>i.k===k&&(!ammo||Inventory.sameStack(i,ammo));
     const base=who.bag[k]&&(who.pack.items.find(i=>i.id===id&&eligible(i))||who.pack.items.findLast(eligible));
     if(base){
       who.bag[k]--;
       Inventory.take(who.pack,k,1,base?.id);
       if(who!==own&&(thrown||ammo))g.send('wear',{k,id:base.id,left:base.n});
       if(carried)Inventory.take(carried,k,1,id)
     }else if(raid?.loot[k]&&(!ammo||raid.knifeLoot[Inventory.stackKey(ammo)])){
       if(!Inventory.take(carried,k,1,id))return false;
       raid.loot[k]--;
       if(ammo)raid.knifeLoot[Inventory.stackKey(ammo)]--
     }else return false;
     if(thrown&&(who.weapon===k||who.offhand===k)){
       if(thrown.mount&&!activePack(who).items.some(i=>i.id===id))spentWeapon(who,k,id,thrown.mount);
       else if(stock(who,k))checkWeapon(who);
       else spentWeapon(who,k,id)
     }
     g.dirty();
     return ammo?{k,quality:ammo.quality,coating:ammo.coating,personal:!!base}:true
   }
   function useCoating(who,k,id){
     const item=Inventory.equipped(activePack(who),k,id);
     if(!item?.coating||id!=null&&item.id!==id||World.recoverable(k))return false;
     const left=item.coating-1;
     const apply=i=>{if(left)i.coating=left;else delete i.coating};
     apply(item);
     if(!item.shared){
       const base=who.pack.items.find(i=>i.id===item.id&&i.k===k);
       if(base)apply(base);
       if(who!==own)g.send('wear',{k,id:item.id,coating:left})
     }
     g.dirty();return true
   }
   function wearItem(who,k,id){
     const carried=activePack(who);
     const item=id==null?Inventory.equipped(carried,k):carried.items.find(i=>i.id===id&&i.k===k);
     if(!item||!Inventory.spec[k].maxDurability)return;
     const conserve=weapons.includes(k)?World.bonus(carried,'conserve'):0;
     const triggered=conserve&&Math.random()*100<Math.abs(conserve);
     if(triggered&&conserve>0)return false;
     const left=max(0,Inventory.durability(item)-(triggered?2:1));
     // Only items brought from home also exist in the owner's departure pack.
     function apply(p,i){
       if(left)i.durability=left;
       else Inventory.take(p,k,1,i.id)
     }
     if(item.shared){
       apply(carried,item);
       if(!left){
         const {loot}=raidCargo(who);
         if(!--loot[k])delete loot[k]
       }
     }else{
       const base=who.pack.items.find(i=>i.id===item.id&&i.k===k);
       if(!base)return;
       apply(who.pack,base);
       if(carried!==who.pack)apply(carried,item);
       if(!left)who.bag[k]--;
       if(who!==own||g.guest&&left)g.send('wear',{k,id:item.id,left})
     }
     if(!left)spentWeapon(who,k,item.id,item.mount);
     g.dirty();return !left
   }
   // Keep fractions per copy across quick switches and pack rearrangements.
   // Only whole points enter the inventory and network snapshots.
   const torchTimers=new WeakMap();
   function stepTorches(owner,dt){
     if(!g.torchLit(owner!==own))return;
     let timers=torchTimers.get(owner);
     if(!timers)torchTimers.set(owner,timers=new Map());
     const main=owner.weapon==='torch'&&owner.weaponId,off=owner.offhand==='torch'&&owner.offhandId;
     function burn(id){
       let elapsed=(timers.get(id)||0)+dt;
       while(elapsed>=1-1e-8){
         elapsed-=1;
         if(wearItem(owner,'torch',id)){
           timers.delete(id);
           // An automatic replacement can change the visitor's entire loadout.
           if(g.guest)g.share();
           return
         }
       }
       timers.set(id,elapsed)
     }
     if(main)burn(main);
     if(off)burn(off);
   }
   function openFloor(x,z,y,w=g.w){
     if(!w.home)return !w.deckSolid(x,z,y);
     const o=w.obstacle(x,z,.14);
     return (!o||o.y>y+2)&&w.floor(x,z,y)===y
   }
   function dropPoint(p,avoid,existing=groundDrops(),w=g.w){
     // Start in front of the player. Fan successive drops around their feet,
     // keeping each pile within reach and on the same side of walls and doors.
     const facing=Math.atan2(p.dz,p.dx),room=w.roomAt?.(p.x,p.z);
     const piles=existing.filter(d=>dist(d,p)<1.65);
     // Match pickup's path samples across holes. When a fixture overlaps the
     // player, still let them put items on clear ground outside its footprint.
     const samples=w.home&&openFloor(p.x,p.z,p.y,w)?[.25,.5,.75,1]:[.5,1];
     let best={x:p.x,z:p.z,y:p.y},clearance=0;
     for(const offset of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6]){
       const angle=facing+offset*Math.PI/6,dx=cos(angle)*.94,dz=sin(angle)*.94;
       const d={x:p.x+dx,z:p.z+dz,y:p.y};
       if(avoid&&dist(avoid,d)<.72)continue;
       if(w.home&&own.displays.some(o=>d.y===o.y&&World.overlaps(R(d.x),R(d.z),'block',o)))continue;
       if(room!==w.roomAt?.(d.x,d.z)||!samples.every(t=>openFloor(p.x+dx*t,p.z+dz*t,p.y,w)))continue;
       if(!w.home&&!w.houseAt(p.x,p.z))d.y=w.heightAt(d.x,d.z);
       const space=piles.reduce((n,o)=>min(n,dist(o,d)),1);
       if(space>.62)return d;
       if(space>clearance){clearance=space;best=d}
     }
     return best
   }
   // Rebuild a departure pack by excluding this player's raid finds, even
   // when equipped. Keep the old shared / gearShared save keys as find IDs.
   const {uniqueItem}=Inventory;
   function removeFinds(p,k,n){
     if(uniqueItem(k)){
       const slot=Inventory.gearSlot(k);
       if(n&&slot&&p.gear?.[slot]===k&&p.gearShared?.[slot]){
         delete p.gear[slot];delete p.gearShared[slot];delete p.gearDurability?.[slot];delete p.gearQuality?.[slot];n--
       }
       if(World.isAccessory(k))for(const [slot,item] of Object.entries(p.accessories||{})){
         if(n&&item.k===k&&item.shared){
           delete p.accessories[slot];n--
         }
       }
       const ids=p.items.filter(i=>i.k===k&&i.shared);
       if(ids.length<n)return false;
       for(const i of ids.slice(0,n))Inventory.take(p,k,1,i.id);
       return true
     }
     return Inventory.take(p,k,n)
   }
   // Per-floor containers keep their layout and revision while closed. Ground
   // piles may briefly be empty while their search panel is still open.
   let sourceId=0,sharedId=0;
   function identifySource(o){
     o.sourceId??=++sourceId;
     return o
   }
   const opened=[null,null];
   function groundPile(actor,k,n,bag,item,existing){
     const pile={...dropPoint(actor,null,existing),manual:true,loot:{[k]:n},personal:{},sourceId:++sourceId};
     if(bag)Object.assign(pile,{packKey:k,name:db[k],grid:bag});
     else if(g.run)pile.grid=Inventory.insert(Inventory.empty('box'),pile.loot,k==='dish'||Inventory.isFish(k)?item:0).pack;
     else if(k==='dish')pile.dish=item.dish;
     else if(Inventory.isFish(k)){pile.mm=item.mm;pile.g=item.g}
     return pile
   }
   function throwAnchor(owner,id){
     const item=activePack(owner).items.find(i=>i.id===id&&i.k==='anchor');
     if(!item)return;
     const pile={manual:true,thrown:true,returnMount:item.mount,sourceId:++sourceId,grid:Inventory.empty('box'),personal:{}};
     const remote=owner!==own;
     if(!moveLootItem(pile,{action:'put',k:'anchor',id,n:1,quick:true},remote,item,bagError(remote)))return;
     if(remote)g.send('loadout');
     return pile
   }
   function landAnchor({x,z,cargo}){
     if(!cargo)return;
     Object.assign(cargo,{x,z,y:g.w.heightAt(x,z),loot:{anchor:1}});
     groundDrops().push(cargo);
     refreshNearby();view.fx(cargo,'#ffcf78');snd('heavyHit');g.dirty()
   }
   function recoverAmmo(ammo,point){
     const k=World.uncoated(ammo.k),loot={[k]:1};
     // Recreate just the original material and quality. A fired dose is spent.
     const {pack:grid}=Inventory.insert(Inventory.empty('box'),loot,ammo.quality);
     const personal=ammo.personal?{[Inventory.stackKey(grid.items[0])]:1}:{};
     groundDrops().push({...point,manual:true,sourceId:++sourceId,loot,grid,personal});
     refreshNearby();g.dirty()
   }
   function itemPile(actor,i,n,existing){
     const {k}=i;
     const def=Inventory.spec[k],bag=def.packType&&Inventory.bagGrid(def.packType);
     const pile=groundPile(actor,k,n,bag,i,existing);
     if(i.coating)(g.run?pile.grid.items[0]:pile).coating=i.coating;
     if(i.spell)(g.run?pile.grid.items[0]:pile).spell=i.spell;
     if(Inventory.hasPreparation(i))Object.assign(g.run?pile.grid.items[0]:pile,Inventory.preparation(i));
     if(Inventory.graded(k)||Object.hasOwn(Cooking.intermediates,k)&&i.quality)(g.run?pile.grid.items[0]:pile).quality=Inventory.rank(k,i);
     if(World.isAccessory(k))(g.run?pile.grid.items[0]:pile).affixes=i.affixes;
     if(def.maxDurability){
       if(g.run)pile.grid.items[0].durability=Inventory.durability(i);
       else pile.durability=Inventory.durability(i)
     }
     return pile
   }
   // Dropping from a container does not credit either player's inventory.
   function dropFrom(actor,grid,op,personal){
     const {id,k,n}=op,i=grid.items.find(a=>a.id===id&&a.k===k);
     if(!i||!Number.isInteger(n)||n<1||n>i.n)return false;
     const pile=itemPile(actor,i,n);
     if(g.run&&!pile.packKey){
       const carried=personalUnits(i,n,personal);
       if(carried){
         personal[Inventory.stackKey(i)]-=carried;pile.personal[Inventory.stackKey(i)]=carried;
         if(uniqueItem(k))pile.grid.items[0].personal=true
       }
     }
     Inventory.take(grid,k,n,id);
     groundDrops().push(pile);
     if(!g.run)g.rev++;
     view.fx(pile);
     return true
   }
   function snapshot(o){
     return {key:o.sourceId,rev:o.revision||0,packKey:o.packKey,manual:!!o.manual,name:o.name||(o.manual?'放下的物资':'地面物资'),
       ...(o.text?{text:o.text}:{}),
       ...(o.parcel?{parcel:true}:{}),
       ...(o.nearby?{nearby:true}:{}),grid:Inventory.copy(o.grid),goods:Inventory.totals(o.grid)}
   }
   // Store the actual rolls before the first search. A save made before a
   // container is opened must also keep its fish measurements and affixes.
   function rollCopy(k,stage,legacyGrade){
     if(Inventory.isFish(k))return Fish.roll(Math.random,k);
     const q=legacyGrade??Inventory.lootQuality(k,stage);
     return World.isAccessory(k)?Inventory.rollAccessory(k,q):q
   }
   function rollSource(o,stage){
     if(o.grid||o.rolls)return o;
     let index=0;
     for(const [k,n] of Object.entries(o.loot)){
       if(!Inventory.graded(k)&&!Inventory.isFish(k))continue;
       // Stackable knives share one grade per batch, even across stacks.
       const length=Inventory.spec[k].max>1?1:n;
       (o.rolls??={})[k]=Array.from({length},()=>rollCopy(k,stage,o.grades?.[index++]))
     }
     return o
   }
   function rollCaches(w){
     for(const o of w.objects){
       if(!o.loot||o.searched||o.used||o.kind==='npc')continue;
       rollSource(o,w.map.stage);
     }
   }
   function prepareLoot(o){
     identifySource(o);
     if(!o.grid){
       // Only the host creates a fresh loot grid. Manual drops carry their original rank.
       const k=Object.keys(o.loot)[0];
       const item=k==='dish'||Inventory.isFish(k)||Inventory.hasPreparation(o)||o.coating||o.spell?o:o.affixes?{k,n:1,quality:o.quality,affixes:o.affixes}:Inventory.gearSlot(k)?Inventory.rank(k,o):o.quality;
       const next={};
       let gradeIndex=0;
       const contents=Inventory.insert(Inventory.empty('box'),o.loot,o.manual&&!o.rolls?item:key=>{
         const index=next[key]??0;
         next[key]=index+1;
         return o.rolls?.[key]?.[index]??rollCopy(key,g.w.map?.stage,o.grades?.[gradeIndex++])
       });
       if(!contents.pack)return msg('容器空间不足');
       o.grid=contents.pack;o.personal={};
       delete o.rolls;
       if(o.durability!==undefined)o.grid.items[0].durability=o.durability
     }
     return true
   }
   function reachableDrops(p,visible=sight(p).visible){
     if(!g.run&&(g.guest||p!==g.p)&&(!g.visitorPermissions?.pickup||g.guest&&g.s===own))return [];
     const room=g.w.roomAt?.(p.x,p.z);
     return groundDrops().filter(d=>{
       if(d.parcel&&(g.guest||p!==g.p))return false;
       if(dist(d,p)>=1.12||!visible(d))return false;
       if(g.w.home?d.y!==p.y:room!==g.w.roomAt(d.x,d.z)||Math.abs((d.y||0)-p.y)>.65)return false;
       return [.25,.5,.75].every(t=>{
         const x=p.x+(d.x-p.x)*t,z=p.z+(d.z-p.z)*t;
         if(!g.w.home&&p.y%World.flight.top)return g.w.footing(p,x,z)!=null;
         return openFloor(x,z,p.y)
       })
     }).sort((a,b)=>dist(a,p)-dist(b,p))
   }
   const loose=d=>!d.packKey&&!d.corpse&&!d.parcel;
   function dropTarget(d,near){
     const nearby=!d.thrown&&loose(d)&&near.filter(loose).reduce((n,a)=>n+(a.grid?.items.length??Object.keys(a.loot).length),0)>1;
     const name=d.airdrop?'搜索信号空投':nearby?'附近物资':d.packKey?'打开'+db[d.packKey]:d.corpse||d.parcel?d.name:'拾取 '+World.names(d.loot);
     return {kind:'dropped',drop:d,nearby,name}
   }
   // The panel owns only display IDs. Each action resolves the original
   // pile and stack again so that two players cannot take the same item.
   function fillNearby(panel,p){
     const items=[],refs=new Map();
     for(const d of reachableDrops(p).filter(loose)){
       if(!prepareLoot(d))continue;
       for(const item of d.grid.items){
         const key=d.sourceId+'-'+item.id;
         if(!panel.ids.has(key))panel.ids.set(key,panel.ids.size+1);
         const id=panel.ids.get(key);
         refs.set(id,{d,id:item.id,rev:d.revision||0});
         items.push({...item,id})
       }
     }
     panel.refs=refs;panel.grid=Inventory.nearbyGrid(items);panel.revision++;
     return items.length
   }
   function refreshNearby(){
     for(const [j,panel] of opened.entries()){
       if(!panel?.nearby||panel.sourceId!==(j?g.coop?.searchKey:g.container?.key))continue;
       const count=fillNearby(panel,j?g.peer:g.p),box=snapshot(panel);
       if(j){
         g.send('contents',{box});
         if(!count)g.coop.searchKey=null
       }else g.container=count?box:null;
       if(!count)opened[j]=null
     }
   }
   function interactDrop(p,target){
     const d=target.drop;
     if(!loose(d))return browse(p,d);
     if(target.nearby){
       const panel={nearby:true,manual:true,name:'附近物资',revision:0,ids:new Map()};
       if(fillNearby(panel,p))return browse(p,panel);
       return
     }
     if(!prepareLoot(d))return;
     const i=d.grid.items[0];if(!i)return;
     const {k,n,id}=i;
     const mine=p===g.peer?activePack(g.coop):pack();
     const mount=d.thrown&&d.returnMount&&!Inventory.mounted(mine,d.returnMount)&&
       (d.returnMount!=='main'||!Inventory.mounted(mine,'off'))?d.returnMount:null;
     const taken=transferLoot(d,{action:mount?'mount':d.thrown?'equip':'take',mount,k,n,id,quick:true,rev:d.revision||0},p===g.peer,true);
     if(!taken&&weapons.includes(k)){
       const panel={nearby:true,manual:true,name:'附近物资',revision:0,ids:new Map()};
       if(fillNearby(panel,p))return browse(p,panel)
     }
     if(taken&&p===g.p)msg('已拾取 '+(i.dish?Cooking.name(i.dish):db[k])+' ×'+taken,{[i.dish?.recipe||k]:taken});
     return taken
   }
   function browse(p,o){
     if(!prepareLoot(o))return;
     const box=snapshot(o);
     opened[+(p===g.peer)]=o;
     if(p===g.peer){
       g.coop.searchKey=box.key;
       g.send('browse',{box})
     }else{
       g.container=box;g.menu('search')
     }
     return true
   }
   function closeSearch(){
     opened.fill(null);g.container=g.talk=null;
     if(g.coop)g.coop.searchKey=g.coop.talk=null
   }
   // Keep the visitor's seat and cargo, but exclude the absent actor from
   // collisions, combat, party checks and the host's own search session.
   function parkGuest(until){
     opened[1]=null;
     if(g.coop)g.coop.searchKey=g.coop.talk=null;
     g.peer.gather=null;delete g.peer.itemUse;
     stopMotion(g.peer);
     g.awayGuest={until,peer:g.peer,coop:g.coop};
     g.peer=g.coop=g.remote=null
   }
   g.parkGuest=parkGuest;
   // A hit interrupts just the affected player. Invalidate the guest's
   // session on the host before accepting any in-flight loot or gift actions.
   g.interruptMenu=()=>{
     opened[0]=null;
     // The host already discarded these sessions. Do not echo a closeBox
     // that could reach it after the guest has started a fresh search.
     g.container=g.talk=null;
     if(g.counter||g.view.counterLayout)g.view.cancelConversation?.();
     g.menu('')
   };
   function interruptGuest(){
     opened[1]=null;
     g.coop.searchKey=g.coop.talk=null;
     g.send('interrupt',{scene:g.w.map.id})
   }
   // A link is derived from the current footprint. Each building always
   // owns its grid, even when the middle of a chain is moved away.
   function openStores(anchor){
     const group=World.connected(own,anchor);
     if(!group.length)return;
     opened[0]=anchor;
     g.container={key:++sourceId,rev:0,warehouse:true,manual:true};
     refreshStores(group);g.menu('search');return true
   }
   function refreshStores(group){
     const box=g.container;
     if(!box?.warehouse)return;
     group??=World.connected(own,opened[0]);
     if(!group.length){g.container=null;return}
     box.shelves=group.map(o=>({x:o.x,z:o.z,grid:Inventory.copy(o.grid)}));
     box.grid=box.shelves[0].grid;
     box.goods={};box.used=0;
     for(const {grid} of box.shelves){
       add(box.goods,Inventory.totals(grid));box.used+=Inventory.cells(grid)
     }
     box.rev++
   }
   function canHeal(p,carried){
     return p.hp<p.maxHp||World.hasAccessory(carried,'nursePin')&&(p.pinWard||0)<World.wardCap(p,'pinWard')
   }
   function healWithMedicine(actor,carried,u,amount){
     const gained=min(actor.maxHp-actor.hp,amount);
     actor.hp+=gained;
     if(amount>gained&&World.hasAccessory(carried,'nursePin'))World.addWard(actor,'pinWard',amount-gained);
     if(!gained||!World.hasAccessory(carried,'rescueWhistle'))return;
     // Medicine arrives a point at a time. Carry half-points within the dose
     // so healing is independent of the frame rate and never includes overheal.
     const points=gained+(u.whistleRemainder||0);
     u.whistleRemainder=points%2;
     const share=floor(points/2);
     if(!share)return;
     for(const a of [actor===g.p?g.peer:g.p,...(g.run?.allies||[])]){
       if(a?.hp>0&&a.hp<a.maxHp&&dist(a,actor)<=5)a.hp=min(a.maxHp,a.hp+share)
     }
   }
   // Food stays with the player when a pack is changed or a voyage ends.
   function clearFoodOnDeath(p,owner){
     if(p.hp>0||!World.activeFood(owner))return;
     World.setFood(owner,null);
     clampVitals(p,owner);
     changed()
   }
   // Single-use doses are spent on opening. Salve and repair kits pay as they work.
   const doses={bread:[2],dish:[2],elixir:[4,80],traumaKit:[5,100],vigor:[3],manaPotion:[3],
     stoneSkin:[2.5],stimulant:[2.5],adrenaline:[2.5]};
   function beginUse(actor,use){
     delete actor.gesture;
     actor.gather=null;
     const hand=(g.run?.c||g.practice)?.hands[+(actor!==g.p)];
     if(hand)hand.swing=hand.charge=hand.buffered=null;
     actor.attack=actor.jumpBuffer=actor.dashBuffer=0;
     actor.itemUse={...use,elapsed:0,done:0};
     if(actor===g.p){cancelWork();snd('click')}
     return true
   }
   function stopUse(actor,completed=false){
     const u=actor?.itemUse;
     if(!u)return;
     delete actor.itemUse;
     if(completed){
       view.fx(actor,'#7effc7');
       snd(u.slot?'build':'heal')
     }
     if((u.slot||u.k==='med')&&u.done){
       const source=salveSources.get(u);
       if(source)refreshSalveSource(source);
       else if(g.run&&actor===g.peer)g.send('loadout');
       if(!g.run&&g.guest)g.share();
       changed()
     }
   }
   function cancelItemUse(remote=false){
     if(g.guest&&g.run)return g.send('cancelUse',{scene:g.w.map.id});
     stopUse(remote?g.peer:g.p)
   }
   function consumeItem(actor,k,spend,error,dish){
     if(!actor||actor.hp<=0||!Object.hasOwn(doses,k)&&k!=='poisonPotion')return;
     if(actor.itemUse)return error('请先停止当前动作');
     if(g.guest&&!g.run)return error(Inventory.spec[k].group==='food'?'请回自己的岛上进食':'请回自己的岛上用药');
     const owner=actor===g.peer?g.coop:own,carried=activePack(owner);
     if(k==='dish'&&!World.validDish(dish))return error('料理数据无效');
     const meal=k==='bread'?World.breadMeal:dish;
     if(meal&&Cooking.alreadyActive(World.activeFood(owner),meal))return error(Cooking.name(meal)+'的效果仍在生效');
     if(k==='poisonPotion'){
       if(!spend())return;
       Combat.poison(actor);
       view.fx(actor,'#a4ef61');snd('hurt');return true
     }
     const [duration,heal]=doses[k];
     if(heal&&!canHeal(actor,carried))return error('生命已满');
     if(k==='vigor'&&actor.energy>=World.maxEnergy(carried,owner))return error('体力已满');
     if(k==='manaPotion'&&actor.mana>=World.maxMana(carried,owner))return error('魔力已满');
     if(['stoneSkin','stimulant','adrenaline'].includes(k)){
       if(!g.run)return error('仅限远征使用');
       if(actor[k]>0)return error(db[k]+'仍在生效')
     }
     if(!spend())return;
     // Round the whole dose once, so neither frame rate nor affixes change its yield.
     const amount=heal?R(heal*(100+World.bonus(carried,'healing'))/100):
       k==='manaPotion'?World.mana.potion:k==='vigor'?World.maxEnergy(carried,owner):0;
     return beginUse(actor,{k,duration,amount,...(k==='dish'?{dish}:{})})
   }
   // Keep world objects off actor snapshots. Look up the selected jar by ID
   // each tick, since moving items replaces the grid even while using it.
   const salveSources=new WeakMap();
   function salveItem(id,p=pack()){
     let best;
     for(const jar of p.items){
       if(jar.k!=='med'||id!=null&&jar.id!==id)continue;
       if(!best||Inventory.durability(jar)<Inventory.durability(best))best=jar
     }
     return best
   }
   g.salveItem=salveItem;
   function salveNeed(actor,p,left,power){
     const ward=World.hasAccessory(p,'nursePin')?max(0,World.wardCap(actor,'pinWard')-(actor.pinWard||0)):0;
     const missing=Math.ceil(max(0,actor.maxHp-actor.hp)+ward);
     if(!missing)return 0;
     // Round total healing since the jar was full. Repeated stops cannot
     // create extra healing or erase a healing bonus by rounding every tick.
     const spent=World.salve.capacity-left;
     const goal=R(spent*power/100)+missing;
     return min(left,Math.ceil((goal-.5)*100/power)-spent)
   }
   function startSalve(actor,p,jar,error,source){
     if(!actor||actor.hp<=0)return;
     if(actor.itemUse)return error('请先停止当前动作');
     if(!jar)return error('没有可用的药膏');
     const other=actor===g.p?g.peer?.itemUse:g.p.itemUse;
     if(source&&other?.k==='med'&&salveSources.get(other)===source&&other.id===jar.id)return error('队友正在用这罐药膏');
     const left=Inventory.durability(jar),power=100+World.bonus(p,'healing');
     const amount=salveNeed(actor,p,left,power);
     if(!amount)return error('生命已满');
     beginUse(actor,{k:'med',id:jar.id,shared:jar.shared,left,power,amount,duration:amount/World.salve.rate});
     if(source)salveSources.set(actor.itemUse,source);
     g.dirty();return true
   }
   function refreshSalveSource(o){
     if(o.kind==='warehouse')return refreshStores();
     if(!o.kind&&!groundDrops().includes(o))return;
     const box=updateLoot(o);
     if(g.container?.key===box.key)g.container=box;
     if(g.coop?.searchKey===box.key)g.send('contents',{box},false);
     if(!o.kind&&!o.packKey)refreshNearby()
   }
   function stepSalve(actor,owner,p,u,add,finished){
     const source=salveSources.get(u);
     if(source&&!(source.kind?g.w.objects:groundDrops()).includes(source))return stopUse(actor);
     const jar=salveItem(u.id,source?source.grid:p);
     if(!jar||jar.shared!==u.shared||Inventory.durability(jar)!==u.left)return stopUse(actor);
     if(!add)return;
     const need=salveNeed(actor,p,u.left,u.power);
     if(!need)return stopUse(actor,true);
     const cost=min(need,add),spent=World.salve.capacity-u.left;
     const gain=R((spent+cost)*u.power/100)-R(spent*u.power/100);
     u.done+=cost;u.left-=cost;
     if(!source)setLife(owner,jar,u.left);
     else if(u.left){
       jar.durability=u.left;
       if(!g.run&&!source.kind&&loose(source))source.durability=u.left
     }else{
       Inventory.take(source.grid,'med',1,jar.id);
       if(jar.personal&&source.personal?.med)source.personal.med--
     }
     healWithMedicine(actor,p,u,gain);
     if(finished||cost===need)stopUse(actor,true)
   }
   function repairTarget(owner,slot,id){
     const p=activePack(owner);
     if(slot==='weapon'){
       const item=id!=null&&id===owner.offhandId?Inventory.mounted(p,'off'):Inventory.equipped(p,owner.weapon,owner.weaponId);
       if(item&&Inventory.maxLife(item))return item
     }else return Inventory.gearItem(p,slot)
   }
   function startRepair(actor,owner,item,slot,error,targetId){
     if(actor.itemUse)return error('请先停止当前动作');
     const target=repairTarget(owner,slot,targetId);
     if(!target)return error(slot==='weapon'?'请先手持可维修的武器':slot==='head'?'请先戴上头盔':'请先穿上盔甲');
     const plan=Inventory.repairPlan(item,target);
     if(!plan.amount)return error(db[target.k]+'耐久已满');
     return beginUse(actor,{k:item.k,id:item.id,slot,target:target.k,targetId:target.id,
       targetGrade:Inventory.rank(target.k,target),...plan})
   }
   // Finds exist only in the holder's travelling pack.
   function setLife(owner,item,life,slot){
     const current=activePack(owner);
     function apply(p,target,worn){
       if(worn)Inventory.setGearLife(p,worn,life);
       else if(life||Inventory.gearSlot(target.k))target.durability=life;
       else Inventory.take(p,target.k,1,target.id)
     }
     apply(current,item,slot);
     if(item.shared){
       const {loot}=raidCargo(owner);
       if(!life&&!slot&&!--loot[item.k])delete loot[item.k]
     }else{
       const base=owner.pack;
       if(current!==base){
         if(slot&&base.gear?.[slot]===item.k&&Inventory.gearItem(base,slot)?.quality===item.quality)apply(base,item,slot);
         else if(!slot){
           const twin=base.items.find(i=>i.id===item.id&&i.k===item.k);
           if(twin)apply(base,twin)
         }
       }
       if(!life&&!slot)owner.bag[item.k]--
     }
   }
   function hitPlayer(actor,owner){
     stopUse(actor);
     // A broken piece remains equipped. Its protection returns with the first repair point.
     const p=activePack(owner);
     for(const slot of ['head','body']){
       const item=Inventory.gearItem(p,slot);
       if(item?.durability)setLife(owner,item,max(0,item.durability-(slot==='head'?1:2)),slot)
     }
     actor.defense=Inventory.defense(p,actor);
     if(actor===g.p)g.interruptMenu();
     else interruptGuest()
   }
   function limitUseInput(control){
     control.jump=control.dash=control.attack=control.tap=control.altAttack=control.altTap=false;
     control.cancelAttack=true
   }
   g.limitUseInput=limitUseInput;
   function stepUse(actor,owner,control,dt){
     const u=actor.itemUse;
     if(!u)return;
     limitUseInput(control);
     if(actor.hp<=0||actor.gather||actor===g.p&&(g.task||g.carry||g.display))return stopUse(actor);
     const remaining=u.duration-u.elapsed;
     u.elapsed=min(u.duration,u.elapsed+dt);
     const finished=u.elapsed>=u.duration-1e-8;
     const add=(finished?u.amount:Math.floor(u.elapsed/u.duration*u.amount+1e-8))-u.done;
     const p=activePack(owner);
     if(u.k==='med')return stepSalve(actor,owner,p,u,add,finished);
     if(u.slot){
       const kit=p.items.find(i=>i.k===u.k&&i.id===u.id);
       const target=repairTarget(owner,u.slot,u.targetId);
       if(!kit||target?.k!==u.target||target.id!==u.targetId||Inventory.rank(target.k,target)!==u.targetGrade)return stopUse(actor);
       const left=Inventory.durability(kit),life=Inventory.durability(target);
       const missing=Inventory.maxLife(target)-life;
       const {amount:points,cost}=Inventory.repairPlan(kit,target,add);
       if(points>0){
         setLife(owner,kit,left-cost);
         setLife(owner,target,life+points,u.slot==='weapon'?undefined:u.slot);
         u.done+=points
       }
       if(finished||left===cost||missing===points)stopUse(actor,true);
       return
     }
     if(add>0){
       if(u.k==='manaPotion')actor.mana=min(World.maxMana(p,owner),actor.mana+add);
       else if(u.k==='vigor')actor.energy=min(World.maxEnergy(p,owner),actor.energy+add);
       else healWithMedicine(actor,p,u,add);
       u.done+=add
     }
     if(!finished)return;
     // walk and the combat step subtract this tick from active effects.
     const tail=min(dt,remaining);
     if(u.k==='bread'||u.k==='dish'&&World.validDish(u.dish)){
       World.setFood(owner,u.k==='bread'?World.breadMeal:u.dish);
       clampVitals(actor,owner);changed()
     }
     if(u.k==='stoneSkin')actor.stoneSkin=25+tail;
     if(u.k==='stimulant')actor.stimulant=30+tail;
     if(u.k==='adrenaline'){actor.adrenaline=20+tail;actor.slow=0}
     stopUse(actor,true)
   }
   function wield(owner,k,id){
     const actor=owner===own?g.p:g.peer;
     if(actor?.itemUse?.slot==='weapon'&&(actor.itemUse.targetId!==id||actor.itemUse.target!==k))stopUse(actor);
     if(owner===own&&!g.run){cancelWork();g.build=null}
     selectWeapon(owner,k,id);
     if(owner===own)g.tool=owner.weapon
   }
   const takeActions=['take','wear','equip','mount','consume','wearStore'];
   const directActions=['leave','consume','wearStore'];
   const bagError=remote=>text=>{
     if(remote)g.send('notice',{text,brief:text,cue:{bag:null},sound:'click'});
     else msg(text,{bag:null},text)
   };
   function transferOp(op,item){
     if(op.action==='equip'||op.action==='mount'){
       if(!weapons.includes(item.k))return;
       if(op.action==='mount'&&!['main','off','sling'].includes(op.mount))return;
       return {...op,id:item.id,quick:true,n:item.n}
     }
     return {...op,id:item.id}
   }
   // These actions operate directly on the source, even with a full pack.
   function useContainerItem(grid,op,remote,error,personal){
     const actor=remote?g.peer:g.p,{action,k,id,n}=op;
     if(action==='leave'){
       if(!dropFrom(actor,grid,op,personal))return error('物品或数量已变化');
       return n
     }
     const spend=()=>Inventory.take(grid,k,1,id);
     if(action==='consume'){
       if(World.isDiagram(k)){
         if(!useDiagram(remote,k,spend))return
       }else if(!consumeItem(actor,k,spend,error,k==='dish'?grid.items.find(i=>i.id===id&&i.k===k)?.dish:undefined))return
     }else if(action==='wearStore'){
       const type=Inventory.spec[k].packType;
       if(!type)return;
       const result=Inventory.swapBag(remote?partnerPack():pack(),Inventory.bagGrid(type));
       if(!moveEquipment(result,remote,error,{consumeBag:spend}))return
     }else return;
     if(personal?.[k])personal[k]--;
     return 1
   }
   function storeGroup(op,fail){
     const anchor=opened[0],box=g.container;
     if(!anchor||g.run||g.guest||!box?.warehouse||g.p.hp<=0||
        op.key!==box.key||op.rev!==box.rev||dist(anchor,g.p)>3.4||!sight().visible(anchor))return fail('仓库已不可用');
     const group=World.connected(own,anchor);
     if(!group.length||group.length!==box.shelves.length||group.some((o,j)=>o.x!==box.shelves[j].x||o.z!==box.shelves[j].z)){
       g.container=null;return fail('仓库连接已改变，请重新打开')
     }
     return group
   }
   function storeMove(op){
     const fail=t=>{msg(t,{warehouse:null},t)};
     const group=storeGroup(op,fail);
     if(!group)return;
     if(op.action==='bulk')return bulkTransfer(op,false,group);
     if(op.action==='organize'){
       const use=g.p.itemUse,source=salveSources.get(use);
       const jar=group.includes(source)?salveItem(use.id,source.grid):undefined;
       const plan=Inventory.organizeStores(group.map(o=>o.grid),jar);
       if(plan.error)return fail(plan.error);
       group.forEach((o,j)=>o.grid=plan.grids[j]);
       if(plan.moved){
         use.id=plan.moved.id;
         salveSources.set(use,group[plan.moved.j])
       }
       continuePlacement();refreshStores(group);changed();snd('click');return true
     }
     const validIndex=n=>Number.isInteger(n)&&n>=-1&&n<group.length;
     const commit=(n,p)=>{if(n<0)own.pack=p;else group[n].grid=p};
     const {from,to,id,k,action}=op;
     if(!validIndex(from)||!validIndex(to)||from===-1&&to===-1)return;
     if(action&&from<0)return;
     if(action&&action!=='leave'&&(to!==-1||action==='take'||!takeActions.includes(action)))return;
     const src=from<0?own.pack:group[from].grid;
     const item=src.items.find(i=>i.id===id&&i.k===k);
     if(!item)return fail('物品已变化');
     op=transferOp(op,item);
     if(!op)return;
     if(action==='consume'&&k==='med')return startSalve(g.p,pack(),item,fail,group[from]);
     if(directActions.includes(action)){
       const n=useContainerItem(src,op,false,fail);
       if(!n)return;
       refreshStores(group);
       if(action!=='wearStore')changed();
       if(action==='leave')snd('click');
       return n
     }
     let plan,target=to;
     if(action==='mount')plan=Inventory.mountFrom(own.pack,src,id,op.mount);
     else if(from===to)plan=Inventory.move(src,op);
     else{
       // Quick deposits continue into the next connected unit when full.
       const count=op.quick&&from<0?group.length:1;
       for(let j=0;j<count;j++){
         target=to<0?-1:(to+j)%group.length;
         plan=Inventory.transfer(src,target<0?own.pack:group[target].grid,op);
         if(plan.pack)break
       }
     }
     if(!plan.pack)return fail(plan.error);
     if(action==='mount')g.bindNewMounts(own.pack,plan.pack);
     if(from!==target)commit(from,plan.rest);
     commit(target,plan.pack);
     if(from<0||target<0){
       const sign=target<0?1:-1;
       own.bag[k]=(own.bag[k]||0)+sign*plan.n;
       for(const {item:other} of plan.swaps||[]){
         own.bag[other.k]=(own.bag[other.k]||0)-sign*other.n
       }
     }
     if(action==='equip'||action==='mount')wield(own,k,plan.id);
     else checkWeapon(own);
     if(op.action==='wear')clampVitals(g.p,own);
     refreshStores(group);
     changed();snd('loot');return plan.n
   }
   // Home transfers are one-way per permission. Resolve the source on the
   // host, never accepting an item instance, price, position or grid from the guest.
   function visitItem(action,op){
     if(!op||g.run||g.guest||!g.coop||!g.peer||g.peer.hp<=0)return;
     const error=bagError(true);
     if(action==='drop'){
       if(!g.visitorPermissions?.drop)return error('岛主未允许丢下物品');
       if(op.rows!==undefined)return applyBatch('leave',op.rows,op.token,true);
       const next=Inventory.copy(g.coop.pack);
       if(!dropFrom(g.peer,next,op))return error('物品或数量已变化');
       g.coop.pack=next;g.coop.bag=Inventory.totals(next);checkWeapon(g.coop);
       refreshNearby();changed();return true
     }
     if(!g.visitorPermissions?.pickup)return error('岛主未允许拾取物品');
     if(action==='pickup'){
       const near=reachableDrops(g.peer);
       const d=near.find(o=>o.sourceId===op.sourceId);
       if(!d||op.rev!==(d.revision||0))return error('物资已变化或距离太远');
       const target=dropTarget(d,near);
       if(op.nearby!==target.nearby)return error('附近物资已变化，请重新拾取');
       return interactDrop(g.peer,target)
     }
     if(action!=='take')return;
     return takeLoot(op,true)
   }
   function takeLoot(op,remote=false){
     if(op&&g.container?.warehouse&&!remote)return storeMove(op);
     if(!op||remote&&!(g.run?partnerPack():g.coop?.pack))return;
     const panel=opened[+remote];
     if(!g.run){
       const box=remote?panel:g.container;
       if(box?.parcel){
         if(remote||g.guest||!panel?.parcel||!reachableDrops(g.p).includes(panel))return;
         if(!takeActions.includes(op.action??'take')&&!(op.action==='bulk'&&op.put===false))return;
       }else if(!box?.packKey&&!box?.nearby)return;
       if(g.guest)return g.requestVisitItem?.('take',op);
       if(remote){
         if(!g.visitorPermissions?.pickup||op.key!==g.coop.searchKey||op.key!==box.sourceId)return;
         if(box.packKey&&!reachableDrops(g.peer).includes(box))return bagError(true)('请靠近地上的背包');
         if(!['take','mount','bulk','pickupPack'].includes(op.action??'take')||op.action==='bulk'&&op.put!==false)return;
         if(op.action==='pickupPack'&&box.grid.items.length)return bagError(true)('请先取出包内物品');
       }
     }
     if(g.guest){g.send('takeLoot',{op});return}
     if(panel?.nearby){
       const p=remote?g.peer:g.p;
       if(p.hp<=0||op.key!==panel.sourceId||op.key!==(remote?g.coop.searchKey:g.container?.key)||op.rev!==panel.revision)return;
       if(op.action==='bulk')return bulkTransfer(op,remote);
       const ref=panel.refs.get(op.id??panel.grid.items.find(i=>i.k===op.k)?.id);
       if(!ref||!takeActions.includes(op.action??'take')||!reachableDrops(p).includes(ref.d)||
          ref.rev!==(ref.d.revision||0))return;
       return transferLoot(ref.d,{...op,id:ref.id,rev:ref.rev},remote,true)
     }
     return transferLoot(panel,op,remote)
   }
   // Stackable finds use counts. Gear carries a find ID across slot changes.
   const personalUnits=(i,n,personal)=>uniqueItem(i.k)?Number(!!i.personal):min(n,personal[Inventory.stackKey(i)]||0);
   // The historical knifeLoot key now accounts for arrows as well, by coating and grade.
   const foundUnits=(i,n,cargo)=>uniqueItem(i.k)?Number(!!i.shared):
     min(n,(World.recoverable(i.k)?cargo.knifeLoot[Inventory.stackKey(i)]:cargo.loot[i.k])||0);
   // Inventory.transfer already checked the recipient's layout and weight.
   // Commit its grid and ledger together, leaving the other player untouched.
   function cargoPlan(remote){
     const owner=remote?g.coop:own,raid=raidCargo(owner);
     const loot={...raid?.loot},knifeLoot={...raid?.knifeLoot};
     let serial=sharedId;
     function receive(src,n,dest){
       const {k}=src;
       loot[k]=(loot[k]||0)+n;
       if(World.recoverable(k)){
         const key=Inventory.stackKey(src);
         knifeLoot[key]=(knifeLoot[key]||0)+n
       }
       if(dest)dest.shared=++serial
     }
     function release(i,n){
       if(!(loot[i.k]>=n)||foundUnits(i,n,{loot,knifeLoot})<n)return false;
       if(World.recoverable(i.k))knifeLoot[Inventory.stackKey(i)]-=n;
       loot[i.k]-=n;
       if(!loot[i.k])delete loot[i.k];
       return true
     }
     function commit(next,updateBase){
       if(updateBase){
         const base=raid?Inventory.copy(next):next;
         for(const [k,n] of Object.entries(loot)){
           if(World.recoverable(k)){
             const remaining={...knifeLoot};
             let left=n;
             for(const i of base.items.slice().reverse()){
               if(!left)break;
               if(i.k!==k)continue;
               const key=Inventory.stackKey(i),count=min(i.n,remaining[key]||0);
               if(!count)continue;
               Inventory.take(base,k,count,i.id);
               remaining[key]-=count;left-=count
             }
             if(left)return false
           }else if(!removeFinds(base,k,n))return false
         }
         if(Inventory.load(base)>Inventory.capacity(base))return false;
         owner.pack=base;
         const counts=Inventory.totals(base);
         for(const k of Object.keys(owner.bag))owner.bag[k]=counts[k]||0;
         Object.assign(owner.bag,counts)
       }
       if(raid){
         sharedId=serial;
         raid.loot=loot;raid.knifeLoot=knifeLoot;
         if(remote)raid.cargo=next;
         else raid.pack=next;
         clampVitals(remote?g.peer:g.p,owner)
       }
       checkWeapon(owner);
       return true
     }
     return {loot,knifeLoot,receive,release,commit}
   }
   function moveEquipment(result,remote,error,{source,consumeBag}={}){
     if(result.error)return error(result.error);
     const actor=remote?g.peer:g.p,r=g.run;
     if(!actor||actor.hp<=0||g.guest)return error('当前不能更换装备');
     const {pack:next,outgoing,drop}=result;
     const piles=groundDrops(),cargo=cargoPlan(remote);
     let pile;
     if(outgoing||drop){
       const key=drop||Inventory.packs[outgoing.packType].key;
       pile=groundPile(actor,key,1,outgoing);
       if(result.dropItem){
         if(r)Object.assign(pile.grid.items[0],result.dropItem);
         else Object.assign(pile,{durability:result.dropItem.durability,quality:result.dropItem.quality})
       }
       if(r)for(const i of pile.grid.items){
         const k=i.k,durable=uniqueItem(k);
         const found=foundUnits(i,i.n,cargo);
         if(i.n>found){
           const key=Inventory.stackKey(i);
           pile.personal[key]=(pile.personal[key]||0)+i.n-found;
           if(durable)i.personal=true
         }
         if(found&&!cargo.release(i,found))return error('物资已变化');
         delete i.shared
       }
     }
     if(source&&r){
       const personal={...source.personal};
       for(const i of source.grid.items){
         const k=i.k,durable=uniqueItem(k);
         const carried=personalUnits(i,i.n,personal);
         if(carried)personal[Inventory.stackKey(i)]-=carried;
         const found=i.n-carried;
         if(!found)continue;
         const dest=durable&&next.items.find(a=>a.id===result.ids.get(i.id));
         cargo.receive(i,found,dest)
       }
     }
     for(const i of next.items)delete i.personal;
     if(!cargo.commit(next,true))return error('物资已变化');
     consumeBag?.();
     if(source){
       piles.splice(piles.indexOf(source),1);
       if(g.container?.key===source.sourceId){g.container=null;opened[0]=null;g.menu('')}
       if(g.coop?.searchKey===source.sourceId){
         if(!r)g.send('visitClose',{key:source.sourceId});
         g.coop.searchKey=null;opened[1]=null
       }
     }
     if(pile){piles.push(pile);view.fx(pile)}
     if(r&&partnerPack()&&(remote||source))g.send('loadout',{closed:source?.sourceId});
     if(!r)g.rev++;
     changed();snd('loot');
     const text=drop?'空间不足，'+db[drop]+'已放到脚边':pile?'已放下'+pile.name:
       result.ids?'已穿戴'+Inventory.packs[next.type].name:'已捡起'+db[source.packKey];
     if(remote)g.send('notice',{text,brief:text,cue:{bag:null},sound:'loot'});
     else msg(text,{bag:null},text);
     return true
   }
   function transferLoot(o,op,remote,direct=false){
     const p=remote?g.peer:g.p,r=g.run;
     const error=bagError(remote);
     if(!o||p?.hp<=0||o.packKey&&!groundDrops().includes(o)||!direct&&(op.key!==o.sourceId||op.key!==(remote?g.coop.searchKey:g.container?.key)||
        dist(p,o)>1.6||!sight(p).visible(o)||(r?g.w.roomAt(o.x,o.z)!==g.w.roomAt(p.x,p.z)||Math.abs((o.y||0)-p.y)>.65:o.y!==p.y)))return error('物资已不可取');
     const {k,action='take'}=op;
     if(op.rev!==(o.revision||0))return error('物资已变化');
     if(action==='bulk')return bulkTransfer(op,remote);
     const mine=remote?activePack(g.coop):pack();
     if(o.packKey&&(action==='pickupPack'||action==='wearPack')){
       const wearing=action==='wearPack'||mine.type==='none';
       const result=wearing?Inventory.swapBag(mine,o.grid):Inventory.collectBag(mine,o.grid);
       return moveEquipment(result,remote,error,{source:o})
     }
     if(typeof k!=='string'||!Object.hasOwn(Inventory.spec,k)||
         !takeActions.includes(action)&&!['put','sort','leave'].includes(action))return error('物资已变化');
     const put=action==='put';
     const restriction=put&&!direct&&Inventory.depositError(k,o.packKey);
     if(restriction)return error(restriction);
     const from=put?mine:o.grid;
     const id=op.id??from.items.find(i=>i.k===k)?.id;
     const src=from.items.find(i=>i.id===id&&i.k===k);
     if(!src)return error('物资已变化');
     op=transferOp(op,src);
     if(!op)return;
     if(action==='consume'&&k==='med')return startSalve(p,mine,src,error,o);
     if(directActions.includes(action)){
       const n=useContainerItem(from,op,remote,error,o.personal);
       if(n)return finishTransfer(o,op,remote,direct,n);
       return
     }
     const n=moveLootItem(o,op,remote,src,error);
     if(n)return finishTransfer(o,op,remote,direct,n)
   }
   // Apply one validated move. A batch publishes the resulting grids only once.
   function moveLootItem(o,op,remote,src,error,batch=false){
     const {k,action}=op,put=action==='put',sort=action==='sort';
     const mine=remote?activePack(g.coop):pack(),from=put?mine:o.grid;
     const plan=action==='mount'?Inventory.mountFrom(mine,from,src.id,op.mount):
       sort?Inventory.move(from,op):Inventory.transfer(from,put?o.grid:mine,op);
     if(!plan.pack)return error(plan.error);
     if(!sort&&plan.swapped&&(o.nearby||o.parcel||opened[+remote]?.nearby||remote&&!g.run))return error('此处只能拾取物品');
     if(sort)o.grid=plan.pack;
     else if(!g.run){
       const owner=remote?g.coop:own;
       owner.pack=put?plan.rest:plan.pack;
       o.grid=put?plan.pack:plan.rest;
       owner.bag=Inventory.totals(owner.pack);
       checkWeapon(owner)
     }else{
       const cargo=cargoPlan(remote),before=remote?g.coop:g.run,counts={...o.personal};
       // Split stacks in the return footprint draw from the same pre-swap
       // ownership counts. Consume each unit only once across those stacks.
       const remaining={};
       let updateBase=false;
       function record(item,n,deposit,dest){
         const key=Inventory.stackKey(item);
         let units=deposit?foundUnits(item,n,before):personalUnits(item,n,o.personal);
         if(deposit!==put&&plan.swaps.length>1&&!uniqueItem(item.k)){
           const bucket=deposit&&!World.recoverable(item.k)?item.k:key;
           remaining[bucket]??=deposit?foundUnits(item,Infinity,before):personalUnits(item,Infinity,o.personal);
           units=Math.min(n,remaining[bucket]);
           remaining[bucket]-=units
         }
         const personal=deposit?n-units:units;
         const found=n-personal;
         if(deposit){
           if(found&&!cargo.release(item,found))return false;
           if(dest&&personal)dest.personal=true
         }else if(found)cargo.receive(item,found,dest);
         if(personal){
           counts[key]=(counts[key]||0)+(deposit?personal:-personal);
           updateBase=true
         }
         return true
       }
       const equipped=plan.slot&&Inventory.gearSlot(k);
       const dest=uniqueItem(k)&&(equipped?Inventory.gearItem(plan.pack,equipped):
         plan.slot?plan.pack.accessories[plan.slot]:plan.pack.items.find(i=>i.id===plan.id));
       if(!record(src,plan.n,put,dest))return error('物资已变化');
       if(equipped&&dest.shared)(plan.pack.gearShared??={})[equipped]=dest.shared;
       for(const {original,item} of plan.swaps||[]){
         if(!record(original,item.n,!put,uniqueItem(item.k)&&item))return error('物资已变化')
       }
       if(!cargo.commit(put?plan.rest:plan.pack,updateBase))return error('物资已变化');
       if(updateBase)o.personal=counts;
       o.grid=put?plan.pack:plan.rest;
       if(updateBase&&!remote&&!batch)save()
     }
     if(action==='mount'&&!remote)g.bindNewMounts(mine,plan.pack);
     if(action==='equip'||action==='mount')wield(remote?g.coop:own,k,plan.id);
     if(action==='wear')clampVitals(remote?g.peer:g.p,remote?g.coop:own);
     return plan.n
   }
   function updateLoot(o){
     const r=g.run;
     o.revision=(o.revision||0)+1;
     o.used=!o.grid.items.length;
     const box=snapshot(o);
     if(!o.kind&&!o.packKey){
       o.loot=box.goods;
       const piles=groundDrops(),index=piles.indexOf(o);
       if(o.used&&index>=0){
         piles.splice(index,1);
         if(o.parcel&&opened[0]===o)opened[0]=g.container=null;
         if(o.corpse)r.c.fx.push({type:'dismantle',target:o.target,key:box.key,x:o.x,z:o.z,corpse:o.corpse,age:0,life:.82})
       }
       if(!o.used&&index<0){
         piles.push(o);
         if(o.corpse)r.c.fx=r.c.fx.filter(f=>f.type!=='dismantle'||f.key!==box.key)
       }
     }
     return box
   }
   function finishTransfer(o,op,remote,direct,n){
     const {k,action}=op,sort=action==='sort',box=updateLoot(o);
     if(!g.run){
       g.rev++;
       changed()
     }
     if(g.container?.key===box.key)g.container=box;
     if((!o.kind&&!o.packKey)||action==='leave')refreshNearby();
     if(g.coop?.searchKey===box.key||g.run&&direct&&remote)g.send('contents',{box},remote&&!sort);
     snd(sort?'click':'loot');if(!o.corpse||!o.used)view.fx(o);g.dirty();
     return n
   }
   // Fill partial stacks across all destination shelves before using a free cell.
   function depositAcross(items,units,stack,move){
     for(const item of items){
       let n=item.n;
       if(units.length>1&&!stack){
         for(const o of units){
           n-=move(o,{...item,n},true);
           if(!n)break
         }
       }
       for(const o of units){
         if(!n)break;
         n-=move(o,{...item,n},stack)
       }
     }
   }
   // One request, one revision and one result for both players. The client
   // supplies revealed IDs, never item quantities or destination layouts.
   function bulkTransfer(op,remote,stores){
     const {put,stack,ids}=op,panel=opened[+remote],owner=remote?g.coop:own;
     if(typeof put!=='boolean'||typeof stack!=='boolean'||put&&panel.nearby)return;
     const units=stores||[panel],mine=()=>remote?activePack(g.coop):pack();
     const drops=panel.nearby&&new Set(reachableDrops(remote?g.peer:g.p));
     const revealed=!put&&!stores&&!drops&&new Set(Array.isArray(ids)?ids:[]);
     const touched=new Set(),goods={};
     let total=0,reason;
     const failed=text=>{reason??=text};
     function move(o,item,stackOnly){
       const {id,k,n}=item;
       if(stackOnly&&!Inventory.canStack(put?o.grid:mine(),k,item))return 0;
       const step={action:put?'put':'take',quick:true,stackOnly,id,k,n};
       let moved;
       if(stores){
         const result=Inventory.transfer(put?own.pack:o.grid,put?o.grid:own.pack,step);
         if(!result.pack){failed(result.error);return 0}
         own.pack=put?result.rest:result.pack;
         o.grid=put?result.pack:result.rest;
         moved=result.n
       }else{
         moved=moveLootItem(o,step,remote,item,failed,true);
         if(!moved)return 0;
         if(drops)touched.add(o)
       }
       total+=moved;goods[k]=(goods[k]||0)+moved;
       return moved
     }
     if(put){
       depositAcross(Inventory.depositItems(mine(),owner,stores?g.container:panel),units,stack,move)
     }else{
       for(const unit of units)for(const item of unit.grid.items){
         if(revealed&&!revealed.has(item.id))continue;
         if(!drops){move(unit,item,stack);continue}
         const ref=panel.refs.get(item.id);
         if(!ref||!drops.has(ref.d)||ref.rev!==(ref.d.revision||0))continue;
         const src=ref.d.grid.items.find(i=>i.id===ref.id);
         if(src)move(ref.d,src,stack)
       }
     }
     if(!total)return bagError(remote)(reason||(stack?'没有可合并的物品堆':'没有可转移的物品'));
     if(stores){
       add(own.bag,goods,put?-1:1);checkWeapon(own);refreshStores(stores);changed();snd('loot')
     }else{
       if(g.run&&!remote)save();
       if(drops){
         for(const d of touched)updateLoot(d);
         if(!g.run){g.rev++;changed()}
         refreshNearby();snd('loot');g.dirty()
       }else finishTransfer(panel,op,remote,false,total)
     }
     const text=(stack?'已堆叠':put?'已存入':'已取出')+total+' 件';
     if(remote)g.send('notice',{text,brief:text,cue:{bag:null}});
     else msg(text,{bag:null},text);
     return total
   }
   // Only IDs and requested coordinates cross the wire for a guest move.
   // The host applies it to its own copy and verifies all quantities.
   function learnSkill(k){
     own.learned.push(k);
     if(k==='terraform'||k==='fishingRod')Inventory.prepareBelt(own);
     if(g.tool==='terraform'&&!g.finishType){
       g.finishType=Object.keys(World.surfaces).find(kind=>World.surfaces[kind].skill===k)||null
     }
     // Restore paid firearm research from older saves when its branch opens.
     for(const id of Object.keys(World.armory)){
       if(World.armory[id].branch==='枪械'&&!World.hidden.includes(id)&&own.blueprints.includes(id+'Plan')&&
         !World.knows(own,id)&&!World.missingSkill(own,id))own.learned.push(id)
     }
   }
   function applyDiagram(id){
     if(!Object.hasOwn(World.diagramTargets,id)||World.diagramKnown(own,id))return;
     const target=World.diagramTargets[id];
     if(!own.blueprints.includes(id))own.blueprints.push(id);
     learnSkill(target);
     const text='已学会'+db[target]+(World.scrolls.includes(id)?'，可在背包中为已解锁的法器装配':'，可在'+db[World.recipeStation(target)]+'制作');
     msg(text,{[id]:null},text);snd('craft');changed()
   }
   g.applyDiagram=applyDiagram;
   function useDiagram(remote,id,spend){
     const owner=remote?g.coop:own,actor=remote?g.peer:g.p,error=bagError(remote);
     if(!actor||actor.hp<=0||!Object.hasOwn(World.diagramTargets,id))return;
     const target=World.diagramTargets[id],scroll=World.scrolls.includes(id);
     if(scroll&&(g.run||g.guest))return error('请回到自己的岛屿后使用卷轴');
     if(World.diagramKnown(owner,id))return error('已学会'+db[target]+'，'+(scroll?'卷轴':'图纸')+'已保留');
     if(!spend())return;
     if(remote){
       owner.blueprints.push(id);owner.learned.push(target);
       g.send('loadout',{diagram:id})
     }else{
       applyDiagram(id);
       if(g.guest)g.share()
     }
     return true
   }
   function outside(p){
     return !g.run.below&&!g.w.roomAt(p.x,p.z)&&!g.w.houseAt(p.x,p.z)&&!p.lift&&!g.w.solid(p.x,p.z)
   }
   function useFieldItem(remote,op,item,error){
     const r=g.run,actor=remote?g.peer:g.p,owner=remote?g.coop:own;
     if(!item||item.k!==op.k||!actor||actor.hp<=0)return;
     const k=item.k,carried=activePack(owner),slot=World.fieldGoods[k]?.repairSlot;
     if(slot)return startRepair(actor,owner,item,slot,error,op.target);
     const spend=()=>useSupply(owner,k,item.id);
     if(['traumaKit','stimulant','adrenaline'].includes(k)){
       if(!consumeItem(actor,k,spend,error))return;
       changed();return true
     }
     if(!r)return error('仅限远征使用');
     if(['flare','beacon','balloon'].includes(k)&&!outside(actor))return error('请在地表室外使用');
     switch(k){
       case 'flare':
         if(r.airdrop)return error('空投正在途中');
         if(!spend())return;
         r.airdrop={x:actor.x,z:actor.z,left:8};
         tell('已发出信号，注意附近敌人！','alarm',{flare:null});break;
       case 'beacon':
         if(r.beacon||r.exiting)return error('已有撤离信号');
         if(!window.onShore(g.w.map,actor.x,actor.z))return error('请站在紧邻外海的岸边或栈桥边缘部署信标');
         if(!spend())return;
         r.beacon={kind:'exit',name:'临时撤离',x:actor.x,z:actor.z,y:actor.y,left:45};
         tell('临时撤离点已部署，全队集合后按 F','open',{beacon:null},undefined,true);break;
       case 'balloon':{
         const src=carried.items.find(i=>i.id===op.target&&i.k===op.good);
         if(!src||src.k===k||Inventory.spec[src.k].packType)return error('请在背包中选择本局战利品');
         const cargo=cargoPlan(remote);
         const n=min(3,src.n,foundUnits(src,src.n,cargo),Number.isInteger(op.n)?op.n:1);
         if(!(n>0))return error('只能回收本局搜获的物品');
         const next=Inventory.copy(carried);
         if(!stock(owner,k)||!Inventory.take(next,src.k,n,src.id)||!cargo.release(src,n)||!cargo.commit(next,false))return error('物资已变化');
         if(!spend())return;
         (raidCargo(owner).recovered??=[]).push({k:src.k,n,quality:src.quality,coating:src.coating,spell:src.spell,durability:Inventory.durability(src),affixes:src.affixes,dish:src.dish,...Inventory.preparation(src),mm:src.mm,g:src.g});
         const text='已送回家园 · '+db[src.k]+' ×'+n,cue={[src.k]:n};
         if(remote)g.send('notice',{text,sound:'loot',cue});
         else msg(text,cue);
         break
       }
       default:return
     }
     view.fx(actor,'#7effc7');snd('heal');
     if(remote)g.send('loadout');
     changed();return true
   }
   function stepField(r,dt){
     if(r.beacon&&(r.beacon.left-=dt)<=0){
       r.beacon=null;
       if(r.temporaryExit){r.exiting=false;r.temporaryExit=false}
     }
     if(!r.airdrop||(r.airdrop.left-=dt)>0)return;
     const {x,z}=r.airdrop;
     const surface=r.below?levels[0].w:g.w;
     const loot=World.containerLoot({kind:'airdrop',loot:{med:1,ammo:18,core:1}},surface.map.stage);
     const drop={x,z,y:surface.heightAt(x,z),name:'信号空投',airdrop:true,loot};
     if(Object.keys(loot).length)(r.below?levels[0].drops:r.drops).push(rollSource(drop,surface.map.stage));
     r.airdrop=null;
     tell('空投已落地','loot',{flare:null})
   }
   // A merged throwing stack can lose its ID. Keep shortcuts and placement
   // previews on a matching copy in the bag, never one from the pocket.
   g.rebindOrganizedPack=(before,after)=>{
     function replacement(k,id){
       const old=before.items.find(i=>i.id===id&&i.k===k&&!i.pocket&&!i.mount);
       if(!old||after.items.some(i=>i.id===id&&i.k===k))return id;
       return after.items.find(i=>!i.pocket&&!i.mount&&Inventory.sameStack(i,old))?.id??id
     }
     for(const [k,id] of Object.entries(own.raidCopies||{}))
       if(World.throwable(k))own.raidCopies[k]=replacement(k,id);
     const d=g.display;
     if(d&&!d.store)d.id=replacement(d.k,d.id)
   };
   function coatWeapon(remote,p,item,targetId,error){
     const result=Inventory.coat(p,item.id,targetId);
     if(!result.pack)return error(result.error);
     const cargo=cargoPlan(remote),target=p.items.find(i=>i.id===targetId);
     // Reassign finds on this stack to its coated key. Preserve the combined
     // total so neither a split stack nor a personal arrow becomes new loot.
     if(cargo.loot[item.k]&&!cargo.release(item,1))return error('药水数量已变化');
     if(World.recoverable(target.k)){
       const n=foundUnits(target,target.n,cargo);
       if(n){
         if(!cargo.release(target,n))return error('物资已变化');
         cargo.receive(result.pack.items.find(i=>i.id===targetId),n)
       }
     }
     if(!cargo.commit(result.pack,true))return error('物资已变化，请整理背包');
     return true
   }
   function bagOp(op,remote=false){
     if(!op||remote&&(!g.run||!partnerPack()))return;
     if(g.guest&&!g.run&&g.visitorBusy)return msg('正在同步背包');
     if(op.action==='leave'&&op.rows!==undefined)return applyBatch('leave',op.rows,op.token,remote);
     const p=remote?partnerPack():pack(),owner=remote?g.coop:own;
     const item=p.items.find(i=>i.id===op.id),k=item?.k;
     const error=bagError(remote);
     if(g.run&&g.guest){
       if(op.action==='organize')return g.send('pack',{op});
       if(['move','quickMove','equip','mount','group','leave','wear','spell','drink','eat','field','useDiagram','coat'].includes(op.action))g.send('pack',{op});
       return
     }
     let result;
     if(op.action==='field')return useFieldItem(remote,op,item,error);
     const actor=remote?g.peer:g.p;
     if(actor?.itemUse?.slot&&op.action==='wear'&&actor.itemUse.slot===op.slot)stopUse(actor);
     if(op.action==='useDiagram'){
       if(!item||op.k!=null&&op.k!==k)return;
       return useDiagram(remote,k,()=>useSupply(owner,k,item.id))
     }
     if(op.action==='coat'){
       if(k!=='poisonPotion'||op.k!=null&&op.k!==k||!actor||actor.hp<=0||actor.itemUse)return error('当前无法使用剧毒药水');
       if(!coatWeapon(remote,p,item,op.target,error))return;
       if(remote)g.send('loadout')
     }else if(op.action==='group'){
       if(!['waist','sling'].includes(op.group)||!actor||actor.hp<=0)return;
       const active=op.group==='sling'?Inventory.mounted(p,'sling'):Inventory.mounted(p,'main')||Inventory.mounted(p,'off');
       if(!active)return error(op.group==='sling'?'背挂没有武器':'腰挂没有武器');
       wield(owner,active.k,active.id)
     }else if(op.action==='mount'){
       if(!item||item.k!==op.k||!actor||actor.hp<=0||!weapons.includes(k))return error('武器已变化');
       result=Inventory.mountWeapon(p,item.id,op.mount,op.position)
     }else if(op.action==='organize')result=Inventory.organize(p,owner.weaponId);
     else if(op.action==='move'){
       if(op.k!=null&&op.k!==k)return error('物品已变化');
       result=Inventory.move(p,op)
     }
     else if(op.action==='quickMove'){
       if(!item||item.k!==op.k)return error('物品已变化');
       result=Inventory.quickInsert(p,k,item.n,item.id)
     }
     else if((op.action==='wear'&&op.slot==='back')||(op.action==='change'&&op.type==='none'&&!remote)){
       if(op.id==null&&p.type==='none')return error('未装备背包');
       return moveEquipment(Inventory.swapBag(p,null,op.id),remote,error)
     }
     else if(op.action==='wear'){
       result=Inventory.wear(p,op.slot,op.id,op.position);
       if(result.drop)return moveEquipment(result,remote,error)
     }
     else if(op.action==='spell'){
       const tool=op.tool||owner.weapon;
       if(!World.casters.includes(tool)||!stock(owner,tool)||!World.knows(owner,tool))return error('请先携带已解锁的法器');
       const target=op.id==null?Inventory.equipped(p,tool,owner.weaponId):item;
       if(target?.k!==tool)return error('法器已变化');
       if(!World.canCast(owner,op.k))return error('尚未学会这个法术');
       target.spell=op.k;
       if(g.run&&!target.shared){
         const base=owner.pack.items.find(i=>i.id===target.id&&i.k===tool);
         if(base)base.spell=op.k
       }
       owner[World.spellSlot(tool)]=op.k;
       if(!remote)msg((Inventory.usesOffhand(p,target)?'副手':target.mount==='main'?'主手':'')+db[tool]+'已装配'+db[op.k],{[op.k]:null})
     }else if(op.action==='drink'||op.action==='eat'){
       if(op.k!=null&&op.k!==k)return error('物品已变化');
       if(op.action==='eat'?Inventory.spec[k]?.group!=='food':!potions.includes(k))return;
       if(!consumeItem(actor,k,()=>useSupply(owner,k,item.id),error,item.dish))return;
     }
     else if(op.action==='equip'){
       if(!World.isCombatTool(op.k)||op.k!=='unarmed'&&!stock(owner,op.k))return error('未携带此武器');
       if(op.k!=='unarmed'&&op.id!=null&&!p.items.some(i=>i.k===op.k&&i.id===op.id))return error('武器已变化');
       wield(owner,op.k,op.id??(owner.weapon===op.k?owner.weaponId:undefined))
     }else if(op.action==='display'){
       if(g.run||g.guest||remote)return error('只能在自己的岛上放置物品');
       return selectCollectible(op.k,op.id)
     }else if(op.action==='leave'){
       const a=remote?g.peer:g.p,n=op.n??item?.n;
       if(!item||op.k!=null&&op.k!==k||!Number.isInteger(n)||n<1||n>item.n)return error('物品或数量已变化');
       if(!a||a.hp<=0)return;
       if(g.guest){
         if(!g.visitorPermissions?.drop)return error('岛主未允许丢下物品');
         return g.requestVisitItem('drop',{id:item.id,k,n})
       }
       if(Inventory.spec[k].packType){
         const next=Inventory.copy(p);
         Inventory.take(next,k,1,item.id);
         const outgoing=Inventory.bagGrid(Inventory.spec[k].packType);
         return moveEquipment({pack:next,outgoing},remote,error)
       }
       if(g.run){
         // A fresh pile uses the same accounting as depositing into a chest.
         // The host assigns its ID and location, never the remote request.
         const pile={...dropPoint(a),manual:true,sourceId:++sourceId,grid:Inventory.empty('box'),personal:{}};
         return transferLoot(pile,{action:'put',id:item.id,k,n,quick:true,rev:0},remote,true)
       }
       dropFrom(a,p,{id:item.id,k,n});own.bag[k]-=n;checkWeapon(own);refreshNearby()
     }else return;
     if(result?.error)return error(result.error);
     if(result?.pack){
       if(remote)g.coop.cargo=result.pack;
       else if(g.run)g.run.pack=result.pack;
       else own.pack=result.pack;
       if(op.action==='organize'&&!remote)g.rebindOrganizedPack(p,result.pack);
       if(op.action==='wear')clampVitals(remote?g.peer:g.p,owner);
       if((op.action==='move'||op.action==='quickMove')&&World.throwable(k)&&
          owner.weaponId===item.id&&result.n===item.n)owner.weaponId=result.id;
       if(op.action==='mount'&&op.mount){
         if(!remote)g.bindNewMounts(p,result.pack);
         wield(owner,k,item.id)
       }else checkWeapon(owner)
     }
     if(!remote){
       snd('click');changed();
       if(g.guest&&!g.run)g.share()
     }
     return result?.id||true
   }
   const forgeRoll=k=>Inventory.rollQuality(Math.random,World.forgeLevel(own,k));
   function planCraft(k,n){
     if(g.run||g.guest||typeof k!=='string'||!Number.isSafeInteger(n)||n<1||n>World.maxBatches||World.recipeLock(own,k))return false;
     const kind=World.recipeStation(k),orders=World.ordersAt(own,kind);
     const cost=World.batchCost(k,n),paid=World.payment(own,cost,k),parts={};
     if(!has(kind)||orders.length>=World.queueSize||!spendMaterials(paid,{},0,parts))return false;
     const start=max(Date.now(),orders.at(-1)?.end||0);
     const order={k,n,withParts:true,base:World.batchTime[k],end:start+World.craftTime(own,k)*n};
     if(k==='collector'||cost.waterJug||World.accessories[k]?.legacy)order.legacyCost=false;
     if(Object.keys(parts).length)order.parts=parts;
     if(cost.goldIngot)order.cursedPaid=cost.goldIngot-(paid.goldIngot||0);
     if(k==='steel'&&paid.iron)order.ironPaid=paid.iron;
     if(rolledEquipment(k))order.qualities=Array.from({length:n},()=>forgeRoll(k));
     if(World.isAccessory(k))order.accessories=Array.from({length:n},()=>Inventory.rollAccessory(k,forgeRoll(k)));
     own.orders.push(order);
     changed();g.share();snd(kind==='alchemy'||kind==='enchant'?'click':'build');return true
   }
   function resolveOrder(order,cancel=false){
     const index=own.orders.indexOf(order);
     if(g.run||g.guest||index<0)return false;
     const {k,n,end}=order,kind=World.recipeStation(k),now=Date.now();
     if(!has(kind))return false;
     if(cancel){
       if(end<=now)return false;
       const shift=min(end-now,World.orderTime(order,World.craftBonus(own)));
       for(const later of own.orders.slice(index+1))if(World.recipeStation(later.k)===kind)later.end-=shift;
       let cost=World.batchCost(k,n,order.legacyCost,!!order.withParts);
       if(order.cursedPaid)cost=World.substitute(cost,'goldIngot','cursedGold',order.cursedPaid);
       if(order.ironPaid)cost=World.substitute(cost,'ironOre','iron',order.ironPaid);
       let overflow=false;
       function refund(goods,item){
         const result=Inventory.insert(own.pack,goods,item);
         if(result.pack){own.pack=result.pack;add(own.bag,goods)}
         else{deliver(goods,undefined,item?.quality,item);overflow=true}
       }
       for(const [id,items] of Object.entries(order.parts||{})){
         delete cost[id];
         for(const item of items)refund({[id]:1},item)
       }
       if(Object.keys(cost).length)refund(cost);
       msg(overflow?'背包装不下的材料已退至仓库或岛心':'材料已退回背包')
       own.orders.splice(index,1);snd('click')
     }else{
       if(end>now)return false;
       // Claim only whole batches. The remainder stays on the workbench.
       const output=World.uncoated(k),batch=World.craftOutput(output);
       // Lock each batch before claiming, including orders from older saves.
       if(rolledEquipment(k))order.qualities??=Array.from({length:n},()=>Inventory.rollQuality(Math.random,0));
       let taken=0;
       while(taken<n){
         const grade=order.qualities?.[taken];
         const result=Inventory.insert(own.pack,batch,output!==k?{coating:1,quality:grade}:order.accessories?.[taken]??grade);
         if(!result.pack)break;
         own.pack=result.pack;taken++
       }
       if(!taken){msg('背包空间或负重不足');return false}
       const goods=World.craftOutput(output,taken);
       add(own.bag,goods);
       const grades=order.qualities?.splice(0,taken)??order.accessories?.splice(0,taken).map(i=>i.quality);
       for(const [id,items] of Object.entries(order.parts||{}))items.splice(0,taken*plans[k][id]);
       if(order.cursedPaid)order.cursedPaid=max(0,order.cursedPaid-taken*plans[k].goldIngot);
       // Ore was consumed first, so plates belong to the last batches.
       if(order.ironPaid)order.ironPaid=min(order.ironPaid,(n-taken)*plans.steel.ironOre);
       order.n-=taken;if(!order.n)own.orders.splice(index,1);
       if(weapons.includes(output)){selectWeapon(own,output,own.weapon===output?own.weaponId:undefined);g.tool=output}
       const summary=grades?.length?[...new Set(grades)].sort().map(q=>Inventory.qualities[q].name+' ×'+grades.filter(a=>a===q).length*batch[output]).join('、'):'';
       msg('已收取 '+World.names(goods)+(summary?' · '+summary:''),goods);snd('craft')
     }
     changed();g.share();return true
   }
   function saleItems(k,q){
     const items=own.pack.items.filter(i=>i.k===k&&!i.mount&&i.id!==own.weaponId&&(q==null||Inventory.rank(k,i)===q));
     if(k==='med')items.sort((a,b)=>Inventory.durability(a)-Inventory.durability(b));
     if(Inventory.isFish(k))items.sort((a,b)=>Fish.growth(a)-Fish.growth(b));
     return items
   }
   const onOwnIsland=()=>!g.run&&!g.guest&&g.s===own&&g.w.home&&g.p.hp>0;
   g.nearNest=o=>onOwnIsland()&&!g.restoring&&o?.kind==='grassNest'&&own.objects.includes(o)&&
     g.carry?.o!==o&&dist(o,g.p)<=3.4&&Math.abs(o.y-g.p.y)<1.6&&sight().visible(o);
   g.renamePet=(o,id,value)=>{
     if(!g.nearNest(o)||o.petId!==id)return false;
     const pet=Pets.get(own,id);
     if(Pets.status(pet)!=='home')return false;
     let name;
     try{name=Skins.readName(value)}
     catch(e){msg(e.message,{grassNest:null});return false}
     const previous=pet.name;
     pet.name=name;
     if(!save()){
       if(previous===undefined)delete pet.name;
       else pet.name=previous;
       return false
     }
     g.rev++;g.dirty();return true
   };
   g.petAction=(o,action,id)=>{
     if(!g.nearNest(o))return false;
     const result=Pets.act(own,o,action,id,spendMaterials);
     if(!result)return false;
     g.rev++;changed();snd('build');msg(result,{grassNest:null});return true
   };
   g.nearCasino=o=>onOwnIsland()&&!g.restoring&&World.isCasino(o?.kind)&&own.objects.includes(o)&&
     g.carry?.o!==o&&dist(o,g.p)<=3.4&&Math.abs((o.y||0)-g.p.y)<1.6&&sight().visible(o);
   g.casinoItems=type=>onOwnIsland()&&['weapon','art'].includes(type)?
     own.pack.items.filter(i=>Casino.eligible(i,own)===type):[];
   // Keep a jackpot together. A failed insertion never mutates the original
   // pack, and the pending prize retains the exact affixes from the draw.
   function fitPrize(pack,items){
     for(const item of items){
       const added=Inventory.quickInsert(pack,item.k,1,undefined,false,Inventory.itemSource(item));
       if(!added.pack)return;
       pack=added.pack
     }
     return pack
   }
   function commitCasino(o,pack,coins,last,pending){
     const before={pack:own.pack,bag:own.bag,coins:own.coins},previous=o.casinoLast,prize=o.casinoPending;
     if(pack!==own.pack){
       own.pack=pack;
       own.bag=Inventory.totals(pack)
     }
     own.coins=coins;
     o.casinoLast=last;
     if(pending)o.casinoPending=pending;
     else delete o.casinoPending;
     if(!save()){
       Object.assign(own,before);
       if(previous)o.casinoLast=previous;
       else delete o.casinoLast;
       if(prize)o.casinoPending=prize;
       else delete o.casinoPending;
       return {error:'存档失败，本次操作已取消'}
     }
     continuePlacement();g.dirty();g.share();
     return {ok:true}
   }
   g.playCasino=(o,bet,signature)=>{
     if(!g.nearCasino(o))return {error:'请靠近自己岛上的游乐设施'};
     if(g.p.itemUse)return {error:'请先结束当前物品的使用'};
     if(o.casinoPending)return {error:'请先领取上局奖励'};
     const item=bet?.type==='coins'?undefined:own.pack.items.find(i=>i.id===bet?.id);
     const quote=Casino.preview(own,o.kind,bet,item);
     if(quote.error)return {error:quote.error};
     if(signature!==quote.signature)return {error:'赌注或可选奖品已变化，请重新确认'};
     const stake=bet.type==='coins'?bet.amount:0,balance=World.cents(own.coins)-stake*100;
     if(balance<0)return {error:'金币不足'};
     if(!Number.isSafeInteger(balance+Math.max(...quote.rows.map(r=>r.coins||0))*100))return {error:'金币数量超出上限'};
     const result=Casino.roll(own,o.kind,bet,item);
     if(result.error)return result;
     let pack=own.pack,pending;
     if(item&&result.code!=='refund'){
       pack=Inventory.copy(pack);
       if(bet.type==='weapon'&&result.rewards.length){
         // Upgrade the actual copy, preserving its slot, bindings and coating.
         Object.assign(pack.items.find(i=>i.id===item.id),result.rewards[0])
       }else{
         Inventory.take(pack,item.k,1,item.id);
         const fitted=fitPrize(pack,result.rewards);
         if(fitted)pack=fitted;
         else pending=result.rewards
       }
     }
     const last={label:result.label,...(result.reels?{reels:result.reels}:{number:result.number})};
     const saved=commitCasino(o,pack,(balance+result.coins*100)/100,last,pending);
     return saved.error?saved:{...result,pending:!!pending}
   };
   g.collectCasino=o=>{
     if(!g.nearCasino(o)||!o.casinoPending)return {error:'没有可领取的奖励'};
     const pack=fitPrize(own.pack,o.casinoPending);
     if(!pack)return {error:'背包空间或负重不足，请先腾出位置'};
     return commitCasino(o,pack,own.coins,o.casinoLast)
   };
   g.canSellHere=k=>{
     if(!onOwnIsland()||k!=null&&!World.acceptsSale('market',k))return false;
     // The inventory polls this on refresh. Only an unassigned trader
     // needs the allocation pass used by old saves and newly built stalls.
     let staffed=false,waiting=false;
     for(const f of own.friends)if(f.job==='trade'){
       staffed=true;
       if(!f.stall)waiting=true
     }
     return staffed&&(waiting?World.markets(own):own.objects).some(o=>o.kind==='market'&&World.trader(own,o))
   };
   // The counter and the inventory use the same per-copy appraisal. Round
   // each jar or fish before adding it to the day's volume for that product.
   function salePlan(lines){
     const sales={},prices={};
     let gain=0;
     for(const {item,grid,n} of lines){
       const {k}=item;
       if(item.mount||grid===own.pack&&item.id===own.weaponId)return {error:'请先卸下或收起手持武器'};
       if(!World.acceptsSale('market',k))return {error:db[k]+'不可出售'};
       const bid=prices[k]??=World.quote(own,k);
       gain+=World.cents(World.saleValue(bid.unit,item))*n;
       sales[k]=(sales[k]??bid.sold)+n;
       if(!Number.isSafeInteger(sales[k]))return {error:'出售数量超出上限'}
     }
     const balance=World.cents(own.coins)+gain;
     if(!Number.isSafeInteger(balance))return {error:'金币超出上限'};
     return {sales,total:gain/100,coins:balance/100}
   }
   function sellSelection(lines,sale,n){
     for(const {grid,item,n} of lines){
       Inventory.take(grid,item.k,n,item.id);
       if(grid===own.pack)own.bag[item.k]-=n
     }
     own.coins=sale.coins;
     Object.assign(own.trade.sales[0],sale.sales);
     const text=Object.keys(sale.sales).length===1?db[lines[0].item.k]+' ×'+n:n+' 件物品';
     msg('售出'+text+'，获得 '+sale.total+' 金币',{coin:null},'金币 +'+sale.total);snd('loot')
   }
   // A shelf and the player's pack can both contain item 1. Resolve every
   // row against its live grid and validate the whole selection before taking
   // anything. A queued visitor request can never address the host's stores.
   function batchPlan(rows,remote){
     const actor=remote?g.peer:g.p,owner=remote?g.coop:own,p=activePack(owner);
     if(!actor||!p||actor.hp<=0||g.restoring)return {error:'当前不能操作物品'};
     if(!Array.isArray(rows)||!rows.length||remote&&rows.length>p.items.length)return {error:'请选择物品'};
     const lines=[],seen=new Set(),copies=[];
     const box=g.container,use=actor.itemUse;
     let stores,n=0;
     for(const row of rows){
       const {zone,id,k,n:amount}=row||{};
       let grid=p,shelf;
       if(zone!=='main'&&zone!=='pocket'){
         if(remote||g.guest||g.run||!box?.warehouse||typeof zone!=='string'||!/^shelf-\d+$/.test(zone))
           return {error:'仓库已不可用'};
         let error;
         stores??=storeGroup(box,text=>{error=text});
         if(!stores)return {error};
         shelf=Number(zone.slice(6));grid=stores[shelf]?.grid
       }
       const item=grid?.items.find(i=>i.id===id&&i.k===k);
       if(!item||item.mount||!!item.pocket!==(zone==='pocket')||seen.has(item)||
          !Number.isInteger(amount)||amount<1||amount>item.n)return {error:'物品或数量已变化，请重新选择'};
       if(grid!==p&&JSON.stringify(item)!==JSON.stringify(box.shelves[shelf].grid.items.find(i=>i.id===id)))
         return {error:'仓库物资已变化，请重新选择'};
       if(use&&(id===use.id&&grid===(salveSources.get(use)?.grid||p)||id===use.targetId&&grid===p))
         return {error:'请先停止使用选中的物品'};
       seen.add(item);n+=amount;
       lines.push({grid,item,n:amount});copies.push([zone,amount,item])
     }
     const visiting=!g.run&&(remote||g.guest);
     const dropError=visiting&&!g.visitorPermissions?.drop?'岛主未允许丢下物品':
       visiting&&g.visitorBusy?'正在同步背包':null;
     const buyer=!remote&&g.canSellHere();
     const sale=buyer?salePlan(lines):{error:g.run||visiting?'只能在自己岛上出售物品':'请先安排居民值守普通贸易站'};
     // The token is just a stale-preview check. All items, quantities, prices
     // and permissions are resolved again on the machine performing the edit.
     const token=JSON.stringify([g.run?.seed,stores&&[box.key,box.rev],buyer?[own.day,sale.total]:null,copies]);
     return {lines,n,stores,sale,dropError,token}
   }
   g.batchQuote=rows=>{
     const {error,n,token,sale,dropError}=batchPlan(rows,false);
     return {n:n||0,total:sale?.total??0,sellError:error||sale.error||null,dropError:error||dropError,token}
   };
   function dropSelection(lines,remote){
     const owner=remote?g.coop:own,actor=remote?g.peer:g.p,p=activePack(owner);
     const cargo=cargoPlan(remote),next=Inventory.copy(p);
     const piles=groundDrops(),staged=piles.slice();
     for(const {grid,item,n} of lines){
       const pile=itemPile(actor,item,n,staged);
       if(g.run){
         const found=foundUnits(item,n,cargo);
         if(found&&!cargo.release(item,found))return false;
         if(n>found&&!pile.packKey){
           pile.personal[Inventory.stackKey(item)]=n-found;
           if(uniqueItem(item.k))pile.grid.items[0].personal=true
         }
       }
       if(grid===p&&!Inventory.take(next,item.k,n,item.id))return false;
       staged.push(pile)
     }
     if(!cargo.commit(next,true))return false;
     for(const {grid,item,n} of lines)if(grid!==p)Inventory.take(grid,item.k,n,item.id);
     for(const d of staged.slice(piles.length)){piles.push(d);view.fx(d)}
     if(!g.run)g.rev++;
     refreshNearby();
     if(remote&&g.run)g.send('loadout');
     return true
   }
   function applyBatch(action,rows,token,remote){
     const sell=action==='sell';
     if(action!=='leave'&&(!sell||remote))return false;
     const {error,lines,n,stores,sale,dropError,token:current}=batchPlan(rows,remote);
     const fail=text=>{bagError(remote)(text);return false};
     if(error)return fail(error);
     if(sell?sale.error:dropError)return fail(sell?sale.error:dropError);
     if(token!==current)return fail('物品或报价已变化，请重新确认');
     if(g.guest)return g.run?g.send('pack',{op:{action:'leave',rows,token}})!==false:
       g.requestVisitItem('drop',{rows,token});
     if(sell)sellSelection(lines,sale,n);
     else{
       if(!dropSelection(lines,remote))return fail('物资已变化');
       const text='已丢下 '+n+' 件物品';
       if(remote)g.send('notice',{text,brief:text,cue:{bag:null}});
       else{msg(text,{bag:null},text);snd('click')}
     }
     if(stores)refreshStores(stores);
     if(!remote)continuePlacement();
     changed();if(sell)g.share();return true
   }
   g.batchItems=(action,rows,token)=>applyBatch(action,rows,token,false);
   function updateExpeditionPosts(){
     const now=Date.now();
     for(const o of own.objects)if(o.kind==='expeditionPost'&&o.workSince!=null){
       World.settleSite(o,true,now,{},own)
     }
   }
   function assignJob(index,job,stall){
     if(!Number.isInteger(index)||typeof job!=='string'||job!=='idle'&&!Object.hasOwn(World.jobs,job))return;
     const f=own.friends[index];
     if(!f)return;
     const shops=World.markets(own);
     const post=job==='trade'&&(stall?shops.find(o=>o.stall===stall):shops.find(o=>!World.trader(own,o)));
     if(job==='trade'&&(stall||shops.length)&&(!post||World.trader(own,post)))return;
     const sites=World.isWorksite(job)||World.isWorksite(f.job)?World.worksites(own):[];
     const site=sites.find(o=>o.kind===job&&(stall==null?!World.siteWorker(own,o):o.site===stall));
     if(World.isWorksite(job)&&(!site||World.siteWorker(own,site)))return;
     if(f.job===job&&f.stall===post?.stall&&f.site===site?.site)return;
     const before=World.craftBonus(own),now=Date.now();
     const prior=sites.find(o=>o.kind===f.job&&o.site===f.site);
     if(prior)World.settleSite(prior,false,now);
     if(site){World.settleSite(site,true,now,{},own);f.site=site.site}
     else delete f.site;
     f.job=job;
     if(own.quests&&job!=='idle')own.quests.worked=true;
     if(post)f.stall=post.stall;else delete f.stall;
     if(job==='farm')nextFarm=0;
     const after=World.craftBonus(own),tails={};
     // Scale the active order's remaining fraction, then append each queued
     // recipe at its own new duration. Finished orders keep their deadlines.
     if(before!==after)for(const order of own.orders){
       if(order.end<=now)continue;
       const kind=World.recipeStation(order.k),duration=World.orderTime(order,after);
       const remaining=tails[kind]?duration:max(1,R((order.end-now)*duration/World.orderTime(order,before)));
       order.end=(tails[kind]??now)+remaining;
       tails[kind]=order.end
     }
     changed();g.share();snd('click')
   }
   const needTrader='贸易站无人管理，请在「安排工作」中指派一名居民负责贸易。';
   function chargePurchase(station,{k,price}){
     own.coins=(World.cents(own.coins)-World.cents(price))/100;
     if(station.kind!=='market'||World.diagrams.includes(k)){
       const sold=own.trade.armSales??={};
       const tally=sold[station.stall]??={};
       tally[k]=(tally[k]||0)+1
     }else own.trade.bought[k]=(own.trade.bought[k]||0)+1
   }
   g.prepareExpedition=(station,row,action,n=1,slot)=>{
     if(!onOwnIsland()||station?.kind!=='loadoutStation'||!own.objects.includes(station)||
       dist(station,g.p)>3.4||!sight().visible(station))return {error:'请靠近自己的远征装配站'};
     if(g.p.itemUse)return {error:'请先结束当前物品的使用'};
     const plan=Loadout.plan(own,row,action,n,slot);
     if(plan.error)return plan;
     const before=own.pack,{k}=row.item;
     if(!cargoPlan(false).commit(plan.pack,true))return {error:'无法更新背包'};
     if(plan.store)plan.store.grid=plan.rest;
     if(plan.shop)chargePurchase(plan.shop,plan.lot);
     if(plan.bind){
       own[plan.bind.group][plan.bind.index]=k;
       if(k==='med')(own.raidCopies??={}).med=plan.id
     }
     if(action==='equip'&&weapons.includes(k)){
       g.bindNewMounts(before,own.pack);
       wield(own,k,plan.id)
     }
     clampVitals(g.p,own);
     continuePlacement();refreshStores();changed();g.share();snd('loot');
     return {n,key:plan.bind?.key}
   };
   function action(name,k,job,station){
     if(g.run||g.guest)return;
     if(['buy','sell','sellAll'].includes(name)){
       station??=World.markets(own).find(o=>o.kind==='market'&&World.trader(own,o));
       if(!station||!World.hasTrader(own,station))return msg(needTrader)
     }
     switch(name){
       case 'chartRoute':{
         if(!has('tower')||!World.routeItems.includes(k)||World.charted(own,k)||g.restoring)return;
         if(k==='goldChart'&&!World.storyOpen(own))return msg('先拼合白鸥号航图');
         if(!spendMaterials({[k]:1}))return;
         own.blueprints.push(k);
         if(k!=='goldChart'&&World.storyOpen(own))updateExpeditionPosts();
         const note=k==='goldChart'?'黄金乡航线已开通，普通贸易站开始供应金锭。':World.storyOpen(own)?
           '白鸥号航图已拼合，落叶林场、风车农庄、白沙渔村同时开放。各商铺已上架新货。':db[k]+'已收录，还差一份航线资料。';
         msg(note,{[k]:1},note);snd('craft');break}
       case 'upgradeRecipe':{
         const cost=World.upgradeCost(own,k);
         if(cost==null||!has(World.recipeStation(k)))return;
         if(own.coins<cost)return msg('金币不足');
         own.coins=(World.cents(own.coins)-cost*100)/100;
         own.forgeLevels[k]=World.forgeLevel(own,k)+1;
         snd('craft');break}
       case 'learn':{
         if(!Object.hasOwn(World.skills,k))return;
         const node=World.skills[k];
         if(!has(node.building))return msg('需要建造'+db[node.building]);
         const training=World.gymTraining(own,k),known=World.knows(own,k);
         if(known&&!training)return msg('已经点亮');
         if(training&&!training.cost)return msg('已练至满级');
         const blocked=World.missingSkill(own,k);
         if(blocked)return msg(blocked);
         if(training&&own.coins<training.coins)return msg('金币不足');
         if(!spendMaterials(training?training.cost:node.cost))return;
         if(!known)learnSkill(k);
         if(training){
           const level=training.level+1;
           own.coins=(World.cents(own.coins)-training.coins*100)/100;
           own.gymLevels[k]=level;
           // Keep any existing deficit when the limit rises.
           g.p[node.stat]+=node.gain;
           if(node.stat==='hp')g.p.maxHp=World.health(own);
           msg(node.name+'升至 '+level+' 级，'+node.effect,{[node.icon]:null});
           snd('craft');break
         }
         if(node.building==='cabin')msg('已解锁'+db[k]+'，按 '+homeKey('hammer')+' 建造',{house:null,check:null},'已解锁'+db[k]);
         else if(k==='fishingRod'){
           const text='已解锁鱼竿，按 '+homeKey(k)+' 选用，左键点水面抛竿';
           msg(text,{fishingRod:null},text)
         }
         else if(k==='terraform')msg('已解锁环境改造枪，按 '+homeKey(k)+' 选用。请继续研究地表外观。',{terraform:null});
         else if(k==='furnace')msg('铁匠铺已点火，解锁木炭和铁片配方。',{charcoal:null,iron:null},'冶铁升级完成');
         else msg('已点亮'+node.name+'，'+node.effect,{[node.icon]:null});
         snd('craft');break}
       case 'sell':case 'sellAll':{
         if(!onOwnIsland()||!World.acceptsSale(station.kind,k))return;
         const items=saleItems(k,Inventory.graded(k)?job??0:undefined);
         if(!items.length)return;
         const lines=(name==='sellAll'?items:items.slice(0,1)).map(item=>({grid:own.pack,item,n:name==='sell'?1:item.n}));
         const sale=salePlan(lines);
         if(sale.error)return;
         sellSelection(lines,sale,lines.reduce((total,line)=>total+line.n,0));break}
       case 'buy':{
         const lot=World.marketOffers(own,station).find(lot=>lot.k===k);
         if(!lot)return msg(k==='sulfurSeed'&&!World.hasHerbalist(own)?'先护送'+residentName(World.herbalist)+'回岛':'今日未上架');
         if(!lot.left)return msg('今日已售罄');
         const {n,price}=lot;
         if(own.coins<price)return msg('金币不足');
         const type=Inventory.spec[k].packType;
         if(type){
           if(own.pack.type==='none')own.pack.type=type;
           else{
             const result=Inventory.collectBag(own.pack,Inventory.bagGrid(type));
             if(!result.pack)return msg(result.error);
             own.pack=result.pack;add(own.bag,{[k]:1})
           }
         }else if(!award({[k]:n},{},false,lot.catch??lot.accessory??lot.quality))return;
         chargePurchase(station,lot);
         msg('购入'+db[k]+' ×'+n,{[k]:n});snd('loot');break}
       case 'craft':{
         const locked=World.recipeLock(own,k);
         if(locked)return msg(locked);
         const station=World.recipeStation(k);
         if(!has(station))return msg('先建造'+db[station]);
         const goods=World.craftOutput(k);
         let grade;
         if(!spendMaterials(World.payment(own,plans[k],k),goods,()=>grade=forgeRoll(k)))return;
         if(weapons.includes(k)&&own.bag[k]){
           selectWeapon(own,k,own.weapon===k?own.weaponId:undefined);g.tool=k
         }
         const label='制成 '+World.names(goods);
         const summary=rolledEquipment(k)&&grade!=null?label+' · '+Inventory.qualities[grade].name:undefined;
         msg(summary||label,goods,summary);snd('craft');break}
       case 'equip':return bagOp({action:'equip',k});
       case 'expand':
         if(!has('cabin'))return msg('需要先建造木屋');
         if(!expandCost())return msg('岛屿已满级');
         if(k!=null&&Number(k)!==own.level+1)return;
         if(own.expansionEnd)return msg(Date.now()<own.expansionEnd?'岛屿正在扩建':'请在木屋科技树确认扩建');
         if(!spendMaterials(expandCost()))return;
         own.expansionEnd=Date.now()+World.islandLevels[own.level+1].duration;
         msg('已开始扩建，计时结束后请在木屋科技树确认。',{house:own.level+1},'扩建已开始');
         snd('build');changed();return;
       case 'confirmExpand':
         if(!own.expansionEnd||Number(k)!==own.level+1||!has('cabin'))return;
         if(Date.now()<own.expansionEnd)return msg('岛屿正在扩建');
         delete own.expansionEnd;
         World.expandIsland(own,g.w);
         msg('岛屿升至 '+own.level+' 级'+(Object.keys(World.islandLevels[own.level].nodes).length?'，可研究新设施':''),{house:own.level},'岛屿已扩建');
         snd('build');changed(true);return;
       case 'sleep':
         if(own.minute>=480)own.day++;
         own.minute=480;
         restoreVitals();
         msg('休息至清晨，生命、体力和魔力已恢复',{sun:null},'已到清晨');snd('heal');break;
       case 'candidate':
         if(!Characters.available(own,k)||own.queue.includes(k))return;
         own.queue.unshift(k);
         break;
       case 'removeCandidate':
         if(!own.queue.includes(k))return;
         own.queue=own.queue.filter(id=>id!==k);
         msg('已将「'+residentName(k)+'」移出待救名单',{people:null},'已移出待救名单');
         break;
       case 'priority':if(!own.queue.includes(k))return;own.queue=[k,...own.queue.filter(n=>n!==k)];break;
       case 'worker':return assignJob(k,job,station);
       case 'home':cancelWork();returnHome(g.p);msg('已回到岛心',{house:null});break;
       default:return
     }
     changed();g.share()
   }
   function expandCost(){return World.islandLevels[own.level+1]?.cost}
   // Stage both produce and returned seeds across warehouses. A partial fit
   // must leave the whole crop on its plot and every stack untouched.
   function storeHarvest(stores,items){
     const pending=new Map();
     for(const [k,count] of Object.entries(items)){
       let left=count;
       for(const stackOnly of [true,false]){
         for(const o of stores){
           const grid=pending.get(o)||o.grid;
           if(stackOnly&&!Inventory.canStack(grid,k))continue;
           const result=Inventory.quickInsert(grid,k,left,undefined,stackOnly);
           if(!result.pack)continue;
           pending.set(o,result.pack);left-=result.n;
           if(!left)break
         }
         if(!left)break
       }
       if(left)return false
     }
     for(const [o,grid] of pending)o.grid=grid;
     return true
   }
   const canPlant=k=>k!=='sulfurSeed'||World.hasHerbalist(own);
   let nextFarm=0;
   function tendFields(plots,rain){
     const stores=World.warehouses(own);
     if(!stores.length)return;
     const seeds=Object.keys(World.crops).filter(k=>canPlant(k)&&!World.saplings[k]),blocked=new Set();
     let worked=false;
     function sow(plot,seed){
       if(!stores.some(o=>Inventory.take(o.grid,seed,1)))return false;
       const water=!rain&&!plot.water;
       plot.plant=World.crops[seed];plot.age=0;plot.water=true;
       if(g.w.home)queueFieldJob(plot,true,water);
       worked=true;return true
     }
     // Give each harvested plot first use of its own seed before filling
     // other tilled plots. Rotate seed types while there is stock.
     for(const plot of plots){
       const k=plot.plant;
       if(!k||World.isSapling(k)||plot.age<World.cropTime||blocked.has(k))continue;
       if(!harvest(plot,stores)){blocked.add(k);continue}
       worked=true;
       const seed=World.seedFor[k];
       if(canPlant(seed))sow(plot,seed)
     }
     for(const plot of plots){
       if(plot.plant)continue;
       while(seeds.length){
         const seed=seeds.shift();
         if(sow(plot,seed)){seeds.push(seed);break}
       }
       if(!seeds.length)break
     }
     if(worked){refreshStores();g.rev++;view.invalidate();changed()}
   }
   // Fractional frame steps can leave a crop a fraction of a microsecond short.
   const cropEpsilon=1e-6;
   function advance(dt){
     const s=own;s.minute+=dt*2;
     if(s.minute>=1440){s.day+=floor(s.minute/1440);s.minute%=1440}
     const sky=World.weather(s);
     if(cropsAway.size)return sky;
     const farmers=World.jobCount(s,'farm'),rain=sky.rain>=.1;
     const plots=Object.values(s.plots);
     let ripened=false,grew=false;
     for(const plot of plots){
       if(plot.plant&&(farmers||rain)&&!plot.water){
         plot.water=true;g.rev++;
         if(g.w.home&&!rain)queueFieldJob(plot,false,true)
       }
       if(plot.plant&&plot.water&&plot.age<World.cropTime){
         plot.age+=dt;
         if(plot.age>=World.cropTime-cropEpsilon){plot.age=World.cropTime;ripened=true}
       }
       if(plot.age>=World.cropTime&&World.isSapling(plot.plant)){
         const {x,z,y,plant:kind}=plot;
         // Wait for occupants to move away before creating a solid tree.
         if(!g.run&&[g.p,g.peer,...g.locals].some(a=>a&&World.overlaps(x,z,kind,a)))continue;
         s.objects.push({x,z,y,kind,resource:true});
         delete s.plots[key(x,z)];grew=true
       }
     }
     if(grew&&!g.run){changed(true);g.share()}
     // Retry missing seeds or full shelves once a second. Let a manual
     // planting or harvest already in progress reach its impact first.
     if(farmers&&(ripened||g.t>=nextFarm)&&!g.task){
       nextFarm=g.t+1;
       tendFields(grew?Object.values(s.plots):plots,rain)
     }
     return sky
   }
   let routes;
   // Only the visuals wait for the farmer. Growth and warehouse transactions
   // run on the normal clock, even when the player is away from the island.
   const fieldJobs=new Map();
   function queueFieldJob(plot,sow,water){
     const {x,z,y,plant}=plot,id=key(x,z);
     fieldJobs.set(id,{id,x,z,y,plant,sow,water})
   }
   function farmVisit(f,rebuild){
     let a=f.fieldJob;
     if(a&&fieldJobs.get(a.id)!==a){
       delete f.fieldJob;f.goal=null;a=null
     }
     if(!a){
       for(const task of fieldJobs.values()){
         if(task.worker!=null)continue;
         if(!a||dist(f,task)<dist(f,a))a=task
       }
       if(!a)return false;
       // Waiting behind other plots does not count against the travel timeout.
       a.worker=f.worker;a.until=g.t+18;f.fieldJob=a;f.goal={x:a.x,z:a.z};f.job='farm';
       f.path=routes.path(f,a)
     }else if(rebuild)f.path=routes.path(f,a);
     // Use the normal half-tile path, stopping one reach short. Never
     // scatter through a fence just because the field is close in a line.
     const d=dist(f,a);
     if(f.path.length>2)return false;
     if(d>1.04||Math.abs(a.y-f.y)>1||g.w.obstacle((f.x+a.x)/2,(f.z+a.z)/2,.14)){
       if(f.path.length)return false;
       fieldJobs.delete(a.id);delete f.fieldJob;f.goal=null;return false
     }
     if(!a.mode){
       if(d>.04){f.dx=(a.x-f.x)/d;f.dz=(a.z-f.z)/d}
       Object.assign(a,{mode:a.sow?'seed':'water',tool:a.sow?World.seedFor[a.plant]:'water',
         dx:f.dx,dz:f.dz,impact:a.sow?.83:.52,progress:0,hit:false,success:true})
     }
     a.progress=min(1,a.progress+g.dt/(a.mode==='seed'?1.06:1.12));
     if(!a.hit&&a.progress>=a.impact){
       a.hit=true;
       if(a.mode==='seed')a.sow=false;
       else a.water=false
     }
     if(a.progress>=1){
       if(a.water){delete a.mode;a.hit=false}
       else{fieldJobs.delete(a.id);delete f.fieldJob;f.goal=null}
     }
     return true
   }
   // Face the chopping block or stone face. If a wall blocks the front,
   // stand on a clear flank instead. Reuse the route until the layout changes.
   function siteVisit(f,site,rebuild){
     const tool=World.worksiteRecipes[site.kind]?.tool;
     if(rebuild||f.site!==site.site||!f.goal){
       let goal;
       for(const side of [0,1,3,2]){
         const [dx,dz]=World.offset(g.w.turnOf(site)+side,0,1);
         const x=site.x+dx*1.38,z=site.z+dz*1.38;
         if(g.w.floor(x,z,site.y)===site.y&&!g.w.obstacle(x,z,.14)){
           goal={x,z,dx:-dx,dz:-dz};break
         }
       }
       f.site=site.site;f.job=site.kind;delete f.siteJob;
       f.goal=goal||site;
       f.path=f.y===0&&site.y===0?routes.path(f,f.goal):[];
       // The normal path grid only covers ground level. Staff a raised or
       // enclosed site at its work face, as with a trade stall.
       if(goal&&(!f.path.length||dist(f.path[0],goal)>.36)){
         Object.assign(f,{x:goal.x,z:goal.z,y:site.y,path:[]})
       }
     }
     if(f.path.length)return false;
     if(f.goal===site)return true;
     const {x,z,dx,dz}=f.goal;
     f.x=x;f.y=site.y;f.z=z;f.dx=dx;f.dz=dz;
     if(!tool||g.carry?.o===site||!g.guest&&World.siteFull(site)){
       delete f.siteJob;return true
     }
     const task=f.siteJob??={tool,mode:'gather',dx,dz};
     task.progress=min(1,((g.t+f.worker*.37)%(tool==='axe'?1.75:1.45))/1.06);
     return true
   }
   function workers(s){
     if(!g.w.home)return;
     if(g.locals.length!==s.friends.length){
       g.locals=s.friends.map((f,i)=>({...actor(0,1),characterId:f.id,worker:i}));
       for(const a of fieldJobs.values())delete a.worker
     }
     if(fieldJobs.size){
       const farming=s.friends.some(f=>f.job==='farm');
       const rain=World.weather(s).rain>=.1;
       for(const [id,a] of fieldJobs){
         const plot=s.plots[id];
         if(!farming||!plot?.water||plot.plant!==a.plant||a.worker!=null&&!a.mode&&g.t>a.until){fieldJobs.delete(a.id);continue}
         if(rain)a.water=false;
         if(a.worker!=null&&s.friends[a.worker]?.job!=='farm')delete a.worker;
         if(a.worker==null&&a.mode){delete a.mode;a.hit=false}
         if(!a.sow&&!a.water&&!a.hit)fieldJobs.delete(a.id)
       }
     }
     if(!g.locals.length)return;
     const rebuild=routes?.world!==g.w;
     if(rebuild)routes=residentRoutes(g.w);
     let blocked=false;
     for(const [i,f] of g.locals.entries()){
       const {id,job}=s.friends[i];
       f.characterId=id;f.moving=false;
       const post=job==='trade'&&s.friends[i].stall&&s.objects.find(o=>o.stall===s.friends[i].stall);
       if(job!=='farm'&&f.fieldJob){
         delete f.fieldJob;f.goal=null
       }
       const site=World.isWorksite(job)&&s.objects.find(o=>o.kind===job&&o.site===s.friends[i].site);
       if(f.site&&!site){
         delete f.site;delete f.siteJob;f.goal=null;
         if(f.y!==0)Object.assign(f,{x:0,y:0,z:1})
       }
       if(post){
         const [dx,dz]=World.offset(post.turn,0,1);
         Object.assign(f,{x:post.x-.24*dx,y:post.y,z:post.z-.24*dz,dx,dz,job,stall:post.stall,path:[],goal:null});
         continue
       }
       if(f.stall){
         delete f.stall;
         Object.assign(f,{x:0,y:0,z:1,goal:null})
       }
       if(g.counter?.station===f)continue;
       if(site&&siteVisit(f,site,rebuild))continue;
       if(job==='farm'&&farmVisit(f,rebuild))continue;
       const visit=floor(g.t/5+i*2.63),newJob=!f.goal||job!==f.job;
       if(!site&&!f.fieldJob&&(newJob||(!f.path.length&&visit!==f.visit))){
         const a=Iso.hash(visit,i)*6.28;
         const plots=job==='farm'&&(newJob||visit%2===0)?Object.values(s.plots):[];
         const plot=plots.length&&plots[(floor(visit/2)+i)%plots.length];
         f.goal=plot?{x:plot.x,z:plot.z}:{x:cos(a)*(2+i%4),z:1+sin(a)*(2+i%3)};
         f.visit=visit;f.job=job;f.path=routes.path(f,f.goal)
       }else if(rebuild&&!site&&!f.fieldJob)f.path=routes.path(f,f.goal);
       const to=f.path.at(-1);
       if(!to)continue;
       const dx=to.x-f.x,dz=to.z-f.z,len=hypot(dx,dz),step=min(len,g.dt*1.12);
       if(!len){f.path.pop();continue}
       f.dx=dx/len;f.dz=dz/len;
       if(step===len){
         move(f,dx,dz);
         if(f.x===to.x&&f.z===to.z)f.path.pop()
       }else move(f,f.dx*step,f.dz*step);
       if(step&&!f.moving)blocked=true
     }
     if(blocked)routes=null
   }
   // Work is timed from a button press. Only the impact applies the transaction.
   // Pending actions and held props never enter the island save.
   let apply=null,validWork=null,paintShot=null;
   function cancelWork(){
     g.fishing=null;
     if(g.p.gather){
       if(g.guest)g.send('cancelGather',{scene:g.w.map.id});
       g.p.gather=null
     }
     g.painting=false;paintShot=null;
     apply=validWork=null;g.task=null;g.confirmBreak=null;g.display=null;
     if(g.carry){Carry.cancel(g);view.invalidate()}
     g.dirty()
   }
   function stage(mode,tool,target,kind,commit,duration=.46,impact=.50){
     const {p}=g,x=target.x,z=target.z,y=target.y??0;
     const len=hypot(x-p.x,z-p.z);
     if(len>.05){p.dx=(x-p.x)/len;p.dz=(z-p.z)/len}
     g.task={mode,tool,kind,x,z,y,dx:p.dx,dz:p.dz,started:g.t,duration,impact,progress:0,hit:false,success:false};
     apply=commit;validWork=null
   }
   function stageBreak(mode,target,commit,hits){
     // The final swing lands at full charge. Leave a short recovery for the
     // follow-through and debris, independent of how many blows were needed.
     const seconds=hits*.36,duration=seconds+.18;
     stage(mode,mode==='chop'?'axe':'pick',target,target.kind||'block',commit,duration,seconds/duration);
     const a=g.task,{tool,p}=g,feet=p.y;
     a.hold=hits;a.swing=0;
     const column=!target.kind&&g.w.get(a.x,a.z)?.join();
     validWork=()=>g.tool===tool&&p.y===feet&&!p.moving&&!p.lift&&!p.vy&&!p.dash&&
       dist(p,a)<=World.breakReach(target)&&sight().visible(a)&&
       (target.kind?onSurface()&&own.objects.includes(target)&&target.kind===a.kind&&
         target.x===a.x&&target.z===a.z&&target.y===a.y:g.w.get(a.x,a.z)?.join()===column)
   }
   function stepWork(dt,holding){
     const a=g.task;
     if(!a)return;
     if(g.run||g.guest||g.p.hp<=0){cancelWork();return}
     if(a.hold&&!a.hit&&(!holding||!validWork()))return cancelWork();
     const previous=a.progress;
     workPose(a,a.progress+dt/a.duration);
     if(a.hold&&a.progress<a.impact){
       const cycles=(a.hold-.5)/a.impact;
       if(floor(previous*cycles+.5)<floor(a.progress*cycles+.5))snd(a.mode==='chop'?'chop':'dig')
     }
     if(!a.hit&&a.progress>=a.impact){
       const fn=apply;apply=validWork=null;a.hit=true;
       a.success=!fn||(a.mode==='terraform'||sight().visible(a))&&fn()===true;
       if(a.success&&a.mode==='demolish')snd('break')
     }
     if(a.progress>=1)g.task=null
   }
   function onSurface(p=g.p){
     return p.y>=-1&&!g.w.roof(p.x,p.z,p.y)
   }
   function fishingEvent(event){
     if(!event)return;
     const f=g.fishing;
     if(event==='splash'||event==='bite'){
       view.fx({...f,y:World.seaLevel},'#c4ffff',event==='bite'?9:5);
       snd(event==='bite'?'fishBite':'pawSplash');g.dirty();return
     }
     if(event==='pull'||event==='miss'){
       snd(event==='pull'?'fishReel':'fishSlip');return
     }
     g.fishing=null;g.dirty();
     if(event==='cancel')return;
     if(event==='far')return msg('离浮标太远，已收回鱼钩',{fishingRod:null},'离浮标太远，已收回鱼钩');
     view.fx({...f.fish,y:World.seaLevel},'#e2ffff',10);
     if(event!=='caught'){
       snd('fishSlip');
       return msg(event==='escaped'?'它挣脱了鱼钩':'它游得太远了',{fishingRod:null})
     }
     const item=f.item,pack=own.pack,drops=own.drops.length;
     if(!award({[item.k]:1},{},true,item))return;
     view.landFish?.(f.fish,item.k,g.t);
     const location=own.pack!==pack?'':own.drops.length>drops?' · 已送到岛心':' · 已存入仓库';
     const text='钓到'+db[item.k]+' · '+Fish.size(item)+location;
     msg(text,{[item.k]:1},text);snd('reveal'+(Fish.species[item.k].quality+1));changed()
   }
   function fish(tile,right){
     if(right)return g.fishing?cancelWork():select(own.weapon);
     if(g.fishing)return fishingEvent(Fishing.reel(g.fishing,tile.cursor??tile));
     const point=tile.sea===undefined?tile:tile.sea;
     const issue=Fishing.castError(g,point);
     if(issue)return msg(issue);
     delete g.p.gesture;
     g.fishing=Fishing.cast(g.p,point);snd('fishCast');g.dirty();
     return true
   }
   // When planting or placing something, test the ground, even if the
   // pointer also overlaps a tall prop standing on a different cell.
   function workTarget(tile){
     if((g.tool==='terraform'||shaping())&&!g.display)return finishTarget(tile);
     // The visible stovetop projects over a different ground cell.
     if((g.carry?.kind==='pot'||g.tool==='hammer'&&g.build==='pot')&&
        (tile.o?.kind==='stove'||tile.o?.kind==='pot'))return tile.o;
     const selectObject=!g.carry&&!g.display&&(g.tool==='pick'||g.tool==='carry'||World.isCombatTool(g.tool));
     return selectObject&&tile.o||tile
   }
   function demolitionLock(o){
     if(o.kind==='grassNest'&&Pets.status(Pets.get(own,o.petId))==='egg')return '蛋正在孵化，请搬迁草窝或等它破壳';
     if(o.casinoPending)return '请先领完奖励再拆除'+db[o.kind];
     if(o.kind==='warehouse'&&o.grid.items.length)return '请先清空这座仓库再拆除';
     if(o.kind==='expeditionPost'&&World.siteState(o).count)return '请先领完远征奖励再拆除招募站'
   }
   function beginWork(tile,right=false,nearby=false){
     if(g.run||g.guest)return;
     if(g.tool==='fishingRod'&&!nearby&&tile&&!g.display)return fish(tile,right);
     if(g.tool==='terraform'&&right&&!nearby)return select(own.weapon);
     if(g.tool==='hammer'&&!nearby){
       if(right)return select(own.weapon);
       if(!g.build)return
     }
     if(!tile||g.p.dash>0)return;
     const {w,p,tool}=g,{x,z}=tile;
     if(g.display)return right?dropCollectible():placeDisplay(tile);
     if(right&&tool==='carry')return cancelWork();
     // A horizontal swing must never collect or dismantle a prop above it.
     if(right&&tool==='pick'&&tile.o?.y>p.y)return;
     if(g.task&&!g.task.hit)return;
     if(p.lift||p.vy)return msg('落地后再操作地形和设施');
     if(!sight().visible(workTarget(tile)))return msg('看不清目标，请换个位置或补充照明');
     if(shaping()&&!nearby){
       const target=shapeTarget(tile),issue=shapeError(target);
       if(issue)return msg(issue);
       return stage('shape','hammer',target,target.kind,()=>applyShape(target),.46,.5)
     }
     if(tool==='terraform'&&!nearby){
       const target=finishTarget(tile),issue=finishError(target);
       if(issue)return msg(issue);
       return startPaintShot(target)
     }
     if(tool==='carry'&&!nearby){
       if(!g.carry){
         const why=Carry.take(g,tile);if(why)return msg(why);
         view.invalidate();g.dirty();snd('lift');
         stage('take','carry',g.carry,g.carry.kind,null,.32,.5)
       }else{
         const kind=g.carry.kind;
         const dest=Carry.destination(g,tile);
         const why=Carry.check(g,dest.x,dest.z,dest.y);if(why)return msg(why);
         stage('put','carry',dest,kind,()=>{
           const err=Carry.place(g,dest.x,dest.z,dest.y);if(err)return msg(err);
           snd('build');return true
         },.48,.68)
       }
       return
     }
     // Only a visible pixel hit can target a prop. The tile underneath
     // a roof or beside a raised block may belong to another layer.
     const o=tile.o;
     if(o!==g.confirmBreak?.o)g.confirmBreak=null;
     const resource=o?.resource?o:null;
     const equipped=World.isCombatTool(tool);
     if(resource&&(equipped||tool==='pick'||nearby)){
       if(!onSurface())return msg('请在地表采集');
       if(dist(resource,p)>2.5)return msg('走近后再采集');
       const wood=World.isSapling(resource.kind);
       return stageBreak(wood?'chop':'dig',resource,()=>collect(resource),resource.kind==='bush'?2:4)
     }
     const plot=own.plots[key(x,z)];
     if(nearby&&plot&&!plot.plant){select(g.seed);return beginWork(plot)}
     if(equipped&&!nearby)return interact(o);
     if(tool==='hammer'&&g.build&&!nearby){
       const issue=buildError(tile);
       if(issue)return msg(issue);
       const target=workTarget(tile);
       return stage('build','hammer',{x:target.x,z:target.z,y:w.floor(target.x,target.z)},g.build,()=>work(tile),.55)
     }
     if(tool==='pick'&&o&&!o.resource&&!nearby&&own.objects.includes(o)){
       if(!onSurface())return msg('请回到地表再拆除设施');
       if(!Carry.canTake(o))return msg('码头和渡船为固定设施');
       if(dist(p,o)>World.breakReach(o))return msg('请靠近设施');
       const lock=demolitionLock(o);if(lock)return msg(lock);
       if((!o.built&&!decor(o)||o.petId)&&g.confirmBreak?.o!==o){
         g.confirmBreak={o,until:g.t+3};
         if(o.petId)msg('再次按住拆窝。宠物将在现实时间 24 小时后离岛，可用空窝召回');
         return
       }
       g.confirmBreak=null;
       return stageBreak('demolish',o,()=>work(tile,right,true),5)
     }
     if(hypot(x-p.x,z-p.z)>3.3)return msg('距离太远，靠近一些');
     if(!right&&plot?.age>=World.cropTime&&plot.plant)return stage('harvest','hoe',plot,plot.plant,()=>harvest(plot));
     if(nearby)return interact(o);
     const y=tile.y??w.floor(x,z,p.y)??p.y;
     if(tool==='pick'){
       const block={x,z,y};
       const issue=terrainError(block,right);
       if(issue)return msg(issue);
       return stageBreak('dig',{x,z,y:right?p.y+1:y},()=>work(block,right),3)
     }
     const mode=Object.hasOwn(World.crops,tool)?'seed':({hoe:'hoe',water:'water'})[tool];
     if(!mode)return;
     stage(mode,tool,{x,z,y},tool,()=>work(tile,right),.41)
   }
   function useNearby(){
     if(g.fishing)return cancelWork();
     if(g.p.itemUse)return cancelItemUse();
     if(g.display)return g.run?cancelDisplay():undefined;
     if(g.run||g.guest)return interact();
     if(g.carry)return msg('请先放下物品，或按 Esc 取消搬运');
     const o=find();
     if(o?.resource||o?.age!=null&&(!o.plant||o.age>=World.cropTime)){
       return beginWork({...o,o},false,true)
     }
     return interact(o)
   }
   const decor=o=>seating.includes(o?.kind)||['lamp','fence','sign'].includes(o?.kind);
   function hand(){
     if(g.run)return null;
     const c=g.carry;
     const held=c?{x:c.x,z:c.z,y:c.y,kind:c.kind}:null;
     if(c?.kind==='display'){
       held.k=c.o.k;
       if(c.o.packed)held.packed=true
     }
     if(c?.o?.open)held.open=true;
     if(c?.o&&Object.hasOwn(recipes,c.kind)){
       held.originTurn=g.w.turnOf(c.o);
       held.turn=c.turn??held.originTurn
     }
     if(c?.o?.resource)held.variant=World.variant(c.o);
     return {tool:g.display?null:g.tool,job:g.task,held,fishing:g.fishing?Fishing.pose(g.fishing):undefined}
   }
   // A preview refers to one stack. Bound building materials can also use warehouse stock.
   function displaySource(d=g.display){
     if(!d||d.dropOnly!==!!g.run)return;
     const grid=d.store?World.warehouses(own).find(o=>key(o.x,o.z)===d.store)?.grid:pack();
     if(grid?.items.some(i=>i.id===d.id&&i.k===d.k))return grid
   }
   function nextPlacement(d){
     const stack=pack().items.find(i=>i.k===d.k);
     if(stack)return {...d,id:stack.id,store:undefined};
     if(d.k==='block'&&!g.run){
       for(const shelf of World.warehouses(own)){
         const item=shelf.grid.items.find(i=>i.k===d.k);
         if(item)return {...d,id:item.id,store:key(shelf.x,shelf.z)}
       }
     }
     return null
   }
   // Only advance after our own successful placement or drop. A stale selection
   // (e.g. an item moved into storage) must not spend a different stack.
   function continuePlacement(){
     if(g.display&&!displaySource())g.display=nextPlacement(g.display)
   }
   function selectCollectible(k,id,slot){
     if((!g.run&&g.guest)||g.p.hp<=0||!World.placeables.includes(k))return false;
     let d={id,k,key:slot,dropOnly:!!g.run};
     if(id==null&&!g.run)d=nextPlacement(d);
     if(!displaySource(d)){msg('未携带'+db[k]);return false}
     cancelWork();g.build=null;
     if(!g.run)g.tool=own.weapon;
     g.display=d;g.dirty();snd('click');return true
   }
   function dropCollectible(){
     if(!g.display)return false;
     const {id,k,store}=g.display,source=displaySource();
     if(!source||!World.placeables.includes(k)||g.p.hp<=0){cancelDisplay();return false}
     if(g.run){
       cancelDisplay();
       return !!bagOp({action:'leave',k,id,n:1})||g.guest
     }
     if(store){
       if(!dropFrom(g.p,source,{id,k,n:1}))return false;
       refreshStores();changed()
     }else if(!bagOp({action:'leave',k,id,n:1}))return false;
     continuePlacement();return true
   }
   function cancelDisplay(){
     if(!g.display)return;
     g.display=null;g.dirty();return true
   }
   // Heights name the top of a voxel. Side faces keep their own layer.
   function blockTarget({x,z,y,face}){
     if(face)return {x:x+face.dx,z:z+face.dz,y:face.y};
     const col=g.w.get(x,z);
     return {x,z,y:col?.length?(y??col.at(-1))+1:0}
   }
   function placementError(tile,carried=null){
     const {p,w}=g,display=carried||g.display;
     if(!display||g.guest||g.run||!w.home||p.hp<=0)return '只能在自己的岛上放置物品';
     if(!World.placeables.includes(display.k)||!carried&&!displaySource())return '物品已变化';
     const block=display.k==='block';
     if(p.lift||p.vy||!block&&!onSurface())return '请站在地面上摆放';
     if(!tile||!Number.isInteger(tile.x)||!Number.isInteger(tile.z))return '请选择地面方格';
     const target=block?blockTarget(tile):tile;
     const {x,z}=target,y=block?target.y:w.floor(x,z);
     if(w.shape(x,z,block?y-1:y))return '请先将支撑块塑造成完整方块';
     if(!block&&(y==null||y<0||tile.y!=null&&tile.y!==y||w.floor(x,z,p.y)!==y))return '请选择地表空地';
     if(dist(p,target)>3.3||!sight().visible({x,z,y}))return '请靠近摆放位置';
     if(block){
       const col=w.get(x,z)||[];
       if(World.outside(x,z,own.level))return '已到海域边界';
       if(!Number.isInteger(y)||y>6||y<World.bottom||col.includes(y))return '此处无法再堆叠';
       if(!col.length&&![[-1,0],[0,1],[0,-1],[1,0]].some(([dx,dz])=>w.get(x+dx,z+dz)?.length))return '请从岸边开始填海';
       const supported=tile.face?w.get(tile.x,tile.z)?.includes(y):!col.length||col.includes(y-1);
       if(!supported)return '请依附相邻方块铺设'
     }
     return World.displayError(own,w,display,x,z,y,[p,g.peer,...g.locals])
   }
   const canDisplay=tile=>!placementError(tile);
   function placeDisplay(tile){
     const issue=placementError(tile);
     if(issue)return msg(issue);
     const {id,k,store}=g.display;
     const {x,z,y}=k==='block'?blockTarget(tile):{x:tile.x,z:tile.z,y:g.w.floor(tile.x,tile.z)};
     if(!Inventory.take(displaySource(),k,1,id))return;
     if(store)refreshStores();else own.bag[k]--;
     continuePlacement();
     if(k==='block'){
       g.trace?.count('placeBlock');
       own.edits[key(x,z)]=[...(g.w.get(x,z)||[]),y].sort((a,b)=>a-b);
       changed(true);view.fx({x,z,y});snd('build');return true
     }
     const d={kind:'display',k,x,z,y};
     own.displays.push(d);g.rev++;
     changed();view.fx({...World.displayArea(d),y},'#ffe6a3',6);snd('build');return true
   }
   const unlockedFinish=kind=>Object.hasOwn(World.surfaces,kind)&&World.knows(own,World.surfaces[kind].skill);
   function chooseFinish(kind){
     if(g.run||g.guest||g.tool!=='terraform'||!World.knows(own,'terraform'))return;
     if(kind!=='reset'&&!unlockedFinish(kind))return msg('请先到工坊研究这种外观');
     cancelWork();g.finishType=kind;g.dirty();snd('click')
   }
   // Side hits change the struck block, not the adjacent placement cell.
   function finishTarget({x,z,y,face}){
     return {x,z,y:face?.y??y??g.w.get(x,z)?.at(-1)}
   }
   function finishError(tile){
     const {w,p,finishType:k}=g;
     if(!w.home||g.guest||g.run||g.tool!=='terraform'||!World.knows(own,'terraform'))return '请先在工坊研究环境改造枪';
     if(k!=='reset'&&!unlockedFinish(k))return '请先在工坊研究一种地表外观';
     const {x,z,y}=tile;
     if(![x,z,y].every(Number.isInteger)||!w.get(x,z)?.includes(y)||y<=World.bottom)return '请选择陆地方块';
     if(World.protectedCell(x,z))return '请避开岛心和码头';
     if(own.plots[key(x,z)]?.y===y)return '请先用锄头还原农田';
     if(w.cabinAt(x,z,y))return '大木屋内铺有木地板';
     if(p.lift||p.vy||p.hp<=0)return '请站稳后再改造';
     const current=w.finish(x,z,y);
     if(k==='reset'&&!current)return '这块地已是原貌';
     if(k===current)return '这块地已经是'+World.surfaces[k].name;
     if(hypot(x-p.x,z-p.z,y-p.y)>5.25||!sight().visible(tile))return '请靠近可见的方块';
     return ''
   }
   // One pulse can cross several visible faces. Keep the samples out of
   // the replicated pose, and commit only the unique, still valid cells.
   function startPaintShot(target){
     const {x,z,y}=target;
     paintShot=new Map([[World.finishKey(x,z,y),target]]);
     stage('terraform','terraform',target,g.finishType,()=>applyFinish(paintShot.values()),.34,.42)
   }
   function continuePaint(tile){
     if(!g.painting||!tile||g.p.dash>0||g.inputLocked||g.counter||g.reconnect||g.restoring)return;
     const a=g.task;
     if(a&&a.mode!=='terraform')return;
     const target=finishTarget(tile),{x,z,y}=target,id=World.finishKey(x,z,y);
     if((a&&!a.hit&&paintShot.has(id))||finishError(target))return;
     if(!a||a.hit)return startPaintShot(target);
     paintShot.set(id,target);
     const dx=x-g.p.x,dz=z-g.p.z,len=hypot(dx,dz);
     Object.assign(a,target);
     if(len>.05){a.dx=dx/len;a.dz=dz/len}
   }
   function applyFinish(targets){
     let next=null;
     for(const t of targets){
       if(finishError(t))continue;
       const id=World.finishKey(t.x,t.z,t.y);
       next??={...own.finishes};
       if(g.finishType==='reset')delete next[id];
       else next[id]=g.finishType
     }
     if(!next)return false;
     // The ground and minimap observe this table. Spraying consumes no
     // inventory, so keep the toolbar intact between consecutive pulses.
     own.finishes=next;g.rev++;save();snd('terraform');return true
   }
   function select(tool){
     if(tool==='med')return heal();
     if(g.run||g.guest)return;
     if(tool==='fishingRod'){
       if(!World.knows(own,tool))return msg('请先在工坊研究鱼竿');
       if(g.fishing)return
     }
     if(tool==='terraform'){
       if(!World.knows(own,tool))return msg('请先在工坊研究环境改造枪');
       if(g.finishType!=='reset'&&!unlockedFinish(g.finishType))g.finishType=Object.keys(World.surfaces).find(unlockedFinish)||null
     }
     if(World.placeables.includes(tool))return selectCollectible(tool,own.pack.items.find(i=>i.k===tool)?.id);
     cancelWork();
     // Nearby planting should use the same variety after hoeing or watering.
     if(Object.hasOwn(World.crops,tool))g.seed=tool;
     g.build=null;g.buildTurn=null;g.buildGroup='';g.tool=tool;g.dirty();snd('click')
   }
   // Lock the uphill direction on mouse-down. Camera rotation and movement
   // during the swing must not turn a stair after the player saw the preview.
   function shapeTarget(tile){
     const target=finishTarget(tile);
     let kind=g.build;
     if(kind==='stairs'){
       const dx=target.x-g.p.x,dz=target.z-g.p.z;
       kind=Math.abs(dx)>=Math.abs(dz)?(dx>=0?'stairsX':'stairsNX'):(dz>=0?'stairsZ':'stairsNZ')
     }
     return {...target,kind}
   }
   function shapeError(target){
     const {w,p}=g,{x,z,y,kind}=target;
     if(!w.home||g.guest||g.run||!shaping()||!World.knows(own,'shaping'))return '请先在工坊研究塑造';
     const plan=World.shapes[g.build];
     if(!plan||!World.knows(own,plan.skill))return '请先在工坊研究这种形状';
     const col=w.get(x,z);
     if(![x,z,y].every(Number.isInteger)||!col?.includes(y)||y<=World.bottom)return '请选择陆地方块';
     if(col.includes(y+1))return '请先移除紧贴在上面的方块';
     if(World.protectedCell(x,z))return '请避开岛心和码头';
     if(own.plots[key(x,z)]?.y===y)return '请先用锄头还原农田';
     if(own.objects.some(o=>o.y===y&&w.intersects(x,z,'block',o))||
        own.displays.some(o=>o.y===y&&World.overlaps(x,z,'block',o)))return '请先移走方块上的物品或设施';
     if(p.lift||p.vy||p.hp<=0)return '请站稳后再塑造';
     if(hypot(x-p.x,z-p.z,y-p.y)>5.25||!sight().visible(target))return '请靠近可见的方块';
     if((w.shape(x,z,y)||'full')===kind)return '已经是这种形状和朝向';
     return ''
   }
   function applyShape(target){
     const issue=shapeError(target);
     if(issue)return msg(issue);
     const {x,z,y,kind}=target,id=World.finishKey(x,z,y);
     if(kind==='full')delete own.shapes[id];
     else own.shapes[id]=kind;
     changed(true);snd('build');return true
   }
   function chooseBuild(group,kind=null){
     if(g.guest||g.run||g.tool!=='hammer')return;
     if(group==='塑造'){
       if(!World.knows(own,'shaping'))return msg('请在工坊科技树研究塑造');
       if(kind&&!Object.hasOwn(World.shapes,kind))return;
       if(kind&&!World.knows(own,World.shapes[kind].skill))return msg('请在工坊研究'+World.shapes[kind].name);
       select('hammer');g.buildGroup=group;g.build=kind;return
     }
     if(!Object.hasOwn(World.buildGroups,group))return;
     if(kind&&!World.buildGroups[group].includes(kind))return;
     // Changing plans before impact cancels the old swing without paying.
     select('hammer');
     g.buildGroup=group;
     const missing=kind&&World.buildLock(own,kind);
     if(missing)return msg(missing);
     g.build=kind
   }
   // Check before winding up and again on contact. The other player can
   // step onto the block or a plant can grow during the hold.
   function terrainError({x,z,y},right){
     const {p,w,tool}=g,plot=own.plots[key(x,z)],dig=tool==='pick';
     const below=top=>dig&&p.y<=-3&&(right?p.y+2<top:y<top);
     if(own.displays.some(d=>World.overlaps(x,z,'block',d)&&!below(d.y)))return '请先按 '+g.bindings.slot('F')+' 收回工艺品';
     if(own.objects.some(item=>w.intersects(x,z,'tile',item)&&!below(item.y))||World.protectedCell(x,z))return '这里有设施或属于岛心保护区';
     if(!dig)return;
     if(plot&&!below(plot.y))return '用锄头右键复原农田后再施工';
     if(World.outside(x,z,own.level))return '已到海域边界';
     const col=w.get(x,z);
     if(!col?.some(h=>h!==World.bottom&&(right?h===p.y+1||h===p.y+2:h===y)))return right?'这一层已经挖通':'无法再向下挖掘';
     if(g.peer&&R(g.peer.x)===x&&R(g.peer.z)===z)return '好友脚下不能挖掘'
   }
   function work(tile,right=false,confirmed=false){
     if(g.guest||g.run||!tile)return;
     if(g.display)return right?dropCollectible():placeDisplay(tile);
     const {w,p,tool}=g,s=own;
     if(tool==='fishingRod')return fish(tile,right);
     if(p.lift||p.vy)return msg('落地后再操作地形和设施');
     if(tool==='terraform'){
       if(right)return select(s.weapon);
       const target=finishTarget(tile),issue=finishError(target);
       if(issue)return msg(issue);
       return applyFinish([target])
     }
     const target=workTarget(tile);
     if(!sight().visible(target))return;
     const {x,z}=tool==='hammer'?target:tile,{o}=tile;
     if(right&&tool==='pick'&&o?.y>p.y)return;
     const resource=o?.resource?o:null;
     if(resource&&onSurface()&&(tool==='pick'||World.isCombatTool(tool)))return collect(resource);
     if(World.isCombatTool(tool))return interact(o);
     const id=key(x,z),plot=s.plots[id],col=w.get(x,z)||[];
     let y=w.floor(x,z,p.y);
     if(tool==='hammer'){
       if(right)return select(s.weapon);
       if(!g.build)return;
       if(shaping())return applyShape(shapeTarget(tile));
       const err=buildError(tile);if(err)return msg(err);
       if(!spendMaterials(recipes[g.build]))return;
       const building={x,z,y,kind:g.build,built:true};
       if(g.buildTurn!=null)building.turn=g.buildTurn;
       if(isHomeDoor(g.build))building.open=false;
       if(g.build==='warehouse')building.grid=Inventory.storeGrid();
       if(g.build==='waterPurifier')Object.assign(building,{waterSince:Date.now(),saltPhase:0});
       s.objects.push(building);if(World.isMarket(building.kind))World.markets(s);
       if(World.isWorksite(building.kind))World.worksites(s);
       msg('建好了'+db[g.build],{house:null,check:null});snd('build');view.fx({x,z,y});
       changed(true);return true
     }
     if(tool==='pick'&&o&&!o.resource){
       if(!s.objects.includes(o)||!onSurface())return;
       if(!recipes[o.kind])return msg('码头和渡船为固定设施');
       // A batch may have returned during the demolition animation.
       const lock=demolitionLock(o);if(lock)return msg(lock);
       if(!o.built&&!decor(o)&&!confirmed)return msg('再次按住确认拆除初始建筑');
       if(dist(o,p)>World.breakReach(o))return msg('请靠近设施');
       if(o.built||!decor(o)){
         const refund=o.built&&!o.legacyCost?recipes[o.kind]:World.originalRecipes[o.kind];
         const recovered={...refund};
         if(o.kind==='waterPurifier'){
           const {count,salt}=World.purifierState(o);
           if(count)recovered.waterJug=count;
           if(salt)recovered.salt=salt
         }
         if(World.worksiteRecipes[o.kind])for(const [id,n] of Object.entries(World.siteState(o).goods))if(n)recovered[id]=(recovered[id]||0)+n;
         if(!scatter(o,recovered))return
       }
       if(World.isWorksite(o.kind)){
         const f=World.siteWorker(s,o);
         if(f){f.job='idle';delete f.site}
       }
       if(World.isMarket(o.kind)){
         const f=World.trader(s,o);
         if(f){f.job='idle';delete f.stall}
         if(s.trade.armSales)delete s.trade.armSales[o.stall]
       }
       if(o.kind==='grassNest')Pets.detach(s,o);
       s.objects.splice(s.objects.indexOf(o),1);
       changed(true);msg('已拆除'+db[o.kind],{pick:null,check:null});return true
     }
     if(hypot(p.x-x,p.z-z)>3.3)return msg('距离太远，靠近一些');
     if(!right&&onSurface()&&plot?.plant&&plot.age>=World.cropTime)return harvest(plot);
     const issue=terrainError(tile,right);
     if(issue)return msg(issue);
     if(tool==='pick'){
       const levels=right?[p.y+1,p.y+2]:[tile.y];
       const next=col.filter(h=>h===World.bottom||!levels.includes(h));
       const ore=levels.some(n=>n<0&&Iso.hash(x,z,levels[0])>.58);
       const ground=next.filter(h=>h<(right?p.y+1:tile.y)).at(-1)??p.y;
       if(!scatter({x,z,y:ground},{block:col.length-next.length,stone:col.length-next.length,...(ore?{ironOre:1,...World.magicDrop('ore')}:{})}))return;
       snd('dig');
       for(const h of levels){
         const cell=World.finishKey(x,z,h);
         delete s.finishes[cell];delete s.shapes[cell]
       }
       s.edits[id]=next;changed(true);p.y=g.w.floor(p.x,p.z,p.y)??0;return true
     }
     if(y==null||y<0||w.roof(x,z,y))return msg('请在地表种植');
     if(w.shape(x,z,y))return msg('请先将耕地塑造成完整方块');
     if(tool==='hoe'){
       if(right){if(!plot)return;if(plot.plant&&plot.plant!=='sulfur'&&!scatter(plot,{[World.seedFor[plot.plant]]:1}))return;delete s.plots[id]}
       else{if(plot)return msg('已经是农田了');s.plots[id]={x,z,y,plant:null,age:0,water:false}}
       snd('dig')
     }else if(Object.hasOwn(World.crops,tool)){
       if(!plot)return msg('先用锄头开垦一格土地');
       if(plot.plant)return msg('这里已有作物');
       if(!canPlant(tool))return msg('先护送'+residentName(World.herbalist)+'回岛');
       if(!World.available(s,tool))return msg(tool==='wireSeed'?'远征搜寻钢丝棉种子':tool==='sulfurSeed'?'到'+residentName(World.herbalist)+'值守的普通贸易站购买硝磺草种子':'种子不足，可在贸易站购买');
       if(!spendMaterials({[tool]:1}))return;
       plot.plant=World.crops[tool];plot.age=0;snd('plant');msg('播种完成，记得浇水',{[tool]:null,water:null})
     }else if(tool==='water'){
       if(!plot)return msg('请给耕地浇水');
       if(plot.water)return msg('土壤已经湿润');
       plot.water=true;snd('water');view.fx(plot,'#7fefff')
     }else return;
     g.rev++;view.invalidate();changed();return true
   }
   function resourceLoot({kind,gold}){
     const loot={pine:{wood:5,seed:1},apple:{wood:4,turnip:1,appleFruit:2},rock:{stone:4,ironOre:1},
       ore:gold&&g.w.map?.stage>=2?{stone:2,goldOre:g.w.map.id==='goldrealm'?3:2}:{stone:2,ironOre:4},bush:{spore:2,seed:1}}[kind];
     if(World.isSapling(kind))loot[World.seedFor[kind]]=1;
     if(kind==='ore')add(loot,World.magicDrop('ore',Math.random,g.w.map?.stage));
     return loot
   }
   function collect(o){
     if(!onSurface()||g.p.lift||g.p.vy)return msg('请在地表采集');
     if(dist(o,g.p)>2.5)return msg('走近后再采集');
     if(!own.objects.includes(o))return;
     const loot=resourceLoot(o);
     if(!loot)return;
     if(!scatter(o,loot))return;
     own.objects.splice(own.objects.indexOf(o),1);own.harvests++;snd(World.isSapling(o.kind)?'chop':'dig');changed(true);return true
   }
   function harvest(plot,stores){
     const k=plot.plant;if(!k||plot.age<World.cropTime)return;
     if(World.isSapling(k))return msg('请离开幼苗所在的格子，留出成长空间');
     const yieldItems={[k]:2};
     if(k!=='sulfur')yieldItems[World.seedFor[k]]=1;
     if(!(stores?storeHarvest(stores,yieldItems):award(yieldItems)))return;
     if((k==='softWire'||k==='sulfur')&&!own.blueprints.includes(k))own.blueprints.push(k);
     own.crops++;
     plot.plant=null;plot.age=0;plot.water=false;
     if(stores)return true;
     msg('收获 '+World.names(yieldItems),yieldItems);
     g.rev++;view.invalidate();snd('harvest');changed();return true
   }
   // A voxel indexed by h occupies [h-1,h). Actors need two free cells above
   // their feet. Keep the supporting floor separate from the actual foot height.
   const support=p=>g.w.home?g.w.surface(p.x,p.z,p.y):p.y;
   function maxFeet(x,z,y){
     if(!g.w.home)return Infinity;
     const top=g.w.get(x,z)?.find(h=>h>y);
     return top===undefined?Infinity:top-3
   }
   function vertical(p,dt){
     if(!p.vy&&!p.lift)return;
     p.lift+=p.vy*dt-gravity*dt*dt*.5;
     p.vy-=gravity*dt;
     const limit=maxFeet(p.x,p.z,p.y)-support(p);
     if(p.lift>limit){p.lift=limit;p.vy=0}
     if(p.lift<=0){
       if(p===g.p&&p.vy<-3)snd('land');
       p.lift=0;p.vy=0
     }
   }
   function move(p,vx,vz){
     const {w}=g;
     function ok(x,z){
       const feet=support(p)+p.lift;
       if(w.home){
         // A grounded step is at most half a block. A jump must actually
         // have reached the next tread before the actor can land on it.
         const grounded=!p.lift&&!p.vy,limit=feet+(grounded ? .5 : 0);
         const y=w.floor(x,z,floor(limit+.5)-1);
         if(y==null||p.worker!=null&&y!==p.y)return false;
         const next=w.surface(x,z,y),o=w.obstacle(x,z,.14);
         if(next>limit||max(feet,next)>maxFeet(x,z,y)||o&&max(feet,next)+2>=o.y)return false;
         p.lift=grounded&&feet-next<=.5?0:max(0,feet-next);
         p.x=x;p.z=z;p.y=y;
         return true
       }
       const room=w.houseAt?.(p.x,p.z);
       if(room?.loft||room?.decks||w.solid.connected&&w.connected(p.x,p.z,x,z)){
         const y=w.footing(p,x,z,p.lift?feet:0);
         if(y==null)return false;
         // Preserve absolute height as the support changes below a jump.
         if(p.lift)p.lift=max(0,feet-y);
         p.x=x;p.z=z;p.y=y;
         return true
       }
       // World.floor also serves placement, which allows one extra level.
       // Movement may only select a surface already below the actor.
       const y=w.floor(x,z,floor(feet)-1);
       if(y==null||y>feet)return false;
       for(const i of [-.18,.18])for(const j of [-.18,.18])if(w.solid(x+i,z+j))return false;
       // Preserve absolute foot height when jumping onto a whole block.
       p.lift=feet-y;
       p.x=x;p.z=z;p.y=y;
       return true
     }
     const a=vx&&ok(p.x+vx,p.z),b=vz&&ok(p.x,p.z+vz);p.moving=p.moving||!!(a||b)
   }
   function playGesture(name,remote=false){
     const p=remote?g.peer:g.p,skin=remote?g.peerSkin:g.mySkin;
     const hand=(g.run?.c||g.practice)?.hands[+remote];
     if(!p||p.hp<=0||p.hurt||p.dash||p.lift||p.vy||p.attack||p.gather||hand?.charge||hand?.swing||
        !remote&&(g.task||g.carry||g.display||g.fishing))return false;
     const clip=Skins.actionList(skin).find(a=>a.name===name);
     if(!clip)return false;
     if(g.guest)g.send('gesture',{name});
     else p.gesture={name,time:0,duration:clip.duration};
     return true
   }
   // The guest replays movement on a private actor. Reuse all collision,
   // speed, ice and roll rules without advancing effects or playing audio.
   function knockback(a,dt){
     if(!a||a.hp<=0||!a.pushX&&!a.pushZ)return;
     const portion=1-Math.exp(-dt*19);
     const x=a.pushX*portion,z=a.pushZ*portion;
     const steps=Math.ceil(hypot(x,z)/.055);
     for(let i=0;i<steps;i++)move(a,x/steps,z/steps);
     a.pushX-=x;a.pushZ-=z;
     if(hypot(a.pushX,a.pushZ)<.001)a.pushX=a.pushZ=0
   }
   g.predictStep=(actor,input,dt)=>{
     walk(actor,{...input},dt,own,!!actor.itemUse||!!input.repairing,true);
     if(g.run)knockback(actor,dt)
   };
   function walk(p,input,dt,profile,usingItem,preview=false,hold=false,clock=dt){
     // Replayed and queued movement slices have their own button state.
     if(usingItem){
       limitUseInput(input);
       p.jumpBuffer=p.dashBuffer=0
     }
     if(!preview&&p.gesture&&((p.gesture.time+=dt)>=p.gesture.duration||p.hp<=0||p.hurt||p.gather||
       input.attack||input.tap||input.altAttack||input.altTap||input.jump||input.dash||hypot(input.x||0,input.z||0)>.01||
       p===g.p&&(g.task||g.carry||g.display)))delete p.gesture;
     if(p.gather&&(input.attack||input.tap||input.altAttack||input.altTap||input.jump||input.dash||hypot(input.x||0,input.z||0)>.01))p.gather=null;
     const carried=activePack(profile);
     const pet=Pets.species[profile===own?Pets.follower(own):profile?.petKind];
     if(!preview)World.tickWard(p,clock);
     if(!preview&&p.hp>0)p.mana=min(World.maxMana(carried,profile),p.mana+clock*World.mana.regen*
       (1+(World.bonus(carried,'manaRegen')+(World.hasAccessory(carried,'mageSeal')?15:0)+(pet?.mana||0))/100));
     const hand=(g.run?.c||g.practice)?.hands[+(p!==g.p)];
     const spinning=hand&&profile?.weapon==='anchor'&&!input.cancelAttack&&
       (hand.swing?.rotating||input.attack&&!hand.down&&hand.cooldown<=dt&&p.energy>=1);
     const hasted=p.haste>0;
     p.inv=max(0,p.inv-clock);
     for(const k of ['stimulant','adrenaline','slow','haste','trailTime'])if(p[k]>0)p[k]=max(0,p[k]-clock);
     if(!spinning)p.energy=min(World.maxEnergy(carried,profile),p.energy+clock*18*
       (p.stimulant>0?1.5:1)*(1+(World.bonus(carried,'energyRegen')+World.foodBonus(profile).regen+(pet?.energy||0))/100));
     // Between guest input batches the host's status clocks still run.
     // Never extrapolate the last direction across a missing turn or stop.
     if(hold&&p.hp>0)return;
     // Remember a single early press near landing or the end of a dodge.
     p.jumpBuffer=input.jump ? .10 : max(0,(p.jumpBuffer||0)-dt);
     p.dashBuffer=input.dash ? .09 : p.dashBuffer||0;
     input.jump=input.dash=false;
     p.moving=false;
     if(p.hp<=0){stopMotion(p);return}
     if(!g.run&&!g.practice){p.hurt=max(0,p.hurt-dt*5);p.attack=max(0,p.attack-dt*5)}
     const dx=input.x||0,dz=input.z||0,len=hypot(dx,dz),walking=!spinning&&len>.01;
     if(spinning)p.jumpBuffer=0;
     const lx=input.look?.x||0,lz=input.look?.z||0,look=hypot(lx,lz);
     const fromX=p.x,fromZ=p.z;
     // The gaze can track the cursor while the roll follows its initial heading.
     if(!(hand&&p.attack>.38&&(input.attack||input.altAttack)&&!input.aim)){
       if(look>.01){p.dx=lx/look;p.dz=lz/look}
       else if(walking){p.dx=dx/len;p.dz=dz/len}
     }
     if(p.jumpBuffer&&!p.lift&&!p.vy&&maxFeet(p.x,p.z,p.y)>support(p)){
       p.jumpBuffer=0;
       p.vy=jumpSpeed;if(p===g.p)snd('jump')
     }
     const rollCost=World.wearing(carried,'climbClip')?24:World.wearing(carried,'trailBracer')?25.6:World.wearing(carried,'sevenTag')?27.2:32;
     if(p.dashBuffer&&p.energy>=rollCost&&p.dash<=0&&!(p===g.p&&(g.carry||g.task))){
       p.dashBuffer=0;
       p.tagDodge=false;p.dash=rollTime;p.energy-=rollCost;p.inv=max(p.inv,rollTime);if(!preview)snd('roll');
       p.dashX=walking?dx/len:p.dx;p.dashZ=walking?dz/len:p.dz
     }
     const rolling=p.dash>0;
     p.dashBuffer=max(0,p.dashBuffer-(rolling?min(dt,p.dash):dt));
     const steps=Math.max(1,Math.ceil(dt*90)),step=dt/steps;
     const shoes=World.hasAccessory(carried,'runShoes');
     const laces=World.wearing(carried,'dialLaces')?12:World.wearing(carried,'dialRunShoes')?10:0;
     const speed=World.bonus(carried,'speed')+laces+(shoes&&p.running?30:0)+(pet?.speed||0);
     const stride=3.95*(usingItem ? .5 : 1)*(1+speed/100)*(p.goldCurse?Combat.goldSpeed(p):1)*(hasted?Combat.magic.haste.multiplier:1)*(p.stimulant>0?1.25:1)*(p.slow>0&&!p.adrenaline ? .6 : 1);
     let travel=0;
     for(let i=0;i<steps;i++){
       vertical(p,step);
       const part=min(p.dash,step);
       if(part>0){
         const start=1-p.dash/rollTime;
         p.dash=max(0,p.dash-step);
         const d=rollDistance(1-p.dash/rollTime)-rollDistance(start);
         move(p,(p.dashX??p.dx)*d,(p.dashZ??p.dz)*d);travel+=d
       }
       const ice=g.run&&!p.lift&&!p.dash&&g.w.tile(R(p.x),R(p.z))?.kind==='iceLake';
       if(!ice)p.skateX=p.skateZ=0;
       else if(part>0){
         // Carry the roll's heading into the glide, even if the keys were
         // released or the roll ended exactly on a simulation step.
         const glide=rollLength/rollTime/stride;
         p.skateX=(p.dashX??p.dx)*glide;p.skateZ=(p.dashZ??p.dz)*glide
       }
       if(step>part&&(walking||ice)){
         const d=stride*(step-part),ux=walking?dx/len:0,uz=walking?dz/len:0;
         let vx=ux,vz=uz;
         if(ice){
           // Integrate one displacement, including on release. Applying a
           // backwards correction after collision would pull us off a wall.
           const grip=1-Math.exp(-(step-part)*(walking?4:6));
           p.skateX=(p.skateX||0)*(1-grip)+ux*grip;
           p.skateZ=(p.skateZ||0)*(1-grip)+uz*grip;
           if(!walking&&hypot(p.skateX,p.skateZ)<.025)p.skateX=p.skateZ=0;
           vx=.53*ux+.47*p.skateX;vz=.53*uz+.47*p.skateZ
         }
         move(p,vx*d,vz*d);travel+=d
       }
     }
     // Sliding feet stay planted. Lean still follows the residual speed,
     // normalized against a full stride even when there is no input.
     if(!walking&&!rolling)p.moving=false;
     if(rolling&&!p.dash&&World.wearing(carried,'trailBracer'))p.trailTime=3;
     // Count real movement, never time spent holding a direction against a wall.
     if(!shoes){
       if(p.runTime){p.runTime=p.restTime=0;p.running=false}
     }else if(!rolling){
       if(walking&&hypot(p.x-fromX,p.z-fromZ)>.00001){
         p.restTime=0;p.runTime=min(3,(p.runTime||0)+dt);
         p.running=p.runTime>=3-1e-8;
       }else if((p.restTime=(p.restTime||0)+dt)>.5||!p.running){
         p.running=false;p.runTime=0
       }
     }
     if(!preview&&rolling&&!p.dash&&!p.lift){snd('rollLand');view.fx(p,'#bbd2d8',3)}
     const blend=1-Math.exp(-dt*(rolling?26:15));
     const scale=(rolling?1.72:1)/max(.0001,travel);
     p.leanX+=((p.x-fromX)*scale-p.leanX)*blend;
     p.leanZ+=((p.z-fromZ)*scale-p.leanZ)*blend;
     if(!p.moving&&hypot(p.leanX,p.leanZ)<.005)p.leanX=p.leanZ=0;
   }
   // The handle can be felt in an unlit room, but only from the doorway
   // or a directly adjoining cell on the same floor.
   function withinReach(p,o){
     const dx=Math.abs(o.x-p.x),dz=Math.abs(o.z-p.z);
     return p.y===o.y&&max(dx,dz)<=1.5&&min(dx,dz)<=.5
   }
   function workbenchReach(p,o){
     if(g.w.cabinAt(p.x,p.z,p.y)!==o)return Infinity;
     return World.deskDistance(o,p)
   }
   // Keep the automatic F priority, but retain every reachable option for cycling.
   function nearbyTargets(p=g.p){
     const other=p===g.p?g.peer:g.p,visible=sight(p).visible;
     const room=g.w.roomAt?.(p.x,p.z);
     const first=[];
     if(g.run&&other&&other.hp<=0&&Math.abs(other.y-p.y)<.7&&dist(p,other)<1.9&&visible(other)&&room===g.w.roomAt(other.x,other.z))first.push({kind:'revive',name:'扶起好友',target:other});
     const near=reachableDrops(p,visible),drops=[];
     let combined=false;
     for(const d of near){
       if(combined&&loose(d)&&!d.thrown)continue;
       const target=dropTarget(d,near);
       if(target.nearby)combined=true;
       if(d.thrown)first.push(target);
       else drops.push(target)
     }
     if(g.w.home){
       first.push(...drops);
       if(!onSurface(p))return first
     }
     const scored=[],items=g.w.near?g.w.near(p.x,p.z,2):g.w.objects.slice();
     const canGather=g.run&&!room&&(p===g.p?g.run.pack:partnerPack())?.items.some(i=>i.k==='collector');
     const visitor=g.w.home&&(g.guest||p!==g.p);
     let boarding;
     if(g.w.home&&!visitor){
       items.push(...Object.values(g.s.plots),...g.locals.filter(f=>!f.stall));
       items.unshift(...own.displays)
     }
     for(const o of items){
       const k=o.kind;
       if(isHomeDoor(k)){
         if(withinReach(p,o)&&!o.gone)scored.push({o,score:dist(o,p)-2});
         continue
       }
       if(visitor)continue;
       if(k==='largeCabin'){
         const score=workbenchReach(p,o);
         if(score<=1.05&&visible(o))scored.push({o,score});
         continue
       }
       if(k==='display'&&World.displayDistance(o,p)<.55&&p.y===o.y&&visible(o)){first.push(o);continue}
       if(o.worker==null&&o.age==null&&g.w.home&&['fence','lamp'].includes(k)&&!o.built)continue;
       const gather=canGather&&World.gatherable(k);
       if(!g.w.home){
         if(o.room!==room||Math.abs(o.y-p.y)>.65)continue;
         if(room){if(!o.loot||o.used&&!canReopen(o)&&k!=='recorder')continue}
         else if(!gather&&!['exit','npc','sign','friend','radio','door','container','vehicle','hatch','lift','console','stairs'].includes(k))continue
       }
       if(k==='friend'&&o.taken||o.open||o.gone)continue;
       const [a,b]=World.dimensions(k,g.w.home?g.w.turnOf(o):0)||[.55,.55];
       const d=k==='display'?World.displayDistance(o,p,a/2):hypot(max(0,Math.abs(o.x-p.x)-a/2),max(0,Math.abs(o.z-p.z)-b/2));
       if(d>(g.run?1.28:1.05)||Math.abs((o.y||0)-p.y)>1.5)continue;
       if((g.run&&dist(o,p)>1.6)||!visible(o))continue;
       if(g.run&&k!=='door'&&[.25,.5,.75].some(t=>{
         const x=p.x+(o.x-p.x)*t,z=p.z+(o.z-p.z)*t;
         return !((o.room||o.summoner||gather||k==='container')&&R(x)===o.x&&R(z)===o.z)&&g.w.deckSolid(x,z,o.y)
       }))continue;
       // The pier and the moored boat share one prompt. Keep both reach
       // areas, with the marker on the pier wherever both are usable.
       if(isBoardingPoint(k)){
         if(!boarding){
           boarding={o,score:d};
           scored.push(boarding)
         }else{
           boarding.score=min(boarding.score,d);
           if(k==='dock')boarding.o=o
         }
         continue
       }
       scored.push({o,score:d+(gather?2:o.used?.6:o.resource?.28:0)})
     }
     // Papers are independent of loot and of the numbered map objects.
     // They cannot be read through roofs, closed walls or from another deck.
     for(const o of g.w.papers||[]){
       // Each client handles its own reading. The host must still find
       // shared targets beside a letter its guest has already put away.
       if(p!==g.p||World.hasReadPaper(own,o))continue;
       const d=dist(o,p);
       if(d>1.55||Math.abs(p.y-o.y)>.55||!visible(o))continue;
       if(g.run&&(room!==g.w.roomAt(o.x,o.z)||g.w.houseAt(p.x,p.z)!==g.w.houseAt(o.x,o.z)||
          [.25,.5,.75].some(t=>g.w.deckSolid(p.x+(o.x-p.x)*t,p.z+(o.z-p.z)*t,o.y))))continue;
       scored.push({o,score:d})
     }
     scored.sort((a,b)=>a.score-b.score);
     const objects=scored.map(entry=>entry.o);
     if(g.run){
       const beacon=g.run.beacon;
       if(beacon&&!g.run.below&&!room&&dist(p,beacon)<=2.4&&visible(beacon)){
         if(!drops.length)first.push(beacon);
         else objects.push(beacon)
       }
       if(drops.length){
         const best=scored[0];
         if(!best||best.o.used||best.score>dist(p,drops[0].drop))first.push(...drops);
         else objects.push(...drops)
       }
     }
     return first.concat(objects)
   }
   // Guest snapshots replace drop objects. Use host IDs, never a screen-list index.
   function raidTargetId(o){
     if(o.kind==='paper')return 'paper:'+o.id;
     if(o.kind==='revive')return 'revive';
     if(o===g.run.beacon)return 'beacon';
     if(o.nearby)return 'nearby';
     if(o.drop)return 'drop:'+o.drop.sourceId;
     return 'object:'+g.w.objects.indexOf(o)
   }
   let selection=null;
   function choiceAt(options,index){
     const count=options.length;
     return {o:options[index],index,count,
       previous:count>1?options[(index+count-1)%count]:null,
       next:count>1?options[(index+1)%count]:null}
   }
   function interactionChoice(step=0){
     const options=nearbyTargets(),count=options.length;
     const world=g.run?g.w:g.guest?g.peer:own;
     if(count<2||selection?.world!==world)selection=null;
     if(count<2||!step&&!selection)return choiceAt(options,0);
     const keys=options.map(o=>{
       if(g.guest)return g.run?raidTargetId(o):o.drop?'drop:'+o.drop.sourceId:key(o.x,o.z);
       if(isBoardingPoint(o.kind))return 'sail';
       if(o.kind==='revive')return o.target;
       return o.nearby?'nearby':o.drop||o
     });
     // Moving residents can swap distances. Keep the wheel order until the
     // selected object leaves reach, appending newly available targets.
     let order=keys,index=0;
     if(selection&&keys.includes(selection.key)){
       order=selection.order.filter(k=>keys.includes(k));
       for(const k of keys)if(!order.includes(k))order.push(k);
       index=order.indexOf(selection.key)
     }else if(!step){
       selection=null;return choiceAt(options,0)
     }
     index=(index+step+count)%count;
     const selected=order[index];
     selection={world,order,key:selected};
     const byKey=new Map(keys.map((key,i)=>[key,options[i]]));
     return choiceAt(order.map(k=>byKey.get(k)),index)
   }
   function find(p=g.p){
     return p===g.p?interactionChoice().o:nearbyTargets(p)[0]
   }
   function canReopen(o){return ['container','vehicle','locker','firstaid'].includes(o.kind)}
   // Compute the visible cue and its full accessible description together.
   function interaction(o){
     const {kind,drop}=o;
     const cue=(icon,text,label=text,n)=>({icon,text,label,n});
     if(o===g.run?.beacon)return cue('beacon','临时撤离 · '+Math.ceil(o.left)+' 秒');
     if(g.run&&World.gatherable(kind))return cue('collector','采集'+(o.name||db[kind])+' · '+gatherDuration(pack(),kind)+' 秒');
     if(isHomeDoor(kind))return cue(kind,(o.open?'关闭':'打开')+db[kind]);
     if(kind==='paper')return cue('book','阅读 · '+o.name);
     if(isBoardingPoint(kind))return cue('ship','出航');
     if(kind==='sign')return g.run?cue('map',o.name?'查看 · '+o.name:'查看路牌'):cue('book','航行手册');
     if(kind==='display')return cue(o.k,(o.packed?'拆箱收回':'收回')+db[o.k]);
     if(World.buildGroups.厨房家具.includes(kind)){
       if(kind==='recipeStand')return cue('book','食谱架 · 查看收藏与做法');
       const label={cuttingBoard:'切配与和面',oven:'烘烤',pot:'开锅料理',stove:'放置煮锅'};
       const station=g.kitchen.station(o).kind;
       return cue(station==='oven'?'bread':station==='cuttingBoard'?'flour':'dish',db[kind]+' · '+label[station])
     }
     if(World.isWorksite(kind)){
       const {goods,remaining,full,count}=World.siteState(o);
       const worker=World.siteWorker(own,o),items=World.names(goods),seconds=Math.ceil(remaining/1000);
       if(kind==='expeditionPost'){
         const time=floor(seconds/3600)+':'+[floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
         const status=worker?residentName(worker.id)+' · '+(full?'已存满':'下次返程 '+time):'安排驻扎';
         const label=count?'领取远征奖励 '+count+'/'+World.expeditionCapacity+' 批':db[kind]+' · '+status;
         return cue(kind,label,db[kind]+' · '+status+(count?' · '+items:''))
       }
       const clock=floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
       const status=!worker?'安排工作':residentName(worker.id)+' · '+(full?'已存满':'下份 '+clock);
       const {main,bonuses}=World.worksiteRecipes[kind];
       const kinds=Object.keys(bonuses).filter(k=>goods[k]).length;
       const summary=kinds<2?items:(goods[main]?db[main]+' ×'+goods[main]+' + ':'')+kinds+' 种副产物';
       return cue(kind,items?'收取 '+summary:db[kind]+' · '+status,db[kind]+' · '+status+(items?' · '+items:''))
     }
     if(kind==='waterPurifier'){
       const {count,salt,full,remaining}=World.purifierState(o);
       const seconds=Math.ceil(remaining/1000);
       const clock=floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
       const text=count||salt?'取出'+World.names({waterJug:count,salt}):'净化中 · '+clock;
       const status=full?'储水已满':'下一壶还需 '+clock;
       return {...cue(kind,text,db[kind]+' · 清水 '+count+' 壶 · 盐 '+salt+' 份 · '+status),remaining:status}
     }
     if(World.directProduction[kind])return cue(kind,db[kind]+' · '+World.directProduction[kind]);
     if(kind==='cabin')return cue('house','木屋 · 管理 / 科技树');
     if(kind==='largeCabin')return cue('house','工作台 · 管理 / 科技树');
     const tree=World.trees[kind];
     if(tree)return cue(tree.icon,World.productionTrees.includes(kind)?db[kind]+' · 制作 / 科技树':tree.name+'科技树');
     if(seating.includes(kind))return cue('moon','休息');
     if(kind==='warehouse')return cue(kind,'打开仓库');
     if(kind==='grassNest'){
       const pet=Pets.get(own,o.petId),state=Pets.status(pet);
       return cue(kind,'草窝 · '+(state==='egg'?'孵化中':!pet?'孵化或安置宠物':
         Pets.nameOf(pet)+(Pets.night(own)?'在睡觉':o.petId===own.petFollower?'跟随中':'在附近活动')))
     }
     if(kind==='loadoutStation')return cue(kind,'远征装配站 · 配装与补给');
     if(World.isCasino(kind))return cue(kind,db[kind]+(o.casinoPending?' · 领取奖励':' · 选择赌注'));
     if(World.isMarket(kind))return World.hasTrader(g.s,o)?cue('coin',db[kind]+' · '+residentName(World.trader(g.s,o).id)):cue('people',db[kind]+'无人管理 · 安排工作');
     if(drop?.corpse)return cue('bag','搜索尸体',o.name);
     if(drop?.parcel)return cue('parcel','打开快递盒',o.name);
     if(drop?.packKey)return cue(drop.packKey,'打开'+db[drop.packKey]);
     if(o.nearby)return cue('bag','附近物资');
     if(drop){
       const k=Object.keys(drop.loot).find(key=>drop.loot[key]>0);
       if(k==='dish'){
         const dish=drop.dish||drop.grid?.items.find(i=>i.k===k)?.dish;
         if(dish)return cue(dish.recipe,'拾取'+Cooking.name(dish))
       }
       if(k)return cue(k,'拾取'+db[k]+' ×',o.name||'拾取'+db[k]+' × '+drop.loot[k],drop.loot[k])
     }
     if(o.needs&&g.w.missing(o).length)return cue('lock',o.hint,o.name+' · '+o.hint);
     if(o.millBrake)return cue('lift',o.used?'制动闸已松开':o.name);
     if(kind==='lift'&&g.w.map.id==='millvale')return cue('lift',o.name);
     if(o.raincoat)return cue('lift',o.used?'雨衣静了下来':o.name);
     if(kind==='radio'&&o.name)return cue('monitor',o.used?'回看 · '+o.name:o.name);
     if(o.event&&!o.searched)return cue('search',o.name);
     if(kind==='container'||kind==='vehicle'){
       if(kind==='vehicle'&&o.used)return cue('search',o.name.split(' · ').at(-1)+'（已空）','打开 · '+o.name+'（已空）');
       const action=o.used?'打开':o.searched?'继续搜查':'搜查';
       return cue('search',action+o.name.split(' · ').at(-1),action+' · '+o.name)
     }
     if(o.worker!=null)return cue('people','交谈 · '+residentName(o.characterId));
     if(o.age!=null){
       if(!o.plant)return cue(g.seed,'播种','播种 · '+db[g.seed]);
       if(World.isSapling(o.plant)&&o.age>=World.cropTime)return cue(World.seedFor[o.plant],'请给幼苗留出空间');
       if(o.age>=World.cropTime)return cue(o.plant,'收获'+db[o.plant]);
       const plant=({sulfur:'硝磺草',softWire:'钢丝棉'})[o.plant]||db[o.plant];
       if(!o.water)return cue('water','浇水','给'+plant+'浇水');
       const seconds=max(1,Math.ceil(World.cropTime-o.age-cropEpsilon));
       const minutes=floor(seconds/60),rest=seconds%60;
       const remaining=[minutes&&minutes+' 分钟',rest&&rest+' 秒'].filter(Boolean).join(' ')+'后成熟';
       return {...cue('sun','查看长势',plant+' · '+remaining),remaining}
     }
     if(o.deerGate||kind==='lift'&&g.w.map.id==='nursery')return cue('lift',o.deerGate&&g.run.knocked?'推开木门 · 林间育幼场':o.name);
     if(kind==='stairs'||kind==='hatch')return cue('lift',o.name);
     if(kind==='exit'&&o.requires==='fuel'&&!g.run.fuel)return cue('lock','需先启动工业区泵站');
     if(kind==='lift'&&o.to)return Combat.frostEye(g.run.c)?cue('lock','击败典狱长后开放'):cue('lift','前往西岸登艇撤离');
     if(kind==='console')return cue('monitor',o.used?'查看仪器':'启动仪器',o.name+(o.used?' · 已上线':' · 启动'));
     const [icon,text]=actions[kind]||['house','互动'];
     if(kind==='recorder')return cue(icon,text,o.name+' · 读取观测记录');
     if(kind==='microscope')return cue(icon,text,o.name+' · 分析样本');
     if(kind==='friend'){
       const action=o.keyNpc?'邀请同行':World.restraints[o.restraint],name=residentName(o.characterId);
       return cue(icon,name.length<=6?action+' · '+name:action,action+' · '+name)
     }
     if(o.resource)return cue(icon,text,'采集 '+db[kind]);
     return cue(icon,text,o.name)
   }
   const label=o=>o?interaction(o).label:'';
   function readPaper(o){
     if(!g.w.papers?.includes(o)||World.hasReadPaper(own,o))return;
     // Save before showing the text so a hit that closes the page never loses the letter.
     own.readPapers.push(o.id);
     save();
     g.menu('paper',o);
     return true
   }
   function collectExpeditions(o,stock,now){
     // Keep each batch separate until its last stack is claimed. A partial
     // pickup must preserve the exact grade and affixes of every remainder.
     const taken={},pending=[];
     let pack=own.pack,error;
     for(const batch of stock.batches){
       const rest=[];
       for(const item of batch){
         const {k,n}=item;
         const result=Inventory.quickInsert(pack,k,n,undefined,false,Inventory.itemSource(item));
         if(!result.pack){error=result.error;rest.push(item);continue}
         pack=result.pack;taken[k]=(taken[k]||0)+result.n;
         if(result.n<n)rest.push({...item,n:n-result.n})
       }
       if(rest.length)pending.push(rest)
     }
     if(pack===own.pack)return msg(error+'，奖励仍在远征招募站里',{bag:null},error);
     World.settleSite(o,!!World.siteWorker(own,o),now,{},own);
     o.postStock=pending;
     own.pack=pack;add(own.bag,taken);
     const brief=pending.length?'还有 '+pending.length+' 批未领完，已留在招募站':'已领取 '+stock.count+' 批远征奖励';
     msg('取出'+World.names(taken),taken,brief);
     snd('loot');changed();return true
   }
   function collectProduction(o){
     if(g.carry?.o===o)return msg('请先放下'+db[o.kind]);
     const now=Date.now(),purifier=o.kind==='waterPurifier';
     const stock=purifier?World.purifierState(o,now):World.siteState(o,now);
     const goods=purifier?{waterJug:stock.count,salt:stock.salt}:stock.goods;
     if(!Object.values(goods).some(Boolean)){
       if(purifier)return msg('正在净化海水',{waterJug:null},interaction(o).remaining);
       return g.menu('house',o)
     }
     if(o.kind==='expeditionPost')return collectExpeditions(o,stock,now);
     const taken={};
     let pack=own.pack,error;
     for(const [k,n] of Object.entries(goods)){
       let left=n;
       while(left){
         const result=Inventory.quickInsert(pack,k,min(left,Inventory.spec[k].max));
         if(!result.pack){error=result.error;break}
         pack=result.pack;left-=result.n
       }
       if(n>left)taken[k]=n-left
     }
     if(pack===own.pack)return msg(error+'，产物仍在'+db[o.kind]+'里',{bag:null},error);
     own.pack=pack;add(own.bag,taken);
     if(purifier)World.drainPurifier(o,taken.waterJug||0,now,taken.salt||0);
     else World.settleSite(o,!!World.siteWorker(own,o),now,taken);
     msg('取出'+World.names(taken),taken,error?'未取完的留在'+db[o.kind]+'里':'已收入背包');
     snd('loot');changed();return true
   }
   function interact(o,remote=false,requested){
     const p=remote?g.peer:g.p;
     if(!p||p.hp<=0)return;
     if(g.guest){
       const target=find();
       if(target?.kind==='paper'&&!p.gather)return readPaper(target);
       if(g.run&&target?.kind==='sign'&&!p.gather)return encounter(p,target);
       if(g.run){
         return g.send('use',{scene:g.w.map.id,...(selection&&target?{target:raidTargetId(target)}:{})})
       }
       if(target?.drop)return g.requestVisitItem('pickup',{sourceId:target.drop.sourceId,rev:target.drop.revision||0,nearby:target.nearby});
       const door=target;
       if(isHomeDoor(door?.kind))return g.send('use',{scene:'home',x:door.x,z:door.z,open:!door.open});
       return msg('正在做客，靠近门可按 '+g.bindings.slot('F')+' 开关，其他设施由岛主操作')
     }
     if(g.run&&p.gather){p.gather=null;return}
     if(g.run){
       if(remote&&requested!==undefined){
         const target=nearbyTargets(p).find(item=>raidTargetId(item)===requested);
         if(target)return encounter(p,target);
         return
       }
       return encounter(p,find(p))
     }
     if(!o||!g.w.objects.includes(o)&&!own.displays.includes(o))o=find(p);
     if(remote&&!isHomeDoor(o?.kind))return;
     if(!o)return msg('靠近物品或设施后按 '+g.bindings.slot('F'));
     if(o.kind==='paper')return readPaper(o);
     if(o.kind==='display'){
       if(g.carry?.o===o)return msg('请先放下工艺品，或按 Esc 取消搬运');
       if(World.displayDistance(o,p)>1.6||Math.abs(p.y-o.y)>1||!sight(p).visible(o))return msg('请靠近工艺品');
       const result=Inventory.quickInsert(own.pack,o.k,1);
       if(!result.pack)return msg(result.error+'，请先整理背包');
       own.pack=result.pack;add(own.bag,{[o.k]:1});
       own.displays.splice(own.displays.indexOf(o),1);g.rev++;
       msg('已收回'+db[o.k],{[o.k]:1});snd('loot');changed();return true
     }
     if(o.kind==='dropped')return interactDrop(p,o);
     if(isHomeDoor(o.kind)){
       if(!onSurface(p)||!withinReach(p,o))return msg('请靠近门口');
       if(g.carry?.o===o)return;
       if(o.open&&[g.p,g.peer,...g.locals].some(a=>a&&a.y+2>=o.y&&g.w.occupies(o,a.x,a.z,.14))){
         return tell('门口有人，请让开后再关门','click',{warning:null})
       }
       o.open=!o.open;routes=null;
       g.rev++;changed();
       tell((o.open?'已打开':'已关闭')+db[o.kind],'door',{[o.kind]:null});
       return true
     }
     if(!sight(p).visible(o))return msg('看不清目标，请换个位置或补充照明');
     if(o.kind==='largeCabin'){
       if(workbenchReach(p,o)>1.05)return msg('从正门走进大木屋，靠近工作台按 '+g.bindings.slot('F'));
       return g.menu('cabin',o)
     }
     if(dist(o,p)>3.4)return msg('请靠近一些');
     if(o.kind==='waterPurifier'||World.isWorksite(o.kind))return collectProduction(o);
     if(o.kind==='warehouse')return openStores(o);
     if(o.kind==='grassNest'||o.kind==='loadoutStation'||World.isCasino(o.kind))return g.menu(o.kind,o);
     if(World.isMarket(o.kind))return g.menu(World.hasTrader(own,o)?'meet':'house',o);
     if(o.resource)return beginWork({...o,o},false,true);
     if(o.worker!=null)return g.menu('meet',o);
     if(o.age!=null){
       if(o.age>=World.cropTime)return harvest(o);
       if(o.water&&o.plant){
         const crop=interaction(o);
         return msg(crop.label,{[o.plant]:null},crop.remaining)
       }
       select(o.plant?'water':g.seed);return work(o)
     }
     if(World.buildGroups.厨房家具.includes(o.kind))return g.menu('kitchen',o);
     if(isBoardingPoint(o.kind))return g.menu('sail',o);
     if(World.directProduction[o.kind])return g.menu('craft',o);
     const panel=seating.includes(o.kind)?'house':({tower:'tower',sign:'help'})[o.kind];
     if(Object.hasOwn(World.trees,o.kind))return g.menu(o.kind,o);
     if(panel)return g.menu(panel,o);
     const pickKey=homeKey('pick');
     msg(o.built?'按 '+pickKey+' 拿镐，按住拆除并回收材料':'按 '+homeKey('carry')+' 搬运，或按 '+pickKey+' 拿镐按住拆除',o.built?{pick:null}:{carry:null,pick:null},o.built?'用镐拆除':'搬运或拆除')
   }
   function tell(text,sound='loot',cue,brief,hasKeys){
     msg(hasKeys?g.bindings.hint(text):text,cue,brief);snd(sound);
     if(g.peer)g.send('notice',{text,sound,cue,brief,hasKeys})
   }
   // Keep the inactive floor local. Only the current combat snapshot travels
   // over the network. Loot, rescue status and the raid clock span both floors.
   let levels=[];
   // Save the changing parts of both floors with the island in one localStorage write.
   // Rebuild terrain and spatial indexes from the original map on reload.
   function raidInfo(){
     const w=levels[0]?.w||g.w;
     return {map:w.map.id,seed:g.run.seed,includeKey:w.objects.some(o=>o.keyNpc),
       rescue:w.objects.find(o=>o.kind==='friend'&&!o.keyNpc)}
   }
   function snapshotRaid(){
     const {c,drops,...run}=g.run;
     const floors=levels.slice();
     floors[+run.below]={w:g.w,c,drops};
     const fields=['loot','grades','rolls','grid','personal','taken','used','searched','gone','open','sourceId','revision'];
     function floorData({w,c,drops}){
       const changes=[];
       w.objects.forEach((o,index)=>{
         const row={};
         for(const k of fields)if(o[k]!==undefined)row[k]=o[k];
         if(Object.keys(row).length)changes.push([index,row])
       });
       return {changes,c,drops,layout:w.map.layout}
     }
     const {peer,coop}=g.awayGuest||g;
     return {until:g.reconnect?.until??Date.now()+reconnectMs,...raidInfo(),run,weapon:own.weapon,weaponId:own.weaponId,
       floors:floors.map(floorData),sourceId,sharedId,p:g.p,peer,t:g.t,awayUntil:g.awayGuest?.until,
       guest:g.guest,room:g.roomKey,peerSkin:g.peerSkin,hostIsland:g.guest?g.s:undefined,
       coop:coop?{...coop,talk:null,searchKey:null}:null}
   }
   function restoreRaid(data){
     const map=World.voyage(Maps.find(m=>m.id===data.map),data.run?.seed);
     if(!map||map.trial||!Inventory.valid(data.run?.pack)||!data.p||!data.floors?.[0])return;
     // Resume only this local trip. The chart and the god mode switch stay untouched.
     if(World.routeLock(map,own)&&!(data.run.temporaryRoute===map.id&&g.canGodMode()&&
       !data.peer&&!data.guest&&!data.coop&&!data.room))return;
     const restored=data.floors.map(({changes,c,drops,layout},i)=>{
       // Moving the landings preserved all object indices, including the
       // emergency lift in the old escape pod's slot.
       const current=i?map.basement:map;
       const port=!i&&map.id==='tideport'&&map.layout===12;
       const oldPort=port&&layout===8;
       const inland=port&&layout===9||!i&&map.id==='snowpost'&&layout===6&&map.layout===8;
       const arenaLayout={isobar:5,quarantine:5,goldrealm:2}[current?.id];
       const flat=current?.inclines&&layout===(port?10:arenaLayout?arenaLayout-2:current.layout-1);
       const oldArena=arenaLayout&&current.layout===arenaLayout&&(layout===arenaLayout-1||flat);
       const southStairs=port&&layout===11;
       if(!oldPort&&!inland&&!flat&&!southStairs&&!oldArena&&layout!==current?.layout)throw Error('远征地图版本已变化');
       const w=World.raid(i?map.basement:map,false,data.includeKey,own);
       const rescue=!i&&data.rescue&&w.placeRescue(data.rescue);
       // The palace columns occupy the former optional rescue slot. All
       // persistent containers, gates and consoles retain their old indices.
       const cover=oldArena&&w.objects.filter(o=>o.cover);
       const previousRescue=!rescue?-1:oldPort?w.objects.indexOf(w.vehicles[0].storage):
         oldArena?w.objects.indexOf(cover[0]):!i&&['timberland','windfarm'].includes(map.id)&&layout===1?w.objects.indexOf(w.hatch):-1;
       for(const [index,props] of changes){
         // In layout 8 the optional rescue occupied the first new vehicle
         // slot. A partially searched NPC keeps only the unclaimed gifts.
         const o=index===previousRescue?rescue:w.objects[index];
         if(!o)throw Error('地图版本已变化');
         Object.assign(o,props);
         if(oldPort&&o.kind==='npc'&&o.grid){
           o.loot=Inventory.totals(o.grid);delete o.grid
         }
         if(o.gone&&!w.flags.includes(index))w.flags.push(index)
       }
       // Old deposits used a personal count per type. Split them exactly
       // once, and place any overflow beside the original container.
       for(const o of [...drops,...w.objects]){
         if(!o.grid?.items)continue;
         const legacy=new Set();
         for(const i of o.grid.items)if(i.durability===undefined&&
           (Inventory.legacyStacks.includes(i.k)||Inventory.gearSlot(i.k)))legacy.add(i.k);
         if(!legacy.size)continue;
         const personal={...o.personal};
         const extras=Inventory.legacyStacks.map(k=>[k,Inventory.unpackSupply(o.grid,k)]);
         for(const i of o.grid.items)if(legacy.has(i.k)){
           i.durability=Inventory.durability(i);
           if(personal[i.k]>0){i.personal=true;personal[i.k]--}
         }
         for(const [k,extra] of extras)if(extra){
           if(!o.packKey)o.loot=Inventory.totals(o.grid);
           const owned=min(extra,personal[k]||0);
           if(owned)o.personal[k]-=owned;
           spillSupplies(drops,k,extra,{x:o.x,z:o.z,y:o.y??w.heightAt(o.x,o.z)},owned)
         }
       }
       for(const enemy of c.enemies)if(enemy.kind==='goldLord')delete enemy.goldCurse;
       // Terrain-only revisions keep the same indices and deck coordinates.
       if(flat||inland||oldPort||southStairs||oldArena){
         const actors=i===+data.run.below?[data.p,data.peer,...data.run.allies]:[];
         for(const a of [...actors,...drops,...(c.summons||[]),...(c.enemies||[])]){
           if(!a)continue;
           if(oldArena){
             // Only displace a saved actor or drop intersecting a new obstacle.
             const radius=.5+(Combat.types[a.kind]?.radius*.69||.18);
             const post=cover.find(o=>Math.abs(o.x-a.x)<radius&&Math.abs(o.z-a.z)<radius);
             if(post){
               const adjacent=[];
               for(let x=post.x-1;x<=post.x+1;x++)for(let z=post.z-1;z<=post.z+1;z++){
                 if(!w.solid(x,z))adjacent.push({x,z,y:w.heightAt(x,z)})
               }
               Object.assign(a,adjacent.sort((b,d)=>dist(a,b)-dist(a,d))[0])
             }
           }
           // The new south stair crosses the old 2-high ledge. Never snap
           // unaffected decks, including a saved player inside the liner.
           const run=port&&w.tile(R(a.x),R(a.z))?.incline?.run;
           if(run?.x===125&&run.z===55||!southStairs&&!a.y)a.y=w.heightAt(a.x,a.z)
         }
       }
       if(!i&&map.mill&&!c.mill)c.mill={x:map.mill[0],z:map.mill[1],released:false};
       if(c.grove)Seven.sync(c,w);
       if(!data.guest)rollCaches(w);
       return {w,c,drops}
     });
     const active=restored[+data.run.below];
     levels=restored;sourceId=data.sourceId;sharedId=data.sharedId??0;
     Object.assign(g,{w:active.w,run:{...data.run,c:active.c,drops:active.drops},p:data.p,t:data.t,
       peer:data.peer,peerSkin:data.peerSkin,coop:data.coop,guest:data.guest,remote:{},roomKey:data.room});
     // Restore the applied points, never replay a partially used dose.
     delete g.p.itemUse;if(g.peer)delete g.peer.itemUse;
     const r=g.run;
     // Legacy co-op saves already contain one credited pack per player.
     // Preserve those existing items, then track all new finds separately.
     if(!g.guest&&g.coop?.cargo&&!g.coop.loot){
       g.coop.loot={...r.loot};
       g.coop.knifeLoot={...r.knifeLoot};
       if(r.recovered)g.coop.recovered=JSON.parse(JSON.stringify(r.recovered))
     }
     if(r.beacon&&!window.onShore(map,r.beacon.x,r.beacon.z))r.beacon=null;
     const point=r.temporaryExit?r.beacon:r.exitPoint;
     if(r.exiting&&(r.below||!point||!window.onShore(map,point.x,point.z))){
       r.exiting=r.temporaryExit=false;r.timer=0
     }
     Inventory.selectWeapon(own,g.run.pack,data.weapon,data.weaponId);
     if(!g.guest&&g.coop?.cargo)Inventory.selectWeapon(g.coop,g.coop.cargo,g.coop.weapon,g.coop.weaponId);
     g.tool=g.weapon=own.weapon;
     if(g.guest)g.s=data.hostIsland;
     if(data.until<=Date.now()){
       g.expiredRoom=data.room;g.roomKey=null;
       g.guest=false;g.s=own;g.peer=g.coop=null;
       settle(false,'断线超时，已放弃行动',g.run.loot);g.expiredRaid=true
     }else if(g.peer&&!g.guest&&Number.isSafeInteger(data.awayUntil)){
       parkGuest(data.awayUntil);
       g.resumeRole='host'
     }else if(g.peer){
       g.reconnect={until:data.until,local:true};
       if(g.guest)g.setCropsAway('visit',true);
       g.resumeRole=g.guest?'guest':'host'
     }
   }
   function changeFloor(below,landing){
     const r=g.run;
     if(!r||r.below===below)return;
     levels[+r.below]={w:g.w,c:r.c,drops:r.drops};
     if(!levels[+below]){
       const map=levels[0].w.map.basement;
       levels[1]={w:World.raid(map,!g.guest,undefined,own),c:Combat.create(map,!!g.peer),drops:[]}
       if(!g.guest)rollCaches(levels[1].w)
     }
     const next=levels[+below];
     g.w=next.w;r.c=next.c;r.drops=next.drops;r.below=below;r.found=true;
     if(r.c.grove)Seven.sync(r.c,g.w);
     if(own.quests&&below&&g.w.theme==='lab')own.quests.below=true;
     if(!below&&r.millUnlatched&&!g.guest)Mill.release(r.c,!!(g.peer||g.awayGuest));
     cancelDisplay();Combat.resetHands(r.c);
     r.exiting=false;r.temporaryExit=false;r.timer=0;
     const [x,z]=below?g.w.map.spawn:landing||g.w.map.returnAt;
     for(const [i,a] of [g.p,g.peer||g.awayGuest?.peer,...r.allies].entries()){
       if(!a)continue;
       a.gather=null;delete a.itemUse;
       stopMotion(a);
       Object.assign(a,{x:x+(i===1?.65:i===2?-.65:0),z:i===3?z+(below?-.65:.65):z,attack:0});
       a.y=g.w.heightAt(a.x,a.z);
       a.inv=max(a.inv||0,1)
     }
     closeSearch();g.remote={};
     if(g.peer&&!g.guest)g.resetPeerInput?.();
     g.menu('');g.dirty();Sound.scene(g.w.theme);
     if(!landing&&levels[0].w.map.id==='windfarm'){
       msg(below?g.w.map.hint:r.millUnlatched?'已回到西岭。':'旧磨依然一动不动。',{lift:null},below?'西岭传动间':'西岭磨坊');
       return
     }
     if(!landing&&levels[0].w.map.id==='timberland'){
       msg(below?g.w.map.hint:'已回到鹿鸣岭。带着收获从海岸撤离。',{lift:null},below?'林间育幼场':'鹿鸣岭');
       return
     }
     if(!landing)msg(below?g.w.map.name+'　'+g.w.map.hint:'已返回'+(g.w.map.id==='tideport'?'医疗中心':'风蚀岭')+'，搜获仍在背包中。',below?{lift:null,monitor:2}:{lift:null,map:null},below?'启动两侧仪器':'已返回地面')
   }
   // Each player reads at their own pace. Only the host creates the shared gifts.
   function endTalk(done,remote=false){
     const reader=remote?g.coop:g,o=reader?.talk,p=remote?g.peer:g.p;
     if(!o)return;
     reader.talk=null;
     if(!g.run)return;
     if(g.guest)return g.send('endTalk',{scene:g.w.map.id,index:g.w.objects.indexOf(o),done});
     if(!done||!p||p.hp<=0||!g.w.objects.includes(o))return;
     if(!o.used&&dist(p,o)<=3.2&&Math.abs(p.y-o.y)<=.75&&sight(p).visible(o)){
       o.used=true;
       const loot=World.newLoot(o.loot,g.w.map.stage);
       for(const [k,n] of Object.entries(loot)){
         const d={...dropPoint(p,o),manual:true,gift:true,loot:{[k]:n}};
         g.run.drops.push(rollSource(d,g.w.map.stage));view.fx(d,Inventory.quality(k).color,4)
       }
       if(Object.keys(loot).length)tell(o.name+' 放下了'+World.names(loot),'friend',{bag:null},'靠近物品拾取');
       g.dirty()
     }
     snd('click')
   }
   function gatherDuration(carried,kind){
     const percent=World.wearing(carried,'windSpool')?50:World.wearing(carried,'goldReel')?60:100;
     return R(World.gatherTime[kind]*percent)/100
   }
   function startGather(p,o){
     const hand=g.run.c.hands[+(p===g.peer)];
     if(p.dash||p.lift||p.vy||p.hurt>0||hand.swing||hand.charge||hand.buffered||g.run.exiting)return;
     const carried=p===g.peer?partnerPack():g.run.pack;
     const item=Inventory.equipped(carried,'collector');
     if(!item)return;
     const d=dist(p,o)||1;
     p.dx=(o.x-p.x)/d;p.dz=(o.z-p.z)/d;
     // Actor snapshots carry only indices and pose data, never live map references.
     p.gather={index:g.w.objects.indexOf(o),id:item.id,kind:o.kind,dx:p.dx,dz:p.dz,
       durability:Inventory.durability(item),duration:gatherDuration(carried,o.kind),progress:0}
   }
   function stepGather(p,who,dt){
     const a=p?.gather;
     if(!a)return;
     const o=g.w.objects[a.index];
     if(!o||o.gone||o.kind!==a.kind||p.hp<=0||p.hurt>0||p.dash||p.lift||p.vy||g.run.exiting||
       dist(p,o)>1.6||!activePack(who).items.some(i=>i.k==='collector'&&i.id===a.id)){
       p.gather=null;return
     }
     p.dx=a.dx;p.dz=a.dz;
     const beat=floor(a.progress*4);
     a.progress=min(1,a.progress+dt/a.duration);
     if(a.progress<1-1e-8){
       if(floor(a.progress*4)!==beat){
         const wood=World.isSapling(a.kind);
         view.fx(o,wood?'#ffc477':o.gold?'#ffd452':'#b8d6e5',4);snd(wood?'chop':'dig')
       }
       return
     }
     p.gather=null;
     // Recheck reach and line of sight after movement, damage and the other player's turn.
     if(!nearbyTargets(p).includes(o))return;
     const broken=wearItem(who,'collector',a.id);
     if(broken===undefined)return;
     o.gone=true;g.w.flags.push(a.index);
     // Leave the yield in the world. A new interaction picks it up like any other loose pile.
     const raw=resourceLoot(o),carried=activePack(who);
     if(o.kind==='ore'&&(World.wearing(carried,'prospectorLens')||
       World.wearing(carried,'goldReel')&&Math.random()<.8))raw[raw.goldOre?'goldOre':'ironOre']++;
     const loot=World.newLoot(raw,g.w.map.stage);
     if(Object.keys(loot).length)g.run.drops.push(rollSource({...dropPoint(p),manual:true,loot},g.w.map.stage));
     save();
     const text=broken?'采集装置已损坏':'装置耐久 '+(a.durability-1)+'/'+Inventory.spec.collector.maxDurability;
     const cue={collector:null},sound=broken?'break':World.isSapling(o.kind)?'chop':'dig';
     g.rev++;view.invalidate();view.fx(o,'#ffc977',7);snd(sound);
     if(who===own)msg(text,cue);
     else g.send('notice',{text,cue,sound})
   }
   function ferryPassage(o){
     const r=g.run,group=[g.p,g.peer,...r.allies].filter(Boolean);
     if(group.some(a=>a.hp<=0||dist(a,o)>3))return tell('全员靠近舷梯后一起换层。','click',{people:null},'请在舷梯集合');
     closeSearch();r.exiting=false;r.timer=0;
     group.forEach((a,i)=>Object.assign(a,{x:o.to[0]+[0,-.66,.66,0][i],z:o.to[1]+(i===3?-.7:0),y:0,
       inv:1,dash:0,lift:0,vy:0,gather:null,leanX:0,leanZ:0,moving:false}));
     g.rev++;g.view.invalidate();tell(o.name,'door',{lift:null},o.name)
   }
   g.trialLimit=12;
   g.atSummoner=()=>!!trialHome&&g.p.hp>0&&nearbyTargets().some(o=>o.summoner);
   g.summonMonster=kind=>{
     if(!g.atSummoner()||!Object.hasOwn(Combat.types,kind))return;
     const c=g.run.c;
     if(c.enemies.length>=g.trialLimit||Combat.isBoss(kind)&&Combat.frostEye(c))return;
     const hall=g.w.map.houses[0];
     // Start near the centre. Leave space for the largest boss and a clear approach.
     for(const dz of [2,0,-2,-4,-6])for(const dx of [0,-2,2,-4,4,-6,6,-8,8]){
       const x=hall.x+dx,z=hall.z+dz,point={x,z};
       if(g.w.solid(x,z)||dist(g.p,point)<6||c.enemies.some(e=>dist(e,point)<2)||
          c.summons.some(e=>dist(e,point)<2))continue;
       const enemy=Combat.spawn(c,x,z,kind);
       enemy.alert=5;
       return enemy
     }
   };
   g.clearMonsters=()=>{
     if(!g.atSummoner())return;
     const {c}=g.run;
     c.enemies=[];c.shots=[];c.fx=[];
     g.run.drops=g.run.drops.filter(d=>!d.corpse);
     restoreVitals()
   };
   function encounter(p,o){
     const r=g.run;if(!o)return msg('靠近物资、人物或撤离点');
     if(o.summoner&&trialHome&&p===g.p)return g.menu('summoner');
     if(o.millBrake){
       if(o.used)return msg('制动链已经绷断。沿南边的梯子回到地面。');
       o.used=true;r.millUnlatched=true;
       return tell('制动链从手里滑了出去。头顶的木梁响了三下，面粉簌簌落下。','millBeat',{lift:null},'松闸 · 返回地面的西岭磨坊',true)
     }
     if(o.raincoat){
       const e=Combat.frostEye(r.c);
       if(o.used||!e)return msg('雨衣的袖口已经磨白了。');
       o.used=true;r.c.grove.coat=true;e.alert=5;
       return tell('黄色的袖子晃了晃。七号看见了。','open',{lift:null},'老柏的雨衣')
     }
     if(o.kind==='paper')return p===g.p&&readPaper(o);
     // Signs belong to the scenery. Reading one never consumes a shared object
     // or opens a prompt for somebody on the other side of the island.
     if(o.kind==='sign'){
       if(p!==g.p)return;
       g.menu('sign',o);
       snd('click');
       return true
     }
     if(World.gatherable(o.kind))return startGather(p,o);
     if(o.needs){
       const missing=g.w.missing(o);
       if(missing.length){
         const hint=missing.length===1&&o.needs.length>1?'还需启动'+g.w.objects.find(s=>s.grant===missing[0]).name:o.hint;
         return tell(o.name+' · '+hint,'click',{lock:null},hint)
       }
     }
     if(o.kind==='npc'&&o.giftText){
       if(p===g.peer){
         g.coop.talk=o;g.send('talk',{scene:g.w.map.id,index:g.w.objects.indexOf(o)})
       }else{g.talk=o;g.menu('talk')}
       return
     }
     if(o.kind==='dropped')return interactDrop(p,o);
     if(o.event==='alarm'&&!o.searched){Combat.soundAlarm(r.c,o,14);snd('alarm')}
     if(o.kind==='container'&&o.loot?.portLog&&Combat.frostEye(r.c))
       return tell('收容程序运行中。先击败典狱长。','click',{lock:null},'先击败典狱长');
     if(o.kind==='container'&&o.loot?.weatherLog&&Combat.frostEye(r.c)){
       return tell('档案柜仍被锁定。先击败守卫「霜眼」。','click',{lock:null},'先击败霜眼')
     }
     if(o.kind==='revive'){
       stopMotion(o.target);
       if(o.target===g.peer)g.resetPeerInput?.();
       Object.assign(o.target,{hp:45,inv:2});
       tell('队友已重新站起','heal',{people:null,heart:45});return
     }
     if(o.kind==='hatch'&&g.w.map.id==='tideport'&&!r.isolation&&!g.canTravelAll())return tell('请先在医生办公室或港务大楼取得隔离权限。','click',{lock:null},'缺少隔离权限');
     if(o.kind==='stairs')return ferryPassage(o);
     if(o.kind==='hatch'||o.kind==='lift'){
       if(o.deerGate&&!r.knocked){
         r.knocked=true;
         return tell('你敲了敲木门。林子里响了两声，嗒、嗒。门闩松了。','hoofKnock',{lift:null},'再按一次推开木门',true)
       }
       if(o.requires==='clear'&&Combat.frostEye(r.c))return tell('需要击败典狱长。','click',{lock:null},'应急升降机未解锁');
       if([g.p,g.peer,...r.allies].some(a=>a&&(a.hp<=0||dist(a,o)>3)))return tell(o.millGate||g.w.map.id==='millvale'?'全员需在检修梯旁集合，扶起倒地的伙伴。':o.deerGate||r.c.grove?'请全员在木门旁集合，扶起倒地的伙伴。':'请全员靠近升降机，扶起倒地的伙伴。','click',{people:null,lift:null,warning:null},o.millGate||g.w.map.id==='millvale'?'全员到检修梯集合':o.deerGate||r.c.grove?'全员到木门集合':'全员到升降机集合');
       if(o.to){
         // Arrive one tile inland so both escorts and the second player
         // have dry footing. The usual boarding countdown runs on the coast.
         const [x,z]=o.to;
         changeFloor(false,[x+1,z]);snd('door');
         return encounter(p,g.w.objects.find(e=>e.kind==='exit'&&e.x===x&&e.z===z))
       }
       changeFloor(o.kind==='hatch');snd('door');return
     }
     if(o.kind==='exit'){
       if(g.peer&&(dist(g.peer,o)>2.4||dist(g.p,o)>2.4||g.peer.hp<=0||g.p.hp<=0))return tell('扶起伙伴，两人都到绿圈再撤离','click',{people:null,exit:null,warning:null},g.peer.hp<=0||g.p.hp<=0?'先扶起队友':'两人到绿圈集合');
       if(r.allies.some(a=>dist(a,o)>3))return tell('等被救者靠近撤离点','click',{heart:null,exit:null,warning:null});
       if(o.requires==='fuel'&&!r.fuel)return tell('先去工业区的泵站为维修船加油。','click',{lock:null},'维修船没有燃料');
       if(o.requires==='fuel'&&!r.boatAlarm){
         r.boatAlarm=true;
         for(const x of [228,230])if(!g.w.solid(x,106))Combat.spawn(r.c,x,106,'security').alert=6;
         snd('alarm')
       }
       r.exitPoint={x:o.x,z:o.z};r.temporaryExit=o===r.beacon;
       if(!r.ticketUsed&&(World.hasAccessory(r.pack,'boatTicket')||World.hasAccessory(partnerPack(),'boatTicket'))){
         r.ticketUsed=true;
         for(const a of [g.p,g.peer])if(a){World.addWard(a,'ticketWard',40);view.fx(a,'#7de6ff',6)}
       }
       r.exiting=true;r.timer=2.5;tell('守住撤离点 2.5 秒','open',null);return
     }
     if(o.kind==='friend'){
       o.taken=true;
       r.allies.push({...actor(o.x,o.z,70),y:o.y,characterId:o.characterId});
       const name=residentName(o.characterId);
       tell(name+' 正在跟随，保护伙伴抵达撤离点','rescue',{heart:null,exit:null},'护送'+(name.length<=8?name:'伙伴')+'撤离');return
     }
     if(o.kind==='door'){
       const ready=o.key==='signal'?r.signals===2:!o.key||stock(own,o.key)||g.coop&&stock(g.coop,o.key);
       if(!ready)return tell(o.hint,'click',o.key==='signal'?{lock:null,monitor:r.signals}:{lock:null,[o.key]:null},o.key==='signal'?'先恢复两路信号':'需要'+db[o.key]);
       o.open=true;
       if(o.key==='signal'&&Combat.frostEye(r.c))tell(g.w.map.id==='quarantine'?'闸门开启。典狱长启动强制收容。':'联锁门已开启。档案库守卫「霜眼」启动。','door',{warning:null},g.w.map.id==='quarantine'?'典狱长启动':'档案库守卫启动');
       else tell('已开启 '+o.name,'door',{lock:null,check:null});
       return
     }
     if(o.kind==='console'&&!o.used){
       r.signals++;
       const notice=g.w.map.id==='quarantine'?(r.signals===2?'封锁解除，前往北侧收容区闸门。':'已解除一处封锁，请检查另一翼终端。'):
         (r.signals===2?'两路信号均已恢复，前往北侧联锁门。':'仪器已上线 1 / 2，请前往另一侧实验室。');
       tell(notice,'craft',{monitor:r.signals,[r.signals===2?'check':'pin']:null},r.signals===2?'前往北侧闸门':'信号已恢复 1/2')
     }
     if(o.grant==='fuel')r.fuel=true;
     if(o.grant==='isolation'){r.isolation=true;r.found=true}
     if(o.music)snd('liner');
     if(o.film)r.filmUntil=r.seconds+8;
     if(o.grant==='well')r.found=true;
     if(o.kind==='recorder'){
       const hour=g.s.minute/60,phase=(hour-14)*Math.PI/12;
       const temp=-11-1.4*o.y+5*cos(phase),wind=6+4*sin(phase*2+o.x*.3);
       const pressure=1011-o.y*8+5*cos(phase+o.z*.2);
       tell('气温 '+temp.toFixed(1)+' °C　风速 '+wind.toFixed(1)+' m/s　气压 '+R(pressure)+' hPa','open',{thermometer:+temp.toFixed(1),wind:+wind.toFixed(1),gauge:R(pressure)});
       if(!o.used)tell(o.text,'click',null)
     }else if(o.text){
       const brief=o.used&&o.kind==='radio'?'':o.brief||(o.grant==='fuel'?'维修船已加油':o.grant==='isolation'?'已取得隔离权限':
         o.grant==='well'?'已标记检修井':o.kind==='console'&&o.used?'仪器已上线':'');
       const transcript=!brief&&(o.kind==='radio'||o.kind==='npc');
       tell((o.name?o.name+'　':'')+o.text,'open',brief?{book:null}:transcript?{transcript:true}:null,brief)
     }
     if(o.used&&!canReopen(o))return;
     if(!o.searched&&o.alarm)for(let [x,z] of o.alarm)Combat.spawn(r.c,x,z);
     if(o.loot&&Object.keys(o.loot).length){
       o.searched=true;browse(p,o)
     }else o.used=true;
     g.dirty()
   }
   function heal(remote=false,id){
     if(g.guest){if(g.run)g.send('heal',{id});return}
     if(remote&&(!g.run||!partnerPack()))return;
     const p=remote?partnerPack():pack();
     return startSalve(remote?g.peer:g.p,p,salveItem(id,p),bagError(remote))
   }
   function start(map,guest=false,hostRescue,hostKey,hostSeed,resume=false){
     return embark(map,{guest,hostRescue,hostKey,hostSeed,resume})
   }
   g.startBelow=map=>embark(map,{below:true});
   function embark(map,{guest=false,hostRescue,hostKey,hostSeed,resume=false,below=false}){
     if(g.run||g.guest&&!guest)return;
     if(below&&(!map?.basement||!g.canTravelAll()))return;
     if(!guest&&g.peer&&!g.coop?.pack)return msg('等待好友准备完毕');
     if(!guest&&g.peer&&g.coop.choosingDelivery)return msg('等待好友完成远征结算');
     if(!guest&&g.peer&&g.visitorBusy)return msg('正在同步访客背包，请稍后出航');
     const {lock,temporary}=g.routeAccess(map,guest);
     if(lock)return msg(lock,{map:null},lock);
     if(!map.trial&&own.story&&!Phone.ready(own)){
       if(!guest)return g.menu('gift',{below});
       Phone.give(own);
       msg('海岛电话已启用，按 '+g.bindings.slot('P')+' 联系岛民。',{phone:null},'海岛电话已启用')
     }
     if(g.awayGuest)g.endVisit();
     g.returnCargo=null;
     g.finishHomeLoot();
     if(map.trial){
       const {appearances,...state}=own;
       trialHome={...state,appearances};
       Object.assign(own,structuredClone(state))
     }
     const dock=!resume&&!below&&g.crossing?.capture();
     const includeKey=guest?hostKey:g.needsHerbalist();
       const seed=guest?hostSeed:Math.floor(Math.random()*4294967296);
       map=World.voyage(map,seed);
     cancelWork();fieldJobs.clear();g.practice=null;g.w=World.raid(map,!guest,includeKey,own);g.locals=[];g.build=null;g.weapon=g.tool=own.weapon;
     if(!guest)rollCaches(g.w);
     g.p=actor(...map.spawn,World.health(own),own);
     if(g.peer){
       // The visitor lands east of the host on both clients, before the
       // first snapshot reaches the landing cutscene.
       g.peer=actor(...map.spawn,World.health(g.coop),g.coop);
       (guest?g.p:g.peer).x+=.65;
       g.remote={}
     }
     for(const a of [g.p,g.peer])if(a)a.y=g.w.heightAt(a.x,a.z);
     levels=[];closeSearch();
     if(!guest&&g.coop){
       g.coop.cargo=Inventory.copy(g.coop.pack);
       g.coop.loot={};g.coop.knifeLoot={};delete g.coop.recovered
     }
     g.run={seed,c:Combat.create(map,!!g.peer),pack:Inventory.copy(own.pack),loot:{},knifeLoot:{},drops:[],allies:[],exiting:false,timer:0,seconds:0,below:false,found:false,signals:0};
     if(temporary)g.run.temporaryRoute=map.id;
     const spot=!map.trial&&!guest&&own.queue.length&&g.w.rescueSpot(rescueRandom);
     const rescue=g.w.placeRescue(guest?hostRescue:spot&&{...spot,characterId:own.queue[0]});
     if(!map.trial)own.raids++;
     if(below){changeFloor(true);changed();return}
     g.menu('');Sound.scene(map.theme);msg(map.report||map.hint,null);changed();
     if(!resume){
       if(dock)g.crossing.depart(map,dock);
       else snd('depart')
     }
     if(g.peer&&!guest)g.send('start',{map:map.id,includeKey,rescue,seed})
   }
   function finish(success,reason,fromHost=false){
     const r=g.run;if(!r)return;
     const rescued=success?r.allies.filter(a=>a.hp>0).map(a=>a.characterId):[];
     if(!fromHost&&(g.peer||g.awayGuest))g.send('end',{success,reason,rescued});
     settle(success,reason,r.loot,rescued)
   }
   // Capture the movable part of the haul while the raid still identifies
   // individual finds. A mixed stack contributes only its increase over base.
   function returnCargo(loot){
     const pack=g.run.pack,remaining={...loot},extra={},items=[];
     for(const [p,sign] of [[pack,1],[own.pack,-1]])for(const i of p.items){
       if(uniqueItem(i.k))continue;
       const key=Inventory.stackKey(i);
       extra[key]=(extra[key]||0)+sign*i.n
     }
     let count=0;
     for(const i of Inventory.depositItems(pack,own,{warehouse:true}).reverse()){
       const {id,k}=i,key=Inventory.stackKey(i);
       const found=uniqueItem(k)?Number(!!i.shared):extra[key];
       const n=min(i.n,remaining[k]||0,found);
       if(!(n>0))continue;
       items.push({id,k,n});count+=n;remaining[k]-=n;
       if(!uniqueItem(k))extra[key]-=n
     }
     return count?{pack,items:items.reverse(),count}:null
   }
   g.dismissReturn=()=>{
     if(!g.returnCargo)return;
     g.returnCargo=null;
     if(g.guest)g.share()
   };
   g.transferReturn=()=>{
     const cargo=g.returnCargo;
     if(!cargo||g.run||g.restoring||g.reconnect||g.guest&&g.visitorBusy||cargo.pack!==own.pack)return;
     const {items,count}=cargo;
     let moved=0;
     if(g.guest){
       // The visitor's active world belongs to the host. Place the shipment
       // against the visitor's own terrain, including previous deliveries.
       const next=Inventory.copy(own.pack),contents=[];
       for(const {id,k,n} of items){
         const item=next.items.find(i=>i.id===id&&i.k===k);
         if(!item||item.n<n)return;
         contents.push({...item,n,pocket:false});
         Inventory.take(next,k,n,id)
       }
       const grid=Inventory.nearbyGrid(contents);
       const point=dropPoint({x:0,z:1,y:0,dx:1,dz:0},null,own.drops,World.home(own));
       own.drops.push({...point,manual:true,parcel:true,name:'快递盒 · '+own.log[0].map,grid,loot:Inventory.totals(grid)});
       own.pack=next;moved=count
     }else{
       const stores=World.warehouses(own);
       if(!stores.length)return {error:'尚未建造仓库，物资留在背包里'};
       depositAcross(items,stores,false,(o,{id,k,n},stackOnly)=>{
         if(stackOnly&&!Inventory.canStack(o.grid,k,own.pack.items.find(i=>i.id===id)))return 0;
         const plan=Inventory.transfer(own.pack,o.grid,{id,k,n,quick:true,stackOnly});
         if(!plan.pack)return 0;
         own.pack=plan.rest;o.grid=plan.pack;moved+=plan.n;
         return plan.n
       });
       if(!moved)return {error:'仓库空间不足，物资留在背包里'}
     }
     g.returnCargo=null;
     own.bag=Inventory.totals(own.pack);
     checkWeapon(own);changed();g.share();snd('loot');
     return {moved,left:count-moved,shipped:g.guest}
   };
   function settle(success,reason,loot,rescued=[]){
     if(!g.run)return;
     const pickup=success&&g.crossing?.capture();
     const surface=levels[0]?.w||g.w,route=surface.map,id=route.id;
     levels=[];closeSearch();
     if(trialHome){
       const home=trialSnapshot();
       for(const k of Object.keys(own))if(!Object.hasOwn(home,k))delete own[k];
       Object.assign(own,home);
       trialHome=null;
       resumeCrops();
       return backHome(pickup,()=>{
         g.menu('');msg('试玩结束，已恢复出发前的装备和物品。',{ship:null})
       })
     }
     const arrivals=[];
     g.returnCargo=null;
     if(success){
       const counts={...own.bag};add(counts,loot);
       if(Inventory.valid(g.run.pack,counts)){
         g.returnCargo=returnCargo(loot);
         own.pack=g.run.pack;
         delete own.pack.gearShared;
         for(const i of [...own.pack.items,...Object.values(own.pack.accessories||{})])delete i.shared;
         add(own.bag,loot)
       }else award(loot,{},true);
       Quests.returned(own,loot);
       own.returned++;
       if(!own.cleared.includes(id)){
         own.cleared.push(id);
         if(World.storyRoutes.includes(id))updateExpeditionPosts()
       }
       // The same key resident joins both islands. A random rescue advances
       // each player's own queue, even if they imported different models.
       for(const o of surface.objects){
         if(o.kind!=='friend'||!rescued.includes(o.characterId))continue;
         const candidate=o.keyNpc?o.characterId:own.queue[0];
         if(candidate==null||!own.characters[candidate]||candidate===own.playerId||Characters.resident(own,candidate))continue;
         own.friends.push({id:candidate,job:'idle'});arrivals.push(candidate);
         own.queue=own.queue.filter(n=>n!==candidate)
       }
     }
     if(success)loot={...loot};
     else{
       // The travelling layout already includes personal finds and worn armour.
       // The equipped bag itself is represented by its type, not by a stack.
       const carried=g.run.pack,bagKey=Inventory.packs[carried.type].key;
       loot=Inventory.totals(carried);
       if(bagKey)loot[bagKey]=(loot[bagKey]||0)+1;
       own.pack=Inventory.empty('none');own.bag={};
       Inventory.selectWeapon(own,own.pack,'unarmed');
       delete own.raidCopies
     }
     // Secured cargo is separate from the travelling pack on either outcome.
     if(Array.isArray(g.run.recovered))for(const item of g.run.recovered){
       const {k,n,quality,durability}=item||{},def=Inventory.spec[k];
       if(!def||def.packType||!Inventory.validQuality(k,quality)||!Number.isInteger(n)||n<1||n>min(3,def.max))continue;
       if(!Inventory.validCondition(item)||!Inventory.validPreparation(k,item)||!Inventory.validCatch(k,item))continue;
       if(World.isAccessory(k)&&!Inventory.validAccessory(item))continue;
       if(k==='dish'&&!World.validDish(item.dish))continue;
       deliver({[k]:n},durability,quality,World.isAccessory(k)||k==='dish'||Inventory.isFish(k)||Inventory.hasPreparation(item)||item.coating||item.spell?item:undefined)
     }
     const friend=arrivals.map(i=>own.characters[i].name).join('、');
     Phone.returned(own,success,arrivals);
     own.log.unshift({success,reason,loot,friend,map:route.name,herbalist:arrivals.includes(World.herbalist)});own.log.length=min(8,own.log.length);
     backHome(pickup,()=>{snd(success?'success':'fail');g.menu('result')})
   }
   function backHome(pickup,result){
     cancelDisplay();victory=null;g.run=null;g.p=actor(0,1,World.health(own),own);
     checkWeapon(own);
     g.w=World.home(g.s);g.rev++;g.tool=own.weapon;g.weapon=own.weapon;g.locals=[];
     // Wait for the guest's post-settlement inventory before another departure.
     if(g.peer){g.peer=visitor();g.remote={};g.coop=null}
     Sound.scene('home');
     // Commit the trip once, before the skippable return journey.
     changed();
     if(pickup){
       g.menu('');
       g.crossing.returnHome(pickup,result)
     }else result();
     g.share()
   }
   let stopClock,stopFor=0,victory;
   // Practice uses the expedition attack clock and poses, but has no enemies,
   // loot or inventory mutations. It never becomes part of an island save.
   function weaponModifiers(profile){
     const pack=activePack(profile);
     return {pack,profile,
       damageBonus:(k,id)=>Inventory.damageBonus(Inventory.equipped(pack,k,id))}
   }
   function offhandInput(profile,control,enabled=true){
     const {offhand,offhandId}=profile;
     if(!enabled||!offhand)return {};
     const spell=World.spellFor(profile,offhand,true,activePack(profile));
     return {offhand,offhandId,altAttack:!!control.altAttack,altTap:!!control.altTap,
       altSpell:World.casters.includes(offhand)&&World.knows(profile,offhand)&&World.canCast(profile,spell)?spell:null}
   }
   function practice(dt,input){
     const remote=g.remote||{};
     const ready=World.isCombatTool(g.tool)&&!g.task&&!g.carry&&!g.display&&!g.counter;
     const paired=g.peer&&g.coop;
     if(!g.practice&&!(ready&&(input.tap||input.attack||input.altTap||input.altAttack)||
       paired&&(remote.tap||remote.attack||remote.altTap||remote.altAttack))){
       remote.cancelAttack=false;
       Combat.tickAccessories(null,{player:g.p,pack:own.pack},dt);
       if(paired)Combat.tickAccessories(null,{player:g.peer,pack:g.coop.pack},dt);
       return
     }
     const c=g.practice??=Combat.create({});
     function controls(player,profile,control,enabled){
       const {weapon,weaponId,bag}=profile,spell=World.spellFor(profile,weapon,false,activePack(profile));
       const cancelAttack=!enabled||!!control.cancelAttack;
       const env={player,practice:true,godMode:g.godMode&&player===g.p,weapon:enabled?weapon:'unarmed',weaponId,
         solid:Combat.practiceSolid(g.w,player),bag,...weaponModifiers(profile),
         attack:!cancelAttack&&!!control.attack,tap:!cancelAttack&&control.tap,cancelAttack,aim:control.aim,
         ...offhandInput(profile,control,!cancelAttack),
         spell:World.casters.includes(weapon)&&World.knows(profile,weapon)&&World.canCast(profile,spell)?spell:null,
         stock:k=>['ammo','shell','stoneArrow'].includes(k)?Infinity:bag[k]||0,spendAmmo:()=>true,
         sound:snd,notify:profile===own?msg:(text,cue)=>g.send('notice',{text,cue,sound:'click'})};
       control.tap=control.altTap=control.cancelAttack=false;
       return env
     }
     const env=controls(g.p,own,input,ready);
     if(paired)env.partner=controls(g.peer,g.coop,remote,true);
     Combat.step(c,dt,env);
     // Keep the last shot's timestamp after the projectile and flash expire.
     if(!c.shots.length&&!c.pools?.length&&!c.fx.length&&!c.summons.length&&!c.hands.some(h=>
       h.down||h.altDown||h.charge||h.swing||h.buffered||h.cooldown>0||c.clock-h.lastSwing<1.5||
       h.lastShot!=null&&c.clock-h.lastShot<WeaponDamage.lensDelay-1e-8))g.practice=null
   }
   // Guests share the host's weather clock but use their own contacts.
   // A missed call remains in history when changing islands or floors.
   let lastAlert,lastTide,lastThunder;
   function localWeather(sky){
     // The same calendar slot may happen later back on the guest's island.
     const event=sky.tideId&&g.guest?sky.tideId+'@'+(window.Net?.state?.room?.peer?.id||0):sky.tideId;
     const warning=sky.kind==='tideWarning'?event:null;
     const active=sky.kind==='highTide'?event:null;
     if(warning!==lastAlert&&own.phone){
       if(warning&&own.story&&own.friends.length)Phone.give(own);
       if(Phone.warnTide(own,warning))save()
     }
     if(warning&&warning!==lastAlert){
       snd('tideRumble');
       if(!own.phone?.unlocked||own.phone.quiet)msg('大涨潮将至，留意四周的动静！',{warning:null})
     }
     if(active!==lastTide){
       lastThunder=undefined;
       if(active){
         Sound.scene('tide');snd('tideBreak');
         if(g.run&&active!==lastAlert)msg('大涨潮中，留意四周！',{warning:null},'大涨潮 · 留意四周')
       }
       else if(lastTide){Sound.scene(g.w.theme);snd('surf')}
     }
     const bolt=sky.lightning;
     if(bolt&&bolt.index!==lastThunder&&bolt.age>=bolt.delay){
       lastThunder=bolt.index;snd('tideThunder')
     }
     lastAlert=warning;lastTide=active;
   }
   function tick(dt,input){
     if(g.godMode&&!g.canGodMode())g.setGodMode(false);
     if(g.reconnect)return;
     g.t+=dt;g.dt=dt;
     if(g.confirmBreak&&(g.confirmBreak.until<g.t||dist(g.p,g.confirmBreak.o)>World.breakReach(g.confirmBreak.o)||!sight().visible(g.confirmBreak.o)))g.confirmBreak=null;
     if(g.guest){
       // Guests own their home inventory. Raid actions run exclusively on the host.
       if(!g.run&&!g.visitorBusy)stepTorches(own,dt);
       if(!g.run&&g.p.itemUse?.slot)stepUse(g.p,own,input,dt);
       if(g.s!==own)localWeather(World.weather(g.s,g.w.map));
       workers(g.s);return
     }
     // Keep sampling controls and drawing at full rate. Never slow down the
     // other player, and never carry a hit across an expedition or floor.
     if(stopClock!==g.run?.c||g.peer){stopClock=g.run?.c;stopFor=0}
     if(stopFor>0){
       const held=min(stopFor,dt);stopFor-=held;dt-=held*.85
     }
     const homeSky=advance(dt);
     const weather=g.w.home?homeSky:World.weather(g.s,g.w.map);
     localWeather(weather);
     stepHomeLoot(dt);
     if(g.task?.hold&&!g.task.hit&&(input.dash||input.jump||g.inputLocked||g.counter))cancelWork();
     // Keep the restrictions through the frame that applies the last point.
     const usingItem=!!g.p.itemUse,peerUsingItem=!!g.peer?.itemUse||!g.run&&!!g.remote?.repairing;
     stepTorches(own,dt);
     if(g.run&&g.peer&&g.coop)stepTorches(g.coop,dt);
     stepUse(g.p,own,input,dt);
     if(g.peer&&g.coop)stepUse(g.peer,g.coop,g.remote||{},dt);
     walk(g.p,input,dt,own,usingItem);
     if(g.fishing)fishingEvent(Fishing.step(g,dt));
     if(g.godMode)restoreVitals();
     stepWork(dt,input.holdWork);
     if(g.peer){
       const peerStep=(control,dt,hold,clock)=>walk(g.peer,control,dt,g.coop,peerUsingItem,false,hold,clock);
       if(!g.drivePeer?.(dt,peerStep))peerStep(g.remote||{},dt)
     }
     // Only the host advances status effects. Home has no death or rescue flow.
     Combat.tickPoison(g.p,dt,g.run?.c,undefined,pack(),g.godMode);
     if(g.peer)Combat.tickPoison(g.peer,dt,g.run?.c,undefined,activePack(g.coop));
     if(!g.run){practice(dt,input);workers(own);return}
     const r=g.run;r.seconds+=dt;stepField(r,dt);
     if(g.w.hatch&&!r.found&&[g.p,g.peer].some(p=>p&&dist(p,g.w.hatch)<4&&sight(p).visible(g.w.hatch))){
       r.found=true;
       if(g.w.hatch.millGate)tell('旧磨下面传来铁链声。检修梯藏在两扇木板底下。','open',{lift:null},'发现西岭传动间',true);
       else if(g.w.hatch.deerGate)tell('灌木后藏着一扇木门。门板下沿有两排蹄印。','open',{pin:null},'发现林间木门',true);
       else tell(g.w.map.id==='tideport'?'发现隔离中心，请先在医院或港务大楼授权。':'雪下传来电机声。靠近黄黑条纹井盖，按 F 检查。','open',{pin:null,lift:null},g.w.map.id==='tideport'?'发现隔离中心':'发现检修井',true)
     }
     if(weather.kind==='highTide'||r.c.tideEvent)
       Combat.tideWave(r.c,g.w,weather,g.peer?[g.p,g.peer]:[g.p],r.allies);
     const visibility=a=>a.fromTide||g.w.sheltered(a.x,a.z)?1:weather.visibility;
     function env(p,control,profile){
       if(p.stoneSkin>0)p.stoneSkin=max(0,p.stoneSkin-dt);
       p.defense=Inventory.defense(profile===own?r.pack:profile.cargo,p);
       const {tap,cancelAttack}=control,spell=World.spellFor(profile,profile.weapon,false,activePack(profile));
       const ready=World.casters.includes(profile.weapon)&&World.knows(profile,profile.weapon);
       const secondary=offhandInput(profile,control);
       control.tap=control.altTap=control.cancelAttack=false;
       return {player:p,godMode:g.godMode&&p===g.p,...weaponModifiers(profile),allies:r.allies,solid:g.w.solid,building:g.w,visible:sight(p).visible,visibility,attack:!!control.attack,tap,cancelAttack,aim:control.aim,
         ...secondary,enemyLimit:trialHome?g.trialLimit:undefined,
         get weapon(){return profile.weapon},get weaponId(){return profile.weaponId},
         wearWeapon:(k,id)=>wearItem(profile,k,id),
         useCoating:(k,id)=>useCoating(profile,k,id),recoverAmmo,
         throwAnchor:id=>throwAnchor(profile,id),landAnchor,
         spell:ready&&World.canCast(profile,spell)?spell:null,
         searchKey:profile===own?g.container?.key:profile.searchKey,
         onHit:()=>hitPlayer(p,profile),
         bag:profile.bag,stock:(k,id)=>id!=null&&World.throwable(k)?
           activePack(profile).items.find(i=>i.k===k&&i.id===id)?.n||0:stock(profile,k),
         spendAmmo:(k,id)=>useSupply(profile,k,id),
         recoil:(x,z)=>{p.pushX=(p.pushX||0)+x*.19;p.pushZ=(p.pushZ||0)+z*.19},
         notify:profile===own?msg:(text,cue)=>g.send('notice',{text,cue,sound:'click'}),sound:snd,
         drop:(x,z,loot,corpse,target)=>{
           const name={crawler:'机械蟹残骸',drone:'无人机残骸',guard:'重装守卫残骸',frostEye:'霜眼残骸',goldLord:'黄金卿遗骸',goldDigger:'掘金尸鬼遗骸',goldGuardian:'金爪守卫兽遗骸',goldRider:'亡灵骑士遗骸'}[corpse.kind]||Combat.types[corpse.kind].name+(Combat.wild.has(corpse.kind)?'遗骸':'残骸');
           const heavy=Combat.elite(corpse.kind);
           const stage=g.w.map.stage;
           if(!Combat.wild.has(corpse.kind))add(loot,World.valuables(heavy,Math.random,stage));
           add(loot,World.magicDrop(corpse.kind,Math.random,stage));
           add(loot,World.monsterDrop(corpse.kind,Math.random,stage,own));
           loot=World.newLoot(loot,stage);
           // The lethal hit is resolved before the enemy is removed. Retain
           // just its pose for the brief fall, in the host's effect timeline.
           const actor=r.c.enemies.find(e=>e.id===target),hit=actor?.hitReact;
           if(hit){
             const {stride,moving,attack,enraged,lastSkill,charge}=actor;
             const pose={stride,moving,attack,enraged,lastSkill};
             if(charge)pose.charge={left:charge.left,total:charge.total,skill:charge.skill};
             const contact={crawler:.34,drone:.48,guard:.51,frostEye:.91,warden:1.14,goldLord:1.36,seven:1.05,quixote:1.53}[corpse.kind]??(heavy?.53:.4);
             const fall={type:'fall',x,z,target,pose,hit,at:r.c.clock,age:0,contact,life:contact+.34};
             r.c.fx.push(fall);
             // Keep the wreck in the same room and on the same side of a wall.
             const distance=({crawler:.35,drone:.45,guard:.2,frostEye:0,warden:0,goldLord:0,quixote:0}[corpse.kind]??(heavy?.2:.34))*hit.power;
             for(let step=.05;step<=distance;step+=.05){
               const u=fall.x+hit.dx*step,v=fall.z+hit.dz*step;
               if(g.w.solid(u,v)||g.w.heightAt(u,v)!==g.w.heightAt(fall.x,fall.z)||
                   g.w.roomAt(u,v)!==g.w.roomAt(fall.x,fall.z))break;
               x=u;z=v
             }
           }
           if(Object.keys(loot).length)r.drops.push(rollSource({x,z,y:g.w.heightAt(x,z),loot,corpse,name,target},stage));
           if(!trialHome&&Combat.isBoss(corpse.kind)){
             const fall=r.c.fx.find(f=>f.type==='fall'&&f.target===target);
             victory={clock:r.c,at:r.c.clock+(fall?.contact??.65)+.12,kind:corpse.kind}
           }
         }}
     }
     const e=env(g.p,input,own);
     if(!r.below&&r.airdrop){
       e.lure=r.airdrop;
       for(const enemy of r.c.enemies)if(dist(enemy,r.airdrop)<16)enemy.alert=3
     }
     if(g.peer&&g.coop)e.partner=env(g.peer,g.remote||{},g.coop);
     Combat.step(r.c,dt,e);g.weapon=r.c.weapon;g.peerWeapon=r.c.weapon2;
     if(victory&&victory.clock!==r.c)victory=null;
     if(victory&&r.c.clock>=victory.at){
       const {kind}=victory;victory=null;
       if(kind==='quixote')tell('风又吹起来了。只有西岭的旧磨停了。','rescue',{bearing:null},'堂吉诃德已倒下 · 搜查轮毂');
       if(kind==='seven')tell('林间安静下来了。七号的左耳上还挂着一枚黄色耳标。','rescue',{sevenTag:null},'七号已倒下 · 搜查遗骸');
       if(kind==='goldLord')tell(Combat.types[kind].name+'的王冠碎裂了。他手里仍攥着贤者之石。搜查他的遗骸，取走黄金国永生药。','rescue',{goldElixir:null},'黄金卿已击败 · 搜查遗骸');
       if(kind==='warden')tell('收容程序终止。封存航线图与东北升降机已解锁。','rescue',{portLog:null},'典狱长已击败');
       if(kind==='frostEye')tell('霜眼已停机。风暴档案柜解锁，别忘了搜查守卫残骸。','rescue',{weatherLog:null},'霜眼已击败 · 档案解锁')
     }
     clearFoodOnDeath(g.p,own);
     if(g.peer)clearFoodOnDeath(g.peer,g.coop);
     const impact=r.c.hands[0].impact;
     if(!g.peer&&impact?.at===r.c.clock&&(impact.heavy||impact.dead)){
       stopFor=max(stopFor,impact.dead ? .065 : .04)
     }
     knockback(g.p,dt);knockback(g.peer,dt);
     for(const a of r.allies)if(a.hp<=0){
       r.allies=r.allies.filter(f=>f!==a);
       tell(residentName(a.characterId)+'倒下了，下次出航可以再次救援','fail',{heart:0})
     }
     if(g.p.hp<=0&&(!g.peer||g.peer.hp<=0))return finish(false,'战斗中倒下');
     stepGather(g.p,own,dt);
     stepGather(g.peer,g.coop,dt);
     if(r.exiting){
       const {x,z}=r.temporaryExit?r.beacon:r.exitPoint||g.w.exit;
       if([g.p,g.peer,...r.allies].some(a=>a&&(a.hp<=0||dist(a,{x,z})>(r.allies.includes(a)?3:2.4)))){r.exiting=false;r.temporaryExit=false;tell('已离开撤离区域','click',{exit:null,warning:null})}
       else if((r.timer-=dt)<=0)finish(true,'安全撤离')
     }
   }
   if(resume&&checkpoint){
     try{restoreRaid(checkpoint)}catch{msg('无法恢复上次远征，请检查地图版本')}
   }
   return Object.assign(g,{fieldJobs,queueFieldJob,playGesture,raidInfo,closeSearch,action,planCraft,resolveOrder,saleItems,save,has,returnHome,chooseFinish,finishTarget,finishError,shapeTarget,buildError,award,pack,groundDrops,playerGear,heldWeapon,bagOp,takeLoot,visitItem,endTalk,cancelItemUse,changed,expandCost,select,chooseBuild,work,workTarget,beginWork,continuePaint,useNearby,nearbyTargets,interactionChoice,identifySource,cancelWork,selectCollectible,dropCollectible,cancelDisplay,canDisplay,placementError,displaySource,blockTarget,hand,interact,find,interaction,label,heal,start,changeFloor,finish,settle,tick,actor,visitor})
 }
 return {create,SAVE,reconnectMs,decode,persist,rollTime,workPose}
})();
