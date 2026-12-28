'use strict';
const assert=require('node:assert/strict');
const {motion}=require('./canvas-fixture.cjs')({
  putImageData(image){this.canvas.image=image}
});
const g=Game.create(document.createElement('canvas')),s=g.s;
const width=680,height=430,base=Ground.bake(g.w,s,10,null,false);
g.p.x=0;g.p.z=8;g.p.y=0;

// Read the upload before mist and foam obscure it. Check every visible
// fragment against both the picker and the water plane after projection.
function frame(minute,ground=base,fog=1,pan=0,shoreZ=9){
  s.minute=minute;
  const [x,y]=Iso.project(0,shoreZ),ox=Math.round(width/2-x)+pan,oy=Math.round(height/2-y);
  ground.update(ox,oy,width,height,null,g.p,g.sight());
  const ink=new Map();
  const target={save(){},restore(){},drawImage(canvas,l,a,w,h,left,top){
    const {data}=canvas.image;
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const shade=data[4*((a+j)*canvas.width+l+i)+3]*this.globalAlpha;
      if(!shade)continue;
      const u=left+i-ox,v=top+j-oy;
      assert(!ground.at(u,v),'shadow painted a solid tile');
      assert(ground.seaCoverage(u,v)>0,'shadow painted dry ground');
      ink.set(u+v*4096,shade)
    }
  }};
  Reefs.shadows(target,s,ground,ox,oy,width,height,fog);
  return ink
}
const day=frame(960);
assert(day.size>1200);
assert.equal(frame(960,base,.28).size,0);
const faint=frame(960,base,.6);
assert.equal(day.size,faint.size);
for(const [key,shade] of day)assert(faint.get(key)<shade);
assert.deepEqual(frame(960,base,1,8),day,'panning moved the silhouette');
assert.notDeepEqual(frame(962),day);
assert.deepEqual(frame(960),day,'the same island clock must give the same passage');
assert(frame(1111).size>800);
assert(frame(1258).size>800);

const built={...s,edits:{...s.edits}};
for(let x=-2;x<=2;x++)for(let z=9;z<=11;z++)built.edits[World.key(x,z)]=[-2,-1,0,1];
const rebuilt=Ground.bake(World.home(built),built,10,null,false);
const cropped=frame(960,rebuilt);
assert(cropped.size>0&&cropped.size<day.size-500,'new land should cover the passing shadow');
for(const step of [.37,1,1.5,1.13]){
  Iso.rotate(step);
  assert(frame(960,rebuilt).size>500)
}
const oldLevel=s.level;
for(const level of [3,World.islandLevels.length-1]){
  s.level=level;
  const outer=Ground.bake(World.home(s),s,10,null,false);
  // The new southern coast is well outside the original pier viewport.
  const shoreZ=level===3?9:World.coastRadii(level).z;
  assert(frame(960,outer,1,0,shoreZ).size>1000)
}
s.level=oldLevel;

let calls=0;
const actual=Reefs.shadows;
Reefs.shadows=(...args)=>{calls++;actual(...args)};
const view=minute=>{g.s.minute=minute;g.view.draw(g,1/60)};
view(480);assert.equal(calls,0);
view(960);assert.equal(calls,1);
motion.matches=true;
view(960);assert.equal(calls,1);
motion.matches=false;
g.own.dynamicLighting=false;
view(960);assert.equal(calls,2);
g.start({...require('../maps/01-snowpost.json'),enemies:[]});
const weather=World.weather;
World.weather=(...args)=>({...weather(...args),fog:1});
view(960);assert.equal(calls,2,'expedition waters must stay clear of home shadows');
console.log('Fog shadows follow island time, edited shores, camera and motion preferences.');

// An open stall against the sky used to inherit the fog behind its clerk.
// Compare the actual visible pixels after counter clipping with the fog pass.
World.weather=weather;
Reefs.shadows=actual;
const market=Game.create(document.createElement('canvas'));
const station={kind:'market',built:true,x:-2,z:1,y:0};
market.s.objects=[station];
market.s.friends.push({id:World.herbalist,job:'trade'});
World.markets(market.s);
market.changed(true);
market.s.minute=960;
let fog;
const create=Atmosphere.create;
Atmosphere.create=()=>{
  const layer=create();
  return {...layer,draw(ctx,...args){
    layer.draw({save(){},restore(){},drawImage(canvas,x,y){
      const {data,width}=canvas.image;
      fog=(u,v)=>data[((v-y)*width+u-x)*4+3]
    }},...args)
  }}
};
const clerk=[],product=[];
function capture(draw,points,match){
  return (ctx,model,x,y,opt)=>{
    if(!match(model,opt))return draw(ctx,model,x,y,opt);
    return draw(ctx,model,x,y,{...opt,occlude(ink,depth,size,cx,cy,...rest){
      opt.occlude?.(ink,depth,size,cx,cy,...rest);
      for(let i=0;i<ink.length;i++)if(ink[i])
        points.push([Math.round(x)-cx+i%size,Math.round(y)-cy+Math.floor(i/size)])
    }})
  }
}
Skins.draw=capture(Skins.draw,clerk,(_,opt)=>opt.measure==='full');
ItemModels.draw=capture(ItemModels.draw,product,k=>k==='sword');
for(const [w,h] of [[829,805],[1280,780]])for(const item of [null,'sword']){
  global.innerWidth=w;global.innerHeight=h;
  // From the right the displayed blade extends beyond its backing board.
  Object.assign(market.p,{x:item?-1:-2,z:item?2.5:2.3,y:0});
  market.counter={station,clerk:World.trader(market.s,station),item};
  clerk.length=product.length=0;fog=null;
  market.view.draw(market,.8);
  assert(fog(3,3)>100,'background fog is still visible');
  assert(clerk.length>100&&clerk.every(([x,y])=>fog(x,y)<40),'fog cuts through the clerk');
  if(item)assert(product.length>10&&product.every(([x,y])=>fog(x,y)<40),'fog cuts through the display');
  market.counter=null;
  market.view.draw(market,.6)
}
console.log('Market close-ups preserve the clerk and merchandise against distant fog.');
