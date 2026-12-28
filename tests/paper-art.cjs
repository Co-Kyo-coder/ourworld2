'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const research=require('./route-research.cjs');
let glints=0;
require('./canvas-fixture.cjs')({
  fillRect(x,y,w,h){
    if(this.fillStyle==='#69f4e3'&&w===1&&h===9)glints++
  }
});

test('letter, ledger and notice retain distinct silhouettes and ink at every camera turn',()=>{
  const start=Iso.turn;
  try{
    for(let j=0;j<16;j++){
      const seen=new Set();
      for(const form of ['letter','ledger','notice']){
        const m=Iso.model('paper:'+form);
        assert(m.r<=20&&m.up>6&&m.pixels.filter(Boolean).length>250,form);
        seen.add(m.pixels.join(','))
      }
      assert.equal(seen.size,3);
      Iso.rotate(.25)
    }
  }finally{Iso.rotate(start-Iso.turn)}
});

test('collecting a page hides its model and glint on the next draw without changing the map',()=>{
  const g=Game.create(document.createElement('canvas'));
  function draw(visible,dt=2){
    glints=0;
    g.view.draw(g,dt);
    assert.equal(!!g.view.guideBounds('paper',g.p),visible);
    assert.equal(glints,visible?1:0)
  }
  function page(map,x,z,y,form){
    if(map){research(g,map);g.start(map);assert(g.run)}
    const pages=Object.freeze([Object.freeze({kind:'paper',form,id:'fixture',x,z,y})]);
    g.w.papers=pages;
    Object.assign(g.p,{x,z:z+1,y});
    g.own.readPapers=['another-page'];
    draw(true);
    g.own.readPapers.push('fixture');
    draw(false,0);
    assert.equal(g.w.papers,pages);
    g.own.readPapers=[];
    draw(true,0)
  }
  page(null,0,5,0,'letter');
  page(require('../maps/04-windfarm.json'),156,106,World.flight.top,'ledger');
  g.p.y=0;draw(false);
  g.p.z+=5;draw(false);
  g.finish(false,'test');
  page(require('../maps/06-goldrealm.json'),113,90,4,'notice')
});
