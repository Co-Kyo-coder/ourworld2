'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const wh=require('./warehouse-fixture.cjs');
const {tab,link}=require('./coop-fixture.cjs');
const labels=[];
require('./canvas-fixture.cjs')({fillText(text){labels.push(text)}});
const canvas=()=>document.createElement('canvas');
const map={...require('../maps/01-snowpost.json'),enemies:[]};
const nest=(x=-2)=>({kind:'grassNest',x,z:1,y:0,built:true});
function setup(){
  const g=Game.create(canvas()),s=g.own,o=nest();
  Object.assign(s,{level:1,learned:['grassNest'],objects:[o],plots:{}});
  g.p.x=-1;g.changed(true);
  return {g,s,o}
}
const reload=g=>IslandSave.decode(structuredClone(g.homeSnapshot()),true);

test('special egg is not food and rolls at exactly 0.5% on safes and airdrops',()=>{
  assert.equal(World.db.petEgg,'蛋');
  assert.equal(World.db.egg,'鸡蛋');
  assert.equal(Inventory.rank('petEgg'),4);
  assert(!Inventory.spec.petEgg.randomDrop);
  assert(!Inventory.spec.petEgg.tags.includes('食材'));
  for(const source of [{kind:'container',model:'safe'},{kind:'airdrop'}]){
    for(const n of [0,.004999,.005,.01,.99]){
      const loot=World.containerLoot(source,1,()=>n);
      assert.equal(loot.petEgg,n<.005?1:undefined)
    }
  }
  assert(!World.containerLoot({kind:'container',model:'meds'},1,()=>0).petEgg)
});

test('cabin research, building, one payment, offline hatching and moving the same nest',t=>{
  const g=Game.create(canvas()),s=g.own;
  assert(World.buildGroups.设施.includes('grassNest'));
  assert(World.missingSkill(s,'grassNest'));
  s.level=1;
  wh.seed(s,{herb:8,petEgg:1,egg:1});
  g.action('learn','grassNest');
  assert(World.knows(s,'grassNest'));
  g.select('hammer');g.chooseBuild('设施','grassNest');
  assert(g.work({x:-2,z:1,y:0}));
  g.p.x=-1;
  const o=g.find();
  assert.equal(o.kind,'grassNest');
  assert(g.petAction(o,'incubate'));
  assert(!g.petAction(o,'incubate'));
  assert(!g.petAction(o,'follow'));
  assert(!g.renamePet(o,o.petId,'还没有破壳'));
  assert.equal(wh.count(s,'petEgg'),0);
  assert.equal(wh.count(s,'egg'),1);
  const pet=s.pets[0];
  assert.deepEqual(reload(g).pets,[pet]);
  assert.equal(Pets.status(pet,pet.hatchAt-1),'egg');
  g.view.draw(g,.01);
  g.select('pick');g.work({...o,o});assert(s.objects.includes(o));
  g.select('carry');assert.equal(Carry.take(g,{o}),'');
  assert.equal(Carry.place(g,-2,0),'');
  t.mock.method(Date,'now',()=>pet.hatchAt);
  assert.equal(Pets.status(reload(g).pets[0]),'home');
  assert.equal(o.petId,1);
  assert(g.petAction(o,'follow'));
  assert.equal(Pets.follower(reload(g)),pet.kind);
  assert.equal(PetModels.scene(g).length,1);
  for(const minute of [1260,0,239]){
    s.minute=minute;
    const [a]=PetModels.scene(g);
    assert(a.sleeping&&a.nested);
    assert.deepEqual([a.x,a.z],[o.x,o.z])
  }
  g.view.draw(g,.01);
  s.minute=240;
  assert(!PetModels.scene(g)[0].nested);
  g.view.draw(g,.01)
});

test('names belong to individuals, survive a move and save and cannot be assigned to a different pet',()=>{
  const {g,s,o}=setup(),other=nest(-4);
  o.petId=1;other.petId=2;s.objects.push(other);
  s.pets=[{kind:'cat',hatchAt:1},{kind:'cat',hatchAt:1}];
  g.changed(true);
  assert.equal(Pets.nameOf(reload(g).pets[0]),'小猫');
  assert(!g.renamePet(o,2,'错窝'));
  assert(!g.renamePet({...o},1,'假窝'));
  assert(g.renamePet(o,1,'  三花 '));
  for(const bad of ['',null,'<img>','a'.repeat(13)])assert(!g.renamePet(o,1,bad));
  assert.match(g.interaction(o).text,/三花/);
  g.select('carry');assert.equal(Carry.take(g,{o}),'');
  assert.equal(Carry.place(g,-2,0),'');
  const copy=reload(g);
  assert.deepEqual(copy.pets.map(Pets.nameOf),['三花','小猫']);
  copy.pets[0].name='<script>';
  assert.throws(()=>IslandSave.decode(copy,true))
});

test('hover shows the pet name without changing the tile under the cursor',()=>{
  const {g,s,o}=setup();
  s.pets=[{kind:'dog',hatchAt:1}];o.petId=1;
  assert(g.renamePet(o,1,'小七'));
  g.view.draw(g,.01);
  const [a]=PetModels.scene(g),[x,y]=g.view.screen(a.x,a.z,a.y);
  g.pointerEvent={clientX:x,clientY:y-6};
  const tile=g.view.pointer(g.pointerEvent);
  labels.length=0;g.view.draw(g,.01);
  assert(labels.includes('小七'));
  assert.deepEqual(g.view.pointer(g.pointerEvent),tile);
  labels.length=0;g.pointerEvent=null;g.view.draw(g,.01);
  assert(!labels.includes('小七'))
});

test('unselected pets explore within 2.5 tiles, pause, avoid obstacles, then return to their own bed',()=>{
  const {g,s,o}=setup();
  o.petId=1;s.pets=[{kind:'dog',hatchAt:1}];
  s.objects.push({kind:'fence',x:o.x,z:o.z+1,y:0,built:true});
  g.changed(true);
  const positions=new Set(),daytime=new Set();
  let last;
  for(let i=0;i<=5100;i++){
    s.minute=240+i/5;
    const [a]=PetModels.scene(g);
    assert.equal(a.kind,'dog');
    assert(Math.hypot(a.x-o.x,a.z-o.z)<=2.5001);
    if(last)assert(Math.hypot(a.x-last.x,a.z-last.z)<.12,'no jumps across route changes');
    last=a;
    if(s.minute<242||s.minute>=1258)continue;
    assert.equal(a.sleeping,false);
    assert.equal(g.w.floor(a.x,a.z),o.y);
    assert(!g.w.obstacle(a.x,a.z,.1));
    positions.add([a.x.toFixed(1),a.z.toFixed(1)].join());
    daytime.add(a.moving)
  }
  assert(positions.size>60&&daytime.has(true)&&daytime.has(false));
  assert(last.sleeping&&last.nested);
  assert.deepEqual([last.x,last.z],[o.x,o.z]);
  s.minute=625;
  const pose=PetModels.scene(g);
  g.changed(true);
  assert.deepEqual(PetModels.scene(g),pose,'reload uses the same clock and path');
  Object.assign(o,{x:4,z:1});
  g.changed(true);
  const [moved]=PetModels.scene(g);
  assert(Math.hypot(moved.x-o.x,moved.z-o.z)<=2.5);
  for(const [x,z] of [[3,1],[5,1],[4,0],[4,2]])s.objects.push({kind:'fence',x,z,y:0,built:true});
  g.changed(true);
  const [safe]=PetModels.scene(g);
  assert(safe.nested&&!safe.sleeping);
  assert.deepEqual([safe.x,safe.z],[4,1])
});

test('only one bonus, no attacks, raid defeat keeps the pet, no duplicated nest ownership',()=>{
  const {g,s,o}=setup(),other=nest(0);
  Object.assign(o,{petId:1});
  other.z=2;other.petId=2;s.objects.push(other);
  s.pets=[{kind:'chick',hatchAt:1},{kind:'dog',hatchAt:1}];
  g.changed(true);
  assert(g.petAction(o,'follow'));
  g.p.energy=0;g.tick(.1,{});
  assert(Math.abs(g.p.energy-1.89)<.0001);
  assert(g.petAction(other,'follow'));
  assert.equal(Pets.follower(s),'dog');
  g.p.energy=0;g.tick(.1,{});
  assert(Math.abs(g.p.energy-1.8)<.0001);
  const copy=reload(g);copy.objects[1].petId=1;
  assert.throws(()=>IslandSave.decode(copy,true));
  g.start(map);
  assert(g.run);
  assert.equal(PetModels.scene(g).length,1);
  assert.equal(PetModels.scene(g)[0].kind,'dog');
  g.tick(.1,{});
  assert(!g.run.c.summons.length&&!g.run.c.shots.length);
  g.finish(false,'test');
  assert.equal(Pets.follower(reload(g)),'dog');
  assert.equal(s.pets.length,2)
});

test('real 24h grace, rehome before or recall after departure, even across saves',t=>{
  const {g,s,o}=setup();
  s.pets=[{kind:'cat',hatchAt:1}];s.petFollower=o.petId=1;
  let now=Date.now();t.mock.method(Date,'now',()=>now);
  g.select('pick');assert(g.work({...o,o}));
  const pet=s.pets[0];
  assert.equal(pet.leaveAt,now+86400000);
  assert(!Pets.follower(s));
  now+=86399999;
  assert.equal(Pets.status(reload(g).pets[0]),'waiting');
  assert.equal(PetModels.scene(g).length,1);
  const fresh=nest();
  s.objects.push(fresh);g.changed(true);
  const [waiting]=PetModels.scene(g);
  assert(!g.w.obstacle(waiting.x,waiting.z));
  now++;
  assert.equal(Pets.status(reload(g).pets[0]),'away');
  assert.equal(PetModels.scene(g).length,0);
  assert(g.petAction(fresh,'settle',1));
  assert(!g.petAction(fresh,'settle',1));
  assert.equal(PetModels.scene(g).length,1);
  assert.deepEqual(reload(g).pets,[{kind:'cat',hatchAt:1}]);
  assert(g.work({...fresh,o:fresh}));
  s.objects.push(o);g.changed(true);
  assert(g.petAction(o,'settle',1));
  now+=86400001;
  assert.equal(Pets.status(pet),'home')
});

test('all five versioned 3D rigs respond to camera, motion and sleep, reject invalid data',()=>{
  const ctx=canvas().getContext('2d');
  assert.deepEqual(Object.keys(PetModels.models),Pets.kinds);
  const images=new Set();
  for(const kind of Pets.kinds){
    const model=PetModels.parse(JSON.stringify(PetModels.models[kind]));
    function frame(yaw,time,sleeping=false){
      let output;
      PetModels.draw(ctx,0,0,{kind,moving:true,sleeping},time,{model,yaw,occlude(pixels,depth,size){
        const d=depth.filter((n,i)=>pixels[i]&&n>-999);
        assert(d.length>40&&Math.max(...d)-Math.min(...d)>1);
        for(let i=0;i<pixels.length;i++)if(pixels[i]){
          const x=i%size,y=Math.floor(i/size);
          assert(x>0&&y>0&&x<size-1&&y<size-1)
        }
        output=Buffer.from(pixels.buffer).toString('base64')
      }});
      return output
    }
    const front=frame(.3,0);
    images.add(front);
    assert.notEqual(frame(1.2,0),front);
    assert.notEqual(frame(.3,.1),front);
    assert.notEqual(frame(.3,0,true),front);
    model.parts.body[0][3]=-1;
    assert.throws(()=>PetModels.parse(JSON.stringify(model)))
  }
  assert.equal(images.size,5)
});

test('a visitor sees the host nest and brings their own single follower without changing ownership',()=>{
  const a=tab(),b=tab();
  for(const [client,kind] of [[a,'dog'],[b,'serpent']]){
    Object.assign(client.g.own,{objects:[{...nest(),petId:1}],pets:[{kind,hatchAt:1}],petFollower:1,plots:{}});
    client.g.changed(true)
  }
  const {host,flush}=link(a,b);
  assert.equal(a.g.coop.petKind,'serpent');
  assert.equal(Pets.follower(b.g.s),'dog');
  assert.equal(Pets.follower(b.g.own),'serpent');
  assert(!b.g.petAction(b.g.s.objects[0],'rest'));
  assert(!b.g.renamePet(b.g.s.objects[0],1,'不可改名'));
  assert(a.g.renamePet(a.g.own.objects[0],1,'小黑'));
  assert(a.g.petAction(a.g.own.objects[0],'rest'));
  host(.1,{});flush();
  assert.equal(Pets.follower(b.g.s),null);
  assert.equal(b.g.s.pets[0].name,'小黑');
  assert.equal(b.g.own.pets[0].name,undefined);
  b.g.s.minute=a.g.s.minute;
  assert.deepEqual(PetModels.scene(a.g).find(p=>p.id===1),PetModels.scene(b.g).find(p=>p.id===1));
  assert.equal(Pets.follower(b.g.own),'serpent')
});
