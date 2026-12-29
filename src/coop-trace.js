// Local, bounded diagnostics. Keep per-second counters and the worst frame
// with its preceding work. No payloads, account data, input text or URLs.
'use strict';
window.CoopTrace=()=>{
 const capacity=600,round=n=>Math.round(n*10)/10,now=()=>performance.now();
 const rows=new Array(capacity),phases={};
 const storageKey='tidehaven.coopTrace.v1';
 let room,enabled=true;
 try{enabled=localStorage.getItem(storageKey)!=='0'}catch{}
 let visit,origin,current,observer,online=false,hidden=false,lastFrame,lastPacket,lastHostTime;
 let frameStart,phaseStart,active=false,slow=0,marks=0,latestSecond=0;
 function bucket(t){
   const sec=Math.floor((t-origin)/1000);
   if(current?.sec===sec)return current;
   const index=sec%capacity;
   // A tab may have slept through more than one bucket.
   for(let n=Math.max(latestSecond+1,sec-capacity+1);n<=sec;n++){
     const expired=rows[n%capacity];
     if(expired){
       slow-=expired.slow;marks-=expired.marks?.length||0;
       rows[n%capacity]=undefined
     }
   }
   current=rows[index]={sec,frames:0,slow:0,gaps:[0,0,0,0,0,0,0]};
   latestSecond=sec;
   return current
 }
 function peak(row,key,n,t){
   if(n>(row[key]||0)){
     row[key]=round(n);
     row[key+'At']=Math.round(t-origin)
   }
 }
 function clearTiming(){
   lastFrame=lastPacket=lastHostTime=frameStart=undefined
 }
 function status(kind){
   if(!online)return;
   const t=now(),row=bucket(t);
   (row.events??=[]).push([Math.round(t-origin),kind]);
   if(row.events.length>16)row.events.shift()
 }
 function start(role,mode,protocol){
   if(room)return;
   room={role,mode,protocol};
   if(enabled)record()
 }
 function record(){
   // While disabled a new visit must not overwrite the last export. Within
   // one room the same timeline can be paused and resumed without a spike.
   const resume=room===visit,since=now();
   if(!resume){
     origin=since;
     visit=Object.assign(room,{startedAt:new Date().toISOString(),longTasks:false});
     rows.fill(undefined);current=undefined;slow=marks=latestSecond=0
   }
   hidden=window.document?.hidden??hidden;
   online=true;active=!hidden;clearTiming();
   status(resume?'resume':'join');
   if(window.PerformanceObserver?.supportedEntryTypes?.includes('longtask'))try{
     const monitor=observer=new PerformanceObserver(list=>{
       if(!active||monitor!==observer)return;
       for(const task of list.getEntries()){
         if(task.startTime<since)continue;
         // A callback can run late. Do not rewind the ring past a newer row.
         const sec=Math.floor((task.startTime-origin)/1000),r=rows[sec%capacity];
         peak(r?.sec===sec?r:bucket(now()),'longTaskMs',task.duration,task.startTime)
       }
     });
     observer.observe({type:'longtask'});
     visit.longTasks=true
   }catch{}
 }
 function pause(reason){
   if(!online)return;
   status(reason);active=online=false;clearTiming();
   observer?.disconnect();observer=undefined
 }
 function stop(){
   pause('leave');room=undefined
 }
 function setEnabled(value){
   if(value!==enabled){
     enabled=value;
     if(!enabled)pause('pause');
     else if(room)record()
   }
   try{localStorage.setItem(storageKey,enabled?'1':'0');return true}catch{return false}
 }
 function visibility(value){
   hidden=value;active=online&&!hidden;
   clearTiming();status(hidden?'hidden':'visible')
 }
 function mark(){
   if(!active)return false;
   const t=now(),r=bucket(t);
   if((r.marks??=[]).length>=8)return false;
   r.marks.push(Math.round(t-origin));marks++;
   return true
 }
 function begin(g){
   if(!active)return;
   const t=frameStart=phaseStart=now(),r=bucket(t);
   r.frames++;
   r.scene=g.crossing?.active?'crossing':g.reconnect?'reconnect':g.run?'raid':'home';
   if(lastFrame!=null){
     const gap=t-lastFrame;
     r.gaps[gap<10?0:gap<14?1:gap<20?2:gap<30?3:gap<50?4:gap<100?5:6]++;
     if(gap>=50){r.slow++;slow++}
     if(gap>(r.frameMs||0)){
       peak(r,'frameMs',gap,t);
       r.previousMs={...phases}
     }
   }
   lastFrame=t;
   phases.input=phases.sim=phases.draw=phases.ui=0
 }
 function phase(key){
   if(frameStart==null)return;
   const t=now(),ms=t-phaseStart;
   phases[key]=round(ms);
   peak(bucket(t),key+'Ms',ms,phaseStart);
   phaseStart=t
 }
 function cost(key,start){
   if(!active||start==null)return;
   const t=now();
   peak(bucket(t),key+'Ms',t-start,start)
 }
 function count(key){
   if(!active)return;
   const r=bucket(now());
   r[key]=(r[key]||0)+1
 }
 function maximum(key,n){
   if(!active||!Number.isFinite(n))return;
   const t=now();peak(bucket(t),key,n,t)
 }
 function playing(g,input){
   if(!active)return;
   const r=bucket(now());
   if(input.x||input.z)r.moving=true;
   if(input.attack||input.tap)r.attacking=true;
   if(input.dash||input.jump)r.jumpOrRoll=true;
   if(g.modal)r.panel=true;
   const job=g.guest?g.remoteHand?.job:g.task;
   if(job){
     r.work=true;
     if(job.hold)r.holding=true
   }
 }
 // Compare arrival gaps with the sender's actual simulation interval.
 // A deliberately sparse idle update is not evidence of network jitter.
 function packet(out,data,bytes){
   if(!active)return;
   const t=now(),r=bucket(t),key=out?'sent':'received';
   r[key]=(r[key]||0)+1;
   r[key+'Bytes']=(r[key+'Bytes']||0)+bytes;
   peak(r,out?'maxSentBytes':'maxReceivedBytes',bytes,t);
   if(data?.type==='island'){
     peak(r,'islandBytes',bytes,t);
     return
   }
   const frame=data?.type==='frame';
   if(!frame&&data?.type!=='input')return;
   if(frame){
     if(Number.isSafeInteger(data.seq))r.lastSeq=data.seq;
     if(data.full)peak(r,'fullBytes',bytes,t)
   }
   if(out)return;
   if(lastPacket!=null){
     const gap=t-lastPacket;
     peak(r,'arrivalMs',gap,t);
     const span=frame?data.time-lastHostTime:data.span;
     if(Number.isFinite(span)&&span>0){
       peak(r,'senderStepMs',span*1000,t);
       peak(r,'excessMs',gap-span*1000,t)
     }
   }
   lastPacket=t;
   lastHostTime=frame?data.time:undefined
 }
 function report(){
   if(!visit)return;
   const timeline=rows.filter(r=>r&&r.sec>latestSecond-capacity).sort((a,b)=>a.sec-b.sec);
   return {format:'OurWorld2-coop-1',...visit,
     units:'sec from recording start. At and marks in ms from recording start. Peak times per second. previousMs precedes the longest frame gap. sync and save may overlap simulation. excessMs includes browser scheduling.',
     windowSeconds:capacity,slowFrameMs:50,gapUpperBoundsMs:[10,14,20,30,50,100,null],recording:online,
     slowFrames:timeline.reduce((n,r)=>n+r.slow,0),markers:timeline.flatMap(r=>r.marks||[]),timeline}
 }
 return {start,stop,setEnabled,status,visibility,begin,phase,playing,mark,packet,cost,count,maximum,report,
   get enabled(){return enabled},get joined(){return !!room},
   get available(){return !!visit},get recording(){return online},get active(){return active},
   get label(){return (online?'本机记录中':room===visit?'记录已关闭':'上次联机')+' · 慢帧 '+slow+' · 标记 '+marks}}
};
