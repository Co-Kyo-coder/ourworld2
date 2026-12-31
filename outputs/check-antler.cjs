const {chromium}=require('playwright'),path=require('node:path');
(async()=>{
const b=await chromium.launch({channel:'msedge',headless:true});
try{
const page=await b.newPage({viewport:{width:960,height:590}});
page.on('pageerror',e=>console.log(e.stack.slice(0,650)));
await page.addInitScript(()=>window.requestAnimationFrame=fn=>window.nextFrame=fn);
await page.goto(require('node:url').pathToFileURL(path.resolve('dist/七号预览.html')).href);
for(const [n,s,t,a] of [['slash','gore',.8,0],['swing','lash',1.46,0],['leaves','lash',1.76,0],['swing2','lash',1.54,.58],['gate','play',0,0],['gate2','play',0,-.56]]){
 await page.evaluate(([s,t,a])=>{
  Iso.rotate(a);
  if(s==='play'){
   const canvas=document.querySelector('canvas');document.body.replaceChildren(canvas);
   const v=Game.create(canvas,{profile:{save(){return true}}});
   v.own.blueprints.push(...World.routeItems);v.start(Maps[0]);v.changeFloor(true);v.s.minute=755;
   Object.assign(v.p,{x:32,z:41,y:0});v.run.c.enemies=[];v.view.zoom(1.75);v.view.draw(v,1)
  }else{
   document.querySelector('[data-skill='+s+']').click();window.now??=0;
   for(let i=0;i<Math.round(t*30);i++)window.nextFrame(window.now+=1000/30)
  }
 },[s,t,a]);await page.screenshot({path:'outputs/check-'+n+'.png'})
}
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})