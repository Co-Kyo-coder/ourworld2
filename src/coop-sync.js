// Replicated co-op state. Room membership, inventory actions and other
// ordered events stay in Coop. Only the host advances the simulation.
'use strict';
window.CoopSync=(g,{send,snapshotSupplies,applySupplies})=>{
 const interval=.055,repeat=.2,keyframeInterval=2;
 const timers=new Set(['minute','plants','clock','seconds']);
 let elapsed=0,silence=0,lastInput=0,lastControls='',buttons={};
 let sequence=0,previous=null,scene,age=0,sync=null,islandKeys=null,rev=0;
 function reset(){
   previous=sync=islandKeys=scene=null;
   lastControls='';buttons={};elapsed=silence=0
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
 function sendIsland(){
   const {own}=g,{edits,level,plots,day,minute,friends,drops,displays}=own;
   const objects=own.objects.map(o=>o.kind==='warehouse'?{kind:o.kind,x:o.x,z:o.z,y:o.y,built:true}:o);
   const residents=[...friends.map(f=>f.id),World.herbalist,own.queue[0]];
   const characters=Object.fromEntries(residents.filter(id=>own.characters[id]).map(id=>[id,{name:own.characters[id].name}]));
   const {keys,delta}=changes({level,objects,edits,plots,drops,displays,characters,
     crafting:World.craftHeads(own),smithyLit:World.knows(own,'furnace'),
     friends:friends.map(({id,job,stall})=>({id,job,stall}))},islandKeys);
   rev=g.rev;
   if(!Object.keys(delta).length)return;
   if(send('island',{...delta,day,minute,full:!islandKeys})!==false)islandKeys=keys
 }
 function receiveIsland(m){
   if(g.run||!m.full&&g.s===g.own)return;
   const {level,objects,edits,plots,day,minute,friends,drops,displays,characters,crafting}=
     m.full?m:{...g.s,...m};
   if(!Array.isArray(objects)||!Array.isArray(friends)||!edits||!plots)return;
   const lit=m.smithyLit??(!m.full&&World.knows(g.s,'furnace'));
   const learned=lit===true?['furnace']:[];
   g.s={level,objects,edits,plots,day,minute,friends,characters,crafting,learned,
     drops:Array.isArray(drops)?drops:[],displays:Array.isArray(displays)?displays:[]};
   // Recompute paths only when the layout changes, keeping residents in place.
   if(m.objects||m.edits||m.level!==undefined)g.w=World.home(g.s);
   else if(m.plots)g.view.invalidate()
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
     attack:!!input.attack,...buttons};
   const key=JSON.stringify(data);
   if(key===lastControls&&silence<repeat&&!buttons.jump&&!buttons.dash&&!buttons.tap)return;
   if(send('input',data)===false)return;
   lastControls=key;silence=0;buttons={}
 }
 const cap=(n,b=1)=>Math.max(-b,Math.min(b,Number.isFinite(n)?n:0));
 function receiveInput(m){
   if(m.scene&&m.scene!==(g.w.map?.id||'home'))return;
   lastInput=g.t;g.remote={x:cap(m.x),z:cap(m.z),look:m.look?{x:cap(m.look.x),z:cap(m.look.z)}:null,
     cancelAttack:!!(m.cancelAttack||g.remote?.cancelAttack),
     tap:!!(m.tap||!m.cancelAttack&&g.remote?.tap),attack:!!m.attack,dash:!!(m.dash||g.remote?.dash),jump:!!(m.jump||g.remote?.jump),
     aim:m.aim?{x:cap(m.aim.x,(g.w.map?.w||0)+64),z:cap(m.aim.z,(g.w.map?.h||0)+64)}:g.remote?.tap?g.remote.aim:null}
 }

 const flagBits=o=>(o.taken?1:0)|(o.used?2:0)|(o.open?4:0)|(o.searched?8:0)|(o.gone?16:0);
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
     enemies:enemies.filter(near).map(({cooldown,...enemy})=>enemy),
     hands:hands.map(({combo,swing,kick,charge,impact,attackSound})=>({combo,swing,kick,charge,impact,attackSound}))}
 }
 function sendFrame(){
   const full=!previous||scene!==g.run?.c||age>=keyframeInterval;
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
 function playEffects(m,c){
   const attack=c.hands[1].attackSound;
   if(attack&&attack.at!==g.run.c.hands[1].attackSound?.at)Sound.play(attack.sound);
   if(m.b.hurt>(sync?.b.hurt??g.p.hurt)+.2)Sound.play('hurt');
   const contact=c.hands[1].impact;
   if(contact&&contact.at!==g.run.c.hands[1].impact?.at){
     Sound.play(contact.sound);
     if(contact.dead)Sound.play('killHit')
   }
   if(m.run.below){
     const eye=Combat.frostEye(c),prev=Combat.frostEye(g.run.c);
     if(eye && Combat.eyeInView(eye,m.b,g.sight())){
       if(eye.charge && eye.charge.skill!==prev?.charge?.skill)
         Sound.play(eye.enraged&&!prev?.enraged?'overload':'alarm');
       if(eye.attack>(prev?.attack||0) && eye.lastSkill!=='overload')
         Sound.play(eye.kind==='warden'?'heavyHit':eye.lastSkill==='barrage'?'zap':'iceCrack')
     }
   }
 }
 function receiveFrame(packet){
   // Never apply a partial update to a different baseline. An ordered stream
   // normally has no gaps, but the next full snapshot also repairs a missed send.
   if(!packet.full&&(!sync||packet.seq!==sync.seq+1))return;
   const m=packet.full?packet:{...sync,...packet};
   if(!!g.run!==!!m.run||!m.a||!m.b)return;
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
       g.changeFloor(!!m.run.below);
       buttons={};lastControls=''
     }
     const c={...m.combat,clock:m.clock,hands:m.hands,enemies:m.enemies,shots:m.shots,fx:m.fx};
     g.weapon=c.weapon2;g.peerWeapon=c.weapon;
     if(packet.flags)applyFlags(packet.flags);
     playEffects(m,c);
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
     g.remoteGear=Object.fromEntries(Object.entries(Inventory.gearSlots).filter(([slot,k])=>m.worn[slot]===k));
     if(Object.hasOwn(Inventory.packs,m.worn.back))g.remoteGear.back=m.worn.back
   }
   sync=m
 }
 function interpolate(dt,input){
   for(let [p,q] of [[g.p,sync.b],[g.peer,sync.a]]){
     const a=Math.hypot(p.x-q.x,p.z-q.z)>1.5?1:1-Math.exp(-dt*32);
     const x=p.x+(q.x-p.x)*a,z=p.z+(q.z-p.z)*a;
     let lift=q.lift||0;
     if(g.run&&lift){
       const ground=g.w.heightAt;
       const from=ground(p.x,p.z)+p.lift,to=ground(q.x,q.z)+lift;
       lift=Math.max(0,from+(to-from)*a-ground(x,z))
     }else if(p.y===q.y&&lift)lift=p.lift+(lift-p.lift)*a;
     if(p===g.p){
       if(q.vy>0&&!p.lift&&!p.vy)Sound.play('jump');
       if(!lift&&p.vy<-3)Sound.play('land')
     }
     const newRoll=q.dash>0&&(!p.dash||q.dash>p.dash+.1);
     if(newRoll)Sound.play('roll');
     if(p.dash>0&&!q.dash&&!lift)Sound.play('rollLand');
     // Smooth the pose between snapshots just like the position, but snap
     // to the start of a new roll instead of interpolating backwards.
     const remaining=q.dash&&!newRoll?p.dash+(q.dash-p.dash)*a:q.dash;
     const y=g.run&&p.y!==q.y?p.y+(q.y-p.y)*a:q.y;
     if(!q.gesture)delete p.gesture;
     if(!q.poisonTicks){delete p.poisonTicks;delete p.poisonNext}
     Object.assign(p,q,{x,z,y:Math.abs(q.y-y)<.001?q.y:y,lift,dash:remaining});
     if(p===g.p&&input.look&&!input.attack&&p.hp>0){p.dx=input.look.x;p.dz=input.look.z}
   }
 }
 function tick(dt,input,backlogged){
   if(g.guest){
     if(sync)interpolate(dt,input);
     latch(input)
   }else if(g.t-lastInput>.55)g.remote={cancelAttack:true};
   elapsed+=dt;silence+=dt;age+=dt;
   // Keep only live state while a POST waits in the queue. Never discard
   // an already queued delta or skip an ordered game action.
   if(elapsed<interval||backlogged)return;
   elapsed%=interval;
   if(g.guest)sendInput(input);
   else if(g.coop){
     if(!g.run&&rev!==g.rev)sendIsland();
     sendFrame()
   }
 }
 return {tick,reset,receiveInput,receiveFrame,sendIsland,receiveIsland}
};
