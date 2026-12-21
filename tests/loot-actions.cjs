// Perform a series of explicit item placements for the longer route tests.
// Choose a matching stack or an empty rectangle using the same preview as the UI.
const assert=require('node:assert/strict');
module.exports=function placeContents(g,I,flush=()=>{}){
  const {w,h}=I.packs[g.pack().type];
  for(const k of Object.keys(g.container.goods)){
    while(g.container.goods[k]){
      const {goods,key,rev}=g.container;
      const {n,id}=g.container.grid.items.find(i=>i.k===k);
      const positions=g.pack().items.filter(i=>i.k===k).map(({x,y,pocket})=>({x,y,pocket}));
      for(let y=0;y<h;y++)for(let x=0;x<w;x++)positions.push({x,y});
      for(let x=0;x<I.pocket.w;x++)positions.push({x,y:0,pocket:true});
      const op=positions.map(pos=>({...pos,key,rev,k,id,n,rot:false})).find(o=>I.receive(g.pack(),o).pack);
      assert(op,'No slot for '+k);
      g.takeLoot(op);flush();
      assert((g.container.goods[k]||0)<goods[k],'Transfer was not committed: '+k)
    }
  }
};
