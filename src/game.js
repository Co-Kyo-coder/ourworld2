// Simulation runs locally in solo play and on the island owner's client in co-op.
window.Game=(()=>{
 'use strict';
 const {max,min,round:R,hypot,floor,cos,sin}=Math;
 const {db,add,key,afford,dist,recipes,tech,craft}=World;
 const SAVE='tidehaven.island.v1';
 function decode(data){
   const assert=ok=>{if(!ok)throw Error('存档格式无效')};
   assert(data?.version===1);
   for(const [k,v] of Object.entries(World.initial())){
     const a=data[k];assert(a!=null&&typeof a===typeof v&&Array.isArray(a)===Array.isArray(v));
     if(typeof v==='number')assert(Number.isFinite(a)&&a>=0)
   }
   assert(Number.isInteger(data.level)&&data.level<=3&&data.upgrade<=3&&data.minute<1440);
   assert(Object.hasOwn(World.jobs,data.job)&&['sword','gun','bow'].includes(data.weapon));
   assert(data.custom.length<=32);
   data.custom=data.custom.map(v=>Skins.parse(JSON.stringify(v)));
   const valid=i=>Number.isInteger(i)&&i>=0&&i<Skins.builtins.length+data.custom.length;
   assert(valid(data.skin)&&data.queue.every(valid)&&data.friends.every(f=>valid(f.skin)&&['wood','stone','farm'].includes(f.job)));
   const validLoot=b=>b&&Object.entries(b).every(([k,n])=>Object.hasOwn(db,k)&&Number.isSafeInteger(n)&&n>=0);
   assert(validLoot(data.bag)&&data.log.every(a=>a&&validLoot(a.loot)));
   const placed=o=>Number.isFinite(o?.x)&&Number.isFinite(o?.z)&&Math.abs(o.x)<=17&&Math.abs(o.z)<=13;
   assert(data.objects.every(o=>placed(o)&&Object.hasOwn(World.size,o.kind)));
   for(const [id,p] of Object.entries(data.plots))assert(placed(p)&&id===key(p.x,p.z)&&[null,'turnip','herb'].includes(p.plant)&&Number.isFinite(p.age));
   for(const [id,c] of Object.entries(data.edits))assert(/^-?[0-9]+,-?[0-9]+$/.test(id)&&Array.isArray(c)&&c.every((h,i)=>Number.isInteger(h)&&h>=World.bottom&&h<=6&&(!i||h>c[i-1])));
   return data
 }
 function load(){try{return decode(JSON.parse(localStorage.getItem(SAVE)))}catch{return World.initial()}}
 const actor=(x,z,hp=100)=>({x,z,y:0,lift:0,vy:0,dx:.716,dz:.698,leanX:0,leanZ:0,moving:false,attack:0,hurt:0,hp,maxHp:hp,inv:0,energy:100,dash:0});
 const gravity=31.5,jumpSpeed=9;
 function create(canvas){
   const own=load(),view=View.create(canvas),skin=i=>Skins.builtins[i]||own.custom[i-Skins.builtins.length]||Skins.builtins[0];
   let g={s:own,own,task:null,carry:null,w:World.home(own),p:actor(0,1,own.job==='warden'?130:100),view,t:0,run:null,ally:null,peer:null,guest:false,locals:[],hover:null,tool:own.weapon,build:null,weapon:own.weapon,skin,mySkin:skin(own.skin),peerSkin:null,seed:'seed',notice:()=>{},menu:()=>{},dirty:()=>{},share:()=>{},send:()=>{},coop:null,rev:1};
   const msg=(t)=>g.notice(t),snd=id=>Sound.play(id);
   // The tile beside the protected spawn may have been built on or dug out.
   const visitor=()=>actor(g.w.floor(1.2,1)===0&&!g.w.obstacle(1.2,1,.14)?1.2:0,1);
   function save(){
     try{localStorage.setItem(SAVE,JSON.stringify(own))}
     catch{if(!g.failed){g.failed=true;msg('本地存档空间不足，请导出存档备份')}}
   }
   function changed(rebuild=false){
     if(rebuild){g.w=World.home(own);g.rev++}
     save();g.dirty()
   }
   const has=kind=>own.objects.some(o=>o.kind===kind);
   function award(items){
     add(own.bag,items);
     for(const k of ['blueprint','lens'])if(items[k]&&!own.blueprints.includes(k))own.blueprints.push(k)
   }
   function action(name,k){
     if(g.run||g.guest)return;
     let cost;
     switch(name){
       case 'craft':
         if(!Object.hasOwn(craft,k))return;
         if(!has('workshop'))return msg('需要建造工坊');
         if(['gun','ammo'].includes(k)&&!has('factory'))return msg('先建造枪械厂');
         if(k==='bow'&&!has('greenhouse'))return msg('先建造温室');
         if(k==='sword'&&own.upgrade>=3)return msg('短剑已经满级');
         if(['gun','bow'].includes(k)&&own.bag[k])return msg('武器已拥有，可在背包切换');
         cost=craft[k];if(!afford(own.bag,cost))return msg('材料不足');
         add(own.bag,cost,-1);
         if(k==='sword')own.upgrade++;else award({[k]:World.count[k]||1});
         if(['gun','bow','sword'].includes(k))g.tool=own.weapon=k;
         msg(k==='sword'?'短剑强化至 +'+own.upgrade:'制成 '+db[k]+' ×'+(World.count[k]||1));snd('craft');break;
       case 'job':{
         const need=({warden:'workshop',gunner:'factory',ranger:'greenhouse'})[k];
         if(!Object.hasOwn(World.jobs,k)||need&&!has(need))return msg('先建造对应设施');
         own.job=k;g.p.maxHp=k==='warden'?130:100;g.p.hp=g.p.maxHp;
         msg('职业已切换为'+db[k]);snd('craft');break}
       case 'equip':
         if(k!=='sword'&&(!own.bag[k]||!['bow','gun'].includes(k)))return;
         own.weapon=g.tool=k;snd('click');break;
       case 'expand':
         if(own.level>=3)return msg('已完成三次扩建');
         cost=expandCost();if(!afford(own.bag,cost))return msg('扩建材料不足');
         add(own.bag,cost,-1);own.level++;msg('潮水退去，岛屿扩大了');snd('build');changed(true);return;
       case 'sleep':
         {const dawn=own.day+Number(own.minute>=480);advance(55);own.day=dawn;own.minute=480}
         g.p.hp=g.p.maxHp;g.p.energy=100;
         msg('休息至清晨，浇过水的作物已经成熟');snd('heal');break;
       case 'skin':if(!skin(k))return;own.skin=k;g.mySkin=skin(k);break;
       case 'candidate':
         if(own.friends.some(f=>f.skin===k))return;
         if(own.queue.includes(k))own.queue=own.queue.filter(n=>n!==k);else own.queue.unshift(k);
         break;
       case 'priority':own.queue=[k,...own.queue.filter(n=>n!==k)];break;
       case 'worker':{
         const f=own.friends[k];if(!f)return;f.job=({wood:'stone',stone:'farm',farm:'wood'})[f.job];msg('已调整工作');break}
       case 'home':cancelWork();Object.assign(g.p,{x:0,z:1,y:0,dash:0,lift:0,vy:0,leanX:0,leanZ:0});msg('已回到岛心');break;
       default:return
     }
     changed();g.share()
   }
   function expandCost(){return {wood:6+own.level*3,stone:4+own.level*2,...(own.level?{core:own.level}:{})}}
   function advance(dt){
     const s=own;s.clock+=dt;s.minute+=dt*2;
     if(s.minute>=1440){s.minute-=1440;s.day++}
     const farm=s.friends.some(f=>f.job==='farm');
     for(let plot of Object.values(s.plots)){
       if(plot.plant&&farm&&!plot.water){plot.water=true;g.rev++;view.invalidate()}
       if(plot.plant&&plot.water)plot.age=min(38,plot.age+dt*(has('greenhouse')?1.7:1))
     }
     if(s.clock-s.lastWork>=40){
       s.lastWork=s.clock;
       for(let f of s.friends){if(f.job!=='farm')award({[f.job]:2});else award({seed:1})}
       if(s.friends.length)g.dirty();
     }
   }
   function workers(s){
     if(!g.w.home)return;
     if(g.locals.length!==s.friends.length)g.locals=s.friends.map((f,i)=>({...actor(0,1),skin:f.skin,worker:i}));
     for(let [i,f] of g.locals.entries()){
       const r=floor(g.t/5+i*2.63),a=Iso.hash(r,i)*6.28;
       const tx=cos(a)*(2+i%4),tz=1+sin(a)*(2+i%3),dx=tx-f.x,dz=tz-f.z;
       const len=hypot(dx,dz);f.moving=false;
       if(len>.1){
         f.dx=dx/len;f.dz=dz/len;
         move(f,f.dx*g.dt*1.12,f.dz*g.dt*1.12)
       }
     }
   }
   // Work is timed from a button press. Only the impact applies the transaction.
   // Pending actions and held props never enter the island save.
   let apply=null;
   function cancelWork(){
     apply=null;g.task=null;g.confirmBreak=null;
     if(g.carry){Carry.cancel(g);view.invalidate()}
     g.dirty()
   }
   function stage(mode,tool,target,kind,commit,duration=.46,impact=.50){
     const {p}=g,x=target.x,z=target.z,y=target.y??0;
     const len=hypot(x-p.x,z-p.z);
     if(len>.05){p.dx=(x-p.x)/len;p.dz=(z-p.z)/len}
     g.task={mode,tool,kind,x,z,y,dx:p.dx,dz:p.dz,duration,impact,progress:0,hit:false,success:false};
     apply=commit;
   }
   function stepWork(dt){
     const a=g.task;
     if(!a)return;
     if(g.run||g.guest||g.p.hp<=0){cancelWork();return}
     a.progress=min(1,a.progress+dt/a.duration);
     if(!a.hit&&a.progress>=a.impact){
       const fn=apply;apply=null;a.hit=true;
       a.success=fn?fn()===true:true;
       if(a.success&&a.mode==='chop')snd('chop');
       if(a.success&&a.mode==='demolish')snd('break')
     }
     if(a.progress>=1)g.task=null
   }
   function onSurface(p=g.p){
     return p.y>=0&&!g.w.roof(p.x,p.z,p.y)
   }
   function beginWork(tile,right=false,nearby=false){
     if(g.run||g.guest||!tile)return;
     const {w,p,tool}=g,{x,z}=tile;
     if(right&&(tool==='carry'||tool==='hammer')){
       cancelWork();if(tool==='hammer'){g.tool=own.weapon;g.build=null}return
     }
     if(g.task&&!g.task.hit)return;
     if(p.lift||p.vy)return msg('落地后再操作地形和设施');
     if(tool==='carry'&&!nearby){
       if(!g.carry){
         const why=Carry.take(g,tile);if(why)return msg(why);
         view.invalidate();g.dirty();snd('lift');
         stage('take','carry',g.carry,g.carry.kind,null,.32,.5)
       }else{
         const why=Carry.check(g,x,z);if(why)return msg(why);
         const kind=g.carry.kind;
         const y=kind==='block'?(w.get(x,z)?.at(-1)??-1)+1:w.floor(x,z);
         stage('put','carry',{x,z,y},kind,()=>{
           const err=Carry.place(g,x,z);if(err)return msg(err);
           snd('build');return true
         },.48,.68)
       }
       return
     }
     // Only a visible pixel hit can target a prop. The tile underneath
     // a roof or beside a raised block may belong to another layer.
     const o=tile.o;
     if(o!==g.confirmBreak?.o)g.confirmBreak=null;
     const resource=o?.resource?o:null;
     const equipped=['sword','gun','bow'].includes(tool);
     if(resource&&onSurface()&&(equipped||tool==='pick'||nearby)){
       if(dist(resource,p)>2.5)return msg('走近后再采集');
       const wood=['pine','apple','bush'].includes(resource.kind);
       return stage(wood?'chop':'dig',wood?'axe':'pick',resource,resource.kind,()=>collect(resource),.5)
     }
     const plot=own.plots[key(x,z)];
     if(nearby&&plot&&!plot.plant){g.tool=g.seed;return beginWork(plot)}
     if(equipped&&!nearby)return interact(o);
     if(tool==='hammer'&&g.build&&!nearby){
       const issue=World.buildError(own,w,p,g.build,x,z);
       if(issue)return msg(issue);
       return stage('build','hammer',{x,z,y:w.floor(x,z)},g.build,()=>work(tile),.55)
     }
     if(tool==='pick'&&o&&!o.resource&&!nearby&&own.objects.includes(o)){
       if(!onSurface())return msg('请回到地表再拆除设施');
       if(!Carry.canTake(o))return msg('码头和帆船为固定设施');
       if(dist(p,o)>3.3)return msg('请靠近设施');
       if(!o.built&&!decor(o)&&g.confirmBreak?.o!==o){
         g.confirmBreak={o,until:g.t+3};
         return
       }
       g.confirmBreak=null;
       return stage('demolish','pick',o,o.kind,()=>work(tile,right,true),.54)
     }
     if(hypot(x-p.x,z-p.z)>3.3)return msg('距离太远，靠近一些');
     if(!right&&plot?.age>=36&&plot.plant)return stage('harvest','hoe',plot,plot.plant,()=>harvest(plot));
     if(nearby)return interact(o);
     const y=tile.y??w.floor(x,z,p.y)??p.y;
     if(tool==='block'){
       const target=w.get(x,z)?.length?(right?p.y:y+1):0;
       if(!own.bag.block)return msg('草土块不足，可在工坊制作');
       return stage('place',tool,{x,z,y:target},tool,()=>work(tile,right),.44,.68)
     }
     const mode=({pick:'dig',hoe:'hoe',seed:'seed',spore:'seed',water:'water'})[tool];
     if(!mode)return;
     stage(mode,tool,{x,z,y:right&&tool==='pick'?p.y+1:y},tool==='pick'?'block':tool,()=>work(tile,right),.41)
   }
   function useNearby(){
     if(g.run||g.guest)return interact();
     if(g.carry)return msg('请先放下物品，或按 Esc 取消搬运');
     const o=find();
     if(o?.resource||o?.age!=null&&(!o.plant||o.age>=36)){
       return beginWork({...o,o},false,true)
     }
     return interact(o)
   }
   const decor=o=>['lamp','fence','bench','sign'].includes(o?.kind);
   function hand(){
     if(g.run)return null;
     const c=g.carry;
     const held=c?{x:c.x,z:c.z,y:c.y,kind:c.kind}:null;
     if(c?.o?.resource)held.variant=c.o.variant??R(Math.abs(c.x*5+c.z*7))%8;
     return {tool:g.tool,job:g.task,held}
   }
   function select(tool){
     if(tool==='med')return heal();
     if(g.run||g.guest)return;
     cancelWork();
     if(tool==='hammer')return g.menu('build');
     g.build=null;g.tool=tool;g.dirty();snd('click')
   }
   function work(tile,right=false,confirmed=false){
     if(g.guest||g.run||!tile)return;
     const {w,p,tool}=g,s=own,bag=s.bag;
     if(p.lift||p.vy)return msg('落地后再操作地形和设施');
     let {x,z,o}=tile;
     const tunnel=tool==='pick'&&right&&p.y<=-3;
     const below=colTop=>p.y<=-3&&(!right?tile.y<colTop:tunnel&&p.y+2<colTop);
     const resource=o?.resource?o:null;
     if(resource&&onSurface()&&['pick','sword','gun','bow'].includes(tool))return collect(resource);
     if(['sword','gun','bow'].includes(tool))return interact(o);
     const id=key(x,z),plot=s.plots[id],col=w.get(x,z)||[];
     let y=w.floor(x,z,p.y);
     if(tool==='hammer'&&g.build){
       if(right){g.build=null;g.tool=s.weapon;g.dirty();return}
       const err=World.buildError(s,w,p,g.build,x,z);if(err)return msg(err);
       if(g.peer&&World.overlaps(x,z,g.build,g.peer))return msg('好友在这里');
       add(bag,recipes[g.build],-1);s.objects.push({x,z,y,kind:g.build,built:true});msg('建好了'+db[g.build]);snd('build');view.fx({x,z,y});
       g.tool=s.weapon;g.build=null;changed(true);return true
     }
     if(tool==='pick'&&o&&!o.resource){
       if(!s.objects.includes(o)||!onSurface())return;
       if(!recipes[o.kind])return msg('码头和帆船为固定设施');
       if(!o.built&&!decor(o)&&!confirmed)return msg('再次点击确认拆除初始建筑');
       if(dist(o,p)>3.3)return msg('请靠近设施');
       s.objects.splice(s.objects.indexOf(o),1);
       if(o.built||!decor(o))award(recipes[o.kind]);
       if(({gunner:'factory',ranger:'greenhouse',warden:'workshop'})[s.job]===o.kind&&!has(o.kind)){
         s.job='scout';p.maxHp=100;p.hp=min(p.hp,100)
       }
       changed(true);msg('已拆除'+db[o.kind]+(o.built||!decor(o)?'，材料已回收':''));return true
     }
     if(hypot(p.x-x,p.z-z)>3.3)return msg('距离太远，靠近一些');
     if(!right&&p.y>=0&&plot?.plant&&plot.age>=36)return harvest(plot);
     if(s.objects.some(item=>World.overlaps(x,z,'tile',item)&&!(tool==='pick'&&below(item.y)))||x===0&&z===1||x===0&&z>=5&&z<=9)return msg('这里有设施或属于岛心保护区');
     if(tool==='pick'||tool==='block'){
       if(plot&&!(tool==='pick'&&below(plot.y)))return msg('用锄头右键复原农田后再施工');
       if(absMax(x,z)>16||Math.abs(z)>12)return msg('已到海域边界');
       let next=[...col];
       if(tool==='pick'){
         const levels=right?[p.y+1,p.y+2]:[tile.y];
         next=col.filter(h=>h===World.bottom||!levels.includes(h));
         if(next.length===col.length)return msg(right?'这一层已经挖通':'无法再向下挖掘');
         if(g.peer&&R(g.peer.x)===x&&R(g.peer.z)===z)return msg('好友脚下不能挖掘');
         award({block:col.length-next.length,stone:col.length-next.length,...(levels.some(n=>n<0&&Iso.hash(x,z,levels[0])>.58)?{iron:1}:{})});
         snd('dig')
       }else{
         if(!bag.block)return msg('草土块不足，可在工坊制作');
         const h=col.length?(right?p.y:tile.y+1):0;
         if(h>6||h<World.bottom||col.includes(h))return msg('此处无法再堆叠');
         if([p,g.peer].some(a=>a&&R(a.x)===x&&R(a.z)===z&&h>a.y&&h<a.y+(a.lift||0)+3))return msg('不能填埋角色');
         if(!col.length&&![[-1,0],[0,1],[0,-1],[1,0]].some(([dx,dz])=>w.get(x+dx,z+dz)))return msg('请从岸边开始填海');
         if(col.length&&!col.includes(h-1)&&!col.includes(h+1))return msg('请依附相邻方块铺设');
         next.push(h);next.sort((a,b)=>a-b);bag.block--;snd('build')
       }
       s.edits[id]=next;changed(true);p.y=g.w.floor(p.x,p.z,p.y)??0;return true
     }
     if(y==null||y<0||w.roof(x,z,y))return msg('请在地表种植');
     if(tool==='hoe'){
       if(right){if(!plot)return;if(plot.plant)award({[plot.plant==='herb'?'spore':'seed']:1});delete s.plots[id]}
       else{if(plot)return msg('已经是农田了');s.plots[id]={x,z,y,plant:null,age:0,water:false}}
       snd('dig')
     }else if(tool==='seed'||tool==='spore'){
       if(!plot)return msg('先用锄头开垦一格土地');
       if(plot.plant)return msg('这里已有作物');
       if(!bag[tool])return msg('种子不足，可在工坊补充');
       bag[tool]--;plot.plant=tool==='seed'?'turnip':'herb';plot.age=0;snd('plant');msg('播种完成，记得浇水')
     }else if(tool==='water'){
       if(!plot)return msg('请给耕地浇水');
       if(plot.water)return msg('土壤已经湿润');
       plot.water=true;snd('water');view.fx(plot,'#7fefff')
     }else return;
     g.rev++;view.invalidate();changed();return true
   }
   const absMax=(x,z)=>max(Math.abs(x),Math.abs(z));
   function collect(o){
     if(!onSurface()||g.p.lift||g.p.vy)return msg('请在地表采集');
     if(dist(o,g.p)>2.5)return msg('走近后再采集');
     if(!own.objects.includes(o))return;
     let loot={pine:{wood:5,seed:1},apple:{wood:4,turnip:1},rock:{stone:4,iron:1},ore:{stone:2,iron:4},bush:{spore:2,seed:1}}[o.kind];
     if(!loot)return;
     own.objects.splice(own.objects.indexOf(o),1);award(loot);own.harvests++;msg(World.names(loot));snd('dig');changed(true);return true
   }
   function harvest(plot){
     const k=plot.plant;if(!k||plot.age<36)return;
     award({[k]:2,[k==='herb'?'spore':'seed']:1});own.crops++;
     msg('收获 '+db[k]+' ×2，返还种子 ×1');plot.plant=null;plot.age=0;plot.water=false;
     g.rev++;view.invalidate();snd('harvest');changed();return true
   }
   // A voxel indexed by h occupies [h-1,h). Actors need two free cells above
   // their feet. Keep the supporting floor separate from the actual foot height.
   function maxFeet(x,z,y){
     if(!g.w.home)return Infinity;
     const top=g.w.get(x,z)?.find(h=>h>y);
     return top===undefined?Infinity:top-3
   }
   function vertical(p,dt){
     if(!p.vy&&!p.lift)return;
     p.lift+=p.vy*dt-gravity*dt*dt*.5;
     p.vy-=gravity*dt;
     const limit=maxFeet(p.x,p.z,p.y)-p.y;
     if(p.lift>limit){p.lift=limit;p.vy=0}
     if(p.lift<=0){
       if(p===g.p&&p.vy<-3)snd('land');
       p.lift=0;p.vy=0
     }
   }
   function move(p,vx,vz){
     const {w}=g;
     function ok(x,z){
       const feet=p.y+p.lift;
       // World.floor also serves placement, which allows one extra level.
       // Movement may only select a surface already below the actor.
       const y=w.floor(x,z,floor(feet)-1);
       if(y==null||y>feet)return false;
       if(w.home){
         const o=w.obstacle(x,z,.14);
         if(feet>maxFeet(x,z,y)||(o&&feet+2>=o.y))return false;
         if(p.worker!=null&&y!==p.y)return false;
       }
       else{for(let i of [-.18,.18])for(let j of [-.18,.18])if(w.solid(x+i,z+j))return false}
       p.x=x;p.z=z;p.y=y;p.lift=feet-y;return true
     }
     const a=vx&&ok(p.x+vx,p.z),b=vz&&ok(p.x,p.z+vz);p.moving=p.moving||!!(a||b)
   }
   function walk(p,input,dt,job){
     p.inv=max(0,p.inv-dt);p.dash=max(0,p.dash-dt);p.energy=min(100,p.energy+dt*18);
     const jump=input.jump,dash=input.dash;
     input.jump=input.dash=false;
     p.moving=false;
     if(p.hp<=0){p.leanX=p.leanZ=p.lift=p.vy=p.dash=0;return}
     if(!g.run){p.hurt=max(0,p.hurt-dt*5);p.attack=max(0,p.attack-dt*5)}
     const dx=input.x||0,dz=input.z||0,len=hypot(dx,dz),walking=len>.01;
     const lx=input.look?.x||0,lz=input.look?.z||0,look=hypot(lx,lz);
     const fromX=p.x,fromZ=p.z;
     // Facing, travel and the direction of an unsteered dash are independent.
     if(!(g.run&&p.attack>.38&&input.attack&&!input.aim)){
       if(look>.01){p.dx=lx/look;p.dz=lz/look}
       else if(walking){p.dx=dx/len;p.dz=dz/len}
     }
     if(jump&&!p.lift&&!p.vy&&maxFeet(p.x,p.z,p.y)>p.y){
       p.vy=jumpSpeed;if(p===g.p)snd('jump')
     }
     if(dash&&p.energy>=32&&p.dash<=0){
       p.dash=.16;p.energy-=32;p.inv=.34;snd('dash');view.fx(p,'#fff1be',5);
       p.dashX=walking?dx/len:p.dx;p.dashZ=walking?dz/len:p.dz
     }
     const vx=walking?dx/len:p.dashX||0,vz=walking?dz/len:p.dashZ||0;
     const steps=Math.max(1,Math.ceil(dt*90)),step=dt/steps;
     const speed=(p.dash?10:job==='ranger'?4.75:3.95)*step;
     for(let i=0;i<steps;i++){
       vertical(p,step);
       if(walking||p.dash)move(p,vx*speed,vz*speed)
     }
     const blend=1-Math.exp(-dt*(p.dash?26:15));
     const scale=(p.dash?1.72:1)/max(.0001,speed*steps);
     p.leanX+=((p.x-fromX)*scale-p.leanX)*blend;
     p.leanZ+=((p.z-fromZ)*scale-p.leanZ)*blend;
     if(!p.moving&&hypot(p.leanX,p.leanZ)<.005)p.leanX=p.leanZ=0
   }
   function find(p=g.p){
     const other=p===g.p?g.peer:g.p;
     if(g.run&&other&&other.hp<=0&&dist(p,other)<1.9)return {kind:'revive',name:'扶起好友',target:other};
     let closest=null,score=Infinity;
     const items=g.w.objects.slice();
     if(g.w.home&&!onSurface(p))return;
     if(g.w.home)items.push(...Object.values(g.s.plots),...g.locals);
     for(const o of items){
       const k=o.kind;
       if(o.worker==null&&o.age==null&&g.w.home&&['fence','lamp'].includes(k)&&!o.built)continue;
       if(!g.w.home&&!['exit','npc','sign','friend','radio','door','crate'].includes(k))continue;
       if(k==='friend'&&(g.run?.candidate==null||o.taken)||o.open||o.used&&k==='crate'||o.gone)continue;
       const [a,b]=World.size[k]||[.55,.55];
       const d=hypot(max(0,Math.abs(o.x-p.x)-a/2),max(0,Math.abs(o.z-p.z)-b/2));
       if(d>(g.run?1.28:1.05)||Math.abs((o.y||0)-p.y)>1.5)continue;
       if(g.run&&dist(o,p)>1.6)continue;
       if(g.run&&k!=='door'&&[.25,.5,.75].some(t=>g.w.solid(p.x+(o.x-p.x)*t,p.z+(o.z-p.z)*t)))continue;
       const n=d+(o.used?.6:o.resource?.28:0);
       if(n<score){score=n;closest=o}
     }
     return closest
   }
   function label(o){
     if(!o)return '';
     if(o.worker!=null)return '安排工作';
     if(o.age!=null)return !o.plant?'播种':o.age>=36?'收获'+db[o.plant]:!o.water?'给'+db[o.plant]+'浇水':db[o.plant]+' · '+Math.ceil((36-o.age)/(has('greenhouse')?1.7:1))+' 秒后成熟';
     return o.name||({friend:'救援 '+g.skin(g.run?.candidate).name,boat:'出航',dock:'出航',tower:'扩建岛屿',workshop:'制作',cabin:'回屋休息',sign:'查看路牌',bench:'休息',factory:'枪械制作',greenhouse:'查看温室',lamp:'查看路灯',fence:'木栅栏'})[o.kind]||(o.resource?'采集 ':'')+(db[o.kind]||'互动')
   }
   function interact(o,remote=false){
     const p=remote?g.peer:g.p;
     if(!p||p.hp<=0)return;
     if(g.guest){if(g.run)g.send('use');else msg('正在做客，只有岛主可以操作设施');return}
     if(g.run)return encounter(p,find(p));
     if(!o||!g.w.objects.includes(o))o=find();
     if(!o)return msg('靠近物品或设施后按 F');
     if(dist(o,p)>3.4)return msg('请靠近一些');
     if(o.resource)return collect(o);
     if(o.worker!=null)return g.menu('friends');
     if(o.age!=null){
       if(o.age>=36)return harvest(o);
       if(o.water&&o.plant)return msg(label(o));
       g.tool=o.plant?'water':g.seed;return work(o)
     }
     const panel=({boat:'sail',dock:'sail',cabin:'house',tower:'house',workshop:'craft',factory:'craft',greenhouse:'jobs',sign:'help',bench:'house'})[o.kind];
     if(panel)return g.menu(panel);
     msg(o.built?'按 2 拿镐，点击拆除并回收材料':'按 X 搬运，或按 2 拿镐点击拆除')
   }
   function tell(text,sound='loot'){msg(text);snd(sound);if(g.peer)g.send('notice',{text,sound})}
   function encounter(p,o){
     const r=g.run;if(!o)return msg('靠近物资、人物或撤离点');
     if(o.kind==='revive'){Object.assign(o.target,{hp:45,inv:2,lift:0,vy:0,dash:0});tell('队友已重新站起','heal');return}
     if(o.kind==='exit'){
       if(g.peer&&(dist(g.peer,o)>2.4||dist(g.p,o)>2.4||g.peer.hp<=0||g.p.hp<=0))return tell('扶起伙伴，两人都到绿圈再撤离','click');
       if(g.ally&&dist(g.ally,o)>3)return tell('等被救者靠近撤离点','click');
       r.exiting=true;r.timer=2.5;tell('守住撤离点 2.5 秒','open');return
     }
     if(o.kind==='friend'){
       o.taken=true;g.ally={...actor(o.x,o.z,70),skin:r.candidate};tell(skin(r.candidate).name+' 正在跟随，保护伙伴抵达撤离点','rescue');return
     }
     if(o.kind==='door'){
       if(!(r.loot[o.key]||own.bag[o.key]||g.coop?.bag?.[o.key]))return tell(o.hint,'click');
       o.open=true;tell('已开启 '+o.name,'door');return
     }
     if(o.text)tell((o.name?o.name+'　':'')+o.text,'open');
     if(o.used)return;
     o.used=true;
     if(o.loot){add(r.loot,o.loot);tell(World.names(o.loot));view.fx(o)}
     if(o.alarm)for(let [x,z] of o.alarm)Combat.spawn(r.c,x,z);
     g.dirty()
   }
   function heal(remote=false){
     if(g.guest){if(g.run)g.send('heal');return}
     const p=remote?g.peer:g.p,bag=remote?g.coop?.bag:own.bag;
     if(!p||!bag||p.hp<=0)return;
     if(p.hp>=p.maxHp)return !remote&&msg('生命已满');
     if(!bag.med)return !remote&&msg('没有药膏，用白萝卜在工坊制作');
     p.hp=min(p.maxHp,p.hp+45);bag.med--;view.fx(p,'#7effc7');snd('heal');changed()
   }
   function start(map,guest=false){
     if(g.run||g.guest&&!guest)return;
     if(!guest&&g.peer&&!g.coop)return msg('等待好友准备完毕');
     cancelWork();g.w=World.raid(map);g.ally=null;g.locals=[];g.build=null;g.tool=own.weapon;
     g.p=actor(...map.spawn,own.job==='warden'?130:100);
     if(g.peer){g.peer=actor(map.spawn[0]+.65,map.spawn[1],g.coop?.job==='warden'?130:100);g.remote={}}
     const r=g.run={c:Combat.create(map),loot:{},drops:[],candidate:own.queue[0]??null,exiting:false,timer:0,seconds:0};
     for(const o of g.w.objects)if(o.kind==='friend'&&r.candidate==null)o.taken=true;
     own.raids++;g.menu('');Sound.scene(map.theme);snd('depart');msg(map.hint);changed();
     if(g.peer&&!guest){
       if(r.candidate>=Skins.builtins.length)g.send('model',{id:r.candidate,skin:skin(r.candidate)});
       g.send('start',{map:map.id,candidate:r.candidate})
     }
   }
   function finish(success,reason,fromHost=false){
     const r=g.run;if(!r)return;
     const rescued=!!(success&&g.ally?.hp>0);
     if(!fromHost&&g.peer)g.send('end',{success,reason,loot:r.loot,rescued,med:g.coop.bag.med,ammo:g.coop.bag.ammo});
     settle(success,reason,r.loot,rescued)
   }
   function settle(success,reason,loot,rescued){
     if(!g.run)return;
     const id=g.w.map.id,candidate=g.run.candidate;
     let friend='';
     if(success){
       own.returned++;award(loot);if(!own.cleared.includes(id))own.cleared.push(id);
       if(rescued&&candidate!=null&&!own.friends.some(f=>f.skin===candidate)){
         own.friends.push({skin:candidate,job:'wood'});friend=skin(candidate).name;
         own.queue=own.queue.filter(n=>n!==candidate)
       }
     }
     own.log.unshift({success,reason,loot,friend,map:g.w.map.name});own.log.length=min(8,own.log.length);
     g.ally=null;g.run=null;g.p=actor(0,1,own.job==='warden'?130:100);
     g.w=World.home(g.s);g.rev++;g.tool=own.weapon;g.weapon=own.weapon;g.locals=[];
     if(g.peer){g.peer=visitor();g.remote={}}
     Sound.scene('home');snd(success?'success':'fail');changed();g.menu('result');g.share()
   }
   function tick(dt,input){
     g.t+=dt;g.dt=dt;
     if(g.confirmBreak&&(g.confirmBreak.until<g.t||dist(g.p,g.confirmBreak.o)>3.3))g.confirmBreak=null;
     if(g.guest){workers(g.s);return}
     advance(dt);
     walk(g.p,input,dt,own.job);
     stepWork(dt);
     if(g.peer)walk(g.peer,g.remote||{},dt,g.coop?.job);
     if(!g.run){workers(own);return}
     const r=g.run;r.seconds+=dt;
     function env(p,control,profile){
       return {player:p,friend:g.ally,solid:g.w.solid,attack:control.attack,aim:control.aim,weapon:profile.weapon,job:profile.job,level:profile.upgrade,bag:profile.bag,notify:msg,sound:snd,
         drop:(x,z,loot)=>{if(profile.job==='scout')loot.iron=(loot.iron||0)+1;r.drops.push({x,z,loot})}}
     }
     const e=env(g.p,input,own);
     if(g.peer&&g.coop)e.partner=env(g.peer,g.remote||{},g.coop);
     Combat.step(r.c,dt,e);g.weapon=r.c.weapon;g.peerWeapon=r.c.weapon2;
     if(g.ally?.hp<=0){g.ally=null;tell('被救者倒下了，本次无法带回。下次可以再次救援','fail')}
     if(g.p.hp<=0&&(!g.peer||g.peer.hp<=0))return finish(false,'战斗中倒下');
     for(const d of r.drops)if([g.p,g.peer].some(a=>a&&a.hp>0&&dist(a,d)<1.12)){
       add(r.loot,d.loot);d.gone=true;snd('loot');view.fx(d);g.dirty()
     }
     r.drops=r.drops.filter(d=>!d.gone);
     if(r.exiting){
       const [x,z]=g.w.map.exit;
       if([g.p,g.peer,g.ally].some(a=>a&&(a.hp<=0||dist(a,{x,z})>(a===g.ally?3:2.4)))){r.exiting=false;tell('已离开撤离区域','click')}
       else if((r.timer-=dt)<=0)finish(true,'安全撤离')
     }
   }
   return Object.assign(g,{action,save,has,award,changed,expandCost,select,work,beginWork,useNearby,cancelWork,hand,interact,find,label,heal,start,finish,settle,tick,actor,visitor})
 }
 return {create,SAVE,decode}
})();
