'use strict';
// node tools/coop-benchmark.cjs [--host=30] [--guest=120] [--delay=85] [--burst=170]
//   [--case=walk|turn|jump|roll] [--trace]
// Virtual milliseconds only. This exercises the actual controls, physics and
// snapshot handlers in isolated clients, not the browser or a public server.
const {tab,link}=require('../tests/coop-fixture.cjs');
const args=process.argv.slice(2);
const option=(key,fallback)=>args.find(s=>s.startsWith('--'+key+'='))?.split('=')[1]??fallback;
function number(key,fallback,min,max){
  const n=Number(option(key,fallback));
  if(!Number.isInteger(n)||n<min||n>max)throw Error('Invalid --'+key);
  return n
}
const delay=number('delay',85,0,400),burst=number('burst',170,0,400);
const hostHz=number('host',30,10,240),guestHz=number('guest',120,20,240);
const mode=option('case','all'),trace=args.includes('--trace');
const cases=['walk','turn','jump','roll'];
if(mode!=='all'&&!cases.includes(mode))throw Error('Invalid --case');
// No ice, walls or enemies. Any deviation from a solo run is due to sync.
const maps=[{id:'snowpost',theme:'snow',w:48,h:48,objects:[],enemies:[],
  spawn:[24,24],exit:[1,1],grid:Array(48).fill('.'.repeat(48))}];
const round=n=>Number(n.toFixed(3));

// One delayed request holds up later packets at the ordered relay. The last
// three slots can fill up before any new local snapshots can be queued.
function channel(from,to){
  let now=0,tail=0,batch=0;
  const pending=[];
  Object.defineProperty(from.net,'backlogged',{get:()=>pending.length>=4});
  from.net.send=packet=>{
    const phase=now%800;
    const arrival=now+delay+(phase>=240&&phase<300?burst:0);
    tail=Math.max(tail,arrival);
    pending.push({at:tail,wire:JSON.stringify(packet)});
    return true
  };
  return {
    advance(ms){
      now=ms;
      let count=0;
      while(pending.length&&pending[0].at<=ms+1e-7){
        to.net.receive(JSON.parse(pending.shift().wire));count++
      }
      batch=Math.max(batch,count)
    },
    get batch(){return batch}
  }
}

function trial(name){
  const host=tab(undefined,{seed:1,maps}),visitor=tab(undefined,{seed:2,maps});
  const team=link(host,visitor),h=host.g,v=visitor.g;
  h.start(host.ctx.Maps[0]);team.flush();
  const solo=host.ctx.Game.create();
  solo.start(host.ctx.Maps[0]);solo.p.x=h.peer.x;
  const up=channel(visitor,host),down=channel(host,visitor);
  let hi=0,vi=0,peak=0,maxError=0,correct=0,liftError=0,peakAt=0,stalls=0,samples=0,casts=0;
  visitor.ctx.Sound.play=k=>{if(k==='jump'||k==='roll')casts++};
  // A rotating gaze keeps real input traffic flowing between key changes.
  function controls(ms,prev){
    let x=ms>=1000&&ms<3400?1:0;
    if(x&&name!=='walk'&&Math.floor((ms-1000)/150)%2)x=-1;
    const trigger=ms>=1050&&prev<1050;
    return {x,z:0,look:{x:Math.sin(ms/500),z:Math.cos(ms/500)},
      jump:name==='jump'&&trigger,dash:name==='roll'&&trigger}
  }
  while(true){
    const ht=hi*1000/hostHz,vt=vi*1000/guestHz,ms=Math.min(ht,vt);
    if(ms>=6000)break;
    up.advance(ms);down.advance(ms);
    if(ht===ms){
      const input={z:ms>=1000&&ms<3400?1:0};
      host.ctx.CoopSync.advance(h,team.host,1/hostHz,input);hi++
    }
    if(vt!==ms)continue;
    const input=controls(ms,(vi-1)*1000/guestHz);
    const x=v.p.x,other=v.peer.z,ideal=solo.p.x;
    solo.tick(1/guestHz,{...input});
    visitor.ctx.CoopSync.advance(v,team.guest,1/guestHz,input);vi++;
    if(ms<1000)continue;
    const jump=v.p.x-x,error=Math.abs(v.p.x-solo.p.x);
    const correction=Math.abs(jump-(solo.p.x-ideal));
    if(correction>correct){correct=correction;peakAt=ms}
    peak=Math.max(peak,Math.abs(jump));
    maxError=Math.max(maxError,error);
    liftError=Math.max(liftError,Math.abs(v.p.lift-solo.p.lift));
    if(ms>=1700&&ms<3400){
      samples++;
      if(Math.abs(v.peer.z-other)<1e-6)stalls++
    }
    if(trace&&ms<4500)console.log([name,ms,input.x,solo.p.x,v.p.x,h.peer.x,
      correction,v.p.lift,solo.p.lift,v.peer.z].map(n=>typeof n==='number'?round(n):n).join('\t'))
  }
  return {动作:name,上行连包:up.batch,下行连包:down.batch,最大单帧移动:round(peak),
    最大单帧偏差:round(correct),发生毫秒:Math.round(peakAt),最大位置误差:round(maxError),
    最大离地误差:round(liftError),跳滚音效次数:casts,队友停帧率:round(stalls/samples),
    最终偏离单机:round(Math.abs(h.peer.x-solo.p.x)),最终两端差:round(Math.abs(v.p.x-h.peer.x))}
}
console.log({hostHz,guestHz,delay,burst});
console.log('距离按格计。单帧偏差为访客与单机的水平位移差。队友停帧率只统计岛主持续匀速移动的区间。');
if(trace)console.log('动作\t毫秒\t方向\t单机X\t访客X\t岛主记录X\t单帧偏差\t访客离地\t单机离地\t岛主显示Z');
console.table((mode==='all'?cases:[mode]).map(trial));
