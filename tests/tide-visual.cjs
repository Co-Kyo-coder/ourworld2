'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {motion}=require('./canvas-fixture.cjs')({
  putImageData(image){this.canvas.image=image},
  createRadialGradient(){return {stops:[],addColorStop(offset,value){this.stops.push(value)}}}
});

test('the storm obscures distant terrain, preserves close combat and clears from a cached frame',()=>{
  const width=454,height=230,ox=227,oy=115;
  const heights=new Int16Array(width*height).fill(-128);
  const ground={canvas:{width,height},ox,oy,mask:{heights}};
  const layer=Atmosphere.create(),p={x:0,z:0};
  function sample(tide){
    layer.begin(ground,{home:true},1,tide);
    let image;
    layer.draw({save(){},restore(){},drawImage(c){image=Buffer.from(c.image.data)}},ox,oy,p,1,1);
    return x=>{
      const [u,v]=Iso.project(x,0,0),i=((oy+Math.round(v))*width+ox+Math.round(u))*4;
      return image.subarray(i,i+4)
    }
  }
  const normal=sample(0),half=sample(.5),full=sample(1);
  assert.equal(full(1)[3],0);
  assert(full(2)[3]<24);
  assert(normal(5)[3]<half(5)[3]&&half(5)[3]<full(5)[3]);
  assert(full(8)[3]>220&&full(8)[2]>full(8)[0]*2&&full(8)[0]<normal(8)[0]);
  assert.deepEqual(sample(0)(5),normal(5),'the old blue fog cannot linger after the storm')
});

function scene(){
  const canvas=document.createElement('canvas'),g=Game.create(canvas);
  const ctx=canvas.getContext('2d'),stops=[],rain=[],flashes=[];
  ctx.fillRect=function(x,y,w,h){
    if(this.fillStyle?.stops)stops.push(...this.fillStyle.stops);
    if(this.fillStyle==='#ecf7ff')flashes.push({rect:[x,y,w,h],alpha:this.globalAlpha});
    if(this.fillStyle==='#091f67')rain.push([x,y,this.globalAlpha])
  };
  function frame(){
    flashes.length=stops.length=rain.length=0;g.view.draw(g,1/60);
    return g.view.screen(g.p.x,g.p.z,g.p.y)
  }
  return {g,frame,stops,rain,flashes,canvas}
}
function time(g,minute){
  g.s.day=1+Math.floor(minute/1440);g.s.minute=minute%1440;
  return World.weather(g.s,g.w.map)
}
function onset(g){
  for(let minute=0;minute<1440*4;minute++)if(time(g,minute).kind==='highTide')return minute;
  assert.fail('expected a tide on this island')
}
test('a warning colours and shakes the world without steering a shot or overriding motion options',()=>{
  const {g,frame,stops}=scene();
  g.start({...require('../maps/01-snowpost.json'),enemies:[]});
  const start=onset(g);
  const cursor={clientX:385,clientY:160};
  const aim=()=>[g.view.pointer(cursor).aim,g.view.look(cursor,g.p)];
  time(g,start-31);
  const rest=frame(),direction=aim();
  assert(!stops.includes('#260d5edb'));
  assert.equal(time(g,start-28.6).kind,'tideWarning');
  assert.notDeepEqual(frame(),rest);
  assert(stops.includes('#260d5edb'));
  assert.deepEqual(aim(),direction);
  g.own.shake=0;assert.deepEqual(frame(),rest);
  g.own.shake=100;motion.matches=true;
  try{assert.deepEqual(frame(),rest);assert(stops.includes('#260d5edb'))}
  finally{motion.matches=false}
});

test('active tide shivers frequently within one pixel, preserving aim and respecting both visual settings',()=>{
  const {g,frame,flashes,canvas}=scene();
  g.start({...require('../maps/01-snowpost.json'),enemies:[]});
  g.own.dynamicLighting=false;
  const start=onset(g),cursor={clientX:385,clientY:160};
  const aim=()=>[g.view.pointer(cursor).aim,g.view.look(cursor,g.p)];
  time(g,start);const rest=frame(),direction=aim();
  for(let n=3;n<=5;n++){
    let moved=0;
    for(let i=0;i<12;i++){
      time(g,start+2*(n*1.8+i*.15));
      const delta=frame().map((v,k)=>Math.abs(v-rest[k]));
      assert(Math.max(...delta)<=1);
      if(delta.some(Boolean))moved++;
      assert.deepEqual(aim(),direction)
    }
    assert(moved>=2&&moved<12)
  }
  let sky;
  for(let i=0;i<240;i++){
    sky=time(g,start+i*.1);
    if(sky.lightning?.age>.06)break
  }
  assert(sky.lightning);
  g.own.shake=0;assert.deepEqual(frame(),rest);
  assert.equal(flashes.length,1);
  assert.deepEqual(flashes[0].rect,[0,0,canvas.width,canvas.height]);
  assert(flashes[0].alpha>.6&&flashes[0].alpha<1);
  g.own.reduceFlash=true;frame();assert.equal(flashes.length,0);
  g.own.reduceFlash=false;g.own.shake=100;motion.matches=true;
  try{assert.deepEqual(frame(),rest);assert.equal(flashes.length,0)}
  finally{motion.matches=false}
  const atFlash=(g.s.day-1)*1440+g.s.minute-2*sky.lightning.age;
  time(g,atFlash+.44);frame();
  assert(flashes[0].alpha>0&&flashes[0].alpha<.4);
  time(g,atFlash+2*sky.lightning.delay);frame();
  assert.equal(flashes.length,0)
});

test('home has no warning tint or blue rain, while the expedition has both weather and shelter',t=>{
  const {g,frame,rain,stops}=scene();
  const draw=Machines.draw,seen=[];
  t.mock.method(Machines,'draw',(ctx,e,...args)=>{
    if(e.kind==='tideRay')seen.push(ctx.globalAlpha);
    return draw(ctx,e,...args)
  });
  g.own.dynamicLighting=false;
  time(g,1248);frame();
  assert(!stops.includes('#260d5edb'));
  time(g,1300);frame();
  assert.equal(rain.length,0);
  assert.equal(seen.length,0);
  g.start({...require('../maps/01-snowpost.json'),enemies:[]});
  time(g,onset(g)+8);
  frame();
  const drops=rain.slice();assert(drops.length>150);
  g.t+=.15;frame();assert.notDeepEqual(rain,drops);
  motion.matches=true;
  try{
    frame();const steady=rain.slice();
    g.t+=.33;frame();assert.deepEqual(rain,steady)
  }finally{motion.matches=false}
  const e={kind:'tideRay',id:17,x:g.p.x+1,z:g.p.z,y:g.p.y,
    dx:-1,dz:0,hp:20,maxHp:20,opacity:.61};
  g.run.c.enemies.push(e);frame();assert.equal(seen.at(-1),.61);
  g.changeFloor(true);frame();
  assert.equal(rain.length,0)
});

test('the preview switches stages, runs real waves and keeps each creature’s trophies after retreat',()=>{
  const maps=require('./routes-fixture.cjs'),{tab}=require('./coop-fixture.cjs');
  const html=require('node:fs').readFileSync(require.resolve('../tools/tide-preview.html'),'utf8');
  const script=new (require('node:vm').Script)(html.slice(html.lastIndexOf('<script>')+8,html.lastIndexOf('</script>'))
    .replace('/*MAIN*/','window.preview=Game.create()'));
  const trophies={
    tideRay:{pelt:1,fang:1},tideBell:{magicCrystal:1},tideMaw:{carapace:2},
    tideHound:{pelt:2,fang:2},tideBloom:{herb:2,magicCrystal:1},tideGiant:{carapace:3,fang:2}
  };
  const location={protocol:'file:',hash:'',reload(){this.reloaded=true}};
  for(const route of ['snowpost','whitebay']){
    const {ctx}=tab(new Map(),{maps,seed:734});
    const picker={},buttons=Array.from({length:3},()=>({blur(){},setAttribute(k,v){this[k]=v}}));
    ctx.document={getElementById:id=>id==='tideMap'?picker:{append(){},querySelectorAll:()=>buttons}};
    ctx.location=location;ctx.setInterval=fn=>ctx.refresh=fn;
    script.runInContext(ctx);
    const g=ctx.preview;
    assert.equal(g.w.map.id,route);assert.equal(picker.value,route);
    assert(g.godMode&&!g.w.solid(g.p.x,g.p.z)&&!g.w.sheltered(g.p.x,g.p.z));
    function step(index,frames){
      for(let i=0;i<frames;i++)g.tick(.05,{});
      ctx.refresh();
      assert.equal(buttons.findIndex(b=>b['aria-pressed']==='true'),index)
    }
    step(0,1);assert.equal(ctx.Phone.ringing(g.own).topic,'tide');
    buttons[1].onclick();step(1,68);
    const enemies=g.run.c.enemies.filter(e=>e.fromTide);
    assert.equal(enemies.length,5);
    const kinds=route==='snowpost'?['tideRay','tideBell','tideMaw']:['tideHound','tideBloom','tideGiant','tideRay','tideBell'];
    assert.deepEqual(new Set(enemies.map(e=>e.kind)),new Set(kinds));
    for(const e of enemies)Object.assign(e,{hp:1,poisonTicks:1,poisonNext:.01});
    step(1,3);buttons[2].onclick();step(2,1);
    for(const kind of kinds){
      const d=g.run.drops.find(d=>d.corpse?.kind===kind);
      assert.equal(d.name,Combat.types[kind].name+'遗骸');
      for(const [item,n] of Object.entries(trophies[kind])){
        assert.equal(d.loot[item],n);
        assert(World.expeditionLoot.has(item)&&World.sell[item]>0);
        assert(Inventory.spec[item].description.includes(Combat.types[kind].name))
      }
    }
    buttons[0].onclick();step(0,4);
    assert.equal(ctx.Phone.ringing(g.own).topic,'tide');
    if(route==='snowpost'){
      picker.value='whitebay';picker.onchange();assert(location.reloaded);
      assert.equal(location.hash,'#whitebay')
    }
  }
});
