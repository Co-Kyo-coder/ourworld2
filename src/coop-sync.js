// Replicated co-op state. Room membership, inventory actions and other
// ordered events stay in Coop. Only the host advances the simulation.
'use strict';
window.CoopSync=(g,{send,snapshotSupplies,applySupplies})=>{
 const interval=.055,repeat=.2,keyframeInterval=2;
 const timers=new Set(['minute','plants','clock','seconds']);
 const poses=window.CoopPoses?.(g);
 let elapsed=0,silence=0,lastInput=0,lastControls='',buttons={},sent=null;
 let sequence=0,previous=null,scene,age=0,sync=null,islandKeys=null,rev=0;
 let localTime=0,receivedAt=0,projected=null,processed=null,offsetX=0,offsetZ=0;
 let nextId=1,span=0,latest=0,actionId=0,ack=0,held=0,warp=0,remote=null,waiting=false;
 const history=[],moves=[],pending=[],predictionLimit=.45;
 const frames=[];
 let renderTime=0,buffer=.10,unusedTime=0;
 function resetMotion(){
   projected=processed=sent=null;
   history.length=moves.length=frames.length=0;
   offsetX=offsetZ=span=renderTime=0;
   buffer=.10;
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
 const sentJobs=new WeakSet();
 function sendIsland(){
   const {own}=g,{edits,finishes,shapes,level,plots,day,minute,friends,drops,displays}=own;
   const objects=own.objects.map(o=>o.kind==='warehouse'?{kind:o.kind,x:o.x,z:o.z,y:o.y,turn:o.turn,built:true}:o);
   const residents=[...friends.map(f=>f.id),World.herbalist,own.queue[0]];
   const characters=Object.fromEntries(residents.filter(id=>own.characters[id]).map(id=>[id,{name:own.characters[id].name}]));
   const {keys,delta}=changes({level,objects,edits,finishes,shapes,plots,drops,displays,characters,
     crafting:World.craftHeads(own),smithyLit:World.knows(own,'furnace'),
     friends:friends.map(({id,job,stall})=>({id,job,stall}))},islandKeys);
   rev=g.rev;
   if(!Object.keys(delta).length)return;
   // Send each new visit once alongside the corresponding field changes.
   // Watered soil alone cannot distinguish rain, the player and a farmer.
   const visits=delta.plots?[...g.fieldJobs.values()].filter(a=>!sentJobs.has(a)):[];
   if(islandKeys&&visits.length)delta.visits=visits.map(a=>[a.id,a.sow,a.water]);
   if(send('island',{...delta,day,minute,full:!islandKeys})!==false){
     islandKeys=keys;
     for(const a of visits)sentJobs.add(a)
   }
 }
 function receiveIsland(m){
   if(g.run||!m.full&&g.s===g.own)return;
   const {level,objects,edits,finishes,shapes,plots,day,minute,friends,drops,displays,characters,crafting}=
     m.full?m:{...g.s,...m};
   if(!Number.isInteger(level)||level<0||level>=World.islandLevels.length)return;
   if(!Array.isArray(objects)||!Array.isArray(friends)||!edits||!plots)return;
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
   g.s=Object.assign(m.full?{}:g.s,{level,objects,edits,finishes,shapes,plots,day,minute,friends,characters,crafting,learned,
     drops:Array.isArray(drops)?drops:[],displays:Array.isArray(displays)?displays:[]});
   // Recompute paths only when the layout changes, keeping residents in place.
   if(m.objects||m.edits||m.shapes||m.level!==undefined)g.w=World.home(g.s);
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
   if(input.tap)buttons.tap=true;
   if(input.aim)buttons.aim=input.aim
 }
 function sendInput(input){
   const data={scene:g.w.map?.id||'home',x:input.x||0,z:input.z||0,look:input.look||null,
     attack:!!input.attack,hidden:hiddenGear(),...buttons};
   if(input.repairing)data.repairing=true;
   const key=JSON.stringify(data);
   // Even steady movement carries new, unconsumed simulation time.
   if(!moves.length&&key===lastControls&&silence<repeat&&!buttons.jump&&!buttons.dash&&!buttons.tap)return;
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
   return buttons.jump||buttons.dash||buttons.tap||!!input.attack!==!!sent?.attack||!!input.repairing!==!!sent?.repairing||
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
 // waiting. Spread it over later ticks, preserving one packet of headroom.
 // Vital timers never receive additional time, even while catching up.
 g.drivePeer=(dt,walk)=>{
   if(!remote||remote!==g.remote)return false;
   if(g.peer.hp<=0){interrupt();return false}
   // Combat reads the newest button state once per tick. It can already
   // have started a swing while earlier movement is still being consumed.
   actionId=latest;
   const extra=unusedTime>0?Math.min(unusedTime,dt*.2,Math.max(0,queuedTime()-.085)):0;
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
     if(waiting)unusedTime=Math.min(.40,unusedTime+dt);
     walk({...remote,x:0,z:0},dt,waiting,dt*clock)
   }
   return true
 };
 function receiveInput(m){
   if(m.scene&&m.scene!==(g.w.map?.id||'home'))return;
   if(g.peer.hp<=0)return;
   if(remote&&g.remote!==remote)resetPeer();
   const control={...direction(m.x||0,m.z||0),look:m.look?direction(m.look.x,m.look.z):null,
     cancelAttack:!!(m.cancelAttack||!m.tap&&!m.attack&&g.remote?.cancelAttack),
     tap:!!(m.tap||!m.cancelAttack&&g.remote?.tap),attack:!!m.attack,dash:!!(m.dash||g.remote?.dash),jump:!!(m.jump||g.remote?.jump),
     aim:m.aim?{x:cap(m.aim.x,(g.w.map?.w||0)+64),z:cap(m.aim.z,(g.w.map?.h||0)+64)}:g.remote?.tap?g.remote.aim:null}
   if(!g.run&&m.repairing===true)control.repairing=true;
   if(g.peer.itemUse||control.repairing)g.limitUseInput(control);
   if(m.id!=null){
     if(!queueMotion(m,control))return;
     remote=control
   }else if(latest)return;
   receiveVisibility(m.hidden);
   lastInput=g.t;g.remote=control
 }

 // Stationary stats and gear make up most of a walking actor. Keep a
 // shallow copy for scalar changes, replacing nested records atomically.
 function actorPatch(actor,base){
   const patch={};
   for(const k in actor)if(typeof actor[k]==='object'||actor[k]!==base[k])patch[k]=actor[k];
   for(const k in base)if(base[k]!==undefined&&actor[k]===undefined)(patch.unset??=[]).push(k);
   return patch
 }
 function applyActor(base,patch){
   const actor={...base,...patch};
   if(Array.isArray(patch.unset))for(const k of patch.unset)delete actor[k];
   delete actor.unset;
   return actor
 }

 const flagBits=o=>(o.taken?1:0)|(o.used?2:0)|(o.open?4:0)|(o.searched?8:0)|(o.gone?16:0)|(o.rareCache?32:0);
 // Each section is replaced atomically. Separate the two running clocks
 // from infrequent changes such as loot, loadout and mission progress.
 function snapshot(){
   const {own,peer,coop}=g;
   const frame={a:g.p,b:peer,hand:g.hand(),worn:g.playerGear(),day:own.day,minute:own.minute};
   if(!g.run)return {...frame,practice:g.practice||null,plants:Object.values(own.plots).map(p=>p.age)};
   const {c,pack,drops,seconds,...run}=g.run;
   const {clock,hands,enemies,shots,fx,...combat}=c;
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
     hands:hands.map((h,i)=>{
       const {combo,swing,kick,charge,impact,received,attackSound,tassel,tasselUntil,cycle}=h;
       const pose={combo,swing,kick,charge,impact,received,attackSound,tassel,tasselUntil,cycle};
       if(i===1)Object.assign(pose,{cooldown:Math.max(0,h.cooldown),lastSwing:h.lastSwing,
         saved:h.saved,down:h.down,equippedId:h.equippedId,buffered:h.buffered,watchUntil:h.watchUntil});
       return pose
     })}
 }
 function sendFrame(){
   if(remote&&g.remote!==remote)resetPeer();
   const full=!previous||scene!==g.run?.c||age>=keyframeInterval||previous.warp!==warp;
   const {enemies,...sections}=snapshot();
   const {keys,delta:packet}=changes(sections,full?null:previous);
   if(full)packet.full=true;
   if(enemies){
     keys.enemies=enemies.map(e=>JSON.stringify(e));
     if(full||enemies.length!==previous.enemies.length)packet.enemies=enemies;
     else{
       // Replace whole slots, including when a contact leaves the visible area.
       const updates=[];
       for(let i=0;i<enemies.length;i++)if(keys.enemies[i]!==previous.enemies[i])updates.push([i,enemies[i]]);
       if(updates.length)packet.updates=updates
     }
   }
   if(!full){
     const fields=Object.keys(packet);
     if(!fields.length||silence<repeat&&fields.every(k=>timers.has(k)))return
   }
   keys.actors={a:{...g.p},b:{...g.peer}};
   if(!full)for(const k of ['a','b'])if(packet[k])packet[k]=actorPatch(packet[k],previous.actors[k]);
   keys.warp=warp;
   packet.ack=ack;packet.held=held;packet.actionId=actionId;packet.time=g.t;packet.warp=warp;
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
     o.taken=bits&1;o.used=bits&2;o.open=bits&4;o.searched=bits&8;o.rareCache=!!(bits&32);
     if(bits&16&&!o.gone&&World.gatherable(o.kind)){o.gone=true;g.rev++;g.view.invalidate()}
   }
 }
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
     if(!f.cue||Math.hypot(f.x-m.b.x,f.z-m.b.z)>=12)continue;
     if(!g.run.c.fx.some(prev=>prev.source===f.source&&prev.at===f.at&&prev.cue===f.cue))Sound.play(f.cue)
   }
   if(m.run.below||c.goldrealm){
     const eye=Combat.frostEye(c),prev=Combat.frostEye(g.run.c);
     if(eye && Combat.eyeInView(eye,m.b,g.sight())){
       if(eye.charge && eye.charge.skill!==prev?.charge?.skill)
         Sound.play(eye.charge.skill==='coronation'?'royalCrown':eye.enraged&&!prev?.enraged?'overload':'alarm');
       if(eye.attack>(prev?.attack||0) && eye.lastSkill!=='overload'){
         // The sweep and dash already carry positional cues on the effect.
         const skill=eye.lastSkill;
         const sound=eye.kind==='goldLord'?Combat.royalSounds[skill]:eye.kind==='warden'?
           {hook:'piston',slam:'heavyHit',crate:'heavyHit',steam:'heavyHit'}[skill]:
           skill==='barrage'?'zap':'iceCrack';
         if(sound)Sound.play(sound)
       }
     }
   }
 }
 function receiveFrame(packet){
   // Never apply a partial update to a different baseline. An ordered stream
   // normally has no gaps, but the next full snapshot also repairs a missed send.
   if(!Number.isSafeInteger(packet.seq)||packet.seq<1||sync&&packet.seq<=sync.seq)return;
   if(!packet.full&&(!sync||packet.seq!==sync.seq+1))return;
   const m=packet.full?packet:{...sync,...packet};
   if(!packet.full)for(const k of ['a','b'])if(packet[k])m[k]=applyActor(sync[k],packet[k]);
   if(!!g.run!==!!m.run||!m.a||!m.b)return;
   const follow=sync&&packet.seq===sync.seq+1&&(!g.run||!!m.run.below===g.run.below);
   // A new home frame also releases guests when the host skips the return.
   if(!m.run&&g.crossing?.returning)g.crossing.finish();
   if(m.run){
     if(!Array.isArray(m.enemies)||!m.hands?.[1])return;
     if(packet.updates){
       m.enemies=m.enemies.slice();
       for(const [i,enemy] of packet.updates){
         if(!Number.isInteger(i)||i<0||i>=m.enemies.length||!enemy)return;
         m.enemies[i]=enemy
       }
     }
     if(!!m.run.below!==g.run.below){
       if(m.run.below&&!g.w.map.basement)return;
       const boarding=!m.run.below&&m.run.exiting;
       g.changeFloor(!!m.run.below,boarding?[m.a.x,m.a.z]:undefined);
     }
     const c={...m.combat,clock:m.clock,hands:m.hands,enemies:m.enemies,shots:m.shots,fx:m.fx};
     g.weapon=c.weapon2;g.peerWeapon=c.weapon;
     if(packet.flags)applyFlags(packet.flags);
     playEffects(m,c);
     c.enemies=packet.enemies||packet.updates?m.enemies.map(e=>({...e})):g.run.c.enemies;
     Object.assign(g.run,packet.run,{c,drops:m.drops,seconds:m.seconds});
     if(packet.pack&&Inventory.valid(packet.pack))g.run.pack=packet.pack;
     if(packet.supplies||packet.pack)applySupplies(m.supplies)
   }else{
     const sound=m.practice?.hands?.[1]?.attackSound;
     if(sound&&sound.at!==g.practice?.hands?.[1]?.attackSound?.at)Sound.play(sound.sound);
     g.practice=m.practice||null;
     if(g.s!==g.own&&packet.plants)for(const [i,p] of Object.values(g.s.plots).entries())p.age=m.plants[i]??p.age
   }
   if(g.s!==g.own){g.s.day=m.day;g.s.minute=m.minute}
   g.remoteHand=m.hand||null;
   if(packet.worn){
     g.remoteGear=Object.fromEntries(Object.entries(m.worn).filter(([slot,k])=>Inventory.gearSlot(k)===slot));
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
     renderTime=m.time-.10
   }else{
     // Measure excess delivery delay, excluding gaps due to idle throttling.
     // Keep the buffer after a stall so another burst won't stop the actor.
     const late=localTime-receivedAt-(m.time-prev.time);
     if(late>.04)buffer=Math.min(.25,Math.max(buffer,.10+late))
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
   const latest=frames.at(-1);
   const lag=latest.time+Math.min(.10,localTime-receivedAt)-renderTime;
   buffer=Math.max(.10,buffer-dt*.012);
   // Ignore sub-frame noise around the normal two-packet delay.
   const rate=Math.abs(lag-buffer)<=.04+1e-8?1:1+Math.max(-.10,Math.min(.25,(lag-buffer)*2));
   renderTime=Math.min(latest.time,renderTime+dt*rate);
   if(latest.time-renderTime>.38)renderTime=latest.time-.15;
   while(frames.length>1&&frames[1].time<=renderTime+1e-8)frames.shift();
   const from=frames[0],to=frames[1]||from;
   const t=to===from?1:Math.max(0,(renderTime-from.time)/(to.time-from.time));
   return {from,to,t}
 }
 // Blend positions on separate display objects. AI, hit points, deaths
 // and new spawns always come from the latest authoritative snapshot.
 function interpolateEnemies({from,to,t}){
   if(!g.run)return;
   const original=sync.enemies,display=g.run.c.enemies;
   const index=(frame,i,id)=>{
     if(frame.enemies[i]?.id===id)return frame.enemies[i];
     return frame.enemies.find(e=>e.id===id)
   };
   for(let i=0;i<display.length;i++){
     const pose=display[i],latest=original[i];
     const a=index(from,i,pose.id),b=index(to,i,pose.id);
     if(!a||!b||a.kind!==b.kind||Math.hypot(a.x-b.x,a.z-b.z)>1.5){
       pose.x=latest.x;pose.z=latest.z;pose.stride=latest.stride;
       continue
     }
     pose.x=a.x+(b.x-a.x)*t;pose.z=a.z+(b.z-a.z)*t;
     if(Number.isFinite(a.stride)&&Number.isFinite(b.stride))pose.stride=a.stride+(b.stride-a.stride)*t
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
         first.input={...first.input,jump:false,dash:false,tap:false,cancelAttack:false}
       }
       break
     }
     history.shift()
   }
   for(const step of history)g.predictStep(projected,step.input,step.dt);
   const dx=g.p.x-projected.x,dz=g.p.z-projected.z;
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
   }
   const error=Math.hypot(offsetX,offsetZ);
   const decay=error<.0001?0:Math.max(Math.exp(-dt*16),1-dt*3/error);
   offsetX*=decay;offsetZ*=decay;
   const {x,z,y,lift,vy,dx,dz,leanX,leanZ,moving,dash,dashX,dashZ,running}=projected;
   return {...base,x:x+offsetX,z:z+offsetZ,y,lift,vy,dx,dz,leanX,leanZ,moving,dash,dashX,dashZ,running}
 }
 function peerPose({from,to,t}){
   const a=from.a,b=to.a;
   if(a===b||Math.hypot(a.x-b.x,a.z-b.z)>1.5)return {...sync.a,...position(b)};
   const x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
   let y=a.y+(b.y-a.y)*t,lift=a.lift+(b.lift-a.lift)*t;
   if(g.w.home){
     const {floor,surface}=g.w;
     y=a.y===b.y?a.y:floor(x,z,Math.max(a.y,b.y)-1)??b.y;
     if(a.lift||b.lift){
       const lo=surface(a.x,a.z,a.y)+a.lift,hi=surface(b.x,b.z,b.y)+b.lift;
       lift=Math.max(0,lo+(hi-lo)*t-surface(x,z,y))
     }
   }
   const pose={...sync.a,x,z,y,lift,moving:a.moving||b.moving,
     dash:b.dash>a.dash+.1?b.dash:a.dash+(b.dash-a.dash)*t};
   for(const k of ['dx','dz','leanX','leanZ'])pose[k]=a[k]+(b[k]-a[k])*t;
   return pose
 }
 function position({x,z,y,lift,dx,dz,leanX,leanZ,moving,dash}){
   return {x,z,y,lift,dx,dz,leanX,leanZ,moving,dash}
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
     if(p===g.p&&input.look&&!input.attack&&p.hp>0){p.dx=input.look.x;p.dz=input.look.z}
   }
   poses?.tick(dt,input,nextId,renderTime,view,replay)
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
     latch(input)
   }else if(g.t-lastInput>.55&&(remote||g.remote?.x||g.remote?.z||g.remote?.attack)){
     interrupt()
   }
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
   if(backlogged||elapsed<interval&&!useChanged)return;
   elapsed%=interval;
   if(g.coop){
     if(!g.run&&rev!==g.rev)sendIsland();
     sendFrame()
   }
 }
 return {tick,reset,recall,receiveInput,receiveFrame,sendIsland,receiveIsland,hiddenGear,receiveVisibility}
};
