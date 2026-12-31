'use strict';
// Exercise the same pointer listeners for item binding and slot exchanges.
module.exports=function packPanel(g){
  require('../src/pack-ui.js');
  const listeners={},on=(k,fn)=>listeners[k]=fn;
  const panel={classList:{contains:k=>k==='packing'},addEventListener:on,querySelectorAll:()=>[],
    querySelector:q=>q==='[data-model]'||q==='.loot-note'?null:{style:{setProperty(){}},classList:{add(){}}}};
  const previous=global.addEventListener;
  global.addEventListener=on;
  const bar=PackUI(g,panel,{render(){},notice(){},ico:k=>'['+k+']',btn:(t,cmd)=>t+' '+cmd,esc:t=>t});
  global.addEventListener=previous;
  bar.reset();
  function target(dataset){
    return {dataset,classList:{add(){}},getBoundingClientRect:()=>({left:0,top:0,width:40,height:40}),
      closest(q){
        if(q==='[data-zone]')return dataset.object?{dataset:{zone:dataset.source||'main'}}:null;
        return Object.keys(dataset).some(k=>q.includes('[data-'+k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+']'))?this:null
      }}
  }
  const pointer={pointerId:1,clientX:10,clientY:10};
  const event=(dataset,fields)=>({...pointer,target:target(dataset),preventDefault(){},stopPropagation(){},...fields});
  function click(dataset,shiftKey=false){
    const e=event(dataset,{shiftKey});
    listeners.pointerdown(e);listeners.pointerup(e);listeners.click(e)
  }
  function drag(from,belt){
    const source=typeof from==='string'?{belt:from}:{object:from.id,source:from.mount?'mount':from.pocket?'pocket':'main'};
    const doc=global.document,slot=target(typeof belt==='string'?{belt}:belt);
    global.document={elementFromPoint:()=>slot};
    try{
      listeners.pointerdown({...pointer,target:target(source)});
      listeners.pointermove({...pointer,clientX:80});
      listeners.pointerup({...pointer,clientX:80})
    }finally{global.document=doc}
  }
  return {bar,listeners,click,drag,event}
};
