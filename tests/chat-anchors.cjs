'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const bars=[];
require('./canvas-fixture.cjs')({
  fillRect(x,y,w,h){
    if(w===24&&h===4&&this.fillStyle==='#192b3d')bars.push([x+12,y])
  }
});

function scene(t){
  const canvas=document.createElement('canvas'),turn=Iso.turn;
  canvas.style={};
  canvas.getBoundingClientRect=()=>assert.fail('drawing chat must not force a layout read');
  t.after(()=>Iso.rotate(turn-Iso.turn));
  const g=Game.create(canvas),draw=t.mock.method(Skins,'draw');
  g.peer=g.visitor();
  g.chat={available:true,bubbleUntil:Infinity};
  const frame=(portraitY=0)=>{
    bars.length=0;draw.mock.resetCalls();
    g.view.draw(g,.1,portraitY);
    return draw.mock.calls.filter(c=>c.arguments[4].gear)
  };
  return {g,canvas,frame,heads:g.view.chatHeads}
}

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
test('chat follows the visible pose and peer health bar through jumps, rotation, zoom and indoor framing',t=>{
  const {g,canvas,frame,heads}=scene(t);
  function verify(){
    const actors=frame();
    assert.equal(actors.length,2);
    const scale=Number(canvas.style.transform.match(/[\d.]+/)?.[0]||1);
    const screen=(n,size)=>(n-size/2)*scale/size+.5;
    for(const [person,head] of [[g.p,heads.mine],[g.peer,heads.peer]]){
      const {x,z,y,lift}=person;
      const [u,v]=g.view.screen(x,z,g.w.surface(x,z,y)+(lift||0));
      const pose=actors.find(c=>c.arguments[2]===u&&c.arguments[3]===v).result;
      assert.ok(pose.height>0);
      let top=v-pose.height;
      if(person===g.peer){
        const bar=bars.find(([x])=>x===u);
        assert.ok(bar);top=Math.min(top,bar[1])
      }
      near(head.x,screen(u,canvas.width));
      near(head.y,screen(top,canvas.height));
      near(head.feet,screen(v,canvas.height))
    }
  }
  verify();
  const {mine,peer}=heads,baseline=mine.feet;
  Object.assign(g.peer,{x:2,z:1,y:1,lift:.55});
  g.s.edits['2,1']=[0,1];g.changed(true);
  g.p.lift=.75;verify();
  assert.ok(mine.feet<baseline);
  g.view.rotate(g,.71,true);g.view.zoom(1.2);verify();
  g.s.edits={};g.s.objects=[{kind:'largeCabin',x:0,z:0,y:0,built:true}];
  g.p.lift=g.peer.lift=g.peer.y=0;
  g.changed(true);verify();
  assert.match(canvas.style.transform,/^scale\(/);
  assert.equal(g.view.chatHeads,heads);
  assert.equal(heads.mine,mine);assert.equal(heads.peer,peer)
});

test('a masked player or one on a different floor leaves no floating bubble',t=>{
  const {g,frame,heads}=scene(t);
  frame();assert.ok(heads.peer);
  Object.assign(g.peer,{x:2,z:1,y:-3});
  g.s.edits['2,1']=[-3,0];g.changed(true);
  assert.equal(frame().length,1);assert.ok(!g.sight().inLayer(g.peer));
  assert.equal(heads.peer,null);assert.ok(heads.mine);
  // On the same level a bank between the peer and camera clips every pixel.
  Object.assign(g.peer,{x:2,z:-1,y:0});
  g.s.edits={'2,0':[0,1,2,3,4],'3,0':[0,1,2,3,4]};g.changed(true);
  const actors=frame();
  assert.ok(g.sight().inLayer(g.peer));assert.equal(actors.length,2);
  assert.ok(actors.some(c=>c.result.height===0));
  assert.equal(heads.peer,null);assert.ok(heads.mine);
  g.s.edits={};g.changed(true);frame();assert.ok(heads.peer)
});

test('a partially visible speaker near the top keeps a foot anchor until fully offscreen',t=>{
  const {g,canvas,frame,heads}=scene(t);
  g.view.zoom(1.8);Object.assign(g.peer,{x:-2,z:-4});frame();
  assert.ok(heads.peer.y<0&&heads.peer.feet>0);
  Object.assign(g.peer,{x:6,z:-3});
  assert.equal(frame().length,2,'the sprite still falls inside the renderer’s generous culling margin');
  assert.ok(g.view.screen(6,-3)[0]>canvas.width);
  assert.equal(heads.peer,null);
  Object.assign(g.peer,{x:-2,z:-5,lift:1.5});frame();
  assert.equal(heads.peer,null);assert.ok(heads.mine)
});

test('inactive chat, transitions and solo play clear both anchors without measuring actors',t=>{
  const {g,frame,heads}=scene(t);
  assert.deepEqual(heads,{mine:null,peer:null});
  const inactive=portraitY=>{
    const actors=frame(portraitY);
    assert.ok(actors.length&&actors.every(c=>!c.arguments[4].measure));
    assert.deepEqual(heads,{mine:null,peer:null})
  };
  for(const state of [{bubbleUntil:0},{bubbleUntil:performance.now()-1},{available:false}]){
    Object.assign(g.chat,{available:true,bubbleUntil:Infinity});
    frame();assert.ok(heads.peer&&heads.mine);
    Object.assign(g.chat,state);inactive()
  }
  g.chat.available=true;frame();inactive(40);
  frame();g.crossing={active:true,departingBoat:()=>null};inactive();
  g.crossing=null;frame();g.peer=null;inactive()
});
