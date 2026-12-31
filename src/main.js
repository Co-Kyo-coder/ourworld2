(async()=>{
 'use strict';
 const $=id=>document.getElementById(id),canvas=$('scene');
 // All in-game drags use pointer events. Native text or image drags can
 // otherwise cancel a gesture as it crosses a label or inventory icon.
 document.addEventListener('dragstart',e=>e.preventDefault(),true);
 document.addEventListener('selectstart',e=>{
   const el=e.target.nodeType===3?e.target.parentElement:e.target;
   if(el?.tagName!=='INPUT'&&el?.tagName!=='TEXTAREA'&&!el?.isContentEditable)e.preventDefault()
 },true);
 const models=s=>Object.values(s.appearances);
 function boot(title,detail='',actions=[]){
   $('veil').hidden=false;
   const panel=$('panel');
   panel.innerHTML='<h2></h2><p></p><div class="row"></div>';
   panel.querySelector('h2').textContent=title;
   panel.querySelector('p').textContent=detail;
   return new Promise(resolve=>actions.forEach((text,i)=>{
     const button=document.createElement('button');
     button.className='btn'+(i?'':' primary');button.textContent=text;
     button.onclick=()=>resolve(i);
     panel.querySelector('.row').append(button)
   }))
 }
 let profile;
 try{
   boot('潮汐小岛','正在读取存档…');
   const account=await Net.prepare();
   if(account){
     profile=await Cloud.open(account);
     let local;
     if(!profile.island)try{local=Game.decode(JSON.parse(localStorage.getItem(Game.SAVE)),true)}catch{}
     if(local&&!local.expedition){
       const start=await boot('第一次保存到此账号',account.label+' · 这台设备上有一座第 '+local.day+' 天的岛。可以复制进度和角色到服务器，游客原档会保留。',['复制这座岛','从新岛开始']);
       if(!start){
         boot('正在复制岛屿和角色…');
         if(await PortraitStore.restore(models(local)))throw Error('本地角色附件缺失');
         profile.island=local;
         profile.save(local);
         if(!await profile.flush())throw Error('无法同步旧岛')
       }
     }
   }
 }catch{
   await boot('未能读取或同步存档','请检查网络和登录状态。为保护已有进度，游戏已暂停。',['重新读取']);
   location.reload();return
 }
 $('veil').hidden=true;$('panel').replaceChildren();
 const g=Game.create(canvas,{resume:true,profile});
 const missing=!profile&&models(g.own).some(s=>s.portraitId)&&await PortraitStore.restore(models(g.own));
 const ui=Interface(g,clear);
 if(profile){
   let syncTimer;
   profile.onStatus=(message,problem,saving)=>{
     clearTimeout(syncTimer);
     if($('saveStatus'))$('saveStatus').textContent=message;
     const alert=$('syncAlert');
     if(saving){
       syncTimer=setTimeout(()=>{
         alert.className='saving';alert.textContent='正在上传存档和角色，请先别关闭页面';alert.hidden=false
       },750)
     }else{
       alert.className=problem?'':'saving';
       alert.textContent=message;
       if(problem)alert.hidden=false;
       else if(!alert.hidden)syncTimer=setTimeout(()=>alert.hidden=true,1500)
     }
   };
   Net.auth.flush=async()=>g.save()&&await profile.flush()
 }
 if(missing)ui.notice('部分外观附件缺失，请检查备份');
 const network=Coop(g);
 if(!g.own.story&&!g.run)ui.open('arrival');
 else if(g.expiredRaid)ui.open('result');
 else if(Net.returning&&!g.run)ui.open('net');
 if(g.run)Sound.scene(g.w.theme);
 const relink=$('relink');
 $('linkRetry')?.addEventListener('click',()=>{
   if(g.reconnect&&Net.state.room?.link==='failed')Net.act('retry')
 });
 $('linkLeave')?.addEventListener('click',()=>{
   if(!g.reconnect||g.restoring||Net.state.room?.mode!=='p2p')return;
   if(g.run&&!confirm(g.guest?'退出房间将放弃本次远征，遗失所有携带物品和装备。确定退出？':
     '结束联机后你将独自继续远征，同伴会遗失携带物品。确定结束联机？'))return;
   Net.act('leave')
 });
 function linkStatus(){
   const r=g.reconnect;
   if(!r){if(!relink.hidden){relink.hidden=true;delete relink.dataset.time;clear()}return}
   if(relink.hidden){clear();document.activeElement?.blur();relink.hidden=false}
   const left=Math.max(0,Math.ceil((r.until-Date.now())/1000));
   const time=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
   const room=Net.state.room,direct=!g.restoring&&room?.mode==='p2p'&&!room.away;
   const failed=direct&&room.link==='failed';
   const status=[time,g.restoring,r.local,!!g.run,direct,failed].join('/');
   if(relink.dataset.time===status)return;
   relink.dataset.time=status;
   $('linkActions').hidden=!direct;
   $('linkRetry').hidden=!failed;
   $('linkTitle').textContent=g.restoring?'好友码已在另一页面登录':failed?'P2P 直连已断开':
     direct?'正在重新建立直连…':r.local?'正在重新连接':'正在等待同伴重连';
   $('linkTime').textContent=g.restoring?'':time;
   $('linkHint').textContent=g.restoring?'请在新页面继续游戏。':!g.run?(failed?'请重试直连，或退出后重新申请拜访。':'连接恢复后自动返回房间。'):
     '倒计时结束前未能恢复，将遗失所有携带物品和装备。'
 }
 let last=performance.now(),saving=0,held=new Set(),aim=null,dash=false,jump=false,click=false,offset=null,joystick=[0,0],auto=false;
 // Accumulate key time between frames too. A tap gives fine control, and
 // releasing a key stops the camera without snapping to a compass heading.
 let turnAt=0,turnStart=0,pendingTurn=0;
 let tap=false,tapAim=null,cancelAttack=false;
 let altTap=false,altClick=false,altAuto=false;
 const dual=()=>!!g.own.offhand&&(!!g.run||g.heldWeapon()===g.own.weapon);
 function orbit(now){
   const dir=Number(held.has('KeyE'))-Number(held.has('KeyQ'));
   if(dir){
     const t=Math.max(0,now-turnStart)/1000;
     const elapsed=Math.min(.075,Math.max(0,now-turnAt)/1000);
     pendingTurn+=dir*elapsed*(30+24*Math.min(1,t/.18))/90
   }
   turnAt=now
 }
 Sound.set(g.own.audio);
 const keys={KeyC:'skins',KeyB:'bag',KeyM:'sail',KeyN:'net',KeyI:'friends',KeyV:'house',KeyL:'quests',KeyP:'phone',Tab:'map'};
 // Only the input that started this particular job can sustain or cancel it.
 let press=null;
 function releaseWork(){
   if(press?.paint)g.painting=false;
   else if(press&&press.task===g.task&&!g.task.hit)g.cancelWork();
   press=null
 }
 function beginPress(e,action){
   if(press?.paint)releaseWork();
   const before=g.task;
   action();
   if(g.task===before||!g.task?.hold)return;
   press={task:g.task,id:e?.pointerId,button:e?.button,element:e?.currentTarget};
   if(e&&e.currentTarget!==canvas){
     // The tutorial prompt collapses once work starts. Keep its press area.
     press.bounds=e.currentTarget.getBoundingClientRect();
     e.currentTarget.setPointerCapture(e.pointerId)
   }
 }
 function clear(){releaseWork();cancelAttack=true;held.clear();dash=jump=tap=altTap=false;pendingTurn=0;click=altClick=auto=altAuto=false;tapAim=aim=null;offset=g.pointerEvent=null;joystick=[0,0];$('joystick').firstChild.style.transform=''}
 const crossing=window.Ferry?.create(g,clear);
 if(crossing)g.crossing=crossing;
 function act(e){if(!g.inputLocked&&!g.counter&&!g.view.counterLayout)beginPress(e,()=>g.useNearby())}
 document.addEventListener('keydown',e=>{
   if(g.reconnect||g.restoring)return;
   if(crossing?.active){
     if(e.code==='Escape'&&!e.repeat)crossing.jump();
     e.preventDefault();return
   }
   if(ui.captureKey?.(e))return;
   if(e.isComposing||e.keyCode===229||e.ctrlKey||e.metaKey||e.altKey)return;
   if(ui.chat?.keydown(e))return;
   const code=g.bindings.code(e.code);
   if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)&&code!=='Escape'&&!(code==='F8'&&e.code==='F8'))return;
   Sound.unlock();
   if(['Space','Tab','ArrowUp','ArrowRight','ArrowLeft','ArrowDown','Backspace'].includes(e.code)||/^F\d+$/.test(e.code)&&code)e.preventDefault();
   if(e.repeat)return;
   if(code==='F9'&&g.trace?.mark())return g.notice('已标记卡顿，联机面板可导出记录');
   if(!$('gestureMenu').hidden){
     if(code==='Escape')return ui.closeGestures();
     if(/^Digit[1-9]$/.test(e.code))return ui.chooseGesture(+e.code.slice(-1)-1);
     if(code==='KeyG')return ui.toggleGestures();
     ui.closeGestures()
   }
   if(g.counter&&ui.page==='meet'&&/^Digit[1-9]$/.test(e.code))return ui.pick(+e.code.slice(-1));
   if(!code)return;
   if(code==='F8'&&g.canGodMode()){
     e.preventDefault();return ui.toggleGodMode()
   }
   if(code==='KeyG'&&!g.inputLocked)return ui.toggleGestures();
   if(g.counter&&code!=='Escape'){
     if(ui.page==='talk'&&['KeyF','Space','Enter'].includes(code)){e.preventDefault();ui.advanceTalk()}
     else if(code==='KeyF')ui.open('');
     else if(/^Key[WASD]$|^Arrow/.test(code))held.add(code);
     return
   }
   if((ui.page==='search'||ui.page==='paper')&&code==='KeyF'){clear();ui.open('');return}
   if((ui.page==='bag'||ui.page==='search')&&code==='KeyR'){e.preventDefault();ui.rotate();return}
   if(code==='Escape'){
     if((ui.page==='bag'||ui.page==='search')&&ui.cancelBatch()){e.preventDefault();return}
     if(g.p.itemUse){e.preventDefault();g.cancelItemUse();return}
     if(!g.inputLocked&&g.fishing)return g.cancelWork();
     if(!ui.page&&(g.tool==='hammer'||g.tool==='terraform'))return g.select(g.own.weapon);
     if(!g.inputLocked&&(g.carry||g.task||g.p.gather||g.display||g.confirmBreak))return g.cancelWork();
     clear();ui.open(ui.page?'':'help');return
   }
   if(keys[code]){const page=(g.run&&code==='KeyM')?'map':keys[code];clear();ui.open(ui.page===page?'':page);return}
   if(g.inputLocked)return;
   if(code==='KeyQ'||code==='KeyE'){turnStart=performance.now();orbit(turnStart)}
   held.add(code);
   if(code==='ShiftLeft'||code==='ShiftRight')dash=true;
   if(code==='Space')jump=true;
   if(code==='KeyJ')tap=true;
   if(code==='KeyK'&&dual())altTap=true;
   if(code==='KeyF'){act();if(g.inputLocked)clear()}
   if(code==='KeyR'&&!g.run){
     if(g.canTurnPlacement())return g.rotatePlacement();
     g.guest?g.send('home'):g.action('home')
   }
   if(code==='KeyH')g.heal();
   if(/^Digit[0-9]$/.test(code)||code==='KeyX'||code==='KeyZ'&&g.run)ui.slot(code.slice(-1))
 });
 addEventListener('keyup',e=>{
   const code=g.bindings.code(e.code);
   if(code==='KeyF'&&press&&press.id===undefined)releaseWork();
   if(code==='KeyQ'||code==='KeyE')orbit(performance.now());
   held.delete(code)
 });
 addEventListener('blur',clear);
 function saveBeforeLeaving(){
   if(ui.page!=='arrival'||g.own.setup?.step>1||models(g.own).length)g.save(true)
 }
 // Another guest tab may have cleared this island while this page was hidden.
 if(!profile)addEventListener('storage',e=>{
   if(e.key!==Game.SAVE||e.newValue!==null||e.storageArea!==localStorage||g.restoring)return;
   g.restoring=true;location.reload()
 });
 addEventListener('pagehide',saveBeforeLeaving);
 document.addEventListener('visibilitychange',()=>{
   g.trace?.visibility(document.hidden);
   g.setCropsAway('hidden',!!document.hidden);
   clear();last=performance.now();if(document.hidden)saveBeforeLeaving()
 });
 document.addEventListener('pointerdown',e=>{
   Sound.unlock();
   if(!e.target.closest('#gestureMenu,#gestureToggle'))ui.closeGestures()
 },{passive:true});
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 function wheel(e){
   e.preventDefault();
   if(!e.deltaY||g.inputLocked||ui.chat?.writing||g.view.counterLayout||g.counter||g.reconnect)return;
   if(!e.ctrlKey&&ui.cycleInteraction(Math.sign(e.deltaY)))return;
   g.view.zoom(e.deltaY<0?1.1:1/1.1)
 }
 canvas.addEventListener('wheel',wheel,{passive:false});
 $('prompt').addEventListener('wheel',wheel,{passive:false});
 // Sample the projected faces along quick strokes, including the short
 // risers between stair treads. Never bridge a gap with invented world cells.
 function paintTo(e,r){
   const from=press.point;
   const dx=e.clientX-from.clientX,dy=e.clientY-from.clientY;
   const steps=Math.min(96,Math.ceil(Math.hypot(dx*(canvas.width||r.width)/r.width,dy*(canvas.height||r.height)/r.height)/5));
   for(let i=1;i<steps;i++){
     const point={clientX:from.clientX+dx*i/steps,clientY:from.clientY+dy*i/steps};
     g.continuePaint(g.view.pointer(point,g.p.y))
   }
   press.point=e;
   g.continuePaint(g.view.pointer(e,g.p.y))
 }
 canvas.addEventListener('pointermove',e=>{
   if(press?.paint&&press.id!==e.pointerId)return;
   offset=e;if(click||altClick)aim=g.view.pointer(e,g.p.y).aim
 });
 canvas.addEventListener('pointerleave',e=>{
   if(press?.paint&&press.id!==e.pointerId)return;
   if(press?.element===canvas&&press.id===e.pointerId)releaseWork();
   offset=null;g.pointerEvent=null
 });
 addEventListener('pointermove',e=>{
   if(!press||press.id!==e.pointerId)return;
   const r=press.bounds||canvas.getBoundingClientRect();
   if(!(e.buttons&(press.button===2?2:1))||e.clientX<r.left||e.clientX>=r.right||
      e.clientY<r.top||e.clientY>=r.bottom)return releaseWork();
   if(press.paint&&g.painting)paintTo(e,r)
 });
 canvas.addEventListener('pointerdown',e=>{
   if(g.inputLocked||g.counter||g.view.counterLayout||![0,2].includes(e.button))return;
   if(press?.paint&&press.id!==e.pointerId)return;
   if(e.button===2&&g.display)return g.dropCollectible();
   const plane=e.button===2&&g.tool==='pick'&&g.p.y<=-3;
   const tile=g.view.pointer(e,g.p.y,plane);
   if(g.run||g.heldWeapon()&&!g.task&&!g.carry&&!g.display){
     if(e.button===2&&!dual())return act(e);
     offset=e;tapAim=aim=tile.aim;
     if(e.button===2)altTap=altClick=true;
     else tap=click=true;
     return
   }
   if(g.guest)return;
   if(e.button===2&&World.isCombatTool(g.tool))return act(e);
   if(!e.button&&g.tool==='terraform'&&!g.display){
     releaseWork();
     g.beginWork(tile);offset=e;
     if(g.finishType){
       g.painting=true;
       press={paint:true,element:canvas,id:e.pointerId,button:0,point:e}
     }
     return
   }
   beginPress(e,()=>g.beginWork(tile,e.button===2));offset=e
 });
 // Mouse chords only send pointerdown for the first button and pointerup for
 // the last. Mouse events supply the intermediate press and release edges.
 canvas.addEventListener('mousedown',e=>{
   if(!dual()||g.inputLocked||g.counter||g.display||!(click||altClick))return;
   if(e.button===2&&!altClick)altTap=altClick=true;
   else if(e.button===0&&!click)tap=click=true;
   else return;
   offset=e;tapAim=aim=g.view.pointer(e,g.p.y).aim
 });
 function releaseAttack(e){
   if(e.button===0&&click)click=false;
   else if(e.button===2&&altClick)altClick=false;
   else return;
   if(!g.inputLocked)tapAim=g.view.pointer(e,g.p.y).aim;
   if(!click&&!altClick)aim=null
 }
 addEventListener('mouseup',releaseAttack);
 addEventListener('pointerup',e=>{
   if(press?.id===e.pointerId&&press.button===e.button)releaseWork();
   releaseAttack(e)
 });
 addEventListener('lostpointercapture',e=>{if(press?.id===e.pointerId)releaseWork()});
 addEventListener('pointercancel',e=>{if(!press||press.id===e.pointerId)clear()});
 const joy=$('joystick');
 function steer(e){
   const r=joy.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
   const f=Math.max(1,Math.hypot(x,y)/30);
   joystick=f===1&&Math.hypot(x,y)<7?[0,0]:[x/30/f,y/30/f];
   joy.firstChild.style.transform='translate('+x/f+'px,'+y/f+'px)'
 }
 joy.onpointerdown=e=>{joy.setPointerCapture(e.pointerId);steer(e)};
 joy.onpointermove=e=>{if(joy.hasPointerCapture(e.pointerId))steer(e)};
 joy.onlostpointercapture=()=>{joystick=[0,0];joy.firstChild.style.transform=''};
 $('dodge').onpointerdown=()=>dash=true;
 $('jump').onpointerdown=()=>jump=true;
 $('attack').onpointerdown=e=>{tap=auto=true;e.currentTarget.setPointerCapture(e.pointerId)};
 $('attack').onlostpointercapture=()=>auto=false;
 const altButton=$('altAttack');
 altButton.onpointerdown=e=>{if(dual()){altTap=altAuto=true;e.currentTarget.setPointerCapture(e.pointerId)}};
 altButton.onlostpointercapture=()=>altAuto=false;
 for(const id of ['use','prompt']){
   const button=$(id),active=()=>id==='use'||button.classList.contains('guided');
   button.onpointerdown=e=>{if(e.button===0&&active())act(e)};
   button.onclick=e=>{if(e.detail===0&&active())act()}
 }
 // Only setup, save replacement and trip results can freeze solo play.
 // Inventory, search and all other gameplay panels leave combat live.
 let pausedWorld,pausedAge=0;
 addEventListener('resize',()=>{pausedWorld=null});
 function frame(now){
   const trace=g.trace?.active?g.trace:null;
   trace?.begin(g);
   const elapsed=Math.max(.001,(now-last)/1000),dt=Math.min(.05,elapsed);last=now;
   if(crossing?.render(dt)){
     trace?.phase('draw');
     requestAnimationFrame(frame);return
   }
   const inputLocked=g.inputLocked||ui.chat?.writing;
   if(inputLocked)clear();
   const controlsLocked=inputLocked||g.counter||g.view.counterLayout;
   if(press?.paint){
     if(!g.painting||controlsLocked||g.run||g.guest||g.reconnect||g.restoring||g.tool!=='terraform'||g.display)releaseWork();
     else g.continuePaint(g.view.pointer(press.point,g.p.y))
   }else if(press&&(controlsLocked||press.task!==g.task||g.task.hit||
      press.id===undefined&&!held.has('KeyF')))releaseWork();
   if(!controlsLocked){
     orbit(performance.now());
     if(pendingTurn){g.view.rotate(g,pendingTurn,true);pendingTurn=0}
   }
   let x=+held.has('KeyD')-held.has('KeyA')+Number(held.has('ArrowRight'))-held.has('ArrowLeft')+joystick[0];
   let y=+held.has('KeyS')-held.has('KeyW')+Number(held.has('ArrowDown'))-held.has('ArrowUp')+joystick[1];
   const [vx,vz]=g.view.movement(x,y);
   const secondary=dual();
   if(altButton.hidden===secondary)altButton.hidden=!secondary;
   if(!secondary){
     if(altClick&&!click)aim=null;
     altClick=altAuto=altTap=false
   }
   if(!controlsLocked&&(click||altClick)&&offset)aim=g.view.pointer(offset,g.p.y).aim;
   const look=controlsLocked?null:g.view.look(offset,g.p);
   let input=inputLocked?{cancelAttack:true}:controlsLocked?{x:vx,z:vz,cancelAttack:true}:{x:vx,z:vz,attack:auto||click||held.has('KeyJ'),tap,aim:aim||tapAim,look,dash,jump,cancelAttack};
   if(!controlsLocked&&secondary){input.altAttack=altAuto||altClick||held.has('KeyK');input.altTap=altTap}
   // Keyboard and touch attacks use aim assist until the mouse moves again.
   if(!input.aim&&((input.tap||input.attack)&&g.own.weapon==='poisonPotion'||
      (input.altTap||input.altAttack)&&g.own.offhand==='poisonPotion'))offset=null;
   if(press?.task)input.holdWork=true;
   cancelAttack=false;
   dash=jump=tap=altTap=false;tapAim=null;
   trace?.playing(g,input);
   trace?.phase('input');
   if(!g.paused||g.peer||g.counter){
     if(g.counter){click=auto=altClick=altAuto=false;aim=null;held.delete('KeyJ');held.delete('KeyK');held.delete('KeyQ');held.delete('KeyE');pendingTurn=0}
     g.pointerEvent=controlsLocked?null:offset;
     if(g.peer&&!g.reconnect)CoopSync.advance(g,network,elapsed,input);
     else{network(dt,input);if(!g.reconnect)g.tick(dt,input)}
     if((saving+=dt)>4){saving=0;trace?.count('autosave');g.save()}
   }
   trace?.phase('sim');
   if(crossing?.active){requestAnimationFrame(frame);return}
   linkStatus();
   const frozen=g.paused&&!g.peer&&!g.counter&&!g.view.counterLayout&&!g.reconnect;
   if(!frozen||pausedWorld!==g.w||pausedAge+dt>=.1){
     g.view.draw(g,frozen?pausedAge+dt:dt);
     pausedAge=0;pausedWorld=frozen?g.w:null
   }else pausedAge+=dt;
   trace?.phase('draw');
   ui.chat?.update();
   if(!g.reconnect)ui.update(dt);
   trace?.phase('ui');
   requestAnimationFrame(frame)
 }
 requestAnimationFrame(frame)
})();
