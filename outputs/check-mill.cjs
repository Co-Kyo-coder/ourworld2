const {chromium}=require('playwright'),path=require('node:path');
(async()=>{
const b=await chromium.launch({channel:'msedge',headless:true});
try{
const page=await b.newPage({viewport:{width:1000,height:620}});
const errors=[];page.on('pageerror',e=>{errors.push(e);console.log(e.stack.slice(0,650))});
await page.addInitScript(()=>window.requestAnimationFrame=fn=>window.nextFrame=fn);
await page.goto(require('node:url').pathToFileURL(path.resolve('dist/堂吉诃德预览.html')).href);
for(const [s,t] of [['wing',1.06],['wing',1.81],['root',.89],['root',1.42],['root',1.59],['root',2.12],['winch',.8],['reap',1.18],['roll',2.75],['room',.45],['play',3.81]]){
 if(errors.length)break;
 console.log(s,await page.evaluate(([s,t])=>{
  document.querySelector('[data-skill='+s+']').click();window.now??=0;
  for(let i=0;i<Math.round(t*12);i++)window.nextFrame(window.now+=1000/12);
  return document.querySelector('#stats').textContent
 },[s,t]));await page.screenshot({path:'outputs/check-m-'+s+t+'.png'})
}
const motion=await page.evaluate(()=>{
 const run=frames=>{for(let i=0;i<frames;i++)window.nextFrame(window.now+=1000/60)};
 const click=id=>document.getElementById(id).click();
 document.querySelector('[data-skill=wing]').click();
 click('slow');run(120);
 const bar=()=>parseFloat(document.getElementById('bar').style.width);
 const slow=bar();click('pause');run(44);const stopped=bar();click('pause');click('slow');run(42);
 return {slow,stopped,resumed:bar()}
});
console.log(motion);if(motion.slow!==motion.stopped||motion.slow>26||motion.resumed<40)throw Error('Playback controls');
const play=await page.evaluate(()=>{
  const frames=n=>{for(let j=0;j<n;j++)window.nextFrame(window.now+=1000/12)};
  const key=(code,on)=>dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code}));
  const tap=code=>{key(code,true);key(code,false);frames(2)};
  const hint=()=>document.getElementById('hint').textContent;
  const stats=()=>document.getElementById('stats').textContent;
  const walk=(code,until,n=55)=>{
    key(code,true);for(let i=0;i<n&&!hint().includes(until);i++)frames(1);
    key(code,false);return hint()
  };
  document.querySelector('[data-skill=room]').click();frames(2);
  const log=[walk('KeyW','F　松开')];tap('KeyF');log.push(hint(),walk('KeyS','登梯'));tap('KeyF');log.push(stats());frames(46);
  key('KeyJ',true);walk('KeyW','nothing',11);frames(29);key('KeyJ',false);log.push(stats());return log
});
console.log(play);await page.screenshot({path:'outputs/check-m-fight.png'});
if(errors.length||!play[3].includes('堂吉诃德')||play[4].includes('2028'))process.exitCode=1;
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})