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
    91: ['松林积雪观测站','weather',2,'ST.Bb','SAXL.'],
    44: ['旧气象台值班室','relay',0,'SX.TL','Bb.SA'],
    86: ['风蚀岭前哨','relay',1,'Bb.TS','SLXA.'],
    222:['曙光港气象站','relay',2,'SLX.S','STABb'],
    58: ['冰斗冰芯站','ice',0,'SX.SA','Bb.LT'],
    148:['东岭冰川实验室','ice',1,'BbS.L','S.XTA'],
    216:['裂隙取样舱','ice',2,'SA.TX','SL.Bb'],
    26: ['白桦林救护站','rescue',0,'BbX.A','BbTLS'],
    113:['南岬越冬医疗站','rescue',1,'ST.XA','BbS.L'],
    215:['港湾搜救站','rescue',2,'Bb.LS','SAX.T'],
    205:['军械库测风站','wind',0,'SL.TX','BbS.A'],
    151:['中谷风电机房','wind',1,'BbX.T','SL.SA'],
    175:['南桥检修站','wind',2,'SA.Bb','SX.TL']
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
  // Open supply porches leave the courtyard and both approaches clear.
  function camp(x,z,name,loot,kind){
    rect(x-3,z-3,x+3,z+3,'.');
    const house=info.theme==='snow'&&kind!=='drone';
    site(x,z-2,house?'station':info.theme==='snow'?'dome':'boathouse');
    put('crate',x+(house?2:0),z,{name,loot});
    if(house)put('lamp',x-3,z);else put('lamp',x+2,z-2);
    enemy(kind,x-2,z+1)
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
    const terrain=info.theme==='lab'?{}:{elevation:elevation()};
    return {...info,grid:grid.map(r=>r.join('')),...terrain,places,objects,enemies}
  }
  return {grid,shapes,rect,trail,base,put,enemy,vault,camp,site,finish,places}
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
  const {shapes,base,trail,camp,put,enemy,vault}=m;
  shapes([[54,151,49,45],[49,91,39,54],[58,53,49,38],[94,36,25,23],[93,107,26,28],
    [116,166,24,26],[139,63,24,43],[191,57,48,48],[204,111,41,47],[181,160,39,31],[222,164,26,36],[173,113,23,23]]);
  shapes([[34,118,19,12],[76,77,15,19],[76,169,11,14],[133,57,13,18],[212,119,16,21],
    [157,163,16,10],[186,64,9,17],[191,176,12,12]],'~');
  shapes([[25,81,7,22],[81,53,11,8],[96,96,6,12],[47,148,9,6],[143,85,12,5],
    [209,30,22,5],[222,78,9,16],[169,111,5,14],[188,136,10,7],[223,157,12,4],
    [37,154,6,5],[62,61,7,11],[98,51,5,8],[121,159,4,5]],'^');
  for(const a of [[32,164,'白帆湾'],[74,112,'守桥人营地'],[44,53,'旧气象台'],[83,38,'风蚀岭'],[116,166,'鲸骨岛'],
    [145,91,'断冰峡'],[201,57,'军械库'],[179,110,'白桦渡'],[225,173,'曙光港']])base(...a);
  // South supply road, inner crossing and northern ridge route.
  trail([[32,164],[48,174],[65,156],[89,155],[116,166],[137,157],[167,153],[182,158],[206,168],[218,170],[225,173]]);
  trail([[32,164],[24,160],[24,150],[25,143],[51,129],[74,112],[98,115],[116,105],[145,91],[178,110],[190,128],[182,158]]);
  trail([[74,112],[54,99],[47,76],[44,53],[58,36],[83,38],[104,42],[118,77],[145,91]]);
  trail([[145,91],[162,80],[179,81],[201,61],[222,66],[235,97],[234,138],[206,168]]);
  trail([[74,112],[79,138],[89,155]]);trail([[178,110],[179,81]]);
  trail([[83,38],[98,26],[151,31],[174,49],[201,61]]);
  trail([[116,166],[120,135],[116,105]]);
  trail([[47,76],[44,81],[37,79]]);
  m.site(37,76,'dome');
  put('sign',35,78,{name:'雪线站',text:'观测手记　从这里可以看见北面旧气象台的红屋顶。最后一班观测员沿山路下去了。'});
  m.places.push({x:37,z:76,name:'雪线站'});
  vault(201,57,'brassKey','哨站军械库','找守桥人营地的阿岑拿黄铜钥匙。','哨长的保管箱',{blueprint:1,core:1,pass:1,iron:4,spore:3});
  put('crate',34,163,{name:'登岸补给',loot:{med:3,iron:2,ammo:12}});
  put('crate',37,78,{name:'高山观测站 · 救援物资',loot:{med:3,core:2,ammo:16}});
  put('sign',34,167,{text:'顺着灯走。南边的长桥通往曙光港，北边的守桥人见过气象台最后的值班员。'});
  put('npc',72,112,{name:'守桥人 · 阿岑',text:'昨晚我又听见那个女孩在呼救了。声音是从西北的旧气象台传来的。\n要去找她，先到东北的军械库补给。黄铜钥匙能开那扇门。',giftText:'我得留下来守桥。钥匙和两份药膏，我放在你脚边了。',loot:{brassKey:1,med:2}});
  put('radio',42,53,{name:'旧气象台',text:'沙沙……风蚀岭的雷达还在转。雷达东南有一块带黄黑条纹的井盖。坐标已发送到地图。',loot:{core:1,iron:3},alarm:[[48,55],[39,50]]});
  put('radar',40,52);put('radar',81,36);put('hatch',84,39,{name:'打开检修井盖'});
  put('sign',88,37,{text:'B3　非值班人员请勿搭乘检修升降机。'});
  put('friend',217,170,{keyNpc:'herbalist'});
  m.site(28,158);m.site(44,51);m.site(49,50,'dome');m.site(74,110);
  m.site(78,35,'dome');m.site(86,35);m.site(222,166);
  put('sign',26,160,{name:'白帆湾地面站',text:'从红顶小屋的正门直接走进去。靠近仪器、急救箱或补给柜按 F。'});
  put('lamp',32,160);put('lamp',35,166);
  m.places.push({x:47,z:147,name:'白帆雪峰'},{x:95,z:96,name:'裂冰脊'});
  for(const [x,z] of [[35,137],[68,154],[53,83],[89,117],[147,91],[190,88],[219,65],[229,137],[207,169],[173,151],
    [145,31],[68,38],[119,132],[182,109],[74,129],[171,50],[107,163],[136,158],[153,86],[39,169],[228,106],[90,39]])enemy('crawler',x,z);
  for(const [x,z] of [[79,113],[54,70],[94,157],[132,33],[171,79],[201,67],[214,166],[177,121],[115,154],[140,93],[233,117]])enemy('drone',x,z);
  for(const [x,z] of [[118,104],[181,83],[192,160],[155,34],[48,128],[100,46],[165,153],[230,94]])enemy('guard',x,z);
  for(const [x,z,name,k] of [[26,133,'猎人帐篷','crawler'],[61,90,'冻河补给','drone'],[58,27,'北岸探测箱','guard'],
    [91,149,'过桥物资','crawler'],[113,174,'鲸骨岛遗物','guard'],[148,39,'远征记录箱','guard'],[151,100,'峡谷储物间','crawler'],
    [177,62,'巡逻弹药库','drone'],[216,48,'哨塔库房','guard'],[231,125,'雪橇货箱','drone'],[175,144,'救援点','crawler'],[215,182,'冰港遗物','guard']]){
    camp(x,z,name,k==='guard'?{core:1,iron:5,ammo:10}:{med:2,wood:4,stone:3},k)
  }
  return {...m.finish(),returnAt:[84,41],basement:institute()}
}

function port(){
  const m=plan({id:'tideport',name:'青苔旧港',theme:'forest',w:224,h:192,
    subtitle:'穿行于沉没的外港、果林和防波堤，带回旧灯塔的聚光镜片。',
    hint:'西南船坞需要港区通行证。沿港湾向北到调度台，过果林到西北角撤离。',spawn:[193,159],exit:[26,30]},33772);
  const {shapes,base,trail,camp,put,enemy,vault}=m;
  shapes([[180,143,37,40],[181,80,33,49],[143,48,46,38],[196,32,14,24],[119,97,25,23],
    [120,146,22,24],[63,135,42,48],[34,96,24,32],[47,36,39,28],[87,56,22,20],[72,89,16,20],[184,177,16,9]]);
  shapes([[186,112,18,19],[150,46,17,16],[195,60,11,13],[62,25,11,9],[75,141,11,15],[48,81,21,10],
    [119,96,8,10],[186,153,9,10],[137,168,14,8]],'~');
  shapes([[46,109,13,5],[33,153,4,18],[173,78,4,16],[197,38,9,4],[107,41,7,5],[83,64,8,4],[30,46,12,4]],'^');
  for(const a of [[193,159,'南风码头'],[120,146,'潮汐市场'],[47,142,'沉船坞'],[35,94,'西礁哨所'],[121,96,'环潮岛'],
    [179,77,'港务台'],[186,36,'东堤'],[86,51,'雾果林'],[26,30,'归帆岬']])base(...a);
  trail([[193,159],[163,163],[147,146],[120,146],[92,154],[62,162],[47,146],[32,142],[25,115],[35,94],[42,54],[46,34],[26,30]]);
  trail([[193,159],[207,133],[207,94],[179,77],[188,54],[186,36],[157,23],[121,37],[86,51],[54,45],[33,33]]);
  trail([[163,163],[163,123],[179,77],[148,74],[127,82],[108,93],[77,89],[35,94]]);
  trail([[120,146],[125,112],[137,102],[127,82],[121,37]]);
  trail([[47,146],[62,123],[77,89],[86,51]]);trail([[125,112],[108,93]]);
  vault(47,142,'pass','船坞南门','从雪松哨站军械库取回港区通行证，也能在家园制作。','灯塔维修箱',{lens:1,core:2,iron:6,spore:4});
  put('crate',195,158,{name:'水手行囊',loot:{med:3,ammo:10,seed:3}});
  put('sign',189,161,{text:'西去沉船坞，北上港务台。果林尽头是最后的归航船。'});
  put('npc',165,119,{name:'采药人 · 小榆',text:'跨过环潮岛的吊桥，沿西礁哨所的旧路走，就能避开北堤的重装守卫。',loot:{herb:3,med:2}});
  put('radio',179,77,{name:'港务调度台',text:'值班记录还在循环播放，巡逻队也听见了动静。',loot:{core:2,iron:4},alarm:[[181,81],[175,75]]});
  put('radar',182,75);put('radar',37,92);
  m.site(179,75,'boathouse');m.site(165,117,'boathouse');m.site(189,157,'boathouse');
  for(const [x,z,k] of [[150,154,'南侧船闸'],[114,152,'市场药箱'],[48,160,'水手储备'],[66,117,'旧车站'],[25,98,'礁石库房'],
    [77,96,'护林员营地'],[87,44,'果林货箱'],[43,39,'沉船遗物'],[117,30,'北岛港仓'],[161,32,'灯油库'],[194,46,'吊装站'],
    [135,102,'潜水队遗物'],[154,66,'港务机房'],[199,86,'风标所'],[157,131,'外堤库房'],[197,146,'废弃浮标站']]){
    camp(x,z,k,x%2?{wood:8,iron:4,med:3}:{core:1,ammo:16,herb:5},x%2?'crawler':'guard')
  }
  for(const [x,z] of [[171,157],[179,165],[134,145],[105,148],[75,157],[53,148],[32,133],[27,113],[60,132],[71,93],[83,53],[49,55],
    [97,47],[135,32],[175,27],[194,33],[184,64],[161,74],[124,81],[108,99],[121,116],[203,107],[206,126],[162,110]])enemy('crawler',x,z);
  for(const [x,z] of [[47,97],[62,155],[107,48],[171,150],[207,120],[87,88],[180,57],[137,103],[157,119],[42,52],[119,145],[200,95]])enemy('drone',x,z);
  for(const [x,z] of [[24,121],[49,148],[91,151],[108,89],[73,101],[136,80],[169,88],[207,112],[187,43],[146,24],[65,47]])enemy('guard',x,z);
  return m.finish()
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
