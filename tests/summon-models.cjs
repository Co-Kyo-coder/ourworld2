'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {motion}=require('./canvas-fixture.cjs')();
const ctx=document.createElement('canvas').getContext('2d');

// Capture the same pixel and camera-depth buffers that terrain uses to hide actors.
function frame(a,time,steady=false,clock=time){
  const pose=Summons.pose(a,time,steady,clock);
  let image;
  Summons.draw(ctx,0,0,a,pose,(pixels,depth,size)=>{
    const surface=depth.filter((d,i)=>pixels[i]&&d>-999);
    assert(surface.length>20,a.kind+' must have visible faces');
    assert(Math.max(...surface)-Math.min(...surface)>1,a.kind+' must span camera depth');
    for(let i=0;i<pixels.length;i++)if(pixels[i]){
      const x=i%size,y=Math.floor(i/size);
      assert(x>0&&y>0&&x<size-1&&y<size-1,a.kind+' clipped by its raster buffer')
    }
    image=pixels.slice()
  },true); // Suppress color flashes so attacks have to move the geometry.
  assert(image,a.kind+' skipped terrain clipping');
  return {image,lift:pose.lift}
}

for(const kind of ['slime','wisp'])test(kind+' has a moving, camera-relative mesh and a steady pose',()=>{
  const a=Object.freeze({kind,slot:0,x:2,z:4,dx:.6,dz:.8,moving:true});
  const initial=Iso.turn;
  try{
    const first=frame(a,0),later=[.1,.23,.51].map(t=>frame(a,t));
    assert(later.some(p=>p.lift!==first.lift),'animated hop or hover');
    assert(later.some(p=>!p.image.every((v,i)=>v===first.image[i])),'model moves independently of its height');
    const still=frame(a,.1,true);
    assert.deepEqual(frame(a,.51,true),still);
    Iso.rotate(.43);
    assert.notDeepEqual(frame(a,.1,true).image,still.image)
  }finally{Iso.rotate(initial-Iso.turn)}
});

test('shot recoil uses the combat clock and settles without changing the underlying pose',()=>{
  for(const kind of ['slime','wisp']){
    const a=Object.freeze({kind,slot:1,dx:0,dz:1,lastShot:8});
    const before=frame(a,.12,false,7.9);
    assert.notDeepEqual(frame(a,.12,false,8.04).image,before.image,kind);
    assert.deepEqual(frame(a,.12,false,9),before);
    assert.deepEqual(frame(a,.12,true,8.04),frame(a,.12,true,9))
  }
});

test('both summons sort around the hero, render frozen guest poses and leave the effects pass empty',t=>{
  const g=Game.create(document.createElement('canvas')),c=g.practice=Combat.create({});
  const {x,y,z}=g.p;
  c.summons=[
    Object.freeze({kind:'slime',slot:0,x,y,z:z-.9,moving:true}),
    Object.freeze({kind:'wisp',slot:1,x,y,z:z+.9})
  ];
  const order=[],draw=Summons.draw,actor=Skins.draw;
  t.mock.method(Summons,'draw',(...args)=>{order.push(args[3].kind);return draw(...args)});
  t.mock.method(Skins,'draw',(...args)=>{order.push('actor');return actor(...args)});
  const initial=Iso.turn;
  try{
    g.view.rotate(g,0);
    assert.deepEqual(order,['slime','actor','wisp']);
    order.length=0;
    g.view.rotate(g,2);
    assert.deepEqual(order,['wisp','actor','slime']);
    g.guest=true;g.peer=g.visitor();g.peerSkin=Skins.builtins[1];g.remoteGear={};
    g.coopView=c;g.practice=null;motion.matches=true;
    order.length=0;
    g.view.draw(g,1/60);
    assert.deepEqual(order.filter(k=>k!=='actor'),['wisp','slime']);
    Combat.drawFX(ctx,c,()=>assert.fail('a second, flat summon was drawn over the scene'),0);
    c.summons=[];order.length=0;
    g.view.draw(g,1/60);
    assert(!order.some(k=>k!=='actor'))
  }finally{motion.matches=false;Iso.rotate(initial-Iso.turn)}
});
