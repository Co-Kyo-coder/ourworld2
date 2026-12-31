'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const wh=require('./warehouse-fixture.cjs');
const fixture=require('./canvas-fixture.cjs');
fixture();
const island=()=>Game.create(document.createElement('canvas'));
const facilities=[
  ['slotMachine','潮汐老虎机',1,4,'market',{iron:3,wire:1},{wood:9,iron:6,wire:3}],
  ['roulette','船长轮盘',2,6,'slotMachine',{iron:3,core:1},{wood:15,iron:6,steel:3}]
];

test('the cabin unlocks the two games in sequence without hiring a resident',()=>{
  const g=island(),s=g.own;
  for(const [kind,name,,level,parent,cost,recipe] of facilities){
    assert(World.isCasino(kind));
    assert.equal(World.db[kind],name);
    assert(World.buildGroups.设施.includes(kind));
    assert.equal(World.skills[kind].building,'cabin');
    assert.deepEqual(World.parents(kind),[parent]);
    assert.deepEqual(World.skills[kind].cost,cost);
    assert.deepEqual(World.recipes[kind],recipe);
    s.level=level-1;
    assert.match(World.missingSkill(s,kind),/岛屿/);
    s.level=level;
    assert.match(World.missingSkill({...s,learned:[]},kind),/先学习/);
    if(parent==='market')g.action('learn',parent);
    wh.seed(s,cost);
    const before=Object.fromEntries(Object.keys(cost).map(k=>[k,World.available(s,k)]));
    g.action('learn',kind);
    assert.equal(World.buildLock(s,kind),'');
    for(const [k,n] of Object.entries(cost))assert.equal(before[k]-World.available(s,k),n)
  }
});

for(const [kind,,size] of facilities){
  test(kind+' can be built, moved through a cabin doorway, saved and dismantled',()=>{
    const g=island(),s=g.own;
    const cabin={kind:'largeCabin',x:6,z:0,y:0,built:true};
    Object.assign(s,{level:6,objects:[cabin],plots:{},learned:['largeCabin','market','slotMachine','roulette']});
    wh.seed(s,World.recipes[kind]);g.changed(true);
    Object.assign(g.p,{x:6,z:0,y:0});
    g.select('hammer');g.chooseBuild('设施',kind);g.rotatePlacement();
    for(const [x,z] of [[6,-2],[6,2],[10,0]])assert(g.buildError({x,z}),'keep desk, entrance and walls clear');
    const location={x:8,z:0,y:0};
    assert.equal(g.buildError(location),'');
    assert(g.work(location));
    const o=g.w.obstacle(8,0);
    assert.equal(o.kind,kind);
    assert.equal(o.turn,1);
    g.select('carry');assert.equal(Carry.take(g,{o}),'');g.rotatePlacement();
    assert(Carry.check(g,6,3));
    g.p.z=1;
    assert.equal(Carry.place(g,8,5),'');
    assert.equal(o.turn,2);
    assert.equal(g.w.obstacle(8,5),o);
    const saved=IslandSave.decode(structuredClone(g.homeSnapshot()),true);
    assert.deepEqual(saved.objects.find(item=>item.kind===kind),o);
    Object.assign(g.p,{x:6,z:5});
    g.select('pick');assert(g.work({...o,o}));
    assert(!s.objects.includes(o));
    assert.deepEqual(g.homeLoot.at(-1).items,World.recipes[kind]);
    assert(World.knows(s,kind))
  });

  test(kind+' has four distinct and pickable previews within its footprint',()=>{
    const views=new Set(),g=island(),o={kind,x:3,z:2,y:0,built:true};
    Object.assign(g.own,{objects:[o],plots:{}});
    for(let turn=0;turn<4;turn++){
      const key=Buildings.homeModel(kind,turn),points=[];
      assert.deepEqual(World.dimensions(kind,turn),[size,size]);
      Buildings.make(key,{
        box(x,y,z,w,h,d){points.push([x-w/2,y,z-d/2],[x+w/2,y+h,z+d/2])},
        face(p){points.push(...p)}
      });
      assert(points.length&&points.every(([x,y,z])=>Math.abs(x)<=size/2&&y>=0&&Math.abs(z)<=size/2),key);
      const model=Iso.model(key);
      assert.deepEqual(model.pixels,Iso.model(key+':preview').pixels);
      views.add(model.pixels.join(','));
      o.turn=turn;g.changed(true);g.view.draw(g,.05);
      const [clientX,clientY]=g.view.screen(o.x,o.z,kind==='slotMachine'?1.55:1.32);
      assert.equal(g.view.pointer({clientX,clientY}).o,o)
    }
    assert.equal(views.size,4)
  })
}

test('the two game icons are distinct from each other and the fallback icon',t=>{
  t.mock.method(document,'createElement',tag=>{
    const canvas=fixture.captureCanvas(tag);
    canvas.toDataURL=()=>canvas.rgba.toString('base64');
    return canvas
  });
  assert.equal(new Set(['stone','slotMachine','roulette'].map(Icons.url)).size,3)
});

test('the first-person shells leave room for the moving wheel, lever and reels',()=>{
  function points(model){
    const out=[];
    Buildings.make(model,{
      box(x,y,z,w,h,d){out.push([x-w/2,y,z-d/2],[x+w/2,y+h,z+d/2])},
      face(vertices){out.push(...vertices)}
    });
    return out
  }
  const wheel=([x,y,z])=>y>1.01&&Math.hypot(x,z)<.85;
  const lever=([x,y])=>x>.43&&y>1;
  const reels=([x,y,z])=>Math.abs(x)<.3&&y>.9&&y<1.4&&z>.31;
  for(const [kind,testPoint] of [['roulette',wheel],['slotMachine',lever],['slotMachine',reels]]){
    const shell=points(kind+':working');
    assert(shell.length&&points(kind).some(testPoint));
    assert(!shell.some(testPoint))
  }
});
