'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {core,environment}=require('./game-fixture.cjs');
const scripts=new Map();
function script(name){
  const filename='src/'+name+'.js';
  if(!scripts.has(name))scripts.set(name,new vm.Script(fs.readFileSync(path.join(__dirname,'..',filename),'utf8'),{filename}));
  return scripts.get(name)
}

// Each browser gets its own save, game globals, queues and random stream.
function tab(storage=new Map(),{maps,seed,rescueRandom}={}){
  const wire=[],notices=[],menus=[];
  const net={
    start(state,receive){Object.assign(this,{state,receive})},
    send(message){wire.push(JSON.stringify(message))}
  };
  const ctx=vm.createContext({...environment(storage),TextEncoder,console,Net:net});
  ctx.window=ctx;
  if(maps)ctx.Maps=structuredClone(maps);
  else ctx.MAP_DATA=structuredClone([require('../maps/01-snowpost.json'),require('../maps/02-tideport.json')]);
  if(seed!=null){
    ctx.seed=seed;
    vm.runInContext('Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)',ctx)
  }
  for(const name of [...core,...(maps?[]:['maps']),'coop-sync','coop'])script(name).runInContext(ctx);
  const g=ctx.Game.create(undefined,{rescueRandom});
  g.placeContents=flush=>require('./loot-actions.cjs')(g,ctx.Inventory,flush);
  g.notice=text=>notices.push(text);
  g.menu=id=>menus.push(id);
  return {ctx,g,net,wire,storage,notices,menus}
}

function link(a,b,name='partner',{guestFirst=false,singleRound=false}={}){
  for(const [client,role] of [[a,'host'],[b,'guest']]){
    client.tick??=client.ctx.Coop(client.g);
    client.net.state({room:{role,peer:{name}},requests:[],visits:[]})
  }
  const [first,second]=guestFirst?[b,a]:[a,b];
  function deliver(from,to){
    while(from.wire.length)to.net.receive(JSON.parse(from.wire.shift()))
  }
  function flush(){
    for(let round=0;a.wire.length||b.wire.length;round++){
      if(round>=20)throw Error('message loop');
      deliver(first,second);deliver(second,first);
      if(singleRound)break
    }
  }
  flush();
  return {host:a.tick,guest:b.tick,flush}
}
module.exports={tab,link};
