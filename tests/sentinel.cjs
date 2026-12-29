'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {motion}=require('./canvas-fixture.cjs')();
const dt=1/60;

test('the crystal bobs with a bounded set of meshes and rotates with the camera',()=>{
  const keys=new Set();
  for(let i=0;i<3600;i++)keys.add(Buildings.sentinelModel(i*dt));
  assert.equal(keys.size,5);
  const heights=new Set();
  for(const key of keys){
    const m=Iso.model(key);
    assert(m.r>10&&m.down>4&&m.up>40);
    assert.equal(Iso.model(key),m);
    heights.add(m.up)
  }
  assert.equal(heights.size,5);
  const key=Buildings.sentinelModel(0),pixels=Iso.model(key).pixels.slice();
  Iso.rotate(.35);
  try{assert.notDeepEqual(Iso.model(key).pixels,pixels)}finally{Iso.rotate(-.35)}
});

test('a tower is sorted with the hero, and guest animation does not mutate the last frame',()=>{
  const g=Game.create(document.createElement('canvas'));
  g.practice=Combat.create({});
  const tower=Object.freeze({kind:'sentinel',slot:0,x:g.p.x,y:g.p.y,z:g.p.z+.8});
  g.practice.summons.push(tower);
  const draw=Iso.draw,actor=Skins.draw;
  const order=[],models=[],opacity=[];
  Iso.draw=(ctx,key,...args)=>{
    if(key.startsWith('sentinel:')){
      order.push('tower');models.push(key);opacity.push(ctx.globalAlpha)
    }
    return draw(ctx,key,...args)
  };
  Skins.draw=(...args)=>{order.push('actor');return actor(...args)};
  try{
    g.view.rotate(g,0);
    assert.deepEqual(order,['actor','tower']);
    assert(opacity[0]>0&&opacity[0]<1,'the hero stays visible behind the tower');
    order.length=0;
    g.view.rotate(g,2);
    assert.deepEqual(order,['tower','actor']);
    assert.equal(opacity[1],1);
    g.guest=true;g.peer=g.visitor();g.peerSkin=Skins.builtins[1];g.remoteGear={};
    g.coopView=g.practice;g.practice=null;
    g.t=.44;g.view.draw(g,dt);
    assert.notEqual(models[2],models[1]);
    motion.matches=true;g.view.draw(g,dt);
    assert.equal(models[3],Buildings.sentinelModel(0));
    g.coopView.summons=[];
    g.view.draw(g,dt);
    assert.equal(models.length,4)
  }finally{motion.matches=false;Iso.draw=draw;Skins.draw=actor;Iso.rotate(-Iso.turn)}
});

test('a cast remembers its floor and releases a bolt from the crystal without a second overlay tower',()=>{
  const c=Combat.create({w:10,h:10});
  const player={x:2,y:2,z:3,hp:100,dx:1,dz:0,inv:0,mana:100};
  const env={player,allies:[],attack:true,weapon:'magicBook',spell:'sentinel',bag:{},
    solid:()=>false,sound(){},notify(){},wearWeapon(){}};
  Combat.spawn(c,6,3,'guard').frozen=2;
  Combat.step(c,dt,env);
  const tower=c.summons[0];
  assert.equal(tower.y,2);
  const ctx=document.createElement('canvas').getContext('2d'),points=[];
  const project=(x,z,h)=>{points.push({x,z,h});return Iso.project(x,z,h)};
  assert.equal(c.shots.length,1);
  Combat.drawFX(ctx,c,project,0,o=>{assert.notEqual(o,tower);return true});
  assert(points.some(p=>Math.abs(p.x-2)<1e-5&&p.z===3&&p.h>1.8));
  player.y=0;
  for(let i=0;i<8;i++)Combat.step(c,dt,env);
  assert.equal(tower.y,2);
  points.length=0;
  Combat.drawFX(ctx,c,project,c.clock);
  assert.equal(points[0].h,.64)
});
