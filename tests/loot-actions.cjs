// Perform a series of explicit item placements for the longer route tests.
// Choose a matching stack or an empty rectangle using the same preview as the UI.
const assert=require('node:assert/strict');
module.exports=function placeContents(g,I,flush=()=>{}){
  const {w,h}=I.packs[g.pack().type];
  for(const k of Object.keys(g.container.goods)){
    while(g.container?.goods[k]){
      const {goods,key,rev}=g.container;
      const item=g.container.grid.items.find(i=>i.k===k),{n,id}=item;
      const positions=g.pack().items.filter(i=>i.k===k).map(({x,y,pocket})=>({x,y,pocket}));
      for(let y=0;y<h;y++)for(let x=0;x<w;x++)positions.push({x,y});
      for(let x=0;x<I.pocket.w;x++)positions.push({x,y:0,pocket:true});
      const op=positions.map(pos=>({...pos,key,rev,k,id,n,rot:false})).find(o=>I.receive(g.pack(),o,I.itemSource(item)).pack);
      assert(op,'No slot for '+k);
      g.takeLoot(op);flush();
      assert((g.container?.goods[k]||0)<goods[k],'Transfer was not committed: '+k)
    }
  }
};

// Route tests differ in how they move the player and which VM owns the bag.
module.exports.collectTarget=function collectTarget(g,o,moveToGift,place){
  assert.equal(g.find(),o,'unexpected target '+o.kind);
  g.interact();
  if(o.giftText){
    assert.equal(g.talk,o);
    g.endTalk(true);
    for(const d of g.run.drops.filter(d=>d.gift)){
      if(!g.run.drops.includes(d))continue;
      moveToGift(d);assert(g.useNearby());
      if(g.container?.nearby)place()
    }
  }
  if(o.sourceId&&g.container?.key===o.sourceId)place();
  return o
};
