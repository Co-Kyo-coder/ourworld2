// The station owns any unclaimed items. A panel only keeps the selected bet and
// the animation of a round that the island has already settled.
window.CasinoUI=function(g,facility,helpers){
 'use strict';
 const {ico,esc,ui,render}=helpers,s=g.own,I=Inventory,{db}=World,{kind}=facility,wheel=kind==='roulette';
 const categories={coins:['coin','金币'],art:['vase','收藏品'],weapon:['sword','武器']};
 const symbols={miss:'全不同',pair:'恰好一对',shell:'三贝壳',anchor:'三船锚',beacon:'三灯塔'};
 const reels={shell:'贝壳',anchor:'船锚',beacon:'灯塔'};
 const colors={red:'红',black:'黑',green:'绿'},duration=wheel?2.7:1.95;
 const pct=(n,total)=>Number((100*n/total).toFixed(2))+'%';
 const price=n=>n.toLocaleString('zh-CN',{maximumFractionDigits:2});
 const pending=()=>facility.casinoPending?.length>0;
 const button=(cmd,text,cls='',disabled=false,on)=>`<button class="${cls}" data-go="casino:${cmd}"${disabled?' disabled':''}${on==null?'':' aria-pressed="'+on+'"'}>${text}</button>`;
 const option=(id,text,selected,disabled=false)=>`<option value="${esc(id)}"${id===selected?' selected':''}${disabled?' disabled':''}>${esc(text)}</option>`;
 let bet={type:'coins',amount:10},item,offer,confirmation='',error='',round,progress=1,day=s.day;
 const steady=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 const reduced=()=>!!(s.reduceFlash||steady?.matches);
 let canvas,width,height,scroll=0,focus='',tick=0,balance,elapsedWin,big;

 function pickName(p){
   const [type,n]=p.split(':');
   if(type==='number')return '单号 · '+colors[Casino.color(+n)]+' '+n;
   if(type==='dozen'||type==='six'){
     const size=type==='six'?6:12;
     return (size===6?'六连号':'一打')+' · '+(+n*size+1)+'～'+((+n+1)*size)+' 号'
   }
   return {red:'红色',black:'黑色',zero:'绿色 0'}[type]
 }
 function stakeText(i){
   return i?I.quality(i.k,i).name+db[i.k]:price(bet.amount)+' 金币'
 }
 function itemInfo(i,source=false){
   const q=I.quality(i.k,i),cap=I.maxLife(i);
   const pos=source?(i.pocket?'随身栏':'背包')+' '+(i.y+1)+' 行 '+(i.x+1)+' 列 · ':'';
   const detail=cap?'耐久 '+I.durability(i)+' / '+cap+(i.coating?' · 附毒 '+i.coating+' 次':''):
     source?'基准价 '+price(World.sell[i.k])+' 金币':I.qualityLabel(i.k,i);
   return ico(i.k)+`<span><b style="color:${q.color}">${q.name} · ${db[i.k]}</b><small>${pos}${detail}</small></span>`
 }
 function list(items){
   const art=bet.type==='art',hint=art?'只收通用收藏工艺品。已陈列的藏品要先收回。':'限未装备、未手持的单件武器。耐久至少 60%，传说和专属武器不能押。';
   return `<div class="casino-hint">${items.length?'请选择一件押注。':'随身栏和背包里没有可押的物品。'}${hint}</div>
     <div class="casino-items">${items.map(i=>button('item:'+i.id,itemInfo(i,true),'casino-item')).join('')}</div>`
 }
 function choices(picks){
   const chips=picks.filter(p=>p==='red'||p==='black'||p==='zero');
   if(!chips.includes('red'))chips.unshift('dozen:0','six:0');
   const names={red:'红',black:'黑',zero:'绿 0',dozen:'一打',six:'六连号'};
   return `<div class="casino-bets"><div class="casino-chips">${chips.filter(p=>picks.includes(p)).map(p=>{
     const k=p.split(':')[0];
     return button('chip:'+k,names[k],'casino-'+k,false,bet.pick.split(':')[0]===k)
   }).join('')}</div>
   <label><span>押法</span><select aria-label="选择押法" data-casino="pick">${picks.map(p=>option(p,pickName(p),bet.pick)).join('')}</select></label></div>`
 }
 function targets(){
   if(!offer.needsTarget)return '';
   const options=offer.targets.map(({k,disabled})=>option(k,db[k]+(disabled?' · 估值过高':''),bet.target,disabled));
   return `<label>指定款式<select data-casino="target">${option('','选择饰品款式',bet.target||'')+options.join('')}</select></label>`
 }
 function odds(){
   if(!offer?.rows?.length)return '';
   const {rows,total}=offer;
   const lines=rows.map((r,j)=>{
     const tag=!wheel?symbols[r.symbol]:r.code==='loss'&&rows.length===3?'绿 0':
       (j===0?'命中 ':rows.length===3?'其余 ':'未中 ')+r.weight+' 格';
     const mood=['loss','downgrade'].includes(r.code)?'bad':r.code==='refund'?'even':'good';
     const rate=r.code==='coins'?' · '+Number((r.coins/bet.amount).toFixed(2))+' 倍':'';
     const label=offer.needsTarget&&offer.error?r.label.replace(/^随机/,'指定'):r.label;
     return `<tr class="${mood}${round?.rowIndex===j&&progress===1?' hit':''}"><td>${tag}</td><td>${esc(label)}${rate}</td><td>${pct(r.weight,total)}</td></tr>`
   });
   const note=bet.type==='coins'?'返还含本金':bet.type==='art'?'按最高收购价估算':'按估值与收购价核算';
   const loss=bet.type==='coins'?pct(1-offer.rtp,1):'至少 '+Math.floor((1-offer.rtp)*1e4+1e-8)/100+'%';
   return `<table class="casino-odds"><thead><tr><th>${wheel?'盘面':'图案'}</th><th>结算</th><th>概率</th></tr></thead><tbody>${lines.join('')}</tbody></table>`+
     (Number.isFinite(offer.rtp)&&!offer.error?`<div class="casino-rate">${note}<b>平均亏损 ${loss}</b></div>`:'')
 }
 function tabs(){
   return `<nav aria-label="赌注类型">${Object.entries(categories).map(([id,[icon,text]])=>
     button('type:'+id,ico(icon)+text,'',false,bet.type===id)).join('')}</nav>`
 }
 function review(){
   const loss=offer.rows.find(r=>r.code==='loss'),label=stakeText(item);
   const risk=bet.type==='weapon'?pct(loss.weight,offer.total)+' 会碎掉':'未中将失去藏品';
   return `<strong class="casino-warning">确认押入这一件？</strong>
     <div class="casino-item">${itemInfo(item,true)}</div>
     ${wheel?'<div class="casino-hint">押'+pickName(bet.pick)+(bet.target?' · '+db[bet.target]:'')+'</div>':''}
     ${button('confirm','押'+label+' · '+risk,'casino-go')}${odds()}${button('cancel','返回更改押注')}`
 }
 function payout(){
   const prizes=facility.casinoPending||[];
   return `<strong class="casino-warning">奖励待领取</strong>
     <div class="casino-hint">已留在这台${wheel?'轮盘':'老虎机'}中。请腾出背包空间，再领取奖励。</div>
     ${prizes.map(i=>'<div class="casino-item">'+itemInfo(i)+'</div>').join('')}
     ${button('collect','领取奖励','casino-go')}`
 }
 function resultTitle(){
   if(progress<1)return wheel?'钢珠滚动中…':'滚筒转动中…';
   if(bet.type!=='coins')return round.label;
   const n=round.coins-bet.amount;
   return n===0?'退回本金':(n>0?'净赚 ':'损失 ')+price(Math.abs(n))+' 金币'
 }
 function receipt(){
   const slip=`<div class="casino-slip"><strong>${esc(stakeText(item))}</strong><span>${wheel?pickName(bet.pick):'老虎机'}</span></div>`;
   if(progress<1)return slip+'<div class="casino-outcome" role="status">'+resultTitle()+'</div>'+odds();
   const landing=wheel?colors[Casino.color(round.number)]+' '+round.number:round.reels.map(k=>reels[k]).join(' · ');
   const detail=bet.type==='coins'?'　到账 '+price(round.coins)+' 金币':'';
   const outcome=`<div class="casino-outcome" role="status">${esc(resultTitle())}<small>${esc(landing+detail)}</small></div>`;
   if(pending())return slip+outcome+payout()+odds();
   const prizes=round.rewards.map(i=>'<div class="casino-item">'+itemInfo(i)+'</div>').join('');
   return slip+outcome+prizes+odds()+button('done','完成','casino-go')
 }
 function form(){
   day=s.day;
   if(round)return receipt();
   if(pending())return payout();
   const coins=bet.type==='coins',items=coins?[]:g.casinoItems(bet.type);
   item=items.find(i=>i.id===bet.id);
   if(!coins&&!item){confirmation='';offer=null;return tabs()+list(items)}
   const picks=wheel?Casino.picks(bet.type,item):[];
   if(wheel&&!picks.includes(bet.pick))bet.pick=picks[0];
   offer=Casino.preview(s,kind,bet,item);
   if(confirmation){
     if(!offer.error&&confirmation===offer.signature)return review();
     confirmation='';error='押注或行情已变化，请重新核对。'
   }
   const stake=coins?'<div class="casino-amounts">'+[10,50,100].map(n=>button('amount:'+n,ico('coin')+n,'',false,n===bet.amount)).join('')+'</div>':
     button('change',itemInfo(item,true)+'<em>更换</em>','casino-item');
   const reason=offer.error||(coins&&s.coins<bet.amount?'金币不足':'');
   return tabs()+stake+(wheel?choices(picks):'')+targets()+odds()+
     (reason?'<div class="casino-hint">'+esc(reason)+'</div>':'')+
     button('play',coins?(wheel?'转动轮盘':'拉下摇杆')+' · '+bet.amount+' 金币':'核对押注','casino-go',!!reason)
 }
 function view(){
   const body=form(),locked=!!(round||pending()||confirmation||!offer||offer.error||(bet.type==='coins'&&s.coins<bet.amount));
   const last=facility.casinoLast;
   const history=!round&&last?`<div class="casino-last">上局 · ${wheel?colors[Casino.color(last.number)]+' '+esc(last.number)+' · ':''}${esc(last.label)}</div>`:'';
   return `<div class="casino-desk">
     <section class="casino-stage">
       <canvas class="casino-view"></canvas>
       <button class="casino-machine" aria-label="${bet.type==='coins'?'押 '+bet.amount+' 金币':'核对押注'}" data-go="casino:play" ${locked?'disabled':''}></button>
       <button class="casino-exit" data-go="close" aria-label="离开${db[kind]}"><b>×</b> 离开</button>
     </section>
     <aside class="casino-ledger">
       <div class="casino-wallet"><strong>${round?'本局结果':pending()?'领取奖励':'本局押注'}</strong><span>${ico('coin')}${price(progress<1?balance:s.coins)}</span></div>
       <div class="casino-scroll"><div class="casino-form">${body}${error?'<div role="alert">'+esc(error)+'</div>':''}</div></div>
       ${history}
     </aside></div>`
 }
 function command(action,arg){
   if(progress<1)return;
   error='';scroll=0;elapsedWin=undefined;big=false;
   if(pending()){
     if(action!=='collect')return;
     const answer=g.collectCasino(facility);
     if(answer.error){error=answer.error;return}
     Sound.play('loot');round=null;delete bet.id;delete bet.target;return
   }
   if(round){
     if(action!=='done')return;
     round=null;delete bet.id;delete bet.target;Sound.play('click');return
   }
   if(action==='play'||action==='confirm'){
     if(!offer||offer.error||!!confirmation!==(action==='confirm'))return;
     if(bet.type!=='coins'&&!confirmation){confirmation=offer.signature;Sound.play('open');return}
     const original=item&&{...item};
     balance=s.coins;
     const answer=g.playCasino(facility,{...bet},confirmation||offer.signature);
     confirmation='';
     if(answer.error){error=answer.error;return}
     item=original;round=answer;tick=0;
     progress=steady?.matches?1:0;
     if(progress===1)reveal();else Sound.play(wheel?'roll':'door');
     return
   }
   if(confirmation&&action!=='cancel')return;
   if(action==='type')bet={type:arg,...(arg==='coins'?{amount:10}:{})};
   if(action==='amount')bet.amount=+arg;
   if(action==='item'){bet.id=+arg;delete bet.pick}
   if(action==='change'){delete bet.id;delete bet.pick;delete bet.target}
   if(action==='chip'||action==='pick'){
     bet.pick=action==='chip'&&['dozen','six'].includes(arg)?arg+':0':arg;
     delete bet.target
   }
   if(action==='target')bet.target=arg;
   if(action==='cancel')confirmation='';
   Sound.play('click')
 }
 function reveal(){
   if(!['coins','upgrade','accessory','plan','set'].includes(round.code))return Sound.play('rollLand');
   big=(wheel?Casino.numbers(bet.pick).length===1:offer.rows[round.rowIndex].symbol==='beacon')||
     round.code==='upgrade'&&I.rank(item.k,round.rewards[0])===I.gold;
   elapsedWin=0;
   Sound.play(big?'casinoJackpot':'casinoWin');
   const strength=(s.shake??100)/100;
   if(reduced()||!strength||typeof navigator==='undefined')return;
   // Haptics are optional on touch devices and gamepads.
   try{
     const pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.vibrationActuator?.playEffect);
     if(pad)pad.vibrationActuator.playEffect('dual-rumble',{
       duration:big?260:130,strongMagnitude:strength*(big?.8:.45),weakMagnitude:strength*.55
     })?.catch(()=>{});
     else navigator.vibrate?.(Math.round((big?140:70)*strength))
   }catch{}
 }
 function frame(dt){
   const spinning=progress<1;
   if(spinning){
     progress=Math.min(1,progress+dt/duration);
     if(progress===1){reveal();render();return}
     if(progress>=tick){
       Sound.play('click');
       tick=progress+(wheel?.037+.1*progress*progress:.078+.18*progress*progress)
     }
   }
   const celebrating=elapsedWin!=null;
   if(celebrating){
     elapsedWin+=dt;
     if(elapsedWin>=(big?3.4:2.6))elapsedWin=undefined
   }
   if(!canvas||!spinning&&!celebrating&&width===canvas.clientWidth&&height===canvas.clientHeight)return;
   width=canvas.clientWidth;height=canvas.clientHeight;
   if(celebrating&&!reduced()&&canvas.style){
     const t=elapsedWin??1,a=Math.max(0,1-t/(big?.46:.31))**2*(big?10:6)*(s.shake??100)/100;
     canvas.style.transform=a?'translate('+Math.round(a*Math.sin(92*t))+'px,'+Math.round(a*Math.sin(123*t))+'px) scale('+(1+2*a/Math.max(1,Math.min(width,height)))+')':''
   }
   if(width&&height)CasinoView.draw(canvas,kind,{result:round||facility.casinoLast||null,progress,bet,world:g.w,facility,
     elapsedWin,big:!!big,reduced:reduced(),skin:g.mySkin})
 }
 function bind(){
   canvas=ui.querySelector('.casino-view');width=height=0;
   const list=ui.querySelector('.casino-scroll');
   if(list)list.scrollTop=scroll;
   for(const el of ui.querySelectorAll('select[data-casino]')){
     if(el.dataset.casino===focus)el.focus({preventScroll:true});
     el.onchange=()=>{
       command(el.dataset.casino,el.value);focus=el.dataset.casino;scroll=list.scrollTop;
       render()
     }
   }
   focus='';frame(0)
 }
 return {view,command,frame,bind,get expired(){return !round&&s.day!==day}}
};
