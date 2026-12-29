'use strict';
// Tests of other systems can provision a building without spending the
// materials under test. Deposits and withdrawals use the real container.
function building(s){
  let o=s.objects.find(o=>o.kind==='warehouse');
  if(!o){
    o={kind:'warehouse',x:-7,z:0,y:0,built:true,grid:{type:'box',warehouse:true,next:1,items:[],gear:{}}};
    s.objects.push(o)
  }
  return o
}
function seed(s,goods={}){
  const o=building(s),result=Inventory.insert(o.grid,goods);
  if(!result.pack)throw Error(result.error);
  o.grid=result.pack;return o
}
function count(s,k){return building(s).grid.items.reduce((n,i)=>n+(i.k===k?i.n:0),0)}
function open(g){
  const o=building(g.own);
  Object.assign(g.p,{x:o.x,z:o.z+1,y:o.y});
  g.interact(o);
  if(!g.container?.warehouse)throw Error('Failed to open warehouse');
  return o
}
function move(g,{id,k,one,n,manual,x,y,rot,pocket}){
  const actor={...g.p},menu=g.menu,previous=g.container;
  g.menu=()=>{};
  try{
    const o=open(g),put=id!=null;
    const item=put?g.pack().items.find(i=>i.id===id):o.grid.items.find(i=>i.k===k);
    if(!item)return;
    const {key,rev}=g.container;
    return g.takeLoot({key,rev,from:put?-1:0,to:put?0:-1,id:item.id,k:item.k,n:one?1:n??item.n,quick:!manual,x,y,rot,pocket})
  }finally{Object.assign(g.p,actor);g.menu=menu;g.container=previous}
}
function unload(g){
  for(const i of [...g.pack().items])if(['wood','stone','block','iron','ironOre','seed','spore','herb','turnip','appleFruit','appleSeed','scrap','wire','lacquer'].includes(i.k))move(g,i);
  return true
}
module.exports={building,seed,count,open,move,unload};
