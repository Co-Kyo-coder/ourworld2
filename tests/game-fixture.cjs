'use strict';

// Most suites use the real game in a fresh Node process. Tests that simulate
// two players use these same defaults in separate VM contexts.
const {core}=require('../tools/modules.cjs');
function environment(storage){
  return {
    Sound:{play(){},scene(){}},
    View:{create:()=>({fx(){},invalidate(){}})},
    localStorage:{
      getItem:key=>storage?.get(key)??null,
      setItem:(key,value)=>storage?.set(key,String(value))
    }
  }
}
function install({modules=core,persist=false}={}){
  const saves=persist?new Map():null;
  const {localStorage,...mocks}=environment(saves);
  Object.assign(global,mocks,{window:global});
  Object.defineProperty(global,'localStorage',{configurable:true,value:localStorage});
  for(const name of modules)require('../src/'+name+'.js');
  function island(options){
    saves?.clear();
    return Game.create(undefined,options)
  }
  return {saves,island}
}
// Set up later-game scenarios without moving the crop, crafting or raid clocks.
function expand(g,level=g.own.level+1){
  g.action('expand',level);
  if(!g.own.expansionEnd)throw Error('Could not start expansion to level '+level);
  g.own.expansionEnd=1;
  g.action('confirmExpand',level);
  if(g.own.level!==level)throw Error('Could not confirm expansion to level '+level)
}
module.exports={core,environment,install,expand};
