// The station has no inventory of its own. A row points to one real copy or
// one daily offer. Resolve it again before staging both sides of the move.
window.Loadout=(()=>{
 'use strict';
 const I=Inventory;
 const groups=['weapon','gear','aid','ammo','accessory','pack','food','tool'];
 const eligible=i=>i&&!i.mount&&i.contents===undefined&&groups.includes(I.spec[i.k]?.group);
 function shortcut(s,k){
   if(I.spec[k]?.group!=='aid')return;
   for(const value of [k,null])for(const group of ['raidBelt','raidExtra']){
     const index=s[group].indexOf(value,group==='raidBelt'?I.fixedGroups.length:0);
     if(index>=0)return {group,index,key:I.keys[group][index]}
   }
 }
 function catalog(s){
   const rows=[],stores=World.warehouses(s),shops=World.markets(s).filter(o=>o.kind==='armsMarket');
   for(const [index,store] of stores.entries()){
     for(const item of store.grid.items)if(eligible(item))rows.push({source:'store',store,item,index})
   }
   const open=shops.filter(shop=>World.trader(s,shop));
   for(const shop of open){
     for(const lot of World.marketOffers(s,shop)){
       const item=lot.accessory??lot;
       if(eligible(item))rows.push({source:'market',shop,lot,item,day:s.day})
     }
   }
   for(const item of s.pack.items)if(eligible(item))rows.push({source:'pack',item});
   return {rows,stores:stores.length,shops:shops.length,open:open.length}
 }
 function purchase(s,row){
   const {shop,day}=row;
   if(shop?.kind!=='armsMarket'||!World.hasTrader(s,shop))return {error:'武器贸易站未营业'};
   const lot=World.marketOffers(s,shop).find(a=>a.k===row.item.k);
   if(!lot||day!==s.day||lot.price!==row.lot?.price||lot.quality!==row.lot.quality||
      lot.n!==row.lot.n)return {error:'今日货架已更新，请重新选择'};
   if(!lot.left)return {error:'今日已售罄'};
   if(lot.left!==row.lot.left)return {error:'库存已变化，请重新选择'};
   if(s.coins<lot.price)return {error:'金币不足'};
   // A temporary grid lets the same direct-to-slot rules apply even when
   // the player has no empty rectangle large enough to carry the purchase.
   const stock=I.insert(I.empty('box'),{[lot.k]:lot.n},lot.accessory??lot.quality);
   if(stock.error)return stock;
   return {grid:stock.pack,item:stock.pack.items[0],shop,lot}
 }
 function equip(pack,grid,item,slot){
   const {k,id,n}=item,def=I.spec[k];
   if(def.group==='weapon'){
     if(!['main','off','sling'].includes(slot))return {error:'请选择武器位'};
     return grid?I.mountFrom(pack,grid,id,slot):I.mountWeapon(pack,id,slot)
   }
   if(def.packType){
     const result=grid?I.swapBag(pack,I.bagGrid(def.packType)):I.swapBag(pack,null,id);
     if(result.outgoing)return {error:'请先留出收纳旧背包的空间'};
     if(grid&&result.pack){result.rest=I.copy(grid);I.take(result.rest,k,1,id)}
     return result
   }
   if(def.slot)slot=def.slot;
   else if(def.group==='accessory'){
     slot??=I.accessorySlot(pack,k);
     if(!I.accessorySlots.includes(slot))return {error:'请选择要更换的饰品位'}
   }else return {error:'这件物品只能装入背包'};
   if(!grid)return I.wear(pack,slot,id);
   if(pack.gear[slot]||pack.accessories?.[slot]){
     const old=I.wear(pack,slot);
     if(old.error||old.drop)return {error:old.error||'请先留出收纳旧装备的空间'};
     pack=old.pack
   }
   return I.transfer(grid,pack,{action:'wear',id,k,n,slot})
 }
 function plan(s,row,action,n,slot){
   const stale={error:'物品或数量已变化，请重新选择'};
   if(!eligible(row?.item)||!Number.isSafeInteger(n)||n<1)return stale;
   let {source,item,store}=row,grid,order;
   if(source==='market'){
     order=purchase(s,row);
     if(order.error)return order;
     grid=order.grid;item=order.item;
     if(n!==order.lot.n||item.n!==n)return stale
   }else if(source==='store'){
     if(!World.warehouses(s).includes(store)||!store.grid.items.includes(item))return stale;
     grid=store.grid
   }else if(source!=='pack'||!s.pack.items.includes(item))return stale;
   const {id,k}=item,op={id,k,n,quick:true};
   if(n>item.n)return stale;
   if(action==='deposit'&&!grid){
     const stores=World.warehouses(s);
     for(const target of stores){
       const put=I.transfer(s.pack,target.grid,op);
       if(put.n===n)return {pack:put.rest,rest:put.pack,store:target,n}
     }
     return {error:stores.length?'仓库空间不足':'请先建造仓库'}
   }
   const bind=action==='bind'&&shortcut(s,k);
   if(action==='bind'&&!bind)return {error:'没有可用的出征格'};
   let result;
   if(action==='equip'&&n===item.n)result=equip(s.pack,grid,item,slot);
   else if(bind&&!grid)result={pack:s.pack,id};
   else if((action==='carry'||bind)&&grid)result=I.transfer(grid,s.pack,op);
   else return stale;
   if(result.error)return result;
   if(result.n!=null&&result.n!==n)return {error:'空间或负重不足，请减少数量'};
   return {...result,n,bind,store:source==='store'?store:null,shop:order?.shop,lot:order?.lot}
 }
 return {groups,catalog,plan,shortcut}
})();
