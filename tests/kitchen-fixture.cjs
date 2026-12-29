'use strict';
const assert=require('node:assert/strict');

// One revolution per second on the projected pot, sampled every 100 ms.
function spoon(frame){
  const angle=frame*Math.PI/5;
  return [50+12*Math.cos(angle),55+16*Math.sin(angle)]
}
function simmer(g,pot,frames=80){
  for(let i=0;i<frames;i++){
    assert(!g.kitchen.tick(pot,.1,[spoon(i),spoon(i+1)]))
  }
}
function knifePositions(key,output){
  if(output==='wideStrips')return [50];
  if(output==='fineStrips')return [38,44,50,56,62];
  if(!Cooking.isMince(output))return [39,50,61];
  const radius=key==='tomato'?14:22;
  return Array.from({length:9},(_,i)=>50+(i-4)*radius/5)
}
module.exports={spoon,simmer,knifePositions};
