// Only actions travel upstream. The host resolves movement, encounters and extraction.
window.Coop=(g,net=Net)=>{
 const protocol=28; // Older hosts cannot target a spell change by weapon ID.
 const trace=g.trace=window.CoopTrace?.();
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
   // Lifetime starts on this device, so network delay never shortens a bubble.
   chat.bubbleUntil=(window.performance?.now()??0)+6000;
   messages.push({mine,name:mine?myName:peerName,text,until:chat.bubbleUntil});
   if(messages.length>60)messages.shift()
 }
 const chat=g.chat={
   messages:[],bubbleUntil:0,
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
 // A guest can rearrange the displayed grid immediately. Only the host
 // changes real cargo, even when a move splits or combines a stack.
 let packAck=0,nextMove=1;
 const moves=[];
 const rearranges=op=>op?.action==='move'||op?.action==='quickMove'||op?.action==='organize';
 function resetPack(){
   moves.length=0;packAck=0;nextMove=1;g.packPreview=null
 }
 function planMove(pack,op){
   if(op.action==='organize')return Inventory.organize(pack,own.weaponId);
   const i=pack.items.find(item=>item.id===op.id);
   if(!i||op.k!=null&&i.k!==op.k)return {error:'物品已变化'};
   return op.action==='move'?Inventory.move(pack,op):Inventory.quickInsert(pack,i.k,i.n,i.id)
 }
 function requestMove(op){
   const before=g.packPreview||g.pack(),result=planMove(before,op);
   if(result.error)return notify(result.error,{bag:null});
   const move={id:nextMove,op:{...op}};
   if(send('pack',move)===false)return;
   if(op.action==='organize')move.before=before;
   nextMove++;moves.push(move);
   g.packPreview=result.pack;g.dirty();Sound.play('click');return true
 }
 function acknowledgeMoves(ack,pack){
   if(!Number.isSafeInteger(ack)||ack>=nextMove)return;
   while(moves.length&&moves[0].id<=ack){
     const {before}=moves.shift();
     if(before)g.rebindOrganizedPack(before,pack)
   }
 }
 function syncPack(ack){
   // A frame sent before the move may still be in flight. Reapply just
   // the remaining requests to the new baseline, dropping rejected ones.
   acknowledgeMoves(ack,g.pack());
   g.packPreview=null;
   for(const {op} of moves){
     const result=planMove(g.packPreview||g.pack(),op);
     if(result.pack)g.packPreview=result.pack
   }
   g.dirty()
 }
 const sync=window.CoopSync(g,{send,snapshotSupplies,snapshotLoot,applySupplies,packAck:()=>packAck,syncPack,
   isDirect:()=>net.state?.room?.mode==='p2p'});
 // Grants belong only to this visit. Keep a single outstanding edit so a
 // delayed reply cannot overwrite a newer local move or be applied twice.
 let grant=0,visitSeq=0,reply=null,resumingItem=false;
 function clearVisit(){
   g.visitorPermissions={drop:false,pickup:false};
   grant=visitSeq=0;reply=null;resumingItem=g.visitorBusy=false
 }
 clearVisit();
 function permissions(){return {grant,permissions:g.visitorPermissions}}
 function applyPermissions(m){
   if(!Number.isSafeInteger(m.grant)||m.grant<grant||!m.permissions)return;
   grant=m.grant;
   const {drop,pickup}=m.permissions;
   g.visitorPermissions={drop:drop===true,pickup:pickup===true};
   if(!pickup&&!g.run&&g.container)g.closeSearch();
   g.dirty(true)
 }
 g.setVisitorPermission=(key,enabled)=>{
   if(role!=='host'||!g.peer||g.run||g.reconnect||!Object.hasOwn(g.visitorPermissions,key)||typeof enabled!=='boolean')return false;
   const next={...g.visitorPermissions,[key]:enabled};
   if(send('permissions',{grant:grant+1,permissions:next})===false)return false;
   grant++;g.visitorPermissions=next;
   if(key==='pickup'&&!enabled&&g.coop)g.coop.searchKey=null;
   g.dirty(true);return true
 };
 g.requestVisitItem=(action,op)=>{
   if(role!=='guest'||g.run||g.reconnect||!g.peer)return false;
   if(g.visitorBusy||g.p.itemUse){notify(g.visitorBusy?'正在同步背包':'请先停止当前动作');return false}
   if(!g.visitorPermissions[action==='drop'?'drop':'pickup'])return false;
   if(send('visitItem',{id:visitSeq+1,grant,action,op})===false)return false;
   g.visitorBusy=true;return true
 };
 function visitItem(m){
   if(g.run||!g.coop||m.id!==visitSeq+1||reply)return;
   const before=g.coop.pack;
   if(m.grant===grant)g.visitItem(m.action,m.op);
   else notifyGuest('岛主已调整访客权限，请重试');
   const result={id:++visitSeq};
   if(before!==g.coop.pack){
     result.pack=g.coop.pack;result.weapon=g.coop.weapon;result.weaponId=g.coop.weaponId;
     sync.sendIsland()
   }
   // If the link drops before the result arrives, replay it on rejoining
   // instead of repeating the drop or pickup against the changed ground.
   reply=result;g.visitorBusy=true;
   send('visitResult',result)
 }
 function notifyGuest(text){send('notice',{text,brief:text,cue:{bag:null},sound:'click'})}
 function visitResult(m){
   if(g.run||m.id!==visitSeq+1||!g.visitorBusy)return;
   if(m.pack){
     if(!Inventory.valid(m.pack))return;
     g.bindNewMounts(own.pack,m.pack);
     own.pack=m.pack;own.bag=Inventory.totals(own.pack);
     Inventory.selectWeapon(own,own.pack,m.weapon,m.weaponId);
     g.tool=own.weapon;g.changed();Sound.play('loot')
   }
   visitSeq=m.id;resumingItem=g.visitorBusy=false;send('visitAck',{id:visitSeq});
   if(m.rejoin)share()
 }
 function reset(){
   sync.reset();resetPack();models.clear()
 }
 function parseSkin(s){
   if(typeof s==='string'&&Object.hasOwn(Skins.presets,s))return Skins.presets[s];
   try{return Skins.parse(JSON.stringify(s))}catch{return Skins.builtins[0]}
 }
 function shareModel(id,skin){
   if(models.get(id)===skin)return;
   const sent=id==='owner'?send('owner',{skin,protocol,...permissions()}):send('model',{id,skin});
   if(sent!==false)models.set(id,skin)
 }
 function share(){
   if(!role||g.run)return;
   if(role==='guest'){
     const {weapon,weaponId,learned,gymLevels,blueprints,spell,bookSpell,pack}=own;
     // Keep home frames flowing during the ferry ride, but don't let the
     // host depart with a pack the visitor is still deciding whether to ship.
     const choosingDelivery=!!(g.returnCargo&&(g.crossing?.returning||g.paused));
     send('ready',{protocol,visitSeq,choosingDelivery,skin:g.mySkin,petKind:Pets.follower(own),hidden:sync.hiddenGear(),hasHerbalist:World.hasHerbalist(own),breadBuff:World.hasBread(own),dishBuff:own.dishBuff,weapon,weaponId,learned,gymLevels,
       routes:World.routeItems.filter(id=>World.charted(own,id)),diagrams:blueprints.filter(id=>Object.hasOwn(World.diagramTargets,id)),spell,bookSpell,pack})
   }else if(g.coop){
     shareModel('owner',g.mySkin);
     sync.sendIsland();
     for(const {id} of own.friends)shareModel(id,g.skin(id))
   }
 }
 // Build protocol payloads here so the simulation only reports the event.
 function sendEvent(type,data={},includeBase=true){
   if(g.awayGuest&&type!=='end')return false;
   const {run}=g,coop=g.coop||g.awayGuest?.coop;
   if(type==='pack'&&run&&g.guest&&rearranges(data.op))return requestMove(data.op);
   if(!run&&type==='contents')return send('visitBox',data);
   // Freeze the forecast at boarding, even if a front arrived after the last frame.
   if(type==='start'||type==='end')data={...data,day:g.s.day,minute:g.s.minute};
   if(type==='start'||type==='resume'){
     resetPack();
     const id=data.rescue?.characterId;
     if(id!=null)shareModel(id,g.skin(id));
     if(data.includeKey)shareModel(World.herbalist,g.skin(World.herbalist))
   }
   if(!['loadout','contents','resume','end'].includes(type))return send(type,data);
   const payload={...data,seed:run.seed,pack:coop.cargo,...snapshotLoot(coop)};
   if(packAck)payload.packAck=packAck;
   if(includeBase||type==='end'||type==='resume')payload.base=coop.pack;
   if(type==='resume')payload.protocol=protocol;
   if(type==='end'||type==='resume')Object.assign(payload,snapshotSupplies(coop));
   else Object.assign(payload,{gear:coop.weapon,weaponId:coop.weaponId});
   const sent=send(type,payload);
   if(sent!==false&&(type==='loadout'||type==='contents'))sync.loadoutSent(payload);
   return sent
 }
 function suspend(local,remaining=Game.reconnectMs){
   if(!role||!g.peer&&!g.awayGuest)return;
   const until=Math.min(Date.now()+remaining,g.reconnect?.until??Infinity,g.awayGuest?.until??Infinity);
   if(role==='host'&&!local){
     g.reconnect=null;
     if(g.awayGuest){g.awayGuest.until=until;return}
     trace?.status('disconnect');
     reset();g.parkGuest(until);g.save();
     notify('访客掉线，你可以继续游戏。对方可在 3 分钟内重连。',{people:null},'访客掉线，可继续游戏');
     return
   }
   if(g.reconnect){
     g.reconnect.until=until;
     g.reconnect.local=local;
     return
   }
   g.reconnect={until,local};
   trace?.status('disconnect');
   g.remote={cancelAttack:true};reset();
   g.closeSearch();g.menu('');g.save()
 }
 function resumeParty(){
   trace?.status('reconnect');
   g.reconnect=null;g.resumeRole='';
   if(g.awayGuest){
     g.peer=g.run?g.awayGuest.peer:g.visitor();
     g.coop=g.run?g.awayGuest.coop:null;
     g.awayGuest=null
   }
   reset();g.remote={cancelAttack:true};
   if(g.run&&role==='host'&&g.coop){
     sendEvent('resume',{...g.raidInfo(),diagrams:g.coop.blueprints})
   }else if(!g.run){
     resumingItem=g.guest&&g.visitorBusy;
     g.coop=null;share()
   }
   g.save();notify('已重新连接，继续行动')
 }
 // A new solo voyage must not inherit an old room or a guest's cargo.
 g.endVisit=()=>{
   g.expiredRoom=g.roomKey;
   net.act('leave');
   state({room:null,requests:[],visits:[]})
 };
 function state(n){
   if(n.takenOver){
     g.profile?.stop();
     if(role){g.restoring=true;suspend(true)}
     return
   }
   if(n.online===false&&role){
     // Net.start publishes an empty state before checking the saved room.
     // A parked guest's expired seat must not forfeit the host's own trip.
     if(!g.awayGuest||n.id!=='')suspend(true);
     return
   }
   let next=n.room?.role||'';
   if(next&&((g.expiredRoom&&n.room.key===g.expiredRoom)||(role&&g.roomKey&&n.room.key!==g.roomKey))){net.act('leave');next=''}
   const expired=(g.reconnect||g.awayGuest)?.until<=Date.now();
   // A background tab can receive a late channel-open event before its next tick.
   if(expired&&next&&(g.awayGuest||g.reconnect?.local||n.room.mode==='p2p')){net.act('leave');next=''}
   // Membership is established before WebRTC. Do not spawn a visitor,
   // exchange packs or resume the simulation until both ends are ready.
   if(next&&n.room.mode==='p2p'&&n.room.link!=='open'){
     if(role&&(g.peer||g.awayGuest))suspend(false,n.room.away?n.room.remaining:undefined);
     else if(g.run)net.act('leave');
     else g.menu('net');
     g.dirty(true);return
   }
   const returning=next&&role===next&&(g.reconnect||g.awayGuest||generation!==(n.room.generation||0));
   if(next){
     g.roomKey=n.room.key;generation=n.room.generation||0;
     myName=n.name?.trim()||'岛民';peerName=n.room.peer.name||'队友'
   }
   if(role!==next){
     if(role)trace?.stop();
     chat.messages=[];chat.bubbleUntil=0;
     clearVisit();
     reset();
     if(!next){
       const local=g.reconnect?.local;
       if(expired)g.expiredRoom=g.roomKey;
       g.reconnect=g.awayGuest=null;g.roomKey=null;g.resumeRole='';
       if(g.run&&(g.guest||local))g.settle(false,expired||local?'断线超时，已放弃行动':'联机中断，行动结束',g.run.loot);
       if(g.guest){
         g.closeSearch();
         g.practice=null;g.fieldJobs.clear();g.guest=false;g.s=own;g.p=g.actor(0,1,World.health(own),own);
         g.setCropsAway('visit',false);
         g.skin=g.originalSkin;g.w=World.home(own);g.locals=[];g.tool=own.weapon;
       }
       g.peer=null;g.peerSkin=null;g.coop=null;g.remoteHand=g.remoteGear=g.remoteVisibility=null;g.remote=null;
       if(g.run)g.save();
       notify(g.run?'同伴已离开，可独自继续':'已结束联机');
     }else{
       if(g.run){net.act('leave');return}
       trace?.start(next,n.room.mode,protocol);
       g.finishHomeLoot();g.cancelWork();g.practice=null;g.guest=next==='guest';g.peer=g.visitor();g.remote={};g.peerSkin=Skins.builtins[1];g.menu('');
       if(g.guest){g.setCropsAway('visit',true);party=[];g.locals=[];g.skin=guestSkin;g.tool=own.weapon}
       notify(g.guest?'正在拜访 '+n.room.peer.name:'欢迎 '+n.room.peer.name+' 来访');Sound.play('friend')
     }
     role=next;if(role)share()
   }
   if(next&&trace&&!trace.joined)trace.start(next,n.room.mode,protocol);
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
     notify((added.length===1?added[0]:'有 '+added.length+' 条新申请')+'，按 '+(g.bindings?.label('KeyN')||'N')+' 查看');
     Sound.play('friend')
   }
   g.dirty(true)
 }
 function snapshotLoot(coop=g.coop){
   const {loot={},knifeLoot={},recovered=[]}=coop;
   return {loot,knifeLoot,recovered}
 }
 function snapshotSupplies(coop=g.coop){
   const {weapon,weaponId,spell,bookSpell,bag}=coop;
   return {gear:weapon,weaponId,spell,bookSpell,breadBuff:World.hasBread(coop),dishBuff:coop.dishBuff??null,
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
   // The host may have finished a merge just before the link went down.
   if(m.type==='resume')g.rebindOrganizedPack(g.run.pack,m.pack);
   g.run.recovered=Array.isArray(m.recovered)?m.recovered:[];
   g.bindNewMounts(g.run.pack,m.pack);
   g.run.pack=m.pack;g.run.loot=m.loot||{};g.run.knifeLoot=m.knifeLoot||{};
   if(base){
     own.pack=base;own.bag=Inventory.totals(base);
     applySupplies(m);
     if(m.type!=='end')g.save()
   }else applySupplies(m);
   if(m.type==='end'){
     acknowledgeMoves(m.packAck,m.pack);
     resetPack();return
   }
   syncPack(m.packAck)
 }
 function receive(m){
   if(!m||!role||!g.peer||g.reconnect)return;
   if(m.type==='chat'){
     const text=chatText(m.text);
     if(text&&chat.available)appendChat(text,false);
     return
   }
   if((!g.run&&m.type===(role==='host'?'ready':'owner')||role==='guest'&&m.type==='resume')&&m.protocol!==protocol){
     notify('联机版本不一致，请双方刷新页面后重新拜访');
     net.act('leave');return
   }
   if(role==='host')return receiveAction(m);
   receiveUpdate(m)
 }
 function receiveAction(m){
   if(m.type==='resync')return sync.resync();
   if(m.type==='visitItem')return visitItem(m);
   if(m.type==='visitAck'&&reply&&m.id===reply.id){reply=null;g.visitorBusy=false;return}
   // Visitors own their pack on the island. Mirror a lit torch's wear
   // without resending the whole pack and custom character every second.
   if(m.type==='wear'&&!g.run&&g.coop&&!g.visitorBusy&&m.k==='torch'){
     const item=g.coop.pack.items.find(i=>i.k===m.k&&i.id===m.id);
     if(item&&(item.id===g.coop.weaponId||item.id===g.coop.offhandId)&&m.left>0&&
        (m.left===Inventory.durability(item)-1||m.left===Inventory.durability(item)-2))item.durability=m.left;
     return
   }
   if(m.type==='ready'&&!g.run){
     if(reply&&m.visitSeq===reply.id-1)return send('visitResult',{...reply,rejoin:true});
     if(m.visitSeq!==visitSeq)return;
     reply=null;g.visitorBusy=false;
     if(!Inventory.valid(m.pack)){
       g.coop=null;notify('请确认双方使用相同背包版本');return
     }
     const joining=!g.coop;
     g.peerSkin=parseSkin(m.skin);
     sync.receiveVisibility(m.hidden);
     const blueprints=Array.isArray(m.diagrams)?m.diagrams.filter(id=>Object.hasOwn(World.diagramTargets,id)):[];
     if(Array.isArray(m.routes))blueprints.push(...World.routeItems.filter(id=>m.routes.includes(id)));
     const learned=Array.isArray(m.learned)?World.migrateSkills(m.learned):[];
     g.coop={searchKey:g.coop?.searchKey,weapon:World.isCombatTool(m.weapon)?m.weapon:'unarmed',learned:World.validSkills(learned,blueprints)?learned:[],blueprints,bag:{}};
     if(World.validGymLevels(g.coop,m.gymLevels))g.coop.gymLevels=m.gymLevels;
     for(const tool of World.casters){
       const slot=World.spellSlot(tool);
       g.coop[slot]=World.canCast(g.coop,m[slot])?m[slot]:'pulse'
     }
     g.coop.hasHerbalist=m.hasHerbalist===true;
     if(Pets.known(m.petKind))g.coop.petKind=m.petKind;
     g.coop.choosingDelivery=m.choosingDelivery===true;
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
   if(m.type==='pack'&&g.run){
     if(rearranges(m.op)){
       if(m.id!==packAck+1)return;
       // Even a rejection must acknowledge the request so its preview ends.
       packAck=m.id
     }
     // The next input can cast before a regular frame. Confirm the spell
     // on the actual weapon so prediction uses the same copy as the host.
     if(g.bagOp(m.op,true)&&m.op.action==='spell')sendEvent('loadout',snapshotSupplies())
   }
   if(m.type==='takeLoot'&&g.run)g.takeLoot(m.op,true);
   if(m.type==='closeBox'&&g.coop)g.coop.searchKey=null;
   if(m.type==='heal'&&g.run)g.heal(true,m.id);
   if(m.type==='home'&&!g.run)sync.recall()
 }
 function receiveUpdate(m){
   // A delayed reply from the previous trip must never settle or replace
   // the inventory on a new departure, even on the same map.
   if((m.type==='end'||m.type==='loadout'||m.type==='contents')&&m.seed!==g.run?.seed)return;
   if(m.type==='owner'){
     // Only the reconnect handshake can confirm there was no pending
     // reply. A skin change also sends "owner" while an edit is in flight.
     if(resumingItem)resumingItem=g.visitorBusy=false;
     g.peerSkin=parseSkin(m.skin);applyPermissions(m)
   }
   if(m.type==='permissions'&&!g.run)return applyPermissions(m);
   if(m.type==='visitResult')return visitResult(m);
   if(m.type==='visitClose'&&!g.run&&m.key===g.container?.key){g.closeSearch();g.dirty();return}
   if(m.type==='model'&&Number.isInteger(m.id)&&m.id>=0&&m.id<1000000)party[m.id]=parseSkin(m.skin);
   if(m.type==='island')sync.receiveIsland(m);
   if((m.type==='start'||m.type==='end')&&g.s!==own&&Number.isSafeInteger(m.day)&&m.day>=1&&
       Number.isFinite(m.minute)&&m.minute>=0&&m.minute<1440){
     g.s.day=m.day;g.s.minute=m.minute
   }
   if(m.type==='start'||m.type==='resume'){
     const resume=m.type==='resume';
     if(resume&&(!Inventory.valid(m.base)||!Inventory.valid(m.pack)))return;
     if(!g.run||resume)resetPack();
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
   if((m.type==='browse'||m.type===(g.run?'contents':'visitBox'))&&(g.run||g.visitorPermissions.pickup)){
     const box=m.box;
     if(!Number.isSafeInteger(box?.key)||!Number.isSafeInteger(box.rev)||!box.goods||!Inventory.valid(box.grid,box.goods,true)||
       !Object.entries(box.goods).every(([k,n])=>Object.hasOwn(Inventory.spec,k)&&Number.isSafeInteger(n)&&n>0))return;
     if(!g.run&&!(box.nearby||box.packKey))return;
     if(m.type==='browse'){
       g.container=box;g.menu('search')
     }else if(!g.run){
       if(box.key===g.container?.key&&box.rev>g.container.rev){
         g.container=box.nearby&&!box.grid.items.length?null:box;g.dirty()
       }
     }else if(Inventory.valid(m.pack)){
       // The host may acknowledge a deposit after the guest closed the panel.
       // Apply inventory state in message order without reopening the old box.
       if(box.key===g.container?.key&&box.rev>g.container.rev)g.container=box.nearby&&!box.grid.items.length?null:box;
       applyLoadout(m,Inventory.valid(m.base)?m.base:null);
       Sound.play('loot');g.dirty()
     }
     return
   }
   // Only equipment brought from home needs wear mirrored to the base pack.
   if(m.type==='wear'&&g.run){
     const item=own.pack.items.find(i=>i.id===m.id&&i.k===m.k);
     if(item?.coating&&m.coating===item.coating-1&&!World.recoverable(item.k)){
       if(m.coating)item.coating=m.coating;
       else delete item.coating;
       return
     }
     if(!Number.isInteger(m.left)||m.left<0)return;
     if((World.recoverable(item?.k)||item?.k==='poisonPotion')&&m.left===item.n-1){
       Inventory.take(own.pack,item.k,1,item.id);own.bag[item.k]--
     }else if(item&&Inventory.spec[item.k].maxDurability&&
       (m.left===Inventory.durability(item)-1||World.weapons.includes(item.k)&&m.left===Inventory.durability(item)-2)){
       if(m.left)item.durability=m.left;
       else{Inventory.take(own.pack,item.k,1,item.id);own.bag[item.k]--}
       if(item.k==='collector')g.save()
     }
     return
   }
   if(m.type==='notice'&&typeof m.text==='string'){
     const text=m.text.slice(0,160);
     notify(m.hasKeys?g.bindings.hint(text):text,m.cue,typeof m.brief==='string'?m.brief:undefined);
     Sound.play(m.sound)
   }
   if(m.type==='frame')sync.receiveFrame(m);
   if(m.type==='end'&&g.run&&Inventory.valid(m.pack)&&Inventory.valid(m.base)){
     sync.reset();
     applyLoadout(m,m.base);
     // An extraction can overtake the next frame after a drop, swap or shot.
     // Count only the extra items actually present in the final guest pack.
     const loot={};
     for(const [k,n] of Object.entries(Inventory.totals(m.pack))){
       const found=n-(own.bag[k]||0);
       if(found>0)loot[k]=found
     }
     g.settle(!!m.success,String(m.reason).slice(0,24),loot,Array.isArray(m.rescued)?m.rescued:[])
   }
 }
 function tick(dt,input,defer=false){
   if(!role)return;
   const waiting=g.reconnect||g.awayGuest;
   if(waiting){
     if(!g.restoring&&waiting.until<=Date.now()){
       if(net.state?.online&&(waiting.local||net.state.room?.mode==='p2p'))net.act('leave');
       state({room:null,requests:[],visits:[]})
     }
     return
   }
   if(!g.peer)return;
   const busy=net.backlogged;
   if(!trace?.active)return sync.tick(dt,input,defer||busy);
   const t=performance.now();
   if(busy)trace.count('backloggedTicks');
   sync.tick(dt,input,defer||busy);
   trace.cost('sync',t)
 }
 g.originalSkin=g.skin;g.share=share;g.send=sendEvent;
 if(g.guest)g.skin=guestSkin;
 net.start(state,receive,notify,trace);
 return tick
};
