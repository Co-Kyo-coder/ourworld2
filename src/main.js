(async()=>{
 'use strict';
 const $=id=>document.getElementById(id),canvas=$('scene');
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
 const ui=Interface(g);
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
 function linkStatus(){
   const r=g.reconnect;
   if(!r){if(!relink.hidden){relink.hidden=true;delete relink.dataset.time;clear()}return}
   if(relink.hidden){clear();document.activeElement?.blur();relink.hidden=false}
   const left=Math.max(0,Math.ceil((r.until-Date.now())/1000));
   const time=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
   const status=[time,g.restoring,r.local,!!g.run].join('/');
   if(relink.dataset.time===status)return;
   relink.dataset.time=status;
   $('linkTitle').textContent=g.restoring?'好友码已在另一页面登录':r.local?'正在重新连接':'正在等待同伴重连';
   $('linkTime').textContent=g.restoring?'':time;
   $('linkHint').textContent=g.restoring?'请在新页面继续游戏。':!g.run?'连接恢复后自动返回房间。':
     !r.local&&!g.guest?'远征已暂停。同伴超时后，你可以独自继续。':'远征已暂停。倒计时结束前未能恢复，将遗失所有携带物品和装备。'
 }
 let last=performance.now(),saving=0,held=new Set(),aim=null,dash=false,jump=false,click=false,offset=null,joystick=[0,0],auto=false;
 // Accumulate key time between frames too. A tap gives fine control, and
 // releasing a key stops the camera without snapping to a compass heading.
 let turnAt=0,turnStart=0,pendingTurn=0;
 let tap=false,tapAim=null,cancelAttack=false;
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
 function clear(){cancelAttack=true;held.clear();dash=jump=tap=false;pendingTurn=0;click=false;auto=false;tapAim=aim=null;offset=g.pointerEvent=null;joystick=[0,0];$('joystick').firstChild.style.transform=''}
 function act(){if(!g.paused&&!g.counter&&!g.view.counterLayout)g.useNearby()}
 document.addEventListener('keydown',e=>{
   if(g.reconnect||g.restoring)return;
   if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
   if(['INPUT','SELECT'].includes(e.target.tagName)&&e.code!=='Escape')return;
   Sound.unlock();
   if(['Space','Tab','ArrowUp','ArrowRight','ArrowLeft','ArrowDown'].includes(e.code))e.preventDefault();
   if(e.repeat)return;
   if(e.code==='KeyG'&&!g.paused)return ui.toggleGestures();
   if(!$('gestureMenu').hidden){
     if(e.code==='Escape')return ui.closeGestures();
     if(/^Digit[1-9]$/.test(e.code))return ui.chooseGesture(+e.code.slice(-1)-1);
     ui.closeGestures()
   }
   if(g.counter&&e.code!=='Escape'){
     if(ui.page==='talk'&&['KeyF','Space','Enter'].includes(e.code)){e.preventDefault();ui.advanceTalk()}
     else if(e.code==='KeyF')ui.open('');
     else if(/^Key[WASD]$|^Arrow/.test(e.code))held.add(e.code);
     else if(ui.page==='meet'&&/^Digit[1-9]$/.test(e.code))ui.pick(+e.code.slice(-1));
     return
   }
   if(ui.page==='search'&&e.code==='KeyF'){clear();ui.open('');return}
   if((ui.page==='bag'||ui.page==='search')&&e.code==='KeyR'){e.preventDefault();ui.rotate();return}
   if(e.code==='Escape'){
     if(!ui.page&&g.tool==='hammer')return g.select(g.own.weapon);
     if(!g.paused&&(g.carry||g.task||g.p.gather||g.display||g.confirmBreak))return g.cancelWork();
     clear();ui.open(ui.page?'':'help');return
   }
   if(keys[e.code]){const page=(g.run&&e.code==='KeyM')?'map':keys[e.code];clear();ui.open(ui.page===page?'':page);return}
   if(g.paused)return;
   if(e.code==='KeyQ'||e.code==='KeyE'){turnStart=performance.now();orbit(turnStart)}
   held.add(e.code);
   if(e.code==='ShiftLeft'||e.code==='ShiftRight')dash=true;
   if(e.code==='Space')jump=true;
   if(e.code==='KeyJ')tap=true;
   if(e.code==='KeyF'){act();if(g.paused)clear()}
   if(e.code==='KeyR'&&!g.run)g.guest?g.send('home'):g.action('home');
   if(e.code==='KeyH')g.heal();
   if(e.code==='KeyX')ui.slot('X');
   if(e.code==='KeyT'||e.code==='KeyZ'&&g.run)ui.slot(e.code.slice(-1));
   if(/^Digit[0-9]$/.test(e.code))ui.slot(e.code.slice(-1))
 });
 addEventListener('keyup',e=>{
   if(e.code==='KeyQ'||e.code==='KeyE')orbit(performance.now());
   held.delete(e.code)
 });
 addEventListener('blur',clear);
 function saveBeforeLeaving(){
   if(ui.page!=='arrival'||g.own.setup?.step>1||models(g.own).length)g.save(true)
 }
 addEventListener('pagehide',saveBeforeLeaving);
 document.addEventListener('visibilitychange',()=>{clear();last=performance.now();if(document.hidden)saveBeforeLeaving()});
 document.addEventListener('pointerdown',e=>{
   Sound.unlock();
   if(!e.target.closest('#gestureMenu,#gestureToggle'))ui.closeGestures()
 },{passive:true});
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 function wheel(e){
   e.preventDefault();
   if(!e.deltaY||g.paused||g.view.counterLayout||g.counter||g.reconnect)return;
   if(!e.ctrlKey&&ui.cycleInteraction(Math.sign(e.deltaY)))return;
   g.view.zoom(e.deltaY<0?1.1:1/1.1)
 }
 canvas.addEventListener('wheel',wheel,{passive:false});
 $('prompt').addEventListener('wheel',wheel,{passive:false});
 canvas.addEventListener('pointermove',e=>{offset=e;if(click)aim=g.view.pointer(e,g.p.y).aim});
 canvas.addEventListener('pointerleave',()=>{offset=null;g.pointerEvent=null});
 canvas.addEventListener('pointerdown',e=>{
   if(g.paused||g.counter||g.view.counterLayout||![0,2].includes(e.button))return;
   if(e.button===2&&g.display)return g.dropCollectible();
   const plane=e.button===2&&g.tool==='pick'&&g.p.y<=-3;
   const tile=g.view.pointer(e,g.p.y,plane);
   if(g.run||g.heldWeapon()&&!g.task&&!g.carry&&!g.display){
     if(e.button===2)return act();
     offset=e;tapAim=aim=tile.aim;tap=click=true;return
   }
   if(g.guest)return;
   if(e.button===2&&World.isCombatTool(g.tool))return act();
   g.beginWork(tile,e.button===2);offset=e
 });
 addEventListener('pointerup',e=>{
   if(!click||e.button!==0)return;
   if(!g.paused)tapAim=g.view.pointer(e,g.p.y).aim;
   click=false;aim=null
 });
 addEventListener('pointercancel',clear);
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
 $('use').onclick=act;
 $('prompt').onclick=()=>{if($('prompt').classList.contains('guided'))act()};
 function frame(now){
   let dt=Math.max(.001,Math.min(.05,(now-last)/1000));last=now;
   const controlsLocked=g.paused||g.counter||g.view.counterLayout;
   if(!controlsLocked){
     orbit(performance.now());
     if(pendingTurn){g.view.rotate(g,pendingTurn,true);pendingTurn=0}
   }
   let x=+held.has('KeyD')-held.has('KeyA')+Number(held.has('ArrowRight'))-held.has('ArrowLeft')+joystick[0];
   let y=+held.has('KeyS')-held.has('KeyW')+Number(held.has('ArrowDown'))-held.has('ArrowUp')+joystick[1];
   const [vx,vz]=g.view.movement(x,y);
   if(!controlsLocked&&click&&offset)aim=g.view.pointer(offset,g.p.y).aim;
   const look=controlsLocked?null:g.view.look(offset,g.p);
   let input=g.paused?{cancelAttack:true}:controlsLocked?{x:vx,z:vz,cancelAttack:true}:{x:vx,z:vz,attack:auto||click||held.has('KeyJ'),tap,aim:aim||tapAim,look,dash,jump,cancelAttack};
   cancelAttack=false;
   dash=jump=tap=false;tapAim=null;
   if(!g.paused||g.peer||g.counter){
     if(g.counter){click=auto=false;aim=null;held.delete('KeyJ');held.delete('KeyQ');held.delete('KeyE');pendingTurn=0}
     g.pointerEvent=controlsLocked?null:offset;
     network(dt,input);if(!g.reconnect)g.tick(dt,input);
     if((saving+=dt)>4){saving=0;g.save()}
   }else clear();
   linkStatus();g.view.draw(g,dt);if(!g.reconnect)ui.update(dt);
   requestAnimationFrame(frame)
 }
 requestAnimationFrame(frame)
})();
