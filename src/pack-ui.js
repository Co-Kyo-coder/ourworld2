// Grid gestures share the same placement checks as the host simulation.
window.PackUI=(g,ui,helpers)=>{
 'use strict';
 const {ico,btn,render,notice,esc}=helpers;
 const s=g.own,I=Inventory,{spec,packs,shape,kg,load,cells}=I,{db}=World;
 // Keep the original slot IDs for clicks, drag targets and saved layouts.
 const slotLabel=key=>g.bindings?.slot(key)??key;
 const keyLabel=key=>esc(g.bindings?.label('Key'+key)??key);
 const hintKeys=text=>text&&g.bindings?g.bindings.hint(text):text;
 const fixedKeys=I.keys.raidBelt.slice(0,I.fixedGroups.length);
 const sharedSlots=()=>esc(I.keys.raidBelt.slice(fixedKeys.length).map(slotLabel).join('、'));
 let focus,turn,quantity,lastTap,drag,prev,skip,choosing,raidView,batch,review,spellPicker;
 const active=()=>ui.classList.contains('packing')&&!!ui.querySelector('.pack-grid');
 const home=()=>!g.run&&!g.guest;
 const visiting=()=>!g.run&&g.guest;
 const pickupSource=box=>box?.nearby||box?.parcel;
 const canDisplay=k=>home()&&World.placeables.includes(k);
 const personalGrid=()=>g.run&&g.guest&&g.packPreview||g.pack();
 const zonePack=z=>shelfIndex(z)>=0?g.container?.shelves?.[shelfIndex(z)]?.grid:z==='box'?g.container?.grid:personalGrid();
 const bounds=z=>I.area(zonePack(z),z==='pocket');
 const seed=k=>Object.hasOwn(World.crops,k);
 const itemName=i=>i.k==='dish'?Cooking.name(i.dish):db[i.k]+(i.thickness?'（'+Cooking.sheetNames[i.thickness]+'）':'');
 const count=k=>(s.bag[k]||0)+(g.run?.loot[k]||0);
 const drawsFromStorage=k=>k==='block'||seed(k);
 const slotCount=(k,stock)=>home()&&drawsFromStorage(k)?World.available(s,k,stock):count(k);
 const foundCount=i=>I.uniqueItem(i.k)?(i.shared?1:0):(World.recoverable(i.k)?g.run?.knifeLoot?.[I.stackKey(i)]||0:g.run?.loot[i.k]||0);
 const measurements=(i,n=i.n)=>I.isFish(i.k)?Fish.size(i):kg(spec[i.k].g*n)+' kg';
 const selected=k=>I.equipped(g.pack(),k,k===s.weapon?s.weaponId:undefined);
 function bound(k){
   const p=g.pack(),i=I.equipped(p,k,s.raidCopies?.[k]??(k===s.weapon?s.weaponId:undefined));
   // Ordinary slots can fall back to another loose copy, never a weapon group.
   return i?.mount?p.items.find(a=>a.k===k&&!a.mount):i
 }
 const inHand=i=>i.k===s.weapon&&selected(i.k)?.id===i.id||i.k===s.offhand&&i.id===s.offhandId;
 const groupName={waist:'腰挂',sling:'背挂'};
 const weaponGroup=mount=>mount==='sling'?'sling':'waist';
 const isGroup=k=>I.fixedGroups.includes(k);
 const groupItems=(key,p=g.pack())=>(key==='waist'?['main','off']:['sling']).map(m=>I.mounted(p,m)).filter(Boolean);
 const usingGroup=key=>s.weaponGroup===key&&(g.run||g.tool===s.weapon)&&!g.display;
 const meterLabel=k=>k==='med'?'药量':'耐久';
 const melee=i=>World.attacks[i.k]?.mode==='melee';
 const coating=i=>!i?.coating?'':melee(i)?'附毒剩余 '+i.coating+' 次攻击':'整组附毒';
 const poisonMark=i=>i?.coating?'<span class="poison-mark" aria-hidden="true">毒'+(melee(i)?i.coating:'')+'</span>':'';
 const condition=i=>(spec[i.k].maxDurability?' · '+meterLabel(i.k)+' '+I.durability(i)+'/'+I.maxLife(i):'')+
   (World.casters.includes(i.k)?' · '+db[World.itemSpell(s,i)]:'')+
   (i.coating?' · '+coating(i):'');
 function itemTags(k){
   const tags=spec[k]?.tags;
   if(!tags?.length)return '';
   const label=World.weaponTags[k]?'武器标签':'物品标签';
   return '<div class="item-tags" role="group" aria-label="'+label+'">'+
     tags.map(tag=>'<span>'+esc(tag)+'</span>').join('')+'</div>'
 }
 function damagePanel(k,copy,showAmmo=true){
   const stats=WeaponDamage.describe(k,{profile:s,pack:g.pack(),copy,loot:g.run?.loot});
   if(!stats)return '';
   const {lines,action,bonuses,conditions}=stats;
   const weapon=World.weapons.includes(k)&&I.graded(k),q=weapon&&copy&&I.quality(k,copy);
   const rounds=showAmmo&&World.ammoOrder[World.armory[k]?.ammo];
   const grade=[];
   if(weapon&&!copy)grade.push('普通品质预览');
   if(q?.damage&&lines.some(l=>l.type==='physical'||l.type==='spell'))grade.push('基础伤害 +'+q.damage+'%');
   if(q?.life&&spec[k].maxDurability)grade.push('耐久上限 +'+q.life+'%');
   return `<div class="weapon-damage" role="group" aria-label="当前属性">
     ${lines.map(l=>'<b data-damage="'+l.type+'">'+esc(l.label+' '+l.value)+'</b>').join('')}
     ${grade.length?'<span style="color:'+(q?.color||'var(--soft)')+'">'+grade.join(' · ')+'</span>':''}
     ${bonuses.length?'<span class="damage-bonuses">已计入　'+esc(bonuses.join(' · '))+'</span>':''}
     ${conditions.map(text=>'<span class="damage-condition">'+esc(text)+'</span>').join('')}
     ${action?'<span>'+esc(hintKeys(action))+'</span>':''}
     ${rounds?'<span>每次消耗 1 发，装填顺序　'+rounds.map(id=>esc(db[id])).join(' → ')+'</span>':''}
   </div>`
 }
 function wearMeter(i,label=meterLabel(i.k)){
   const max=I.maxLife(i),remaining=I.durability(i);
   if(!max)return '';
   const value=remaining??max,fraction=value/max;
   return `<span class="weapon-wear${fraction<=.2?' low':''}" style="--left:${100*fraction}%">
     <span class="wear-reading">${label}${label?' ':''}${value}/${max}</span></span>`
 }
 function weaponStatus(){
   if(s.offhand)return groupItems('waist').map((i,j)=>{
     const label=(j?'副手':'主手')+' · '+db[i.k]+condition(i);
     return '<span class="cue held-weapon" aria-label="'+label+'" title="'+label+'">'+ico(i.k)+
       (World.throwable(i.k)?'<b>×'+i.n+'</b>':wearMeter(i))+poisonMark(i)+'</span>'
   }).join('');
   // The combat hand may have switched to a sword after the last round.
   const k=g.weapon;
   if(World.throwable(k)){
     const item=selected(k);
     return '<span class="cue held-weapon">'+ico(k)+db[k]+'<b>×'+(s.weaponGroup||item?.coating?item?.n:count(k))+'</b>'+poisonMark(item)+'</span>'
   }
   if(!spec[k]?.maxDurability)return '';
   const i=selected(k);
   return i?'<span class="cue held-weapon" aria-label="'+db[k]+condition(i)+'">'+ico(k)+wearMeter(i)+poisonMark(i)+'</span>':''
 }
 const tint=(k,style='',i)=>I.preparedFood(k)?`data-prepared style="${style}"`:
   I.quality(k,i)?`data-quality="${I.rank(k,i)}" style="--tint:${I.quality(k,i).color};${style}"`:'';
 const qualityName=(k,i)=>!I.preparedFood(k)&&I.quality(k,i)?' · '+I.qualityLabel(k,i):'';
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
     scan={pending:new Set(ids),total:ids.length,spent:0,lit:new Map()};
     searches.set(box.key,scan)
   }
   const activeId=upcoming();
   for(const id of scan.pending)if(!box.grid.items.some(i=>i.id===id))scan.pending.delete(id);
   // A teammate can remove the stack in progress. Its time belongs to that ID.
   if(upcoming()!==activeId)scan.spent=0;
   scan.rev=box.rev
 }
 const pending=id=>scan?.pending.has(id);
 const upcoming=()=>scan.pending.values().next().value;
 const scanned=i=>Math.min(100,100*scan.spent/I.quality(i.k,i).wait).toFixed(2)+'%';
 function progress(){
   if(pickupSource(g.container))return g.container.grid.items.length+' 组';
   return scan.pending.size?'搜寻 '+(scan.total-scan.pending.size)+' / '+scan.total:cells(g.container.grid)+' / '+bounds('box').w*bounds('box').h+' 格'
 }
 function update(dt){
   elapsed+=dt;
   if(drag?.holdAt<=elapsed&&!drag.moving&&active())startHold(drag);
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
   if(!scan?.pending.size||!box||window.document?.hidden||expedition!==g.run||
      searches.get(box.key)!==scan||scan.rev!==box.rev)return;
   // Charge the current stack, including the first, using the actual rolled
   // grade. Carry only the frame remainder into the next stack.
   scan.spent+=dt*(1+World.bonus(g.pack(),'search')/100);
   let found;
   while(scan.pending.size){
     const id=upcoming(),i=box.grid.items.find(item=>item.id===id);
     const slot=ui.querySelector('[data-hidden-id="'+id+'"]');
     if(!i||!slot)break;
     const q=I.quality(i.k,i);
     if(scan.spent+1e-9<q.wait){
       if(found)slot.classList.add('scanning');
       slot.style.setProperty('--scanned',scanned(i));
       break
     }
     if(prev!==stamp())break;
     scan.spent=Math.max(0,scan.spent-q.wait);
     scan.pending.delete(id);scan.lit.set(id,elapsed);
     // Replace only this stack, preserving drag gestures on earlier items.
     slot.outerHTML=tile(i,'box');
     Sound.play('reveal'+I.rank(i.k,i));
     found=i
   }
   if(!found)return;
   ui.querySelector('[data-progress]').textContent=progress();
   // Revealing a stack can enable take/merge without interrupting a drag.
   if(!batch&&!review)for(const [key,enabled] of Object.entries(bulkState(box))){
     const button=ui.querySelector('[data-go="pack:'+key+'"]');
     if(button)button.disabled=!enabled
   }
   const info=ui.querySelector('.last-find');
   info.textContent=(I.preparedFood(found.k)?'':I.qualityLabel(found.k,found)+' · ')+itemName(found)+(found.n>1?' ×'+found.n:'');
   info.style.color=I.preparedFood(found.k)?'':I.quality(found.k,found).color
 }
 function reset(){
   shelfScroll=0;
   coatPreview=null;
   scan?.lit.clear();
   scan=model=null;rear=false;
   if(!g.run){searches.clear();expedition=null}
   focus=drag=lastTap=batch=review=spellPicker=null;raidView=turn=choosing=false;quantity=skip=0
 }
 function tell(t){notice(t,{bag:null},t)}
 function stamp(){
   return JSON.stringify([personalGrid(),s.day,s.coins,g.canSellHere?.(),s.weapon,s.weaponId,s.spell,s.bookSpell,
     s.breadBuff,s.dishBuff,!!g.p.stoneSkin,!!g.p.itemUse,g.run?.loot,g.p.hp,g.p.pinWard>=World.wardCap(g.p,'pinWard'),
     visiting()&&g.visitorPermissions,g.container&&[g.container.key,g.container.rev],g.bindings?.revision])
 }
 function refresh(){if(active()&&!drag&&prev!==stamp())render()}
 function current(){
   if(!focus||focus.zone==='box'&&pending(focus.id))return;
   if(focus.zone==='gear'){
     const i=I.gearItem(g.pack(),focus.id);
     return i&&{...i,n:1,rot:false}
   }
   if(focus.zone==='accessory')return g.pack().accessories?.[focus.id];
   return zonePack(focus.zone)?.items.find(i=>i.id===focus.id)
 }
 function pick(zone,id){
   turn=choosing=false;lastTap=null;
   focus=zone?{zone,id}:null;
   quantity=current()?.n||0
 }
 function groups(edit=false){
   if(visiting())return edit?[]:['raidBelt','raidExtra'];
   return home()&&!(edit&&raidView)?['belt','raidBelt']:['raidBelt','raidExtra']
 }
 const keysFor=group=>I.keysFor(s,group);
 function address(key){
   if(fixedKeys.includes(key))return;
   const group=groups(true).find(a=>keysFor(a).includes(key));
   return group&&{group,index:keysFor(group).indexOf(key)}
 }
 function slotItem(k){
   if(World.arrowOrder.includes(k))return g.pack().items.find(i=>i.k===k&&i.coating);
   if(k==='dish')return g.pack().items.find(i=>i.k===k&&(s.raidCopies?.dish==null||s.raidCopies.dish===i.id));
   if(World.isAccessory(k))return boundAccessory(k);
   if(k==='med')return g.salveItem(s.raidCopies?.med)||g.salveItem();
   if(!I.graded(k)&&!World.throwable(k)&&!World.fieldGoods[k]?.repairSlot)return null;
   const slot=I.gearSlot(k);
   return bound(k)||(slot&&g.pack().gear[slot]===k?I.gearItem(g.pack(),slot):null)
 }
 function slotNumber(k,stock){
   if(!k)return null;
   const rounds=World.ammoFor(k);
   if(rounds&&count(k))return rounds.reduce((n,id)=>n+count(id),0);
   return k==='med'||spec[k]?.max>1?slotCount(k,stock):null
 }
 // Only visible bindings affect the HUD. Keep the inventory editor independent
 // of this snapshot, including its alternate raid layout.
 let beltStamp,salveLeft;
 function updateBelt(node,stock){
   if(!stock&&home()&&s.raidBelt.some(drawsFromStorage))stock=World.materials(s);
   const state=[g.tool,s.weapon,s.weaponId,s.weaponGroup,!!g.run,g.guest,g.display?.k,g.display?.key,g.bindings?.revision];
   let salve;
   for(const group of groups()){
     state.push(group,keysFor(group).length);
     for(const k of s[group]){
       state.push(k);
       if(!k||group==='belt')continue;
       if(isGroup(k)){
         for(const i of groupItems(k))state.push(i.id,i.k,i.quality,i.durability,i.coating,i.spell,i.n,slotNumber(i.k));
         continue
       }
       const item=slotItem(k);
       if(k==='med')salve=item;
       if(k==='torch')state.push(item?.durability);
       if(World.casters.includes(k))state.push(item?.spell);
       state.push(!!slotCount(k,stock),slotNumber(k,stock),item?.id,item?.quality,item?.coating,item?.dish?.recipe)
     }
   }
   const next=JSON.stringify(state);
   const left=I.durability(salve);
   if(next!==beltStamp){
     node.innerHTML=beltHTML(true,stock);
     beltStamp=next
   }else if(salve&&salveLeft!==left){
     // A single jar can tick many times a second. Keep every other slot mounted.
     const meter=node.querySelector?.('.salve-level');
     if(meter){
       meter.style.setProperty('--left',100*left/I.maxLife(salve)+'%');
       meter.parentElement.dataset.name=db.med+condition(salve)
     }
   }
   salveLeft=left
 }
 function groupShortcut(k,key,hud){
   const items=groupItems(k),label=groupName[k]+' · '+(items.map(i=>db[i.k]+condition(i)).join(' ＋ ')||'空位');
   const active=!!usingGroup(k),shortcut=esc(slotLabel(key));
   const tip=label+' · 在背包挂位中更换';
   const go=hud?'slot:'+key:'pack:draw-'+k;
   const attrs=hud?'data-name="'+tip+'"':'title="'+tip+'"'+(items.length?'':' disabled');
   const cls=[active?'active':'',items.length?'':'missing',shortcut.length>2?'wide-key':''].join(' ');
   const rounds=items.find(i=>World.armory[i.k]?.ammo||World.armory[i.k]?.branch==='弓弩');
   const icons=items.map(i=>`<span class="grip-icon" ${tint(i.k,'',i)}>${ico(i.k)}
     ${World.throwable(i.k)?'<small>'+i.n+'</small>':wearMeter(i,'')}${poisonMark(i)}</span>`).join('');
   return `<button class="mount-shortcut ${cls}" data-group="raidBelt" data-weapon-group="${k}" data-go="${go}" aria-pressed="${active}" ${attrs} aria-label="${label} ${shortcut}">
     <b>${shortcut}</b><span class="grip-icons">${icons||groupName[k]}</span>${rounds?'<em>'+slotNumber(rounds.k)+'</em>':''}</button>`
 }
 function beltHTML(hud=false,stock){
   const display=hud&&g.display;
   const displayKey=display&&(display.key??I.keys.raidBelt[s.raidBelt.indexOf(display.k)]);
   const sections=groups(!hud),atHome=sections.includes('belt');
   if(!sections.length)return '';
   function button(group,key,j){
     if(fixedKeys.includes(key)||visiting())return '';
     const k=s[group][j];
     const island=group==='belt';
     const copy=slotItem(k);
     const off=k&&!island&&(k==='dish'||World.weapons.includes(k)?!copy:!slotCount(k,stock));
     if(hud&&group==='raidExtra'&&(!k||off))return '';
     const bare=hud&&!k&&group==='raidBelt'&&j===s[group].findIndex((item,n)=>n>=fixedKeys.length&&!item);
     if(!atHome&&hud&&!k&&!bare)return '';
     const n=off&&World.weapons.includes(k)?null:slotNumber(k,stock);
     const label=!k?(hud?'切换空手':'空位 · 可绑定物品'):(copy?.dish?esc(itemName(copy)):db[k])+(
       seed(k)?(atHome?' · 点空田播种':' · 回家园播种'):'');
     const active=display?key===displayKey&&k===display.k:bare?g.tool==='unarmed':hud&&k===g.tool&&(island||atHome&&seed(k)||World.weapons.includes(k)&&copy?.id===s.weaponId);
     const shortcut=slotLabel(key),keyText=esc(shortcut),wide=shortcut.length>2;
     const cls=[active?'active':'',off?'missing':'',!k?'empty':'',wide?'wide-key':''].join(' ');
     const name=k==='med'&&copy?label+condition(copy):label+qualityName(k,copy)+
       (copy&&(k==='torch'||World.casters.includes(k))?condition(copy):copy?.coating?' · '+coating(copy):'');
     const meter=k==='torch'&&copy?wearMeter(copy,''):
       k==='med'&&copy?'<i class="salve-level" style="--left:'+100*I.durability(copy)/I.maxLife(copy)+'%"></i>':'';
     const tooltip=wide?name+' · '+keyText:name;
     const binding=hud?`data-go="slot:${key}" aria-pressed="${!!active}" data-name="${tooltip}"`:`data-belt="${key}" title="${tooltip}"`;
     return `<button class="${cls}" data-group="${group}" ${tint(k,'',copy)} ${binding} aria-label="${label} ${keyText}">
       <b>${keyText}</b>${k?ico(copy?.dish?.recipe||k):bare?ico('unarmed'):hud?'<span>·</span>':'<span>＋</span>'}${n===null?'':'<em>'+n+'</em>'}${meter}${poisonMark(copy)}</button>`
   }
   function part(name,label,slots){
     return slots&&`<div class="bar-part bar-${name}" role="group" aria-label="${label}">${slots}</div>`
   }
   const row=group=>keysFor(group).map((key,j)=>button(group,key,j)).join('');
   const buttons=part('mounts','固定武器挂位',I.fixedGroups.map((k,j)=>groupShortcut(k,fixedKeys[j],hud)).join(''))+
     part('raid','出征物品',row('raidBelt')+(atHome?'':row('raidExtra')))+(atHome?part('home','家园快捷栏',row('belt')):'');
   if(hud)return buttons+(g.guest&&!g.run?'<div class="bar-part"><button data-go="bag">'+ico('bag')+'</button></div>':'');
   const full=g.run||raidView;
   const hint=full?'拖入绑定 · 拖动换位 · 连点清格':sharedSlots()+' 可绑定物品 · 拖动换位';
   const title=`<strong>${full?'出征物品':'家园快捷栏'}</strong>`;
   const actions=`<div class="belt-actions">${home()?btn(raidView?'返回家园栏':'全部出征格','pack:toggleRaid'):''}
     ${full?btn('清空物品格','pack:clearRaid'):''}</div>`;
   return `<div class="belt-title">${full?title:actions}<small>${hint}</small>${full?actions:title}</div><div class="belt">${buttons}</div>`
 }
 function slot(key){
   if(batch||review)return;
   const group=groups().find(a=>keysFor(a).includes(key));
   if(!group)return;
   if(g.display)g.cancelDisplay();
   const index=keysFor(group).indexOf(key),k=group==='raidBelt'&&I.fixedGroups[index]||s[group][index];
   if(group==='belt')return g.select(k);
   if(isGroup(k))return g.bagOp({action:'group',group:k});
   if(visiting())return;
   if(seed(k)){
     if(!home())return tell('回到家园后可在农田播种');
     if(!slotCount(k))return tell(db[k]+'已用完');
     return g.select(k)
   }
   if(k&&!slotCount(k))return tell('未携带'+db[k]);
   if(k==='dish'&&!slotItem(k))return tell('这份料理已用完，请重新绑定');
   if(k==='med')return g.heal(false,slotItem(k)?.id);
   const id=k?bound(k)?.id:undefined;
   if(World.weapons.includes(k)&&id==null)return tell(db[k]+'已装在挂位，请从腰挂或背挂取用');
   if(!k||World.weapons.includes(k))return g.bagOp({action:'equip',k:k||'unarmed',id});
   if(World.placeables.includes(k))return g.selectCollectible(k,id,key);
   if(Object.hasOwn(World.buildingPlans,k))return home()?helpers.openIsland(World.buildingPlans[k]):tell('回岛后在木屋科技树使用');
   if(Object.hasOwn(World.diagramTargets,k))return g.bagOp({action:'useDiagram',id,k});
   if(k==='balloon')return tell('请在背包选择战利品，点击「气球回收」');
   if(World.fieldGoods[k]&&!World.fieldGoods[k].auto)return g.bagOp({action:'field',k,id});
   if(World.potions.includes(k))return g.bagOp({action:'drink',id});
   if(spec[k].group==='food')return g.bagOp({action:'eat',id});
   if(spec[k].packType)return g.bagOp({action:'wear',slot:'back',id});
   if(World.isAccessory(k)){
     const p=g.pack(),slot=I.accessorySlot(p,k),item=boundAccessory(k);
     if(!slot)return tell('饰品位已满，可在装备页拖动替换');
     return g.bagOp({action:'wear',slot,id:p.accessories?.[slot]?.id===item?.id?undefined:item?.id})
   }
   if(spec[k].group==='gear'){
     const slot=I.gearSlot(k);
     return g.bagOp({action:'wear',slot,id})
   }
   tell(db[k]+' ×'+count(k))
 }
 function boundAccessory(k){
   const p=g.pack(),worn=p.accessories?.[I.accessorySlot(p,k)];
   return worn?.k===k&&(s.raidCopies?.[k]===worn.id||!bound(k))?worn:bound(k)
 }
 function saveBelt(disarm=false){
   pick(null);
   if(home()&&!s.raidBelt.includes(g.seed)){
     if(g.tool===g.seed)g.select(s.weapon);
     g.seed='seed'
   }
   if(disarm&&!s.weaponGroup&&s.weapon!=='unarmed'){
     g.bagOp({action:'equip',k:'unarmed'});
     // Guest bindings are local even when the host handles the weapon change.
     if(g.guest)g.changed()
   }else{g.changed();Sound.play('click')}
   render()
 }
 function bind(key,k){
   const dest=address(key);
   if(!dest||dest.group==='belt'||k!==null&&(isGroup(k)||current()?.mount||!Object.hasOwn(spec,k)||!slotCount(k)))return;
   const list=s[dest.group],old=list[dest.index];
   if(k)for(const slots of [s.raidBelt,s.raidExtra]){
     const previous=slots.indexOf(k);
     if(previous>=0)slots[previous]=null
   }
   list[dest.index]=k;
   if(old&&s.raidCopies)delete s.raidCopies[old];
   if((k==='med'||k==='dish'||I.graded(k)||World.throwable(k)||World.fieldGoods[k]?.repairSlot)&&current()?.id&&current()?.k===k&&!external(focus.zone)){
     s.raidCopies??={};
     s.raidCopies[k]=current().id
   }
   saveBelt(old===s.weapon&&!s.raidBelt.includes(old)&&!s.raidExtra.includes(old))
 }
 function exchange(a,b){
   const x=address(a),y=address(b);
   pick(null);
   if(!x||!y||(x.group==='belt')!==(y.group==='belt')){tell('请在同栏内换位');render();return}
   const left=s[x.group],right=s[y.group];
   [left[x.index],right[y.index]]=[right[y.index],left[x.index]];
   saveBelt()
 }
 const personal=zone=>zone==='main'||zone==='pocket';
 function grid(zone){
   const p=zonePack(zone),b=bounds(zone);
   const items=p.items.filter(i=>!i.mount&&!!i.pocket===(zone==='pocket'));
   return `<div class="pack-grid" data-zone="${zone}" style="--cols:${b.w};--rows:${b.h}">
     ${Array.from({length:b.w*b.h},(_,n)=>`<div class="pack-cell" style="grid-area:${Math.floor(n/b.w)+1}/${n%b.w+1}" data-cell="${n}"></div>`).join('')}
     ${items.map(i=>tile(i,zone)).join('')}<div class="pack-shadow" hidden></div>
     <div class="pack-shadow pack-return" hidden></div></div>`
 }
 function tile(i,zone){
   const {w,h}=shape(i),area=`grid-area:${i.y+1}/${i.x+1}/span ${h}/span ${w};`;
   if(zone==='box'&&pending(i.id)){
     const active=upcoming()===i.id;
     return `<div class="pack-unknown ${active?'scanning':''}" data-hidden-id="${i.id}" style="${area}${active?'--scanned:'+scanned(i):''}" aria-label="待搜寻">?</div>`
   }
   const name=esc(itemName(i))+qualityName(i.k,i)+' ×'+i.n+condition(i),chosen=focus?.zone===zone&&focus.id===i.id;
   const marked=batch?.has(rowKey(zone,i.id)),selectable=canSelect(zone);
   const quote=World.quote(s,i.k),price=quote?'每'+(I.isFish(i.k)?Fish.species[i.k].unit:'件')+' '+World.saleValue(quote.unit,i)+' 金币':'不可出售';
   const age=zone==='box'?elapsed-(scan.lit.get(i.id)??-Infinity):Infinity;
   // Let the glow trail into the next slot without extending the scan timer.
   const span=I.quality(i.k,i).glow,fresh=age<span;
   const style=area+(fresh?`--span:${span}s;--elapsed:-${age}s;`:'');
   const art={sword:'packedSword',wood:'packedWood',stone:'packedStone'};
   return `<button class="pack-item piece-${i.k} ${spec[i.k].group} ${chosen?'picked':''} ${i.rot?'rotated':''} ${fresh?'new-find':''}${marked?' batch-picked':''}"
     data-object="${i.id}" data-source="${zone}" ${zone==='box'?'data-loot="'+i.k+'"':''} aria-label="${name}${I.isFish(i.k)?' · '+Fish.size(i):''}" aria-pressed="${!!(chosen||marked)}" ${tint(i.k,style,i)} ${batch&&!selectable?'disabled':''}
     title="${name} · ${w}×${h} · ${measurements(i)} · ${spec[i.k].max===1?'不可堆叠':'每组 '+spec[i.k].max+' 件'} · ${price}${selectable&&!batch?' · 长按多选':''}">
     ${ico(i.dish?.recipe||art[i.k]||i.k)}${spec[i.k].max>1?'<b>'+i.n+'</b>':''}${(zone==='main'||zone==='pocket')&&inHand(i)?'<i></i>':''}
     ${poisonMark(i)}${marked?'<span class="batch-check" aria-hidden="true">✓</span>':''}
     ${spec[i.k].maxDurability?wearMeter(i,''):''}${fresh?'<span class="find-fx" aria-hidden="true"></span>':''}</button>`
 }
 function right(actions){
   const p=personalGrid(),b=packs[p.type],weight=load(p),limit=I.capacity(p),worn=p.type!=='none';
   const used=cells(p,false);
   return `<section class="personal-grid">${actions}${g.container?weaponRack(p,true):''}
     <div class="cargo"><strong>随身栏 <small>${cells(p,true)} / 6</small></strong><span class="${weight>limit*.86?'heavy':''}" title="当前负重 / 负重上限">${kg(weight)} / ${limit/1000} kg</span></div>
     ${grid('pocket')}
     <div class="zone-head organize-head"><strong>${worn?b.name:'背包未装备'}</strong>
       ${worn?'<small>'+used+' / '+b.w*b.h+' 格 · 减重 '+b.relief+'%</small>':''}
       <div title="整理包内物品，随身栏保持原位">${btn('整理背包','pack:organize','',!worn||!used)}</div>
     </div>
     ${worn?grid('main'):'<div class="no-pack">'+ico('bag')+'仅使用随身栏</div>'}
   </section>`
 }
 function lineValue({stat,value}){
   return (value>0?'+':'')+(stat==='load'?value/1000:value)+World.affixes[stat].unit
 }
 function lineText(line){
   return (line.boost?'★ ':'')+World.affixes[line.stat].name+' '+lineValue(line)+(line.value<0?' · 腐蚀涂层':'')
 }
 function affixRows(lines,summary=false){
   return lines.map(line=>`<div class="affix-row${line.value<0?' corroded':''}">
     <span>${line.boost?'<b title="双倍词条">★</b> ':''}${World.affixes[line.stat].name}</span>
     ${line.value<0&&!summary?'<em>腐蚀涂层</em>':''}<strong>${lineValue(line)}</strong></div>`).join('')
 }
 function accessorySummary(){
   const p=g.pack(),lines=Object.keys(World.affixes).map(stat=>({stat,value:World.bonus(p,stat)})).filter(a=>a.value);
   return `<div class="accessory-summary"><strong>饰品 · 附加属性合计</strong>
     <small>体力上限 ${World.maxEnergy(p,s)}　魔力上限 ${World.maxMana(p,s)}</small>
     ${lines.length?affixRows(lines,true):'<small>当前没有附加属性加成</small>'}
     <small>包含腐蚀涂层的减益。点选单件饰品可查看固有效果。</small>
     ${btn('返回装备','pack:info')}</div>`
 }
 function accessoryButton(p,slot,index){
   const i=p.accessories?.[slot],selected=focus?.zone==='accessory'&&focus.id===slot;
   const label=i?[db[i.k]+qualityName(i.k,i),spec[i.k].description,...i.affixes.map(lineText)].join('\n'):'饰品位 '+(index+1)+' · 拖入饰品';
   return `<button class="trinket ${i?'worn':''} ${selected?'picked':''}" data-accessory="${slot}" data-go="pack:accessory-${slot}"
     ${i?'data-source="accessory" '+tint(i.k,'',i):''} title="${esc(label)}" aria-label="${esc(label)}" aria-pressed="${selected}">
     ${ico(i?.k||'accessory')}${i?.affixes.some(a=>a.value<0)?'<i aria-hidden="true"></i>':''}</button>`
 }
 const visibilityOptions=World.gearVisibility;
 function visibilityControls(){
   const buttons=Object.entries(visibilityOptions).map(([part,{flag,name}])=>
     `<button type="button" data-go="pack:hide-${part}" aria-pressed="${!!s[flag]}"
       title="仅隐藏${part==='equipment'?'身上的防具':name}外观，保留装备效果">隐藏${name}</button>`);
   return '<div class="gear-visibility" role="group" aria-label="装备外观">'+buttons.join('')+'</div>'
 }
 function weaponRack(p,compact=false){
   const two=World.weaponTags[I.mounted(p,'main')?.k]?.[2]==='双手';
   function slot(mount,label){
     const i=I.mounted(p,mount),picked=i&&focus?.zone==='mount'&&focus.id===i.id;
     const title=label+' · '+(i?db[i.k]+condition(i)+' · 拖入武器更换':'拖入武器');
     const attrs=i?'data-source="mount" data-object="'+i.id+'"':'data-go="pack:empty-'+mount+'"';
     return `<button class="weapon-mount ${picked?'picked':''}" data-mount="${mount}" ${attrs} aria-label="${title}" title="${title}">
       <span ${i?tint(i.k,'',i):''}>${i?ico(i.k):'＋'}${i&&World.throwable(i.k)?'<b>×'+i.n+'</b>':''}${poisonMark(i)}</span>
       <span><small>${label}</small>${i?'<strong>'+db[i.k]+'</strong>'+wearMeter(i,''):''}</span></button>`
   }
   function rack(group,contents){
     const key=fixedKeys[I.fixedGroups.indexOf(group)];
     const present=!!groupItems(group,p).length,selected=!!usingGroup(group);
     const label=groupName[group];
     return `<div class="mount-group ${selected?'drawn':''}" role="group" aria-label="${label}">
       <button class="draw-group" data-go="pack:draw-${group}" aria-pressed="${selected}" ${present?'':'disabled'}
         title="${present?'取用'+label:'拖入武器'}">${label}${key?'<kbd>'+esc(slotLabel(key))+'</kbd>':''}</button>
       ${contents}</div>`
   }
   return `<div class="weapon-rack ${compact?'compact':''}">
     ${rack('waist',slot('main',two?'双手':'主手')+(two?'':slot('off','副手')))}
     ${rack('sling',slot('sling','备用'))}</div>`
 }
 function equipment(){
   const p=g.pack(),bag=packs[p.type],weapon=selected(s.weapon);
   const gear=Object.entries(I.gearSlots).map(([slot,placeholder])=>{
     const worn=p.gear[slot],available=p.items.find(i=>I.gearSlot(i.k)===slot);
     const k=worn||available?.k||placeholder;
     const piece=I.gearItem(p,slot);
     const hint=worn?I.qualityLabel(k,piece)+' · '+(piece.durability?'减伤 '+I.pieceDefense(piece)+' 点'+condition(piece):'已损坏，暂时失去防护')+' · 点击卸下，或拖到空格':available?'点击穿戴':'未装备';
     return `<button class="gear-slot ${worn?'worn':available?'ready':''}" data-gear="${slot}" ${worn?'data-source="gear"':''}
       data-go="pack:gear-${slot}" title="${db[k]} · ${hint}" aria-label="${db[k]} · ${hint}">
       <span ${tint(k,'',piece||available)}>${ico(k)}</span>${piece?'<b class="gear-life'+(piece.durability?'':' broken')+'">'+(piece.durability?piece.durability+'/'+I.maxLife(piece):'损坏')+'</b>':'<small>'+(slot==='head'?'头盔':'盔甲')+'</small>'}</button>`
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
       ${stat('shield','减伤',defense+' 点')}
       ${stat(bag.icon,'减重',bag.relief+'%')}
     </div>
   </div>
   ${visibilityControls()}
   ${weaponRack(p)}
   ${s.weaponGroup?'<small class="mount-hint">'+(s.offhand?'左键主手 · 右键副手 · ':'')+'拖入挂位更换武器</small>':
   `<div class="hand-info">${ico(s.weapon)}<small>手持</small><b ${weapon?'style="color:'+I.quality(s.weapon,weapon).color+'"':''}>${db[s.weapon]}${World.throwable(s.weapon)?' ×'+count(s.weapon):''}</b>
     ${weapon&&spec[s.weapon].maxDurability?wearMeter(weapon):''}</div>`}
   <div class="trinkets" role="group" aria-label="饰品">
     <button class="trinket-label" data-go="pack:bonus" title="查看附加属性合计">饰品 <span>›</span></button>
     ${I.accessorySlots.map((slot,n)=>accessoryButton(p,slot,n)).join('')}
   </div>`
 }
 function drawHero(canvas){
   const ctx=canvas.getContext('2d');
   ctx.clearRect(0,0,128,128);
   for(const [y,w,h,color] of [[108,46,13,'#0b2037'],[105,46,13,'#488897'],[103,46,13,'#88dfce'],[103,43,12,'#296072'],[103,32,9,'#397b81'],[104,23,6,'#173a4d']])
     Iso.ellipse(ctx,64,y,w,h,color);
   Skins.draw(ctx,g.mySkin,64,104,{time:1,scale:2.15,pitch:.25,dx:rear?.4:-.42,dy:rear?-1:1,
     weapon:s.weapon==='unarmed'?null:s.weapon,gear:g.playerGear(),offhand:s.offhand})
 }
 function header(){
   return choosing?'<button class="stock-link" data-go="pack:info">'+ico('bag')+'返回装备</button>':''
 }
 function choices(){
   const p=g.pack(),bag=packs[p.type];
   return `<div class="bag-picker">
     <strong>${bag.key?'已穿戴 · '+bag.name:'未装备背包'}</strong>
     ${bag.key?btn('卸下并放到脚边','pack:removePack','primary'):''}
     <small>卸下后保留随身栏。靠近地上的背包按 ${keyLabel('F')} 存取或穿戴，清空后可收纳。</small>
     ${home()?'<small>在木屋科技树解锁仓库，按 '+esc(slotLabel(I.homeKey(s,'hammer')))+' 建造，靠近按 '+keyLabel('F')+' 存取背包和物资。</small>':''}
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
     <div class="cargo organize-head"><strong>${ico('warehouse')}${count>1?count+' 座相连':'物资存放'}</strong>
       <b>${box.used} / ${capacity*count} 格</b>
       <div title="${count>1?'一起整理这 '+count+' 座相连的仓库':'整理本仓库的物品'}">${btn('整理仓库','pack:organizeStore','',!box.used)}</div>
     </div>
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
   if(i.coating)return coating(i);
   if(k==='med'){
     const bonus=World.bonus(g.pack(),'healing');
     return bonus?'治疗效果 '+(bonus>0?'+':'')+bonus+'%':''
   }
   if(I.gearSlot(k))return I.durability(i)===0?'已损坏，修好后恢复防护':'每击减伤 '+I.pieceDefense(i)+' 点'+(I.quality(k,i).life?' · 耐久上限 +'+I.quality(k,i).life+'%':'');
   const slot=World.fieldGoods[k]?.repairSlot;
   if(slot){
     const target=slot==='weapon'?selected(s.weapon):I.gearItem(g.pack(),slot);
     if(!I.maxLife(target))return slot==='weapon'?'请先手持武器':slot==='head'?'请先戴上头盔':'请先穿上盔甲';
     const {amount,cost,duration,rate}=I.repairPlan(i,target);
     return I.quality(target.k,target).name+' '+db[target.k]+condition(target)+' · 转化率 '+rate+'%'+
       (amount?' · 消耗 '+cost+' 点，修复 '+amount+' 点（'+duration.toFixed(1)+' 秒）':' · 无需修理')
   }
   if(bag)return '容量 '+bag.w+'×'+bag.h+' · 减重 '+bag.relief+'%';
   if(seed(k)){
     const key=I.keys.raidBelt[s.raidBelt.indexOf(k)];
     const use=key?'家园按 '+esc(slotLabel(key))+' 选中，点击空田播种':'绑到出征格 '+sharedSlots()+'，回家园选中播种';
     return use+' · '+(World.saplings[k]?'长成':'收获')+db[World.crops[k]]
   }
 }
 const external=zone=>zone==='box'||shelfIndex(zone)>=0;
 // Stack IDs are local to a grid. The same ID can be selected once in the
 // backpack and again in each connected warehouse.
 const rowKey=(zone,id)=>zone+':'+id;
 const canSelect=zone=>(personal(zone)&&(!visiting()||g.visitorPermissions?.drop)||
   home()&&g.container?.warehouse&&shelfIndex(zone)>=0)&&!!g.batchQuote;
 const rowFor=(zone,item,n=item.n)=>({zone,id:item.id,k:item.k,n});
 const batchControl=go=>go==='close'||go?.startsWith('pack:batch')||
   !review&&(go==='pack:prevShelf'||go==='pack:nextShelf');
 function rowItem({zone,id,k}){
   if(!canSelect(zone))return;
   const item=zonePack(zone)?.items.find(i=>i.id===id&&!i.mount&&(!k||i.k===k));
   if(item&&!!item.pocket===(zone==='pocket'))return item
 }
 function toggleRow(zone,id){
   const i=rowItem({zone,id});
   if(!i)return;
   pick(null);
   batch??=new Map();
   const key=rowKey(zone,id);
   if(!batch.delete(key))batch.set(key,rowFor(zone,i));
   render()
 }
 function startHold(d){
   delete d.holdAt;
   d.held=true;
   if(prev!==stamp())return render();
   toggleRow(d.zone,d.id)
 }
 function cancelBatch(){
   if(spellPicker){closeSpells();return true}
   if(review)review=null;
   else if(batch)batch=null;
   else return false;
   drag=null;
   render();return true
 }
 function previewBatch(action,rows){
   if(!rows.length)return;
   if(prev!==stamp()){render();return tell('物资或报价已变化，请重新选择')}
   const q=g.batchQuote(rows),error=action==='sell'?q.sellError:q.dropError;
   if(error)return tell(error);
   review={action,rows,token:q.token,total:q.total,n:q.n};
   render()
 }
 function confirmBatch(){
   if(!review)return;
   const {action,rows,token}=review;
   review=null;
   if(g.batchItems(action,rows,token)){batch=null;pick(null)}
   render()
 }
 function batchBar(){
   const rows=[...batch.values()],q=rows.length?g.batchQuote(rows):null;
   const trading=g.canSellHere(),n=rows.reduce((sum,i)=>sum+i.n,0);
   const info=!q?'点击物品选中整组':q.dropError||(
     trading?q.sellError||'可售 '+q.total+' 金币':g.run?'撤离前记得取回自带物品':'再次点击可取消选中');
   return `<div class="batch-bar"${review?' inert':''}>
     <div class="batch-total" role="status"><strong>已选 ${rows.length} 组 · ${n} 件</strong><small>${esc(info)}</small></div>
     <div class="batch-actions">${btn('取消','pack:batchCancel')}
       ${btn('丢下','pack:batchLeave','batch-leave',!q||q.dropError)}
       ${trading?btn('出售','pack:batchSell','batch-sell',!q||q.sellError):''}</div>
   </div>`
 }
 function reviewDialog(){
   const {action,rows,n,total}=review,selling=action==='sell',label=selling?'出售':'丢下';
   const lines=rows.map(row=>{
     const i=rowItem(row),j=shelfIndex(row.zone);
     const origin=j>=0?(j?'相连仓库 '+(j+1):'当前仓库'):row.zone==='pocket'?'随身栏':'背包';
     const value=selling&&World.cents(World.saleValue(World.quote(s,i.k).unit,i))*row.n/100;
     const grade=I.quality(i.k,i)?.name;
     const detail=I.isFish(i.k)?' · '+Fish.size(i):(!I.preparedFood(i.k)&&grade?' · '+grade:'')+condition(i);
     return `<div class="batch-row">${ico(i.dish?.recipe||i.k)}<span>${esc(itemName(i))}</span>
       <small>${origin}${esc(detail)}</small><b>×${row.n}</b>${selling?'<em>'+value+' 金币</em>':''}</div>`
   }).join('');
   return `<div class="batch-overlay"><div class="batch-dialog" role="dialog" aria-modal="true" aria-labelledby="batch-title">
     <strong id="batch-title">确认${label} ${n} 件物品？</strong>
     <div class="batch-list" tabindex="0">${lines}</div>
     <div class="batch-total"><strong>${selling?'合计 '+total+' 金币':'物品会落在脚边'}</strong>
       <small>${selling?'售出后无法撤销':g.run?'自带物品须在撤离前取回':'可在附近重新拾取'}</small></div>
     <div class="batch-actions">${btn('返回','pack:batchBack')}
       ${btn('确认'+label,'pack:batchConfirm',selling?'batch-sell':'batch-leave')}</div>
   </div></div>`
 }
 function mountChoices(i,action){
   const main=I.mounted(personalGrid(),'main');
   const two=World.weaponTags[i.k][2]==='双手',locked=World.weaponTags[main?.k]?.[2]==='双手';
   const options=[];
   if(i.mount!=='main')options.push(action(two?'腰挂 · 双手':'腰挂 · 主手','mount-main',false,!i.mount));
   if(!two&&i.mount!=='off')options.push(action(locked?'副手占用':'副手','mount-off',locked));
   if(i.mount!=='sling')options.push(action('背挂','mount-sling'));
   if(i.mount)options.push(action('卸下','unmount'));
   return options.join('')
 }
 function canChangeSpell(i){
   return i&&focus&&!external(focus.zone)&&World.casters.includes(i.k)&&World.knows(s,i.k)
 }
 function spellDialog(i){
   const selected=World.itemSpell(s,i);
   const hand=I.usesOffhand(g.pack(),i)?'副手 · ':i.mount==='main'?'主手 · ':i.mount==='sling'?'背挂 · ':'';
   const choices=World.spells.filter(k=>World.canCast(s,k)).map(k=>{
     const cost=g.godMode?0:Combat.spellCost(k,g.pack());
     const effect=World.skills[k]?.effect||'向目标发射一枚星辉弹。';
     return `<button class="spell-option" data-go="spell:${k}:${i.k}:${i.id}" aria-pressed="${selected===k}">
       ${ico(k)}<strong>${db[k]}${selected===k?'<small>已装配</small>':''}</strong>
       <b>${cost} 魔力</b><span>${esc(effect)}</span></button>`
   }).join('');
   return `<dialog class="spell-dialog" role="dialog" aria-modal="true" aria-labelledby="spell-title">
     <div class="spell-panel">
       <div class="spell-heading">${ico(i.k)}<div><strong id="spell-title">更换法术</strong>
         <small>${hand}${db[i.k]} · 只能装配一个法术</small></div>${btn('取消','pack:cancelSpell')}</div>
       <div class="spell-options">${choices}</div>
     </div></dialog>`
 }
 function closeSpells(){
   spellPicker=null;render();
   ui.querySelector('[data-go="pack:spells"]')?.focus?.({preventScroll:true})
 }
 function chooseSpell(k,tool,id){
   const item=current();
   if(!spellPicker||spellPicker.id!==id||spellPicker.k!==tool)return;
   if(canChangeSpell(item)&&item.id===id&&item.k===tool&&World.itemSpell(s,item)!==k)
     g.bagOp({action:'spell',k,tool,id});
   closeSpells()
 }
 function details(i){
   if(!i?.k||drag?.moving)return '';
   const {k,n}=i,def=spec[k],{w,h}=shape({...i,rot:i.rot!==turn});
   const info=itemStats(k,i),{unit,change}=World.quote(s,k)||{},name=esc(itemName(i));
   const carried=!external(focus.zone),nearby=pickupSource(g.container)||visiting(),worn=focus.zone==='accessory';
   const pickupOnly=visiting()&&!carried;
   const accessory=World.isAccessory(k),same=accessory&&World.wearing(g.pack(),k);
   const field=World.fieldGoods[k],canUse=g.run||field?.repairSlot||k==='traumaKit';
   const meal=k==='bread'?World.breadMeal:i.dish,previous=meal&&World.activeFood(s);
   const fed=previous&&Cooking.alreadyActive(previous,meal);
   const canShield=World.hasAccessory(g.pack(),'nursePin')&&(g.p.pinWard||0)<World.wardCap(g.p,'pinWard');
   const wear=def.packType&&(carried?I.swapBag(g.pack(),null,i.id):I.swapBag(g.pack(),I.bagGrid(def.packType)));
   const blocked=wear?.error;
   const action=(text,key,off=false,on=false)=>btn(text,'pack:'+key,on?'primary':'',off);
   const selectable=canSelect(focus.zone);
   const sale=selectable&&g.canSellHere(k)&&g.batchQuote([rowFor(focus.zone,i,quantity)]);
   return `<aside class="item-popover" aria-label="${name}详情">
     <button class="dismiss-item" data-go="pack:info" aria-label="关闭物品详情">×</button>
     <div class="loot-current" ${tint(k,'',i)}>${previewModel(i.dish?.recipe||k)}<div><strong>${name}</strong>
       <small class="item-grade">${I.qualityLabel(k,i)}</small>
       ${def.maxDurability?wearMeter(i):''}
       <small>${w}×${h} · ${measurements(i,quantity)}</small>
       ${info?'<small>'+info+'</small>':''}
       ${blocked?'<small class="swap-error">'+blocked+'</small>':wear&&g.pack().type!=='none'?
         '<small>物品转入新包 · '+(wear.outgoing?'旧包放不下，丢在脚边':'旧空包收入新包')+'</small>':''}</div></div>
     ${itemTags(k)}
     ${damagePanel(k,i)}
     <div class="item-summary">
       <div class="item-description">${accessory?'<b>固有效果</b>　':''}${esc(k==='dish'?Cooking.describe(i.dish):hintKeys(def.description))}</div>
       ${previous&&!fed?'<small>吃完后将替换「'+esc(Cooking.name(previous))+'」的增益。</small>':''}
       ${accessory&&i.affixes.length?'<div class="item-affixes" aria-label="附加属性">'+affixRows(i.affixes)+'</div>':''}
       ${g.peer&&g.run&&World.diagrams.includes(k)?'<small>使用后消耗 1 张图纸，只有使用者学会。</small>':''}
       ${unit===undefined?'<small>不可出售</small>':`<small>今日收购 ${World.saleValue(unit,i)} 金币 / ${k==='med'?'罐':I.isFish(k)?Fish.species[k].unit:'件'}　<em class="trend ${change>0?'up':change<0?'down':''}">${change>0?'+':''}${change}%</em>${quantity>1?' · 共 '+World.cents(World.saleValue(unit,i))*quantity/100+' 金币':''}</small>`}
       ${sale?.sellError?'<small class="swap-error">'+esc(sale.sellError)+'</small>':''}
     </div>
     ${n>1?`<div class="loot-amount">${action('−','less',quantity===1)}${action(quantity+' / '+n,'amount',false,quantity<n)}${action('＋','more',quantity===n)}</div>`:''}
     ${def.group==='weapon'?'<div class="item-actions mount-choices">'+mountChoices(i,action)+'</div>':''}
     <div class="item-actions">
       ${wear&&!pickupOnly?action('换上',carried?'wear':'wearStore',!!blocked):''}
       ${g.container&&(!nearby||!carried)?action(nearby?'拾取':carried?'存入':'取出','transfer',carried&&!!scan?.pending.size):''}
       ${carried&&g.run&&quantity>foundCount(i)?'<small>丢下的自带物品须在撤离前取回</small>':''}
       ${w!==h&&!i.mount?action('旋转 '+keyLabel('R'),'turn',false,turn):''}
       ${pickupOnly?'':[
         accessory?(worn?action('卸下','unwear',false,true):same?'<small>请在装备页拖到同名饰品上换装</small>':action('佩戴','wear',false,true)):'',
         carried||World.isDiagram(k)?diagramButton(k):'',
         def.group==='weapon'?(carried&&inHand(i)&&(g.run||g.tool===s.weapon)?action('空手','unarmed'):i.mount?action('取用'+groupName[weaponGroup(i.mount)],'draw-'+weaponGroup(i.mount)):action('临时手持','equip')):'',
         canChangeSpell(i)?btn('更换法术','pack:spells','primary'):'',
         def.group==='gear'?action('穿戴','wear',false,true):'',
         k==='med'?action('涂抹药膏','heal',g.p.hp>=g.p.maxHp&&!canShield||!!g.p.itemUse,true):'',
         def.group==='food'?action(fed?'效果生效中':'食用','eat',fed||!!g.p.itemUse,true):'',
         k==='poisonPotion'?btn('饮用（中毒）','pack:drink','warn'):World.potions.includes(k)?action('饮用','drink',k==='stoneSkin'&&!g.run,true):'',
         carried&&field&&!field.auto&&k!=='balloon'?action(canUse?field.repairSlot?'开始修理':'使用':'远征时使用','field',!canUse,true):'',
         carried&&field?.repairSlot==='weapon'&&s.offhand&&I.maxLife(I.mounted(g.pack(),'off'))?action('修理副手','repairOff',!!g.p.itemUse):'',
         carried&&g.run&&k!=='balloon'&&!def.packType&&foundCount(i)&&count('balloon')?action('气球回收 ×'+Math.min(3,quantity,foundCount(i)),'recover',false,true):'',
         carried&&canDisplay(k)?action('放置','display',false,true):''
       ].join('')}
       ${selectable?action('多选','multi'):''}
       ${sale?btn('出售 ×'+quantity,'pack:sell','batch-sell',!!sale.sellError):''}
       ${!worn&&(carried||!nearby)&&(!visiting()||g.visitorPermissions?.drop)?action('丢下 ×'+quantity,'leave'):''}
     </div></aside>`
 }
 // Float outside the clipped item grid without changing its cell positions.
 function positionDetails(){
   if(spellPicker){
     const dialog=ui.querySelector('.spell-dialog');
     if(dialog&&!dialog.open){
       dialog.oncancel=e=>{e.preventDefault();closeSpells()};
       dialog.showModal();
       const list=dialog.querySelector('.spell-options');
       list.scrollTop=spellPicker.top||0;
       list.onscroll=()=>{if(spellPicker)spellPicker.top=list.scrollTop}
     }
     return
   }
   if(batch||review){
     // Disable the original equipment and transfer controls while whole
     // stacks are selected. Shelf navigation must remain accessible.
     for(const button of ui.querySelectorAll?.('button[data-go]')||[]){
       if(!batchControl(button.dataset.go))button.disabled=true
     }
     if(review){
       for(const el of ui.querySelectorAll?.('.belt,.belt-title,.loot-controls')||[])el.inert=true;
       const list=ui.querySelector('.batch-list');
       if(list?.dataset&&!list.dataset.ready){
         list.dataset.ready='1';
         list.scrollTop=review.top||0;
         list.addEventListener('scroll',()=>{if(review)review.top=list.scrollTop});
         ui.querySelector('[data-go="pack:batchBack"]')?.focus?.({preventScroll:true})
       }
     }
   }
   if(g.container?.warehouse||pickupSource(g.container)){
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
   if(!focus||drag?.moving||review)return;
   const popup=ui.querySelector('.item-popover'),tile=ui.querySelector('.pack-item.picked,.trinket.picked,.weapon-mount.picked');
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
   // Revalidate before repainting a confirmation if a co-op update or a
   // new market day changed the price or the source of a selected item.
   if(review&&(!review.rows.every(rowItem)||g.batchQuote(review.rows).token!==review.token)){
     review=null;
     tell('物资或报价已变化，请重新确认')
   }
   if(batch)for(const [key,row] of batch)if(rowItem(row)?.n!==row.n)batch.delete(key);
   const i=current();
   if(focus&&(!i?.k||focus.zone==='gear'))pick(null);
   else if(i)quantity=Math.min(i.n,quantity||i.n);
   return current()
 }
 function inventoryPage(left,footer,i,actions=''){
   if(spellPicker&&(!canChangeSpell(i)||i.id!==spellPicker.id||i.k!==spellPicker.k))spellPicker=null;
   const popup=review?reviewDialog():spellPicker?spellDialog(i):details(i);
   return `<div class="inventory-columns${batch?' multi-select':''}"${review?' inert':''}>${left}${right(actions)}</div>${batch?batchBar():footer}${popup}<div class="loot-ghost" hidden></div>`
 }
 function view(){
   const i=pageItems();
   return inventoryPage(`<section class="personal-side">${choosing==='bonus'?accessorySummary():choosing?choices():equipment()}</section>`,beltHTML(),i)
 }
 function bagControls(box){
   if(visiting())return '<div class="pack-buttons">'+btn(g.pack().type==='none'?'捡起并穿戴':'收进背包','pack:pickupPack','primary',!!box.grid.items.length)+'</div>';
   const plan=I.swapBag(g.pack(),box.grid),blocked=!!plan.error;
   const controls=g.pack().type==='none'?btn('捡起并穿戴','pack:wearPack','primary',blocked):
     btn('收进背包','pack:pickupPack','primary',!!box.grid.items.length)+btn('换上','pack:wearPack','',blocked);
   return `<div class="pack-buttons">${controls}</div>${blocked?'<small class="swap-error">'+plan.error+'</small>':''}`
 }
 function bulkState(box){
   const grids=box.warehouse?box.shelves.map(o=>o.grid):[box.grid],p=personalGrid();
   const visible=i=>box.warehouse||!pending(i.id);
   const deposits=pickupSource(box)||visiting()||!box.warehouse&&scan?.pending.size?[]:I.depositItems(p,s,box);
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
     <div class="cargo"><strong>${ico(box.parcel?'parcel':box.nearby?'bag':box.packKey||'search')}${box.nearby?'地面物品':esc(box.name)}</strong><b data-progress>${progress()}</b></div>
     ${box.text?'<div class="loot-transcript">'+esc(box.text)+'</div>':''}
     ${pickupSource(box)?'<div class="nearby-list">'+grid('box')+'</div>':grid('box')}
     ${box.packKey?bagControls(box):pickupSource(box)?'':'<div class="last-find" role="status" aria-live="polite"></div>'}
     <small class="loot-note">${hint()}</small>
   </section>`
 }
 function search(){
   const box=g.container;if(!box)return '';
   if(!box.warehouse)discover(box);
   const i=pageItems(),state=bulkState(box),take=bulkBar(box,state,false);
   return inventoryPage(box.warehouse?warehouseContents(box,take):containerContents(box,take),
     '<div class="loot-controls">堆叠只补同类物品，不占新格<span> · Shift＋左键转移单组 · '+keyLabel('R')+' 旋转</span></div>',i,
     pickupSource(box)||visiting()?'':bulkBar(box,state,true))
 }
 function hint(){
   if(g.container?.parcel)return '未取走的物资留在盒内，取完后快递盒消失';
   if(g.container?.nearby)return '点选物品或拖入背包，未拾取的物品留在原地';
   if(g.container?.packKey){
     if(visiting())return '取出全部物品后，可以捡起空背包';
     if(g.pack().type==='none')return '穿戴后即可使用包内物资';
     if(g.container.grid.items.length)return '取出全部物品后可收纳 · 换包时合并两包物品';
     const {w,h}=spec[g.container.packKey];
     return '空包占 '+w+'×'+h+' 格 · 旧包优先收入新包'
   }
   if(focus&&focus.zone!=='box'&&current()&&quantity>foundCount(current()))return '放入的自带物资需在撤离前取回';
   if(!g.container?.grid.items.length)return '容器已空 · 可放入物品';
   return g.peer?'物资只有一份，谁取走就归谁':'未取走的物品留在容器中'
 }
 function equip(slot,id){
   const worn=g.pack().gear[slot];
   if(id==null&&!worn&&!I.accessorySlots.includes(slot)){
     id=g.pack().items.find(i=>I.gearSlot(i.k)===slot)?.id;
     if(!id)return tell('未携带对应装备')
   }
   g.bagOp({action:'wear',slot,id});pick(null);render()
 }
 function mountItem(mount){
   const i=current();
   if(!i||spec[i.k]?.group!=='weapon')return tell('请将武器拖入挂位');
   if(external(focus.zone)){
     if(prev!==stamp()){pick(null);render();return tell('物资已变化，请重新选择')}
     return containerAction(i,focus.zone,i.n,'mount',mount)
   }
   g.bagOp({action:'mount',id:i.id,k:i.k,mount});
   pick(null);render()
 }
 function command(key){
   if(spellPicker){
     if(key==='cancelSpell')closeSpells();
     return
   }
   if(review){
     if(key==='batchBack')return cancelBatch();
     if(key==='batchConfirm')return confirmBatch();
     return
   }
   if(key==='prevShelf'||key==='nextShelf')return scrollShelf(key==='prevShelf'?-1:1);
   if(batch){
     if(key==='batchCancel')return cancelBatch();
     if(key==='batchSell'||key==='batchLeave')return previewBatch(key==='batchSell'?'sell':'leave',[...batch.values()]);
     return
   }
   if(key==='spells'){
     const item=current();
     if(!canChangeSpell(item))return;
     spellPicker={id:item.id,k:item.k};
     return render()
   }
   if(key==='multi'||key==='sell'){
     const item=current();
     if(!item||!canSelect(focus.zone))return;
     if(key==='multi')return toggleRow(focus.zone,item.id);
     return previewBatch('sell',[rowFor(focus.zone,item,quantity)])
   }
   if(key==='organize'||key==='organizeStore'){
     if(!active())return;
     const store=key==='organizeStore',box=g.container,p=personalGrid();
     if(store?!box?.warehouse:p.type==='none'||!cells(p,false))return;
     // Clear transient gestures without resetting the active search or quick bar.
     drag=null;pick(null);
     if(store){
       if(prev!==stamp()){render();return tell('仓库物资已变化，请重试')}
       if(!box.used)return;
       shelfScroll=0;
       g.takeLoot({action:'organize',key:box.key,rev:box.rev})
     }else g.bagOp({action:'organize'});
     render();
     ui.querySelector('[data-go="pack:'+key+'"]')?.focus?.({preventScroll:true});
     return
   }
   const i=current(),id=i?.id;
   if(key.startsWith('draw-')){
     g.bagOp({action:'group',group:key.slice(5)});
     pick(null);render();return
   }
   if(key==='unmount')return mountItem(null);
   if(key.startsWith('mount-')||key.startsWith('empty-'))return mountItem(key.slice(6));
   if(key==='repairOff'&&i&&s.offhandId){
     g.bagOp({action:'field',k:i.k,id,target:s.offhandId});pick(null);render();return
   }
   if(key==='toggleRaid'){raidView=!raidView;lastTap=null;render();return}
   if(key==='clearRaid'){
     s.raidBelt.fill(null,fixedKeys.length);s.raidExtra.fill(null);delete s.raidCopies;
     return saveBelt(true)
   }
   if(g.container&&['takeAll','stackTake','putAll','stackPut'].includes(key)){
     if(prev!==stamp()){pick(null);render();return tell('物资已变化，请重试')}
     const box=g.container;
     if(!bulkState(box)[key])return;
     const put=key==='putAll'||key==='stackPut';
     const op={action:'bulk',key:box.key,rev:box.rev,put,stack:key==='stackTake'||key==='stackPut'};
     if(!put&&!box.warehouse&&!box.nearby)op.ids=box.grid.items.filter(i=>!pending(i.id)).map(i=>i.id);
     pick(null);g.takeLoot(op);render();return
   }
   if(i&&g.container&&(key==='transfer'||external(focus.zone)&&['wearStore','wear','equip','heal','drink','eat','useDiagram','leave'].includes(key))){
     if(prev!==stamp()){pick(null);render();return tell('物资已变化，请重新选择')}
     return containerAction(i,focus.zone,quantity,['heal','drink','eat','useDiagram'].includes(key)?'consume':key)
   }
   if(key==='recover'&&i){
     const balloon=g.pack().items.find(a=>a.k==='balloon');
     if(balloon)g.bagOp({action:'field',k:'balloon',id:balloon.id,target:id,good:i.k,n:quantity});
     pick(null);render();return
   }
   if(key==='turnHero'){rear=!rear;render();return}
   if(key.startsWith('hide-')){
     const part=key.slice(5);
     if(!Object.hasOwn(visibilityOptions,part))return;
     const hidden=!s[visibilityOptions[part].flag];
     if(!g.setGearHidden(part,hidden))return;
     // Keep the focused button, item grid, and current preview angle intact.
     ui.querySelector('[data-go="pack:'+key+'"]')?.setAttribute('aria-pressed',String(hidden));
     const canvas=ui.querySelector('[data-loadout]');
     if(canvas)drawHero(canvas);
     return
   }
   if(key==='bonus'){pick(null);choosing='bonus';render();return}
   if(key.startsWith('accessory-')){
     const slot=key.slice(10);
     if(!I.accessorySlots.includes(slot))return;
     if(!g.pack().accessories?.[slot])return tell('将饰品拖入此处');
     pick(focus?.zone==='accessory'&&focus.id===slot?null:'accessory',slot);render();return
   }
   if(key==='unwear'&&focus?.zone==='accessory')return equip(focus.id);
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
   if(key==='wear'&&i){
     if(!World.isAccessory(i.k))return equip(spec[i.k].packType?'back':I.gearSlot(i.k),id);
     const slot=I.accessorySlot(g.pack(),i.k);
     if(slot)return equip(slot,id);
     return tell('饰品位已满，请在装备页拖动换装')
   }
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
   else{
     if(g.bagOp({action:key,id,k:i?.k,n:quantity})&&key==='leave')pick(null)
   }
   render()
 }
 // Prepare the same placement for live feedback and for the actual drop.
 function placement(zone,x,y,targetId){
   const i=current(),source=focus?.zone;
   if(!i?.k)return {error:'物资已变化'};
   const op={id:focus?.id,k:i.k,n:quantity,rot:i.rot!==turn,x,y,pocket:zone==='pocket'};
   if(targetId!==undefined){
     op.targetId=targetId;
     const dest=zonePack(zone);
     op.targetIds=I.covered(dest,op,dest===zonePack(source)?op.id:undefined).map(a=>a.id)
   }
   const p=personalGrid();
   const from=shelfIndex(source),to=shelfIndex(zone);
   if(from>=0||to>=0){
     if(!g.container?.warehouse||prev!==stamp())return {error:'仓库物资已变化'};
     Object.assign(op,{key:g.container.key,rev:g.container.rev,from,to});
     const plan=from===to?I.move(zonePack(source),op):I.transfer(zonePack(source),zonePack(zone),op);
     return {op,plan,loot:true}
   }
   if(source==='gear'||source==='accessory')return {plan:I.wear(p,focus.id,null,op),op:{action:'wear',slot:focus.id,position:op}};
   if(source==='box'||zone==='box'){
     const box=g.container;
     if(!box||prev!==stamp())return {error:'物资已变化'};
     if(visiting()&&zone==='box')return {error:'做客时只能从地上拾取物品'};
     if(pickupSource(box)&&zone==='box')return {error:source==='box'?'请拖入随身栏或背包':'拖到面板外或点「丢下」'};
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
   op.action='move';
   return {op,plan:I.move(p,op)}
 }
 function put(zone,x,y,targetId){
   if(!current()?.k){render();return}
   const {error,op,plan,loot}=placement(zone,x,y,targetId);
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
   if(batch||review)return;
   const i=current();
   if(!active()||!i?.k||spec[i.k].h===spec[i.k].w||i.mount&&!drag?.moving)return;
   turn=!turn;
   if(drag?.moving)return preview(drag.x,drag.y);
   if(turn&&quantity===i.n&&placement(focus.zone,i.x,i.y).plan?.pack)return put(focus.zone,i.x,i.y);
   render()
 }
 function targetAt(x,y){
   const el=document.elementFromPoint(x,y),grid=el?.closest('[data-zone]');
   // A bottle works on the whole target stack, independent of its footprint.
   // Container items must first be transferred to the player's own pack.
   const bottle=drag?.moving&&(personal(focus?.zone)||focus?.zone==='mount')&&current()?.k==='poisonPotion';
   function coat(item,tile){
     const op={action:'coat',k:'poisonPotion',id:focus.id,target:item.id};
     const error=I.coatError(personalGrid(),op.id,op.target);
     return {coat:{op,item,tile,error}}
   }
   if(bottle&&!grid){
     const tile=el?.closest('[data-mount]'),item=tile&&I.mounted(personalGrid(),tile.dataset.mount);
     if(item&&World.canCoat(item.k))return coat(item,tile)
   }
   // Only the visible backdrop counts. Panel gaps and releases outside the
   // browser window cancel the gesture without losing a stack.
   if(!grid)return {el,leave:el?.id==='veil'&&personal(focus?.zone)&&(!visiting()||!!g.visitorPermissions?.drop)};
   const zone=grid.dataset.zone,b=bounds(zone),rect=grid.getBoundingClientRect();
   const u=(x-rect.left)*b.w/rect.width,v=(y-rect.top)*b.h/rect.height;
   const i=current(),size=shape({...i,rot:i.rot!==turn});
   // Tiles have a margin. The exposed grid at their edges still belongs
   // to the occupied cell, including when the pointer lands on a corner.
   const hovered=+el.closest('[data-object]')?.dataset.object,p=zonePack(zone);
   const match=hovered?p.items.find(a=>a.id===hovered):I.at(p,Math.floor(u),Math.floor(v),zone==='pocket');
   if(match&&(zone!==focus.zone||match.id!==focus.id)&&!(zone==='box'&&pending(match.id))){
     if(bottle&&personal(zone)&&World.canCoat(match.k))
       return coat(match,el.closest('[data-object]')||grid.querySelector('[data-object="'+match.id+'"]'));
     const pickupOnly=focus.zone==='box'&&(pickupSource(g.container)||visiting());
     if(drag?.moving&&!pickupOnly&&(personal(focus.zone)||external(focus.zone))){
       // Equal-size items snap to each other. For a larger dragged item,
       // keep the grabbed cell under the pointer and fit against grid edges.
       const anchor=(start,len,span,limit,pos,grip)=>span<=len?start:
         Math.max(0,start+len-span,Math.min(start,limit-span,Math.floor(pos)-Math.floor(grip*span)));
       const s=shape(match);
       if(I.sameStack(match,i)&&match.n<spec[i.k].max)
         return {grid,zone,x:match.x,y:match.y,targetId:match.id,...s};
       return {grid,zone,x:anchor(match.x,s.w,size.w,b.w,u,drag.fx),
         y:anchor(match.y,s.h,size.h,b.h,v,drag.fy),targetId:match.id,...size}
     }
     if(I.sameStack(match,i)&&spec[i.k].max>1)return {grid,zone,x:match.x,y:match.y,...shape(match)}
   }
   const local=drag?.moving&&zone===focus?.zone;
   return {grid,zone,x:local&&size.w>1?Math.round(u-drag.fx*size.w):Math.floor(u),
     y:local&&size.h>1?Math.round(v-drag.fy*size.h):Math.floor(v),...size}
 }
 let coatPreview;
 function hidePreview(){
   if(coatPreview){delete coatPreview.dataset.coat;coatPreview=null}
   for(const el of ui.querySelectorAll('.pack-shadow,.loot-ghost'))el.hidden=true;
   const note=ui.querySelector('.loot-note');
   if(note){note.textContent=hint();note.classList.remove('bad')}
 }
 function showShadow(shadow,zone,{x,y,w,h,k,rot,dish},amount,bad,swapping){
   const b=bounds(zone);
   shadow.hidden=false;shadow.classList.toggle('bad',!!bad);
   shadow.classList.toggle('rotated',rot);
   shadow.classList.toggle('swapping',!!swapping);
   shadow.style.cssText=`left:${100*x/b.w}%;top:${100*y/b.h}%;width:${100*w/b.w}%;height:${100*h/b.h}%`;
   shadow.innerHTML=ico(dish?.recipe||k);shadow.dataset.amount=amount
 }
 function preview(cx,cy){
   hidePreview();
   const i=current();if(!i?.k)return;
   const {zone,grid,x,y,w,h,targetId,leave,coat}=targetAt(cx,cy);
   if(coat){
     const {tile,item,error}=coat;
     coatPreview=tile;tile.dataset.coat=error?'×':'附毒';
     const note=ui.querySelector('.loot-note');
     if(note){
       note.classList.toggle('bad',!!error);
       note.textContent=error||'松开消耗 1 瓶 · '+db[item.k]+(melee(item)?'接下来 '+World.poison.attacks+' 次攻击附毒':'整组附毒')
     }
     return
   }
   if(!grid){
     if(drag?.moving){
       const ghost=ui.querySelector('.loot-ghost');
       ghost.hidden=false;ghost.innerHTML=ico(i.dish?.recipe||i.k)+(leave?'<b>松开丢下 ×'+quantity+'</b>':'');
       const left=leave?Math.max(60,Math.min(innerWidth-60,cx)):cx;
       const top=leave?Math.max(28,Math.min(innerHeight-58,cy)):cy;
       ghost.style.transform=`translate(${left-23}px,${top-23}px)`
     }
     return
   }
   const {plan,error}=placement(zone,x,y,targetId),bad=error||plan?.error,other=plan?.swapped;
   const amount=bad?'×':other?'互换':plan.stack?'+'+plan.n:quantity;
   const front=plan?.stack?{...plan.stack,...shape(plan.stack)}:{x,y,w,h,k:i.k,dish:i.dish,rot:i.rot!==turn};
   showShadow(grid.querySelector('.pack-shadow'),zone,front,amount,bad,other);
   if(other&&focus.zone!=='mount'){
     let back=ui.querySelector('[data-zone="'+focus.zone+'"] .pack-return');
     for(const [j,{item}] of plan.swaps.entries()){
       if(j)back=back.nextElementSibling||back.parentNode.appendChild(back.cloneNode(false));
       showShadow(back,focus.zone,{...item,...shape(item)},item.n,false,true)
     }
   }
   const note=ui.querySelector('.loot-note');
   if(note){
     note.classList.toggle('bad',!!bad);
     if(other){note.textContent=itemName(i)+' 与 '+plan.swaps.map(s=>itemName(s.item)).join('、')+' 互换位置';return}
     if(!bad&&g.run&&zone==='box'&&focus.zone!=='box'&&plan.n>foundCount(i)){
       note.textContent=itemName(i)+' ×'+plan.n+' · 撤离前记得取回';return
     }
     note.textContent=bad||itemName(i)+' ×'+plan.n+' · '+(plan.stack?'合并':zone==='box'?'放入容器':zone==='pocket'?'放入随身栏':'放入背包')
   }
 }
 function cancel(){
   if(!drag)return;
   if(coatPreview)hidePreview();
   drag=null;pick(null);render()
 }
 function containerAction(i,zone,n,key='transfer',mount){
   const box=g.container,from=shelfIndex(zone);
   if(visiting()&&(!external(zone)||key!=='transfer'&&key!=='mount'))return tell('请先将地面物品拾取到背包');
   if(pickupSource(box)&&!external(zone))return tell('拖到面板外或点「丢下」');
   if(key==='transfer'&&!external(zone)&&scan?.pending.size)return tell('搜寻中，可拖入空格');
   const op={key:box.key,rev:box.rev,id:i.id,k:i.k,n};
   if(key==='mount')op.mount=mount;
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
   if(i.mount){pick('mount',i.id);return mountItem(null)}
   if(g.container)return containerAction(i,source,i.n);
   pick(null);g.bagOp({action:'quickMove',id:i.id,k:i.k});render()
 }
 ui.addEventListener('pointerdown',e=>{
   if(!active()||e.button||drag)return;
   skip=0;
   if(batch||review)return;
   const a=e.target.closest('[data-source],[data-belt]');
   if(!a||fixedKeys.includes(a.dataset.belt))return;
   if(g.container&&prev!==stamp()){render();return}
   const r=a.getBoundingClientRect();
   drag={el:a,id:a.dataset.gear||a.dataset.accessory||+a.dataset.object,zone:a.dataset.source,slot:a.dataset.belt,
     pointer:e.pointerId,x:e.clientX,y:e.clientY,fx:(e.clientX-r.left)/r.width,fy:(e.clientY-r.top)/r.height};
   if(!e.shiftKey&&canSelect(drag.zone)){
     drag.holdAt=elapsed+.45;
     drag.holdUntil=performance.now()+450
   }
 });
 // Keep a quick swipe over a grid from swallowing the next tap as a scroll stop.
 ui.addEventListener('touchmove',e=>{
   if(drag?.moving&&e.cancelable)e.preventDefault()
 },{passive:false});
 window.addEventListener('pointermove',e=>{
   if(!active())return;
   const x=e.clientX,y=e.clientY;
   if(!drag||drag.held)return;
   if(drag.pointer!==e.pointerId)return;
   if(!drag.moving){
     if(Math.hypot(x-drag.x,y-drag.y)<4)return;
     delete drag.holdAt;
     drag.moving=true;drag.el.classList.add('held-item');
     // Keep the click generated after release inside the panel, even on the backdrop.
     ui.setPointerCapture?.(e.pointerId);
     const popup=ui.querySelector('.item-popover');
     if(popup)popup.hidden=true;
     if(drag.slot)pick(null);
     else if(focus?.id!==drag.id||focus.zone!==drag.zone)pick(drag.zone,drag.id)
   }
   drag.x=x;drag.y=y;
   if(!drag.slot)preview(x,y)
 });
 window.addEventListener('pointerup',e=>{
   const d=drag;
   if(!d||d.pointer!==e.pointerId)return;
   if(!d.moving){
     if(d.holdAt&&performance.now()>=d.holdUntil&&active())startHold(d);
     if(d.held)skip=performance.now()+80;
     drag=null;return
   }
   skip=performance.now()+80;
   const target=current()?.k&&!d.slot?targetAt(e.clientX,e.clientY):{el:document.elementFromPoint(e.clientX,e.clientY)};
   drag=null;
   if(coatPreview)hidePreview();
   if(target.coat){
     const {op,error}=target.coat;
     if(error)tell(error);else g.bagOp(op);
     pick(null);render();return
   }
   if(target.leave){
     const i=current();
     if(i?.id===d.id&&focus.zone===d.zone&&quantity<=i.n)g.bagOp({action:'leave',id:i.id,k:i.k,n:quantity});
     pick(null);render();return
   }
   const slot=target.el?.closest('[data-belt]')?.dataset.belt;
   if(fixedKeys.includes(slot)||target.el?.closest('[data-weapon-group]')?.dataset.weaponGroup||slot&&current()?.mount){
     pick(null);render();return tell('腰挂和背挂有固定快捷格，请在背包的挂位中更换武器')
   }
   if(slot){
     if(d.slot)return exchange(d.slot,slot);
     const k=current()?.k;
     if(k&&address(slot)?.group!=='belt')return bind(slot,k);
     const source=I.homeKey(s,k);
     if(source)return exchange(source,slot);
     tell('请拖到出征物品栏')
   }
   const mount=target.el?.closest('[data-mount]')?.dataset.mount;
   if(mount&&d.zone){
     if(spec[current()?.k]?.group==='weapon')return mountItem(mount);
     tell('请选择武器');pick(null);render();return
   }
   const accessory=target.el?.closest('[data-accessory]')?.dataset.accessory;
   if(accessory&&d.zone){
     if(World.isAccessory(current()?.k))return equip(accessory,d.id);
     tell('请选择饰品')
   }
   const gear=target.el?.closest('[data-gear]')?.dataset.gear;
   if(gear&&d.zone&&d.zone!=='gear'){
     if(gear==='back'?spec[current()?.k]?.packType:I.gearSlot(current()?.k)===gear)return equip(gear,d.id);
     tell('装备不匹配')
   }
   if(target.grid)return put(target.zone,target.x,target.y,target.targetId);
   pick(null);render()
 });
 window.addEventListener('pointercancel',cancel);
 window.addEventListener('blur',cancel);
 ui.addEventListener('pointerleave',()=>{if(!drag)hidePreview();else delete drag.holdAt});
 ui.addEventListener('click',e=>{
   if(!active())return;
   if(spellPicker){
     if(e.target.matches('.spell-dialog'))closeSpells();
     return
   }
   if(performance.now()<skip){e.stopPropagation();return}
   const a=e.target.closest('[data-object],[data-cell],[data-belt]');
   if(batch||review){
     if(!review&&a?.dataset.object){
       e.stopPropagation();
       if(prev!==stamp())return render();
       return toggleRow(a.dataset.source,+a.dataset.object)
     }
     if(!batchControl(e.target.closest('[data-go]')?.dataset.go))e.stopPropagation();
     return
   }
   if(!a){
     if(focus&&!e.target.closest('button,.item-popover')){pick(null);render()}
     return
   }
   if(g.container&&prev!==stamp()){pick(null);render();return}
   if(e.shiftKey&&!e.button&&a.dataset.object){
     e.preventDefault();e.stopPropagation();return quickTransfer(a)
   }
   if(a.dataset.belt){
     const key=a.dataset.belt,now=performance.now(),dest=address(key);
     if(focus){pick(null);render()}
     if(!dest||dest.group==='belt'){lastTap=null;return}
     if(lastTap?.key===key&&now-lastTap.time<400)return bind(key,null);
     lastTap={key,time:now};return
   }
   if(a.dataset.object){
     const zone=a.dataset.source||a.closest('[data-zone]').dataset.zone,id=+a.dataset.object;
     if(focus?.zone===zone&&focus.id===id)pick(null);
     else pick(zone,id);
     render();return
   }
   if(focus){pick(null);render()}
 });
 ui.addEventListener('contextmenu',e=>{
   if(batch||review||drag?.holdAt){e.preventDefault();return}
   if(e.target.closest('[data-weapon-group]')?.dataset.weaponGroup){e.preventDefault();return}
   const key=e.target.closest('[data-belt]')?.dataset.belt;
   if(key){e.preventDefault();if(!drag)bind(key,null);return}
   const a=e.target.closest('[data-object]');
   if(!a)return;
   e.preventDefault();
   if(!drag)pick(a.dataset.source,+a.dataset.object);
   if(!drag&&personal(focus?.zone)&&spec[current()?.k]?.group==='food')return command('eat');
   rotate()
 });
 return {view,search,header,drawHero,positionDetails,reset,command,rotate,refresh,update,slot,updateBelt,beltHTML,weaponStatus,itemTags,damagePanel,lineText,cancelBatch,chooseSpell,get selectingSpell(){return !!spellPicker}}
};
