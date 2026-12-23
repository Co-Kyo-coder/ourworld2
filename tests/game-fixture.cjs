'use strict';

// Most suites use the real game in a fresh Node process. Tests that simulate
// two players use these same defaults in separate VM contexts.
const core=['raster','skins','attacks','world','inventory','vision','combat','characters','quests','tutorial','phone','game'];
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
module.exports={core,environment,install};
