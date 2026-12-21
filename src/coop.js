// Only actions travel upstream. The host resolves movement, encounters and extraction.
window.Coop=(g)=>{
 const {own}=g,notify=t=>g.notice(t);
 let role='',elapsed=0,lastInput=0,rev=0,waiting=true,party=[],dash=false,jump=false,prev='',sync=null;
 const send=(type,payload={})=>Net.send({type,...payload});
 const profile=()=>({skin:g.mySkin,job:own.job,weapon:own.weapon,upgrade:own.upgrade,bag:{ammo:own.bag.ammo||0,med:own.bag.med||0,brassKey:own.bag.brassKey||0,pass:own.bag.pass||0}});
 function parseSkin(s){try{return Skins.parse(JSON.stringify(s))}catch{return Skins.builtins[0]}}
 function island(){
   let {objects,edits,level,plots,day,minute,friends}=own;
   send('island',{level,objects,edits,plots,day,minute,friends:friends.map(f=>({skin:f.skin,job:f.job}))});
   rev=g.rev
 }
 function share(){
   if(!role||g.run)return;
   if(role==='host'){
     send('owner',{skin:g.mySkin});
     island();
     for(let f of own.friends)if(f.skin>=Skins.builtins.length)send('model',{id:f.skin,skin:g.skin(f.skin)})
   }else send('ready',profile())
 }
 function state(n){
   let next=n.room?.role||'';
   if(role!==next){
     dash=jump=false;
     if(!next){
       if(g.guest){
         if(g.run)g.settle(false,'与岛主断开',g.run.loot,false);
         g.guest=false;g.s=own;g.p=g.actor(0,1,own.job==='warden'?130:100);
         g.skin=g.originalSkin;g.w=World.home(own);g.locals=[];g.tool=own.weapon;
       }
       g.peer=null;g.peerSkin=null;g.coop=null;g.remoteHand=null;g.remote=null;sync=null;waiting=true;
       notify('已结束联机');
     }else{
       if(g.run){Net.act('leave');return}
       g.cancelWork();g.guest=next==='guest';g.peer=g.visitor();g.remote={};g.peerSkin=Skins.builtins[1];g.menu('');
       if(g.guest){party=[];g.skin=i=>party[i]||Skins.builtins[i]||Skins.builtins[1];g.tool='sword'}
       notify(g.guest?'正在拜访 '+n.room.peer.name:'欢迎 '+n.room.peer.name+' 来访');Sound.play('friend')
     }
     role=next;if(role)share()
   }
   const pending=n.requests.map(x=>x.id).join()+':'+n.visits.map(x=>x.id).join();
   if(pending!==prev&&pending!==':'){notify(n.visits.length?'有人想来你的岛，按 N 查看':'新的好友申请，按 N 查看');Sound.play('friend')}
   prev=pending;g.dirty(true)
 }
 const cap=(n,b=1)=>Math.max(-b,Math.min(b,Number.isFinite(n)?n:0));
 function supplies(data){
   if(Number.isInteger(data.med))own.bag.med=Math.min(own.bag.med||0,Math.max(0,data.med));
   if(Number.isInteger(data.ammo))own.bag.ammo=Math.min(own.bag.ammo||0,Math.max(0,data.ammo))
 }
 function receive(m){
   if(!m||!role||!g.peer)return;
   if(role==='host'){
     if(m.type==='ready'&&!g.run){
       g.peerSkin=parseSkin(m.skin);
       g.coop={weapon:['gun','bow','sword'].includes(m.weapon)?m.weapon:'sword',job:Object.hasOwn(World.jobs,m.job)?m.job:'scout',upgrade:cap(m.upgrade,3),bag:{}};
       for(let k of ['ammo','med','pass','brassKey'])g.coop.bag[k]=Math.max(0,Math.floor(cap(m.bag?.[k],99999)));
       if(waiting){share();waiting=false}g.dirty(true);
     }
     if(m.type==='input'&&(!m.scene||m.scene===(g.w.map?.id||'home'))){
       lastInput=g.t;g.remote={x:cap(m.x),z:cap(m.z),look:m.look?{x:cap(m.look.x),z:cap(m.look.z)}:null,
         aim:m.aim?{x:cap(m.aim.x,64),z:cap(m.aim.z,64)}:null,attack:!!m.attack,dash:!!(m.dash||g.remote?.dash),jump:!!(m.jump||g.remote?.jump)}
     }
     if(m.type==='use'&&g.run)g.interact(null,true);
     if(m.type==='heal'&&g.run)g.heal(true);
     if(m.type==='home'&&!g.run){g.remote={};Object.assign(g.peer,{x:0,z:1,y:0,dash:0,lift:0,vy:0,leanX:0,leanZ:0})}
     return
   }
   if(m.type==='owner')g.peerSkin=parseSkin(m.skin);
   if(m.type==='model'&&Number.isInteger(m.id)&&m.id>=4&&m.id<100)party[m.id]=parseSkin(m.skin);
   if(m.type==='island'&&!g.run){
      const {level,objects,edits,plots,day,minute,friends}=m;
      if(!Array.isArray(objects)||!Array.isArray(friends)||!edits||!plots)return;
      g.s={level,objects,edits,plots,day,minute,friends};
      g.w=World.home(g.s);g.locals=[];
   }
   if(m.type==='start'&&!g.run){
     const map=Maps.find(t=>t.id===m.map);if(!map)return;
     sync=null;dash=jump=false;g.start(map,true);g.run.candidate=m.candidate;
     for(let o of g.w.objects)if(o.kind==='friend')o.taken=m.candidate==null
   }
   if(m.type==='notice'&&typeof m.text==='string'){notify(m.text.slice(0,160));Sound.play(m.sound)}
   if(m.type==='frame'&&!!g.run===!!m.run&&m.a&&m.b){
      sync={a:m.a,b:m.b};
      g.remoteHand=m.hand||null;
      if(g.s!==own){g.s.day=m.day;g.s.minute=m.minute}
      if(m.run){
        const c=m.run.c;if(!c?.enemies)return;
        g.ally=m.ally;g.weapon=c.weapon2;g.peerWeapon=c.weapon;
        for(let [i,flags] of m.flags){let o=g.w.objects[i];if(o){o.taken=flags&1;o.used=flags&2;o.open=flags&4}}
        if(m.b.attack>g.p.attack+.15)Sound.play(({gun:'shot',bow:'bow'})[g.weapon]||'slash');
        if(m.b.hurt>g.p.hurt+.2)Sound.play('hurt');
        Object.assign(g.run,m.run);supplies(m)
      }else if(g.s!==own&&m.plants){
        for(const [i,p] of Object.values(g.s.plots).entries())p.age=m.plants[i]??p.age
      }
   }
   if(m.type==='end'&&g.run){
      sync=null;dash=jump=false;supplies(m);
      let loot={};for(let k of ['wood','iron','stone','core','pass','brassKey','blueprint','lens','spore','herb','med','seed','ammo']){
        if(Number.isInteger(m.loot?.[k])&&m.loot[k]>0)loot[k]=Math.min(m.loot[k],999)
      }
      g.run.candidate=own.queue[0]??null;
      g.settle(!!m.success,String(m.reason).slice(0,24),loot,!!m.rescued)
   }
 }
 function tick(dt,input){
   if(!role||!g.peer)return;
   if(g.guest&&sync){
     for(let [p,q] of [[g.p,sync.b],[g.peer,sync.a]]){
       const a=Math.hypot(p.x-q.x,p.z-q.z)>1.5?1:1-Math.exp(-dt*32);
       const x=p.x+(q.x-p.x)*a,z=p.z+(q.z-p.z)*a;
       const lift=p.y===q.y&&q.lift?p.lift+(q.lift-p.lift)*a:q.lift||0;
       if(p===g.p){
         if(q.vy>0&&!p.lift&&!p.vy)Sound.play('jump');
         if(!lift&&p.vy<-3)Sound.play('land')
       }
       Object.assign(p,q,{x,z,lift});
       if(p===g.p&&input.look&&!input.attack&&p.hp>0){p.dx=input.look.x;p.dz=input.look.z}
     }
   }
   if(!g.guest&&g.t-lastInput>.55)g.remote={};
   // Guest packets run slower than frames. Latch each button until that
   // packet, then latch it again on the host until one physics tick consumes it.
   elapsed+=dt;
   if(g.guest){dash ||= !!input.dash;jump ||= !!input.jump;input.jump=input.dash=false}
   if(elapsed<.055)return;elapsed%=.055;
   if(g.guest){send('input',{...input,scene:g.w.map?.id||'home',dash,jump});dash=jump=false}
   else if(g.coop){
     if(rev!==g.rev&&!g.run)island();
     const r=g.run;
     send('frame',{a:g.p,b:g.peer,hand:g.hand(),day:own.day,minute:own.minute,ally:g.ally,run:r,med:g.coop.bag.med,ammo:g.coop.bag.ammo,
       plants:!r?Object.values(own.plots).map(p=>p.age):null,
       flags:r?g.w.objects.flatMap((o,i)=>(o.taken||o.used||o.open)?[[i,(o.taken?1:0)+(o.used?2:0)+(o.open?4:0)]]:[]):null})
   }
 }
 g.originalSkin=g.skin;g.share=share;g.send=send;
 Net.start(state,receive,notify);
 return tick
};
