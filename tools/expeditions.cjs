// Authoring tool only. Regenerate the two built-in expeditions with
// node tools/expeditions.cjs. The shipped game reads the resulting JSON.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {abs,min,max,hypot,sin,cos,round}=Math;
function plan(info,seed){
  const {w,h,spawn,exit}=info,grid=Array.from({length:h},()=>Array(w).fill('~'));
  const objects=[],enemies=[],places=[],used=new Set([String(spawn),String(exit)]);
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const inside=(x,z)=>x>0&&z>0&&x<w-1&&z<h-1;
  const empty=(x,z)=>inside(x,z)&&'.:=i'.includes(grid[z][x])&&!used.has(x+','+z);
  function put(kind,x,z,extra={}){
    if(!empty(x,z))throw Error([info.id,kind,x,z]);
    used.add(x+','+z);objects.push({kind,x,z,...extra});
    for(const p of extra.alarm||[])used.add(String(p))
  }
  function enemy(kind,x,z){
    if(!empty(x,z))throw Error([info.id,kind,x,z]);
    used.add(x+','+z);enemies.push({kind,x,z})
  }
  function rect(x0,z0,x1,z1,c){
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)grid[z][x]=c
  }
  // Overlapping headlands, coves, calderas and rock spurs. Warp the outline
  // in world coordinates so neighbouring lobes share a continuous coastline.
  function island(cx,cz,a,b,c='.'){
    for(let z=max(1,cz-b-9);z<=min(h-2,cz+b+9);z++)for(let x=max(1,cx-a-9);x<=min(w-2,cx+a+9);x++){
      const u=x+3.1*sin(z*.18)+1.7*cos(x*.31+z*.13)+.7*sin(z*.77);
      const v=z+3.5*cos(x*.14)+2*sin(x*.4+z*.09)+.8*cos(x*.67-z*.3);
      if(((u-cx)/a)**2+((v-cz)/b)**2<1)grid[z][x]=c
    }
  }
  const peaks=[],lamps=[],reserved=[];
  const shapes=(list,c)=>list.forEach(p=>{
    island(...p,c);
    if(c==='^')peaks.push(p)
  });
  // A station shares the outdoor grid. Leave the old south threshold in
  // place and extend the living quarters back into the hill.
  // Five bays per side, from the back wall to the entrance. B/b form
  // a cot, S shelving, T a stove, A first aid, L supplies, X a lab bench.
  const stations={
    28: ['白帆湾地面站','weather',0,'Bb.TA','SX..L'],
    74: ['守桥人观测站','weather',1,'SL.XA','BbT.S'],
    44: ['旧气象台值班室','relay',0,'SX.TL','Bb.SA'],
    148:['东岭冰川实验室','ice',1,'BbS.L','S.XTA'],
    215:['港湾搜救站','rescue',2,'Bb.LS','SAX.T'],
    205:['军械库测风站','wind',0,'SL.TX','BbS.A'],
  };
  const labs={
    weather:['microscope','冰芯分析台','切片里有一层火山灰，样本槽内还留着矿物。',{iron:2}],
    relay:['receiver','短波接收机','电台正在重播旧气象台的呼号，取下备用调谐器。',{core:1}],
    ice:['freezer','低温样品仓','样本仓已解除低温锁，可以取出金属样芯。',{iron:3,core:1}],
    rescue:['monitor','生命监护仪','急救推车下层备有敷料和药草。',{med:2,herb:2}],
    wind:['dynamo','发电机检修台','从备用转子中拆下铜绕组和配件。',{iron:4,ammo:3}]
  };
  function station(x,z){
    const [name,role,kit,left,right]=stations[x];
    // Keep a snow apron clear of ice cliffs so the room stays readable
    // when the camera swings around to the uphill side.
    for(let j=z-6;j<=z+6;j++)for(let i=x-6;i<=x+6;i++){
      if(grid[j][i]==='^')grid[j][i]='.'
    }
    for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
      const a=x+i,b=z+j;
      if(used.has(a+','+b)||grid[b][a]==='H')throw Error('occupied station '+[x,z,a,b]);
      grid[b][a]=Math.abs(i)===3||j===-3||j===3&&i!==0?'H':'i'
    }
    put('station',x,z,{name,role,kit});
    put('recorder',x,z-2,{name:'自动气象记录仪',text:[
      '风向转西北，气压持续下降。去旧气象台收听值班电台。',
      '山口阵风增强。风蚀岭的雷达仍在传回地下站的观测信号。',
      '积雪深度接近警戒线。沿路灯绕开冰崖，向东南的曙光港撤离。'
    ][kit],loot:{}});
    const [instrument,title,text,loot]=labs[role];
    const supplies={weather:{med:1,ammo:5},relay:{ammo:6,iron:1},ice:{herb:2,iron:1},rescue:{med:1,herb:2},wind:{ammo:9,iron:2}};
    for(const [dx,bays] of [[-2,left],[2,right]])for(const [j,id] of [...bays].entries()){
      const slot=(kind,info)=>put(kind,x+dx,z+j-2,info);
      if(id==='X')slot(instrument,{name:title,text,loot});
      if(id==='L')slot('locker',{name:'搜查补给柜',loot:supplies[role]});
      if(id==='A')slot('firstaid',{name:'搜查急救箱',loot:kit===1?{med:2}:{med:1,herb:1}});
      const prop={S:'shelf',B:'bunk',b:'bedfoot',T:'heater'}[id];
      if(prop)slot(prop)
    }
  }
  // The smaller domes, harbor sheds and watchposts stand on solid pads.
  function site(x,z,kind='station'){
    if(kind==='station')return station(x,z-2);
    for(let j=z-1;j<=z+1;j++)for(let i=x-1;i<=x+1;i++){
      if(used.has(i+','+j))throw Error('occupied pad '+[x,z,i,j]);
      grid[j][i]='H'
    }
    grid[z][x]='.';put(kind,x,z)
  }
  // Keep the entire playable surface level. Only impassable ice and rock
  // rise above it, with low edges so peaks do not bury the adjacent path.
  function elevation(){
    const snow=info.theme==='snow',peak=snow?12:7;
    const depth=Uint8Array.from(grid.flat(),c=>c==='^'?peak:0);
    for(const sign of [1,-1]){
      const step=w*sign;
      for(let z=1;z<h-1;z++)for(let x=1;x<w-1;x++){
        const i=sign>0?z*w+x:depth.length-1-z*w-x;
        if(depth[i])depth[i]=min(depth[i],1+min(depth[i-sign],depth[i-step],depth[i-step-1],depth[i-step+1]))
      }
    }
    return grid.map((row,z)=>row.map((cell,x)=>{
      if(cell!=='^')return '0';
      let crown=0;
      for(const [u,v,a,b] of peaks){
        const dx=(x-u+sin(z*.71)*.75)/a,dz=(z-v+cos(x*.83)*.75)/b;
        crown=max(crown,1-hypot(dx,dz),.79-hypot(dx+.53,dz-.25),.65-hypot(dx-.46,dz+.53))
      }
      const height=1+round(crown*(peak+2)+.37*sin(x*2+z));
      const d=depth[z*w+x];
      return min(peak,d===1?1:d*2,height).toString(36)
    }).join(''))
  }
  function trail(points,r=1){
    let distance=0;
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[u,v]=points[i],length=hypot(u-x,v-z),n=Math.ceil(length);
      for(let j=0;j<=n;j++){
        const a=round(x+(u-x)*j/n),b=round(z+(v-z)*j/n);
        for(let dz=-r;dz<=r;dz++)for(let dx=-r;dx<=r;dx++){
          const row=grid[b+dz],k=a+dx;
          row[k]='~='.includes(row[k])?'=':':'
        }
        if(distance<=0){lamps.push([a,b]);distance=7}
        distance-=length/n
      }
    }
  }
  function base(x,z,name){
    places.push({x,z,name});
    for(let i=-6;i<=6;i++)for(let j=-6;j<=6;j++){
      if(i*i+j*j<39&&grid[z+j][x+i]!==':')grid[z+j][x+i]='.'
    }
  }
  function vault(x,z,key,name,hint,box,loot){
    reserved.push([x,z]);
    rect(x-7,z-12,x+7,z,'#');rect(x-6,z-11,x+6,z-1,'.');
    grid[z][x]=':';put('door',x,z,{key,name,hint});
    put('crate',info.theme==='snow'?x-2:x,z-6,{name:box,loot});
    site(x-6,z-1,'watchpost');
    if(info.theme==='snow')site(x+4,z-6);
    else site(x+5,z-9,'boathouse');
    for(const [dx,dz] of [[2,1],[-2,-3],[info.theme==='snow'?-2:2,-8]])put('lamp',x+dx,z+dz);
    enemy('guard',x-4,z-7)
  }
  function finish(){
    if(info.theme!=='lab'){
      // Light main routes without obstructing them. Reserve all landing
      // pads, objective cells and alarm spawns before placing any foliage.
      const lights=objects.filter(o=>o.kind==='lamp');
      for(const [x,z] of lamps){
        if(lights.some(o=>hypot(o.x-x,o.z-z)<5))continue;
        for(const [dx,dz] of [[1,1],[-1,1],[1,-1],[-1,-1],[0,0]]){
          if(!empty(x+dx,z+dz)||grid[z+dz][x+dx]==='i')continue;
          put('lamp',x+dx,z+dz);lights.push(objects.at(-1));break
        }
      }
      const [sx,sz]=spawn;
      const safe=objects.filter(o=>['hatch','door','friend','npc','radio','crate','station'].includes(o.kind));
      for(let z=1;z<h-1;z++)for(let x=1;x<w-1;x++){
        if(grid[z][x]!=='.'||!empty(x,z)||hypot(sx-x,sz-z)<6||hypot(exit[0]-x,exit[1]-z)<6)continue;
        const ridge=sin(.13*x+.081*z)+cos(.28*z-.17*x)+sin(.37*x+.29*z);
        if(random()>(ridge>.55?.21:ridge<-.75?.024:.076))continue;
        if(safe.some(o=>max(abs(o.x-x),abs(o.z-z))<(o.kind==='station'?6:3)))continue;
        if(reserved.some(([u,v])=>abs(x-u)<8&&z>=v-12&&z<=v))continue;
        const v=random();
        put(v<.08?'ore':v<.28?'rock':info.theme==='snow'?'pine':v<.44?'bush':v<.71?'apple':'pine',x,z)
      }
    }
    // Place a reading light on the same side of a wall as each interaction.
    {
      for(const o of [...objects,{kind:'exit',x:exit[0],z:exit[1]}]){
        if(!['door','stairs','hatch','npc','sign','radio','friend','crate','console','exit','lift'].includes(o.kind))continue;
        const {x,z}=o;
        if(objects.some(l=>l.kind==='lamp'&&hypot(l.x-x,l.z-z)<2.25))continue;
        for(const [a,b] of [[1,0],[-1,0],[0,-1],[0,1],[1,1],[-1,1],[1,-1],[-1,-1],[0,2]]){
          if(empty(x+a,z+b)){put('lamp',x+a,z+b,{low:true});break}
        }
      }
    }
    const terrain=info.theme==='lab'?{}:{elevation:elevation()};
    return {...info,layout:2,grid:grid.map(r=>r.join('')),...terrain,places,objects,enemies}
  }
  // Free-standing interiors use the expedition collision grid, including windows and doors.
  function room(x,z,w,d,name,style='shop',floor='i'){
    rect(x-w,z-d,x+w,z+d,'#');
    rect(x-w+1,z-d+1,x+w-1,z+d-1,floor);
    for(const s of [-1,1])put('prop',x+s*(w-1),z-d+1,{model:style});
    rect(x-1,z+d,x+1,z+d,':');
    put('sign',x+2,z+d+1,{name,text:'入口在左侧。'});
  }
  function scatter(kind,x,z,range=6){
    for(let r=0;r<=range;r++)for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
      if(max(abs(i),abs(j))!==r||!empty(x+i,z+j))continue;
      if(kind==='ore')put(kind,x+i,z+j);else enemy(kind,x+i,z+j);
      return
    }
    throw Error('No spot for '+kind+' '+x+' '+z)
  }
  return {grid,shapes,rect,trail,base,put,enemy,vault,site,finish,places,room,scatter,objects,used,empty}

}

function institute(){
  const m=plan({id:'isobar',name:'地下气象研究院',theme:'lab',w:61,h:51,
    subtitle:'等压线计划 · 地下三层',hint:'启动西翼风洞和东翼气压舱，击败北侧的「霜眼」后取走档案。从南侧升降机返回地面。',spawn:[30,44],exit:[30,47]},17);
  const {rect,grid,put,enemy,places}=m;
  // Carve rooms and connecting service galleries, then line the exposed
  // perimeter with concrete. Each wing has a loop back to the central hall.
  for(const r of [[23,3,37,13],[22,19,38,34],[25,40,35,48],
    [3,9,15,22],[45,9,57,22],[4,29,15,41],[45,29,56,41]])rect(...r,'.');
  for(const r of [[29,14,31,18],[29,35,31,39],[8,23,10,28],[50,23,52,28],
    [16,19,21,21],[39,19,44,21],[16,31,21,33],[39,31,44,33],
    [12,38,26,40],[34,38,48,40],[28,22,32,31],[5,13,13,14],[48,13,54,14]])rect(...r,':');
  for(let z=1;z<50;z++)for(let x=1;x<60;x++){
    if(grid[z][x]!=='~')continue;
    if([-1,0,1].some(i=>[-1,0,1].some(j=>'.:'.includes(grid[z+i][x+j]))))grid[z][x]='#'
  }
  rect(29,14,31,14,'#');grid[14][30]=':';
  // An illuminated octagonal platform inside the archive.
  for(let z=5;z<=12;z++){
    const half=Math.min(5,3+Math.min(z-5,12-z));
    rect(30-half,z,30+half,z,':')
  }
  for(const [x,z] of [[25,22],[35,22],[25,30],[35,30],[7,33],[52,33]])rect(x,z,x+1,z+1,'#');
  for(const [x,z,name] of [[9,14,'风洞实验室'],[51,14,'气压舱'],[30,7,'档案库'],[30,27,'预报大厅'],[9,35,'冷库'],[51,35,'机房']])places.push({x,z,name});
  put('door',30,14,{name:'双路联锁门',key:'signal',hint:'两翼的仪器都上线后才能解除联锁。'});
  put('console',8,12,{name:'西翼 · 风洞控制台',text:'风速计恢复，北墙的联锁灯亮起。',alarm:[[12,18],[8,20]]});
  put('console',52,12,{name:'东翼 · 气压记录器',text:'压力曲线出现第二个风眼。档案库守卫「霜眼」进入待命状态。',alarm:[[47,18],[53,20]]});
  // Keep the archive chest clear of the guardian's wreck and search radius.
  put('crate',30,4,{name:'封存的风暴档案',text:'最后一张等压线图，标出了风暴中唯一的安全航道。',loot:{weatherLog:1,core:5,iron:14,ammo:36}});
  put('crate',7,37,{name:'低温药品箱',loot:{med:5,herb:6}});
  put('crate',53,37,{name:'工程工具箱',loot:{iron:8,ammo:18}});
  put('sign',32,43,{name:'疏散图',text:'西翼测风，东翼测压。先恢复两路信号，再去北侧档案库。'});
  put('radar',30,24);put('fan',8,10);put('fan',12,10);
  put('radio',30,27,{name:'预报大厅 · 最后一班',text:'地面听得见吗？气压还在下降。把图带出去，别让船队穿过第二个风眼。',loot:{med:2,core:1}});
  for(const [x,z] of [[30,42],[30,36],[30,30],[30,23],[30,17],[30,11],[30,5],[33,46],
    [25,5],[35,5],[25,11],[35,11],[28,8],[32,8],
    [24,26],[36,26],[24,20],[36,20],[24,32],[36,32],[18,20],[42,20],[18,32],[42,32],
    [12,20],[48,20],[8,19],[52,19],[8,13],[52,13],[10,25],[50,25],[10,31],[50,31],
    [9,37],[51,37],[14,39],[46,39],[20,39],[40,39],[26,39],[34,39],[12,11],[48,11]])put('lamp',x,z);
  for(const [x,z] of [[12,16],[6,16],[48,16],[54,16],[24,24],[36,24],[26,7],[34,7],[49,35],[53,35],[6,35],[10,35],[27,43],[33,43]])put('tank',x,z);
  for(const [x,z,k] of [[26,26,'guard'],[34,26,'drone'],[9,18,'crawler'],[51,18,'drone'],[9,32,'crawler'],[51,32,'guard'],[30,9,'frostEye']])enemy(k,x,z);
  return m.finish()
}

function snow(){
  const m=plan({id:'snowpost',name:'雪松哨站',theme:'snow',w:256,h:208,
    subtitle:'沿极光海峡穿过雪松林。北方的气象台还在发出求救信号。',
    hint:'沿南桥向东抵达曙光港，北上可找守桥人。西北气象台藏有失踪航线的线索。',spawn:[32,164],exit:[225,173]},20891);
  const {shapes,base,trail,put,enemy,vault}=m;
  // The fjord divides a western forest peninsula, an alpine spine and the eastern garrison.
  shapes([[44,159,38,35],[48,115,38,51],[53,65,32,45],[80,42,36,29],[121,58,33,40],
    [105,111,32,30],[114,154,39,31],[160,94,37,30],[175,51,40,35],[212,57,28,36],
    [221,108,25,60],[193,152,48,30],[218,170,24,22]]);
  shapes([[74,83,18,21],[88,177,13,25],[150,141,8,19],[198,119,13,22],[165,69,12,6],[26,105,14,9]],'~');
  shapes([[38,66,9,9],[79,59,8,9],[115,37,13,6],[56,153,10,8],[43,110,8,7],
    [152,105,12,8],[134,79,8,6],[152,45,7,14],[186,33,10,6],[219,87,10,10],
    [183,131,6,9],[203,164,8,6],[229,131,6,11],[84,132,7,6]],'^');
  for(const a of [[32,164,'白帆湾'],[74,112,'守桥人营地'],[44,53,'旧气象台'],[83,38,'风蚀岭'],[116,166,'冰湖南岸'],
    [145,91,'断冰峡'],[201,57,'军械库'],[179,110,'白桦渡'],[225,173,'曙光港']])base(...a);
  trail([[32,164],[40,142],[55,128],[74,112],[73,97],[42,82],[44,53],[65,37],[83,38],[101,43],[117,27],[158,31],[186,52],[192,61],[201,60]]);
  trail([[32,164],[54,173],[71,161],[98,164],[116,166],[151,164],[175,151],[195,145],[212,160],[218,170],[225,173]],2);
  trail([[74,112],[86,114],[100,114],[115,108],[135,91],[145,91],[168,86],[179,110],[201,133],[212,160]]);
  trail([[54,172],[55,128],[89,126],[100,114],[115,137],[116,166]]);
  trail([[168,86],[173,50],[192,61],[221,61],[234,90],[224,119],[212,160]]);
  trail([[83,38],[87,64],[95,94],[100,114]]);
  trail([[145,91],[151,118],[137,138],[129,149]]);
  m.site(37,76,'dome');
  put('sign',35,78,{name:'雪线站',text:'穿过山口，沿北侧灯带找到旧气象台。'});
  m.places.push({x:37,z:76,name:'雪线站'});
  vault(201,57,'brassKey','哨站军械库','向守桥人阿岑领取黄铜钥匙。','哨长的保管箱',{blueprint:1,core:1,pass:1,iron:4,spore:3});
  put('crate',34,163,{name:'登岸补给',loot:{med:3,iron:2,ammo:12}});
  put('crate',37,78,{name:'高山观测站 · 救援物资',loot:{med:3,core:2,ammo:16}});
  put('sign',34,167,{text:'东行沿南栈桥去曙光港。北上穿过林场找阿岑，向东过桥可到宿舍。'});
  put('npc',72,112,{name:'守桥人 · 阿岑',text:'昨晚旧气象台又在重播那段求救录音。十二年了，里面还说着明早就来换班。\n要去调查，先到东北的军械库补给。黄铜钥匙能开那扇门。',giftText:'我得留下来守桥。钥匙和两份药膏，我放在你脚边了。',loot:{brassKey:1,med:2}});
  put('radio',42,53,{name:'旧气象台',grant:'well',text:'旧录音：风蚀岭的雷达还在转。雷达东南有一块带黄黑条纹的井盖。把最后一张图带出去。',loot:{core:1,iron:3},alarm:[[48,55],[39,50]]});
  put('radar',40,52);put('radar',81,36);put('hatch',84,39,{name:'打开检修井盖'});
  put('sign',88,37,{text:'B3　非值班人员请勿搭乘检修升降机。'});
  put('friend',217,170,{keyNpc:'herbalist'});
  m.site(28,158);m.site(44,51);m.site(74,110);m.site(148,36);m.site(215,182);
  put('sign',26,160,{name:'白帆湾地面站',text:'红屋顶朝南开门。按 F 取用药品和弹药。'});
  put('lamp',32,160);put('lamp',35,166);
  const {rect,room,scatter}=m;
  const cabin=(x,z,name,style,loot)=>{
    rect(x-5,z-5,x+5,z+5,'.');room(x,z,4,3,name,style);
    put('crate',x-2,z,{name,loot});put('prop',x+2,z,{model:style});
    put('lamp',x-3,z+4)
  };
  cabin(26,128,'猎人木屋 · 猎具箱','lodge',{herb:5,stoneArrow:12});
  cabin(61,137,'雪松锯木场','timber',{wood:18,wire:2});
  cabin(92,121,'越冬宿舍 · 私人衣柜','lodge',{med:2,seed:4});
  cabin(105,117,'科考队食堂','cafe',{turnip:5,herb:3});
  cabin(94,107,'旧图书室','books',{wire:3,core:1});
  cabin(177,42,'驻军营房','barracks',{ammo:16,shell:6});
  cabin(163,58,'靶场器械库','barracks',{iron:6,stoneArrow:15});
  cabin(207,151,'安置点 · 救济物资','clinic',{med:3,herb:6});
  put('sign',94,119,{name:'宿舍便签',text:'蛋糕藏在食堂第二层柜子里。等最后一个观测员回来再点蜡烛。'});
  // A snowy shelf cuts into the cliff. Two entrances connect the adit to the road.
  rect(111,50,139,69,'^');
  rect(114,52,136,66,'i');rect(120,61,123,73,':');rect(108,56,116,59,':');
  rect(125,55,128,60,'^');rect(117,61,118,63,'^');
  m.trail([[108,57],[103,43]]);m.trail([[122,73],[132,86],[145,91]]);
  for(const x of [116,121,127,133])for(const z of [53,65])put('lamp',x,z);
  for(let i=0;i<14;i++)put('ore',115+i*1, i%2?52:66);
  for(const z of [54,56,58,60,62])put('ore',136,z);
  put('radio',115,57,{name:'矿井配电柜',text:'电力恢复，北壁的钻机重新转动。',loot:{wire:4,ironOre:8},alarm:[[131,57],[130,63]]});
  put('crate',134,54,{name:'深层矿样',loot:{ironOre:15,core:2}});
  put('sign',121,71,{text:'白岩矿井 · 南巷通往断冰峡，西口通往风蚀岭。'});
  // A downed turboprop on fractured lake ice. Walk between the broken fuselage sections.
  rect(101,141,131,160,':');

  for(const [x,z,model] of [[110,149,'cockpit'],[114,149,'wing'],[122,149,'tail'],[111,155,'debris'],[125,155,'debris']])
    put('prop',x,z,{model});
  put('crate',118,149,{name:'运输机 · 空投舱',loot:{ammo:22,core:2,med:2}});
  put('sign',108,151,{name:'飞行记录',text:'最后一次通话：别往第二个风眼飞。重复，立刻返航！'});
  put('crate',126,151,{name:'飞行员的随身包',loot:{wire:3,iron:4}});
  for(const [x,z,name] of [[38,128,'雪松林场'],[100,114,'科考生活区'],[121,58,'白岩矿井'],[115,149,'冰湖残骸'],[169,48,'驻军营地']])m.places.push({x,z,name});
  // The approach from the southern bridge stays open below the lake.
  const packs={
    crawler:[[39,169],[52,87],[75,118],[145,91],[94,129],[171,146],[213,174],[127,86],[220,134]],
    drone:[[79,113],[54,70],[148,32],[201,69],[214,166],[180,112]],
    guard:[[179,81],[165,153],[230,94]],security:[[89,119],[100,105],[190,57],[161,64],[207,160],[70,142]],
    repair:[[96,125],[196,64],[161,79],[81,35]],
    wolf:[[44,133],[41,135],[39,130],[57,109],[62,112],[110,145],[114,145],[131,156],[92,153]],
    boar:[[48,139],[61,115],[86,130],[68,151],[192,149]],
    owl:[[58,95],[76,139],[122,158],[45,66],[189,119]],
    hound:[[170,51],[185,51],[197,66],[200,63],[227,96],[168,82]],
    sled:[[84,117],[155,87],[222,119],[137,155]],
    sniper:[[150,34],[81,43],[211,53],[178,70]],
    bear:[[148,95],[130,71]],plow:[[106,58],[182,115]],suppressor:[[176,52],[211,61]],
    alpha:[[120,145]],hare:[[48,160],[62,131],[54,113]],deer:[[83,134],[51,124],[96,149]]
  };
  for(const [kind,spots] of Object.entries(packs))for(const [x,z] of spots)scatter(kind,x,z,14);
  put('crate',195,145,{name:'雪橇补给',loot:{med:2,ammo:8}});
  put('crate',166,86,{name:'峡谷搜救箱',loot:{iron:3,herb:5}});
  put('crate',137,92,{name:'登山队营地',loot:{ammo:14,wire:4}});
  for(const [x,z] of [[84,41],[225,173]])for(let i=-1;i<=1;i++)m.used.add([x+i,z].join());
  m.trail([[74,35],[68,23],[68,20]],1);m.trail([[116,166],[123,183]],1);
  put('exit',68,20,{name:'北岸救援艇'});put('exit',123,183,{name:'南湾浮桥'});
  const map=m.finish();
  map.events=[
    {x:24,z:128,name:'猎人木屋',loot:{herb:6,med:2}},
    {x:90,z:121,name:'越冬宿舍',loot:{seed:8,med:3}},
    {x:205,z:151,name:'安置点',loot:{core:2,wire:4}},
    {x:175,z:42,name:'驻军营房',hot:true,loot:{ammo:24,core:3}},
    {x:134,z:54,name:'白岩矿井',hot:true,loot:{ironOre:16,core:3}},
    {x:118,z:149,name:'冰湖残骸',hot:true,loot:{med:4,core:3}}
  ];
  map.crossings=[[58,88,93,'雪线冰桥'],[184,108,206,'白桦浮冰'],[143,134,161,'南峡冰桥']];
  map.ice=[101,141,131,160];
  return {...map,returnAt:[84,41],basement:institute()}
}
function quarantine(){
  const m=plan({id:'quarantine',name:'地下隔离中心',theme:'lab',w:69,h:61,
    subtitle:'第七码头 · 收容区',hint:'在病房与机房分别解除封锁。北侧是收容区，击败典狱长可从应急通道撤离。',spawn:[34,54],exit:[34,57]},28);
  const {rect,grid,put,enemy,places}=m;
  for(const r of [[22,3,46,21],[25,26,43,49],[29,48,39,58],[4,24,17,53],[51,24,64,53]])rect(...r,'.');
  for(const r of [[33,21,35,30],[15,29,52,32],[14,44,54,46],[33,30,35,55]])rect(...r,':');
  for(let z=1;z<60;z++)for(let x=1;x<68;x++)if(grid[z][x]==='~'&&[-1,0,1].some(i=>[-1,0,1].some(j=>'.:'.includes(grid[z+j][x+i]))))grid[z][x]='#';
  rect(33,23,35,23,'#');grid[23][34]=':';
  put('door',34,23,{name:'收容区闸门',key:'signal',hint:'需要病房、机房两侧授权。'});
  put('console',8,27,{name:'西翼病房',text:'医疗封锁解除。病床清点，空床 417 张。',alarm:[[13,29],[9,31]]});
  put('console',60,27,{name:'东翼机房',text:'安保封锁解除。收容程序已启动。',alarm:[[56,29],[60,31]]});
  for(const [x,z,name] of [[9,38,'隔离病房'],[57,38,'机械控制室'],[34,13,'中央收容区'],[34,47,'消毒大厅']])places.push({x,z,name});
  for(const z of [26,34,38,42,49])for(const x of [6,15,53,62])put('prop',x,z,{model:x<30?'cot':'engine'});
  for(const z of [5,19,27,38,47])for(const x of [26,42])put('lamp',x,z);
  for(const x of [28,40])for(const z of [9,16])put('tank',x,z);
  put('exit',43,6,{name:'应急逃生舱',requires:'clear'});
  put('crate',34,5,{name:'隔离记录与纪念怀表',text:'交班日志：西门反锁，记录缺了七页。',loot:{quarantineLog:1,core:4,watch:1,iron:9}});
  put('crate',8,51,{name:'无菌柜',loot:{med:5,herb:6}});
  put('crate',58,50,{name:'维修工作台',loot:{ammo:12,iron:8}});
  put('sign',36,52,{text:'分别启动两翼终端，再走中央通道。南侧电梯可随时返回医院。'});
  for(const [x,z,k] of [[30,42,'security'],[38,42,'crawler'],[9,33,'medic'],[56,39,'fork'],[59,34,'repair'],[13,46,'sweeper'],[34,12,'warden']])enemy(k,x,z);
  return m.finish()
}
function port(){
  const m=plan({id:'tideport',name:'青苔旧港',theme:'forest',w:256,h:224,
    subtitle:'旧客轮横卧在内港。沿西岸寻找小榆，或去东侧货场搜集工业物资。',
    hint:'北上穿过候船厅，登远洋号去港务楼。医院与港务楼均可授权进入隔离中心。西岸、北堤可直接撤离。',spawn:[126,201],exit:[127,16]},33772);
  const {shapes,rect,trail,put,places,room,scatter,grid}=m;
  shapes([[125,183,52,32],[52,148,39,39],[125,146,48,43],[202,153,42,45],
    [46,92,32,35],[128,105,33,30],[205,92,33,38],[130,39,46,26],[192,49,38,17]]);
  shapes([[16,133,5,16],[79,180,9,8],[178,183,8,9],[235,110,6,15],[161,26,8,5]],'^');
  // Paved wharves separated by water channels.
  for(const [x,z,u,v] of [[25,77,67,166],[87,98,167,167],[186,75,225,167],[101,179,150,199],[99,24,146,53]])rect(x,z,u,v,':');
  for(const x of [74,174])rect(x,82,x+7,166,'~');
  rect(63,56,183,85,'~');
  rect(151,80,164,103,'~');
  for(const path of [
    [[126,208],[126,178],[126,104],[126,15]],
    [[44,84],[44,157],[83,157],[126,183],[173,157],[206,157],[206,44],[126,44]],
    [[19,106],[235,106]],[[37,134],[206,134]],[[45,86],[45,69],[206,69]],
    [[62,69],[62,92]],[[191,69],[191,94]],[[80,157],[80,179],[126,193],[177,179],[177,157]]
  ])trail(path,2);
  const spot=(x,z,name)=>places.push({x,z,name});
  const bin=(x,z,name,loot)=>put('crate',x,z,{name,loot});
  const note=(x,z,name,text)=>put('sign',x,z,{name,text});
  const prop=(x,z,model)=>put('prop',x,z,{model});
  const stash=(x,z,name,model,loot,w=5,d=4)=>{
    room(x,z,w,d,name,model);bin(x-w+2,z,name+' · 储物箱',loot);prop(x+2,z+1,model);
  };
  m.vault(212,92,'pass','维修船坞','到东南货运办公室或西侧护士站找港区通行证。','灯塔维修箱',{lens:1,core:2,iron:6,spore:4});
  // A narrow landing pier, in sight of the fishing fleet.
  rect(94,200,156,218,'~');rect(115,194,137,201,'~');rect(123,193,129,208,'=');
  rect(118,195,135,197,'=');
  for(const [x,z] of [[118,196],[121,204],[132,194],[114,198],[139,197],[123,199],[129,201]])grid[z][x]='=';
  rect(113,193,119,198,'=');rect(132,193,140,198,'=');rect(121,203,123,205,'=');
  prop(118,194,'dinghy');prop(135,197,'dinghy');prop(128,206,'dinghy');
  spot(126,201,'南部渔港');
  bin(129,201,'水手行囊',{med:3,ammo:10,seed:3});
  note(123,199,'港区导览','西路通民居和医院，直行去候船厅，东路通工业区。西岸救生艇与北堤可直接撤离。');
  for(const [x,z] of [[121,204],[132,194],[114,198],[139,197]])prop(x,z,'nets');
  stash(111,187,'潮声渔具店','nets',{wire:4,iron:3});
  stash(141,187,'海鲜餐厅','cafe',{herb:4,turnip:5});
  bin(118,196,'系绳渔篓',{herb:3,seed:4});
  spot(48,142,'居民街区');
  for(const [i,name] of ['旅馆','旧公寓','洗衣店','幼儿园','社区厨房','海员住宅','邮局','活动室','杂货铺','裁缝铺','旧钟表店','小花店'].entries()){
    const x=[30,56,70][i%3],z=[119,128,142,152][Math.floor(i/3)];
    stash(x,z,name,['lodge','books','cafe'][i%3],i%3===0?{med:1,herb:3}:i%3===1?{wire:2,seed:3}:{wood:4,turnip:2},4,3);
  }
  note(42,137,'门框上的字','我们在港口等你。记得把窗台上那盆花也带来。');
  spot(126,146,'商业街');
  for(const [i,[name,style,loot]] of [
    ['便利店','cafe',{turnip:4,seed:4}],['药房','clinic',{herb:5,med:3}],
    ['五金行','timber',{iron:7,wire:3}],['旧银行','books',{core:1,wire:4}],
    ['花店','shop',{seed:7,herb:3}],['玩具店','lodge',{lacquer:5,wood:6}],
    ['珠宝行','shop',{lacquer:4,core:2}],['面包房','cafe',{turnip:6,herb:3}]
  ].entries())stash([96,113,139,156][i%4],i<4?141:157,name,style,loot,6,5);
  put('radio',156,139,{name:'银行保管室',text:'珠宝行保险柜的钥匙仍在押运袋里。警报已触发。',loot:{brassKey:1},alarm:[[153,149],[163,146]]});
  put('door',139,162,{name:'珠宝行卷闸',key:'brassKey',hint:'去银行保管室查找黄铜钥匙。'});
  grid[162][138]=grid[162][140]='#';
  spot(47,92,'临时医疗中心');
  room(47,89,17,10,'临时医疗中心','clinic');
  put('npc',43,103,{name:'采药人 · 小榆',text:'我要找还没被污染的药品。病床边的水杯堆成了山，可他们还在喊渴。\n护士站能查到封锁记录，西边码头那艘救生艇还能用。',loot:{herb:5,med:2}});
  for(const x of [35,40,53,58])for(const z of [84,90,95])prop(x,z,'cot');
  bin(32,94,'护士站 · 备用通行证',{pass:1,med:2});
  bin(59,83,'密封药柜',{med:5,herb:6});
  note(43,83,'值班笔记','凌晨三点，十七张床都空了。谁替他们办的出院？');
  put('radio',49,83,{name:'医生办公室 · 隔离权限',text:'已取得隔离中心权限。升降机在医院东侧。',loot:{med:2,wire:2},grant:'isolation'});
  put('hatch',67,96,{name:'进入隔离中心'});
  put('exit',19,106,{name:'西岸救生艇'});
  prop(18,103,'dinghy');
  spot(126,113,'中央候船厅');
  room(126,114,19,11,'候船大厅','seats');
  rect(124,103,128,103,':');
  for(const x of [111,118,132,139])for(const z of [109,115,121]){
    prop(x,z,'seats');bin(x+2,z,['旅客背包','遗落行李箱','儿童书包'][(z-109)/6],z===109?{wire:2}:z===115?{lacquer:3}:{seed:4});
  }
  put('radio',121,106,{name:'候船厅广播',text:'请勿拥挤。所有居民均会得到妥善安置……请勿拥挤。',loot:{core:1},alarm:[[126,118],[127,108]]});
  // The ferry is a traversable hull. Individual decks have their own stair links.
  spot(126,69,'远洋号');
  for(let z=58;z<=80;z++){
    const trim=round(abs(69-z)*.83);
    rect(77+trim,z,174-trim,z,'#');rect(78+trim,z,173-trim,z,'i')
  }
  rect(76,68,83,70,'=');rect(168,68,175,70,'=');
  rect(124,57,128,59,'=');rect(124,79,128,81,'=');
  for(const x of [95,110,142,157]){
    prop(x,61,'funnel');prop(x,76,'lifeboat');
    for(const z of [65,72]){prop(x-3,z,'table');prop(x+3,z,'table')}
  }
  note(123,72,'宴会厅','开船后第一支舞，请留给我。——十二年前的节目单');
  put('radio',93,69,{name:'自动钢琴',text:'发条缓缓转动。十二年后，宴会厅再次响起第一支舞曲。',loot:{lacquer:3},music:true});
  for(const x of [85,103,147,166])bin(x,70,'远洋号 · 客舱行李',{wire:3,med:1});
  // Decks along the chart margins are enclosed; paired companionways are the only entrance.
  for(const [n,x,z,name,style,loot] of [
    [0,43,23,'上甲板 · 船长室','books',{core:2,wire:5}],
    [1,212,20,'负一层 · 客舱','cot',{lacquer:7,herb:6}],
    [2,45,202,'负二层 · 动力舱','engine',{iron:10,core:2}]
  ]){
    rect(x-20,z-9,x+20,z+9,'~');rect(x-18,z-7,x+18,z+7,'#');rect(x-17,z-6,x+17,z+6,'i');
    for(const dx of [-12,-6,6,12]){
      prop(x+dx,z-3,style);prop(x+dx,z+3,style);
      bin(x+dx+2,z,name+'储物柜',dx===12?loot:{scrap:3,wire:2})
    }
    const u=[101,126,151][n],v=[68,65,68][n];
    put('stairs',u,v,{name:'前往'+name,to:[x,z+2]});
    put('stairs',x,z+4,{name:'返回远洋号宴会厅',to:[u,v+2]});spot(x,z,name);
    scatter(['security','hermit','repair'][n],x+9,z);
    scatter(['guard','security','carrier'][n],x-9,z)
  }
  spot(206,158,'工业区');
  stash(190,157,'修理厂','engine',{scrap:6,iron:8});
  stash(216,158,'发电站','engine',{core:1,wire:5});
  stash(196,143,'货运办公室','books',{pass:1,wire:3});
  bin(219,143,'维修船燃料柜',{wire:2,iron:3});
  put('radio',213,143,{name:'泵站 · 远程加油',text:'东堤维修船供油完成，启动时会触发警报。',grant:'fuel',loot:{scrap:2}});
  spot(203,119,'集装箱堆场');
  for(let i=0;i<6;i++)for(const z of [115,126]){
    const x=187+i*7;
    for(let j=-2;j<=2;j++)prop(x+j,z,'cargo'+i);
    bin(x,z+2,['钢材箱','生活补给','种子箱','医疗箱','电子设备','封存货箱'][i],[{iron:4},{wood:6},{seed:5},{med:2},{wire:5},{core:1}][i])
  }
  note(210,111,'烧焦的货单','货号 M-07。低温、避光。收货单位一栏已被刮去。');
  put('exit',234,106,{name:'东堤维修船',requires:'fuel'});prop(233,104,'dinghy');
  spot(199,67,'货运码头');
  for(const x of [193,212]){prop(x,63,'crane');bin(x,67,'吊机工具柜',{scrap:5,iron:4})}
  spot(125,39,'港务大楼');
  room(125,40,16,10,'港务大楼','books');rect(125,30,129,30,':');
  note(114,39,'白鸥号维修单','三年前。左舷修补完成，更换主帆。船员提到去林场采购木材。');
  put('radio',136,37,{name:'封港记录 · 隔离权限',text:'最后一艘船已离港。不要再派船过来。重复……〔杂音〕　已取得地下通行权限。',grant:'isolation',loot:{core:2},alarm:[[129,47],[132,40]]});
  put('radio',117,44,{name:'凌晨三点 · 监控回放',text:'只有 03:17 的码头录像还读得出来。远处有人影，画面到这里就断了。',loot:{wire:2},film:true});
  bin(125,34,'封存航线图',{portLog:1,core:1});
  for(const x of [112,121,130,138])prop(x,42,'books');
  spot(127,16,'北部防波堤');prop(131,20,'dinghy');
  const groups={
    crawler:[[135,192],[120,184],[53,141],[110,135],[66,109],[167,104],[205,125],[221,114],[190,84],[114,49],[106,65]],
    drone:[[125,166],[63,139],[128,123],[199,145],[199,73],[94,70],[112,25]],
    security:[[119,151],[126,108],[113,116],[128,42],[159,69],[169,151],[49,90]],
    guard:[[125,29],[142,107],[194,95],[215,60]],
    repair:[[186,117],[217,97],[204,152],[144,69],[113,39]],
    sweeper:[[111,143],[122,122],[139,148],[101,152],[123,167],[128,55]],
    scanner:[[47,153],[128,133],[200,129],[125,86],[95,106],[185,69]],
    fork:[[195,135],[203,96],[218,148],[210,69],[191,120]],
    hermit:[[111,193],[148,181],[36,109],[29,148],[82,157],[146,95],[201,77]],
    gull:[[141,193],[119,181],[96,173],[88,70],[118,70],[168,69],[135,21]],
    fisher:[[180,165],[190,103],[59,78],[208,52],[78,107]],
    riot:[[128,115],[156,150],[122,37],[153,73]],
    carrier:[[194,111],[224,134],[193,64]],medic:[[43,93],[65,109],[61,81]],rockcrab:[[23,113],[131,22],[178,76]]
  };
  for(const [kind,points] of Object.entries(groups))for(const [x,z] of points)scatter(kind,x,z,10);
  const events=[
    {x:28,z:119,name:'旅馆',loot:{med:3,herb:4}},
    {x:59,z:83,name:'密封药柜',loot:{med:5,herb:8}},
    {x:92,z:141,name:'便利店',loot:{turnip:7,seed:8}},
    {x:147,z:70,name:'远洋号',hot:true,loot:{core:3,wire:9}},
    {x:222,z:117,name:'黑色货箱',hot:true,loot:{core:3,iron:8}},
    {x:113,z:109,name:'候船大厅',hot:true,loot:{core:2,lacquer:8}}
  ];
  const crossings=[[73,99,87,'医院浮桥'],[167,113,182,'货场浮桥'],[73,147,82,'商街浮桥']];
  return {...m.finish(),crossings,events,returnAt:[67,98],basement:quarantine()}
}
for(const [file,map] of [['01-snowpost',snow()],['02-tideport',port()]]){
  // Keep one grid row or placed object per line for straightforward diffs.
  function encode(m,indent='  '){
    const rows=Object.entries(m).map(([key,val])=>{
      const lines=['grid','elevation','places','objects','enemies'].includes(key);
      const encoded=lines?'[\n'+val.map(o=>indent+'  '+JSON.stringify(o)).join(',\n')+'\n'+indent+']':
        key==='basement'?encode(val,indent+'  '):JSON.stringify(val);
      return indent+JSON.stringify(key)+': '+encoded
    });
    return '{\n'+rows.join(',\n')+'\n'+indent.slice(2)+'}'
  }
  fs.writeFileSync(path.join(__dirname,'..','maps',file+'.json'),encode(map)+'\n');
  console.log(file,map.w,map.h,map.objects.length,map.enemies.length)
}
