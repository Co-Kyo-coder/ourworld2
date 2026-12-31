'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install();
const {tab,link}=require('./coop-fixture.cjs');

function dark(objects=[]){
  const g=island({vision:true});
  Object.assign(g.own,{objects,plots:{},edits:{},minute:0});
  g.changed(true);
  return g
}

test('a cast wisp lights five tiles around its orbit until it expires, even after stowing the book',()=>{
  const g=dark();
  g.own.learned.push('book','magicBook','wisp');
  assert(g.award({magicBook:1}));
  g.action('equip','magicBook');
  assert(g.bagOp({action:'spell',k:'wisp'}));
  assert.equal(g.sight().light(g.p),0);
  g.tick(.01,{attack:true});
  const {x,z}=g.practice.summons[0],lit=g.sight();
  assert.equal(lit.at(x,z),1);
  assert(lit.at(x+2,z)>lit.at(x+4,z)&&lit.at(x+4,z)>0);
  assert.equal(lit.at(x+5,z),0);
  g.select('pick');
  for(let i=0;i<10;i++)g.tick(.1,{});
  assert.equal(g.sight().light(g.practice.summons[0]),1);
  assert(g.sight().at(x,z)<1);
  for(let i=0;i<111;i++)g.tick(.1,{});
  assert.equal(g.sight().light(g.p),0)
});

test('a closed door blocks a visiting wisp, and replacing it with a slime puts out the light',()=>{
  const g=dark([{kind:'woodDoor',x:2,z:1,y:0,built:true,open:false}]);
  g.peer=g.actor(0,1);g.p.x=3;
  const c=g.practice=Combat.create({});
  c.summons=[{kind:'wisp',slot:1,x:.6,z:1,life:8}];
  assert.equal(g.sight().light(g.p),0);
  g.w.objects.find(o=>o.kind==='woodDoor').open=true;
  assert(g.sight().light(g.p)>0);
  c.summons=[{kind:'slime',slot:1,x:.6,z:1,life:20}];
  assert.equal(g.sight().light(g.p),0)
});

test('a wisp stays on the caster’s floor and its countdown alone does not rebuild the light map',()=>{
  const g=dark();
  g.own.edits['1,1']=[-5,-4,-3,0];g.changed(true);
  g.peer=g.actor(1,1);g.peer.y=-3;
  const c=g.practice=Combat.create({});
  c.summons=[{kind:'wisp',slot:1,x:1,z:1,life:7}];
  const underground=g.sight(g.peer);
  assert.equal(underground.at(1,1),1);
  assert.equal(g.sight().at(1,1),0);
  c.summons=[{...c.summons[0],life:6}];
  assert.equal(g.sight(g.peer),underground);
  g.peer.y=0;
  assert.equal(g.sight().at(1,1),1)
});

for(const mode of ['p2p','relay'])test(mode+' raid clients see each outdoor light until its wisp disappears',()=>{
  const map={...require('../maps/01-snowpost.json'),objects:[],enemies:[]};
  const a=tab(undefined,{maps:[map]}),b=tab(undefined,{maps:[map]}),h=a.g;
  // A direct snapshot omits the host wisp's remaining life on the guest.
  for(const t of [a,b])t.tick=t.ctx.Coop(t.g,{
    state:{room:{mode}},start:(...args)=>t.net.start(...args),send:m=>t.net.send(m)
  });
  h.own.minute=0;
  const {host,flush}=link(a,b);
  h.start(map);flush();
  const wisps=[h.p,h.peer].map(({x,z},slot)=>({kind:'wisp',slot,x:x+(slot ? .6 : -.6),z,life:9}));
  for(const active of [wisps,wisps.slice(1),[]]){
    h.run.c.summons=active;
    host(.06,{});flush();
    for(const g of [h,b.g]){
      const sight=g.sight(),lights=[];
      sight.outdoorLights((x,z)=>lights.push([x,z]));
      for(const w of wisps){
        assert.equal(lights.some(([x,z])=>x===w.x&&z===w.z),active.includes(w));
        assert.equal(sight.light(w)===1,active.includes(w))
      }
    }
  }
});
