// Grid gestures share the same placement checks as the host simulation.
window.PackUI=(g,ui,helpers)=>{
 'use strict';
 const {ico,btn,render,notice,esc}=helpers;
 const s=g.own,I=Inventory,{spec,packs,shape,kg,load,limit,cells}=I,{db}=World;
 let focus,turn,quantity,swap,drag,prev,skip,choosing,raidView,moving;
 const active=()=>ui.classList.contains('packing')&&!!ui.querySelector('.pack-grid');
 const home=()=>!g.run&&!g.guest;
 const canDisplay=k=>home()&&World.placeables.includes(k);
 const zonePack=z=>shelfIndex(z)>=0?g.container?.shelves?.[shelfIndex(z)]?.grid:z==='box'?g.container?.grid:g.pack();
 const bounds=z=>I.area(zonePack(z),z==='pocket');
 const tool=k=>k==='seed'?g.seed:k;
 const count=k=>(s.bag[k]||0)+(g.run?.loot[k]||0);
 const slotCount=(k,stock)=>k==='block'&&home()?World.available(s,k,stock):count(k);
 const sharedCount=i=>spec[i.k].maxDurability?(i.shared?1:0):(World.isKnife(i.k)?g.run?.knifeLoot?.[I.stackKey(i)]||0:g.run?.loot[i.k]||0);
 const selected=k=>I.equipped(g.pack(),k,k===s.weapon?s.weaponId:undefined);
 const bound=k=>I.equipped(g.pack(),k,s.raidCopies?.[k]??(k===s.weapon?s.weaponId:undefined));
 const inHand=i=>i.k===s.weapon&&selected(i.k)?.id===i.id;
 const condition=i=>spec[i.k].maxDurability?' · 耐久 '+I.durability(i)+'/'+I.maxLife(i):'';
 function weaponTags(k){
   const tags=spec[k]?.tags;
   if(!tags)return '';
   return '<div class="weapon-tags" role="group" aria-label="武器标签">'+
     tags.map(tag=>'<span>'+esc(tag)+'</span>').join('')+'</div>'
 }
 function wearMeter(i,label='耐久'){
   const max=I.maxLife(i),remaining=I.durability(i);
   if(!max)return '';
   const value=remaining??max,fraction=value/max;
   return `<span class="weapon-wear${fraction<=.2?' low':''}" style="--left:${100*fraction}%">
     <span class="wear-reading">${label}${label?' ':''}${value}/${max}</span></span>`
 }
 function weaponStatus(){
   // The combat hand may have switched to a sword after the last round.
   const k=g.weapon;
   if(World.isKnife(k))return '<span class="cue held-weapon">'+ico(k)+db[k]+'<b>×'+count(k)+'</b></span>';
   if(!spec[k]?.maxDurability)return '';
   const i=selected(k);
   return i?'<span class="cue held-weapon" aria-label="'+db[k]+condition(i)+'">'+ico(k)+wearMeter(i)+'</span>':''
 }
 const tint=(k,style='',i)=>I.quality(k,i)?`data-quality="${I.rank(k,i)}" style="--tint:${I.quality(k,i).color};${style}"`:'';
 const qualityName=(k,i)=>I.quality(k,i)?' · '+I.qualityLabel(k,i):'';
 const previewModel=k=>`<canvas class="item-model" width="112" height="112" data-model="${k}" aria-hidden="true"></canvas>`;
 const reduceMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 // Discovery is local to the viewer and keyed by the original stack ID.
 // Rerendering the grid, splitting a known stack or moving it never restarts the search.
 const searches=new Map();
 let expedition,scan,elapsed=0,model,lastPaint=0,rear=false;
 function discover(box){
   if(expedition!==g.run){searches.clear();expedition=g.run}
   scan=searches.get(box.key);
   if(!scan){
     const ids=box.manual||box.packKey?[]:[...box.grid.items].sort((a,b)=>a.y-b.y||a.x-b.x).map(i=>i.id);
     scan={pending:new Set(ids),total:ids.length,wait:.15,lit:new Map()};
     searches.set(box.key,scan)
   }
   for(const id of scan.pending)if(!box.grid.items.some(i=>i.id===id))scan.pending.delete(id)
 }
 const pending=id=>scan?.pending.has(id);
 const upcoming=()=>scan.pending.values().next().value;
 function progress(){
   if(g.container.nearby)return g.container.grid.items.length+' 组';
   return scan.pending.size?'搜寻 '+(scan.total-scan.pending.size)+' / '+scan.total:cells(g.container.grid)+' / '+bounds('box').w*bounds('box').h+' 格'
 }
 function update(dt){
   elapsed+=dt;
   if(drag?.moving&&g.container?.warehouse){
     const list=ui.querySelector('.shelves'),r=list.getBoundingClientRect();
     if(drag.x>=r.left&&drag.x<=r.right&&drag.y>=r.top&&drag.y<=r.bottom){
       const step=drag.y<r.top+18?-1:drag.y>r.bottom-18?1:0;
       if(step){
         const last=list.scrollTop;
         list.scrollTop+=step*dt*360;
         if(list.scrollTop!==last)preview(drag.x,drag.y)
       }
     }
   }
   const c=ui.querySelector('[data-model]');
   if(c&&!drag?.moving&&(c!==model||!reduceMotion?.matches&&elapsed-lastPaint>=1/30)){
     model=c;lastPaint=elapsed;
     const ctx=c.getContext('2d');
     ctx.clearRect(0,0,c.width,c.height);
     ItemModels.draw(ctx,c.dataset.model,56,96,{yaw:.36+(reduceMotion?.matches?0:elapsed*.86),scale:3.25})
   }
   const box=g.container;
   if(!scan?.pending.size||!box||window.document?.hidden)return;
   scan.wait-=dt;
   if(scan.wait>0||prev!==stamp())return;
   const id=upcoming(),i=box.grid.items.find(item=>item.id===id);
   if(!i)return;
   const slot=ui.querySelector('[data-hidden-id="'+id+'"]');
   if(!slot)return;
   const q=I.quality(i.k,i);
   scan.wait=q.wait;
   scan.pending.delete(id);scan.lit.set(id,elapsed);
   // Replace only the discovered stack. Drag gestures on earlier items stay live.
   slot.outerHTML=tile(i,'box');
   const next=ui.querySelector('[data-hidden-id="'+upcoming()+'"]');
   if(next)next.classList.add('scanning');
   ui.querySelector('[data-progress]').textContent=progress();
   // Revealing a stack can enable take/merge without interrupting a drag.
   for(const [key,enabled] of Object.entries(bulkState(box))){
     const button=ui.querySelector('[data-go="pack:'+key+'"]');
     if(button)button.disabled=!enabled
   }
   const info=ui.querySelector('.last-find');
   info.textContent=I.qualityLabel(i.k,i)+' · '+db[i.k]+(i.n>1?' ×'+i.n:'');
   info.style.color=q.color;
   Sound.play('reveal'+I.rank(i.k,i))
 }
 function reset(){
   shelfScroll=0;
   scan?.lit.clear();
   scan=model=null;rear=false;
   if(!g.run){searches.clear();expedition=null}
   focus=drag=swap=null;raidView=turn=choosing=moving=false;quantity=skip=0
 }
 function tell(t){notice(t,{bag:null},t)}
 function stamp(){return JSON.stringify([g.pack(),s.day,s.weapon,s.weaponId,s.spell,s.bookSpell,!!g.p.stoneSkin,g.run?.loot,g.p.hp,g.container&&[g.container.key,g.container.rev]])}
 function refresh(){if(active()&&!drag&&prev!==stamp())render()}
 function current(){
   if(!focus||focus.zone==='box'&&pending(focus.id))return;
   if(focus.zone==='gear')return {k:g.pack().gear[focus.id],n:1,rot:false};
   return zonePack(focus.zone)?.items.find(i=>i.id===focus.id)
 }
 function pick(zone,id){
   turn=choosing=moving=false;swap=null;
   focus=zone?{zone,id}:null;
   quantity=current()?.n||0
 }
 function groups(edit=false){
   if(g.guest&&!g.run)return [];
   return home()&&!(edit&&raidView)?['belt','raidBelt']:['raidBelt','raidExtra']
 }
 function address(key){
   const group=groups(true).find(a=>I.keys[a].includes(key));
   return group&&{group,index:I.keys[group].indexOf(key)}
 }
 function beltHTML(hud=false,stock){
   const display=hud&&g.display;
   const displayKey=display&&(display.key??I.keys.raidBelt[s.raidBelt.indexOf(display.k)]);
   const sections=groups(!hud),atHome=sections.includes('belt');
   // Keep the saved groups and keyboard mapping intact. Only the presentation interleaves them.
   function button(group,key){
     const j=I.keys[group].indexOf(key),v=s[group][j];
     const island=group==='belt';
     const k=island?tool(v):v;
     const off=k&&!island&&!slotCount(k,stock);
     if(hud&&group==='raidExtra'&&(!k||off))return '';
     const bare=hud&&!k&&!island&&j===s[group].findIndex(item=>!item);
     if(!atHome&&hud&&!k&&!bare)return '';
     const n=!k?null:World.armory[k]?.ammo&&count(k)?count(World.armory[k].ammo)+(World.armory[k].ammo==='ammo'?count('armorRound'):0):
       World.armory[k]?.branch==='弓弩'&&count(k)?World.arrowOrder.reduce((n,k)=>n+count(k),0):
       spec[k]?.max>1?(island?World.available(s,k,stock):slotCount(k,stock)):null;
     const label=!k?(hud?'切换空手':'空位 · 可绑定物品'):db[k]+(
       island&&v==='seed'?' · 再按换种':World.casters.includes(k)&&(g.run||g.tool===k)&&s.weapon===k?' · 再按切换法术':'');
     const copy=spec[k]?.stage?bound(k):null;
     const active=display?key===displayKey&&k===display.k:bare?g.tool==='unarmed':hud&&k===g.tool&&(island||World.weapons.includes(k)&&copy?.id===s.weaponId);
     const cls=[active?'active':'',!hud&&swap===key?'swap':'',off?'missing':'',!k?'empty':''].join(' ');
     const name=label+qualityName(k,copy);
     const binding=hud?`data-go="slot:${key}" aria-pressed="${!!active}" data-name="${name}"`:`data-belt="${key}" title="${name}"`;
     return `<button class="${cls}" data-group="${group}" ${tint(k,'',copy)} ${binding} aria-label="${label} ${key}">
       <b>${key}</b>${k?ico(k):bare?ico('unarmed'):hud?'<span>·</span>':'<span>＋</span>'}${n===null?'':'<em>'+n+'</em>'}</button>`
   }
   const slots=[...'1234567890XZ'].map(key=>{
     const group=sections.find(group=>I.keys[group].includes(key));
     return group?button(group,key):''
   }).join('');
   const buttons=slots&&`<div class="bar-part bar-${atHome?'home':'raid'}" aria-label="${atHome?'家园快捷栏':'出征物品'}">${slots}</div>`;
   if(hud)return buttons+(g.guest&&!g.run?'<div class="bar-part"><button data-go="bag">'+ico('bag')+'</button></div>':'');
   if(!buttons)return '';
   const full=g.run||raidView;
   const hint=swap?(address(swap).group==='belt'?'点工具格交换':'点另一格交换 · 再点清除'):!full?'1～4 可绑定物品':focus?'点出征格绑定所选物品':'拖入物品 · 连点清格';
   return `<div class="belt-title"><strong>${full?'出征物品':'家园快捷栏'}</strong><small>${hint}</small>
     <div class="belt-actions">${home()?btn(raidView?'返回家园栏':'全部出征格','pack:toggleRaid'):''}
     ${full?btn('清空','pack:clearRaid'):''}</div></div><div class="belt">${buttons}</div>`
 }
 function slot(key){
   const group=groups().find(a=>I.keys[a].includes(key));
   if(!group&&key!=='T')return;
   if(g.display)g.cancelDisplay();
   if(key==='T'){
     if(!g.run&&g.tool!==s.weapon)return;
     if(!World.casters.includes(s.weapon))return;
     if(!World.knows(s,s.weapon))return tell('法器尚未学习，无法施法');
     const known=World.spells.filter(id=>World.canCast(s,id));
     return g.bagOp({action:'spell',k:known[(known.indexOf(World.spellFor(s))+1)%known.length]})
   }
   const k=s[group][I.keys[group].indexOf(key)];
   if(group==='belt'){
     if(k==='seed'&&g.tool===g.seed){
       const seeds=World.seedChoices(s);
       g.seed=seeds[(seeds.indexOf(g.seed)+1)%seeds.length];
       tell(db[g.seed])
     }
     return g.select(tool(k))
   }
   if(k&&!slotCount(k))return tell('未携带'+db[k]);
   if(k==='med')return g.heal();
   if(World.casters.includes(k)&&(g.run||g.tool===k)&&s.weapon===k&&bound(k)?.id===s.weaponId)return slot('T');
   if(!k||World.weapons.includes(k))return g.bagOp({action:'equip',k:k||'unarmed',id:k?bound(k)?.id:undefined});
   const id=g.pack().items.find(i=>i.k===k)?.id;
   if(World.placeables.includes(k))return g.selectCollectible(k,id,key);
   if(Object.hasOwn(World.buildingPlans,k))return home()?helpers.openIsland(World.buildingPlans[k]):tell('回岛后在木屋科技树使用');
   if(Object.hasOwn(World.diagramTargets,k))return g.bagOp({action:'useDiagram',id,k});
   if(k==='balloon')return tell('请在背包选择战利品，点击「气球回收」');
   if(World.fieldGoods[k]&&!World.fieldGoods[k].auto)return g.bagOp({action:'field',k,id});
   if(World.potions.includes(k))return g.bagOp({action:'drink',id});
   if(spec[k].packType)return g.bagOp({action:'wear',slot:'back',id});
   if(spec[k].group==='gear'){
     const slot=I.gearSlot(k);
     return g.bagOp({action:'wear',slot,id:g.pack().gear[slot]?undefined:id})
   }
   tell(db[k]+' ×'+count(k))
 }
 function saveBelt(disarm=false){
   pick(null);
   if(disarm&&s.weapon!=='unarmed'){
     g.bagOp({action:'equip',k:'unarmed'});
     // Guest bindings are local even when the host handles the weapon change.
     if(g.guest)g.changed()
   }else{g.changed();Sound.play('click')}
   render()
 }
 function bind(key,k){
   const dest=address(key);
   if(!dest||dest.group==='belt'||k!==null&&(!Object.hasOwn(spec,k)||!count(k)))return;
   const list=s[dest.group],old=list[dest.index];
   if(k)for(const slots of [s.raidBelt,s.raidExtra]){
     const previous=slots.indexOf(k);
     if(previous>=0)slots[previous]=null
   }
   list[dest.index]=k;
   if(old&&s.raidCopies)delete s.raidCopies[old];
   if(spec[k]?.stage&&current()?.k===k&&!external(focus.zone)){
     s.raidCopies??={};
     s.raidCopies[k]=current().id
   }
   const slots=[...s.raidBelt,...s.raidExtra];
   saveBelt(old===s.weapon&&!slots.includes(s.weapon)||!slots.some(Boolean))
 }
 function exchange(a,b){
   const x=address(a),y=address(b);
   pick(null);
   if(!x||!y||(x.group==='belt')!==(y.group==='belt')){tell('请在同栏内换位');render();return}
   const left=s[x.group],right=s[y.group];
   [left[x.index],right[y.index]]=[right[y.index],left[x.index]];
   g.changed();Sound.play('click');render()
 }
 function grid(zone){
   const p=zonePack(zone),b=bounds(zone);
   const items=p.items.filter(i=>!!i.pocket===(zone==='pocket'));
   return `<div class="pack-grid" data-zone="${zone}" style="--cols:${b.w};--rows:${b.h}">
     ${Array.from({length:b.w*b.h},(_,n)=>`<div class="pack-cell" style="grid-area:${Math.floor(n/b.w)+1}/${n%b.w+1}" data-cell="${n}"></div>`).join('')}
     ${items.map(i=>tile(i,zone)).join('')}<div class="pack-shadow" hidden></div></div>`
 }
 function tile(i,zone){
   const {w,h}=shape(i),area=`grid-area:${i.y+1}/${i.x+1}/span ${h}/span ${w};`;
   if(zone==='box'&&pending(i.id)){
     return `<div class="pack-unknown ${upcoming()===i.id?'scanning':''}" data-hidden-id="${i.id}" style="${area}" aria-label="待搜寻">?</div>`
   }
   const name=db[i.k]+qualityName(i.k,i)+' ×'+i.n+condition(i),chosen=focus?.zone===zone&&focus.id===i.id;
   const age=zone==='box'?elapsed-(scan.lit.get(i.id)??-Infinity):Infinity;
   // Let the glow trail into the next slot without extending the scan timer.
   const span=I.quality(i.k,i).wait+.1,fresh=age<span;
   const style=area+(fresh?`--span:${span}s;--elapsed:-${age}s;`:'');
   const art={sword:'packedSword',wood:'packedWood',stone:'packedStone'};
   return `<button class="pack-item piece-${i.k} ${spec[i.k].group} ${chosen?'picked':''} ${i.rot?'rotated':''} ${fresh?'new-find':''}"
     data-object="${i.id}" data-source="${zone}" ${zone==='box'?'data-loot="'+i.k+'"':''} aria-label="${name}" aria-pressed="${chosen}" ${tint(i.k,style,i)}
     title="${name} · ${w}×${h} · ${kg(I.mass(i))} kg · ${spec[i.k].max===1?'不可堆叠':'每组 '+spec[i.k].max+' 件'} · 每件 ${World.quote(s,i.k).unit} 金币">
     ${ico(art[i.k]||i.k)}${spec[i.k].max>1?'<b>'+i.n+'</b>':''}${(zone==='main'||zone==='pocket')&&inHand(i)?'<i></i>':''}
     ${spec[i.k].maxDurability?wearMeter(i,''):''}${fresh?'<span class="find-fx" aria-hidden="true"></span>':''}</button>`
 }
 function right(actions){
   const p=g.pack(),b=packs[p.type],weight=load(p),worn=p.type!=='none';
   return `<section class="personal-grid">${actions}
     <div class="cargo"><strong>随身栏 <small>${cells(p,true)} / 6</small></strong><span class="${weight>limit*.86?'heavy':''}" title="当前负重 / 负重上限">${kg(weight)} / ${limit/1000} kg</span></div>
     ${grid('pocket')}
     <div class="zone-head"><strong>${worn?b.name:'背包未装备'}</strong><small>${worn?cells(p,false)+' / '+b.w*b.h+' 格 · 减重 '+b.relief+'%':''}</small></div>
     ${worn?grid('main'):'<div class="no-pack">'+ico('bag')+'仅使用随身栏</div>'}
   </section>`
 }
 function equipment(){
   const p=g.pack(),bag=packs[p.type],weapon=selected(s.weapon);
   const gear=Object.entries(I.gearSlots).map(([slot,k])=>{
     const worn=p.gear[slot],available=p.items.some(i=>i.k===k);
     const hint=worn?'点击卸下，或拖到空格':available?'点击穿戴':'未装备';
     return `<button class="gear-slot ${worn?'worn':available?'ready':''}" data-gear="${slot}" ${worn?'data-source="gear"':''}
       data-go="pack:gear-${slot}" title="${db[k]} · ${hint}" aria-label="${db[k]} · ${hint}">
       <span ${tint(k)}>${ico(k)}</span><small>${slot==='head'?'头盔':'盔甲'}</small></button>`
   }).join('');
   const defense=I.defense(p,g.p);
   const stat=(icon,label,value)=>`<div>${ico(icon)}<small>${label}</small><b>${value}</b></div>`;
   return `<div class="loadout">
     <div class="gear-slots">${gear}
       <button class="gear-slot ${p.type==='none'?'':'worn'}" data-gear="back" data-go="pack:bags" ${home()||g.run?'':'disabled'}
         title="${bag.name} · 背包管理"><span>${ico(bag.icon)}</span><small>背包</small></button>
     </div>
     <div class="hero-stage">
       ${home()?'<button class="wardrobe-link" data-go="skins">'+ico('shirt')+'外观</button>':''}
       <button class="loadout-face" data-go="pack:turnHero" title="点击转身" aria-label="查看${rear?'正面':'背面'}">
         <canvas width="128" height="128" data-loadout="${rear?'back':'front'}"></canvas>
       </button>
       <strong>${esc(s.characters?.[s.playerId]?.name||g.mySkin.name)}</strong>
     </div>
     <div class="hero-stats">
       ${stat('heart','生命',Math.max(0,Math.ceil(g.p.hp))+' / '+(g.p.maxHp||World.health(s)))}
       ${stat('shield','减伤',defense+'%')}
       ${stat(bag.icon,'减重',bag.relief+'%')}
     </div>
   </div>
   <div class="hand-info">${ico(s.weapon)}<small>手持</small><b ${weapon?'style="color:'+I.quality(s.weapon,weapon).color+'"':''}>${db[s.weapon]}${World.isKnife(s.weapon)?' ×'+count(s.weapon):''}</b>
     ${weapon&&spec[s.weapon].maxDurability?wearMeter(weapon):''}</div>
   <div class="trinkets" role="group" aria-label="饰品 · 暂未开放">
     ${Array.from({length:6},(_,n)=>`<span data-accessory="${n+1}" title="饰品 ${n+1} · 暂未开放" aria-disabled="true">${ico('lock')}</span>`).join('')}
     <small>饰品暂未开放</small>
   </div>`
 }
 function drawHero(canvas){
   const ctx=canvas.getContext('2d');
   ctx.clearRect(0,0,128,128);
   for(const [y,w,h,color] of [[108,46,13,'#0b2037'],[105,46,13,'#488897'],[103,46,13,'#88dfce'],[103,43,12,'#296072'],[103,32,9,'#397b81'],[104,23,6,'#173a4d']])
     Iso.ellipse(ctx,64,y,w,h,color);
   Skins.draw(ctx,g.mySkin,64,104,{time:1,scale:2.15,pitch:.25,dx:rear?.4:-.42,dy:rear?-1:1,
     weapon:s.weapon==='unarmed'?null:s.weapon,gear:g.playerGear()})
 }
 function header(){
   return choosing?'<button class="stock-link" data-go="pack:info">'+ico('bag')+'返回装备</button>':''
 }
 function choices(){
   const p=g.pack(),bag=packs[p.type];
   return `<div class="bag-picker">
     <strong>${bag.key?'已穿戴 · '+bag.name:'未装备背包'}</strong>
     ${bag.key?btn('卸下并放到脚边','pack:removePack','primary'):''}
     <small>卸下后保留随身栏。靠近地上的背包按 F 存取或穿戴，清空后可收纳。</small>
     ${home()?'<small>在木屋科技树解锁仓库，按 '+I.homeKey(s,'hammer')+' 建造，靠近按 F 存取背包和物资。</small>':''}
     ${g.run?'<small>撤离前别忘了取回地上的物资。</small>':''}</div>`
 }

 function diagramButton(k){
   if(home()&&Object.hasOwn(World.buildingPlans,k)){
     const target=World.buildingPlans[k];
     return btn((World.knows(s,target)?'已解锁':'木屋科技树 · ')+db[target],'island:'+target,'primary')
   }
   if(!Object.hasOwn(World.diagramTargets,k)||!home()&&World.scrolls.includes(k))return '';
   const target=World.diagramTargets[k],known=World.diagramKnown(s,k);
   return btn(known?'已学会'+db[target]:(World.scrolls.includes(k)?'使用卷轴':'使用图纸')+' · '+db[target],'pack:useDiagram','primary',known)
 }
 let shelfScroll=0;
 const shelfIndex=z=>z?.startsWith('shelf-')?Number(z.slice(6)):-1;
 function warehouseContents(box,actions){
   const count=box.shelves.length,capacity=I.warehouse.w*I.warehouse.h;
   return `<section class="loot-source store-hall">${actions}
     <div class="cargo"><strong>${ico('warehouse')}${count>1?count+' 座相连':'物资存放'}</strong><b>${box.used} / ${capacity*count} 格</b></div>
     <div class="shelves">${box.shelves.map(({x,z,grid:unit},j)=>`
       <div class="shelf">
         <div class="shelf-label"><strong>${j===0?'当前仓库':'相连仓库 '+(j+1)}</strong><small>（${x}, ${z}）</small>
           <span>${cells(unit)} / ${capacity}</span></div>
         ${grid('shelf-'+j)}
       </div>`).join('')}</div>
     ${count>1?'<div class="shelf-nav">'+btn('↑ 上一座','pack:prevShelf')+'<small>滚动查看相连仓库</small>'+btn('↓ 下一座','pack:nextShelf')+'</div>':''}
     </section>`
 }
 function scrollShelf(step){
   const list=ui.querySelector('.shelves');if(!list)return;
   const rows=[...list.children],top=list.getBoundingClientRect().top;
   const target=step>0?rows.find(row=>row.getBoundingClientRect().top>top+8):rows.findLast(row=>row.getBoundingClientRect().top<top-8);
   if(!target)return;
   list.scrollTop+=target.getBoundingClientRect().top-top;
   shelfScroll=list.scrollTop/list.scrollHeight
 }


 function itemStats(k,i){
   const bag=packs[spec[k]?.packType];
   if(bag)return '容量 '+bag.w+'×'+bag.h+' · 减重 '+bag.relief+'%';
   if(World.casters.includes(k))return World.knows(s,k)?'已装配'+db[World.spellFor(s,k)]:'尚未学习，无法施法';
   if(World.crops[k])return '按 '+I.homeKey(s,'seed')+' 切换播种 · 收获'+db[World.crops[k]];
   if(k==='sword')return AttackAnimations.describe(World.attacks.sword)+' · 伤害 '+(World.scaledDamage(World.swordDamage,I.damageBonus(i))+(World.knows(s,'strength')?5:0));
   if(World.armory[k])return World.weaponEffect(k,I.damageBonus(i))
 }
 const external=zone=>zone==='box'||shelfIndex(zone)>=0;
 function details(i){
   if(!i?.k||moving||drag?.moving)return '';
   const {k,n}=i,def=spec[k],{w,h}=shape({...i,rot:i.rot!==turn});
   const q=I.quality(k,i),info=itemStats(k,i),{unit,change}=World.quote(s,k);
   const carried=!external(focus.zone),nearby=g.container?.nearby;
   const wear=def.packType&&(carried?I.swapBag(g.pack(),null,i.id):I.swapBag(g.pack(),I.bagGrid(def.packType)));
   const blocked=wear?.error;
   const action=(text,key,off=false,on=false)=>btn(text,'pack:'+key,on?'primary':'',off);
   return `<aside class="item-popover" aria-label="${db[k]}详情">
     <button class="dismiss-item" data-go="pack:info" aria-label="关闭物品详情">×</button>
     <div class="loot-current" ${tint(k,'',i)}>${previewModel(k)}<div><strong>${db[k]}${def.stage?'':qualityName(k)}</strong>
       ${def.stage?'<small class="weapon-grade">'+I.qualityLabel(k,i)+'</small>':''}
       ${def.maxDurability?wearMeter(i):''}
       <small>${w}×${h} · ${kg(def.packType?I.mass(i):def.g*quantity)} kg</small>
       ${info?'<small>'+info+'</small>':''}
       ${blocked?'<small class="swap-error">'+blocked+'</small>':wear&&g.pack().type!=='none'?
         '<small>物品转入新包 · '+(wear.outgoing?'旧包放不下，丢在脚边':'旧空包收入新包')+'</small>':''}</div></div>
     ${weaponTags(k)}
     <div class="item-summary">
       ${def.stage&&q.damage?'<small style="color:'+q.color+'">基础伤害 +'+q.damage+'%'+(def.maxDurability?' · 耐久上限 +'+q.life+'%':'')+'</small>':''}
       <div class="item-description">${esc(def.description)}</div>
       ${g.peer&&g.run&&World.diagrams.includes(k)&&(!carried||!s.bag[k])?'<small>消耗队伍共享的 1 张图纸，只有使用者学会。</small>':''}
       <small>今日收购 ${unit} 金币 / 件　<em class="trend ${change>0?'up':change<0?'down':''}">${change>0?'+':''}${change}%</em>${quantity>1?' · 共 '+World.cents(unit)*quantity/100+' 金币':''}</small>
     </div>
     ${n>1?`<div class="loot-amount">${action('−','less',quantity===1)}${action(quantity+' / '+n,'amount',false,quantity<n)}${action('＋','more',quantity===n)}</div>`:''}
     <div class="item-actions">
       ${wear?action('换上',carried?'wear':'wearStore',!!blocked):''}
       ${g.container&&(!nearby||!carried)?action(nearby?'拾取':carried?'存入':'取出','transfer',carried&&!!scan?.pending.size):''}
       ${carried&&g.run&&quantity>sharedCount(i)?'<small>丢下的自带物品须在撤离前取回</small>':''}
       ${nearby&&!carried?'':action('移动','moveItem')}${w!==h?action('旋转 R','turn',false,turn):''}
       ${[
         carried||World.diagrams.includes(k)?diagramButton(k):'',
         def.group==='weapon'?(carried&&inHand(i)&&(g.run||g.tool===k)?action('空手','unarmed'):action('手持','equip',false,true)):'',
         def.group==='gear'?action('穿戴','wear',false,true):'',
         k==='med'?action('使用 +45','heal',g.p.hp>=g.p.maxHp,true):'',
         World.potions.includes(k)?action(k==='poisonPotion'?'饮用（中毒）':'饮用','drink',k==='stoneSkin'&&!g.run,true):'',
         carried&&World.casters.includes(k)&&World.knows(s,k)?World.spells.filter(id=>World.canCast(s,id)).map(id=>btn(db[id],'spell:'+id+':'+k,id===World.spellFor(s,k)?'chosen':'')).join(''):'',
         carried&&World.fieldGoods[k]&&!World.fieldGoods[k].auto&&k!=='balloon'?action(g.run?'使用':'远征时使用','field',!g.run,true):'',
         carried&&g.run&&k!=='balloon'&&!def.packType&&sharedCount(i)&&count('balloon')?action('气球回收 ×'+Math.min(3,quantity,sharedCount(i)),'recover',false,true):'',
         carried&&canDisplay(k)?action('放置','display',false,true):''
       ].join('')}
       ${(carried||!nearby)&&(g.run||home())?action('丢下 ×'+quantity,'leave'):''}
     </div></aside>`
 }
 // Float outside the clipped item grid without changing its cell positions.
 function positionDetails(){
   if(g.container?.warehouse||g.container?.nearby){
     const list=ui.querySelector('.shelves,.nearby-list');
     if(list){
       // Keep the selected stack in view across renders and viewport changes.
       if(!list.dataset.height)list.addEventListener('scroll',()=>{
         if(+list.dataset.height===list.scrollHeight)shelfScroll=list.scrollTop/list.scrollHeight;
         positionDetails()
       });
       if(+list.dataset.height!==list.scrollHeight){
         list.dataset.height=list.scrollHeight;
         list.scrollTop=shelfScroll*list.scrollHeight
       }
     }
   }
   if(!focus||moving||drag?.moving)return;
   const popup=ui.querySelector('.item-popover'),tile=ui.querySelector('.pack-item.picked');
   if(!popup||!tile)return;
   const box=tile.getBoundingClientRect(),panel=ui.getBoundingClientRect();
   const clip=tile.closest('.shelves,.nearby-list')?.getBoundingClientRect()||panel;
   popup.hidden=box.bottom<clip.top||box.top>clip.bottom;
   if(popup.hidden)return;
   const w=popup.offsetWidth,h=popup.offsetHeight,gap=9;
   const middle=(box.left+box.right)/2;
   // Keep descriptions over the same inventory when there is room. In
   // narrow layouts the pointer stays on the stack as the popup shifts.
   const area=tile.closest('section')?.getBoundingClientRect()||panel;
   const x=area.width>=w?Math.max(area.left,Math.min(area.right-w,middle-w/2)):middle-w/2;
   const left=Math.max(gap,Math.min(innerWidth-w-gap,x));
   const above=box.bottom+h+2*gap>innerHeight&&box.top>innerHeight-box.bottom;
   const top=above?box.top-h-gap:box.bottom+gap;
   popup.classList.toggle('above',above);
   popup.style.left=left+'px';
   popup.style.top=Math.max(gap,Math.min(innerHeight-h-gap,top))+'px';
   popup.style.setProperty('--tip',Math.min(w-18,Math.max(18,middle-left))+'px')
 }
 ui.addEventListener('scroll',positionDetails);
 window.addEventListener('resize',positionDetails);
 function pageItems(){
   prev=stamp();
   const i=current();
   if(focus&&(!i?.k||focus.zone==='gear'))pick(null);
   else if(i)quantity=Math.min(i.n,quantity||i.n);
   return current()
 }
 function inventoryPage(left,footer,i,actions=''){
   return `<div class="inventory-columns">${left}${right(actions)}</div>${footer}${details(i)}<div class="loot-ghost" hidden></div>`
 }
 function view(){
   const i=pageItems();
   return inventoryPage(`<section class="personal-side">${choosing?choices():equipment()}</section>`,beltHTML(),i)
 }
 function bagControls(box){
   const plan=I.swapBag(g.pack(),box.grid),blocked=!!plan.error;
   const controls=g.pack().type==='none'?btn('捡起并穿戴','pack:wearPack','primary',blocked):
     btn('收进背包','pack:pickupPack','primary',!!box.grid.items.length)+btn('换上','pack:wearPack','',blocked);
   return `<div class="pack-buttons">${controls}</div>${blocked?'<small class="swap-error">'+plan.error+'</small>':''}`
 }
 function bulkState(box){
   const grids=box.warehouse?box.shelves.map(o=>o.grid):[box.grid],p=g.pack();
   const visible=i=>box.warehouse||!pending(i.id);
   const deposits=box.nearby||!box.warehouse&&scan?.pending.size?[]:I.depositItems(p,s,box);
   return {
     takeAll:grids.some(grid=>grid.items.some(visible)),
     stackTake:grids.some(grid=>grid.items.some(i=>visible(i)&&I.canStack(p,i.k,i))),
     putAll:!!deposits.length,
     stackPut:deposits.some(i=>grids.some(grid=>I.canStack(grid,i.k,i)))
   }
 }
 function bulkBar(box,state,put){
   const label=put?(box.warehouse?'存入仓库':'存入容器'):'取到背包';
   const all=put?'putAll':'takeAll',stack=put?'stackPut':'stackTake';
   const note=put?'转移随身栏和背包内的物品，保留手持武器和穿戴装备':'取出已显现的物品，放不下的留在原处';
   return `<div class="bulk-bar ${put?'deposit':'withdraw'}" role="group" aria-label="${label}">
     <strong>${label}</strong>
     <span title="${note}">${btn('一键转移','pack:'+all,'bulk-move',!state[all])}</span>
     <span title="只补满对面已有的同类物品，不占新格">${btn('一键堆叠','pack:'+stack,'bulk-stack',!state[stack])}</span>
   </div>`
 }
 function containerContents(box,actions){
   return `<section class="loot-source${box.packKey?' ground-pack':''}${s.reduceFlash?' dim-finds':''}">${actions}
     <div class="cargo"><strong>${ico(box.nearby?'bag':box.packKey||'search')}${box.nearby?'地面物品':esc(box.name)}</strong><b data-progress>${progress()}</b></div>
     ${box.nearby?'<div class="nearby-list">'+grid('box')+'</div>':grid('box')}
     ${box.packKey?bagControls(box):box.nearby?'':'<div class="last-find" role="status" aria-live="polite"></div>'}
     <small class="loot-note">${hint()}</small>
   </section>`
 }
 function search(){
   const box=g.container;if(!box)return '';
   if(!box.warehouse)discover(box);
   const i=pageItems(),state=bulkState(box),take=bulkBar(box,state,false);
   return inventoryPage(box.warehouse?warehouseContents(box,take):containerContents(box,take),
     '<div class="loot-controls">堆叠只补同类物品，不占新格<span> · Shift＋左键转移单组 · R 旋转</span></div>',i,
     box.nearby?'':bulkBar(box,state,true))
 }
 function hint(){
   if(g.container?.nearby)return '点选物品或拖入背包，未拾取的物品留在原地';
   if(g.container?.packKey){
     if(g.pack().type==='none')return '穿戴后即可使用包内物资';
     if(g.container.grid.items.length)return '取出全部物品后可收纳 · 换包时合并两包物品';
     const {w,h}=spec[g.container.packKey];
     return '空包占 '+w+'×'+h+' 格 · 旧包优先收入新包'
   }
   if(focus&&focus.zone!=='box'&&current()&&quantity>sharedCount(current()))return '放入的自带物资需在撤离前取回';
   if(!g.container?.grid.items.length)return '容器已空 · 可放入物品';
   return g.peer?'队伍共享搜获 · 放回后双方扣除':'未取走的物品留在容器中'
 }
 function equip(slot,id){
   const worn=g.pack().gear[slot];
   if(id==null&&!worn){
     id=g.pack().items.find(i=>i.k===I.gearSlots[slot])?.id;
     if(!id)return tell('未携带对应装备')
   }
   g.bagOp({action:'wear',slot,id});pick(null);render()
 }
 function command(key){
   const i=current(),id=i?.id;
   if(key==='toggleRaid'){raidView=!raidView;swap=null;render();return}
   if(key==='clearRaid'){
     s.raidBelt.fill(null);s.raidExtra.fill(null);delete s.raidCopies;
     return saveBelt(true)
   }
   if(key==='prevShelf'||key==='nextShelf')return scrollShelf(key==='prevShelf'?-1:1);
   if(g.container&&['takeAll','stackTake','putAll','stackPut'].includes(key)){
     if(prev!==stamp()){pick(null);render();return tell('物资已变化，请重试')}
     const box=g.container;
     if(!bulkState(box)[key])return;
     const put=key==='putAll'||key==='stackPut';
     const op={action:'bulk',key:box.key,rev:box.rev,put,stack:key==='stackTake'||key==='stackPut'};
     if(!put&&!box.warehouse&&!box.nearby)op.ids=box.grid.items.filter(i=>!pending(i.id)).map(i=>i.id);
     pick(null);g.takeLoot(op);render();return
   }
   if(i&&g.container&&(key==='transfer'||external(focus.zone)&&['wearStore','wear','equip','heal','drink','useDiagram','leave'].includes(key))){
     if(prev!==stamp()){pick(null);render();return tell('物资已变化，请重新选择')}
     return containerAction(i,focus.zone,quantity,['heal','drink','useDiagram'].includes(key)?'consume':key)
   }
   if(key==='recover'&&i){
     const balloon=g.pack().items.find(a=>a.k==='balloon');
     if(balloon)g.bagOp({action:'field',k:'balloon',id:balloon.id,target:id,good:i.k,n:quantity});
     pick(null);render();return
   }
   if(key==='turnHero'){rear=!rear;render();return}
   if(key==='moveItem'&&i){moving=true;render();return}
   if(key==='turn')return rotate();
   if(i&&['less','more','amount'].includes(key)){
     quantity=key==='amount'?(quantity===1?i.n:1):Math.max(1,Math.min(i.n,quantity+(key==='more'?1:-1)));
     render();return
   }
   if(key.startsWith('gear-'))return equip(key.slice(5));
   if(key==='removePack'){
     g.bagOp({action:'wear',slot:'back'});pick(null);render();return
   }
   if((key==='pickupPack'||key==='wearPack')&&g.container?.packKey){
     const {key:source,rev}=g.container;
     pick(null);g.takeLoot({action:key,key:source,rev});return
   }
   if(key==='wear'&&i)return equip(spec[i.k].packType?'back':I.gearSlot(i.k),id);
   turn=false;
   if(key==='info')pick(null);
   else if(key==='bags'){pick(null);choosing=true}
   else if(key==='unarmed')g.bagOp({action:'equip',k:'unarmed'});
   else if(key==='heal')g.heal(false,id);
   else if(key==='useDiagram'){
     if(i&&g.bagOp({action:key,id,k:i.k}))pick(null)
   }
   else if(key==='display'){
     if(canDisplay(i?.k)&&g.bagOp({action:'display',k:i.k,id}))return g.menu('')
   }
   else if(key==='leave'&&g.peer&&g.run&&i&&sharedCount(i)&&ui.querySelector('[data-go="pack:leave"]')?.textContent!=='确认丢下'){
     ui.querySelector('[data-go="pack:leave"]').textContent='确认丢下';
     tell('双方都会丢下这份搜获');return
   }else{
     if(g.bagOp({action:key,id,k:i?.k,n:quantity})&&key==='leave')pick(null)
   }
   render()
 }
 // Prepare the same placement for live feedback and for the actual drop.
 function placement(zone,x,y){
   const i=current(),source=focus?.zone;
   if(!i?.k)return {error:'物资已变化'};
   const op={id:focus?.id,k:i.k,n:quantity,rot:i.rot!==turn,x,y,pocket:zone==='pocket'};
   const p=g.pack();
   const from=shelfIndex(source),to=shelfIndex(zone);
   if(from>=0||to>=0){
     if(!g.container?.warehouse||prev!==stamp())return {error:'仓库物资已变化'};
     Object.assign(op,{key:g.container.key,rev:g.container.rev,from,to});
     const plan=from===to?I.move(zonePack(source),op):I.transfer(zonePack(source),zonePack(zone),op);
     return {op,plan,loot:true}
   }
   if(source==='gear')return {plan:I.wear(p,focus.id,null,op),op:{action:'wear',slot:focus.id,position:op}};
   if(source==='box'||zone==='box'){
     const box=g.container;
     if(!box||prev!==stamp())return {error:'物资已变化'};
     if(box.nearby&&zone==='box')return {error:source==='box'?'请拖入随身栏或背包':'请使用物品详情中的「丢下」'};
     if(zone==='box'&&scan?.pending.size){
       const size=shape({...i,rot:op.rot});
       if(box.grid.items.some(j=>pending(j.id)&&x<j.x+shape(j).w&&x+size.w>j.x&&y<j.y+shape(j).h&&y+size.h>j.y))return {error:'该位置正在搜寻'}
     }
     op.key=box.key;op.rev=box.rev;
     op.action=source===zone?'sort':zone==='box'?'put':'take';
     const error=op.action==='put'&&I.depositError(i.k,box.packKey);
     if(error)return {error};
     const plan=op.action==='sort'?I.move(box.grid,op):I.transfer(zonePack(source),zonePack(zone),op);
     return {op,plan,loot:true}
   }
   op.action='move';return {op,plan:I.move(p,op)}
 }
 function put(zone,x,y){
   if(!current()?.k){render();return}
   const {error,op,plan,loot}=placement(zone,x,y);
   if(error||plan.error){
     tell(error||plan.error);
     pick(null)
   }else{
     if(loot)g.takeLoot(op);else g.bagOp(op);
     pick(null)
   }
   render()
 }
 function rotate(){
   const i=current();
   if(!active()||!i?.k||spec[i.k].h===spec[i.k].w)return;
   turn=!turn;
   if(drag?.moving)return preview(drag.x,drag.y);
   if(turn&&quantity===i.n&&placement(focus.zone,i.x,i.y).plan?.pack)return put(focus.zone,i.x,i.y);
   render()
 }
 function targetAt(x,y){
   const el=document.elementFromPoint(x,y),grid=el?.closest('[data-zone]');
   if(!grid)return {el};
   const zone=grid.dataset.zone,b=bounds(zone),rect=grid.getBoundingClientRect();
   const u=(x-rect.left)*b.w/rect.width,v=(y-rect.top)*b.h/rect.height;
   const i=current(),size=shape({...i,rot:i.rot!==turn});
   const match=zonePack(zone).items.find(a=>a.id===+el.closest('[data-object]')?.dataset.object);
   if(match&&I.sameStack(match,i)&&spec[i.k].max>1&&(zone!==focus?.zone||match.id!==focus.id)){
     return {grid,zone,x:match.x,y:match.y,...shape(match)}
   }
   const local=drag?.moving&&zone===focus?.zone;
   return {grid,zone,x:local?Math.round(u-drag.fx*size.w):Math.floor(u),
     y:local?Math.round(v-drag.fy*size.h):Math.floor(v),...size}
 }
 function hidePreview(){
   for(const el of ui.querySelectorAll('.pack-shadow,.loot-ghost'))el.hidden=true;
   const note=ui.querySelector('.loot-note');
   if(note){note.textContent=hint();note.classList.remove('bad')}
 }
 function preview(cx,cy){
   hidePreview();
   const i=current();if(!i?.k)return;
   const {zone,grid,x,y,w,h}=targetAt(cx,cy);
   if(!grid){
     if(drag?.moving){
       const ghost=ui.querySelector('.loot-ghost');
       ghost.hidden=false;ghost.innerHTML=ico(i.k);
       ghost.style.transform=`translate(${cx-23}px,${cy-23}px)`
     }
     return
   }
   const {plan,error}=placement(zone,x,y),bad=error||plan?.error;
   const b=bounds(zone),shadow=grid.querySelector('.pack-shadow');
   shadow.hidden=false;shadow.classList.toggle('bad',!!bad);
   shadow.classList.toggle('rotated',i.rot!==turn);
   shadow.style.cssText=`left:${100*x/b.w}%;top:${100*y/b.h}%;width:${100*w/b.w}%;height:${100*h/b.h}%`;
   shadow.innerHTML=ico(i.k);shadow.dataset.amount=bad?'×':plan.stack?'+'+plan.n:quantity;
   const note=ui.querySelector('.loot-note');
   if(note){
     note.classList.toggle('bad',!!bad);
     if(!bad&&g.run&&zone==='box'&&focus.zone!=='box'&&plan.n>sharedCount(i)){
       note.textContent=db[i.k]+' ×'+plan.n+' · 撤离前记得取回';return
     }
     note.textContent=bad||db[i.k]+' ×'+plan.n+' · '+(plan.stack?'合并':zone==='box'?'放入容器':zone==='pocket'?'放入随身栏':'放入背包')
   }
 }
 function cancel(){
   if(!drag)return;
   drag=null;pick(null);render()
 }
 function containerAction(i,zone,n,key='transfer'){
   const box=g.container,from=shelfIndex(zone);
   if(box.nearby&&!external(zone))return tell('请使用物品详情中的「丢下」');
   if(key==='transfer'&&!external(zone)&&scan?.pending.size)return tell('搜寻中，可拖入空格');
   const op={key:box.key,rev:box.rev,id:i.id,k:i.k,n};
   if(box.warehouse)Object.assign(op,{from,to:from<0?0:-1});
   if(key==='transfer'){
     op.quick=true;
     if(!box.warehouse)op.action=zone==='box'?'take':'put'
   }else op.action=key;
   g.takeLoot(op);pick(null);render()
 }
 function quickTransfer(a){
   const {source,object}=a.dataset;
   const i=zonePack(source)?.items.find(i=>i.id===+object);
   if(!i||source==='box'&&pending(i.id))return;
   if(g.container)return containerAction(i,source,i.n);
   pick(null);g.bagOp({action:'quickMove',id:i.id,k:i.k});render()
 }
 ui.addEventListener('pointerdown',e=>{
   if(!active()||e.button||drag)return;
   const a=e.target.closest('[data-source],[data-belt]');
   if(!a)return;
   if(g.container&&prev!==stamp()){render();return}
   const r=a.getBoundingClientRect();
   drag={el:a,id:a.dataset.gear||+a.dataset.object,zone:a.dataset.source,slot:a.dataset.belt,
     pointer:e.pointerId,x:e.clientX,y:e.clientY,fx:(e.clientX-r.left)/r.width,fy:(e.clientY-r.top)/r.height}
 });
 // Keep a quick swipe over a grid from swallowing the next tap as a scroll stop.
 ui.addEventListener('touchmove',e=>{
   if(drag?.moving&&e.cancelable)e.preventDefault()
 },{passive:false});
 window.addEventListener('pointermove',e=>{
   if(!active())return;
   const x=e.clientX,y=e.clientY;
   if(!drag){
     if(e.pointerType==='mouse'&&(moving||turn)&&current())preview(x,y);
     return
   }
   if(drag.pointer!==e.pointerId)return;
   if(!drag.moving){
     if(Math.hypot(x-drag.x,y-drag.y)<4)return;
     drag.moving=true;drag.el.classList.add('held-item');
     const popup=ui.querySelector('.item-popover');
     if(popup)popup.hidden=true;
     if(drag.slot){pick(null);swap=drag.slot}
     else if(focus?.id!==drag.id||focus.zone!==drag.zone)pick(drag.zone,drag.id)
   }
   drag.x=x;drag.y=y;
   if(!drag.slot)preview(x,y)
 });
 window.addEventListener('pointerup',e=>{
   const d=drag;
   if(!d||d.pointer!==e.pointerId)return;
   if(!d.moving){drag=null;return}
   skip=performance.now()+80;
   const target=current()?.k&&!d.slot?targetAt(e.clientX,e.clientY):{el:document.elementFromPoint(e.clientX,e.clientY)};
   drag=null;
   const slot=target.el?.closest('[data-belt]')?.dataset.belt;
   if(slot){
     if(d.slot)return exchange(d.slot,slot);
     const k=current()?.k;
     if(k&&address(slot)?.group!=='belt')return bind(slot,k);
     const source=I.homeKey(s,Object.hasOwn(World.crops,k)?'seed':k);
     if(source)return exchange(source,slot);
     tell('请拖到出征物品栏')
   }
   const gear=target.el?.closest('[data-gear]')?.dataset.gear;
   if(gear&&d.zone&&d.zone!=='gear'){
     if(gear==='back'?spec[current()?.k]?.packType:I.gearSlots[gear]===current()?.k)return equip(gear,d.id);
     tell('装备不匹配')
   }
   if(target.grid)return put(target.zone,target.x,target.y);
   swap=null;pick(null);render()
 });
 window.addEventListener('pointercancel',cancel);
 window.addEventListener('blur',cancel);
 ui.addEventListener('pointerleave',()=>{if(!drag)hidePreview()});
 ui.addEventListener('click',e=>{
   if(!active())return;
   if(performance.now()<skip){e.stopPropagation();return}
   const a=e.target.closest('[data-object],[data-cell],[data-belt]');
   if(!a){
     if((focus||swap)&&!e.target.closest('button,.item-popover')){pick(null);render()}
     return
   }
   if(g.container&&prev!==stamp()){pick(null);render();return}
   if(e.shiftKey&&!e.button&&a.dataset.object){
     e.preventDefault();e.stopPropagation();return quickTransfer(a)
   }
   if(a.dataset.belt){
     if(address(a.dataset.belt)?.group!=='belt'){
       if(focus&&current()?.k)return bind(a.dataset.belt,current().k);
       if(swap===a.dataset.belt)return bind(swap,null)
     }
     if(swap)return exchange(swap,a.dataset.belt);
     if(focus)pick(null);
     swap=a.dataset.belt;render();return
   }
   const zone=a.closest('[data-zone]').dataset.zone;
   if(a.dataset.object){
     const id=+a.dataset.object,i=zonePack(zone).items.find(a=>a.id===id);
     if(focus?.zone===zone&&focus.id===id)pick(null);
     else if(i&&focus&&current()&&I.sameStack(i,current())&&spec[i.k].max>1)return put(zone,i.x,i.y);
     else pick(zone,id);
     render();return
   }
   if(!current())return;
   const n=+a.dataset.cell,w=bounds(zone).w;
   put(zone,n%w,Math.floor(n/w))
 });
 ui.addEventListener('contextmenu',e=>{
   const key=e.target.closest('[data-belt]')?.dataset.belt;
   if(key){e.preventDefault();if(!drag)bind(key,null);return}
   const a=e.target.closest('[data-object]');
   if(!a)return;
   e.preventDefault();
   if(!drag)pick(a.dataset.source,+a.dataset.object);
   rotate()
 });
 return {view,search,header,drawHero,positionDetails,reset,command,rotate,refresh,update,slot,beltHTML,weaponStatus,weaponTags}
};
