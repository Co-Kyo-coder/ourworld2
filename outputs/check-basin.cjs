const {chromium}=require('playwright'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true});
 try{
 const page=await b.newPage({viewport:{width:1110,height:690}});
 page.on('pageerror',e=>console.log(e.stack.slice(0,650)));
 await page.addInitScript(()=>window.requestAnimationFrame=fn=>window.nextFrame=fn);
 await page.goto(require('node:url').pathToFileURL(path.resolve('dist/七号预览.html')).href);
 await page.evaluate(()=>{
  document.body.replaceChildren(document.querySelector('canvas'));
 });
 for(const [n,x,z,zoom] of [['hut',20,19,1.55],['basin',32,29,.41]]){
 await page.evaluate(([x,z,zoom])=>{
   const canvas=document.querySelector('canvas');const v=Game.create(canvas,{profile:{save(){return true}}});
   v.own.blueprints.push(...World.routeItems);v.start(Maps[0]);v.changeFloor(true);v.s.minute=755;
   Object.assign(v.p,{x,z,y:0});if(z===19)Iso.rotate(.82);v.view.zoom(zoom);v.view.draw(v,1);if(z===19)Iso.rotate(-.82)
 },[x,z,zoom]);
 await page.screenshot({path:'outputs/check-'+n+'.png'})
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})