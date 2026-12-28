'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
require('./game-fixture.cjs').install();
require('../src/buildings.js');
require('../src/lighting.js');
require('../src/ground.js');
require('../src/minimap.js');

function island(objects=[],edits={}){
  const g=Game.create(undefined,{vision:true});
  Object.assign(g.s,{objects,edits,plots:{}});
  g.changed(true);
  return g
}

test('moonlight outside and indoor darkness are independent for each player',()=>{
  const g=Game.create();
  g.s.minute=0;
  g.s.edits['1,1']=[0,1,2];g.changed(true);
  assert(g.sight().at(3,1)>0&&g.sight().at(3,1)<1);
  assert(g.sight().outdoors);
  g.start(require('../maps/01-snowpost.json'));
  const door=g.w.objects.find(o=>o.kind==='door');
  assert(g.w.solid(door.x,door.z));
  assert(g.sight().visible({x:door.x,z:door.z-4}));
  assert(!g.run.found);
  const hut=g.w.objects.find(o=>o.kind==='station');
  const visitor=g.actor(hut.x,hut.z+4);
  Object.assign(g.p,{x:hut.x,z:hut.z,y:hut.y});
  assert(!g.sight().full);
  assert(g.sight(visitor).outdoors&&g.sight(visitor).sun<1);
  assert.equal(g.sight().at(hut.x-5,hut.z),0);
  assert(g.sight().at(hut.x,hut.z)>g.sight().at(hut.x+2,hut.z+2));
  assert(g.sight().at(hut.x,hut.z+4)>0,'view through the doorway');
  g.p.z+=4;
  assert(g.sight().outdoors);
  g.changeFloor(true);
  assert(!g.sight().full);
  assert.equal(g.sight().at(30,7),0);
  assert(g.w.solid(30,14));
  const eye=Combat.frostEye(g.run.c);
  assert(!g.sight().visible(eye));
  Object.assign(g.p,eye.anchor);
  const archive=g.sight();
  assert(archive.at(30,6)>0,'open aisle in the archive');
  assert.equal(archive.at(23,3),0,'pressure tanks obscure the corner');
  g.changeFloor(false);
  assert(g.sight().outdoors);
});

test('arena cover blocks sight, movement and incoming bolts but leaves lit escape lanes',()=>{
  const routes=require('./routes-fixture.cjs');
  for(const [id,count,x0,z0,x1,z1] of [
    ['snowpost',4,23,3,37,13],['tideport',8,22,3,46,21],['goldrealm',6,95,78,129,106]
  ]){
    const g=Game.create(),map=routes.find(m=>m.id===id);
    require('./route-research.cjs')(g,map);
    g.start(map);if(map.basement)g.changeFloor(true);
    const {p,w}=g,boss=Combat.frostEye(g.run.c),posts=w.objects.filter(o=>o.cover);
    assert.equal(posts.length,count);
    assert(w.solid(boss.x,boss.z)===false);
    // A corner hidden by a cabinet must still be lit when the player rounds it.
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
      if(w.solid(x,z))continue;
      Object.assign(p,{x,z,y:w.heightAt(x,z)});
      assert(g.sight().visible(p),id+' unlit arena tile '+[x,z])
    }
    for(const o of posts){
      const {x,y,z}=o;
      assert(w.near(x,z,2).includes(o));
      Object.assign(p,{x,y,z:z-1});
      assert(g.sight().visible(o));
      assert(!g.sight().visible({x,z:z+1}));
      assert.equal(w.footing(p,x,z),null);
      assert(!Combat.royalReach(p,{x,z:z+1},w.solid));
      const c=Combat.create({...w.map,enemies:[]}),hp=p.hp;
      p.inv=0;
      c.shots.push({kind:'zap',x,z:z+1,dx:0,dz:-1,speed:12,range:5,travel:0,damage:10});
      const env={player:p,solid:w.solid,weapon:'unarmed',bag:{},sound(){},notify(){},drop(){}};
      for(let i=0;i<12;i++)Combat.step(c,1/60,env);
      assert.equal(p.hp,hp);
      assert.equal(c.shots.length,0);
      assert(c.fx.some(f=>f.type==='spark'&&f.z>z+.49&&f.z<z+.65));
      assert([-1,1].some(dx=>[-1,0,1].every(dz=>!w.solid(x+dx,z+dz))),id+' no way around cover')
    }
  }
});

test('daylight, rain, fog and snow follow the saved game clock',()=>{
  const g=Game.create(),s=g.s;
  assert(g.sight().full);
  const crop=Object.values(s.plots)[0];
  Object.assign(crop,{plant:'turnip',age:0,water:false});
  s.minute=539;g.tick(.1,{});assert(!crop.water);
  s.minute=540;g.tick(.1,{});assert(!crop.water);
  s.minute=552;g.tick(.1,{});assert(crop.water&&crop.age>0);
  s.minute=564;
  assert.equal(World.weather(s),World.climates.rain);
  assert.equal(World.weather(s,require('../maps/01-snowpost.json')),World.climates.snow);
  assert(g.sight().sun<1);
  s.minute=420;assert.equal(World.weather(s,require('../maps/02-tideport.json')),World.climates.fog);
  assert.equal(World.weather(s,'lab').visibility,1);
  s.minute=1439.99;g.tick(.02,{});assert.equal(s.day,2);assert(s.minute<1);
  assert(g.sight().sun>0&&g.sight().sun<.6);
  const lamp=s.objects.find(o=>o.kind==='lamp');
  assert.equal(g.sight().light(lamp),1)
});

test('each map has an independent forecast and transition clock, stable across voyages and midnight',()=>{
  const snow=require('../maps/01-snowpost.json'),port=require('../maps/02-tideport.json');
  const at=(minute,map,day=1)=>World.weather({minute,day},map);
  assert.equal(at(420),World.climates.clear);
  assert.equal(at(420,snow),World.climates.snow);
  assert.equal(at(420,port),World.climates.fog);
  for(const [map,start,key,day] of [[undefined,900,'rain',1],[port,601,'rain',1],[snow,737,'snow',5]]){
    const before=at(start,map,day),half=at(start+12,map,day),after=at(start+24,map,day);
    assert.equal(half[key],.5);assert.equal(half.fog,.5);
    for(const k of ['visibility','light'])assert.equal(half[k],(before[k]+after[k])/2);
    assert.equal(at(0,map,3).light,at(1439,map,2).light);
    if(map)for(const seed of [0,234])assert.deepEqual(at(start+12,World.voyage(map,seed),day),half)
  }
  assert.equal(at(1439,snow).snow,.5);
  assert(at(0,snow,2).snow<.5);
  assert.equal(at(11,snow,2),World.climates.clear);
  const other={id:'anotherport',theme:port.theme};
  assert(Array.from({length:24},(_,i)=>i*60).some(t=>at(t,other).name!==at(t,port).name));
  assert.equal(at(732,port.basement),World.climates.lab)
});

test('each surface weather lasts four to eight hours, including across day boundaries',()=>{
  const calendars=new Set();
  for(const map of [undefined,...require('./routes-fixture.cjs')]){
    const lengths=new Set(),types=new Set();
    const changes=[];
    let last,start;
    for(let t=0;t<1440*30;t++){
      const sky=World.weather({day:1+Math.floor(t/1440),minute:t%1440},map);
      if(!map)assert(!sky.tideId&&!sky.tide&&sky.kind!=='tideWarning'&&sky.name!=='退潮');
      // The warning occupies the final 30 game minutes of the outgoing
      // front, rather than starting a new weather interval.
      if(sky.kind==='tideWarning')continue;
      if(sky.kind===last)continue;
      changes.push(t);
      if(start!=null){
        assert(t-start>=240&&t-start<=480);
        lengths.add(t-start)
      }
      if(t)start=t;
      types.add(sky.kind);last=sky.kind
    }
    assert(lengths.size>10);
    assert(!calendars.has(changes.join()),'duplicate weather calendar '+map?.id);
    calendars.add(changes.join());
    const expected=new Set(['clear','fog',map?.theme==='snow'?'snow':'rain']);
    if(map)expected.add('highTide');
    assert.deepEqual(types,expected)
  }
});

test('only home rain waters crops while the player is at sea',()=>{
  const g=Game.create(),crop=Object.values(g.s.plots)[0];
  Object.assign(crop,{plant:'turnip',age:0,water:false});
  g.start(require('../maps/02-tideport.json'));
  g.s.day=2;g.s.minute=730;g.tick(.1,{});
  assert.equal(World.weather(g.s,g.w.map),World.climates.rain);
  assert(!crop.water);
  g.s.minute=1270;g.tick(.1,{});
  assert.equal(World.weather(g.s,g.w.map),World.climates.clear);
  assert.equal(World.weather(g.s),World.climates.rain);
  assert(crop.water)
});

test('closing and reopening a roofless block ring switches sight for each viewer',()=>{
  const g=Game.create(),edits={};
  for(let x=-2;x<=2;x++)for(let z=-1;z<=3;z++){
    if(Math.abs(x)===2||Math.abs(z-1)===2)edits[World.key(x,z)]=[0,1,2]
  }
  edits['0,3']=[0];
  Object.assign(g.s,{objects:[],edits,plots:{}});
  g.changed(true);
  assert(g.sight().full);
  g.select('block');
  g.beginWork({x:0,z:3,y:0});
  g.tick(.4,{});
  assert.equal(g.sight().sun,1/3);
  assert.equal(g.sight().at(3,1),0,'high walls block sight');
  assert(g.sight().at(0,4)>0,'the low section is transparent');
  assert(g.sight(g.actor(3,1)).full);
  Object.assign(g.p,{z:3,y:1});
  assert(g.sight().full,'standing on the rim');
  Object.assign(g.p,{z:1,y:0});
  g.s.minute=0;
  assert.equal(g.sight().at(0,1),0);
  g.s.minute=480;
  g.select('pick');
  g.beginWork({x:0,z:3,y:1});
  g.tick(1.08,{holdWork:true});
  assert(g.sight().full);
});

test('fences and low blocks can share a boundary, including during co-op carry previews',()=>{
  const g=Game.create();
  const objects=[[0,0],[0,2],[-1,1],[1,1]].map(([x,z])=>({kind:'fence',x,z,built:true}));
  Object.assign(g.s,{objects,edits:{},minute:0});
  g.changed(true);
  assert.equal(g.sight().at(0,1),0,'touching corners close the ring');
  g.carry={...objects[0]};
  assert(g.sight().outdoors);
  g.carry=null;
  assert(!g.sight().outdoors);
  objects.pop();
  g.s.edits['1,1']=[0,1];
  objects.push({kind:'lamp',x:0,z:1});
  g.changed(true);
  assert(!g.sight().full);
  assert.equal(g.sight().at(0,1),1,'lamp lights the enclosure');
  g.guest=true;
  g.remoteHand={held:{kind:'block',x:1,z:1,y:1}};
  assert(g.sight().outdoors);
  g.remoteHand=null;
  assert(!g.sight().outdoors);
  assert(Vision.create(g,false)().full);
});

test('natural banks enclose a room at eye height, independently for each viewer',()=>{
  const g=Game.create();
  Object.assign(g.s,{minute:480,objects:[],edits:{'0,1':[-5,-4,-3,-2,-1]}});
  g.changed(true);g.p.y=-1;
  assert(g.sight().outdoors);
  const outside=g.actor(2,1);
  g.s.edits['0,1'].pop();g.changed(true);g.p.y=-2;
  assert.equal(g.sight().sun,1/3);
  assert(!g.sight().outdoors);
  assert.equal(g.sight().at(2,1),0);
  assert(g.sight(outside).outdoors);
  g.s.minute=0;
  assert.equal(g.sight().at(0,1),0);
  Object.assign(g.p,{x:2,y:0});
  assert(g.sight().outdoors)
});

test('a one-block step is transparent, a two-block wall hides the far side from each viewer',()=>{
  const g=island([],{'1,1':[0,1]});
  assert.equal(g.sight().at(3,1),1);
  g.s.edits['1,1'].push(2);
  g.changed(true);
  const peer=g.actor(3,1);
  assert.equal(g.sight().at(1,1),1);
  assert.equal(g.sight().at(3,1),0);
  assert.equal(g.sight(peer).at(0,1),0);
  assert.equal(g.sight(peer).at(2,1),1);
  assert.equal(g.sight().at(2,1),0);
  g.p.y=1;
  assert.equal(g.sight().at(3,1),1);
  g.p.y=0;
  g.carry={x:1,z:1,y:2,kind:'block'};
  assert.equal(g.sight().at(3,1),1);
  g.carry=null;
  assert.equal(g.sight().at(3,1),0);
  g.p.z=2.4;
  assert.equal(g.sight().at(3,1),1);
});

test('no diagonal leaks at touching corners, no collecting or clicking through terrain',()=>{
  const rock={kind:'rock',x:2,z:1,resource:true};
  const g=island([rock],{'1,1':[0,1,2], '0,2':[0,1,2]});
  assert.equal(g.sight().at(2,3),0);
  assert.equal(g.sight().at(1.9,3),0);
  g.select('pick');
  g.beginWork({x:2,z:1,y:0,o:rock});
  assert.equal(g.task,null);
  g.interact(rock);
  assert(g.s.objects.includes(rock));
  g.beginWork({x:1,z:1,y:2});
  g.tick(1.08,{holdWork:true});
  assert.equal(g.sight().at(2,1),1);
  assert.equal(g.sight().at(2,3),1);
});

test('twilight dims to zero, lamps fade with distance, and walls stop light as well as sight',()=>{
  const g=island();
  const light=minute=>{g.s.minute=minute;return g.sight().at(2,1)};
  assert.equal(light(480),1);
  assert(light(1070)>light(1160)&&light(1160)>light(1240));
  assert.equal(light(1260),0);
  assert.equal(light(0),0);
  assert(light(240)<light(310)&&light(310)<light(370));
  const lamp={kind:'lamp',x:0,z:1};
  g.s.objects.push(lamp);
  g.s.minute=0;g.changed(true);
  const lit=g.sight();
  assert.equal(lit.at(0,1),1);
  assert(lit.at(1,1)>lit.at(3,1)&&lit.at(3,1)>lit.at(5,1));
  assert.equal(lit.at(6,1),0);
  g.s.edits['1,1']=[0,1,2];g.changed(true);
  g.p.x=3;
  assert.equal(g.sight().at(2,1),0,'lamp hidden behind a wall');
  g.carry={...lamp};
  assert.equal(g.sight().at(3,1),1,'carried lamp follows the player');
  g.p.x=7;
  assert.equal(g.sight().at(7,1),1);
  assert.equal(g.sight().at(0,1),0);
  g.carry=null;
  assert.equal(g.sight().at(7,1),0);
});

test('the smithy emits light only once ignited, and carrying it moves the light',()=>{
  const smithy={kind:'smithy',x:-2,y:0,z:1,built:true};
  const g=island([smithy]);
  g.s.minute=0;
  assert.equal(g.sight().at(-2,1),0);
  g.s.learned.push('furnace');
  const lit=g.sight();
  assert.equal(lit.at(-2,1),1);
  assert(lit.at(-1,1)>lit.at(0,1)&&lit.at(0,1)>0);
  assert.equal(lit.at(2,1),0);
  assert.equal(g.sight(),lit);
  g.s.edits['-1,1']=[0,1,2];g.changed(true);
  assert.equal(g.sight().at(0,1),0,'a wall blocks light even at close range');
  g.carry={...smithy};
  g.p.x=3;
  assert.equal(g.sight().light(g.p),1);
  assert(g.sight().at(1,1)>0);
  g.carry=null;
  assert.equal(g.sight().light(g.p),0);
  g.s.learned.pop();
  g.p.x=-2;
  assert.equal(g.sight().at(-2,1),0)
});

test('a roofed tunnel admits fading daylight from its shaft but no light through the roof',()=>{
  const edits={'0,1':[-5,-4,-3]};
  for(let x=1;x<=6;x++)edits[x+',1']=[-5,-4,-3,0];
  const g=island([{kind:'lamp',x:5,z:1}],edits);
  g.p.y=-3;
  const sight=g.sight();
  assert(sight.at(0,1)>sight.at(1,1)&&sight.at(1,1)>sight.at(3,1));
  assert(sight.at(3,1)>0);
  assert.equal(sight.at(5,1),0);
  const visitor=g.actor(2,1);
  g.p.x=2;
  assert(!g.sight().inLayer(visitor));
  assert(!g.sight(visitor).inLayer(g.p));
  g.p.x=0;
  g.s.edits['1,1']=[-5,-4,-3,-2,-1,0];g.changed(true);
  assert.equal(g.sight().at(2,1),0);
  g.s.minute=0;
  assert.equal(g.sight().at(0,1),0);
});

test('neither live map marks a hidden enemy, even with a visible exit on the chart',()=>{
  const g=island();
  const map=require('../maps/01-snowpost.json');
  g.start({...map,objects:map.objects.filter(o=>o.kind==='door'),enemies:[]});
  const door=g.w.objects.find(o=>o.kind==='door');
  Combat.spawn(g.run.c,door.x,door.z-4);
  Object.assign(g.p,{x:door.x,z:door.z+2});
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData(){},drawImage(){},save(){},restore(){},transform(){},fillText(){},
    measureText:()=>({width:40}),fillRect(){if(this.fillStyle==='#f44b4e')this.red=true}};
  global.document={createElement:()=>({getContext:()=>ctx})};
  const canvas={width:360,height:300,getContext:()=>ctx};
  for(const large of [true,false]){
    for(const [offset,minute,seen] of [[2,480,false],[-2,480,true],[-2,0,false]]){
      g.p.z=door.z+offset;g.s.minute=minute;ctx.red=false;
      Mini.draw(canvas,g,large);
      assert.equal(ctx.red,seen);
    }
  }
});

test('closed raid doors block a vault until opened, even without rebuilding the world',()=>{
  const g=island();
  g.start(require('../maps/01-snowpost.json'));
  const door=g.w.objects.find(o=>o.kind==='door');
  Object.assign(g.p,{x:door.x,z:door.z+2});
  assert(g.sight().visible(door));
  assert.equal(g.sight().at(door.x,door.z-4),0);
  door.open=true;
  assert.equal(g.sight().at(door.x,door.z-4),1);
  assert.equal(g.sight().at(door.x-2,door.z-2),0);
  door.open=false;
  assert.equal(g.sight().at(door.x,door.z-4),0);
});

test('automatic aiming needs light, while a manually directed shot still works in darkness',()=>{
  for(const [minute,manual] of [[480,false],[0,false],[0,true]]){
    const g=island();
    g.award({bow:1,stoneArrow:1});g.s.weapon='bow';g.s.minute=minute;
    g.start({...require('../maps/01-snowpost.json'),objects:[],enemies:[]});
    const e=Combat.spawn(g.run.c,g.p.x+3,g.p.z);
    Object.assign(g.p,{dx:0,dz:1});
    g.tick(.01,{attack:true,aim:manual?e:null});
    g.tick(.01,{});
    assert.equal(g.run.c.shots[0].dx,minute||manual?1:0);
  }
});

test('a random rescue carries its night light after leaving the spawn point',()=>{
  for(const name of ['01-snowpost','02-tideport']){
    const g=Game.create(undefined,{vision:true,rescueRandom:()=>0});
    g.s.minute=0;g.start(require('../maps/'+name+'.json'));
    const npc=g.w.objects.find(o=>o.kind==='friend'&&!o.keyNpc);
    assert(npc);
    Object.assign(g.p,{x:npc.x,z:npc.z,y:npc.y});
    assert.equal(g.sight().light(npc),1);
    g.interact(npc);
    const ally=g.run.allies[0];assert(ally);
    assert.equal(g.sight().light(ally),1);
    ally.z+=1;g.p.z+=1;assert.equal(g.sight().light(ally),1)
  }
});

test('night lighting reaches the landings and interaction points on both islands and their underground floors',()=>{
  const snow=require('../maps/01-snowpost.json');
  const port=require('../maps/02-tideport.json');
  for(const map of [snow,snow.basement,port,port.basement]){
    const g=island();
    g.s.minute=0;g.start(map);
    assert(g.sight().visible(g.p),map.name+' landing');
    for(const o of g.w.objects){
      if(!['door','stairs','hatch','npc','sign','radio','friend','container','console','exit','lift'].includes(o.kind))continue;
      g.p.x=o.x;g.p.z=o.z+(o.kind==='door'?1:0);
      assert(g.sight().visible(o),map.name+' '+o.kind+' '+[o.x,o.z]);
    }
    if(map.theme==='lab'){
      g.s.minute=720;
      assert.equal(g.sight().sun,0,'daylight must not illuminate the sealed lab');
    }
  }
});

function mockCanvas(){
  global.document={createElement:()=>({getContext(){return {
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    getImageData:(x,y,width,height)=>({width,height,data:this.img.data.slice()}),
    putImageData:img=>this.img=img,canvas:this,clearRect(){},fillRect(){},drawImage(){},
    save(){},restore(){},beginPath(){},rect(){},clip(){},translate(){},transform(){}
  }}})};
  require('../src/nature.js');
  global.ImageData=class{constructor(w,h){this.data=new Uint8ClampedArray(w*h*4)}};
}

test('each exposed block side has uniform sunlight, with no bright wedge or gap at its foot',()=>{
  mockCanvas();
  const g=island([],{'0,0':[0,1,2]}),ground=Ground.bake(g.w,g.s,10),start=Iso.turn;
  let back,brightest=0;
  try{
    for(const turn of [0,.31,1.62,2.8]){
      Iso.rotate(turn-Iso.turn);
      ground.update(64,64,128,128);
      const {width,img}=ground.canvas;
      // Give every texel the same albedo so only the lighting varies.
      img.data.fill(160);
      for(const minute of [360,720,1050,1170]){
        let lit;
        const light=ground.daylight({drawImage(c){lit=c.img.data}},64,64,1,minute,true);
        const sun=Iso.sunAt(minute),faces=new Map();
        for(let j=-50;j<12;j++)for(let i=-18;i<18;i++){
          const cell=ground.at(i,j);
          if(!cell?.face||cell.x||cell.z)continue;
          const {dx,dz}=cell.face,side=dx+2*dz;
          const red=lit[4*(i+ground.ox+(j+ground.oy)*width)];
          if(!faces.has(side))faces.set(side,red);
          assert.equal(red,faces.get(side),'one solid side at '+[turn,minute,dx,dz]);
          if(dx*sun.x+dz*sun.z>=0){
            back??=red;
            assert.equal(red,back,'sky light only on a back face')
          }else brightest=Math.max(brightest,red)
        }
        assert.equal(faces.size,2);
        if(minute===360){
          const sample=z=>{
            const data=new Uint8ClampedArray([160,160,160,255]);
            light.expose(data,1,[0],.5,.5,0,z);
            return data[0]
          };
          assert(sample(.54)<120,'shadow reaches the base of the wall');
          assert(sample(-.64)>=160,'open ground facing the sun')
        }
      }
    }
    assert(back>70&&back<140,'texels remain visible in shade');
    assert(brightest>back+30,'the wall facing the sun receives direct light')
  }finally{Iso.rotate(start-Iso.turn)}
});

test('snow and dirt roads blend across a shared edge without changing the picked blocks',()=>{
  mockCanvas();
  const g=island();
  for(const theme of ['snow','forest']){
    const w=World.raid({theme,w:90,h:32,objects:[],exit:[0,0],
      grid:Array.from({length:32},()=>'.'.repeat(12)+':'.repeat(78))});
    const ground=Ground.bake(w,g.s,10);
    function center(x){
      const [u,v]=Iso.project(x,16);
      ground.update(180-Math.round(u),140-Math.round(v),360,280)
    }
    function red(x,z){
      const [u,v]=Iso.project(x,z);
      const i=Math.floor(u+ground.ox)+Math.floor(v+ground.oy)*ground.canvas.width;
      return ground.canvas.img.data[i*4]
    }
    center(12);
    const average=x=>Array.from({length:72},(_,i)=>red(x,12+i/9)).reduce((a,b)=>a+b)/72;
    const before=average(10),edge=average(11.5),after=average(13);
    assert(Math.abs(before-after)>25,theme+' road must remain legible');
    assert(Math.abs(edge-(before+after)/2)<10,theme+' edge is a mixture of both surfaces');
    assert(Math.abs(average(11.45)-average(11.55))<Math.abs(before-after)*.5);
    for(const x of [11.38,11.62]){
      const tile=ground.at(...Iso.project(x,16));
      assert.equal(tile.x,Math.round(x));
      assert.equal(tile.y,0)
    }
    const original=Buffer.from(ground.canvas.img.data);
    center(76);center(12);
    assert(original.equals(Buffer.from(ground.canvas.img.data)),theme+' repeatable terrain after leaving the area')
  }
});

test('fishing pier boards overlap the quay without moving the picked shoreline',()=>{
  mockCanvas();
  const w=World.raid(require('../maps/02-tideport.json'),false);
  const ground=Ground.bake(w,island().s,10),start=Iso.turn;
  function seam(angle){
    Iso.rotate(angle-Iso.turn);
    const [u,v]=Iso.project(118,195);
    ground.update(200-Math.round(u),160-Math.round(v),400,320);
    const hit=(x,z)=>ground.at(...Iso.project(x,z));
    // Check both the plank ends and the long side by the fishing shop.
    return [true,false].map(end=>{
      const edge=[],inland=[];
      for(let i=0;i<5;i++){
        const shore=end?hit(112,193+i):hit(114+i,192);
        const deck=end?hit(113,193+i):hit(114+i,193);
        assert.equal(shore.kind,'quaypath');assert.equal(deck.kind,'bridge');
        const n=Math.sqrt(shore.tex.length);
        for(let j=0;j<n;j++){
          const sample=k=>shore.tex[end?j*n+k:k*n+j];
          edge.push(sample(n-2));inland.push(sample(2))
        }
      }
      // Timber is warmer than the grey-green paving. The stone side
      // should pick up some boards, without becoming a solid wood strip.
      const warm=p=>(p&255)-(p>>16&255)>62;
      const count=edge.filter(warm).length;
      assert(count>inland.filter(warm).length+edge.length*.1&&count<edge.length*.85);
      return edge
    })
  }
  try{assert.deepEqual(seam(.41),seam(1.74))}finally{Iso.rotate(start-Iso.turn)}
});

test('snow crosses deck and doorstep edges without changing their picking or the crossing',()=>{
  mockCanvas();
  const map=require('../maps/01-snowpost.json'),w=World.raid(map,false);
  const ground=Ground.bake(w,island().s,10),start=Iso.turn;
  const samples=[[88,66,'bridge',1,0],[109,101,'guide',0,1],[91,124,'planks',0,1],[123,183,'bridge',0,-1]];
  function edges(angle){
    Iso.rotate(angle-Iso.turn);
    return samples.map(([x,z,kind,dx,dz])=>{
      const [u,v]=Iso.project(x,z);
      ground.update(160-Math.round(u),160-Math.round(v),320,320);
      const top=ground.at(u,v),bank=ground.at(...Iso.project(x+dx,z+dz));
      assert.equal(top.kind,kind);
      assert(['snow','snowpath'].includes(bank.kind));
      const n=Math.sqrt(top.tex.length);
      const lip=Array.from({length:n},(_,j)=>top.tex[dx?j*n+n-1:dz<0?j:(n-1)*n+j]);
      assert(lip.every(p=>(p&255)<(p>>16&255)),kind+' snow cover');
      if(bank.kind==='snowpath')assert(lip.reduce((s,p)=>s+(p&255),0)/n<210,'packed snow at landing');
      if(kind!=='guide')assert(top.tex.some(p=>(p&255)-(p>>16&255)>30),'exposed boards');
      return lip
    })
  }
  try{assert.deepEqual(edges(.17),edges(1.62))}finally{Iso.rotate(start-Iso.turn)}
  for(const [x,z] of [[146,29],[90,79],[92,88],[197,143]])assert.equal(w.tile(x,z).kind,'snowpath');
  for(const [x,z,u,v] of map.landings)for(let j=z;j<=v;j++)for(let i=x;i<=u;i++){
    assert.equal(w.tile(i,j).kind,'bridge');assert(!w.solid(i,j))
  }
});

test('packed snow has no tyre marks along an authored road centreline',()=>{
  mockCanvas();
  const g=island(),grid=Array.from({length:32},(_,j)=>(Math.abs(j-16)<=2?':':'.').repeat(48));
  function frame(roads){
    const w=World.raid({theme:'snow',w:48,h:32,grid,objects:[],exit:[0,0],roads});
    const ground=Ground.bake(w,g.s,10),[u,v]=Iso.project(24,16);
    ground.update(144-Math.round(u),96-Math.round(v),288,192);
    return Buffer.from(ground.canvas.img.data)
  }
  const snow=frame([]);
  for(const radius of [1,2])assert(frame([[1,16,46,16,radius]]).equals(snow))
});

test('crossing chunk boundaries and rotating preserves the terrain underfoot and nearby props',()=>{
  mockCanvas();
  const g=island(),draw=Iso.draw;
  Iso.draw=()=>{};
  try{
    for(const map of [require('../maps/01-snowpost.json'),require('../maps/02-tideport.json')]){
      const w=World.raid(map),ground=Ground.bake(w,g.s,10);
      const path=w.tiles.filter(t=>['bridge','path','snowpath'].includes(t.kind));
      for(const [i,t] of [w.tile(...map.spawn),...path.filter((_,i)=>i%350===0),w.tile(...map.exit)].entries()){
        Iso.rotate(.37);
        const [u,v]=Iso.project(t.x,t.z,t.y);
        ground.update(160-Math.round(u),160-Math.round(v),320,320);
        for(const [x,z] of [[t.x,t.z],[t.x+5,t.z],[t.x-5,t.z],[t.x,t.z+5],[t.x,t.z-5]]){
          const tile=w.tile(x,z);
          if(!tile)continue;
          const [a,b]=Iso.project(x,z,tile.y);
          if(Math.abs(a-u)>158||Math.abs(b-v)>158)continue;
          const hit=ground.at(a,b);
          // A foreground summit can project over the centre of a lower tile.
          if(hit?.y>tile.y && Math.hypot(hit.x-x,hit.z-z)<(hit.y-tile.y)*Iso.Y/14+.85)continue;
          assert.deepEqual([hit?.x,hit?.z,hit?.kind],[x,z,tile.kind],map.name+' step '+i);
        }
        assert(ground.objects.length<w.objects.length/2);
        for(const o of w.near(t.x,t.z,8)){
          if(Math.hypot(t.x-o.x,t.z-o.z)<=8)assert(ground.objects.includes(o));
        }
      }
    }
  }finally{Iso.draw=draw;Iso.rotate(-Iso.turn)}
});

test('projected darkness matches terrain and water after panning and rotating the camera',()=>{
  mockCanvas();
  const g=island([],{'1,1':[0,1,2]}),ground=Ground.bake(g.w,g.s,10);
  for(const turn of [0,.37,1,2.45,3]){
    Iso.rotate(turn-Iso.turn);
    const ox=320+Math.round(turn*5),oy=300;
    ground.update(ox,oy,640,600);
    const alpha=(x,z,y)=>{
      const [u,v]=Iso.project(x,z,y);
      let a;
      ground.darken({drawImage(canvas,dx,dy){
        const i=Math.round(ox+u)-dx+(Math.round(oy+v)-dy)*canvas.width;
        a=canvas.img.data[4*i+3]
      }},g.sight(),ox,oy);
      return a
    };
    assert.equal(alpha(1,1,2),0,'visible wall at '+turn);
    assert.equal(alpha(6,1,0),255,'hidden floor at '+turn);
    assert.equal(alpha(12,1,-.57),255,'hidden water at '+turn);
    assert.equal(alpha(-5,1,0),0,'unblocked ground at '+turn);
  }
});
