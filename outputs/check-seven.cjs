const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true});
 try{
 const page=await b.newPage({viewport:{width:1000,height:620}});
 page.on('pageerror',e=>console.log(e.stack.slice(0,900)));
 await page.addInitScript(()=>window.requestAnimationFrame=fn=>window.nextFrame=fn);
 await page.goto(require('node:url').pathToFileURL(path.resolve('dist/七号预览.html')).href);
 console.log(await page.evaluate(()=>[!!window.nextFrame,document.querySelector('canvas').width]));
 for(const [s,t] of [['wake',1.04],['plow',1.8],['hunt',1.05],['timber',2.8],['gore',.67],['shed',1.86],['lash',1.36],['play',3.3]]){
  const res=await page.evaluate(([s,t])=>{
    document.querySelector('[data-skill='+s+']').click();
    window.now??=0;
    for(let i=0;i<t*15;i++)window.nextFrame(window.now+=1000/15);
    return document.querySelector('#stats').textContent
  },[s,t]);
  console.log(s,res);await page.screenshot({path:'outputs/check-'+s+'.png'})
 }
 await page.keyboard.down('j');await page.keyboard.down('w');
 console.log(await page.evaluate(()=>{
   const tick=n=>{for(let i=0;i<n;i++)window.nextFrame(window.now+=66)};
   const click=id=>document.getElementById(id).click();
   const stat=()=>document.getElementById('stats').textContent;
   tick(12);click('pause');const before=stat();click('left');tick(5);
   if(before!==stat())throw Error('pause');
   click('pause');click('audio');click('slow');tick(10);click('slow');click('audio');
   click('reset');tick(2);
   return {before,after:stat(),saved:localStorage.length}
 }));
 await page.keyboard.up('j');await page.keyboard.up('w');
 await page.evaluate(()=>{document.querySelector('[data-skill=wake]').click();for(let i=0;i<4;i++)window.nextFrame(window.now+=67)});
 await page.screenshot({path:'outputs/check-jerk.png'});
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(()=>{document.querySelector('[data-skill=hunt]').click();for(let i=0;i<18;i++)window.nextFrame(window.now+=66)});
 await page.screenshot({path:'outputs/check-mobile.png'});
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
