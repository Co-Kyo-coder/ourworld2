// The guest draws two timelines. Its own hand follows the same pending input
// slices as movement. The other hand and flying objects follow the delayed
// world clock. Neither timeline writes into a replicated actor or combat state.
'use strict';
window.CoopPoses=g=>{
 const {max,min}=Math,empty=Combat.create({});
 const combat=m=>m.run?m:m.practice||empty;
 const weapon=m=>m.run?m.combat.weapon:m.practice?.weapon;
 let latest,local,actor,ammo,age,fresh,changed=0,held=false,altHeld=false;
 function reset(){
   latest=local=actor=ammo=g.coopView=null;changed=0;held=altHeld=false
 }
 function receive(m){
   if(age>.45)reset();
   latest=m;fresh=true;age=0
 }
 function seed(){
   const c=combat(latest),h=c.hands[1];
   local=Combat.create({});
   local.clock=c.clock;
   local.weapon2=(latest.run?latest.combat.weapon2:c.weapon2)||'unarmed';
   Object.assign(local.hands[1],h,{offhand:h.offhand??null,offhandId:h.offhandId??null,
     swing:h.swing&&{...h.swing},buffered:h.buffered?.slice()});
   actor={...latest.b,heater:null};
   ammo={}
 }
 // A burst can be faster than the round trip. Reserve rounds in a private
 // count so the last cartridge cannot produce a second predicted recoil.
 function stock(k,id){
   if(id!=null){
     // Two stacks of throwing knives can have different qualities and counts.
     const item=g.pack().items.find(i=>i.id===id&&i.k===k);
     return min(ammo[id]??Infinity,item?.n||0)
   }
   if(!g.run)return ['ammo','shell','stoneArrow'].includes(k)?Infinity:g.own.bag[k]||0;
   // The confirmed travelling pack already includes pickups and excludes
   // deposits. A pending grid preview never supplies an extra round.
   let count=0;
   for(const item of g.run.pack.items)if(item.k===k)count+=item.n;
   return min(ammo[k]??count,count)
 }
 function reserve(k,id){
   const available=stock(k,id);
   if(!available)return false;
   if(g.run)ammo[id??k]=available-1;
   return true
 }
 function step(input,dt){
   const hand=local.hands[1];
   if(!input.tap&&!input.attack&&!input.altTap&&!input.altAttack&&!hand.down&&!hand.altDown&&!hand.charge&&!hand.buffered&&!hand.swing&&
      !actor.attack&&hand.cooldown<=0&&hand.kick<.0001){
     local.clock+=dt;
     return
   }
   const {weapon,weaponId,offhand,offhandId}=g.own,pack=g.pack();
   const cast=(k,secondary=false)=>{
     const spell=World.casters.includes(k)&&World.knows(g.own,k)&&World.spellFor(g.own,k,secondary,pack);
     return spell&&World.canCast(g.own,spell)?spell:null
   };
   const cancelAttack=!!input.cancelAttack;
   let sight;
   Combat.predictHand(local,actor,dt,{
     weapon,weaponId,offhand,offhandId,pack,profile:g.own,teammate:latest.a,stock,spendAmmo:reserve,
     spell:cast(weapon),altSpell:cast(offhand,true),altAttack:!cancelAttack&&!!input.altAttack,altTap:!cancelAttack&&!!input.altTap,
     building:g.run&&g.w,solid:g.run?g.w.solid:()=>false,
     aimTargets:g.run?.c.enemies,visible:e=>(sight??=g.sight()).visible(e),
     attack:!cancelAttack&&!!input.attack,tap:!cancelAttack&&!!input.tap,cancelAttack,aim:input.aim
   })
 }
 function reconcile(replay){
   const c=combat(latest),h=c.hands[1],ack=latest.actionId??latest.ack??0;
   // Combat keeps ticking on the host even between movement commands.
   // Replaying every unsent stationary tick would count that time twice.
   // Keep an accepted action's continuous local phase until both hands are
   // at rest. Interruptions and rejected presses take effect immediately.
   const accepted=h.swing||h.charge||h.buffered||h.cooldown>0||latest.b.attack;
   // predictHand cancels a swing using the replayed player's current roll.
   // The host may still be rolling after we land. Its snapshot cannot yet
   // confirm a held attack resuming, or reject a tap still in flight.
   const pending=changed>ack||(held||altHeld)&&latest.b.dash;
   // Only the host knows its energy cap. Adopt a confirmed cast if the
   // guest thought both players were full and never started a cooldown.
   const missedHeal=latest.b.attack>0&&h.attackSound?.sound==='heal'&&local?.hands[1].cooldown<=0;
   if(local&&changed&&latest.b.hp>0&&(pending||accepted&&!missedHeal)){
     actor.adrenaline=latest.b.adrenaline;
     actor.goldCurse=latest.b.goldCurse;
     const hand=local.hands[1],s=hand.swing,hit=h.swing;
     if(s&&hit&&hand.combo===h.combo&&s.weapon===hit.weapon&&s.side===hit.side&&s.weaponId===hit.weaponId){
       if(hit.broken){s.broken=true;s.hit=hit.hit.slice()}
       // A late hit may only hold the remaining frames of this stroke.
       // Never pull a recovering blade back to its earlier contact point.
       const stop=hit.stop;
       if(stop&&!s.stop&&!s.rotating){
         const elapsed=(stop.pose-actor.attack)*s.duration;
         if(elapsed>=0&&elapsed<stop.hold)s.stop={...stop,at:local.clock,pose:actor.attack,hold:stop.hold-elapsed}
       }
     }
     return
   }
   seed();
   let active=false;
   if(replay)for(const slice of replay){
     if(slice.id<=ack)continue;
     active||=slice.input.attack||slice.input.tap||slice.input.altAttack||slice.input.altTap||slice.input.cancelAttack;
     if(active)step(slice.input,slice.dt)
   }
 }
 function predict(dt,input,nextId,replay){
   if(fresh){
     reconcile(replay);
     fresh=false
   }
   const p=g.p;
   if(input.tap||input.altTap||input.cancelAttack||!!input.attack!==held||!!input.altAttack!==altHeld)changed=nextId;
   held=!!input.attack;altHeld=!!input.altAttack;
   actor.x=p.x;actor.z=p.z;actor.y=p.y;actor.dash=p.dash;actor.hp=p.hp;actor.trailTime=p.trailTime;
   if(input.look||!actor.attack&&!local.hands[1].charge){actor.dx=p.dx;actor.dz=p.dz}
   // Finish the current stroke on a stall and cancel any held bow draw.
   age+=dt;
   step(age>.45?{cancelAttack:true}:input,dt);
   const h=local.hands[1],c=combat(latest),confirmed=c.hands[1];
   const pose={clock:local.clock,attack:actor.attack||0};
   if(pose.attack||h.charge||h.swing)Object.assign(pose,{weapon:local.weapon2,dx:actor.dx,dz:actor.dz});
   const contact=confirmed.impact;
   const impact=contact&&{...contact,at:local.clock-(c.clock+age-contact.at)};
   return {...h,pose,impact}
 }

 function remote(from,to,t,clock){
   const a=combat(from),b=combat(to),h=a.hands[0],k=b.hands[0];
   const x=from.a.attack||0,y=to.a.attack||0;
   const mix=(u,v)=>u+(v-u)*t;
   const spin=h.swing?.rotating&&k.swing?.rotating&&k.swing.cut>=h.swing.cut;
   const start=k.swing?.at??k.charge?.start??k.attackSound?.at;
   // An attack beginning between two packets is a discontinuity. Use its
   // actual start time, never blend the previous recovery backwards to 1.
   const started=!spin&&start>a.clock;
   const same=spin||!started&&h.swing?.at===k.swing?.at&&!!h.charge===!!k.charge&&
     h.side===k.side&&h.offhand===k.offhand&&weapon(from)===weapon(to);
   const next=t>=1||started&&clock>=start;
   const hand={...(next?k:h)},name=weapon(next?to:from);
   const delta=clock-(next?b:a).clock;
   const duration=hand.swing?.duration??(hand.cycle?min(.64,hand.cycle):.28);
   const attack=same?mix(x,y):hand.charge?0:hand.swing?.rotating?1:
     min(1,max(0,(next?y:x)-delta/duration));
   if(!attack)hand.swing=null;
   else if(spin)hand.swing={...hand.swing,cut:mix(h.swing.cut,k.swing.cut)};
   if(hand.charge){
     const q=hand.charge,seconds=q.seconds||World.attacks[name]?.charge?.seconds||1;
     const level=same?mix(h.charge.level,k.charge.level):q.level+delta/seconds;
     hand.charge={...q,level:max(0,min(1,level)),fullAge:max(0,q.fullAge+delta)}
   }
   hand.kick=(hand.kick||0)*Math.exp(-12*delta);
   if(k.impact?.at<=clock)hand.impact=k.impact;
   if(k.swing?.stop?.at<=clock&&k.swing.at===hand.swing?.at)hand.swing={...hand.swing,stop:k.swing.stop};
   hand.pose={attack,clock};
   if(attack||hand.charge||hand.swing)hand.pose.weapon=name;
   return hand
 }
 // The final 78–98 ms of a wind-up contain the entire strike. Align the
 // rig with the buffered feet and projectiles, leaving health, removal and
 // the host's attack edges intact for targeting and sound notifications.
 function enemy(pose,a,b,t,clock){
   const moving=a.moving||b.moving;
   const turning=a.dx!==b.dx||a.dz!==b.dz;
   if(a.kind!=='seven'&&a.kind!=='quixote'&&!turning&&a.dx===pose.dx&&a.dz===pose.dz&&moving===pose.moving&&
      !a.charge&&!pose.charge&&!a.rush&&!pose.rush&&!a.attack&&!pose.attack&&
      !a.hitReact&&!pose.hitReact&&!a.hurt&&!pose.hurt)return pose;
   const mix=(x,y)=>x+(y-x)*t;
   const e={...pose,moving,dx:a.dx,dz:a.dz,lastSkill:a.lastSkill,lastReverse:a.lastReverse,
     charge:a.charge,rush:a.rush,attack:a.attack,hurt:a.hurt};
   if(a.kind==='quixote'&&a.mill&&a.mill.skill===b.mill?.skill)
     e.mill={...a.mill,t:mix(a.mill.t,b.mill.t)};
   if(a.kind==='seven'){
     e.air=mix(a.air||0,b.air||0);
     if(a.seven&&a.seven.skill===b.seven?.skill&&a.seven.leg===b.seven.leg)
       e.seven={...a.seven,t:mix(a.seven.t,b.seven.t)}
   }
   if(a.kind==='goldLord'){
     e.boxing=a.boxing;e.returnSpan=a.returnSpan;e.followUp=a.followUp
   }
   if(turning){
     const angle=Math.atan2(a.dx*b.dz-a.dz*b.dx,a.dx*b.dx+a.dz*b.dz)*t;
     const c=Math.cos(angle),s=Math.sin(angle);
     e.dx=a.dx*c-a.dz*s;e.dz=a.dx*s+a.dz*c
   }
   // A fresh strike or a new charge is a discontinuity. Finish the old
   // motion first instead of pulling the next recovery backwards to 1.
   if(b.attack<=a.attack)e.attack=mix(a.attack,b.attack);
   if(a.charge){
     const q=a.charge,r=b.charge;
     if(r&&r.skill===q.skill&&r.left<=q.left)e.charge={...q,left:mix(q.left,r.left)};
     else if(b.attack>a.attack)e.charge={...q,left:q.left*(1-t)}
   }
   if(a.rush&&b.charge?.skill!=='coronation'&&(!b.rush||b.rush.left<=a.rush.left))
     e.rush={...a.rush,left:mix(a.rush.left,b.rush?.left??0)};
   // The current echo and the later landing seal steer independently.
   // A newly launched echo stays hidden until its own clock starts.
   const from=a.rush||a.charge,to=b.rush||b.charge,poseCast=e.rush||e.charge;
   if(from?.echoes&&to?.echoes&&poseCast!==from){
     poseCast.echoes=to.echoes.map((mark,i)=>{
       const prev=from.echoes[i];
       return prev?{x:mix(prev.x,mark.x),z:mix(prev.z,mark.z),
         tx:mix(prev.tx,mark.tx),tz:mix(prev.tz,mark.tz)}:mark
     });
     if(to.echoEnds)poseCast.echoEnds=to.echoEnds
     if(from.landing&&to.landing)poseCast.landing={
       x:mix(from.landing.x,to.landing.x),z:mix(from.landing.z,to.landing.z)
     }
   }
   if(b.hurt<=a.hurt)e.hurt=mix(a.hurt,b.hurt);
   const hit=b.hitReact?.at<=clock?b.hitReact:a.hitReact;
   e.hitReact=hit&&{...hit,age:max(0,clock-hit.at)};
   return e
 }
 // Keep the two aircraft on the same timeline as their ice bolts. A slot
 // may disappear on unequip. Array order is not an ownership identifier.
 function pupils(from,to,t,clock){
   const a=from.combat?.pupils,b=to.combat?.pupils;
   if(t>=1||a===b)return b;
   return a?.map(p=>{
     const q=b?.find(item=>item.slot===p.slot);
     if(!q||p.dx==null||q.dx==null||Math.hypot(q.x-p.x,q.z-p.z)>2)return p;
     const firing=q.lastShot>from.clock&&q.lastShot<=to.clock;
     const shot=firing&&q.lastShot<=clock;
     const eye={...(shot?q:p)};
     for(const k of ['x','y','z','h','bank'])eye[k]=p[k]+(q[k]-p[k])*t;
     // The bolt can already be in flight by the second packet.
     const aim=firing?min(1,(clock-from.clock)/(q.lastShot-from.clock)):t;
     eye.pitch=p.pitch+(q.pitch-p.pitch)*aim;
     const arc=Math.atan2(q.dx*p.dz-q.dz*p.dx,p.dx*q.dx+p.dz*q.dz);
     const yaw=Math.atan2(p.dx,p.dz)+arc*aim;
     eye.dx=Math.sin(yaw);eye.dz=Math.cos(yaw);
     if(!shot&&q.lastShot===p.lastShot)eye.charge=(p.charge||0)*(1-t)+(q.charge||0)*t;
     return eye
   })
 }
 // Ballistic paths are linear. Age existing objects forward and newly born
 // ones backward, so removal of a pellet cannot shift the rest of a volley.
 function effects(a,b,clock){
   const shots=[],fx=[],span=b.clock-a.clock;
   for(const c of [a,b]){
     const delta=clock-c.clock;
     for(const s of c.shots){
       if(c===b&&(s.volley!=null?s.volley<=a.clock:s.travel>=span*s.speed-1e-6))continue;
       const d=delta*s.speed,travel=s.travel+d;
       if(travel<0||travel>=s.range||s.volley>clock)continue;
       const x=s.x+s.dx*d,z=s.z+s.dz*d;
       if(d>0&&g.run&&g.w.solid(x,z))continue;
       shots.push({...s,travel,x,z})
     }
     for(const f of c.fx){
       if(f.type==='dismantle'){if(c===a)fx.push(f);continue}
       if(c===b&&f.age>=span-1e-6)continue;
       const age=f.age+delta;
       if(age>=0&&age<f.life)fx.push({...f,age})
     }
   }
   return {shots,fx}
 }
 function tick(dt,input,nextId,renderTime,sample,replay){
   if(!latest)return;
   let {from=latest,to=latest,t=1}=sample||{};
   // Practice is discarded once both hands settle. Its next clock starts
   // at zero, so there is no continuous interval across this boundary.
   if(combat(to).clock<combat(from).clock){
     if(t<1)to=from;
     else from=to;
     t=1
   }
   const a=combat(from),b=combat(to);
   const mine=predict(dt,input,nextId,replay);
   if(!g.run&&!g.practice&&a===empty&&b===empty&&!mine.pose.attack&&!mine.charge&&!mine.swing){
     g.coopView=null;
     return
   }
   const clock=a.clock+(b.clock-a.clock)*t;
   const other=remote(from,to,t,clock);
   const paths=t>=1||b.clock<=a.clock?b:t<=0?a:effects(a,b,clock);
   g.coopView={...(g.run?.c||g.practice||empty),clock,hands:[other,mine],shots:paths.shots,fx:paths.fx}
   if(from.run&&to.run)g.coopView.pupils=pupils(from,to,t,clock);
   if(sample?.enemies)g.coopView.enemies=sample.enemies
 }
 return {receive,tick,reset,enemy}
};
