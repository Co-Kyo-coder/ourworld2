// Only actions travel upstream. The host resolves movement, encounters and extraction.
window.Coop=(g)=>{
 const {own}=g,notify=(t,cue={people:null},brief)=>g.notice(t,cue,brief);
 let role=g.resumeRole||'',generation=0,elapsed=0,lastInput=0,rev=0,waiting=true,party=[],dash=false,jump=false,pending=new Set(),sync=null;
 let tap=false,tapAim=null,cancelAttack=false;
 // Keep local skin attachments out of peer model packets.
 const send=(type,payload={})=>Net.send({type,...payload,...(payload.skin?.portrait?{skin:Skins.modelOnly(payload.skin)}:{})});
 const profile=()=>({skin:g.mySkin,hasHerbalist:World.hasHerbalist(own),weapon:own.weapon,weaponId:own.weaponId,learned:own.learned,diagrams:own.blueprints.filter(id=>Object.hasOwn(World.diagramTargets,id)),spell:own.spell,bookSpell:own.bookSpell,pack:own.pack});
 function parseSkin(s){try{return Skins.parse(JSON.stringify(s))}catch{return Skins.builtins[0]}}
 function island(){
   let {objects,edits,level,plots,day,minute,friends,drops,displays}=own;
   objects=objects.map(o=>o.kind==='warehouse'?{kind:o.kind,x:o.x,z:o.z,y:o.y,built:true}:o);
   const residentNames=Object.fromEntries([...friends.map(f=>f.skin),World.herbalist,own.queue[0]].filter(id=>own.residentNames[id]).map(id=>[id,own.residentNames[id]]));
   send('island',{level,objects,edits,plots,day,minute,drops,displays,residentNames,crafting:World.craftHeads(own),smithyLit:World.knows(own,'furnace'),friends:friends.map(f=>({skin:f.skin,job:f.job,stall:f.stall}))});
   rev=g.rev
 }
 function share(){
   if(!role||g.run)return;
   if(role==='host'){
     send('owner',{skin:g.mySkin});
     island();
     for(let f of own.friends)if(f.skin>=Skins.builtins.length)send('model',{id:f.skin,skin:g.skin(f.skin)})
   }else send('ready',profile())
 }
 function suspend(local,remaining=Game.reconnectMs){
   if(!role||!g.peer)return;
   const until=Date.now()+remaining;
   if(g.reconnect){
     g.reconnect.until=Math.min(g.reconnect.until,until);
     g.reconnect.local=local;
     return
   }
   g.reconnect={until,local};
   g.remote={cancelAttack:true};sync=null;
   dash=jump=tap=cancelAttack=false;tapAim=null;
   g.closeSearch();g.menu('');g.save()
 }
 function resumeParty(){
   g.reconnect=null;g.resumeRole='';
   sync=null;g.remote={cancelAttack:true};elapsed=1;
   if(g.run&&role==='host'&&g.coop){
     g.closeSearch();
     const raid=g.raidInfo(),id=raid.rescue?.skin;
     if(id>=Skins.builtins.length)send('model',{id,skin:g.skin(id)});
     send('resume',{...raid,recovered:g.run.recovered,pack:g.coop.cargo,base:g.coop.pack,loot:g.run.loot,
       knifeLoot:g.run.knifeLoot,gear:g.coop.weapon,diagrams:g.coop.blueprints,...Game.supplies(g.coop)})
   }else if(!g.run)share();
   g.save();notify('已重新连接，继续行动')
 }
 function state(n){
   if(n.takenOver){
     if(role){g.restoring=true;suspend(true)}
     return
   }
   if(n.online===false&&role){suspend(true);return}
   let next=n.room?.role||'';
   if(next&&((g.expiredRoom&&n.room.key===g.expiredRoom)||(role&&g.roomKey&&n.room.key!==g.roomKey))){Net.act('leave');next=''}
   const expired=g.reconnect?.until<=Date.now();
   if(expired&&next&&g.reconnect.local){Net.act('leave');next=''}
   const returning=next&&role===next&&(g.reconnect||generation!==(n.room.generation||0));
   if(next){g.roomKey=n.room.key;generation=n.room.generation||0}
   if(role!==next){
     dash=jump=tap=cancelAttack=false;tapAim=null;
     if(!next){
       const local=g.reconnect?.local;
       if(local&&expired)g.expiredRoom=g.roomKey;
       g.reconnect=null;g.roomKey=null;g.resumeRole='';
       if(g.run&&(g.guest||local))g.settle(false,expired||local?'断线超时，已放弃行动':'联机中断，行动结束',g.run.loot);
       if(g.guest){
         g.guest=false;g.s=own;g.p=g.actor(0,1,World.health(own));
         g.skin=g.originalSkin;g.w=World.home(own);g.locals=[];g.tool=own.weapon;
       }
       g.peer=null;g.peerSkin=null;g.coop=null;g.remoteHand=g.remoteGear=null;g.remote=null;sync=null;waiting=true;
       if(g.run)g.save();
       notify(g.run?'同伴已离开，可独自继续':'已结束联机');
     }else{
       if(g.run){Net.act('leave');return}
       g.cancelWork();g.guest=next==='guest';g.peer=g.visitor();g.remote={};g.peerSkin=Skins.builtins[1];g.menu('');
       if(g.guest){party=[];g.locals=[];g.skin=i=>party[i]||Skins.builtins[i]||Skins.builtins[1];g.tool=own.weapon}
       notify(g.guest?'正在拜访 '+n.room.peer.name:'欢迎 '+n.room.peer.name+' 来访');Sound.play('friend')
     }
     role=next;if(role)share()
   }
   if(next&&n.room.away)suspend(false,n.room.remaining);
   else if(returning)resumeParty();
   const current=new Set(),added=[];
   for(const group of ['requests','visits'])for(const person of n[group]){
     const key=group+':'+person.id;
     current.add(key);
     if(!pending.has(key))added.push(person.name+(group==='visits'?' 想加入你的房间':' 想加你为好友'))
   }
   pending=current;
   if(added.length){
     notify((added.length===1?added[0]:'有 '+added.length+' 条新申请')+'，按 N 查看');
     Sound.play('friend')
   }
   g.dirty(true)
 }
 const cap=(n,b=1)=>Math.max(-b,Math.min(b,Number.isFinite(n)?n:0));
 function supplies(data){
   for(const k of World.supplies)if(Number.isInteger(data[k])){
     const spent=Math.min(own.bag[k]||0,Math.max(0,(own.bag[k]||0)-data[k]));
     if(spent){own.bag[k]-=spent;Inventory.take(own.pack,k,spent)}
   }
   if(data.gear==='unarmed'||World.weapons.includes(data.gear)){
     Inventory.selectWeapon(own,g.pack(),data.gear,data.weaponId);
     g.tool=own.weapon
   }
   for(const tool of World.casters){
     const slot=World.spellSlot(tool);
     if(World.canCast(own,data[slot]))own[slot]=data[slot]
   }
 }
 function applyLoadout(m,base){
   if(Array.isArray(m.recovered))g.run.recovered=m.recovered;
   g.run.pack=m.pack;g.run.loot=m.loot;g.run.knifeLoot=m.knifeLoot||{};
   if(base){
     own.pack=base;own.bag=Inventory.totals(base);
     supplies(m);g.save()
   }
 }
 function receive(m){
   if(!m||!role||!g.peer||g.reconnect)return;
   if(role==='host'){
     if(m.type==='ready'&&!g.run){
       if(!Inventory.valid(m.pack)){
         g.coop=null;notify('请确认双方使用相同背包版本');return
       }
       g.peerSkin=parseSkin(m.skin);
       const blueprints=Array.isArray(m.diagrams)?m.diagrams.filter(id=>Object.hasOwn(World.diagramTargets,id)):[];
       g.coop={weapon:World.isCombatTool(m.weapon)?m.weapon:'unarmed',learned:World.validSkills(m.learned,blueprints)?m.learned:[],blueprints,bag:{}};
       for(const tool of World.casters){
         const slot=World.spellSlot(tool);
         g.coop[slot]=World.canCast(g.coop,m[slot])?m[slot]:'pulse'
       }
       g.coop.hasHerbalist=m.hasHerbalist===true;
       g.coop.pack=Inventory.copy(m.pack);
       g.coop.bag=Inventory.totals(g.coop.pack);
       for(const i of g.coop.pack.items){delete i.shared;delete i.personal}
       Inventory.selectWeapon(g.coop,g.coop.pack,g.coop.weapon,m.weaponId);
       if(waiting){share();waiting=false}g.dirty(true);
     }
     if(m.type==='input'&&(!m.scene||m.scene===(g.w.map?.id||'home'))){
       lastInput=g.t;g.remote={x:cap(m.x),z:cap(m.z),look:m.look?{x:cap(m.look.x),z:cap(m.look.z)}:null,
         cancelAttack:!!(m.cancelAttack||g.remote?.cancelAttack),
         tap:!!(m.tap||!m.cancelAttack&&g.remote?.tap),attack:!!m.attack,dash:!!(m.dash||g.remote?.dash),jump:!!(m.jump||g.remote?.jump),
         aim:m.aim?{x:cap(m.aim.x,(g.w.map?.w||0)+64),z:cap(m.aim.z,(g.w.map?.h||0)+64)}:g.remote?.tap?g.remote.aim:null}
     }
     if(m.type==='use'&&g.run&&(!m.scene||m.scene===g.w.map.id))g.interact(null,true);
     if(m.type==='cancelGather'&&g.run&&m.scene===g.w.map.id)g.peer.gather=null;
     if(m.type==='endTalk'&&g.run&&m.scene===g.w.map.id&&g.coop?.talk&&g.w.objects[m.index]===g.coop.talk)
       g.endTalk(m.done===true,true);
     if(m.type==='use'&&!g.run&&m.scene==='home'){
       const door=g.find(g.peer);
       if(World.isHomeDoor(door?.kind)&&door.x===m.x&&door.z===m.z&&m.open===!door.open)g.interact(door,true)
     }
     if(m.type==='pack'&&g.run)g.bagOp(m.op,true);
     if(m.type==='takeLoot'&&g.run)g.takeLoot(m.op,true);
     if(m.type==='closeBox'&&g.coop)g.coop.searchKey=null;
     if(m.type==='heal'&&g.run)g.heal(true,m.id);
     if(m.type==='home'&&!g.run){g.remote={};g.returnHome(g.peer)}
     return
   }
   if(m.type==='owner')g.peerSkin=parseSkin(m.skin);
   if(m.type==='model'&&Number.isInteger(m.id)&&m.id>=Skins.builtins.length&&
      m.id<Game.residentStart+g.s.friends.length)party[m.id]=parseSkin(m.skin);
   if(m.type==='island'&&!g.run){
      const {level,objects,edits,plots,day,minute,friends}=m;
      if(!Array.isArray(objects)||!Array.isArray(friends)||!edits||!plots)return;
      g.s={level,objects,edits,plots,day,minute,friends,drops:Array.isArray(m.drops)?m.drops:[],displays:Array.isArray(m.displays)?m.displays:[],learned:m.smithyLit===true?['furnace']:[]};
      g.s.residentNames=m.residentNames;
      g.s.crafting=m.crafting;
      // Keep residents in place while their paths are updated for the new layout.
      g.w=World.home(g.s);
   }
   if(m.type==='resume'&&Inventory.valid(m.base)&&Inventory.valid(m.pack)){
     if(!g.run){
       const map=Maps.find(t=>t.id===m.map);if(!map)return;
       g.start(map,true,m.rescue,m.includeKey,m.seed)
     }
     g.closeSearch();g.menu('');
     applyLoadout(m,m.base);
     for(const id of m.diagrams||[])if(World.diagrams.includes(id)&&!World.diagramKnown(own,id))g.applyDiagram(id);
     g.save();g.dirty();return
   }
   if(m.type==='start'&&!g.run){
     const map=Maps.find(t=>t.id===m.map);if(!map)return;
     sync=null;dash=jump=tap=cancelAttack=false;tapAim=null;g.start(map,true,m.rescue,m.includeKey,m.seed)
   }
   if(m.type==='talk'&&g.run&&m.scene===g.w.map.id){
     const npc=g.w.objects[m.index];
     if(npc?.kind==='npc'&&npc.giftText){g.talk=npc;g.menu('talk')}
   }
   if(m.type==='loadout'&&g.run&&Inventory.valid(m.pack)&&Inventory.valid(m.base)){
     applyLoadout(m,m.base);
     if(World.diagrams.includes(m.diagram))g.applyDiagram(m.diagram);
     if(g.container&&g.container.key===m.closed)g.container=null;
     g.dirty();return
   }
   if((m.type==='browse'||m.type==='contents')&&g.run){
     const box=m.box;
     if(!Number.isSafeInteger(box?.key)||!Number.isSafeInteger(box.rev)||!box.goods||!Inventory.valid(box.grid,box.goods,true)||
       !Object.entries(box.goods).every(([k,n])=>Object.hasOwn(Inventory.spec,k)&&Number.isSafeInteger(n)&&n>0))return;
     if(m.type==='browse'){
       g.container=box;g.menu('search')
     }else if(Inventory.valid(m.pack)){
       // The host may acknowledge a deposit after the guest closed the panel.
       // Apply inventory state in message order without reopening the old box.
       if(box.key===g.container?.key&&box.rev>g.container.rev)g.container=box.nearby&&!box.grid.items.length?null:box;
       applyLoadout(m,Inventory.valid(m.base)?m.base:null);
       Sound.play('loot');g.dirty()
     }
     return
   }
   // Mirror wear on personal gear. Shared items stay in the run until extraction.
   if(m.type==='wear'&&g.run&&Number.isInteger(m.left)&&m.left>=0){
     const item=own.pack.items.find(i=>i.id===m.id&&i.k===m.k);
     if(item?.k==='knife'&&m.left===item.n-1){
       Inventory.take(own.pack,'knife',1,item.id);own.bag.knife--
     }else if(item&&Inventory.spec[item.k].maxDurability&&m.left===Inventory.durability(item)-1){
       if(m.left)item.durability=m.left;
       else{Inventory.take(own.pack,item.k,1,item.id);own.bag[item.k]--}
       if(item.k==='collector')g.save()
     }
     return
   }
   if(m.type==='notice'&&typeof m.text==='string'){notify(m.text.slice(0,160),m.cue,typeof m.brief==='string'?m.brief:undefined);Sound.play(m.sound)}
   if(m.type==='frame'&&!!g.run===!!m.run&&m.a&&m.b){
      sync={a:m.a,b:m.b};
      g.remoteHand=m.hand||null;
      g.remoteGear=Object.fromEntries(Object.entries(Inventory.gearSlots).filter(([slot,k])=>m.worn?.[slot]===k));
      if(Object.hasOwn(Inventory.packs,m.worn?.back))g.remoteGear.back=m.worn.back;
      if(g.s!==own){g.s.day=m.day;g.s.minute=m.minute}
      if(m.run){
        const c=m.run.c;if(!c?.enemies)return;
        if(!!m.run.below!==g.run.below){
          if(m.run.below&&!g.w.map.basement)return;
          g.changeFloor(!!m.run.below);
          dash=jump=tap=cancelAttack=false;tapAim=null
        }
        g.weapon=c.weapon2;g.peerWeapon=c.weapon;
        for(let [i,flags] of m.flags){
          const o=g.w.objects[i];if(!o)continue;
          o.taken=flags&1;o.used=flags&2;o.open=flags&4;o.searched=flags&8;
          if(flags&16&&!o.gone&&World.gatherable(o.kind)){o.gone=true;g.rev++;g.view.invalidate()}
        }
        const attack=c.hands[1].attackSound;
        if(attack&&attack.at!==g.run.c.hands[1].attackSound?.at)Sound.play(attack.sound);
        if(m.b.hurt>g.p.hurt+.2)Sound.play('hurt');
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
        const next={...m.run};
       if(!Inventory.valid(next.pack))delete next.pack;
       Object.assign(g.run,next);supplies(m)
      }else if(g.s!==own&&m.plants){
        for(const [i,p] of Object.values(g.s.plots).entries())p.age=m.plants[i]??p.age
      }
   }
   if(m.type==='end'&&g.run){
      sync=null;dash=jump=false;
      const loot={};for(const k of World.expeditionLoot){
        if(Number.isInteger(m.loot?.[k])&&m.loot[k]>0)loot[k]=Math.min(m.loot[k],48*Inventory.spec[k].max)
      }
      if(Array.isArray(m.recovered))g.run.recovered=m.recovered;
      if(Inventory.valid(m.pack))g.run.pack=m.pack;
      supplies(m);
      g.settle(!!m.success,String(m.reason).slice(0,24),loot,Array.isArray(m.rescued)?m.rescued:[])
   }
 }
 function tick(dt,input){
   if(!role||!g.peer)return;
   if(g.reconnect){
     if(!g.restoring&&g.reconnect.until<=Date.now()){
       if(g.reconnect.local&&Net.state?.online)Net.act('leave');
       state({room:null,requests:[],visits:[]})
     }
     return
   }
   if(g.guest&&sync){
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
       Object.assign(p,q,{x,z,lift,dash:remaining});
       if(p===g.p&&input.look&&!input.attack&&p.hp>0){p.dx=input.look.x;p.dz=input.look.z}
     }
   }
   if(!g.guest&&g.t-lastInput>.55)g.remote={cancelAttack:true};
   // Guest packets run slower than frames. Latch each button until that
   // packet, then latch it again on the host until one physics tick consumes it.
   elapsed+=dt;
   if(g.guest){dash ||= !!input.dash;jump ||= !!input.jump;input.jump=input.dash=false}
   if(g.guest&&g.run){
     if(input.cancelAttack){cancelAttack=true;tap=false;tapAim=null}
     if(input.tap)tap=true;
     if(input.aim)tapAim=input.aim
   }
   if(elapsed<.055)return;elapsed%=.055;
   if(g.guest){send('input',{...input,scene:g.w.map?.id||'home',dash,jump,tap,cancelAttack,aim:input.aim||tapAim});dash=jump=tap=cancelAttack=false;tapAim=null}
   else if(g.coop){
     if(rev!==g.rev&&!g.run)island();
     const r=g.run;
     // The guest only renders its own neighbourhood. Simulate the complete
     // scene on the host and send nearby contacts plus shared mission flags.
     const near=o=>Math.abs(o.x-g.peer.x)<64&&Math.abs(o.z-g.peer.z)<64;
     const run=r&&{...r,pack:g.coop.cargo,drops:r.drops.filter(near),c:{...r.c,enemies:r.c.enemies.filter(near),shots:r.c.shots.filter(near),fx:r.c.fx.filter(near)}};
     send('frame',{a:g.p,b:g.peer,hand:g.hand(),worn:g.playerGear(),day:own.day,minute:own.minute,run,gear:g.coop.weapon,spell:g.coop.spell,bookSpell:g.coop.bookSpell,...Game.supplies(g.coop),
       plants:!r?Object.values(own.plots).map(p=>p.age):null,
       flags:r?g.w.flags.flatMap(i=>{
         const o=g.w.objects[i],bits=(o.taken?1:0)|(o.used?2:0)|(o.open?4:0)|(o.searched?8:0)|(o.gone?16:0);
         return bits?[[i,bits]]:[]
       }):null})
   }
 }
 g.originalSkin=g.skin;g.share=share;g.send=send;
 if(g.guest)g.skin=i=>party[i]||Skins.builtins[i]||Skins.builtins[1];
 Net.start(state,receive,notify);
 return tick
};
