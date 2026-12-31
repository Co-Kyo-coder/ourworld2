'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {sounds}=require('./canvas-fixture.cjs')();
require('../src/ferry.js');
const routes=require('./routes-fixture.cjs');
function setup(game){
  const canvas=document.createElement('canvas');
  const parts={canvas,'.passage-title strong':{parentElement:{style:{}}},small:{},aside:{},
    '[data-speaker]':Iso.canv(64,64),'.speech>div':{},button:{}};
  const panel={style:{},hidden:true,querySelector:k=>parts[k]},hud={};
  document.getElementById=id=>id==='crossing'?panel:hud;
  const g=game||Game.create(canvas);
  let draws=0,clears=0,frame;
  g.view.draw=scene=>{draws++;frame=scene};
  const f=Ferry.create(g,()=>clears++);
  g.crossing=f;
  return {g,f,parts,hud,panel,scene:()=>frame,counts:()=>[draws,clears]}
}
test('each direction rolls its own ten percent water run from the shared raid seed',()=>{
  let out=0,back=0,both=0;
  for(let seed=0;seed<100000;seed++){
    const a=Ferry.runsOnWater(seed,false),b=Ferry.runsOnWater(seed,true);
    out+=a;back+=b;both+=a&&b
  }
  for(const count of [out,back])assert(Math.abs(count-10000)<500);
  assert(Math.abs(both-1000)<150)
});
test('four paws alternate diagonal support, clear the sea and retract before the pier',()=>{
  assert.equal(Ferry.gait(2.8).height,0);
  assert.equal(Ferry.gait(7.3).height,0);
  const planted=new Set();
  for(let i=0;i<120;i++){
    const {feet,amount,height}=Ferry.gait(4+i/120);
    assert.equal(amount,1);assert(height>1);
    assert.equal(feet.length,4);
    for(const foot of feet){
      assert(foot.lift>=0&&foot.kneeY>0);
      if(!foot.lift)planted.add(foot.hip+','+foot.z)
    }
    assert.equal(feet[0].lift,feet[3].lift);
    assert.equal(feet[1].lift,feet[2].lift);
    assert(feet[0].lift||feet[1].lift)
  }
  assert.equal(planted.size,4)
});
test('the running crossing splashes in step and a normal return has no paw sounds',()=>{
  const {g,f}=setup();
  g.start(routes[0],true,null,true,1);
  const angle=Iso.turn;
  sounds.length=0;
  for(let i=0;i<80;i++)f.render(.1);
  assert.equal(Iso.turn,angle);
  assert.equal(sounds.filter(s=>s==='pawSplash').length,16);
  f.jump();g.finish(true,'安全撤离');
  sounds.length=0;
  for(let i=0;i<96;i++)f.render(.1);
  assert(!sounds.includes('pawSplash'));
  f.jump()
});
test('the ferryman draws two local lines per destination alongside weather and nonsense lines',()=>{
  const all=new Set();
  const destinations=[{id:'home'},...routes,require('../maps/offline/trial.json')];
  for(const {id,theme} of destinations){
    const weather=theme==='snow'?'snow':'rain';
    for(const kind of ['clear',weather,'fog']){
      const pool=new Set();
      for(let seed=0;seed<500;seed++){
        const line=Ferry.chooseLine(seed,id,kind);
        assert.match(line,/^嗒啦啦，[^。！？]+[。！？]$/);
        assert.equal(Ferry.caption(3,line),Ferry.caption(7,line));
        if(id!=='home')assert.notEqual(line,Ferry.chooseLine(seed,'home','clear'));
        pool.add(line);all.add(line)
      }
      assert.equal(pool.size,10)
    }
  }
  assert.equal(all.size,6+8+2*destinations.length)
});
test('the offline trial can land and return from each dock without a raid result',t=>{
  global.TIDEHAVEN_OFFLINE=true;
  global.location={protocol:'file:'};
  t.after(()=>{delete global.TIDEHAVEN_OFFLINE;delete global.location});
  const map=require('../maps/offline/trial.json');
  const {g,f}=setup();
  for(const [x,z] of [map.exit,...map.objects.filter(o=>o.kind==='exit').map(o=>[o.x,o.z])]){
    g.start(map);
    assert(f.active);f.jump();
    assert.deepEqual([g.p.x,g.p.z],map.spawn);
    Object.assign(g.p,{x,z});g.interact();
    for(let i=0;g.run&&i<155;i++)g.tick(1/60,{});
    assert(f.active&&g.w.home);
    f.render(.1);f.jump();assert(!f.active&&!g.own.log.length)
  }
});
test('both crossings draw the live passenger, play one line, warm terrain and restore camera and controls',()=>{
  Iso.rotate(.729);
  const angle=Iso.turn,projection=Iso.project(1.2,3.7,.4);
  for(const route of routes){
    const {g,f,parts,panel,hud,counts}=setup();
    sounds.length=0;
    require('./route-research.cjs')(g,route);
    g.start(route);
    assert(!g.w.objects.some(o=>o.kind==='boat'));
    assert(!panel.hidden&&hud.inert&&f.active);
    assert.equal(parts['.passage-title strong'].textContent,route.name);
    const phases=new Set(),lines=new Set();
    for(const dt of [.42,.47,.43,.58,1.1,1,1.4,1.7,.65,.94,.56,.39,.25]){
      const running=f.render(dt);
      if(running)phases.add(parts.small.textContent);
      const text=parts['.speech>div'].textContent;
      assert.equal(parts.aside.hidden,!text);
      if(text)lines.add(text);
      assert.equal(Iso.turn,angle);assert.deepEqual(Iso.project(1.2,3.7,.4),projection)
    }
    assert.deepEqual([...lines],[Ferry.chooseLine(g.run.seed,route.id,World.weather(g.s,route).kind)]);
    assert.deepEqual([...phases],['登船','离岸','航行中','靠岸','抵达']);
    assert(!f.active&&panel.hidden&&!hud.inert);
    assert.equal(g.run.seconds,0);
    assert(sounds.includes('depart')&&sounds.includes('surf'));
    assert(counts()[0]>2);assert.equal(counts()[1],2);
    assert.deepEqual([g.p.x,g.p.z],route.spawn);
    const turn=f.departingBoat().boat.yaw;
    assert(turn>0&&turn<1);
    g.t+=.65;
    const {boat,vx,vz}=f.departingBoat();
    assert(boat.yaw>1&&vx<0&&vz>0);
    assert(!g.w.tile(Math.round(boat.x),Math.round(boat.z)));
    g.t+=1.2;
    assert.equal(f.departingBoat(),null)
  }
});
test('solo and co-op jumps clear the stern at home, fixed exits and off-centre flares',()=>{
  for(const map of routes)for(const pair of [false,true]){
    const {g,f,scene}=setup();
    if(pair){
      g.peer=g.visitor();g.peerSkin=Skins.builtins[1];
      g.coop={pack:Inventory.copy(g.own.pack)}
    }
    require('./route-research.cjs')(g,map);if(pair)g.coop.blueprints=[...g.own.blueprints]
    function checkJump(){
      const {boat}=scene().passage;
      const yaw=boat.yaw,angle=yaw*Math.PI/2,c=Math.cos(angle),s=Math.sin(angle);
      const ferryman={x:boat.x-1.05*c+.04*s,z:boat.z-1.05*s-.04*c};
      for(let frame=0;frame<=96;frame++){
        f.render(1/60);
        assert.equal(boat.yaw,yaw);
        for(const actor of [scene().p,scene().peer]){
          if(actor)assert(World.dist(actor,ferryman)>.8,'jump crossed the ferryman')
        }
      }
    }
    g.start(map);
    assert.equal(scene().passage.boat.yaw,World.homeBoat.yaw);
    checkJump();f.jump();
    const points=g.w.objects.filter(o=>o.kind==='exit');
    points.push({x:map.spawn[0]+.2,z:map.spawn[1]-.1,flare:true});
    for(const point of points){
      if(!g.run){
        if(pair)g.coop={pack:Inventory.copy(g.own.pack),blueprints:g.own.blueprints.slice()};
        g.start(map);f.jump()
      }
      if(point.flare){g.run.temporaryExit=true;g.run.beacon=point}
      else g.run.exitPoint=point;
      for(const p of [g.p,g.peer])if(p)Object.assign(p,{x:point.x,z:point.z});
      g.finish(true,'安全撤离');f.render(1.6);
      checkJump();f.jump()
    }
  }
});
test('the boat waits for the second player to touch down and keeps moving after control returns',()=>{
  const {g,f,scene}=setup();
  g.peer=g.visitor();g.peerSkin=Skins.builtins[1];
  g.coop={pack:Inventory.copy(g.own.pack)};
  g.start(routes[1]);
  f.render(9.31);
  const {passage,p,peer}=scene();
  assert(p.lift>0&&peer.lift===0);
  assert.equal(Math.abs(passage.boat.yaw),0);
  f.render(.43);
  assert.equal(p.lift,0);
  const yaw=passage.boat.yaw;
  assert(yaw>0);
  f.render(.1);
  assert(!f.active&&f.departingBoat().boat.yaw>yaw);
  g.t+=3;
  assert.equal(f.departingBoat(),null)
});
test('skip, host landing, interruptions and resumed voyages release the overlay',()=>{
  const {g,f,parts,hud}=setup();
  const dock=f.capture();
  g.start(routes[0]);parts.button.onclick();assert(!f.active&&!hud.inert);
  assert.equal(f.departingBoat(),null);
  g.peer=g.visitor();g.peerSkin=Skins.builtins[1];g.guest=true;
  f.depart(routes[0],dock);f.render(3);assert(parts.button.hidden);
  f.jump();assert(f.active);
  g.run.seconds=.05;assert.equal(f.render(.02),false);
  g.run.seconds=0;f.depart(routes[1],dock);g.reconnect={};
  assert.equal(f.render(.02),false);assert(!hud.inert);
  const resumed=setup();
  resumed.g.start(routes[0],true,null,true,123,true);
  assert(resumed.g.run&&!resumed.f.active);
  assert.equal(resumed.f.departingBoat(),null)
});
test('boat geometry has a hood with a solid black opening and stays below the former mast',()=>{
  const colors=new Set();let top=0;
  Buildings.make('boat',{
    box(x,y,z,w,h,d,c){colors.add(c);top=Math.max(top,y+h)},
    face(points,c){colors.add(c);for(const p of points)top=Math.max(top,p[1])}
  });
  assert(top<2.5&&top>2.1);
  assert(colors.has('#2D3160')&&colors.has('#000000'));
  Iso.withLens(.3-Iso.turn,.72,2,()=>{
    const boat=Iso.model('boat');
    assert(boat.pixels.filter(c=>c===(Iso.pix(0)>>>0)).length>200)
  })
});

test('the home ferry stays in the channel after expanding the island',()=>{
  const {g,f,scene}=setup();
  g.s.level=12;g.changed(true);
  function checkShore(){
    const {w,passage:{boat}}=scene();
    assert(w.home);
    assert.equal(w.floor(boat.x,boat.z),null);
    assert.equal(w.floor(boat.x+1,boat.z),null)
  }
  g.start(routes[0]);
  for(let i=0;i<24;i++){f.render(.1);checkShore()}
  f.jump();
  g.finish(true,'安全撤离');
  for(let i=0;i<100;i++)f.render(.1);
  for(let i=0;i<9;i++){checkShore();f.render(.1)}
  f.jump()
});

test('each shore pickup uses its own water approach, saves once and reveals results after disembarking',()=>{
  const exits=w=>w.objects.filter(o=>o.kind==='exit');
  // The simulation adds map.exit to the authored exits. Check a flare at the arrival pier last.
  for(const map of routes)for(let i=0;i<=exits(map).length+1;i++){
    const {g,f,scene,parts,hud}=setup(),menus=[];
    g.menu=id=>menus.push(id);
    require('./route-research.cjs')(g,map);
    g.start(map);f.jump();
    const raid=g.w,r=g.run;
    const point=exits(raid)[i]||{x:map.spawn[0],z:map.spawn[1],flare:true};
    if(point.flare){r.temporaryExit=true;r.beacon=point}
    else r.exitPoint=point;
    Object.assign(g.p,{x:point.x,z:point.z});
    const angle=Iso.turn,returned=g.own.returned;
    r.exiting=true;r.timer=.01;
    g.tick(.03,{x:0,z:0});
    assert(f.returning&&hud.inert&&!g.run&&g.w.home);
    assert.equal(g.own.returned,returned+1);
    assert.equal(menus.at(-1),'');
    assert.equal(parts.small.textContent,'接船');
    assert.equal(scene().w,raid);
    const gap=()=>World.dist(scene().passage.boat,point);
    assert(gap()>8);
    for(let j=0;j<16;j++)f.render(.1);
    assert(gap()<3);
    const {x,z}=scene().passage.boat;
    assert.equal(raid.map.grid[Math.round(z)][Math.round(x)],'~');
    f.render(.97);assert(scene().p.lift>.6);
    f.render(.44);assert(World.dist(scene().p,scene().passage.boat)<.3);
    f.render(2);const line=parts['.speech>div'].textContent;
    assert.equal(line,Ferry.chooseLine(r.seed,'home',World.weather(g.s).kind));
    f.render(2.1);assert.equal(parts['.speech>div'].textContent,line);
    f.render(3.33);assert.equal(scene().w,g.w);assert(scene().p.lift>.6);
    f.render(1.1);f.jump();f.finish();
    assert(!f.active&&!hud.inert);
    assert.equal(menus.filter(x=>x==='result').length,1);
    assert.equal(g.own.returned,returned+1);
    assert.equal(g.w.floor(g.p.x,g.p.z),0);assert.equal(Iso.turn,angle)
  }
});
test('skip after pickup keeps the saved haul, and failed raids go straight to results',()=>{
  const {g,f,parts}=setup(),menus=[];
  g.menu=id=>menus.push(id);
  g.start(routes[0]);f.jump();
  const before=g.own.bag.wood||0;
  g.run.loot={wood:2};
  g.finish(true,'安全撤离');
  assert(f.active);assert.equal(g.own.bag.wood,before+2);
  parts.button.onclick();parts.button.onclick();
  assert.equal(g.own.bag.wood,before+2);
  assert.equal(menus.filter(x=>x==='result').length,1);
  g.start(routes[0]);f.jump();g.finish(false,'放弃');
  assert(!f.active);assert.equal(menus.filter(x=>x==='result').length,2)
});

test('both crews see the same stage two destination, weather and line on departure',()=>{
  const {tab,link}=require('./coop-fixture.cjs');
  for(const map of routes.filter(m=>m.stage===2)){
    const a=tab(undefined,{maps:routes}),b=tab(undefined,{maps:routes});
    for(const {g} of [a,b])require('./route-research.cjs')(g,map);
    const {flush}=link(a,b),h=setup(a.g),v=setup(b.g);
    a.g.s.day=4;a.g.s.minute=539;
    a.g.start(map);flush();
    for(const {g,f,parts} of [h,v]){
      assert.equal(g.w.map.id,map.id);
      assert.equal(g.w.map.stage,2);
      assert.equal(g.run.seed,a.g.run.seed);
      assert.equal(parts['.passage-title strong'].textContent,map.name);
      assert.deepEqual(World.weather(g.s,g.w.map),World.weather(a.g.s,map));
      f.render(3);
      assert.equal(parts['.speech>div'].textContent,Ferry.chooseLine(g.run.seed,map.id,World.weather(a.g.s,map).kind));
      f.finish()
    }
  }
});
test('co-op boarding uses the same exit and skipping the homebound trip releases both players',()=>{
  const {tab,link}=require('./coop-fixture.cjs');
  const a=tab(),b=tab(),{host,flush}=link(a,b);
  const h=setup(a.g),v=setup(b.g);
  a.g.s.minute=601;
  a.g.start(a.ctx.Maps[1]);flush();
  assert(h.f.active&&v.f.active);
  assert.equal(b.g.s.minute,601);
  h.f.render(3);v.f.render(3);
  assert.equal(h.parts['.speech>div'].textContent,v.parts['.speech>div'].textContent);
  h.f.jump();a.g.run.seconds=.1;
  const point=a.g.w.objects.filter(o=>o.kind==='exit')[1];
  for(const p of [a.g.p,a.g.peer])Object.assign(p,{x:point.x,z:point.z});
  Object.assign(a.g.run,{exiting:true,exitPoint:{x:point.x,z:point.z},timer:.12});
  host(.1,{});flush();v.f.render(.03);
  assert(!v.f.active);
  a.g.s.minute=900;
  a.g.finish(true,'安全撤离');flush();
  assert(h.f.returning&&v.f.returning);
  assert.equal(b.g.s.minute,900);
  h.f.render(1.6);v.f.render(1.6);
  assert.deepEqual(h.scene().passage.boat,v.scene().passage.boat);
  h.f.render(3);v.f.render(3);
  assert.equal(h.parts['.speech>div'].textContent,v.parts['.speech>div'].textContent);
  v.f.jump();assert(v.f.active);
  h.f.jump();host(.1,{});flush();
  for(const client of [a,b]){
    assert(!client.g.crossing.active);
    assert.equal(client.menus.filter(x=>x==='result').length,1);
    assert.equal(client.g.p.z,7.25)
  }
  assert.equal(a.g.p.x,b.g.peer.x);assert.equal(b.g.p.x,a.g.peer.x)
});
