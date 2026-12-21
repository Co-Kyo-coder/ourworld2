// Simulation runs locally in solo play and on the island owner's client in co-op.
window.Game=(()=>{
 'use strict';
 const {max,min,round:R,hypot,floor,cos,sin}=Math;
 const {db,add,key,afford,dist,recipes,tech,craft,weapons,potions,plans,isHomeDoor}=World;
 const SAVE='tidehaven.island.v1';
 const supplies=profile=>Object.fromEntries(World.supplies.map(k=>[k,profile.bag[k]||0]));
 const maxCustom=32, residentStart=Skins.builtins.length+maxCustom;
 const inWardrobe=(s,i)=>Number.isInteger(i)&&i>=0&&i<Skins.builtins.length+s.custom.length;
 function decode(data,local=false){
   const assert=ok=>{if(!ok)throw Error('存档格式无效')};
   assert(data?.version===1);
   if(data.coins===undefined)data.coins=0;
   if(data.learned===undefined)data.learned=[];
   if(Array.isArray(data.learned))data.learned=data.learned.map(k=>typeof k==='string'&&Object.hasOwn(World.oldSkills,k)?World.oldSkills[k]:k);
   assert(Array.isArray(data.learned));
   if(data.forgeVersion===undefined){
     for(const k of ['bow','gun']){
       if(!data.bag?.[k]&&!data.storage?.[k])continue;
       for(const id of ['furnace',k])if(!data.learned.includes(id))data.learned.push(id)
     }
     data.forgeVersion=1
   }
   assert(Array.isArray(data.blueprints));
   if(data.forgeVersion===1||data.forgeVersion===2){
     // Old gun diagrams stay paid for, but never grant a harvest or a hidden discovery.
     data.learned=data.learned.filter(k=>{
       if(World.armory[k]?.branch!=='枪械')return true;
       if(!World.hidden.includes(k))data.blueprints.push(k+'Plan');
       return false
     })
   }
   if(data.forgeVersion===1){
     // Keep existing diagrams usable without granting unrelated hidden discoveries.
     const addOnce=(a,k)=>{if(!a.includes(k))a.push(k)};
     for(const k of World.hidden){
       if(data.learned.includes(k)||data.bag?.[k]||data.storage?.[k])addOnce(data.blueprints,k+'Plan')
     }
     for(const k of data.learned){
       if(k==='fiber'){
         if(!data.learned.includes('crossbow'))addOnce(data.learned,'bow');
         addOnce(data.blueprints,'softWire')
       }
       if(k==='blastFurnace')addOnce(data.blueprints,'blastPlan');
       if(World.skills[k]?.building==='smithy')for(const p of World.parents(k))addOnce(data.learned,p)
     }
     data.forgeVersion=2
   }
   if(data.forgeVersion===2)data.forgeVersion=3;
   assert(data.forgeVersion===3);
   // An unset slot uses the spell included with the magic book.
   for(const tool of World.casters){
     const slot=World.spellSlot(tool);
     if(data[slot]===undefined)data[slot]='pulse';
     const k=data[slot];
     assert(k==='pulse'||World.canCast(data,k))
   }
   assert(Number.isSafeInteger(data.coins)&&World.validSkills(data.learned)&&data.learned.every(k=>!World.missingSkill(data,k)));
   delete data.showPortrait; // Retire the HUD toggle without removing skin attachments.
   for(const [k,v] of Object.entries(World.initial())){
     const a=data[k];assert(a!=null&&typeof a===typeof v&&Array.isArray(a)===Array.isArray(v));
     if(typeof v==='number')assert(Number.isFinite(a)&&a>=0)
   }
   assert(Number.isInteger(data.level)&&data.level<=3&&data.upgrade<=3&&data.minute<1440);
   delete data.job; // Retired player class. Resident work assignments are separate.
   assert(World.isCombatTool(data.weapon));
   if(World.casters.includes(data.weapon)&&!World.knows(data,data.weapon))data.weapon='unarmed';
   assert(data.custom.length<=maxCustom);
   data.custom=data.custom.map(v=>{
     const skin=Skins.parse(JSON.stringify(v));
     if(local&&!skin.portrait&&Number.isSafeInteger(v.portraitId)&&v.portraitId>0)skin.portraitId=v.portraitId;
     return skin
   });
   assert(inWardrobe(data,data.skin)&&data.queue.every(i=>inWardrobe(data,i)));
   data.friends.forEach((f,i)=>{
     assert(['wood','stone','farm'].includes(f.job));
     if(f.model){
       f.model=Skins.modelOnly(Skins.parse(JSON.stringify(f.model)));
       f.skin=residentStart+i
     }else assert(inWardrobe(data,f.skin))
   });
   const validLoot=b=>b&&Object.entries(b).every(([k,n])=>Object.hasOwn(db,k)&&Number.isSafeInteger(n)&&n>=0);
   assert(validLoot(data.bag)&&data.log.every(a=>a&&validLoot(a.loot)));
   const placed=o=>Number.isFinite(o?.x)&&Number.isFinite(o?.z)&&Math.abs(o.x)<=17&&Math.abs(o.z)<=13;
   assert(data.objects.every(o=>placed(o)&&Object.hasOwn(World.size,o.kind)));
   for(const [id,p] of Object.entries(data.plots))assert(placed(p)&&id===key(p.x,p.z)&&(p.plant===null||Object.hasOwn(World.seedFor,p.plant))&&Number.isFinite(p.age));
   for(const [id,c] of Object.entries(data.edits))assert(/^-?[0-9]+,-?[0-9]+$/.test(id)&&Array.isArray(c)&&c.every((h,i)=>Number.isInteger(h)&&h>=World.bottom&&h<=6&&(!i||h>c[i-1])));
   assert([data.bag,data.storage??{}].every(b=>!Array.isArray(b)&&validLoot(b)&&Object.keys(b).every(k=>Object.hasOwn(Inventory.spec,k))));
   return Inventory.prepare(data)
 }
 function load(){try{return decode(JSON.parse(localStorage.getItem(SAVE)),true)}catch{return Inventory.prepare(World.initial())}}
 function persist(data){
   localStorage.setItem(SAVE,JSON.stringify(window.PortraitStore?PortraitStore.snapshot(data):data))
 }
 const actor=(x,z,hp=100)=>({x,z,y:0,lift:0,vy:0,dx:.716,dz:.698,leanX:0,leanZ:0,moving:false,attack:0,hurt:0,hp,maxHp:hp,inv:0,energy:100,mana:World.mana.max,dash:0});
 const gravity=31.5,jumpSpeed=9;
 function create(canvas,{vision}={}){
   const own=load(),view=View.create(canvas);
   const skin=i=>Skins.builtins[i]||own.custom[i-Skins.builtins.length]||own.friends[i-residentStart]?.model||Skins.builtins[0];
   let g={s:own,own,task:null,carry:null,w:World.home(own),p:actor(0,1,World.health(own)),view,t:0,run:null,ally:null,peer:null,guest:false,locals:[],hover:null,tool:own.weapon,build:null,weapon:own.weapon,skin,mySkin:skin(own.skin),peerSkin:null,seed:'seed',notice:()=>{},menu:()=>{},dirty:()=>{},share:()=>{},send:()=>{},coop:null,rev:1};
   const sight=g.sight=Vision.create(g,vision);
   const msg=(t,cue,brief)=>g.notice(t,cue,brief),snd=id=>Sound.play(id);
   // The tile beside the protected spawn may have been built on or dug out.
   const visitor=()=>actor(g.w.floor(1.2,1)===0&&!g.w.obstacle(1.2,1,.14)?1.2:0,1);
   function save(){
     // pagehide/visibilitychange may run after the replacement save is committed.
     if(g.restoring)return false;
     try{persist(own);g.failed=false;return true}
     catch{if(!g.failed){g.failed=true;msg('本地存档空间不足，请导出存档备份')}return false}
   }
   function changed(rebuild=false){
     if(rebuild){g.w=World.home(own);g.rev++}
     save();g.dirty()
   }
   const has=kind=>own.objects.some(o=>o.kind===kind);
   const pack=()=>g.run?.pack||own.pack;
   const partnerPack=()=>g.peer&&g.coop?.cargo;
   function checkWeapon(owner){
     if(owner.weapon==='unarmed'||owner.bag[owner.weapon])return;
     if(owner===own&&g.tool===owner.weapon)g.tool='unarmed';
     owner.weapon='unarmed'
   }
   function unlock(items){
     for(const k of Object.keys(items)){
       if(!items[k])continue;
       const id=World.hidden.includes(k)?k+'Plan':k;
       if((id==='blueprint'||id==='lens'||World.diagrams.includes(id)||World.scrolls.includes(id))&&!own.blueprints.includes(id))own.blueprints.push(id)
     }
   }
   function award(items,cost={},overflow=false){
     const result=Inventory.exchange(own.pack,cost,items);
     if(result.error){
       if(overflow){add(own.storage,items);unlock(items);return true}
       msg(result.error+'，按 B 整理背包',{bag:null},result.error);return false
     }
     own.pack=result.pack;
     add(own.bag,cost,-1);add(own.bag,items);
     unlock(items);
     return true
   }
   // Pay only after the output fits. Trade and expedition supplies still
   // use the carried inventory exclusively.
   function spendMaterials(cost,items={}){
     if(g.run||g.guest)return false;
     if(!afford(own,cost)){msg('材料不足');return false}
     const carried={},stored={};
     for(const [k,n] of Object.entries(cost)){
       const take=min(n,own.bag[k]||0);
       if(take)carried[k]=take;
       if(take<n)stored[k]=n-take
     }
     if(!award(items,carried))return false;
     add(own.storage,stored,-1);
     return true
   }
   function useSupply(who,k,id){
     const carried=who===own?g.run?.pack:who.cargo;
     if(id!=null&&!(carried||own.pack).items.some(i=>i.id===id&&i.k===k))return false;
     if(who.bag[k]){
       who.bag[k]--;
       Inventory.take(who.pack,k,1,carried?undefined:id);
       if(carried)Inventory.take(carried,k,1,id)
     }else if(g.run?.loot[k]){
       g.run.loot[k]--;
       Inventory.take(g.run.pack,k,1,who===own?id:undefined);
       if(partnerPack())Inventory.take(partnerPack(),k,1,who===own?undefined:id)
     }else return false;
     g.dirty();return true
   }
   // Per-floor containers keep their layout and revision while closed. Ground
   // piles may briefly be empty while their search panel is still open.
   let sourceId=0;
   const opened=[null,null];
   function snapshot(o){
     return {key:o.sourceId,rev:o.revision||0,name:o.name||(o.manual?'放下的物资':'地面物资'),
       grid:Inventory.copy(o.grid),goods:Inventory.totals(o.grid)}
   }
   function browse(p,o){
     if(!o.grid){
       const contents=Inventory.insert(Inventory.empty('box'),o.loot);
       if(!contents.pack)return msg('容器空间不足');
       o.grid=contents.pack;o.sourceId=++sourceId;o.personal={}
     }
     const box=snapshot(o);
     opened[+(p===g.peer)]=o;
     if(p===g.peer){
       g.coop.searchKey=box.key;
       g.send('browse',{box})
     }else{
       g.container=box;g.menu('search')
     }
   }
   function closeSearch(){
     opened.fill(null);g.container=null;
     if(g.coop)g.coop.searchKey=null
   }
   function takeLoot(op,remote=false){
     if(!g.run||!op||remote&&!partnerPack())return;
     if(g.guest){g.send('takeLoot',{op});return}
     const p=remote?g.peer:g.p,o=opened[+remote],r=g.run;
     const error=text=>{
       if(remote)g.send('notice',{text,brief:text,cue:{bag:null},sound:'click'});
       else msg(text,{bag:null},text)
     };
     if(!o||p?.hp<=0||op.key!==o.sourceId||op.key!==(remote?g.coop.searchKey:g.container?.key)||
        dist(p,o)>1.6||!sight(p).visible(o)||g.w.roomAt(o.x,o.z)!==g.w.roomAt(p.x,p.z))return error('物资已不可取');
     const {k,n,action='take'}=op;
     if(op.rev!==(o.revision||0)||typeof k!=='string'||!Object.hasOwn(Inventory.spec,k)||
        !['take','put','sort'].includes(action))return error('物资已变化');
     const mine=remote?partnerPack():r.pack,peer=partnerPack()&&(remote?r.pack:partnerPack());
     const owner=remote?g.coop:own,put=action==='put',sort=action==='sort';
     if(put&&k==='sword')return error('初始短剑只能在岛上入库');
     if(put&&k==='sulfurSeed')return error('硝磺草种子只能在岛上入库');
     const from=put?mine:o.grid;
     const id=op.id??from.items.find(i=>i.k===k)?.id;
     if(!from.items.some(i=>i.id===id&&i.k===k))return error('物资已变化');
     let plan=sort?Inventory.move(from,op):Inventory.transfer(from,put?o.grid:mine,{...op,id});
     if(!plan.pack)return error(plan.error);
     if(sort)o.grid=plan.pack;
     else{
       // Carried supplies are single items, even in co-op. Only field loot
       // is mirrored. A unit put back into a chest must never multiply.
       // Shared loot must fit both packs. A quick pickup can leave the
       // excess in the box, including when the teammate has less room.
       let teammate=peer;
       if(op.quick&&peer&&!put){
         const personal=Math.min(plan.n,o.personal[k]||0);
         if(plan.n>personal){
           const other=Inventory.quickInsert(peer,k,plan.n-personal);
           if(!other.pack&&!personal)return error('队友'+other.error);
           const capped=personal+(other.n||0);
           if(capped<plan.n)plan=Inventory.transfer(from,mine,{...op,id,n:capped});
           teammate=other.pack||peer
         }
       }
       const next=put?plan.rest:plan.pack;
       const personal=put?Math.max(0,plan.n-(r.loot[k]||0)):Math.min(plan.n,o.personal[k]||0);
       const shared=plan.n-personal,sign=put?-1:1;
       if(peer&&shared){
         if(put){
           teammate=Inventory.copy(peer);
           if(!Inventory.take(teammate,k,shared))return error('队友物品已变化')
         }else if(!op.quick){
           const other=Inventory.insert(peer,{[k]:shared});
           if(other.error)return error('队友'+other.error);
           teammate=other.pack
         }
       }
       const loot={...r.loot};
       if(shared){
         loot[k]=(loot[k]||0)+sign*shared;
         if(!loot[k])delete loot[k]
       }
       if(personal){
         const base=Inventory.copy(next);
         for(const [key,count] of Object.entries(loot)){
           if(!Inventory.take(base,key,count))return error('物资已变化')
         }
         owner.pack=base;owner.bag[k]=(owner.bag[k]||0)+sign*personal;
         o.personal[k]=(o.personal[k]||0)-sign*personal;
         checkWeapon(owner);
         if(!remote)save()
       }
       r.loot=loot;
       r.pack=remote?teammate:next;
       if(peer)g.coop.cargo=remote?next:teammate;
       o.grid=put?plan.pack:plan.rest
     }
     o.revision=(o.revision||0)+1;
     o.used=!o.grid.items.length;
     const box=snapshot(o);
     if(!o.kind){
       o.loot=box.goods;
       const index=r.drops.indexOf(o);
       if(o.used&&index>=0){
         r.drops.splice(index,1);
         if(o.corpse)r.c.fx.push({type:'dismantle',key:box.key,x:o.x,z:o.z,corpse:o.corpse,age:0,life:.82})
       }
       if(!o.used&&index<0){
         r.drops.push(o);
         if(o.corpse)r.c.fx=r.c.fx.filter(f=>f.type!=='dismantle'||f.key!==box.key)
       }
     }
     if(g.container?.key===box.key)g.container=box;
     if(g.coop?.searchKey===box.key)g.send('contents',{box,pack:g.coop.cargo,loot:r.loot,
       base:remote&&!sort?g.coop.pack:undefined,gear:g.coop.weapon});
     snd(sort?'click':'loot');if(!o.corpse||!o.used)view.fx(o);g.dirty();
     return plan.n
   }
   // Only IDs and requested coordinates cross the wire for a guest move.
   // The host applies it to its own copy and verifies all quantities.
   function bagOp(op,remote=false){
     if(!op||remote&&(!g.run||!partnerPack()))return;
     const p=remote?partnerPack():pack(),owner=remote?g.coop:own;
     const item=p.items.find(i=>i.id===op.id),k=item?.k;
     const error=t=>{if(remote)g.send('notice',{text:t,brief:t,cue:{bag:null},sound:'click'});else msg(t,{bag:null},t)};
     if(g.run&&g.guest){
       if(['move','quickMove','equip','leave','wear','spell','drink'].includes(op.action))g.send('pack',{op});
       return
     }
     let result;
     if(op.action==='move')result=Inventory.move(p,op);
     else if(op.action==='quickMove'){
       if(!item||item.k!==op.k)return error('物品已变化');
       result=Inventory.quickInsert(p,k,item.n,item.id)
     }
     else if(op.action==='wear')result=Inventory.wear(p,op.slot,op.id,op.position);
     else if(op.action==='spell'){
       const tool=op.tool||owner.weapon;
       if(!World.casters.includes(tool)||!owner.bag[tool]||!World.knows(owner,tool))return error('请先携带已解锁的法器');
       if(!World.canCast(owner,op.k))return error('尚未学会这个法术');
       owner[World.spellSlot(tool)]=op.k;
       if(!remote)msg(db[tool]+'已装配'+db[op.k],{[op.k]:null})
     }else if(op.action==='drink'){
       const a=remote?g.peer:g.p;
       if(!potions.includes(k)||!a||a.hp<=0)return;
       if(k==='elixir'&&a.hp>=a.maxHp)return error('生命已满');
       if(k==='vigor'&&a.energy>=100)return error('体力已满');
       if(k==='manaPotion'&&a.mana>=World.mana.max)return error('魔力已满');
       if(k==='stoneSkin'&&!g.run)return error('石肤药水仅限远征使用');
       if(k==='stoneSkin'&&a.stoneSkin>0)return error('石肤仍在生效');
       if(!useSupply(owner,k,item.id))return;
       if(k==='elixir')a.hp=min(a.maxHp,a.hp+80);
       if(k==='vigor')a.energy=100;
       if(k==='manaPotion')a.mana=min(World.mana.max,a.mana+World.mana.potion);
       if(k==='stoneSkin')a.stoneSkin=25;
       view.fx(a,'#7effc7');snd('heal')
     }
     else if(op.action==='equip'){
       if(!World.isCombatTool(op.k)||op.k!=='unarmed'&&!owner.bag[op.k])return error('未携带此武器');
       if(World.casters.includes(op.k)&&!World.knows(owner,op.k))return error('先在附魔台解锁法器');
       if(!g.run){cancelWork();g.build=null}
       owner.weapon=op.k;
       if(!remote)g.tool=op.k
     }else if(op.action==='leave'&&g.run){
       const n=Math.min(item?.n||0,g.run.loot[k]||0);
       if(!n)return error('只能放下本局搜获');
       const a=remote?g.peer:g.p;
       Inventory.take(p,k,n,item.id);
       if(partnerPack())Inventory.take(remote?g.run.pack:partnerPack(),k,n);
       g.run.loot[k]-=n;
       g.run.drops.push({x:a.x,z:a.z,loot:{[k]:n},manual:true})
     }else if(!g.run&&!g.guest){
       if(op.action==='change'){
         result=op.type==='none'?Inventory.unequipBag(p):Inventory.change(p,op.type);
         if(result.pack&&result.stored){
           add(own.storage,result.stored);add(own.bag,result.stored,-1);
           checkWeapon(own)
         }
       }
       else if(op.action==='store'||op.action==='unload'){
         const targets=op.action==='store'?[item]:p.items.filter(a=>!['weapon','supply','aid','rare'].includes(Inventory.spec[a.k].group));
         for(const i of targets){
           if(!i)return error('物品已变化');
           const n=op.action==='store'?(op.one?1:op.n??i.n):i.n;
           if(!Number.isInteger(n)||n<1||n>i.n)return error('数量已变化');
           add(own.storage,{[i.k]:n});own.bag[i.k]-=n;Inventory.take(p,i.k,n,i.id)
         }
         checkWeapon(own)
       }else if(op.action==='withdraw'){
         if(!Object.hasOwn(Inventory.spec,op.k)||!own.storage[op.k])return;
         const n=op.one?1:Math.min(own.storage[op.k],Inventory.spec[op.k].max);
         result=op.quick?Inventory.quickInsert(p,op.k,n):op.manual?
           Inventory.place(p,op.k,n,op.x,op.y,op.rot,op.pocket):Inventory.insert(p,{[op.k]:n});
         if(result.pack){
           const moved=result.n??n;
           own.storage[op.k]-=moved;add(own.bag,{[op.k]:moved})
         }
       }else return
     }else return;
     if(result?.error)return error(result.error);
     if(result?.pack){
       if(remote)g.coop.cargo=result.pack;
       else if(g.run)g.run.pack=result.pack;
       else own.pack=result.pack
     }
     if(!remote){
       snd('click');changed();
       if(g.guest&&!g.run)g.share()
     }
     return result?.id||true
   }
   function action(name,k){
     if(g.run||g.guest)return;
     let cost;
     switch(name){
       case 'learn':{
         if(!Object.hasOwn(World.skills,k))return;
         const node=World.skills[k];
         if(!has(node.building))return msg('需要建造'+db[node.building]);
         if(World.knows(own,k))return msg('已经点亮');
         const blocked=World.missingSkill(own,k);
         if(blocked)return msg(blocked);
         if(!spendMaterials(node.cost))return;
         own.learned.push(k);
         // A hidden weapon's diagram grants visibility only, never free research.
         for(const id of Object.keys(World.armory)){
           if(World.armory[id].branch==='枪械'&&!World.hidden.includes(id)&&own.blueprints.includes(id+'Plan')&&
             !World.knows(own,id)&&!World.missingSkill(own,id))own.learned.push(id)
         }
         const hp=World.health(own);
         g.p.hp+=hp-g.p.maxHp;g.p.maxHp=hp;
         msg('已点亮'+node.name+'，'+node.effect,{[node.icon]:null});snd('craft');break}
       case 'sell':case 'sellAll':{
         if(!has('market')||!Object.hasOwn(World.sell,k))return;
         const n=name==='sellAll'?own.bag[k]:1,income=World.sell[k]*n;
         if(!own.bag[k]||!Number.isSafeInteger(own.coins+income))return;
         if(!award({},{[k]:n}))return;
         own.coins+=income;
         msg('售出'+db[k]+' ×'+n+'，获得 '+income+' 金币',{coin:null},'金币 +'+income);snd('loot');break}
       case 'buy':{
         if(!has('market')||!Object.hasOwn(World.shop,k))return;
         if(!World.inStock(own,k))return msg('护送芽芽回岛后，贸易站才会出售硝磺草种子');
         const {n,price}=World.shop[k];
         if(own.coins<price)return msg('金币不足');
         if(!award({[k]:n}))return;
         own.coins-=price;
         msg('购入'+db[k]+' ×'+n,{[k]:n});snd('loot');break}
       case 'craft':{
         if(Object.hasOwn(plans,k)){
           const id=World.planSkill(k),node=World.skills[id];
           if(!has(node.building)&&!(World.cartridges.includes(k)&&has('factory')))return msg('先建造'+db[node.building]);
           if(!World.visibleSkill(own,id))return msg('尚未发现图纸');
           const missing=World.planNeeds(k).find(id=>!World.knows(own,id));
           if(missing)return msg('先学习'+World.skills[missing].name);
           cost=plans[k]
         }else{
           if(!Object.hasOwn(craft,k))return;
           if(!has('workshop'))return msg('需要建造工坊');
           cost=craft[k]
         }
         const upgrading=k==='sword'&&World.available(own,k);
         if(upgrading&&own.upgrade>=3)return msg('短剑已经满级');
         if(k!=='sword'&&weapons.includes(k)&&(own.bag[k]||own.storage[k]))return msg('武器已拥有，查看背包或仓库');
         const n=World.count[k]||1;
         if(!spendMaterials(cost,upgrading?{}:{[k]:n}))return;
         if(upgrading)own.upgrade++;
         if(weapons.includes(k)&&own.bag[k])g.tool=own.weapon=k;
         msg(upgrading?'短剑强化至 +'+own.upgrade:'制成 '+db[k]+' ×'+n,{[k]:upgrading?null:n});snd('craft');break}
       case 'equip':return bagOp({action:'equip',k});
       case 'expand':
         if(own.level>=3)return msg('已完成三次扩建');
         if(!spendMaterials(expandCost()))return;
         own.level++;msg('潮水退去，岛屿扩大了',{house:own.level},'岛屿已扩建');snd('build');changed(true);return;
       case 'sleep':
         {const dawn=own.day+Number(own.minute>=480);advance(55);own.day=dawn;own.minute=480}
         g.p.hp=g.p.maxHp;g.p.energy=100;g.p.mana=World.mana.max;
         msg('休息至清晨，浇过水的作物已经成熟',{sun:null,turnip:null},'已到清晨');snd('heal');break;
       case 'skin':if(!inWardrobe(own,k))return;own.skin=k;g.mySkin=skin(k);break;
       case 'deleteSkin':{
         if(!inWardrobe(own,k)||k<Skins.builtins.length)return;
         const [model]=own.custom.splice(k-Skins.builtins.length,1);
         const shift=id=>id>k&&id<residentStart?id-1:id;
         own.skin=own.skin===k?0:shift(own.skin);
         g.mySkin=skin(own.skin);
         own.queue=own.queue.filter(id=>id!==k).map(shift);
         own.friends.forEach((f,i)=>{
           // A settled islander keeps their model outside the wearable slots.
           if(f.skin===k){f.model=Skins.modelOnly(model);f.skin=residentStart+i}
           else f.skin=shift(f.skin);
           if(g.locals[i])g.locals[i].skin=f.skin
         });
         msg('已删除皮肤「'+model.name+'」',{shirt:null},'已删除皮肤');
         changed();if(!g.failed)window.PortraitStore?.discard(model.portrait);g.share();return}
       case 'candidate':
         if(!inWardrobe(own,k)||own.friends.some(f=>f.skin===k)||own.queue.includes(k))return;
         own.queue.unshift(k);
         break;
       case 'removeCandidate':
         if(!own.queue.includes(k))return;
         own.queue=own.queue.filter(id=>id!==k);
         msg('已将「'+skin(k).name+'」移出待救名单',{people:null},'已移出待救名单');
         break;
       case 'priority':if(!own.queue.includes(k))return;own.queue=[k,...own.queue.filter(n=>n!==k)];break;
       case 'worker':{
         const f=own.friends[k];if(!f)return;f.job=({wood:'stone',stone:'farm',farm:'wood'})[f.job];msg('已调整工作',{people:null,check:null});break}
       case 'home':cancelWork();Object.assign(g.p,{x:0,z:1,y:0,dash:0,lift:0,vy:0,leanX:0,leanZ:0});msg('已回到岛心',{house:null});break;
       default:return
     }
     changed();g.share()
   }
   function expandCost(){return {wood:6+own.level*3,stone:4+own.level*2,...(own.level?{core:own.level}:{})}}
   function advance(dt){
     const s=own;s.clock+=dt;s.minute+=dt*2;
     if(s.minute>=1440){s.minute-=1440;s.day++}
     const farm=s.friends.some(f=>f.job==='farm');
     for(let plot of Object.values(s.plots)){
       if(plot.plant&&farm&&!plot.water){plot.water=true;g.rev++;view.invalidate()}
       if(plot.plant&&plot.water)plot.age=min(38,plot.age+dt*(has('greenhouse')?1.7:1))
     }
     if(s.clock-s.lastWork>=40){
       s.lastWork=s.clock;
       for(const f of s.friends){
         const goods=f.job==='farm'?{seed:1}:{[f.job]:2};
         if(g.run)add(own.storage,goods);
         else award(goods,{},true)
       }
       if(s.friends.length)g.dirty();
     }
   }
   function workers(s){
     if(!g.w.home)return;
     if(g.locals.length!==s.friends.length)g.locals=s.friends.map((f,i)=>({...actor(0,1),skin:f.skin,worker:i}));
     for(let [i,f] of g.locals.entries()){
       const r=floor(g.t/5+i*2.63),a=Iso.hash(r,i)*6.28;
       const tx=cos(a)*(2+i%4),tz=1+sin(a)*(2+i%3),dx=tx-f.x,dz=tz-f.z;
       const len=hypot(dx,dz);f.moving=false;
       if(len>.1){
         f.dx=dx/len;f.dz=dz/len;
         move(f,f.dx*g.dt*1.12,f.dz*g.dt*1.12)
       }
     }
   }
   // Work is timed from a button press. Only the impact applies the transaction.
   // Pending actions and held props never enter the island save.
   let apply=null;
   function cancelWork(){
     apply=null;g.task=null;g.confirmBreak=null;
     if(g.carry){Carry.cancel(g);view.invalidate()}
     g.dirty()
   }
   function stage(mode,tool,target,kind,commit,duration=.46,impact=.50){
     const {p}=g,x=target.x,z=target.z,y=target.y??0;
     const len=hypot(x-p.x,z-p.z);
     if(len>.05){p.dx=(x-p.x)/len;p.dz=(z-p.z)/len}
     g.task={mode,tool,kind,x,z,y,dx:p.dx,dz:p.dz,duration,impact,progress:0,hit:false,success:false};
     apply=commit;
   }
   function stepWork(dt){
     const a=g.task;
     if(!a)return;
     if(g.run||g.guest||g.p.hp<=0){cancelWork();return}
     a.progress=min(1,a.progress+dt/a.duration);
     if(!a.hit&&a.progress>=a.impact){
       const fn=apply;apply=null;a.hit=true;
       a.success=!fn||sight().visible(a)&&fn()===true;
       if(a.success&&a.mode==='chop')snd('chop');
       if(a.success&&a.mode==='demolish')snd('break')
     }
     if(a.progress>=1)g.task=null
   }
   function onSurface(p=g.p){
     return p.y>=0&&!g.w.roof(p.x,p.z,p.y)
   }
   // When planting or placing something, test the ground, even if the
   // pointer also overlaps a tall prop standing on a different cell.
   function workTarget(tile){
     const selectObject=!g.carry&&(g.tool==='pick'||g.tool==='carry'||World.isCombatTool(g.tool));
     return selectObject&&tile.o||tile
   }
   function beginWork(tile,right=false,nearby=false){
     if(g.run||g.guest||!tile)return;
     const {w,p,tool}=g,{x,z}=tile;
     if(right&&(tool==='carry'||tool==='hammer')){
       cancelWork();if(tool==='hammer'){g.tool=own.weapon;g.build=null}return
     }
     if(g.task&&!g.task.hit)return;
     if(p.lift||p.vy)return msg('落地后再操作地形和设施');
     if(!sight().visible(workTarget(tile)))return msg('看不清目标，请换个位置或补充照明');
     if(tool==='carry'&&!nearby){
       if(!g.carry){
         const why=Carry.take(g,tile);if(why)return msg(why);
         view.invalidate();g.dirty();snd('lift');
         stage('take','carry',g.carry,g.carry.kind,null,.32,.5)
       }else{
         const why=Carry.check(g,x,z);if(why)return msg(why);
         const kind=g.carry.kind;
         const y=kind==='block'?(w.get(x,z)?.at(-1)??-1)+1:w.floor(x,z);
         stage('put','carry',{x,z,y},kind,()=>{
           const err=Carry.place(g,x,z);if(err)return msg(err);
           snd('build');return true
         },.48,.68)
       }
       return
     }
     // Only a visible pixel hit can target a prop. The tile underneath
     // a roof or beside a raised block may belong to another layer.
     const o=tile.o;
     if(o!==g.confirmBreak?.o)g.confirmBreak=null;
     const resource=o?.resource?o:null;
     const equipped=World.isCombatTool(tool);
     if(resource&&onSurface()&&(equipped||tool==='pick'||nearby)){
       if(dist(resource,p)>2.5)return msg('走近后再采集');
       const wood=['pine','apple','bush'].includes(resource.kind);
       return stage(wood?'chop':'dig',wood?'axe':'pick',resource,resource.kind,()=>collect(resource),.5)
     }
     const plot=own.plots[key(x,z)];
     if(nearby&&plot&&!plot.plant){g.tool=g.seed;return beginWork(plot)}
     if(equipped&&!nearby)return interact(o);
     if(tool==='hammer'&&g.build&&!nearby){
       const issue=World.buildError(own,w,p,g.build,x,z);
       if(issue)return msg(issue);
       return stage('build','hammer',{x,z,y:w.floor(x,z)},g.build,()=>work(tile),.55)
     }
     if(tool==='pick'&&o&&!o.resource&&!nearby&&own.objects.includes(o)){
       if(!onSurface())return msg('请回到地表再拆除设施');
       if(!Carry.canTake(o))return msg('码头和帆船为固定设施');
       if(dist(p,o)>3.3)return msg('请靠近设施');
       if(!o.built&&!decor(o)&&g.confirmBreak?.o!==o){
         g.confirmBreak={o,until:g.t+3};
         return
       }
       g.confirmBreak=null;
       return stage('demolish','pick',o,o.kind,()=>work(tile,right,true),.54)
     }
     if(hypot(x-p.x,z-p.z)>3.3)return msg('距离太远，靠近一些');
     if(!right&&plot?.age>=36&&plot.plant)return stage('harvest','hoe',plot,plot.plant,()=>harvest(plot));
     if(nearby)return interact(o);
     const y=tile.y??w.floor(x,z,p.y)??p.y;
     if(tool==='block'){
       const target=w.get(x,z)?.length?(right?p.y:y+1):0;
       if(!World.available(own,'block'))return msg('草土块不足，可在工坊制作');
       return stage('place',tool,{x,z,y:target},tool,()=>work(tile,right),.44,.68)
     }
     const mode=Object.hasOwn(World.crops,tool)?'seed':({pick:'dig',hoe:'hoe',water:'water'})[tool];
     if(!mode)return;
     stage(mode,tool,{x,z,y:right&&tool==='pick'?p.y+1:y},tool==='pick'?'block':tool,()=>work(tile,right),.41)
   }
   function useNearby(){
     if(g.run||g.guest)return interact();
     if(g.carry)return msg('请先放下物品，或按 Esc 取消搬运');
     const o=find();
     if(o?.resource||o?.age!=null&&(!o.plant||o.age>=36)){
       return beginWork({...o,o},false,true)
     }
     return interact(o)
   }
   const decor=o=>['lamp','fence','bench','sign'].includes(o?.kind);
   function hand(){
     if(g.run)return null;
     const c=g.carry;
     const held=c?{x:c.x,z:c.z,y:c.y,kind:c.kind}:null;
     if(c?.o?.open)held.open=true;
     if(c?.o?.resource)held.variant=World.variant(c.o);
     return {tool:g.tool,job:g.task,held}
   }
   function select(tool){
     if(tool==='med')return heal();
     if(g.run||g.guest)return;
     cancelWork();
     if(tool==='hammer')return g.menu('build');
     g.build=null;g.tool=tool;g.dirty();snd('click')
   }
   function work(tile,right=false,confirmed=false){
     if(g.guest||g.run||!tile)return;
     const {w,p,tool}=g,s=own;
     if(p.lift||p.vy)return msg('落地后再操作地形和设施');
     if(!sight().visible(workTarget(tile)))return;
     let {x,z,o}=tile;
     const tunnel=tool==='pick'&&right&&p.y<=-3;
     const below=colTop=>p.y<=-3&&(!right?tile.y<colTop:tunnel&&p.y+2<colTop);
     const resource=o?.resource?o:null;
     if(resource&&onSurface()&&(tool==='pick'||World.isCombatTool(tool)))return collect(resource);
     if(World.isCombatTool(tool))return interact(o);
     const id=key(x,z),plot=s.plots[id],col=w.get(x,z)||[];
     let y=w.floor(x,z,p.y);
     if(tool==='hammer'&&g.build){
       if(right){g.build=null;g.tool=s.weapon;g.dirty();return}
       const err=World.buildError(s,w,p,g.build,x,z);if(err)return msg(err);
       if(g.peer&&World.overlaps(x,z,g.build,g.peer))return msg('好友在这里');
       if(isHomeDoor(g.build)&&g.locals.some(a=>World.overlaps(x,z,g.build,a)))return msg('请等岛民离开门口');
       if(!spendMaterials(recipes[g.build]))return;
       const building={x,z,y,kind:g.build,built:true};
       if(isHomeDoor(g.build))building.open=false;
       s.objects.push(building);msg('建好了'+db[g.build],{house:null,check:null});snd('build');view.fx({x,z,y});
       g.tool=s.weapon;g.build=null;changed(true);return true
     }
     if(tool==='pick'&&o&&!o.resource){
       if(!s.objects.includes(o)||!onSurface())return;
       if(!recipes[o.kind])return msg('码头和帆船为固定设施');
       if(!o.built&&!decor(o)&&!confirmed)return msg('再次点击确认拆除初始建筑');
       if(dist(o,p)>3.3)return msg('请靠近设施');
       if((o.built||!decor(o))&&!award(recipes[o.kind]))return;
       s.objects.splice(s.objects.indexOf(o),1);
       changed(true);msg('已拆除'+db[o.kind]+(o.built||!decor(o)?'，材料已回收':''),{pick:null,check:null});return true
     }
     if(hypot(p.x-x,p.z-z)>3.3)return msg('距离太远，靠近一些');
     if(!right&&p.y>=0&&plot?.plant&&plot.age>=36)return harvest(plot);
     if(s.objects.some(item=>World.overlaps(x,z,'tile',item)&&!(tool==='pick'&&below(item.y)))||x===0&&z===1||x===0&&z>=5&&z<=9)return msg('这里有设施或属于岛心保护区');
     if(tool==='pick'||tool==='block'){
       if(plot&&!(tool==='pick'&&below(plot.y)))return msg('用锄头右键复原农田后再施工');
       if(absMax(x,z)>16||Math.abs(z)>12)return msg('已到海域边界');
       let next=[...col];
       if(tool==='pick'){
         const levels=right?[p.y+1,p.y+2]:[tile.y];
         next=col.filter(h=>h===World.bottom||!levels.includes(h));
         if(next.length===col.length)return msg(right?'这一层已经挖通':'无法再向下挖掘');
         if(g.peer&&R(g.peer.x)===x&&R(g.peer.z)===z)return msg('好友脚下不能挖掘');
         const ore=levels.some(n=>n<0&&Iso.hash(x,z,levels[0])>.58);
         if(!award({block:col.length-next.length,stone:col.length-next.length,...(ore?{ironOre:1,...World.magicDrop('ore')}:{})}))return;
         snd('dig')
       }else{
         if(!World.available(s,'block'))return msg('草土块不足，可在工坊制作');
         const h=col.length?(right?p.y:tile.y+1):0;
         if(h>6||h<World.bottom||col.includes(h))return msg('此处无法再堆叠');
         if([p,g.peer].some(a=>a&&R(a.x)===x&&R(a.z)===z&&h>a.y&&h<a.y+(a.lift||0)+3))return msg('不能填埋角色');
         if(!col.length&&![[-1,0],[0,1],[0,-1],[1,0]].some(([dx,dz])=>w.get(x+dx,z+dz)))return msg('请从岸边开始填海');
         if(col.length&&!col.includes(h-1)&&!col.includes(h+1))return msg('请依附相邻方块铺设');
         if(!spendMaterials({block:1}))return;
         next.push(h);next.sort((a,b)=>a-b);snd('build')
       }
       s.edits[id]=next;changed(true);p.y=g.w.floor(p.x,p.z,p.y)??0;return true
     }
     if(y==null||y<0||w.roof(x,z,y))return msg('请在地表种植');
     if(tool==='hoe'){
       if(right){if(!plot)return;if(plot.plant&&plot.plant!=='sulfur'&&!award({[World.seedFor[plot.plant]]:1}))return;delete s.plots[id]}
       else{if(plot)return msg('已经是农田了');s.plots[id]={x,z,y,plant:null,age:0,water:false}}
       snd('dig')
     }else if(Object.hasOwn(World.crops,tool)){
       if(!plot)return msg('先用锄头开垦一格土地');
       if(plot.plant)return msg('这里已有作物');
       if(tool==='sulfurSeed'&&!World.hasHerbalist(s))return msg('先护送芽芽回岛');
       if(!World.available(s,tool))return msg(tool==='wireSeed'?'远征搜寻钢丝棉种子':tool==='sulfurSeed'?'到贸易站购买硝磺草种子':'种子不足，可在工坊补充');
       if(!spendMaterials({[tool]:1}))return;
       plot.plant=World.crops[tool];plot.age=0;snd('plant');msg('播种完成，记得浇水',{[tool]:null,water:null})
     }else if(tool==='water'){
       if(!plot)return msg('请给耕地浇水');
       if(plot.water)return msg('土壤已经湿润');
       plot.water=true;snd('water');view.fx(plot,'#7fefff')
     }else return;
     g.rev++;view.invalidate();changed();return true
   }
   const absMax=(x,z)=>max(Math.abs(x),Math.abs(z));
   function collect(o){
     if(!onSurface()||g.p.lift||g.p.vy)return msg('请在地表采集');
     if(dist(o,g.p)>2.5)return msg('走近后再采集');
     if(!own.objects.includes(o))return;
     let loot={pine:{wood:5,seed:1},apple:{wood:4,turnip:1},rock:{stone:4,ironOre:1},ore:{stone:2,ironOre:4},bush:{spore:2,seed:1}}[o.kind];
     if(!loot)return;
     if(o.kind==='ore')add(loot,World.magicDrop('ore'));
     if(!award(loot))return;
     own.objects.splice(own.objects.indexOf(o),1);own.harvests++;msg(World.names(loot),loot);snd('dig');changed(true);return true
   }
   function harvest(plot){
     const k=plot.plant;if(!k||plot.age<36)return;
     const yieldItems={[k]:2};
     if(k!=='sulfur')yieldItems[World.seedFor[k]]=1;
     if(!award(yieldItems))return;
     if((k==='softWire'||k==='sulfur')&&!own.blueprints.includes(k))own.blueprints.push(k);
     own.crops++;
     msg('收获 '+World.names(yieldItems),yieldItems);plot.plant=null;plot.age=0;plot.water=false;
     g.rev++;view.invalidate();snd('harvest');changed();return true
   }
   // A voxel indexed by h occupies [h-1,h). Actors need two free cells above
   // their feet. Keep the supporting floor separate from the actual foot height.
   function maxFeet(x,z,y){
     if(!g.w.home)return Infinity;
     const top=g.w.get(x,z)?.find(h=>h>y);
     return top===undefined?Infinity:top-3
   }
   function vertical(p,dt){
     if(!p.vy&&!p.lift)return;
     p.lift+=p.vy*dt-gravity*dt*dt*.5;
     p.vy-=gravity*dt;
     const limit=maxFeet(p.x,p.z,p.y)-p.y;
     if(p.lift>limit){p.lift=limit;p.vy=0}
     if(p.lift<=0){
       if(p===g.p&&p.vy<-3)snd('land');
       p.lift=0;p.vy=0
     }
   }
   function move(p,vx,vz){
     const {w}=g;
     function ok(x,z){
       const feet=p.y+p.lift;
       // World.floor also serves placement, which allows one extra level.
       // Movement may only select a surface already below the actor.
       const y=w.floor(x,z,floor(feet)-1);
       if(y==null||y>feet)return false;
       if(w.home){
         const o=w.obstacle(x,z,.14);
         if(feet>maxFeet(x,z,y)||(o&&feet+2>=o.y))return false;
         if(p.worker!=null&&y!==p.y)return false;
       }
       else{for(let i of [-.18,.18])for(let j of [-.18,.18])if(w.solid(x+i,z+j))return false}
       // Preserve absolute foot height when jumping onto a whole block.
       p.lift=feet-y;
       p.x=x;p.z=z;p.y=y;
       return true
     }
     const a=vx&&ok(p.x+vx,p.z),b=vz&&ok(p.x,p.z+vz);p.moving=p.moving||!!(a||b)
   }
   function walk(p,input,dt,profile){
     if(p.hp>0)p.mana=min(World.mana.max,p.mana+dt*World.mana.regen);
     p.inv=max(0,p.inv-dt);p.dash=max(0,p.dash-dt);p.energy=min(100,p.energy+dt*(World.knows(profile,'stamina')?26:18));
     const jump=input.jump,dash=input.dash;
     input.jump=input.dash=false;
     p.moving=false;
     if(p.hp<=0){p.leanX=p.leanZ=p.lift=p.vy=p.dash=0;return}
     if(!g.run){p.hurt=max(0,p.hurt-dt*5);p.attack=max(0,p.attack-dt*5)}
     const dx=input.x||0,dz=input.z||0,len=hypot(dx,dz),walking=len>.01;
     const lx=input.look?.x||0,lz=input.look?.z||0,look=hypot(lx,lz);
     const fromX=p.x,fromZ=p.z;
     // Facing, travel and the direction of an unsteered dash are independent.
     if(!(g.run&&p.attack>.38&&input.attack&&!input.aim)){
       if(look>.01){p.dx=lx/look;p.dz=lz/look}
       else if(walking){p.dx=dx/len;p.dz=dz/len}
     }
     if(jump&&!p.lift&&!p.vy&&maxFeet(p.x,p.z,p.y)>p.y){
       p.vy=jumpSpeed;if(p===g.p)snd('jump')
     }
     if(dash&&p.energy>=32&&p.dash<=0){
       p.dash=.16;p.energy-=32;p.inv=.34;snd('dash');view.fx(p,'#fff1be',5);
       p.dashX=walking?dx/len:p.dx;p.dashZ=walking?dz/len:p.dz
     }
     const vx=walking?dx/len:p.dashX||0,vz=walking?dz/len:p.dashZ||0;
     const steps=Math.max(1,Math.ceil(dt*90)),step=dt/steps;
     const stride=3.95*(p.haste>0?Combat.magic.haste.multiplier:1);
     const speed=(p.dash?10:stride)*step;
     if(p.haste>0)p.haste=max(0,p.haste-dt);
     for(let i=0;i<steps;i++){
       vertical(p,step);
       if(walking||p.dash)move(p,vx*speed,vz*speed)
     }
     const blend=1-Math.exp(-dt*(p.dash?26:15));
     const scale=(p.dash?1.72:1)/max(.0001,speed*steps);
     p.leanX+=((p.x-fromX)*scale-p.leanX)*blend;
     p.leanZ+=((p.z-fromZ)*scale-p.leanZ)*blend;
     if(!p.moving&&hypot(p.leanX,p.leanZ)<.005)p.leanX=p.leanZ=0
   }
   // The handle can be felt in an unlit room, but only from the doorway
   // or a directly adjoining cell on the same floor.
   function withinReach(p,o){
     const dx=Math.abs(o.x-p.x),dz=Math.abs(o.z-p.z);
     return p.y===o.y&&max(dx,dz)<=1.5&&min(dx,dz)<=.5
   }
   function find(p=g.p){
     const other=p===g.p?g.peer:g.p,visible=sight(p).visible;
     const room=g.w.roomAt?.(p.x,p.z);
     if(g.run&&other&&other.hp<=0&&dist(p,other)<1.9&&visible(other)&&room===g.w.roomAt(other.x,other.z))return {kind:'revive',name:'扶起好友',target:other};
     const dropped=g.run?.drops.find(d=>dist(d,p)<1.12&&visible(d)&&room===g.w.roomAt(d.x,d.z)&&
       ![.25,.5,.75].some(t=>g.w.solid(p.x+(d.x-p.x)*t,p.z+(d.z-p.z)*t)));
     let closest=null,score=Infinity;
     const items=g.w.near?g.w.near(p.x,p.z,2):g.w.objects.slice();
     if(g.w.home&&!onSurface(p))return;
     if(g.w.home)items.push(...Object.values(g.s.plots),...g.locals);
     for(const o of items){
       const k=o.kind;
       if(isHomeDoor(k)){
         if(withinReach(p,o)&&!o.gone){
           const n=dist(o,p)-2;
           if(n<score){score=n;closest=o}
         }
         continue
       }
       if(o.worker==null&&o.age==null&&g.w.home&&['fence','lamp'].includes(k)&&!o.built)continue;
       if(!g.w.home){
         if(o.room!==room)continue;
         if(room){if(!o.loot||o.used&&!canReopen(o)&&k!=='recorder')continue}
         else if(!['exit','npc','sign','friend','radio','door','crate','hatch','lift','console'].includes(k))continue
       }
       if(k==='friend'&&(g.run?.candidate==null||o.taken)||o.open||o.gone)continue;
       const [a,b]=World.size[k]||[.55,.55];
       const d=hypot(max(0,Math.abs(o.x-p.x)-a/2),max(0,Math.abs(o.z-p.z)-b/2));
       if(d>(g.run?1.28:1.05)||Math.abs((o.y||0)-p.y)>1.5)continue;
       if((g.run&&dist(o,p)>1.6)||!visible(o))continue;
       if(g.run&&k!=='door'&&[.25,.5,.75].some(t=>{
         const x=p.x+(o.x-p.x)*t,z=p.z+(o.z-p.z)*t;
         return !(o.room&&R(x)===o.x&&R(z)===o.z)&&g.w.solid(x,z)
       }))continue;
       const n=d+(o.used?.6:o.resource?.28:0);
       if(n<score){score=n;closest=o}
     }
     if(dropped&&(!closest||closest.used||score>dist(p,dropped)))return {kind:'dropped',drop:dropped,name:dropped.name||World.names(dropped.loot)};
     return closest
   }
   function canReopen(o){return ['crate','locker','firstaid'].includes(o.kind)}
   function label(o){
     if(!o)return '';
     if(isHomeDoor(o.kind))return (o.open?'关闭':'打开')+db[o.kind];
     if(o.kind==='recorder')return o.name+' · 读取观测记录';
     if(o.kind==='microscope')return o.name+' · 分析样本';
     if(o.room&&o.loot)return o.name;
     if(o.kind==='console')return o.name+(o.used?' · 已上线':' · 启动');
     if(o.worker!=null)return '安排工作';
     if(o.age!=null){
       const plant=({sulfur:'硝磺草',softWire:'钢丝棉'})[o.plant]||db[o.plant];
       return !o.plant?'播种':o.age>=36?'收获'+db[o.plant]:!o.water?'给'+plant+'浇水':plant+' · '+Math.ceil((36-o.age)/(has('greenhouse')?1.7:1))+' 秒后成熟'
     }
     return o.name||({friend:'救援 '+g.skin(g.run?.candidate).name,boat:'出航',dock:'出航',tower:'扩建岛屿',workshop:'制作',cabin:'回屋休息',sign:'查看路牌',bench:'休息',factory:'弹药制作',greenhouse:'查看温室',lamp:'查看路灯',fence:'木栅栏'})[o.kind]||(o.resource?'采集 ':'')+(db[o.kind]||'互动')
   }
   function interact(o,remote=false){
     const p=remote?g.peer:g.p;
     if(!p||p.hp<=0)return;
     if(g.guest){
       if(g.run)return g.send('use',{scene:g.w.map.id});
       const door=find();
       if(isHomeDoor(door?.kind))return g.send('use',{scene:'home',x:door.x,z:door.z,open:!door.open});
       return msg('正在做客，靠近门可按 F 开关，其他设施由岛主操作')
     }
     if(g.run)return encounter(p,find(p));
     if(!o||!g.w.objects.includes(o))o=find(p);
     if(remote&&!isHomeDoor(o?.kind))return;
     if(!o)return msg('靠近物品或设施后按 F');
     if(isHomeDoor(o.kind)){
       if(!onSurface(p)||!withinReach(p,o))return msg('请靠近门口');
       if(g.carry?.o===o)return;
       if(o.open&&[g.p,g.peer,...g.locals].some(a=>a&&a.y+2>=o.y&&g.w.occupies(o,a.x,a.z,.14))){
         return tell('门口有人，请让开后再关门','click',{warning:null})
       }
       o.open=!o.open;
       g.rev++;changed();
       tell((o.open?'已打开':'已关闭')+db[o.kind],'door',{[o.kind]:null});
       return true
     }
     if(!sight(p).visible(o))return msg('看不清目标，请换个位置或补充照明');
     if(dist(o,p)>3.4)return msg('请靠近一些');
     if(o.resource)return collect(o);
     if(o.worker!=null)return g.menu('friends');
     if(o.age!=null){
       if(o.age>=36)return harvest(o);
       if(o.water&&o.plant)return msg(label(o),{[o.plant]:null},Math.ceil((36-o.age)/(has('greenhouse')?1.7:1))+' 秒后成熟');
       g.tool=o.plant?'water':g.seed;return work(o)
     }
     if(o.kind==='greenhouse')return msg('温室生效中，浇水后的作物生长速度提高 70%',{seed:null},'作物生长加快 70%');
     const panel=({boat:'sail',dock:'sail',cabin:'house',tower:'house',workshop:'craft',factory:'craft',sign:'help',bench:'house'})[o.kind];
     if(Object.hasOwn(World.trees,o.kind)||o.kind==='market')return g.menu(o.kind,o);
     if(panel)return g.menu(panel);
     const pickKey=Inventory.keys.belt[own.belt.indexOf('pick')];
     msg(o.built?'按 '+pickKey+' 拿镐，点击拆除并回收材料':'按 X 搬运，或按 '+pickKey+' 拿镐点击拆除',o.built?{pick:null}:{carry:null,pick:null},o.built?'用镐拆除':'搬运或拆除')
   }
   function tell(text,sound='loot',cue,brief){
     msg(text,cue,brief);snd(sound);
     if(g.peer)g.send('notice',{text,sound,cue,brief})
   }
   // Keep the inactive floor local. Only the current combat snapshot travels
   // over the network. Loot, rescue status and the raid clock span both floors.
   let levels=[];
   function changeFloor(below){
     const r=g.run;
     if(!r||r.below===below)return;
     levels[+r.below]={w:g.w,c:r.c,drops:r.drops};
     if(!levels[+below]){
       const map=levels[0].w.map.basement;
       levels[1]={w:World.raid(map,!g.guest),c:Combat.create(map),drops:[]}
     }
     const next=levels[+below];
     g.w=next.w;r.c=next.c;r.drops=next.drops;r.below=below;r.found=true;
     Combat.resetHands(r.c);
     r.exiting=false;r.timer=0;
     const [x,z]=below?g.w.map.spawn:g.w.map.returnAt;
     for(const [i,a] of [g.p,g.peer,g.ally].entries()){
       if(!a)continue;
       Object.assign(a,{x:x+(i===1?.65:i===2?-.65:0),z,lift:0,vy:0,dash:0,leanX:0,leanZ:0,attack:0,moving:false});
       a.y=g.w.heightAt(a.x,a.z);
       a.inv=max(a.inv||0,1)
     }
     closeSearch();g.remote={};g.menu('');g.dirty();Sound.scene(g.w.theme);
     msg(below?'地下气象研究院 · B3　'+g.w.map.hint:'已返回风蚀岭，搜获仍在背包中。',below?{lift:null,monitor:2}:{lift:null,map:null},below?'启动两侧仪器':'已返回地面')
   }
   function encounter(p,o){
     const r=g.run;if(!o)return msg('靠近物资、人物或撤离点');
     if(o.kind==='dropped')return browse(p,o.drop);
     if(o.kind==='revive'){Object.assign(o.target,{hp:45,inv:2,lift:0,vy:0,dash:0});tell('队友已重新站起','heal',{people:null,heart:45});return}
     if(o.kind==='hatch'||o.kind==='lift'){
       if([g.p,g.peer,g.ally].some(a=>a&&(a.hp<=0||dist(a,o)>3)))return tell('请全员靠近升降机，扶起倒地的伙伴。','click',{people:null,lift:null,warning:null},'全员到升降机集合');
       changeFloor(o.kind==='hatch');snd('door');return
     }
     if(o.kind==='exit'){
       if(g.peer&&(dist(g.peer,o)>2.4||dist(g.p,o)>2.4||g.peer.hp<=0||g.p.hp<=0))return tell('扶起伙伴，两人都到绿圈再撤离','click',{people:null,exit:null,warning:null},g.peer.hp<=0||g.p.hp<=0?'先扶起队友':'两人到绿圈集合');
       if(g.ally&&dist(g.ally,o)>3)return tell('等被救者靠近撤离点','click',{heart:null,exit:null,warning:null});
       r.exiting=true;r.timer=2.5;tell('守住撤离点 2.5 秒','open',null);return
     }
     if(o.kind==='friend'){
       o.taken=true;g.ally={...actor(o.x,o.z,70),skin:r.candidate};tell(skin(r.candidate).name+' 正在跟随，保护伙伴抵达撤离点','rescue',{heart:null,exit:null},'护送伙伴撤离');return
     }
     if(o.kind==='door'){
       const ready=o.key==='signal'?r.signals===2:r.loot[o.key]||own.bag[o.key]||g.coop?.bag?.[o.key];
       if(!ready)return tell(o.hint,'click',o.key==='signal'?{lock:null,monitor:r.signals}:{lock:null,[o.key]:null},o.key==='signal'?'先恢复两路信号':'需要'+db[o.key]);
       o.open=true;tell('已开启 '+o.name,'door',{lock:null,check:null});return
     }
     if(o.kind==='console'&&!o.used){
       r.signals++;
       tell(r.signals===2?'两路信号均已恢复，前往北侧联锁门。':'仪器已上线 1 / 2，请前往另一侧实验室。','craft',{monitor:r.signals,[r.signals===2?'check':'pin']:null},r.signals===2?'前往北侧联锁门':'信号已恢复 1/2')
     }
     if(o.kind==='radio'&&g.w.map.basement)r.found=true;
     if(o.kind==='recorder'){
       const hour=g.s.minute/60,phase=(hour-14)*Math.PI/12;
       const temp=-11-1.4*o.y+5*cos(phase),wind=6+4*sin(phase*2+o.x*.3);
       const pressure=1011-o.y*8+5*cos(phase+o.z*.2);
       tell('气温 '+temp.toFixed(1)+' °C　风速 '+wind.toFixed(1)+' m/s　气压 '+R(pressure)+' hPa','open',{thermometer:+temp.toFixed(1),wind:+wind.toFixed(1),gauge:R(pressure)});
       if(!o.used)tell(o.text,'click',null)
     }else if(o.text){
       const brief=o.kind==='radio'?(g.w.map.basement?'已标记检修井':'电台线索已记录'):
         o.kind==='sign'?'路线已记录':o.kind==='npc'?'对话已记录':o.kind==='console'&&o.used?'仪器已上线':'';
       tell((o.name?o.name+'　':'')+o.text,'open',brief?{book:null}:null,brief)
     }
     if(o.used&&!canReopen(o))return;
     if(!o.searched&&o.alarm)for(let [x,z] of o.alarm)Combat.spawn(r.c,x,z);
     if(o.loot&&Object.keys(o.loot).length){
       o.searched=true;browse(p,o)
     }else o.used=true;
     g.dirty()
   }
   function heal(remote=false,id){
     if(g.guest){if(g.run)g.send('heal',{id});return}
     const p=remote?g.peer:g.p,bag=remote?g.coop?.bag:own.bag;
     if(!p||!bag||p.hp<=0)return;
     if(p.hp>=p.maxHp)return !remote&&msg('生命已满',{heart:p.maxHp});
     if(!useSupply(remote?g.coop:own,'med',id))return !remote&&msg('没有药膏，用白萝卜在工坊制作',{med:0});
     p.hp=min(p.maxHp,p.hp+45);view.fx(p,'#7effc7');snd('heal');changed()
   }
   function start(map,guest=false){
     if(g.run||g.guest&&!guest)return;
     if(!guest&&g.peer&&!g.coop?.pack)return msg('等待好友准备完毕');
     cancelWork();g.w=World.raid(map,!guest);g.ally=null;g.locals=[];g.build=null;g.weapon=g.tool=own.weapon;
     g.p=actor(...map.spawn,World.health(own));
     if(g.peer){g.peer=actor(map.spawn[0]+.65,map.spawn[1],World.health(g.coop));g.remote={}}
     for(const a of [g.p,g.peer])if(a)a.y=g.w.heightAt(a.x,a.z);
     levels=[];closeSearch();
     if(!guest&&g.coop)g.coop.cargo=Inventory.copy(g.coop.pack);
     const r=g.run={c:Combat.create(map),pack:Inventory.copy(own.pack),loot:{},drops:[],candidate:own.queue[0]??null,exiting:false,timer:0,seconds:0,below:false,found:false,signals:0};
     for(const o of g.w.objects)if(o.kind==='friend'&&r.candidate==null)o.taken=true;
     own.raids++;g.menu('');Sound.scene(map.theme);snd('depart');msg(map.hint,null);changed();
     if(g.peer&&!guest){
       if(r.candidate>=Skins.builtins.length)g.send('model',{id:r.candidate,skin:skin(r.candidate)});
       g.send('start',{map:map.id,candidate:r.candidate})
     }
   }
   function finish(success,reason,fromHost=false){
     const r=g.run;if(!r)return;
     const rescued=!!(success&&g.ally?.hp>0);
     if(!fromHost&&g.peer)g.send('end',{success,reason,loot:r.loot,rescued,pack:g.coop.cargo,gear:g.coop.weapon,spell:g.coop.spell,bookSpell:g.coop.bookSpell,...supplies(g.coop)});
     settle(success,reason,r.loot,rescued)
   }
   function settle(success,reason,loot,rescued){
     if(!g.run)return;
     const route=levels[0]?.w.map||g.w.map,id=route.id,candidate=g.run.candidate;
     levels=[];closeSearch();
     let friend='';
     if(success){
       const counts={...own.bag};add(counts,loot);
       if(Inventory.valid(g.run.pack,counts)){
         own.pack=g.run.pack;add(own.bag,loot);unlock(loot)
       }else award(loot,{},true);
       own.returned++;if(!own.cleared.includes(id))own.cleared.push(id);
       if(rescued&&candidate!=null&&!own.friends.some(f=>f.skin===candidate)){
         own.friends.push({skin:candidate,job:'wood'});friend=skin(candidate).name;
         own.queue=own.queue.filter(n=>n!==candidate)
       }
     }
     own.log.unshift({success,reason,loot,friend,map:route.name,herbalist:!!friend&&candidate===World.herbalist});own.log.length=min(8,own.log.length);
     g.ally=null;g.run=null;g.p=actor(0,1,World.health(own));
     g.w=World.home(g.s);g.rev++;g.tool=own.weapon;g.weapon=own.weapon;g.locals=[];
     if(g.peer){g.peer=visitor();g.remote={}}
     Sound.scene('home');snd(success?'success':'fail');changed();g.menu('result');g.share()
   }
   function tick(dt,input){
     g.t+=dt;g.dt=dt;
     if(g.confirmBreak&&(g.confirmBreak.until<g.t||dist(g.p,g.confirmBreak.o)>3.3||!sight().visible(g.confirmBreak.o)))g.confirmBreak=null;
     if(g.guest){workers(g.s);return}
     advance(dt);
     walk(g.p,input,dt,own);
     stepWork(dt);
     if(g.peer)walk(g.peer,g.remote||{},dt,g.coop);
     if(!g.run){workers(own);return}
     const r=g.run;r.seconds+=dt;
     if(g.w.hatch&&!r.found&&[g.p,g.peer].some(p=>p&&dist(p,g.w.hatch)<4&&sight(p).visible(g.w.hatch))){
       r.found=true;tell('雪下传来电机声。靠近黄黑条纹井盖，按 F 检查。','open',{pin:null,lift:null},'发现检修井')
     }
     function env(p,control,profile){
       if(p.stoneSkin>0)p.stoneSkin=max(0,p.stoneSkin-dt);
       p.defense=Inventory.defense(profile===own?r.pack:profile.cargo)+(p.stoneSkin>0?30:0);
       const tap=control.tap,spell=World.spellFor(profile);
       control.tap=false;
       return {player:p,friend:g.ally,solid:g.w.solid,visible:sight(p).visible,attack:control.attack||tap,tap,aim:control.aim,weapon:profile.weapon,level:profile.upgrade,
         spell:World.canCast(profile,spell)?spell:null,meleeBonus:World.knows(profile,'strength')?5:0,
         searchKey:profile===own?g.container?.key:profile.searchKey,
         bag:profile.bag,stock:k=>(profile.bag[k]||0)+(r.loot[k]||0),spendAmmo:k=>useSupply(profile,k),
         recoil:(x,z)=>{p.pushX=(p.pushX||0)+x*.19;p.pushZ=(p.pushZ||0)+z*.19},
         notify:profile===own?msg:(text,cue)=>g.send('notice',{text,cue,sound:'click'}),sound:snd,
         drop:(x,z,loot,corpse)=>{
           const name={crawler:'机械蟹残骸',drone:'无人机残骸',guard:'重装守卫残骸'}[corpse.kind];
           add(loot,World.valuables(corpse.kind==='guard'));
           add(loot,World.magicDrop(corpse.kind));
           if(corpse.kind==='guard')add(loot,World.smithDrop(true));
           r.drops.push({x,z,loot,corpse,name})
         }}
     }
     const e=env(g.p,input,own);
     if(g.peer&&g.coop)e.partner=env(g.peer,g.remote||{},g.coop);
     Combat.step(r.c,dt,e);g.weapon=r.c.weapon;g.peerWeapon=r.c.weapon2;
     for(const a of [g.p,g.peer]){
       if(!a||a.hp<=0||!a.pushX&&!a.pushZ)continue;
       const portion=1-Math.exp(-dt*19);
       const x=a.pushX*portion,z=a.pushZ*portion;
       const steps=Math.ceil(hypot(x,z)/.055);
       for(let i=0;i<steps;i++)move(a,x/steps,z/steps);
       a.pushX-=x;a.pushZ-=z;
       if(hypot(a.pushX,a.pushZ)<.001)a.pushX=a.pushZ=0
     }
     if(g.ally?.hp<=0){g.ally=null;tell('被救者倒下了，本次无法带回。下次可以再次救援','fail',{heart:0})}
     if(g.p.hp<=0&&(!g.peer||g.peer.hp<=0))return finish(false,'战斗中倒下');
     if(r.exiting){
       const [x,z]=g.w.map.exit;
       if([g.p,g.peer,g.ally].some(a=>a&&(a.hp<=0||dist(a,{x,z})>(a===g.ally?3:2.4)))){r.exiting=false;tell('已离开撤离区域','click',{exit:null,warning:null})}
       else if((r.timer-=dt)<=0)finish(true,'安全撤离')
     }
   }
   return Object.assign(g,{action,save,has,award,pack,bagOp,takeLoot,changed,expandCost,select,work,workTarget,beginWork,useNearby,cancelWork,hand,interact,find,label,heal,start,changeFloor,finish,settle,tick,actor,visitor})
 }
 return {create,SAVE,decode,maxCustom,supplies,persist}
})();
