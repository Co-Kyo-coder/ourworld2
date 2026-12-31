const {chromium}=require('playwright'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true});
 try{
 const page=await b.newPage({viewport:{width:1050,height:650}});
 page.on('pageerror',e=>console.log(e.stack.slice(0,600)));
 await page.addInitScript(()=>window.requestAnimationFrame=fn=>window.nextFrame=fn);
 await page.goto(require('node:url').pathToFileURL(path.resolve('dist/七号预览.html')).href);
 const timeline=[.05,1.23,1.53,2.17,2.41,2.78,3.35,3.82,4.22,4.74,5.13,5.49,5.85,6.15,6.72,7.18];
 const sheet=await page.evaluate(timeline=>{
  document.querySelector('[data-skill=timber]').click();
  const dest=document.createElement('canvas');dest.width=1600;dest.height=1040;
  const ctx=dest.getContext('2d'),canvas=document.querySelector('canvas');
  let t=0;
  timeline.forEach((stamp,i)=>{
   while(t<stamp-.0001)window.nextFrame((t+=Math.min(.095,stamp-t))*1000);
   let x=i%4*400,y=Math.floor(i/4)*260;
   ctx.drawImage(canvas,0,0,canvas.width,canvas.height,x,y,400,260);
   ctx.fillStyle='black';ctx.fillRect(x,y,52,21);ctx.fillStyle='white';ctx.font='16px monospace';ctx.fillText(stamp.toFixed(2),x+2,y+17)
  });
  window.now=t*1000;
  return dest.toDataURL().split(',')[1]
 },timeline);
 require('node:fs').writeFileSync('outputs/check-sequence.png',Buffer.from(sheet,'base64'));
 for(let i=0;i<4;i++){
  await page.screenshot({path:'outputs/check-log'+i+'.png'});
  await page.evaluate(()=>{document.getElementById('pause').textContent==='暂停'&&document.getElementById('pause').click();document.getElementById('right').click();for(let i=0;i<4;i++)window.nextFrame(window.now+=75)})
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})