// Replicated co-op state. Room membership, inventory actions and other
// ordered events stay in Coop. Only the host advances the simulation.
'use strict';
window.CoopSync=(g,{send,snapshotSupplies,snapshotLoot,applySupplies,isDirect=()=>false,packAck=()=>0,syncPack=()=>{}})=>{
 const repeat=.2,keyframeInterval=2;
 // A direct channel has no HTTP request window. Keep two snapshots in
 // reserve (4 frames at 60 Hz, 8 at 120 Hz), then adapt to jitter.
 const direct={interval:1/30,base:2/30,max:.20,deadband:.008,decay:.035,gain:4};
 const relay={interval:.055,base:.10,max:.25,deadband:.04,decay:.012,gain:2};
 const timing=()=>isDirect()?direct:relay;
 const timers=new Set(['minute','plants','clock','seconds']);
 const clocks=['minute','seconds','clock'];
 const poses=window.CoopPoses?.(g);
 let elapsed=0,silence=0,lastInput=0,lastControls='',buttons={},sent=null;
 let sequence=0,previous=null,scene,age=0,sync=null,islandKeys=null,rev=0;
 let retryIslandAt=0,retryDelay=0;
 let localTime=0,receivedAt=0,projected=null,processed=null,offsetX=0,offsetZ=0;
 let nextId=1,span=0,latest=0,actionId=0,ack=0,held=0,warp=0,remote=null,waiting=false;
 const history=[],moves=[],pending=[],predictionLimit=.45;
 const frames=[];
 let renderTime=0,drift=0,buffer=.10,unusedTime=0;
 let requestAt=0,repairAt=0,cropClock;
 function resetMotion(){
   projected=processed=sent=null;
   history.length=moves.length=frames.length=0;
   offsetX=offsetZ=span=renderTime=drift=0;
   buffer=timing().base;
   receivedAt=localTime;buttons={};lastControls='';
   poses?.reset()
 }
 function resetPeer(){
   pending.length=0;remote=null;waiting=false;
   latest=actionId=ack=held=unusedTime=0
 }
 function interrupt(){
   resetPeer();warp++;g.remote={cancelAttack:true}
 }
 g.resetPeerInput=interrupt;
 function reset(){
   previous=sync=islandKeys=scene=null;
   requestAt=repairAt=0;cropClock=undefined;
   g.remoteHand=null;
   rev=retryIslandAt=retryDelay=0;
   elapsed=silence=localTime=warp=0;nextId=1;
   resetMotion();resetPeer()
 }
 function recall(){
   interrupt();g.returnHome(g.peer)
 }

 // The simulation mutates records in place. Compare serialized sections
 // instead of holding references to the previous tick's objects.
 function changes(sections,base){
   const keys={},delta={};
   for(const [key,value] of Object.entries(sections)){
     keys[key]=JSON.stringify(value);
     if(!base||keys[key]!==base[key])delta[key]=value
   }
   return {keys,delta}
 }
 // The reliable stream orders these patches against the last accepted
 // layout. Take a private key per cell, including mutable column heights.
 // Keep whole tables for the first visit and bulk replacements.
 const terrainTables=['edits','finishes','shapes'];
 function terrainChanges(keys,delta){
   for(const name of terrainTables){
     const table=g.own[name],base=islandKeys?.[name],next=keys[name]=Object.create(null);
     const patch={};
     let count=0,size=0;
     for(const id in table){
       const value=table[id];
       next[id]=name==='edits'?value.join(','):value;
       if(base&&next[id]!==base[id]){patch[id]=value;count++}
       size++
     }
     if(base)for(const id in base)if(!Object.hasOwn(next,id)){patch[id]=null;count++}
     if(!base||count&&count>=size)delta[name]=table;
     else if(count)(delta.cells??={})[name]=patch
   }
 }
 const sentJobs=new WeakSet();
 function sendIsland(){
   if(g.t<retryIslandAt)return;
   const {own}=g,{level,plots,day,minute,friends,displays}=own;
   const drops=own.drops.filter(d=>!d.parcel);
   for(const d of drops)g.identifySource(d);
   // Visitors only need the footprint. Taking water or salt does not alter the shared layout.
   const objects=own.objects.map(o=>o.kind==='warehouse'||o.kind==='waterPurifier'||World.isWorksite(o.kind)||World.isCasino(o.kind)?
     {kind:o.kind,x:o.x,z:o.z,y:o.y,turn:o.turn,built:true,...(o.site?{site:o.site}:{})}:o);
   const residents=[...friends.map(f=>f.id),World.herbalist,own.queue[0]];
   const characters=Object.fromEntries(residents.filter(id=>own.characters[id]).map(id=>[id,{name:own.characters[id].name}]));
   const {keys,delta}=changes({level,objects,drops,displays,characters,pets:own.pets||[],petFollower:own.petFollower||0,
     crafting:World.craftHeads(own),smithyLit:World.knows(own,'furnace'),
     friends:friends.map(({id,job,stall,site})=>({id,job,stall,site}))},islandKeys);
   // The shared clock advances crop ages between corrections. Only a real
   // field change sends the plots again, including their current ages.
   keys.plots=JSON.stringify(plots,(key,value)=>key==='age'?undefined:value);
   // A farmer may water a plot or replant the same seed between packets,
   // leaving all non-clock fields identical. Send that visit exactly once.
   const visits=[...g.fieldJobs.values()].filter(a=>!sentJobs.has(a));
   if(keys.plots!==islandKeys?.plots||visits.length)delta.plots=plots;
   if(islandKeys&&visits.length)delta.visits=visits.map(a=>[a.id,a.sow,a.water]);
   terrainChanges(keys,delta);
   if(!Object.keys(delta).length){rev=g.rev;retryIslandAt=retryDelay=0;return}
   if(send('island',{...delta,day,minute,full:!islandKeys})===false){
     // Recompute against the same baseline after a failed enqueue. Avoid
     // serializing an oversized layout or repeating its notice every frame.
     rev=-1;retryDelay=Math.min(8,retryDelay*2||repeat);
     retryIslandAt=g.t+retryDelay;
     return
   }
   islandKeys=keys;rev=g.rev;retryIslandAt=retryDelay=0;
   for(const a of visits)sentJobs.add(a)
 }
 const tableRecord=value=>value&&typeof value==='object'&&!Array.isArray(value);
 function validCell(name,id,value,level,partial){
   if(name==='edits'){
     // A saved table may include dormant columns beyond the current coast.
     // Match IslandSave for replacements. Patches only edit active cells.
     if(!/^-?\d+,-?\d+$/.test(id))return false;
     if(partial){
       const [x,z]=id.split(',').map(Number);
       if(id!==World.key(x,z)||World.outside(x,z,level,1))return false
     }
     return partial&&value===null||Array.isArray(value)&&value.every((h,i)=>
       Number.isInteger(h)&&h>=World.bottom&&h<=6&&(!i||h>value[i-1]))
   }
   const [x,z,y]=id.split(',').map(Number);
   if(!Number.isInteger(x)||!Number.isInteger(z)||World.outside(x,z,level,1))return false;
   if(!Number.isInteger(y)||y<=World.bottom||y>6||id!==World.finishKey(x,z,y))return false;
   return partial&&value===null||typeof value==='string'&&(name==='finishes'?
     Object.hasOwn(World.surfaces,value):value==='slab'||Object.hasOwn(World.stairDirs,value))
 }
 function readTerrain(m,layout){
   if(m.cells!==undefined&&(m.full||!tableRecord(m.cells)||
      Object.keys(m.cells).some(name=>!terrainTables.includes(name)||Object.hasOwn(m,name))))return false;
   for(const name of terrainTables){
     const partial=Object.hasOwn(m.cells??{},name),table=partial?m.cells[name]:m[name];
     if(!partial&&table===undefined)continue;
     if(!tableRecord(table))return false;
     // Copy on write so a bad address cannot partially change live terrain,
     // and the renderer can still use finish-table identity for repainting.
     const next=partial?{...layout[name]}:null;
     for(const [id,value] of Object.entries(table)){
       if(!validCell(name,id,value,layout.level,partial))return false;
       if(partial){
         if(value===null)delete next[id];
         else next[id]=value
       }
     }
     if(partial)layout[name]=next
   }
   return true
 }
 // Only the host decides when a field is watered, harvested or replaced.
 // Visual growth between those edits follows the shared island calendar.
 function grow(day,minute,ages){
   const now=day*1440+minute;
   if(!Number.isFinite(now))return;
   // Subtracting large calendar values can leave a crop just short of
   // maturity. Use the same microsecond precision as the growth check.
   const prior=cropClock??now;
   const dt=Math.round(Math.max(0,now-prior)*5e5)/1e6;
   cropClock=ages||now<prior?now:prior+dt*2;
   if(!ages&&!dt)return;
   let i=0;
   for(const p of Object.values(g.s.plots)){
     if(ages?.[i]!=null)p.age=ages[i];
     else if(p.plant&&p.water)p.age=Math.min(World.cropTime,p.age+dt);
     i++
   }
 }
 function receiveIsland(m){
   if(g.run||!m.full&&g.s===g.own)return;
   const layout=m.full?m:{...g.s,...m};
   const {level,objects,plots,day,minute,friends,drops,displays,characters,crafting}=layout;
   if(!Number.isInteger(level)||level<0||level>=World.islandLevels.length)return;
   if(!Array.isArray(objects)||!Array.isArray(friends)||!layout.edits||!plots||!readTerrain(m,layout))return;
   const {edits,finishes,shapes}=layout;
   if(m.plots)cropClock=day*1440+minute;
   else grow(day,minute);
   // A newly occupied height is enough to emit placement dust locally.
   // Do not replay old effects when entering, expanding or moving a prop.
   const columns=m.cells?.edits||m.edits;
   if(columns&&!m.full&&m.level===undefined&&!g.remoteHand?.held){
     let left=8;
     for(const [id,col] of Object.entries(columns)){
       if(!col)continue;
       const [x,z]=id.split(',').map(Number),old=g.w.get(x,z)||[];
       if(col.length!==old.length+1)continue;
       const y=col.find(h=>!old.includes(h));
       if(y==null)continue;
       g.view.fx({x,z,y});
       if(!--left)break
     }
   }
   if(m.full)g.fieldJobs.clear();
   else if(m.plots&&Array.isArray(m.visits)){
     for(const visit of m.visits){
       if(!Array.isArray(visit))continue;
       const [id,sow,water]=visit,plot=plots[id];
       if(plot?.plant&&plot.water&&(sow||water))g.queueFieldJob(plot,!!sow,!!water)
     }
   }
   const lit=m.smithyLit??(!m.full&&World.knows(g.s,'furnace'));
   const learned=lit===true?['furnace']:[];
   // World.home and the view both read finishes from this island object.
   // Keep it live across deltas, but never merge host data into a local save.
   g.s=Object.assign(m.full?{}:g.s,{level,objects:m.objects?objects.filter(o=>o.kind!=='greenhouse'):objects,
     pets:Array.isArray(layout.pets)?layout.pets:[],petFollower:layout.petFollower,
     edits,finishes,shapes,plots,day,minute,friends,characters,crafting,learned,
     drops:Array.isArray(drops)?drops:[],displays:Array.isArray(displays)?displays:[]});
   // Recompute paths only when the layout changes, keeping residents in place.
   if(m.objects||m.edits||m.shapes||m.cells?.edits||m.cells?.shapes||m.level!==undefined){
     const start=g.trace?.active?performance.now():null;
     g.w=World.home(g.s);
     g.trace?.cost('world',start)
   }
   else if(m.plots)g.view.invalidate()
 }

 // The host already sends its visible gear in "worn". Guests only send the
 // three cosmetic switches, never a replacement for the authoritative pack.
 function hiddenGear(){
   const {hideHelmet,hideEquipment,hideBackpack}=g.own;
   const mask=(hideHelmet===true?1:0)|(hideEquipment===true?2:0)|(hideBackpack===true?4:0);
   return mask||undefined
 }
 const visibility=Array.from({length:8},(_,mask)=>Object.freeze({
   hideHelmet:!!(mask&1),hideEquipment:!!(mask&2),hideBackpack:!!(mask&4)
 }));
 function receiveVisibility(mask){
   g.remoteVisibility=Number.isInteger(mask)&&mask>=0&&mask<visibility.length?visibility[mask]:visibility[0]
 }

 // A press can start and end between packets. Hold it until sent, then
 // keep it on the host until a physics tick consumes it.
 function latch(input){
   if(input.dash)buttons.dash=true;
   if(input.jump)buttons.jump=true;
   input.jump=input.dash=false;
   if(input.cancelAttack)buttons={dash:buttons.dash,jump:buttons.jump,cancelAttack:true};
   // A completed heal or closed panel can be followed by a new attack
   // before the next send. The earlier cancellation must not eat this press.
   else if(input.tap||input.attack||input.altTap||input.altAttack)delete buttons.cancelAttack;
   if(input.tap)buttons.tap=true;
   if(input.altTap)buttons.altTap=true;
   if(input.aim)buttons.aim=input.aim
 }
 function sendInput(input){
   const data={scene:g.w.map?.id||'home',x:input.x||0,z:input.z||0,look:input.look||null,
     attack:!!input.attack,hidden:hiddenGear(),...buttons};
   if(input.altAttack)data.altAttack=true;
   if(input.repairing)data.repairing=true;
   const key=JSON.stringify(data);
   // Even steady movement carries new, unconsumed simulation time.
   if(!moves.length&&key===lastControls&&silence<repeat&&!buttons.jump&&!buttons.dash&&!buttons.tap&&!buttons.altTap)return;
   const packet=sync?{...data,id:nextId,warp:sync.warp,span,moves:moves.length?moves:undefined}:data;
   if(send('input',packet)===false)return;
   if(sync)nextId++;
   span=0;moves.length=0;
   sent=data;lastControls=key;silence=0;buttons={}
 }
 // Send starts, stops and action presses on the render tick. Mouse motion
 // and sustained steering remain rate limited.
 function urgent(input){
   if(!sync)return false;
   const x=input.x||0,z=input.z||0;
   return buttons.jump||buttons.dash||buttons.tap||buttons.altTap||!!input.altAttack!==!!sent?.altAttack||
     !!input.attack!==!!sent?.attack||!!input.repairing!==!!sent?.repairing||
     !!(x||z)!==!!(sent?.x||sent?.z)||Math.hypot(x-(sent?.x||0),z-(sent?.z||0))>.5
 }
 const cap=(n,b=1)=>Math.max(-b,Math.min(b,Number.isFinite(n)?n:0));
 // Diagonal WASD is rotated by the camera before it reaches us. Clamping
 // each axis separately changes that heading, especially on a long roll.
 function direction(x,z){
   const length=Math.hypot(x,z);
   return Number.isFinite(length)&&length>.01?{x:x/length,z:z/length}:{x:0,z:0}
 }
 function record(input,dt,active){
   history.push({id:nextId,start:span,dt,input:{...input}});
   span+=dt;
   if(!active&&!moves.length)return;
   const {x,z,look}=input,flags=(input.jump?1:0)|(input.dash?2:0),last=moves.at(-1);
   // Consecutive render ticks with the same axes cost just one segment.
   if(last&&!flags&&last[1]===x&&last[2]===z)last[0]+=dt;
   else moves.push(flags?[dt,x,z,flags,look?.x,look?.z]:[dt,x,z])
 }
 function queueMotion(m,control){
   if(!Number.isSafeInteger(m.id)||m.id<=latest||m.warp!==warp||
      !Number.isFinite(m.span)||m.span<0||m.span>1)return false;
   const segments=m.moves||[];
   if(!Array.isArray(segments)||segments.length>128)return false;
   let duration=0;
   const steps=[];
   for(const segment of segments){
     if(!Array.isArray(segment))return false;
     const [dt,x,z,flags,lx,lz]=segment;
     if(!Number.isFinite(dt)||dt<=0||(duration+=dt)>m.span+1e-6)return false;
     const blocked=g.peer.itemUse||control.repairing;
     steps.push({left:dt,control:{...control,...direction(x,z),jump:!blocked&&!!(flags&1),dash:!blocked&&!!(flags&2),
       look:flags&&Number.isFinite(lx)&&Number.isFinite(lz)?direction(lx,lz):control.look}})
   }
   if(pending.length>=32||queuedTime()+duration>.75){
     // Acknowledge a discontinuity instead of silently losing a turn.
     interrupt();return false
   }
   latest=m.id;
   pending.push({id:m.id,done:m.span-duration,left:duration,steps});
   return true
 }
 const queuedTime=()=>pending.reduce((n,p)=>n+p.left,0);
 // A burst can use only movement time that the host previously spent
 // waiting. Spread it over later ticks, preserving two input intervals and
 // the current tick. A fixed reserve can starve the slower relay channel.
 // Vital timers never receive additional time, even while catching up.
 g.drivePeer=(dt,walk)=>{
   if(!remote||remote!==g.remote)return false;
   if(g.peer.hp<=0){interrupt();return false}
   // Combat reads the newest button state once per tick. It can already
   // have started a swing while earlier movement is still being consumed.
   actionId=latest;
   const reserve=timing().interval*2+Math.max(dt,.02);
   const extra=unusedTime>0?Math.min(unusedTime,dt*.2,Math.max(0,queuedTime()-reserve)):0;
   unusedTime-=extra;
   const clock=extra?dt/(dt+extra):1;
   dt+=extra;
   while(pending.length&&dt>1e-8){
     const batch=pending[0];
     ack=batch.id;held=batch.done;
     const step=batch.steps[0];
     if(step){
       const used=Math.min(dt,step.left);
       walk(step.control,used,false,used*clock);
       dt-=used;step.left-=used;batch.left-=used;batch.done+=used;held=batch.done;
       if(step.left<=1e-8)batch.steps.shift()
     }
     if(!batch.steps.length){
       waiting=!!step&&!!(step.control.x||step.control.z||g.peer.dash||g.peer.lift||g.peer.vy||
         g.peer.skateX||g.peer.skateZ||g.peer.dashBuffer||g.peer.jumpBuffer);
       if(!waiting)unusedTime=0;
       pending.shift()
     }
   }
   remote.jump=remote.dash=false;
   if(dt>1e-8){
     if(waiting){
       unusedTime=Math.min(.40,unusedTime+dt);
       g.trace?.count('inputWaitTicks')
     }
     walk({...remote,x:0,z:0},dt,waiting,dt*clock)
   }
   return true
 };
 function receiveInput(m){
   if(m.scene&&m.scene!==(g.w.map?.id||'home'))return;
   if(g.peer.hp<=0)return;
   if(remote&&g.remote!==remote)resetPeer();
   const control={...direction(m.x||0,m.z||0),look:m.look?direction(m.look.x,m.look.z):null,
     cancelAttack:!!(m.cancelAttack||!m.tap&&!m.attack&&!m.altTap&&!m.altAttack&&g.remote?.cancelAttack),
     altTap:!!(m.altTap||!m.cancelAttack&&g.remote?.altTap),altAttack:!!m.altAttack,
     tap:!!(m.tap||!m.cancelAttack&&g.remote?.tap),attack:!!m.attack,dash:!!(m.dash||g.remote?.dash),jump:!!(m.jump||g.remote?.jump),
     aim:m.aim?{x:cap(m.aim.x,(g.w.map?.w||0)+64),z:cap(m.aim.z,(g.w.map?.h||0)+64)}:g.remote?.tap||g.remote?.altTap?g.remote.aim:null}
   if(!g.run&&m.repairing===true)control.repairing=true;
   if(g.peer.itemUse||control.repairing)g.limitUseInput(control);
   if(m.id!=null){
     if(!queueMotion(m,control))return;
     remote=control
   }else if(latest)return;
   receiveVisibility(m.hidden);
   lastInput=g.t;g.remote=control
 }

 // Preserve scalars and fingerprint only nested records. In-place changes
 // to a charge or a gesture cannot mutate the previously sent baseline.
 function actorState(actor){
   const copy={...actor};
   for(const k in copy)if(copy[k]&&typeof copy[k]==='object')copy[k]=JSON.stringify(copy[k]);
   return copy
 }
 function actorPatch(actor,next,base){
   const patch={};
   for(const k in actor)if(next[k]!==base[k])patch[k]=actor[k];
   for(const k in base)if(base[k]!==undefined&&actor[k]===undefined)(patch.unset??=[]).push(k);
   return patch
 }
 function applyActor(base,patch){
   const actor={...base,...patch};
   if(Array.isArray(patch.unset))for(const k of patch.unset)delete actor[k];
   delete actor.unset;
   return actor
 }

 const flagBits=o=>(o.taken?1:0)|(o.used?2:0)|(o.open?4:0)|(o.searched?8:0)|(o.gone?16:0);
 function handPose(h,i){
   const {combo,swing,kick,charge,impact,received,attackSound,tassel,tasselUntil,cycle}=h;
   const pose={combo,swing,kick,charge,impact,received,attackSound,tassel,tasselUntil,cycle};
   if(h.offhand||h.side)Object.assign(pose,{side:h.side,offhand:h.offhand,offhandId:h.offhandId,altDown:h.altDown});
   if(i===1&&h.offhand)Object.assign(pose,{started:h.started,otherCombo:h.otherCombo,otherPause:h.otherPause});
   if(i===1)Object.assign(pose,{cooldown:Math.max(0,h.cooldown),lastSwing:h.lastSwing,
     saved:h.saved,down:h.down,equippedId:h.equippedId,buffered:h.buffered,recovering:h.recovering});
   return pose
 }
 // A stationary tower should not dirty the combat snapshot every tick.
 // Only the guest's own raid HUD displays the remaining whole seconds.
 function summonPoses(list){
   if(!isDirect()||!list?.length)return list;
   return list.map(({kind,slot,x,y,z,moving,dx,dz,lastShot,life})=>{
     const pose={kind,slot,x,y,z,moving,dx,dz,lastShot};
     if(g.run&&slot===1)pose.life=Math.ceil(life);
     return pose
   })
 }
 // Each section is replaced atomically. Separate the two running clocks
 // from infrequent changes such as loot, loadout and mission progress.
 function snapshot(full){
   const {own,peer,coop}=g;
   const frame={a:g.p,b:peer,hand:g.hand(),worn:g.playerGear(),day:own.day,minute:own.minute};
   if(g.run)frame.hostPet=Pets.follower(own);
   if(!g.run){
     if(frame.hand?.job){
       const {progress,swing,...job}=frame.hand.job;
       frame.hand.job=job
     }
     if(full)frame.plants=Object.values(own.plots).map(p=>p.age);
     if(!g.practice)return {...frame,practice:null};
     const {clock,weapon,weapon2,summons,pupils,pools,shots,fx,hands}=g.practice;
     return {...frame,practice:{weapon,weapon2,pupils,pools,summons:summonPoses(summons)},clock,shots,fx,
       hands:isDirect()?hands.map(handPose):hands}
   }
   const {c,pack,drops,seconds,...run}=g.run;
   // Every client renders its own inventory in run, including on floor changes.
   Object.assign(run,snapshotLoot());
   const {clock,hands,enemies,shots,fx,...combat}=c;
   combat.summons=summonPoses(combat.summons);
   const near=o=>Math.abs(o.x-peer.x)<64&&Math.abs(o.z-peer.z)<64;
   const flags=[];
   for(const i of g.w.flags){
     const bits=flagBits(g.w.objects[i]);
     if(bits)flags.push([i,bits])
   }
   return {...frame,run,seconds,combat,clock,flags,pack:coop.cargo,supplies:snapshotSupplies(),
     drops:drops.filter(near).map(g.identifySource),shots:shots.filter(near),fx:fx.filter(near),
     // Cooldowns, attack buffers and damage decisions are local to the host.
     enemies:enemies.filter(near).map(({cooldown,track,post,returning,provokedUntil,...enemy})=>enemy),
     hands:hands.map(handPose)}
 }
 // Ordered inventory events also change what the guest sees between frames.
 // A pickup consumed before the next tick can otherwise match the old frame
 // and leave the newly picked item visible indefinitely on a direct link.
 function loadoutSent(m){
   if(!previous||scene!==g.run?.c)return;
   previous.pack=JSON.stringify(m.pack);
   delete previous.run;
   if(m.base)delete previous.supplies
 }
 // Direct delivery is reliable and ordered. Recover an unexpected gap on
 // request instead of periodically blocking motion on an unchanged pack,
 // enemy roster and container list. Relay retains periodic recovery.
 function resync(){
   if(isDirect()&&g.t>=repairAt){repairAt=g.t+.25;previous=null}
 }
 // Preserve the order of contacts for targeting without retransmitting
 // every survivor when one monster dies or enters the visible area.
 function contacts(enemies,keys,packet,full){
   const all=full||!isDirect()&&enemies.length!==previous.contacts.length;
   const shifted=!all&&isDirect()&&(enemies.length!==previous.contacts.length||
     enemies.some((e,i)=>e.id!==previous.contacts[i].id));
   const slots=shifted?new Map(previous.contacts.map((e,i)=>[e.id,i])):null;
   if(all)packet.enemies=enemies;
   if(shifted)packet.order=[];
   keys.enemies=[];keys.contacts=[];
   for(let i=0;i<enemies.length;i++){
     const e=enemies[i],j=slots?slots.get(e.id):i,old=all?null:previous.contacts[j];
     const same=old&&old.id===e.id&&old.kind===e.kind;
     if(shifted)packet.order.push(same?j:e);
     const encoded=JSON.stringify(e),changed=!same||encoded!==previous.enemies[j];
     keys.enemies.push(encoded);
     keys.contacts.push(changed?actorState(e):old);
     if(!all&&changed&&(!shifted||same)){
       (packet.updates??=[]).push(same?[i,actorPatch(e,keys.contacts[i],old)]:[i,e,true])
     }
   }
 }
 function sendFrame(){
   if(remote&&g.remote!==remote)resetPeer();
   const full=!previous||scene!==g.run?.c||!isDirect()&&age>=keyframeInterval||previous.warp!==warp;
   const {enemies,hands,...sections}=snapshot(full);
   const {keys,delta:packet}=changes(sections,full?null:previous);
   // A rejected rearrangement can leave every slot unchanged. Reply with
   // the authoritative grid anyway so the guest can drop its preview.
   keys.packAck=g.run?packAck():0;
   if(keys.packAck){
     if(keys.packAck!==previous?.packAck)packet.pack=sections.pack;
     if(packet.pack)packet.packAck=keys.packAck
   }
   if(full)packet.full=true;
   if(hands){
     // A countdown must not resend a whole stroke, its hit list or the
     // other player's weapon. Compare mutable fields by value.
     const base=!full&&previous.poses;
     keys.poses=[];
     const updates=hands.map((h,i)=>{
       const last=base?.[i],part=changes(h,last);
       keys.poses.push(part.keys);
       if(last)for(const k in last)if(last[k]!==undefined&&part.keys[k]===undefined)(part.delta.unset??=[]).push(k);
       return part.delta
     });
     if(!base)packet.hands=hands;
     else if(updates.some(p=>Object.keys(p).length))packet.handUpdates=updates
   }
   if(enemies)contacts(enemies,keys,packet,full);
   if(!full){
     const fields=Object.keys(packet);
     if(!fields.length||silence<repeat&&fields.every(k=>timers.has(k)))return
   }
   keys.actors={a:actorState(g.p),b:actorState(g.peer)};
   if(!full)for(const k of ['a','b'])if(packet[k])packet[k]=actorPatch(packet[k],keys.actors[k],previous.actors[k]);
   Object.assign(keys,{ack,held,actionId,warp});
   for(const k of ['ack','held','actionId','warp'])if(full||!isDirect()||keys[k]!==previous[k])packet[k]=keys[k];
   packet.time=keys.time=g.t;
   // The packet timestamp drives continuously running clocks. Explicit
   // values anchor the first frame, midnight, pauses and practice restarts.
   if(isDirect()&&!full)for(const k of clocks)if(k in sections){
     const expected=Number(previous[k])+(g.t-previous.time)*(k==='minute'?2:1);
     if(Math.abs(expected-sections[k])<1e-8)delete packet[k];
     else packet[k]=sections[k]
   }
   packet.seq=sequence+1;
   if(send('frame',packet)===false)return;
   previous=keys;scene=g.run?.c;sequence++;silence=0;
   if(full)age=0
 }
 function applyFlags(flags){
   // A sparse flag list replaces the previous list. Returning goods to
   // an emptied container can remove its last bit.
   const next=new Map(flags);
   for(const i of g.w.flags)if(!next.has(i)&&flagBits(g.w.objects[i]))next.set(i,0);
   for(const [i,bits] of next){
     const o=g.w.objects[i];if(!o)continue;
     o.taken=bits&1;o.used=bits&2;o.open=bits&4;o.searched=bits&8;
     if(bits&16&&!o.gone&&World.gatherable(o.kind)){o.gone=true;g.rev++;g.view.invalidate()}
   }
 }
 const royalContact=f=>f.cue==='royalImpact'||f.skill==='goldSlam'&&f.cue==='royalRing';
 function playEffects(m,c){
   const attack=c.hands[1].attackSound;
   if(attack&&attack.at!==g.run.c.hands[1].attackSound?.at)Sound.play(attack.sound);
   if(m.b.hurt>(sync?.b.hurt??g.p.hurt)+.2)Sound.play('hurt');
   const contact=c.hands[1].impact;
   if(contact&&contact.at!==g.run.c.hands[1].impact?.at){
     Sound.play(contact.sound);
     if(contact.dead)Sound.play('killHit')
   }
   for(const f of c.fx){
     if(poses&&royalContact(f))continue;
     if(!f.cue||Math.hypot(f.x-m.b.x,f.z-m.b.z)>=12)continue;
     if(!g.run.c.fx.some(prev=>prev.source===f.source&&prev.at===f.at&&prev.cue===f.cue))Sound.play(f.cue)
   }
   for(const eye of c.enemies){
     if(!Combat.isBoss(eye.kind)||eye.hp<=0||!Combat.eyeInView(eye,m.b,g.sight()))continue;
     const prev=g.run.c.enemies.find(e=>e.id===eye.id);
     if(eye.charge && eye.charge.skill!==prev?.charge?.skill)
       Sound.play({coronation:'royalCrown',overload:'overload',overheat:'pressureDump',
         slam:'hydraulic',hook:'ratchet',nova:'frostDraw',iceRing:'frostDraw'}[eye.charge.skill]||'alarm');
     if(eye.attack>(prev?.attack||0) && eye.lastSkill!=='overload'){
       // The sweep and dash already carry positional cues on the effect.
       const skill=eye.lastSkill;
       if(skill==='reinforce'||skill==='goldDrive'&&!eye.rush)continue;
       const sound=eye.kind==='goldLord'?(skill==='goldSweep'&&eye.lastReverse?'royalHook':Combat.royalSounds[skill]):eye.kind==='warden'?
         {hook:'winch',slam:'pressHit',crate:'heavyHit',steam:'heavyHit'}[skill]:
         skill==='barrage'?'zap':'iceCrack';
       if(sound)Sound.play(sound)
     }
   }
 }
 // Work starts once. Local render ticks animate every stroke, even between
 // idle heartbeats. Never mutate a baseline or predict a successful edit.
 function receiveHand(hand,time){
   const a=hand?.job,old=g.remoteHand?.job;
   if(!a||!(a.duration>0)||!Number.isFinite(a.started)){
     g.remoteHand=hand||null;return
   }
   const job={...a};
   const same=old&&old.started===a.started&&old.mode===a.mode;
   const progress=same?old.progress:Math.max(0,(time-a.started)/a.duration);
   Game.workPose(job,a.hit?Math.max(a.impact,progress):Math.min(a.impact,progress));
   g.remoteHand={...hand,job}
 }
 function receiveFrame(packet){
   // Never apply a partial update to a different baseline. An ordered stream
   // normally has no gaps, but the next full snapshot also repairs a missed send.
   if(!Number.isSafeInteger(packet.seq)||packet.seq<1||sync&&packet.seq<=sync.seq)return;
   if(!packet.full&&(!sync||packet.seq!==sync.seq+1)){
     g.trace?.count('missingBaseline');
     if(isDirect()&&localTime>=requestAt){requestAt=localTime+.5;send('resync')}
     return
   }
   const m=packet.full?packet:{...sync,...packet};
   m.sentAt=packet.time;
   if(isDirect()&&!packet.full)for(const k of clocks)if(!(k in packet)&&k in sync){
     m[k]=sync[k]+(packet.time-sync.sentAt)*(k==='minute'?2:1)
   }
   if(!packet.full)for(const k of ['a','b'])if(packet[k])m[k]=applyActor(sync[k],packet[k]);
   if(packet.handUpdates){
     if(!sync?.hands||!Array.isArray(packet.handUpdates)||packet.handUpdates.length!==2)return;
     m.hands=sync.hands.map((h,i)=>applyActor(h,packet.handUpdates[i]))
   }
   if(!!g.run!==!!m.run||!m.a||!m.b)return;
   if(g.run)g.hostPet=Pets.known(m.hostPet)?m.hostPet:null;
   const follow=sync&&packet.seq===sync.seq+1&&(!g.run||!!m.run.below===g.run.below);
   // A new home frame also releases guests when the host skips the return.
   if(!m.run&&g.crossing?.returning)g.crossing.finish();
   if(m.run){
     if(!Array.isArray(m.enemies)||!m.hands?.[1])return;
     if(packet.order){
       if(!Array.isArray(packet.order)||packet.full||packet.enemies)return;
       const next=[];
       for(const slot of packet.order){
         const e=Number.isInteger(slot)?m.enemies[slot]:slot;
         if(!e||typeof e!=='object')return;
         next.push(e)
       }
       m.enemies=next;
       delete m.order
     }
     if(packet.updates){
       m.enemies=m.enemies.slice();
       for(const [i,enemy,replace] of packet.updates){
         if(!Number.isInteger(i)||i<0||i>=m.enemies.length||!enemy)return;
         m.enemies[i]=replace?enemy:applyActor(m.enemies[i],enemy)
       }
     }
     // Older hosts may still include the throne's initial twenty stacks.
     // Remove them on a copy so delta baselines remain immutable.
     const cursed=m.enemies.findIndex(e=>e.kind==='goldLord'&&e.goldCurse!=null);
     if(cursed>=0){
       m.enemies=m.enemies.slice();
       m.enemies[cursed]={...m.enemies[cursed]};
       delete m.enemies[cursed].goldCurse
     }
     if(!!m.run.below!==g.run.below){
       if(m.run.below&&!g.w.map.basement)return;
       const boarding=!m.run.below&&m.run.exiting;
       g.changeFloor(!!m.run.below,boarding?[m.a.x,m.a.z]:undefined);
     }
     const c={...m.combat,clock:m.clock,hands:m.hands,enemies:m.enemies,shots:m.shots,fx:m.fx};
     if(c.grove)Seven.sync(c,g.w);
     g.weapon=c.weapon2;g.peerWeapon=c.weapon;
     if(packet.flags)applyFlags(packet.flags);
     playEffects(m,c);
     // Keep the mutable position layer separate from buffered snapshots.
     // A sparse update only needs new display objects for changed slots.
     c.enemies=packet.enemies||packet.order?m.enemies.map(e=>({...e})):g.run.c.enemies;
     if(packet.updates&&!packet.enemies&&!packet.order){
       c.enemies=c.enemies.slice();
       for(const [i] of packet.updates)c.enemies[i]={...m.enemies[i]}
     }
     Object.assign(g.run,packet.run,{c,drops:m.drops,seconds:m.seconds});
     const hasPack=packet.pack&&Inventory.valid(packet.pack);
     if(hasPack){g.bindNewMounts(g.run.pack,packet.pack);g.run.pack=packet.pack}
     if(packet.supplies||hasPack)applySupplies(m.supplies);
     if(hasPack)syncPack(packet.packAck);
     else if(packet.supplies)g.dirty()
   }else{
     if(m.practice)m.practice={...m.practice,enemies:[],clock:m.clock,shots:m.shots,fx:m.fx,hands:m.hands};
     const sound=m.practice?.hands?.[1]?.attackSound;
     if(sound&&sound.at!==g.practice?.hands?.[1]?.attackSound?.at)Sound.play(sound.sound);
     g.practice=m.practice||null;
     if(g.s!==g.own)grow(m.day,m.minute,packet.plants)
   }
   if(g.s!==g.own){g.s.day=m.day;g.s.minute=m.minute}
   if(packet.full||packet.hand)receiveHand(m.hand,m.time);
   if(packet.worn){
     g.remoteGear=Object.fromEntries(Object.entries(m.worn).filter(([slot,k])=>Inventory.gearSlot(k)===slot));
     if(m.worn.frostPupil===true)g.remoteGear.frostPupil=true;
     if(m.worn.mounts){
       const {main,off,sling,active}=m.worn.mounts;
       const valid=k=>World.weapons.includes(k)?k:undefined;
       g.remoteGear.mounts={main:valid(main),off:valid(off),sling:valid(sling),
         active:active==='waist'||active==='sling'?active:undefined,
         offhand:active==='waist'&&main?valid(off):undefined}
     }
     if(Object.hasOwn(Inventory.packs,m.worn.back))g.remoteGear.back=m.worn.back
   }
   if(!follow||m.warp!==sync.warp||!!(m.b.hp>0)!==!!(sync.b.hp>0)){
     resetMotion()
   }
   const prev=frames.at(-1);
   if(prev&&m.time<=prev.time){
     // A paused world may publish edits on the same tick.
     renderTime=prev.time;
     m.time=prev.time+Math.min(.10,localTime-receivedAt)
   }else if(!prev||m.time-prev.time>.6){
     frames.length=0;
     drift=0;
     renderTime=m.time-timing().base
   }else{
     // Measure excess delivery delay, excluding gaps due to idle throttling.
     // Keep the buffer after a stall so another burst won't stop the actor.
     const pace=timing(),span=m.time-prev.time,late=localTime-receivedAt-span;
     const active=prev.a.moving||prev.a.dash||prev.a.lift||prev.a.attack;
     // Idle clock packets can be 200 ms apart. Only an active stride or
     // attack needs extra samples to cover a long host frame.
     if(!active&&span>.12&&late<.04)renderTime=Math.max(renderTime,m.time-buffer);
     const slow=active&&span>pace.base*.9;
     if(slow||late>.012)
       buffer=Math.min(pace.max,Math.max(buffer,pace.base+late,slow?span+pace.interval:0))
   }
   frames.push(m);
   if(frames.length>14)frames.shift();
   receivedAt=localTime;sync=m;
   poses?.receive(m)
 }
 // The display clock follows host simulation time, never packet arrival
 // order or wall-clock timestamps. A burst provides future samples instead
 // of overwriting the pose we are already drawing.
 function sample(dt){
   const latest=frames.at(-1),pace=timing();
   if(g.trace?.active){
     g.trace.maximum('bufferMs',buffer*1000);
     g.trace.maximum('snapshotAgeMs',(localTime-receivedAt)*1000);
     if(renderTime>=latest.time&&(latest.a.moving||latest.a.dash||latest.a.attack||
       latest.enemies?.some(e=>e.moving||e.attack||e.charge)))g.trace.count('emptyBufferTicks')
   }
   const lag=latest.time+Math.min(.10,localTime-receivedAt)-renderTime;
   buffer=Math.max(pace.base,buffer-dt*pace.decay);
   // Follow sustained drift, not the alternating arrival times of early
   // and late packets. The filter has the same response at any frame rate.
   drift+=(lag-buffer-drift)*(1-Math.exp(-dt*9));
   const rate=Math.abs(drift)<=pace.deadband+1e-8?1:1+Math.max(-.10,Math.min(.25,drift*pace.gain));
   renderTime=Math.min(latest.time,renderTime+dt*rate);
   if(latest.time-renderTime>.38)renderTime=latest.time-.15;
   while(frames.length>1&&frames[1].time<=renderTime+1e-8)frames.shift();
   const from=frames[0],to=frames[1]||from;
   const t=to===from?1:Math.max(0,(renderTime-from.time)/(to.time-from.time));
   return {from,to,t}
 }
 // Most IDs stay in their slots. A single death can shift a whole wave:
 // index a shifted snapshot once rather than scanning it once per enemy.
 const enemyIds=new WeakMap();
 function enemyAt(list,i,id){
   if(list[i]?.id===id)return list[i];
   let index=enemyIds.get(list);
   if(!index){
     index=new Map();
     for(const e of list)index.set(e.id,e);
     enemyIds.set(list,index)
   }
   return index.get(id)
 }
 // Blend positions on separate display objects. AI, hit points, deaths
 // and new spawns always come from the latest authoritative snapshot.
 function interpolateEnemies(view){
   if(!g.run)return;
   const {from,to,t}=view,clock=from.clock+(to.clock-from.clock)*t;
   const original=sync.enemies,display=g.run.c.enemies;
   for(let i=0;i<display.length;i++){
     const pose=display[i],latest=original[i];
     const a=enemyAt(from.enemies,i,pose.id),b=enemyAt(to.enemies,i,pose.id);
     if(!a||!b||a.kind!==b.kind||a.kind!==pose.kind||Math.hypot(a.x-b.x,a.z-b.z)>1.5){
       pose.x=latest.x;pose.z=latest.z;pose.stride=latest.stride;
       continue
     }
     pose.x=a.x+(b.x-a.x)*t;pose.z=a.z+(b.z-a.z)*t;
     if(Number.isFinite(a.stride)&&Number.isFinite(b.stride))pose.stride=a.stride+(b.stride-a.stride)*t;
     if(poses&&t<1&&(a!==b||a!==latest)){
       // Touchdown can fall between two snapshots. End the descent and
       // all three held echoes on the same frame as the impact wave.
       let phase=t;
       if(a.kind==='goldLord'&&a.rush&&!b.rush){
         const impact=to.fx?.find(f=>f.skill==='goldSlam'&&f.source===a.id);
         if(impact&&impact.at>from.clock)phase=(clock-from.clock)/(impact.at-from.clock)
       }
       const rig=phase>=1?{...b}:poses.enemy(pose,a,b,phase,clock);
       if(rig!==pose)(view.enemies??=display.slice())[i]=rig
     }
   }
 }
 // Acknowledgements refer to consumed command time. Discard complete
 // slices and trim a partially consumed slice without pressing its keys again.
 function reconcile(){
   if(processed===sync)return null;
   const base=sync.b,last=projected;
   processed=sync;projected={...base};
   while(history.length){
     const first=history[0];
     if(first.id>sync.ack)break;
     if(first.id===sync.ack&&first.start+first.dt>sync.held+1e-7){
       const cut=sync.held-first.start;
       if(cut>1e-7){
         first.start+=cut;first.dt-=cut;
         first.input={...first.input,jump:false,dash:false,tap:false,altTap:false,cancelAttack:false}
       }
       break
     }
     history.shift()
   }
   for(const step of history)g.predictStep(projected,step.input,step.dt);
   const dx=g.p.x-projected.x,dz=g.p.z-projected.z;
   if(last)g.trace?.maximum('correctionMilliTiles',Math.hypot(dx,dz)*1000);
   const ease=last&&base.hp>0&&g.p.y===projected.y&&Math.hypot(dx,dz)<1.5;
   offsetX=ease?dx:0;offsetZ=ease?dz:0;
   return history.slice()
 }
 function predict(dt,input){
   const base=sync.b;
   if(base.hp>0&&localTime-receivedAt<predictionLimit&&span<.6&&history.length<300){
     const active=!!(input.x||input.z||input.dash||input.jump||projected.dash||projected.lift||
       projected.vy||projected.skateX||projected.skateZ||projected.jumpBuffer||projected.dashBuffer);
     record(input,dt,active);
     g.predictStep(projected,input,dt)
   }else if(base.hp>0&&(input.x||input.z))g.trace?.count('predictionStoppedTicks');
   const error=Math.hypot(offsetX,offsetZ);
   const decay=error<.0001?0:Math.max(Math.exp(-dt*16),1-dt*3/error);
   offsetX*=decay;offsetZ*=decay;
   const {x,z,y,lift,vy,dx,dz,leanX,leanZ,moving,dash,dashX,dashZ,running}=projected;
   return {...base,x:x+offsetX,z:z+offsetZ,y,lift,vy,dx,dz,leanX,leanZ,moving,dash,dashX,dashZ,running}
 }
 function peerPose({from,to,t}){
   const a=from.a,b=to.a;
   if(a===b||Math.hypot(a.x-b.x,a.z-b.z)>1.5)return {...sync.a,...position(b)};
   // The first roll snapshot already includes part of the roll. Recover
   // its start from the remaining duration instead of freezing that pose
   // for a whole packet interval (potentially 200 ms after standing idle).
   const span=to.time-from.time,newRoll=b.dash>a.dash+.1;
   const remaining=b.dash+span*(1-t);
   const rolling=newRoll&&remaining<=Game.rollTime+1e-8;
   const dash=rolling?Math.min(Game.rollTime,remaining):
     newRoll||!b.dash?Math.max(0,a.dash-span*t):a.dash+(b.dash-a.dash)*t;
   const move=newRoll&&!a.moving&&!a.dash&&b.dash<Game.rollTime?
     Math.max(0,1-span*(1-t)/(Game.rollTime-b.dash)):t;
   const x=a.x+(b.x-a.x)*move,z=a.z+(b.z-a.z)*move;
   let y=a.y+(b.y-a.y)*t,lift=a.lift+(b.lift-a.lift)*t;
   if(g.w.home){
     const {floor,surface}=g.w;
     y=a.y===b.y?a.y:floor(x,z,Math.max(a.y,b.y)-1)??b.y;
     if(a.lift||b.lift){
       const lo=surface(a.x,a.z,a.y)+a.lift,hi=surface(b.x,b.z,b.y)+b.lift;
       lift=Math.max(0,lo+(hi-lo)*t-surface(x,z,y))
     }
   }
   const {dashX,dashZ}=rolling?b:a;
   const pose={...sync.a,x,z,y,lift,moving:a.moving||b.moving,dash,dashX,dashZ};
   for(const k of ['dx','dz','leanX','leanZ'])pose[k]=a[k]+(b[k]-a[k])*t;
   return pose
 }
 function position({x,z,y,lift,dx,dz,leanX,leanZ,moving,dash,dashX,dashZ}){
   return {x,z,y,lift,dx,dz,leanX,leanZ,moving,dash,dashX,dashZ}
 }
 function interpolate(dt,input){
   const replay=reconcile(),view=sample(dt);
   interpolateEnemies(view);
   for(const [p,q] of [[g.p,predict(dt,input)],[g.peer,peerPose(view)]]){
     if(p===g.p){
       if(q.vy>0&&!p.lift&&!p.vy)Sound.play('jump');
       if(!q.lift&&p.vy<-3)Sound.play('land')
     }
     if(q.dash>0&&(!p.dash||q.dash>p.dash+.1))Sound.play('roll');
     if(p.dash>0&&!q.dash&&!q.lift)Sound.play('rollLand');
     if(!q.gesture)delete p.gesture;
     if(!q.itemUse&&(p!==g.p||g.run))delete p.itemUse;
     if(!q.poisonTicks){delete p.poisonTicks;delete p.poisonNext}
     Object.assign(p,q);
     if(p===g.p&&input.look&&!input.attack&&!input.altAttack&&p.hp>0){p.dx=input.look.x;p.dz=input.look.z}
   }
   // Play each fist or landing on the first displayed frame of its wave.
   const lastFX=g.coopView?.fx;
   poses?.tick(dt,input,nextId,renderTime,view,replay);
   if(g.run&&poses&&g.coopView)for(const f of g.coopView.fx){
     if(!royalContact(f)||Math.hypot(f.x-g.p.x,f.z-g.p.z)>=12)continue;
     if(!lastFX?.some(prev=>prev.source===f.source&&prev.at===f.at&&prev.echo===f.echo))Sound.play(f.cue)
   }
 }
 function tick(dt,input,backlogged){
   if(g.guest){
     Object.assign(input,direction(input.x||0,input.z||0));
     // On a visit, repairs use the guest's own inventory. In a raid the
     // host supplies the authoritative action for both players.
     if(!g.run&&g.p.itemUse?.slot)input.repairing=true;
     if(input.repairing||sync?.b?.itemUse){
       buttons={};
       g.limitUseInput(input)
     }
     if(sync)interpolate(dt,input);
     const job=g.remoteHand?.job;
     if(job?.duration>0)Game.workPose(job,Math.min(job.hit?1:job.impact,job.progress+dt/job.duration));
     latch(input)
   }else if(g.t-lastInput>.55&&(remote||g.remote?.x||g.remote?.z||g.remote?.attack||g.remote?.altAttack)){
     interrupt()
   }
   const {interval}=timing();
   elapsed+=dt;silence+=dt;age+=dt;
   // Keep only live state while a POST waits in the queue. Never discard
   // an already queued delta or skip an ordered game action.
   if(g.guest){
     if(!backlogged&&(elapsed>=interval||urgent(input))){
       elapsed=elapsed>=interval?elapsed%interval:0;
       sendInput(input)
     }
     localTime+=dt;
     return
   }
   // Publish action boundaries promptly so a finished dose cannot swallow
   // the guest's first attack or roll while waiting for the next snapshot.
   const useChanged=!!g.peer?.itemUse!==!!previous?.actors.b.itemUse;
   const packChanged=g.run&&packAck()!==(previous?.packAck??0);
   if(backlogged||elapsed<interval&&!useChanged&&!packChanged)return;
   elapsed%=interval;
   if(g.coop){
     if(!g.run&&rev!==g.rev)sendIsland();
     sendFrame()
   }
 }
 return {tick,reset,recall,resync,loadoutSent,receiveInput,receiveFrame,sendIsland,receiveIsland,hiddenGear,receiveVisibility}
};

// Both simulations need the same amount of elapsed time. Dropping the part
// above 50 ms on a slow host eventually overflows its movement queue. Limit
// each physics step, and bound catch-up after a suspended browser tab.
window.CoopSync.advance=(g,network,elapsed,input)=>{
 const dt=Math.min(.15,elapsed),steps=Math.ceil(dt/.05),step=dt/steps;
 for(let i=0;i<steps;i++){
   if(i)input={...input,tap:false,altTap:false,jump:false,dash:false,cancelAttack:false};
   // Predict every slice, but publish only once per rendered frame. The
   // host's snapshot includes the input it just consumed.
   if(g.guest)network(step,input,i+1<steps);
   g.tick(step,input);
   if(g.crossing?.active||g.reconnect||!g.peer)break
 }
 if(!g.guest)network(dt,input)
};
