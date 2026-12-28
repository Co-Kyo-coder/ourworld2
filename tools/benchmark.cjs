'use strict';
// Repeat a fixed camera path with the real CPU rasterizers and an in-memory
// canvas sink. This measures JS work, excluding browser compositing and UI.
// A blank getImageData would make the sunlight pass shade one colour.
// Return the actual terrain upload. Draw calls layered on top of it still
// use the no-op canvas sink, and the readback must never mutate the source.
require('../tests/canvas-fixture.cjs')({
  putImageData(image){this.canvas.image=image},
  getImageData(x,y,width,height){
    const image=this.canvas.image;
    if(!image||x||y||image.width!==width||image.height!==height)return this.createImageData(width,height);
    return {width,height,data:image.data.slice()}
  }
});
const maps=require('../tests/routes-fixture.cjs');
global.innerWidth=1920;global.innerHeight=1080;
const orbit=process.argv.includes('--orbit');

function measure(scene,map,minute,mode,position,level=0){
  let seed=5;
  Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  Iso.rotate(-Iso.turn);
  const g=Game.create(document.createElement('canvas'));
  if(level){g.own.level=level;g.changed(true)}
  if(map){
    g.own.blueprints.push('weatherLog','portLog','goldChart');
    g.start(maps.find(m=>m.id===map));
    if(g.w.map?.id!==map)throw Error('Cannot enter '+map)
  }
  // At full Q/E speed main.js advances 54 degrees a second. Sample
  // one revolution at 60 Hz, keeping the usual short benchmark at 120 Hz.
  const {p,view}=g,[x,z]=position||[p.x,p.z],dt=orbit?1/60:1/120;
  const step=.6*dt;
  if(orbit)Iso.rotate(-25*step);
  g.s.minute=minute;
  function frame(i){
    // Keep combat and loot fixed so the same geometry is visible on every run.
    p.x=x;p.z=z;
    if(mode==='pan'){
      p.x+=3*Math.sin(i*dt*1.5);p.z-=3*Math.cos(i*dt*1.5)
    }
    if(map)p.y=g.w.heightAt(p.x,p.z);
    g.t+=dt;g.s.minute+=dt*2;
    const start=performance.now();
    if(mode==='turn')view.rotate(g,step,true);
    view.draw(g,dt);
    return performance.now()-start
  }
  for(let i=-24;i<0;i++)frame(i);
  const n=orbit?Math.round(4/step):mode==='turn'?60:240;
  const times=Array.from({length:n},(_,i)=>frame(i));
  const slowest=times.indexOf(Math.max(...times));
  times.sort((a,b)=>a-b);
  const pct=q=>+times[Math.floor(q*n)].toFixed(2);
  const row={场景:scene,天气:World.weather(g.s,g.w.map).name,帧数:n,中位数:pct(.5),P95:pct(.95),P99:pct(.99)};
  if(orbit)row.最慢帧角度=+(slowest*step*90).toFixed(1);
  return row
}
console.log('每帧绘制耗时（毫秒），预热 24 帧，不含浏览器合成和界面。');
console.table(orbit?[
  measure('家园',null,480,'turn'),
  measure('哨站','snowpost',480,'turn',[74,111]),
  measure('旧港','tideport',720,'turn',[150,150]),
  measure('伐木营地','timberland',720,'turn',[53,143]),
  measure('双风车台','windfarm',720,'turn',[101,100]),
  measure('潮汐鱼市','whitebay',720,'turn',[170,126]),
  measure('黄金乡','goldrealm',480,'turn',[112,118]),
  measure('满级家园',null,480,'turn',null,World.islandLevels.length-1)
]:[
  measure('家园移动',null,480,'pan'),
  measure('家园浓雾',null,960,'still'),
  measure('家园浓雾移动',null,960,'pan'),
  measure('哨站移动','snowpost',480,'pan',[105,126]),
  measure('哨站转向','snowpost',480,'turn',[74,111]),
  measure('旧港移动','tideport',720,'pan',[150,150]),
  measure('旧港转向','tideport',720,'turn',[150,150]),
  measure('黄金乡转向','goldrealm',480,'turn',[112,118])
]);
