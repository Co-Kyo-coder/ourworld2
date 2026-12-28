'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./canvas-fixture.cjs')();

function island(shapes,edits,finishes,viewer){
  const s=Object.assign(World.initial(),{objects:[],plots:{},edits,shapes,finishes});
  const g=Ground.bake(World.home(s),s,10);
  return {
    turn(t){Iso.rotate(t-Iso.turn);g.update(90,90,180,180,null,viewer)},
    hit(x,z,y){
      const [u,v]=Iso.project(x,z,y);
      const i=Math.floor(u+g.ox)+Math.floor(v+g.oy)*g.canvas.width;
      const height=g.mask.heights[i];
      assert.ok(Math.abs(height-y*Iso.Y)<=1.5,'sprite clipping follows the visible face');
      return g.at(u,v)
    }
  }
}

test('both stair treads, front edge and riser pick the original block through camera turns',()=>{
  const original=Iso.turn;
  try{
    for(const [t,shape] of ['stairsNZ','stairsNX','stairsZ','stairsX'].entries()){
      const {dx,dz}=World.stairDirs[shape];
      const ground=island({'0,0,1':shape},{'0,0':[0,1]},{'0,0,1':'paving'});
      for(const yaw of [-.22,0,.22]){
        ground.turn(t+yaw);
        for(const d of [-.25,.25]){
          const height=d>0?1:.5;
          const c=ground.hit(d*dx,d*dz,height);
          assert.deepEqual([c.x,c.z,c.y,c.kind,c.plane,c.face],[0,0,1,'paving',height,undefined])
        }
        const front={dx:-dx||0,dz:-dz||0,y:1};
        assert.deepEqual(ground.hit(0,0,.75).face,{...front,riser:true});
        assert.deepEqual(ground.hit(-dx*.5,-dz*.5,.25).face,front)
      }
    }
  }finally{Iso.rotate(original-Iso.turn)}
});

test('a stair exposes only the lower half of a full neighbour and preserves both finishes',()=>{
  const ground=island({'0,1,1':'stairsX'},{'0,0':[0,1],'0,1':[0,1]},{'0,0,1':'paving','0,1,1':'planks'});
  ground.turn(0);
  const side=ground.hit(-.3,.5,.75);
  assert.equal(side.kind,'paving');
  assert.deepEqual(side.face,{dx:0,dz:1,y:1});
  const top=ground.hit(.3,.83,1);
  assert.equal(top.kind,'planks');
  assert.equal(top.face,undefined)
});

test('a shaped block at sea level remains visible and pickable half a block lower',()=>{
  const ground=island({'0,0,0':'slab'},{},{'0,0,0':'sand'});
  const original=Iso.turn;
  try{
    for(const t of [0,1,2,3]){
      ground.turn(t);
      const c=ground.hit(...Iso.world(-.15,-.33),-.5);
      assert.deepEqual([c.x,c.z,c.y,c.kind,c.plane],[0,0,0,'sand',-.5])
    }
  }finally{Iso.rotate(original-Iso.turn)}
});

test('extending the coast hides the submerged bank but leaves the new block pickable',()=>{
  const original=Iso.turn;
  try{
    for(const edits of [{'-3,7':[0]},{'-3,7':[0],'-3,8':[0],'-4,7':[0],'-4,8':[0]}]){
      const s=Object.assign(World.initial(),{objects:[],plots:{},edits});
      const g=Ground.bake(World.home(s),s,10);
      for(const turn of [0,.5,1,2,3]){
        Iso.rotate(turn-Iso.turn);
        g.update(310,235,620,470);
        const top=g.at(...Iso.project(-3,7,0));
        assert.deepEqual([top.x,top.z,top.y],[-3,7,0]);
        if(turn===0){
          const z=edits['-3,8']?8:7;
          assert.deepEqual(g.at(...Iso.project(-3,z+.5,-.27)).face,{dx:0,dz:1,y:0});
          const [u,v]=Iso.project(-3,6.5,-3);
          assert.equal(g.at(u,v),null);
          assert.ok(g.mask.covers(u,v,v,-3));
        }
        for(let u=-310;u<310;u++)for(let v=-235;v<235;v++){
          if(g.at(u,v)?.face?.y<0)assert.fail('underwater face visible at turn '+turn);
        }
        assert.ok(g.foam.length>0&&g.foam.every(([u,v])=>!g.at(u,v)));
      }
    }
  }finally{Iso.rotate(original-Iso.turn)}
});

test('water covers submerged offshore blocks and leaves a dug inland floor dry',()=>{
  const edits={'-3,9':[-2]};
  for(let x=-3;x<=3;x++)for(let z=-3;z<=3;z++)edits[x+','+z]=[-5,-4,-3,-2];
  const s=Object.assign(World.initial(),{objects:[],plots:{},edits});
  const g=Ground.bake(World.home(s),s,10);
  g.update(310,235,620,470);
  assert.equal(g.at(...Iso.project(-3,9,-2)),null);
  const floor=g.at(...Iso.project(0,0,-2));
  assert.deepEqual([floor.x,floor.z,floor.y],[0,0,-2]);
});

test('a cave cutaway exposes the stair riser instead of picking the roof behind it',()=>{
  const edits={};
  for(let x=-5;x<=5;x++)for(let z=-6;z<=6;z++)edits[x+','+z]=[0,1,4];
  const ground=island({'0,0,1':'stairsNZ'},edits,{'0,0,1':'planks'},{x:0,z:0,y:1});
  ground.turn(0);
  const c=ground.hit(0,0,.75);
  assert.equal(c.kind,'planks');
  assert.deepEqual(c.face,{dx:0,dz:1,y:1,riser:true})
});
