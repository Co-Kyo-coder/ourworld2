// Only actions travel upstream. The host resolves movement, encounters and extraction.
window.Coop=(g,net=Net)=>{
 const protocol=20; // Both peers must apply the visitor's gym levels.
 const {own}=g,notify=(t,cue={people:null},brief)=>g.notice(t,cue,brief);
 let role=g.resumeRole||'',generation=0,party=[],pending=new Set();
 const guestSkin=id=>party[id]||Skins.presets.almond;
 const models=new Map();
 // Chat belongs to the visit, independent of island and expedition snapshots.
 // Only the room roster supplies names, never the sender's packet.
 let myName,peerName;
 function chatText(raw){
   if(typeof raw!=='string'||raw.length>160)return '';
   return raw.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g,' ')
     .replace(/[\u200b\u202a-\u202e\u2066-\u2069]/g,'').trim()
 }
 function appendChat(text,mine){
   const {messages}=chat;
   messages.push({mine,name:mine?myName:peerName,text});
   if(messages.length>60)messages.shift()
 }
 const chat=g.chat={
   messages:[],
   get available(){return !!(role&&g.peer&&!g.reconnect&&!g.restoring)},
   send(raw){
     const text=chatText(raw);
     if(!chat.available||!text||send('chat',{text})===false)return false;
     appendChat(text,true);
     return true
   }
 };
 // Built-in models are identical on both clients. Portrait attachments stay local.
 function send(type,payload={}){
   if(!payload.skin)return net.send({type,...payload});
   const preset=Object.keys(Skins.presets).find(k=>Skins.presets[k]===payload.skin);
   return net.send({type,...payload,skin:preset||Skins.modelOnly(payload.skin)})
 }
 const sync=window.CoopSync(g,{send,snapshotSupplies,applySupplies});
 function reset(){
   sync.reset();models.clear()
 }
 function parseSkin(s){
   if(typeof s==='string'&&Object.hasOwn(Skins.presets,s))return Skins.presets[s];
   try{return Skins.parse(JSON.stringify(s))}catch{return Skins.builtins[0]}
 }
 function shareModel(id,skin){
   if(models.get(id)===skin)return;
   const sent=id==='owner'?send('owner',{skin,protocol}):send('model',{id,skin});
   if(sent!==false)models.set(id,skin)
 }
 function share(){
   if(!role||g.run)return;
   if(role==='guest'){
     const {weapon,weaponId,learned,gymLevels,blueprints,spell,bookSpell,pack}=own;
     send('ready',{protocol,skin:g.mySkin,hidden:sync.hiddenGear(),hasHerbalist:World.hasHerbalist(own),breadBuff:World.hasBread(own),dishBuff:own.dishBuff,weapon,weaponId,learned,gymLevels,
       routes:World.routeItems.filter(id=>World.charted(own,id)),diagrams:blueprints.filter(id=>Object.hasOwn(World.diagramTargets,id)),spell,bookSpell,pack})
   }else if(g.coop){
     shareModel('owner',g.mySkin);
     sync.sendIsland();
     for(const {id} of own.friends)shareModel(id,g.skin(id))
   }
 }
 // Build protocol payloads here so the simulation only reports the event.
 function sendEvent(type,data={},includeBase=true){
   const {run,coop}=g;
   // Freeze the forecast at boarding, even if a front arrived after the last frame.
   if(type==='start'||type==='end')data={...data,day:g.s.day,minute:g.s.minute};
   if(type==='start'||type==='resume'){
     const id=data.rescue?.characterId;
     if(id!=null)shareModel(id,g.skin(id));
     if(data.includeKey)shareModel(World.herbalist,g.skin(World.herbalist))
   }
   if(!['loadout','contents','resume','end'].includes(type))return send(type,data);
   const payload={...data,pack:coop.cargo,loot:run.loot};
   if(type!=='end'){
     if(includeBase)payload.base=coop.pack;
     payload.knifeLoot=run.knifeLoot
   }
   if(type==='end'||type==='resume')Object.assign(payload,snapshotSupplies(),{recovered:run.recovered});
   else Object.assign(payload,{gear:coop.weapon,weaponId:coop.weaponId});
   return send(type,payload)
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
   g.remote={cancelAttack:true};reset();
   g.closeSearch();g.menu('');g.save()
 }
 function resumeParty(){
   g.reconnect=null;g.resumeRole='';
   reset();g.remote={cancelAttack:true};
   if(g.run&&role==='host'&&g.coop){
     g.closeSearch();
     sendEvent('resume',{...g.raidInfo(),diagrams:g.coop.blueprints})
   }else if(!g.run){
     g.coop=null;share()
   }
   g.save();notify('已重新连接，继续行动')
 }
 function state(n){
   if(n.takenOver){
     g.profile?.stop();
     if(role){g.restoring=true;suspend(true)}
     return
   }
   if(n.online===false&&role){suspend(true);return}
   let next=n.room?.role||'';
   if(next&&((g.expiredRoom&&n.room.key===g.expiredRoom)||(role&&g.roomKey&&n.room.key!==g.roomKey))){net.act('leave');next=''}
   const expired=g.reconnect?.until<=Date.now();
   // A background tab can receive a late channel-open event before its next tick.
   if(expired&&next&&(g.reconnect.local||n.room.mode==='p2p')){net.act('leave');next=''}
   // Membership is established before WebRTC. Do not spawn a visitor,
   // exchange packs or resume the simulation until both ends are ready.
   if(next&&n.room.mode==='p2p'&&n.room.link!=='open'){
     if(role&&g.peer)suspend(false,n.room.away?n.room.remaining:undefined);
     else if(g.run)net.act('leave');
     else g.menu('net');
     g.dirty(true);return
   }
   const returning=next&&role===next&&(g.reconnect||generation!==(n.room.generation||0));
   if(next){
     g.roomKey=n.room.key;generation=n.room.generation||0;
     myName=n.name||'我';peerName=n.room.peer.name||'队友'
   }
   if(role!==next){
     chat.messages=[];
     reset();
     if(!next){
       const local=g.reconnect?.local;
       if(expired)g.expiredRoom=g.roomKey;
       g.reconnect=null;g.roomKey=null;g.resumeRole='';
       if(g.run&&(g.guest||local))g.settle(false,expired||local?'断线超时，已放弃行动':'联机中断，行动结束',g.run.loot);
       if(g.guest){
         g.practice=null;g.fieldJobs.clear();g.guest=false;g.s=own;g.p=g.actor(0,1,World.health(own),own);
         g.skin=g.originalSkin;g.w=World.home(own);g.locals=[];g.tool=own.weapon;
       }
       g.peer=null;g.peerSkin=null;g.coop=null;g.remoteHand=g.remoteGear=g.remoteVisibility=null;g.remote=null;
       if(g.run)g.save();
       notify(g.run?'同伴已离开，可独自继续':'已结束联机');
     }else{
       if(g.run){net.act('leave');return}
       g.finishHomeLoot();g.cancelWork();g.practice=null;g.guest=next==='guest';g.peer=g.visitor();g.remote={};g.peerSkin=Skins.builtins[1];g.menu('');
       if(g.guest){party=[];g.locals=[];g.skin=guestSkin;g.tool=own.weapon}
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
 function snapshotSupplies(){
   const {weapon,weaponId,spell,bookSpell,bag}=g.coop;
   return {gear:weapon,weaponId,spell,bookSpell,breadBuff:World.hasBread(g.coop),dishBuff:g.coop.dishBuff??null,
     ...Object.fromEntries(World.supplies.map(k=>[k,bag[k]||0]))}
 }
 function applySupplies(data){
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
   if(typeof data.breadBuff==='boolean'&&
      (data.breadBuff!==World.hasBread(own)||!Cooking.sameFlavor(data.dishBuff,own.dishBuff)||
       data.dishBuff?.quality!==own.dishBuff?.quality||data.dishBuff?.score!==own.dishBuff?.score)&&
      (data.dishBuff===null||!data.breadBuff&&World.validDish(data.dishBuff))){
     World.setFood(own,World.activeFood(data));
     g.save()
   }
 }
 function applyLoadout(m,base){
   if(Array.isArray(m.recovered))g.run.recovered=m.recovered;
   g.run.pack=m.pack;g.run.loot=m.loot;g.run.knifeLoot=m.knifeLoot||{};
   if(base){
     own.pack=base;own.bag=Inventory.totals(base);
     applySupplies(m);g.save()
   }
 }
 function receive(m){
   if(!m||!role||!g.peer||g.reconnect)return;
   if(m.type==='chat'){
     const text=chatText(m.text);
     if(text&&chat.available)appendChat(text,false);
     return
   }
   if(!g.run&&m.type===(role==='host'?'ready':'owner')&&m.protocol!==protocol){
     notify('联机版本不一致，请双方刷新页面后重新拜访');
     net.act('leave');return
   }
   if(role==='host')return receiveAction(m);
   receiveUpdate(m)
 }
 function receiveAction(m){
   if(m.type==='ready'&&!g.run){
     if(!Inventory.valid(m.pack)){
       g.coop=null;notify('请确认双方使用相同背包版本');return
     }
     const joining=!g.coop;
     g.peerSkin=parseSkin(m.skin);
     sync.receiveVisibility(m.hidden);
     const blueprints=Array.isArray(m.diagrams)?m.diagrams.filter(id=>Object.hasOwn(World.diagramTargets,id)):[];
     if(Array.isArray(m.routes))blueprints.push(...World.routeItems.filter(id=>m.routes.includes(id)));
     g.coop={weapon:World.isCombatTool(m.weapon)?m.weapon:'unarmed',learned:World.validSkills(m.learned,blueprints)?m.learned:[],blueprints,bag:{}};
     if(World.validGymLevels(g.coop,m.gymLevels))g.coop.gymLevels=m.gymLevels;
     for(const tool of World.casters){
       const slot=World.spellSlot(tool);
       g.coop[slot]=World.canCast(g.coop,m[slot])?m[slot]:'pulse'
     }
     g.coop.hasHerbalist=m.hasHerbalist===true;
     World.setFood(g.coop,World.activeFood(m));
     g.coop.pack=Inventory.copy(m.pack);
     delete g.coop.pack.gearShared;
     g.coop.bag=Inventory.totals(g.coop.pack);
     for(const i of [...g.coop.pack.items,...Object.values(g.coop.pack.accessories||{})]){delete i.shared;delete i.personal}
     Inventory.selectWeapon(g.coop,g.coop.pack,g.coop.weapon,m.weaponId);
     g.updateVisitorVitals(joining);
     // A valid ready packet starts the visit. Publish the island only once.
     if(joining){sync.reset();share()}
     g.dirty(true);
   }
   if(m.type==='input')sync.receiveInput(m);
   if(m.type==='gesture')g.playGesture(m.name,true);
   if(m.type==='use'&&g.run&&(!m.scene||m.scene===g.w.map.id))g.interact(null,true,m.target);
   if(m.type==='cancelUse'&&g.run&&m.scene===g.w.map.id)g.cancelItemUse(true);
   if(m.type==='cancelGather'&&g.run&&m.scene===g.w.map.id)g.peer.gather=null;
   if(m.type==='endTalk'&&g.run&&m.scene===g.w.map.id&&g.coop?.talk&&g.w.objects[m.index]===g.coop.talk)
     g.endTalk(m.done===true,true);
   if(m.type==='use'&&!g.run&&m.scene==='home'){
     const door=g.nearbyTargets(g.peer).find(o=>World.isHomeDoor(o.kind)&&o.x===m.x&&o.z===m.z);
     if(door&&m.open===!door.open)g.interact(door,true)
   }
   if(m.type==='pack'&&g.run)g.bagOp(m.op,true);
   if(m.type==='takeLoot'&&g.run)g.takeLoot(m.op,true);
   if(m.type==='closeBox'&&g.coop)g.coop.searchKey=null;
   if(m.type==='heal'&&g.run)g.heal(true,m.id);
   if(m.type==='home'&&!g.run)sync.recall()
 }
 function receiveUpdate(m){
   if(m.type==='owner')g.peerSkin=parseSkin(m.skin);
   if(m.type==='model'&&Number.isInteger(m.id)&&m.id>=0&&m.id<1000000)party[m.id]=parseSkin(m.skin);
   if(m.type==='island')sync.receiveIsland(m);
   if((m.type==='start'||m.type==='end')&&g.s!==own&&Number.isSafeInteger(m.day)&&m.day>=1&&
       Number.isFinite(m.minute)&&m.minute>=0&&m.minute<1440){
     g.s.day=m.day;g.s.minute=m.minute
   }
   if(m.type==='start'||m.type==='resume'){
     const resume=m.type==='resume';
     if(resume&&(!Inventory.valid(m.base)||!Inventory.valid(m.pack)))return;
     if(!g.run){
       const map=Maps.find(t=>t.id===m.map);if(!map)return;
       sync.reset();g.start(map,true,m.rescue,m.includeKey,m.seed,resume);
       if(!g.run)return
     }
     if(!resume)return;
     g.closeSearch();g.menu('');
     applyLoadout(m,m.base);
     for(const id of m.diagrams||[])if(World.isDiagram(id)&&!World.diagramKnown(own,id))g.applyDiagram(id);
     g.dirty();return
   }
   if(m.type==='interrupt'&&g.run&&m.scene===g.w.map.id)g.interruptMenu();
   if(m.type==='talk'&&g.run&&m.scene===g.w.map.id){
     const npc=g.w.objects[m.index];
     if(npc?.kind==='npc'&&npc.giftText){g.talk=npc;g.menu('talk')}
   }
   if(m.type==='loadout'&&g.run&&Inventory.valid(m.pack)&&Inventory.valid(m.base)){
     applyLoadout(m,m.base);
     if(World.isDiagram(m.diagram))g.applyDiagram(m.diagram);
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
     if(World.isKnife(item?.k)&&m.left===item.n-1){
       Inventory.take(own.pack,item.k,1,item.id);own.bag[item.k]--
     }else if(item&&Inventory.spec[item.k].maxDurability&&
       (m.left===Inventory.durability(item)-1||World.weapons.includes(item.k)&&m.left===Inventory.durability(item)-2)){
       if(m.left)item.durability=m.left;
       else{Inventory.take(own.pack,item.k,1,item.id);own.bag[item.k]--}
       if(item.k==='collector')g.save()
     }
     return
   }
   if(m.type==='notice'&&typeof m.text==='string'){notify(m.text.slice(0,160),m.cue,typeof m.brief==='string'?m.brief:undefined);Sound.play(m.sound)}
   if(m.type==='frame')sync.receiveFrame(m);
   if(m.type==='end'&&g.run){
      sync.reset();
      const loot={};for(const k of World.expeditionLoot){
        if(Number.isInteger(m.loot?.[k])&&m.loot[k]>0)loot[k]=Math.min(m.loot[k],48*Inventory.spec[k].max)
      }
      if(Array.isArray(m.recovered))g.run.recovered=m.recovered;
      if(Inventory.valid(m.pack))g.run.pack=m.pack;
      applySupplies(m);
      g.settle(!!m.success,String(m.reason).slice(0,24),loot,Array.isArray(m.rescued)?m.rescued:[])
   }
 }
 function tick(dt,input){
   if(!role||!g.peer)return;
   if(g.reconnect){
     if(!g.restoring&&g.reconnect.until<=Date.now()){
       if(net.state?.online&&(g.reconnect.local||net.state.room?.mode==='p2p'))net.act('leave');
       state({room:null,requests:[],visits:[]})
     }
     return
   }
   sync.tick(dt,input,net.backlogged)
 }
 g.originalSkin=g.skin;g.share=share;g.send=sendEvent;
 if(g.guest)g.skin=guestSkin;
 net.start(state,receive,notify);
 return tick
};
