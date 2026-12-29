'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
global.window=global;
require('../src/skins.js');
require('../src/item-models.js');
require('../src/kitchen-food.js');
require('../src/kitchen-hands.js');

const skin=Skins.builtins[0];
const point=(x,y,height=0)=>[(x-50)*.0132,height,(y-55)*.0098];
function draw(tool,extra={}){
  const calls=[];
  const mesh={box(x,y,z,w,h,d,col){
    assert([x,y,z,w,h,d].every(Number.isFinite));
    assert(w>0&&h>0&&d>0);
    extra.drops?.push({x,y,z,w,h,d,col})
  },rig(boxes,palette,x,y,z,scale,yaw,pitch,roll){
    assert([x,y,z,scale,yaw,pitch,roll].every(Number.isFinite));
    assert(scale>0);
    for(const box of boxes)assert.match(palette[box[6]],/^#[0-9a-f]{6}$/i);
    calls.push({boxes,palette,x,y,z,scale,yaw,pitch,roll})
  }};
  const station=tool==='bake'?'oven':tool==='stir'||tool==='boil'?'pot':'cuttingBoard';
  KitchenHands.draw(mesh,{tool,station,skin,point,time:1,...extra});
  return calls
}
function transform({x,y,z,scale,yaw,pitch,roll},a,b,c){
  const {sin,cos}=Math;
  const u=b*cos(pitch)-c*sin(pitch),v=b*sin(pitch)+c*cos(pitch);
  const w=a*cos(roll)-u*sin(roll);
  return [x+scale*(w*cos(yaw)+v*sin(yaw)),y+scale*(a*sin(roll)+u*cos(roll)),z+scale*(v*cos(yaw)-w*sin(yaw))]
}

test('every station poses both of the player’s own hand rigs and keeps food visible at rest',()=>{
  for(const tool of ['knead','roll','layer','fill','cut','spread','stir','boil','bake','']){
    const calls=draw(tool,{lid:tool==='boil'});
    const hands=calls.filter(c=>c.palette===skin.palette);
    assert.equal(hands.length,2,tool);
    for(const [i,part] of ['leftHand','rightHand'].entries()){
      assert.deepEqual(hands[i].boxes.map(b=>b[6]),['e','n','o'],tool);
      assert(hands[i].boxes.every(b=>skin.parts[part].includes(b)),tool)
    }
    assert(hands[0].x<-.19&&hands[1].x>.19,tool);
    assert(hands.every(h=>h.pitch<=0&&h.roll!==0),tool)
  }
  assert.deepEqual(draw('knead',{skin:null}),[])
});

test('close-ups omit the side blocks on saved skins but preserve custom details and original models',()=>{
  for(const preset of Skins.builtins){
    const copy=structuredClone(preset);
    const detail=[0,0,0,1,1,1,'b'];
    copy.parts.leftHand.unshift(detail);
    const before=structuredClone(copy);
    const [left,right]=draw('bake',{skin:copy});
    assert.deepEqual(left.boxes,[detail,...preset.parts.leftHand.slice(0,3)]);
    assert.deepEqual(right.boxes,preset.parts.rightHand.slice(0,3));
    assert.deepEqual(copy,before)
  }
});

test('offset custom hands stay centred on the same grips without altering skin data',()=>{
  const custom={parts:{leftHand:[[8,4,-7,3,8,8,'a']],rightHand:[[-7,-9,2,12,5,4,'b']]},palette:{a:'#012345',b:'#f09876'}};
  const before=JSON.stringify(custom);
  const [left,right]=draw('knead',{skin:custom});
  assert.equal(left.boxes,custom.parts.leftHand);
  assert.equal(right.boxes,custom.parts.rightHand);
  assert.equal(right.palette,custom.palette);
  const [lx,,lz]=transform(left,8,8,-7),[rx,,rz]=transform(right,-7,-6.5,2);
  assert(Math.abs(lx+rx)<1e-6&&Math.abs(lz-rz)<1e-6);
  assert(lx<-.2&&rx>.2&&left.scale*8<.18&&right.scale*12<.18);
  assert.equal(JSON.stringify(custom),before)
});

test('utensils lower at the pointer, with the right hand on the handle and the left bracing',()=>{
  const tools=new Set();
  for(const tool of ['cut','spread','stir']){
    const at=(x,down)=>draw(tool,{pointer:{x,y:52,down}});
    const up=at(47,false),down=at(47,true),moved=at(59,true);
    const tip=down[1],handle=down.at(-2),hand=down.at(-1);
    tools.add(tip.boxes);
    assert.equal(tip.x,point(47,52)[0]);
    assert.equal(tip.z,point(47,52)[2]);
    assert(tip.y<up[1].y&&tip.y<.1);
    assert.equal(down[0].x,moved[0].x);
    assert(hand.x<moved.at(-1).x);
    const wood=handle.boxes.find(b=>b[6]==='w');
    const pos=transform(handle,wood[0],wood[1]+wood[4]/2,wood[2]);
    assert(Math.hypot(hand.x-pos[0],hand.y-pos[1],hand.z-pos[2])<.085,tool)
  }
  assert.equal(tools.size,3);
  const bowl=draw('stir',{pointer:{x:145,y:-50,down:true}})[1];
  assert(Math.hypot(bowl.x,bowl.z)<.24);
  const pointer={x:58,y:53,down:true};
  assert.deepEqual(draw('boil',{fire:2,pointer}),draw('stir',{pointer}));
  assert.equal(draw('boil',{fire:3,lid:true,pointer}).length,2)
});

test('dough preparation uses the open jug or an egg that separates with both hands',()=>{
  const props=ItemModels.doughProps;
  const add=(item,amount,flowing=false,drops=[])=>{
    const calls=draw('knead',{batch:{liquid:''},prep:{item,amount,flowing},drops});
    const hands=calls.filter(c=>c.palette===skin.palette);
    assert.equal(hands.length,2);
    return {hands,tools:calls.filter(c=>c.palette===props.palette),drops}
  };
  assert(!add('',0).tools.length);
  const idle=add('waterJug',0),pour=add('waterJug',.5,true);
  assert.equal(pour.tools[0].boxes,props.openJug);
  assert(pour.tools[0].roll>idle.tools[0].roll);
  assert(!idle.drops.length&&!add('waterJug',.5,false).drops.length);
  assert(pour.drops.some(b=>Math.hypot(b.x,b.z)<.01&&b.y<.07));
  const whole=add('egg',0),cracked=add('egg',.2),open=add('egg',.65);
  assert(!whole.drops.length&&cracked.drops.length);
  assert.equal(open.tools.length,2);
  for(const i of [0,1]){
    assert(Math.abs(open.tools[i].x)>Math.abs(whole.tools[i].x));
    assert(Math.abs(open.hands[i].x)>Math.abs(whole.hands[i].x))
  }
  assert(open.drops.some(b=>b.col===props.palette.honey));
  assert.equal(draw('knead',{batch:{liquid:'egg'}}).length,2)
});

test('the knife follows each cut across the board and lifts clear of the crust',()=>{
  const knife=(x,y,down)=>draw('cut',{batch:{inputs:['bread']},pointer:{x,y,down}})[1];
  for(const [x,y] of [[30,62],[53,48],[70,68]]){
    const blade=knife(x,y,true),up=knife(x,y,false);
    const [u,,v]=point(x,y);
    assert.equal(blade.x,u);
    assert.equal(blade.z,v);
    for(const z of [-73,109]){
      const [a,b]=transform(blade,0,0,z);
      assert(Math.abs(a-u)<.017&&b>=0&&b<.025);
      assert(transform(up,0,0,z)[1]>.176)
    }
  }
  const release=transition=>draw('cut',{batch:{inputs:['bread'],progress:1},pointer:{x:50,y:52},transition})[1].y;
  assert(release(0)<release(.25)&&release(.25)<release(.5));
  assert.equal(release(.5),release(1))
});

test('dough and toppings are manipulated directly with both hands',()=>{
  for(const tool of ['knead','layer']){
    const up=draw(tool,{pointer:{x:50,y:55,down:false}});
    const down=draw(tool,{pointer:{x:50,y:55,down:true}});
    assert.equal(down.length,2);
    assert(down.every((h,i)=>h.y<up[i].y&&Math.abs(h.x)<Math.abs(up[i].x)))
  }
  const push=(x,y)=>draw('knead',{pointer:{x,y,down:true}});
  const left=push(39,55),right=push(61,55),back=push(50,42);
  for(let i=0;i<2;i++){
    assert(left[i].x<right[i].x);
    assert(back[i].z<right[i].z)
  }
});

test('rolling tracks dough height, rotates by distance travelled and keeps both hands on the axle',()=>{
  function roll(progress,stroke,y){
    const frame={batch:{inputs:['dough'],progress},stroke,pointer:{x:54,y,down:true},point};
    const [drum,axle,left,right]=draw('roll',frame);
    const [x,surface,z]=KitchenFood.rollContact(frame);
    assert.equal(drum.x,x);assert.equal(drum.z,z);
    assert(Math.abs(drum.y-surface-.059)<1e-6);
    assert.equal(axle.pitch,0);
    assert.equal(axle.z,drum.z);
    for(const [side,hand] of [[-1,left],[1,right]]){
      assert.equal(hand.palette,skin.palette);
      assert(Math.abs(hand.x-axle.x-side*.379)<.025);
      assert(Math.hypot(hand.y-axle.y,hand.z-axle.z)<.03)
    }
    return drum
  }
  const a=roll(0,0,62),b=roll(0,.5,48),c=roll(1,.5,62),d=roll(3,1,48);
  assert(a.y>b.y&&b.y>c.y&&c.y>d.y);
  assert(a.z>b.z&&b.z<c.z&&c.z>d.z);
  for(const [from,to] of [[a,b],[b,c],[c,d]]){
    assert(Math.abs((to.pitch-from.pitch)*.059-(to.z-from.z))<1e-6)
  }
  const resumed=draw('roll',{batch:{inputs:['dough'],progress:2,roll:48}})[0];
  assert.equal(resumed.z,b.z);
  assert.equal(resumed.pitch,b.pitch)
});

test('the hands carry butter and cheese from their own side and fold either edge of the rolled sheet',()=>{
  const wrap=(progress,grab,x,y,stroke,side)=>draw('fill',{
    batch:{inputs:['doughSheet','cheese','butter'],progress},grab,side,stroke,pointer:{x,y,down:true}
  });
  const idle=draw('fill',{pointer:{x:50,y:55,down:false}});
  for(let i=0;i<2;i++){
    const side=i*2-1,grab=i?'cheese':'butter';
    const pickup=wrap(i,grab,50+side*26,45,0),center=wrap(i,grab,50,55,1);
    assert(side*pickup[i].x>side*center[i].x&&side*center[i].x>0);
    assert(pickup[i].z<center[i].z);
    assert.deepEqual(center[1-i],idle[1-i]);
    const edge=wrap(2,'fold',50+side*20,55,0,side),raised=wrap(2,'fold',50+side*10,55,.5,side);
    assert(side*edge[i].x>side*raised[i].x&&edge[i].y<raised[i].y);
    assert.deepEqual(raised[1-i],idle[1-i])
  }
});

test('releasing a filling returns the carrying hand in an arc while the other hand stays put',()=>{
  const release={grab:'cheese',pointer:{x:50,y:55,down:true},stroke:1};
  const before=draw('fill',{batch:{progress:1},...release});
  const after=transition=>draw('fill',{batch:{progress:2},release,transition});
  assert.deepEqual(before,after(0));
  const middle=after(.5),rest=after(1);
  assert.deepEqual(middle[0],rest[0]);
  assert(before[1].x<middle[1].x&&middle[1].x<rest[1].x);
  assert(middle[1].y>before[1].y&&middle[1].y>rest[1].y)
});
