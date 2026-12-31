'use strict';
// Run with @napi-rs/canvas available. The fixture keeps all saves in memory.
const path=require('node:path'),fs=require('node:fs');
const {createCanvas,ImageData}=require('@napi-rs/canvas');
require('../../tests/canvas-fixture.cjs')();
global.ImageData=ImageData;
global.innerWidth=1920;
global.innerHeight=960;
document.createElement=tag=>{
  if(tag!=='canvas')throw new Error(tag);
  const c=createCanvas(1,1);
  c.getBoundingClientRect=()=>({left:0,top:0,width:c.width,height:c.height});
  return c
};
const screen=document.createElement('canvas'),g=Game.create(screen);
const objects=['quarry','lumberyard','expeditionPost','loadoutStation'].map((kind,i)=>({
  x:-4.5+4*i,z:-2.5-2*i,y:0,kind,built:true,...(World.isWorksite(kind)?{site:i+1}:{})
}));
// Measure each mesh, including crane, flag and crest, in world coordinates.
const db=objects.map(({x,z,kind})=>{
  const p=[];
  Buildings.make(kind,{
    box(x,y,z,w,h,d){p.push([x-w/2,y,z-d/2],[x+w/2,y+h,z+d/2])},
    face(vertices){p.push(...vertices)}
  });
  const span=i=>{const vals=p.map(a=>a[i]);return Math.max(...vals)-Math.min(...vals)};
  return {name:World.db[kind],kind,x,z,size:World.dimensions(kind),w:span(0),d:span(2),h:Math.max(...p.map(a=>a[1]))}
});
console.table(db);
Object.assign(g.own,{objects,plots:{},level:7,day:6,minute:680});
for(let i=-12;i<=14;i++)for(let j=-18;j<=12;j++)g.own.edits[World.key(i,j)]=[-5,-4,-3,-2,-1,0];
Object.assign(g.p,{x:-1.8,z:-2,y:0,dx:.35,dz:.94});
for(let i=-8;i<11;i++)for(let j=-3;j<=1;j++)
  g.own.finishes[World.finishKey(i,Math.round(-.45*i)-2+j,0)]=j>=0?'path':'grass';
g.changed(true);
g.view.draw(g,.025);
const save=(name,canvas)=>fs.writeFileSync(path.join(__dirname,name+'.png'),canvas.toBuffer('image/png'));
save('scene',screen);
// Both crops use the same frame and the same pixel scale.
function annotate(entries,name){
  const s=5,width=108*entries.length;
  const out=createCanvas(s*width,s*130+168),c=out.getContext('2d');
  const [left,top]=g.view.screen(entries[0].x,entries[0].z);
  c.imageSmoothingEnabled=false;
  c.drawImage(screen,left-54,top-90,width,130,0,0,out.width,s*130);
  c.fillStyle='#0d2932';c.fillRect(0,s*130,out.width,168);
  c.fillStyle='#ffcc70';c.fillRect(0,s*130,out.width,5);
  function text(label,x,y,pt,color,weight='bold',align='center'){
    c.fillStyle=color;
    c.font=weight+' '+pt+'px "Microsoft YaHei"';
    c.textAlign=align;
    c.textBaseline='middle';
    c.fillText(label,x,y)
  }
  for(const [i,b] of entries.entries()){
    const x=(i+.5)*108*s,y=130*s;
    text(b.name,x,y+56,40,'#fff4d8');
    const height=(Math.round(b.h*100+1e-7)/100).toFixed(2);
    text('占地 '+b.size.join(' × ')+' 格',x-20,y+117,29,'#99efd7','bold','right');
    text('高约 '+height+' 格',x+20,y+117,29,'#f9d897','normal','left');
    if(i){c.fillStyle='#2f5558';c.fillRect(i*108*s,y+31,2,101)}
  }
  save(name,out)
}
annotate(db.slice(0,3),'comparison');
annotate(db,'four');
