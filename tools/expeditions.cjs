// Authoring tool only. Regenerate all built-in expeditions with
// node tools/expeditions.cjs. The shipped game reads the resulting JSON.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {abs,min,max,hypot,sin,cos,round}=Math;

// Door signs belong to the local occupants. Directions use map north, not the camera.
const entranceSigns={
  snowpost:{
    猎人木屋:'弓放门边，箭收进西边的猎具柜。',
    雪松锯木场:'木料在西边工作台登记。\n送货的雪橇别堵住门。',
    越冬宿舍:'一楼　更衣处\n二楼　夜班寝室，白天请轻声',
    科考队食堂:'一楼领餐，二楼烘焙间。\n要留夜宵的，午饭前报个数。',
    旧图书室:'还书请把借书卡插回西边的卡柜。',
    驻军营房:'一楼　装备柜\n二楼　值班室，楼梯在北墙边',
    靶场器械库:'箭用完捡齐，交回西侧装备柜。',
    安置点:'药品在屋内西侧。\n往南到港湾搜救站，沿岸可去曙光港。',
    极光科考中心:'一楼　西翼冰芯室　东翼调度室\n二楼　极光观测台\n往白岩矿井请出东门，沿路北行。'
  },
  tideport:{
    潮声渔具店:'补网　换线　修竿\n取网请带存根。',
    海鲜餐厅:'今日例汤　鱼头萝卜汤\n赶早班船的客人可自带饭盒。',
    旅馆:'一楼　住宿登记　行李寄存\n二楼　海景套间',
    旧公寓:'楼梯在北墙边，通二楼书房。\n搬家具的当心碰头。',
    洗衣店:'船工的油布衣单洗。\n送洗前请掏清口袋。',
    幼儿园:'各班已去社区厨房吃午饭。\n接孩子请往东走。',
    社区厨房:'幼儿园的碗单放一层。\n送餐车停在门外，别推进来。',
    海员住宅:'更衣柜按船名分。\n下船换班的请把湿衣服晾在外头。',
    邮局:'末班邮袋随渡船发出。\n封袋后收的信，次日再寄。',
    活动室:'今晚停映。椅子都借给候船厅了。',
    杂货铺:'针线　火柴　灯芯　煤油\n打油请自带瓶子。',
    裁缝铺:'改衣　织补　绣姓名\n幼儿园的名条按班领取。',
    旧钟表店:'修表　配发条　校船钟\n本店照港务台报时对表。',
    小花店:'代养盆花，请在盆底写好门牌号。',
    便利店:'热水免费，自带杯子。\n买船票请往北去候船大厅。',
    药房:'绷带、药膏在西侧药柜。\n夜间急诊请往西北去临时医疗中心。',
    五金行:'铁丝　船钉　铰链\n船机送东边修理厂。',
    旧银行:'一楼　保管室　金库\n二楼　档案室',
    花店:'鲜花按枝卖，花盆另计。\n要寄养的请去居民街那家小花店。',
    玩具店:'木船下水前先上漆。\n掉了桅杆的，带船来配。',
    珠宝行:'卷闸已落锁。\n备用钥匙寄存于街对面的银行保管室。',
    面包房:'面包在一楼出炉。\n送面粉的走北墙边的楼梯，上二楼。',
    临时医疗中心:'一楼西翼　护士站（领港区通行证）\n一楼东翼　药房　　二楼　康复病区\n东门外　隔离中心升降机',
    候船大厅:'北门　远洋号登船口\n西北角　广播室\n东侧　行李寄存',
    修理厂:'西边零件台收旧件。\n维修船加油请往东北去泵站。',
    发电站:'高压危险，非值班电工请止步。\n加油泵站在本站北面。',
    货运办公室:'港区通行证存放在西侧货单柜。\n往北穿过堆场，可到维修船坞。',
    港务大楼:'西厅　码头监控\n东厅　封港记录\n北门外通防波堤'
  },
  timberland:{
    伐木工宿舍:'夜班住二楼。上楼前把钉靴脱了。',
    山脚食堂:'早班先吃，夜班留饭。\n饭盒请写工号。',
    木材检尺房:'先量小头，再记材长。\n未盖检尺印的原木不得下河。',
    林区诊所:'急救柜在屋内西侧。\n抬担架的请走南门。',
    护林小屋:'封存木场的钥匙收在档案柜里。\n当班领走，交班归还。',
    巡山队哨所:'一楼　巡山队\n二楼　山火瞭望室',
    绞盘修理所:'这里只修绞盘。\n放排请上东边的高架锯台。',
    索道值班室:'货筐严禁载人。\n旧图纸和交班簿存西侧档案柜。',
    锯片工房:'待磨的锯片平放。\n放排绞盘在东边锯台下。',
    旧工头的家:'我退下来两年了。\n要签提货单，上西南边的运材行去。',
    运材行:'提货请带原单。\n过南桥往西是放排场。'
  },
  windfarm:{
    佃户小院:'留种的放二楼种箱里，别送去磨。',
    麦香食铺:'早饭有麦饼，收麦时加开夜灶。',
    牧场诊室:'大牲口拴在外头。急救柜在屋里西侧。',
    挤奶工宿舍:'清早换班，别敲门。钥匙各自带好。',
    洗种房:'洗好的种子分袋装，写明田号。',
    西渠宿舍:'值闸的都住这儿。\n西闸在洗种房西北边。',
    育种室:'试验田的种子单独存放，严禁混种。',
    农事档案室:'西柜存历年田册和水闸记录。\n泵站图纸请到东边水利员宿舍查阅。',
    磨粉间:'磨麦从南门进。空袋请带走。',
    齿轮间:'先刹停两架风车，再拆齿轮。',
    东堤泵房:'东渠水闸在泵房东南。\n开闸前先清走渠里的杂草。',
    机耕队工棚:'收割机停稳熄火，再清刀口。\n去东堤货船请往东走。',
    水利员宿舍:'一楼　宿舍\n二楼　泵站图纸室，楼梯靠北墙',
    谷物中转站:'粮仓在西边双风车台。\n东西两渠都通水后才开仓。'
  },
  whitebay:{
    补网婆婆家:'补网按破洞大小算钱。\n急着出海的，前一晚就把网送来。',
    船工饭铺:'楼下卖热汤，二楼存鱼干。\n上楼记得关门，防猫。',
    鱼市冰库:'整块冰从南门出，碎冰自带桶装。\n停电请去北边的发电房。',
    旧鱼行:'过秤先沥水，筐钱另算。',
    海堤药局:'船用药箱在此补药。\n遇风暴请往北去避风所。',
    岸防所:'往东　海难避风所\n往西沿海堤可到潮汐学堂。',
    海难避风所:'进门登记姓名、船名。\n请给担架留条道。',
    气象联络点:'风讯转报处\n西南方有避风所，往西可到北堤。',
    潮汐学堂:'一楼　学堂\n二楼　海图室，借图当日归还',
    灯塔守望室:'灯塔电源　东岸发电房\n备用电缆　南边修船铺\n接通一路即可上山检修。',
    水手宿舍:'湿铺盖晾在外头，别搭在灯线上。',
    船底修理铺:'刮底　捻缝　补板\n灯塔备用电缆在铺子南边。',
    帆具行:'量帆请报桅高。旧帆也补，按尺计。',
    晒盐人家:'往东北去封潮盐仓。\n灯塔亮了，仓门才开。'
  },
  goldrealm:{
    摆渡人小屋:'去西港搭采砂船，去北岸搭驳船。\n东港御船须等两处钟响。',
    拾金药房:'脉搏渐弱、四肢发冷者，请即刻离岛。\n本店的药只能让手脚暖和一阵。',
    淘金客栈:'凭招工帖在楼下领铺盖。\n每日收工，上二楼称金分账。',
    采砂泵房:'清泵先断水。泵底余金一并交秤。',
    砂金称量所:'砂金晾干再称。每袋各开一张磅单。',
    远航商会:'一楼　船货结算\n二楼　遗物寄存处',
    御船卫所:'日钟、月钟都响过，方可解缆。\n御船泊在东堤。',
    帆匠的小院:'暂歇补帆。余布已送往北岸送葬堤。',
    熔炼坊:'贤者之石炼制期间，祭品须先登记入册。\n日钟在坊外东南角。',
    祈祷所:'停祭令贴在堂内。\n月钟在西南角，日钟在城西熔炼坊。',
    近卫医馆:'近卫入内先卸甲验脉。\n无脉仍能走动者，切勿松绑。',
    圣油作坊:'请各户自备油盏，到此领取守灵用的圣油。',
    石像匠之家:'暂停刻像，先赶制墓碑。\n请把逝者姓名写清楚。',
    授勋所:'奉黄金卿之命，阵亡骑士照旧领勋。\n须本人到场。'
  }
};

function plan(info,seed){
  const {w,h,spawn,exit}=info,grid=Array.from({length:h},()=>Array(w).fill('~'));
  const objects=[],enemies=[],places=[],houses=[],used=new Set([String(spawn),String(exit)]);
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const inside=(x,z)=>x>0&&z>0&&x<w-1&&z<h-1;
  const empty=(x,z)=>inside(x,z)&&'.:=ifm'.includes(grid[z][x])&&!used.has(x+','+z);
  function put(kind,x,z,extra={}){
    if(!empty(x,z))throw Error([info.id,kind,x,z]);
    used.add(x+','+z);objects.push({kind,x,z,...extra});
    for(const p of extra.alarm||[])used.add(String(p))
  }
  function enemy(kind,x,z,extra={}){
    if(!empty(x,z))throw Error([info.id,kind,x,z]);
    used.add(x+','+z);enemies.push({kind,x,z,...extra})
  }
  // Add sentries after the scenery rolls so a new post never renumbers a
  // searched container or tree in an existing expedition checkpoint.
  function patrol(...posts){
    for(const [kind,x,z] of posts)enemy(kind,x,z,{patrol:true})
  }
  function sentries(...posts){
    for(const [kind,x,z] of posts)enemy(kind,x,z,{sentry:true})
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
  const peaks=[],roads=[],reserved=[];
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
    rescue:['monitor','生命监护仪','急救推车下层备有敷料和药草。',{med:1,herb:2}],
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
      if(id==='A')slot('firstaid',{name:'搜查急救箱',loot:kit===1?{med:1}:{med:1,herb:1}});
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
  // Sculpt the rock first. Terraces are added after the roads and sites.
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
      const quarry=info.mine&&x>=109&&x<=143&&z>=45&&z<=70;
      const height=quarry?3+round(1.2*sin(x*.45+z*.3)+1.3*cos(z*.75-x*.13)):1+round(crown*(peak+2)+.37*sin(x*2+z));
      const d=depth[z*w+x];
      return max(1,min(peak,d===1?1:d*2,height)).toString(36)
    }).join(''))
  }
  function trail(points,r=1){
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[u,v]=points[i],length=hypot(u-x,v-z),n=Math.ceil(length);
      if(info.theme==='snow')roads.push([x,z,u,v,r]);
      for(let j=0;j<=n;j++){
        const a=round(x+(u-x)*j/n),b=round(z+(v-z)*j/n);
        for(let dz=-r;dz<=r;dz++)for(let dx=-r;dx<=r;dx++){
          const row=grid[b+dz],k=a+dx;
          row[k]='~='.includes(row[k])?'=':':'
        }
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
    put('container',info.theme==='snow'?x-2:x,z-6,{model:info.theme==='snow'?'safe':'work',name:box,loot});
    site(x-6,z-1,'watchpost');
    if(info.theme==='snow')site(x+4,z-6);
    else site(x+5,z-9,'boathouse');
    for(const [dx,dz] of [[2,1],[-2,-3],[info.theme==='snow'?-2:2,-8]])put('lamp',x+dx,z+dz);
    enemy('guard',x-4,z-7)
  }
  function finish(crossings=[],keepClear=()=>false){
    const snow=info.theme==='snow',port=!!info.liner;
    // The wharves are paved all the way to the walls. Trace narrower streets
    // through those aprons, leaving room around the shops and freight stacks.
    // Each record holds endpoints, half width and optional crosswalk stations.
    if(port)roads.push(
      [19,106,103,106,2,39,49,61,94],[149,106,234,106,2,159,186,197,209],
      [26,134,87,134,1,39,49,59],[87,133,165,133,1,96,121,131,156],
      [165,134,227,134,1,198,211],
      [28,158,75,158,1,39,49,63],[76,157,87,157,1],
      [165,157,182,157,1],[182,157,182,165,1],[182,165,206,165,1],
      [44,106,44,164,2,116,129,139,152],[126,129,126,192,2,138,154,175,184],
      [206,44,206,75,2,64,71],[206,75,202,75,1],[202,75,202,106,1,102],
      [206,134,206,165,2,139,153],[183,106,183,134,1],
      [183,121,227,121,1],[227,121,227,134,1],
      [27,112,67,112,1],[63,113,63,154,1],
      [88,149,165,149,1,104,148],[87,165,165,165,1,99,156],
      [87,106,87,165,1,129,139],[165,106,165,165,1,129,139],
      [27,79,27,108,1],[67,87,67,106,1],[190,70,190,105,1],
      [126,87,126,100,1],[126,15,126,27,1],[144,44,206,44,1],
      [188,69,206,69,1],[80,167,80,180,1],[177,167,177,180,1],
      [80,180,177,180,1,116,136]
    );
    const lane=new Set();
    function alongside([x,z,u,v,r],fn){
      const len=hypot(u-x,v-z),dx=(u-x)/len,dz=(v-z)/len;
      for(let j=0;j<=len;j+=.5){
        const a=x+dx*j,b=z+dz*j;
        fn((side=0,along=0)=>[round(a-side*dz+along*dx),round(b+side*dx+along*dz)],r,j)
      }
    }
    if(snow)for(const route of roads)alongside(route,(at,r)=>{
      for(let i=-r;i<=r;i+=.5)lane.add(String(at(i)))
    });
    // Reserve the whole junction including the outside corner of each turn.
    if(port)for(const [x,z,u,v,r] of roads){
      for(let i=min(x,u)-r-1;i<=max(x,u)+r+1;i++)for(let j=min(z,v)-r-1;j<=max(z,v)+r+1;j++){
        if(i>=min(x,u)-r&&i<=max(x,u)+r&&j>=min(z,v)-r&&j<=max(z,v)+r)lane.add(i+','+j);
        if(grid[j][i]==='.')grid[j][i]=':'
      }
    }
    // Cut the footpaths through the grass up to both pavement edges.
    if(port)for(const [x,z,u,v] of footpaths){
      const len=hypot(u-x,v-z),dx=(u-x)/len,dz=(v-z)/len;
      const markers=[.2,.5,.8].map(f=>({s:f*len,side:Math.sign((.4-f)*dz),score:Infinity}));
      for(let i=x-5;i<=u+5;i++)for(let j=min(z,v)+2;j<=max(z,v)-2;j++){
        const offset=(j-z)*dx-(i-x)*dz,s=(i-x)*dx+(j-z)*dz;
        if(abs(offset)>2.4)continue;
        const key=i+','+j;
        if(!'.:'.includes(grid[j][i])||used.has(key))throw Error('占用石径 '+key);
        grid[j][i]='.';lane.add(key);used.add(key);
        if(abs(offset)<1.85)continue;
        for(const p of markers){
          const score=hypot(offset-p.side*2.1,s-p.s);
          if(score<p.score)Object.assign(p,{i,j,score})
        }
      }
      for(const {i,j} of markers){
        used.delete(i+','+j);
        put('lamp',i,j,{park:true,low:true})
      }
    }
    const shoulder=(x,z)=>!keepClear(x,z)&&!lane.has(x+','+z)&&(grid[z]?.[x]==='.'||port&&grid[z]?.[x]===':')&&
      !crossings.some(([a,b,c])=>x>=a-1&&x<=c+1&&abs(b-z)<=1)&&
      !houses.some(b=>abs(x-b.x)<=b.w&&abs(z-b.z)<=b.d||abs(x-b.x)<=2&&abs(abs(z-b.z)-b.d)<=2||
        abs(abs(x-b.x)-b.w)<=2&&abs(z-b.z)<=1);
    if(info.theme!=='lab'){
      // Alternate shoulders. Check against the whole network so that a post
      // on the verge of one street never ends up in a crossing street.
      const lights=objects.filter(o=>o.kind==='lamp');
      const sites=objects.filter(o=>o.kind==='station'||o.kind==='door');
      const pedestrians=objects.filter(o=>o.kind==='npc'||o.kind==='friend');
      const free=(x,z)=>empty(x,z)&&shoulder(x,z)&&!sites.some(o=>abs(o.x-x)<=2&&abs(o.z-z)<=5)&&
        !pedestrians.some(o=>hypot(o.x-x,o.z-z)<1.8);
      const furnish=(x,z,model,turn=0)=>{
        if(free(x,z))put('prop',x,z,{model,turn,roadside:true})
      };
      let count=0;
      for(const route of roads)alongside(route,(at,r,j)=>{
        if(j%8!==3)return;
        const [a,b]=at();
        if(grid[b]?.[a]!==':')return;
        const side=++count%2?1:-1;
        for(const s of [side,-side])for(const shift of [0,1,-1,2,-2]){
          const [x,z]=at(s*(r+1),shift);
          if(!free(x,z)||lights.some(o=>hypot(o.x-x,o.z-z)<5.8))continue;
          put('lamp',x,z,{roadside:true});lights.push(objects.at(-1));return
        }
      });
      // Small clusters leave gaps between trees and sight lines into shops.
      let group=0;
      for(const route of roads)alongside(route,(at,r,j)=>{
        if(j%10!==5)return;
        const [a,b]=at(),turn=abs(route[2]-route[0])<abs(route[3]-route[1])?1:0;
        if(grid[b]?.[a]!==':')return;
        const s=++group%2?1:-1;
        if(snow){
          const [x,z]=at(s*(r+1));
          if(grid[z]?.[x]==='.'&&grid[z-1][x]!== '~'&&grid[z+1][x]!=='~'&&grid[z][x-1]!=='~'&&grid[z][x+1]!=='~')
            furnish(x,z,['snowFence','waymark','logPile','waymark'][group%4],turn);
          return
        }
        for(const side of [-1,1]){
          const edge=side*(r+1),[x,z]=at(edge);
          if(!free(x,z))continue;
          const cargo=x>=184&&z<135;
          const model=cargo?'bollards':side===s?(group%5?'streetTree':'maple'):['bench','cycle','news','bench','bloom','postbox'][group%6];
          furnish(x,z,model,turn);
          if(side===s&&!cargo)furnish(...at(edge,1),group%3?'bloom':'bench',turn)
        }
      });
      if(port)for(const [x,z,turn] of [[35,102,0],[54,102,0],[56,110,0],[33,110,0],[38,120,1],[50,125,1],
        [38,141,1],[49,152,1],[96,116,0],[96,126,0],[155,116,0],[155,126,0],[115,129,0],[137,129,0],
        [119,172,0],[133,172,0],[103,30,1],[148,49,0],[197,89,1],[218,99,0],[217,151,0],[116,97,0],[136,97,0]]){
        for(const [d,model] of [[-2,'streetTree'],[-1,'bloom'],[0,'bench'],[2,(x+z)%3?'streetTree':'maple']])
          furnish(x+(turn?0:d),z+(turn?d:0),model,turn)
      }
      const [sx,sz]=spawn;
      const safe=objects.filter(o=>['hatch','door','friend','npc','radio','container','station'].includes(o.kind));
      for(let z=1;z<h-1;z++)for(let x=1;x<w-1;x++){
        if(grid[z][x]!=='.'||!empty(x,z)||keepClear(x,z)||hypot(sx-x,sz-z)<6||hypot(exit[0]-x,exit[1]-z)<6)continue;
        const ridge=sin(.13*x+.081*z)+cos(.28*z-.17*x)+sin(.37*x+.29*z);
        if(random()>(ridge>.55?.21:ridge<-.75?.024:.076))continue;
        if(safe.some(o=>max(abs(o.x-x),abs(o.z-z))<(o.kind==='station'?6:3)))continue;
        if(reserved.some(([u,v])=>abs(x-u)<8&&z>=v-12&&z<=v))continue;
        const v=random();
        if(houses.some(b=>!b.upper&&abs(x-b.x)<=2&&z>b.z+b.d&&z<=b.z+b.d+3))continue;
        if(houses.some(b=>b.w>6&&abs(x-b.x)<=b.w+2&&abs(z-b.z)<=b.d+3))continue;
        if(info.mine&&((abs(x-122)<=4&&z>=68&&z<=76)||(x>=104&&x<111&&abs(z-57)<=3)))continue;
        // Leave a gap in the thickets around ore spawns after the seeded
        // rolls, so a clearing doesn't reshuffle the rest of the island.
        if((snow?[[47,117],[156,148]]:[[244,168],[182,187]]).some(([a,b])=>a===x&&b===z))continue;
        if(crossings.some(([a,b,c])=>x>=a-1&&x<=c+1&&abs(z-b)<=1))continue;
        put(v<.08?'ore':v<.28?'rock':info.theme==='snow'?'pine':v<.44?'bush':v<.71?'apple':'pine',x,z)
      }
    }
    // Place a reading light on the same side of a wall as each interaction.
    {
      for(const o of [...objects,{kind:'exit',x:exit[0],z:exit[1]}]){
        if(!['door','stairs','hatch','npc','sign','radio','friend','container','console','exit','lift'].includes(o.kind))continue;
        const {x,z}=o;
        if(info.theme!=='lab'&&o.kind==='sign'&&grid[z][x]!=='i'){o.lit=true;continue}
        if(o.storey||objects.some(l=>l.kind==='lamp'&&!l.storey&&hypot(l.x-x,l.z-z)<2.25))continue;
        for(const [a,b] of [[1,0],[-1,0],[0,-1],[0,1],[1,1],[-1,1],[1,-1],[-1,-1],[0,2],
          ...info.theme==='lab'?[]:[[2,0],[-2,0],[0,-2],[3,0],[-3,0],[0,-3],[0,3],[1,2],[-1,2],[1,-2],[-1,-2]]]){
          const c=grid[z+b]?.[x+a];
          if(empty(x+a,z+b)&&(info.theme==='lab'||c==='i'&&grid[z][x]==='i'||c==='m'||c==='f'||shoulder(x+a,z+b))){
            put('lamp',x+a,z+b,{low:true});break
          }
        }
      }
    }
    if(port){
      // Weather the existing fixtures in place, after placing the reading
      // lights. A broken pole lies along a free shoulder, never into a lane.
      const keep=objects.filter(o=>o.loot||['door','hatch','exit','sign','stairs'].includes(o.kind));
      for(const o of objects){
        if(!o.roadside||o.kind!=='lamp')continue;
        const {x,z}=o,n=(x*31+z*71+x*z*13)%101;
        if(n>52||keep.some(p=>hypot(p.x-x,p.z-z)<3.5))continue;
        for(const [dx,dz,turn] of [[1,0,0],[0,1,-1],[0,-1,1]]){
          if(!empty(x+dx,z+dz)||!shoulder(x+dx,z+dz))continue;
          o.broken=n%2?'snappedLamp':'bentLamp';o.turn=turn;break
        }
      }
    }
    const terrain=info.theme==='lab'?{}:{elevation:elevation(),roads,crossings};
    return {...info,stage:info.stage||1,layout:port?9:houses.length?6:3,grid:grid.map(r=>r.join('')),...terrain,places,
      ...(houses.length?{houses}:{}),objects,enemies}
  }
  // Free-standing interiors use the expedition collision grid, including windows and doors.
  function room(x,z,w,d,name,style,upperRoom){
    rect(x-w,z-d,x+w,z+d,'#');
    rect(x-w+1,z-d+1,x+w-1,z+d-1,'i');
    rect(x-1,z+d,x+1,z+d,':');
    const title=name.split(' · ')[0],house={x,z,w,d,name:title,style};
    houses.push(house);
    const arrange=(cx,cz,items)=>{
      for(const [dx,dz,model] of items)put('prop',cx+dx,cz+dz,{model})
    };
    const lofts={
      越冬宿舍:['夜班寝室','lodge',{med:1,herb:3}],
      科考队食堂:['烘焙间','cafe',{turnip:4,seed:2}],
      驻军营房:['值班室','barracks',{ammo:10,wire:2}],
      旅馆:['海景套间','lodge',{lacquer:2,med:1}],
      旧公寓:['阁楼书房','books',{wire:3,herb:2}],
      旧银行:['档案室','books',{wire:3,core:1}],
      面包房:['面粉库','cafe',{turnip:4,seed:3}]
    };
    const loft=upperRoom||lofts[title];
    const text=entranceSigns[info.id]?.[title]||(loft?'二楼　'+loft[0]+'\n楼梯靠北墙。':'入口在南门。');
    put('sign',x+2,z+d+1,{name:title,text});
    if(w>6){
      // Door spans are shared by collision, facade bays and the camera.
      house.gates=style==='polar'?[0,3,3,3]:style==='clinic'?[0,3,3,0]:[5,0,3,0];
      if(style==='books')house.northOffset=2;
      house.gates.forEach((width,side)=>{
        const mid=side===0?house.northOffset||0:0;
        for(let i=0;i<width;i++){
          const u=mid+i-(width-1)/2;
          grid[z+[-d,u,d,u][side]][x+[u,w,u,-w][side]]=':'
        }
      });
      const publicRooms={
        '极光科考中心':[[-4,6,'reception'],[4,6,'reception'],[-3,3,'plant'],[3,3,'plant'],
          [-11,-8,'iceLab'],[-8,-8,'iceLab'],[-10,-5,'benchwork'],[-7,-4,'tools'],[-12,-1,'barrel'],
          [-10,4,'iceLab'],[-8,7,'displayCase'],[-12,7,'displayCase'],[-4,-5,'charts'],
          [9,-8,'charts'],[12,-8,'books'],[10,-5,'desk'],[8,-4,'desk'],[7,-7,'plant'],
          [8,4,'barracks'],[11,4,'barracks'],[12,8,'wardrobe'],[9,8,'benchwork'],[4,-5,'consoleDesk']],
        '临时医疗中心':[[-4,5,'reception'],[4,5,'reception'],[-4,-5,'clinic'],[4,-5,'clinic'],
          [-13,-8,'clinic'],[-9,-8,'desk'],[10,-8,'clinic'],[15,-8,'pantry'],[7,-5,'plant'],
          [-13,7,'reception'],[13,7,'clinic'],[-8,8,'plant'],[6,8,'seats'],
          ...[-14,-6,6,14].flatMap(a=>[-3,3].map(b=>[a,b,'screen']))],
        '候船大厅':[[-7,-8,'tickets'],[7,-8,'tickets'],[-4,9,'planter'],[4,9,'planter'],
          [-10,-8,'tickets'],[10,-8,'tickets'],[-4,-5,'departures'],[4,-5,'departures'],
          [-4,3,'plant'],[4,3,'plant'],[-15,9,'reception'],[14,9,'reception'],[-14,-9,'charts'],
          [16,-8,'wardrobe'],[13,-8,'wardrobe'],[10,9,'bags'],[-11,9,'planter'],
          ...[-16,-9,9,16].flatMap(a=>[-2,4].map(b=>[a,b,'bags']))],
        '港务大楼':[[-6,6,'reception'],[6,6,'reception'],[-9,-6,'charts'],[8,-6,'charts'],
          [-13,-7,'books'],[-6,-7,'books'],[-10,-3,'desk'],[-12,5,'desk'],[13,-7,'books'],
          [9,-3,'consoleDesk'],[13,-3,'consoleDesk'],[-4,-6,'plant'],[5,-7,'plant'],[11,4,'table'],
          [-5,8,'seats'],[5,8,'seats'],[-1,2,'plant'],[2,2,'plant'],[-2,-4,'charts'],
          [-5,-2,'desk'],[5,-2,'desk'],[-12,6,'planter'],[12,6,'planter']]
      };
      arrange(x,z,publicRooms[title]);
      const lab=style==='polar',clinic=style==='clinic',terminal=style==='seats';
      // Interrupted banks of glazed partitions retain cross-aisles and sightlines.
      for(const s of [-1,1]){
        if(terminal){
          for(const j of [-6,-5,-4,-3,-2,2,3,4,5,6])arrange(x,z,[[s*12,j,'railDivider']]);
          for(const j of [-6,0,6])arrange(x,z,[[s*6,j,'pier']])
        }else{
          const a=lab?6:clinic?5:7;
          for(const j of [-8,-7,-4,-3,-2,2,3,4,7,8])arrange(x,z,[[s*a,j,'glassDivider']]);
          if(lab)for(const i of [7,8,11,12,13])arrange(x,z,[[s*i,-2,'glassPanel']])
        }
        for(const j of [-6,0,6])put('lamp',x+s*(w-2),z+j,{low:true});
        for(const j of [-4,4])if(empty(x+s*2,z+j))put('lamp',x+s*2,z+j,{low:true})
      }
      if(!lab&&!clinic)return;
      house.floors=2;house.loft=lab?'极光观测台':'康复病区';
      put('lamp',x-3,z-d+1,{low:true});
      const upper=(kind,i,j,extra)=>objects.push({kind,x:x+i,z:z+j,storey:2,...extra});
      const furnishing=(i,j,model)=>upper('prop',i,j,{model});
      for(const s of [-1,1]){
        for(const j of [-8,-7,-4,-3,-2,2,3,4,7,8])furnishing(s*5,j,'glassDivider');
        for(const j of [-6,0,6]){
          upper('lamp',s*3,j,{low:true});upper('lamp',s*(w-2),j,{low:true})
        }
        furnishing(s*3,4,'seats');furnishing(s*3,8,'plant');
        furnishing(s*3,-4,lab?'consoleDesk':'reception');
        furnishing(s*8,8,lab?'charts':'books');
        for(const j of [-7,-2,4]){
          furnishing(s*(w-3),j,lab?(s<0?'books':'consoleDesk'):'cot');
          furnishing(s*8,j,lab?(s<0?'desk':'scope'):'cot');
          if(clinic)furnishing(s*11,j,'screen')
        }
        furnishing(s*(w-4),8,lab?'plant':'clinic');
        upper('container',s*(w-5),s*5,{model:lab?(s<0?'files':'work'):(s<0?'meds':'trolley'),
          name:lab?(s<0?'观测日志柜':'光学维修台'):(s<0?'康复药柜':'护理推车'),
          loot:lab?(s<0?{wire:3,core:1}:{iron:3,core:1}):(s<0?{med:1}:{herb:4})})
      }
      return
    }
    // Keep the route between the south door, storage and stairs open. Props
    // occupy real cells so patrols and arrows respect the furniture.
    const a=w-1,b=d-1;
    const plans={
      lodge:[[-a,-b,'wardrobe'],[a,-b,'lodge'],[a,1,'desk'],[-a,b,'plant']],
      cafe:[[-a,-b,'oven'],[a,-b,'pantry'],[2,1,'cafe'],[-a,b,'barrel']],
      books:[[-a,-b,'books'],[a,-b,'books'],[2,1,'desk'],[-a,b,'plant']],
      clinic:[[-a,-b,'clinic'],[a,-b,'cot'],[a,1,'clinic'],[-a,b,'screen']],
      timber:[[-a,-b,'timber'],[a,-b,'tools'],[2,1,'benchwork'],[-a,b,'timber']],
      shop:[[-a,-b,'shop'],[a,-b,'shop'],[2,1,'reception'],[-a,b,'planter']],
      nets:[[-a,-b,'nets'],[a,-b,'tools'],[2,1,'benchwork'],[-a,b,'barrel']],
      engine:[[-a,-b,'engine'],[a,-b,'tools'],[2,1,'benchwork'],[-a,b,'engine']],
      barracks:[[-a,-b,'barracks'],[a,-b,'lodge'],[a,1,'barracks'],[-a,b,'bags']]
    };
    // The active cabinet occupies the west bay of compact two-storey
    // rooms. Leave the adjoining square free for the stair approach.
    arrange(x,z,plans[style].filter(([i,j])=>!(loft&&w===4&&i===-a&&j===-b))
      .map(([i,j,id])=>[i,j,loft&&w===4&&i===-a&&style==='cafe'?'oven':id]));
    if(!loft)arrange(x,z,[[0,-b,style==='cafe'?'pantry':style==='lodge'?'charts':style==='clinic'?'screen':'tools']]);
    if(w>=5)arrange(x,z,[[loft?-4:-2,-b,style==='cafe'?'oven':'books'],[loft?4:2,-b,style==='shop'?'planter':'wardrobe'],[a,b,'plant'],[-2,b,'seats']]);
    const details={
      花店:[[-3,-2,'planter'],[3,-2,'planter'],[-3,2,'plant'],[3,3,'planter']],
      小花店:[[-2,1,'planter'],[2,-1,'plant']],
      旧银行:[[-2,1,'reception'],[4,-2,'barracks'],[-4,-2,'barracks'],[4,2,'plant']],
      珠宝行:[[-2,1,'displayCase'],[-3,-2,'displayCase'],[3,-2,'displayCase'],[4,2,'screen']],
      便利店:[[-3,-2,'pantry'],[3,-2,'shop'],[-2,1,'shop']],
      玩具店:[[-3,-2,'shop'],[3,-2,'shop'],[4,2,'table'],[-2,1,'bags']],
      五金行:[[-2,-1,'benchwork'],[4,2,'barrel'],[3,-2,'engine']],
      药房:[[-2,1,'reception'],[2,1,'reception'],[-3,-2,'clinic'],[3,-2,'screen']],
      面包房:[[-2,1,'cafe'],[4,1,'pantry'],[3,-2,'barrel']],
      海鲜餐厅:[[-2,1,'cafe'],[3,-1,'barrel']],科考队食堂:[[-2,1,'cafe']],
      货运办公室:[[2,-1,'charts'],[-3,2,'bags']],
      雪松锯木场:[[-2,1,'barrel']],旧图书室:[[-2,1,'seats']],
      驻军营房:[[-2,1,'bags']],靶场器械库:[[1,1,'tools']]
    };
    arrange(x,z,details[title]||[]);
    if(!loft)return house;
    // Store the upper room at the same address. Keep both ends of the
    // west-to-east flight clear of props on their respective levels.
    const [label,upStyle,loot]=loft;
    house.floors=2;house.loft=label;
    const above=(kind,i,j,props)=>objects.push({kind,x:x+i,z:z+j,storey:2,...props});
    const [model,cabinet]={lodge:['closet','衣橱'],books:['files','档案柜'],cafe:['pantry','原料架'],barracks:['gear','装备柜']}[upStyle];
    above('container',-2,1,{model,name:label+' · '+cabinet,loot});
    above('lamp',-1,1,{low:true});
    put('lamp',x-3,z-b,{low:true});
    const ends={lodge:['lodge','wardrobe','lodge','desk'],books:['books','books','desk','charts'],
      barracks:['barracks','charts','desk','bags'],cafe:['oven','pantry','cafe','barrel']}[upStyle];
    const upper=[[-a,-b,ends[0]],[a,w===4?b:-b,ends[1]],[w===4?2:a,1,ends[2]],[-a,b,ends[3]],[1,b,'plant']];
    if(w>4)upper.push([-4,-b,ends[1]],[4,-b,ends[0]],[2,0,ends[2]],[-a,0,ends[3]]);
    for(const [i,j,model] of upper)above('prop',i,j,{model});
    return house
  }
  function scatter(kind,x,z,range=6){
    for(let r=0;r<=range;r++)for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
      if(max(abs(i),abs(j))!==r||!empty(x+i,z+j))continue;
      if(kind==='ore')put(kind,x+i,z+j);else enemy(kind,x+i,z+j);
      return
    }
    throw Error('No spot for '+kind+' '+x+' '+z)
  }
  return {grid,shapes,rect,trail,base,put,enemy,patrol,sentries,vault,site,finish,places,houses,room,scatter,objects,used,empty,info}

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
  // Keep the archive cabinet clear of the guardian's wreck and search radius.
  put('container',30,4,{model:'files',name:'风暴档案柜',text:'最后一张等压线图，标出了风暴中唯一的安全航道。',loot:{weatherLog:1,core:5,iron:14,ammo:36}});
  put('container',7,37,{model:'meds',name:'低温药柜',loot:{med:1,herb:6}});
  put('container',53,37,{model:'work',name:'工程工具车',loot:{iron:8,ammo:18}});
  put('sign',32,43,{name:'地下三层索引',text:'西翼　风洞实验室　　东翼　气压舱\n北侧　档案库\n风洞和气压舱都有信号，库门才能开。'});
  put('radar',30,24);put('fan',8,10);put('fan',12,10);
  put('radio',30,27,{name:'预报大厅 · 最后一班',text:'“地面站，快叫船队掉头！气压又往下掉了。看图，第二个风眼正好压在航线上。”',loot:{med:1,core:1}});
  for(const [x,z] of [[30,42],[30,36],[30,30],[30,23],[30,17],[30,11],[30,5],[33,46],
    [25,5],[35,5],[25,11],[35,11],[28,8],[32,8],
    [24,26],[36,26],[24,20],[36,20],[24,32],[36,32],[18,20],[42,20],[18,32],[42,32],
    [12,20],[48,20],[8,19],[52,19],[8,13],[52,13],[10,25],[50,25],[10,31],[50,31],
    [9,37],[51,37],[14,39],[46,39],[20,39],[40,39],[26,39],[34,39],[12,11],[48,11]])put('lamp',x,z);
  for(const [x,z] of [[12,16],[6,16],[48,16],[54,16],[24,24],[36,24],[26,7],[34,7],[49,35],[53,35],[6,35],[10,35],[27,43],[33,43]])put('tank',x,z);
  for(const [x,z,k] of [[26,26,'guard'],[34,26,'drone'],[9,18,'crawler'],[51,18,'drone'],[9,32,'crawler'],[51,32,'guard'],[30,9,'frostEye']])enemy(k,x,z);
  // Both side routes meet a sentry before reaching their supply caches.
  m.sentries(['drone',15,40],['crawler',45,40]);
  const map=m.finish();
  // Extend the pressure banks on the north side. Leave both outer loops
  // and the five-wide aisle from the interlock to the archive unobstructed.
  for(const x of [27,33]){
    put('tank',x,7,{cover:true});
    put('prop',x,11,{model:'engine',cover:true})
  }
  map.layout++;
  return map
}

function whiteRock(m){
  const {grid,put,trail}=m;
  trail([[108,57],[103,43]]);trail([[122,73],[132,86],[145,91]]);
  const mine=m.info.mine={
    tracks:[
      [[107,57],[118,57],[120,58],[122,60],[122,73]],
      [[122,64],[123,63],[125,62],[131,62],[134,59],[134,55]],
      [[116,57],[119,54],[121,51],[126,51]]
    ],
    frames:[[122,68,0,true],[122,65,0],[110,57,1,true],[113,57,1],[128,62,1],[134,57,0]]
  };
  // Three connected seams around two intact rock pillars. Only the
  // southern haul road and western service tunnel breach the rim.
  for(let z=43;z<=72;z++)for(let x=108;x<=145;x++){
    const u=x+.74*sin(z*1.32)+.57*cos(x*.88+z*.4),v=z+sin(x*.64)+.49*sin(x*.55+z*1.31);
    if(((u-125)/17.8)**2+((v-56)/14.2)**2<1||((u-116)/8)**2+((v-55)/10)**2<1)grid[z][x]='^'
  }
  const carve=(x,z,a,b)=>{
    for(let j=Math.floor(z-b);j<=z+b;j++)for(let i=Math.floor(x-a);i<=x+a;i++)
      if(((i-x)/a)**2+((j-z)/b)**2<=1)grid[j][i]='m'
  };
  for(const route of [...mine.tracks,[[125,51],[130,52],[134,54]],[[115,57],[114,61],[116,64],[122,64]]]){
    for(let i=1;i<route.length;i++){
      const [x,z]=route[i-1],[u,v]=route[i],n=Math.ceil(hypot(u-x,v-z)*2);
      for(let j=0;j<=n;j++)carve(x+(u-x)*j/n,z+(v-z)*j/n,1.82,1.82)
    }
  }
  for(const args of [[116,56,4.6,4.2],[121,51,3.3,3.2],[125,50,4.6,2.4],[134,54,4.7,4.3],
    [135,58,3.2,2.3],[130,62,4.7,3.6],[122,63,4.5,3],[116,63,4,3.1]])carve(...args);
  for(const [x,z,across] of mine.frames)for(const s of [-1,1]){
    const i=x+(across?0:2*s),j=z+(across?2*s:0);
    grid[j][i]='m';put('prop',i,j,{model:across?'pitPostX':'pitPost'})
  }
  for(const [x,z] of [[112,55],[114,53],[116,53],[119,50],[121,48],[124,48],[127,49],[131,52],
    [136,51],[137,52],[138,55],[136,58],[132,65],[130,65],[127,64],[117,65],[114,64],[113,61],[119,61]]){
    grid[z][x]='m';put('ore',x,z)
  }
  for(const [x,z,model] of [[124,50,'drill'],[134,61,'mineCart'],[117,57,'mineCart'],[121,71,'mineCart'],
    [116,62,'winch'],[116,64,'barrel'],[115,64,'tools'],[130,60,'winch'],[132,60,'barrel'],
    [114,56,'barracks'],[135,53,'benchwork'],[126,51,'oreStop'],[119,65,'timber']]){
    grid[z][x]='m';put('prop',x,z,{model})
  }
  for(const [x,z] of [[111,56],[118,54],[121,50],[125,49],[130,53],[135,57],[129,63],[123,61],[117,63],[123,68]]){
    grid[z][x]='m';put('lamp',x,z,{low:true})
  }
  grid[57][131]='m';
  m.rect(124,70,130,71,'.');
  m.rect(127,69,129,69,'.');
  grid[71][124]=grid[59][109]=':';
  put('radio',115,57,{name:'矿井配电柜',text:'北巷钻机通电。东采场传来一阵铁链拖地的响声。',loot:{wire:4,ironOre:8},alarm:[[131,57],[130,63]]});
  put('container',134,54,{model:'samples',name:'深层矿样架',loot:{ironOre:15,core:2}});
  put('sign',124,71,{name:'白岩矿井南口',text:'沿轨道往北，到岔道分线。\n西线　配电房、西检修口\n东线　采场、矿样库'});
  put('sign',109,59,{name:'白岩矿井西检修口',text:'往东　配电房\n北支线通钻机，主轨通南口。\n出井往西北　风蚀岭'});
  put('sign',123,64,{name:'矿车调度牌',text:'矿样车走东线。\n去配电房抄西边绞盘后的检修道。'})
}
// Only tip existing props. Containers, quest equipment and object indices
// stay put, and loose objects on the floor don't occupy a collision cell.
function distressRoom(m,b,wear,entries){
  b.wear=wear;
  b.debris=[];
  for(const entry of entries){
    const [model,dx,dz,turn=0,floor=1]=entry;
    if(!model.startsWith('fallen')){b.debris.push(entry);continue}
    const prop=m.objects.find(o=>o.kind==='prop'&&o.x===b.x+dx&&o.z===b.z+dz&&(o.storey||1)===floor);
    if(!prop)throw Error(b.name+' 找不到可翻倒的家具 '+entry);
    prop.model=model;
    if(turn)prop.turn=turn
  }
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
  put('sign',35,78,{name:'雪线站',text:'往北过山口　旧气象台\n往东过桥　守桥人营地'});
  m.places.push({x:37,z:76,name:'雪线站'});
  vault(201,57,'brassKey','哨站军械库','向守桥人阿岑领取黄铜钥匙。','哨长的保险柜',{blueprint:1,core:1,pass:1,iron:4,spore:3});
  put('container',34,163,{model:'pack',name:'登岸补给包',loot:{med:1,iron:2,ammo:12}});
  put('container',37,78,{model:'aid',name:'高山观测站 · 救援背包',loot:{med:1,core:2,ammo:16}});
  put('sign',34,167,{name:'白帆湾栈桥',text:'往东上岸　白帆湾地面站\n岔路向北　雪松林场、守桥人营地\n向东过南吊桥　冰湖、曙光港'});
  put('npc',72,112,{name:'守桥人 · 阿岑',text:'旧气象台那段求救录音，你听过没？末了小林喊的就是我。十二年前的事了。\n去气象台，过了雪线站往北走。东北边的军械库锁着，得用黄铜钥匙。',giftText:'钥匙给你。这罐药膏揣里兜，搁外头冻硬了抹不开。',loot:{brassKey:1,med:1}});
  put('radio',42,53,{name:'旧气象台',grant:'well',text:'“地面站，我是小林。图拿到了，派个人来接我！风蚀岭，雷达东南边，黄黑条纹的井盖底下。阿岑？阿岑！”',loot:{core:1,iron:3},alarm:[[48,55],[39,50]]});
  put('radar',40,52);put('radar',81,36);put('hatch',84,39,{name:'打开检修井盖'});
  put('sign',88,37,{name:'风蚀岭检修井',text:'西南侧井盖下为检修升降机。\n直达地下三层　气象研究院\n限值班人员乘用。'});
  put('friend',217,170,{keyNpc:'herbalist'});
  m.site(28,158);m.site(44,51);m.site(74,110);m.site(148,36);m.site(215,182);
  put('sign',26,160,{name:'白帆湾地面站',text:'南门内西侧　急救箱\n南门内东侧　补给柜（弹药）\n往北穿过雪松林场，到守桥人营地。'});
  const {rect,room,scatter}=m;
  const cabin=(x,z,name,style,loot)=>{
    rect(x-5,z-5,x+5,z+5,'.');const house=room(x,z,4,3,name,style);
    const [model,label]={lodge:['closet','衣柜'],timber:['work','木工台'],cafe:['pantry','食品架'],
      books:['files','借阅卡柜'],barracks:['gear','装备柜'],clinic:['meds','药柜']}[style];
    put('container',x-(house.loft?3:2),z,{model,name:name.includes(' · ')?name:name+' · '+label,loot});
    put('lamp',x-3,z+4)
  };
  cabin(26,128,'猎人木屋 · 猎具柜','lodge',{herb:5,stoneArrow:12});
  cabin(61,137,'雪松锯木场','timber',{wood:18,wire:2});
  cabin(92,121,'越冬宿舍 · 私人衣柜','lodge',{med:1,seed:4});
  cabin(105,117,'科考队食堂','cafe',{turnip:5,herb:3});
  cabin(94,107,'旧图书室','books',{wire:3,core:1});
  cabin(177,42,'驻军营房','barracks',{ammo:16,shell:6});
  cabin(163,58,'靶场器械库','barracks',{iron:6,stoneArrow:15});
  cabin(207,151,'安置点 · 救济物资','clinic',{med:1,herb:6});
  put('sign',94,121,{name:'宿舍门后的便签',text:'蛋糕放食堂二楼了。\n给小林留一块，别又全分了。'});
  trail([[105,110],[109,106],[109,101]],2);trail([[94,91],[132,91],[136,87]]);
  trail([[125,91],[126,81],[122,74]]);
  whiteRock(m);
  room(109,91,14,10,'极光科考中心','polar');
  m.places.push({x:109,z:91,name:'极光科考中心'});
  put('container',98,85,{model:'samples',name:'冰芯样品架',loot:{ironOre:6,wire:2}});
  put('container',120,97,{model:'gear',name:'搜救队装备柜',loot:{med:1,ammo:8}});
  put('radio',118,85,{name:'矿井调度台',text:'“检修班，出东门往北走。矿车堵在南口了，从西边的检修道进去，先查配电柜。”',loot:{wire:1}});
  put('sign',105,83,{name:'二楼索引',text:'西翼　档案室、观测日志柜\n东翼　极光观测台、光学维修台'});
  // Two bays joined by a narrow spit of snow. Keep the north-south route
  // and the spur to the east on the same level as the frozen surface.
  for(let z=136;z<=163;z++)for(let x=97;x<=137;x++){
    const u=x+.65*sin(z*.84)+1.18*cos(x*.45+z*.24);
    const v=z+.61*sin(x*.93)+1.21*cos(x*.42-z*.17);
    const basin=(a,b,w,h)=>((u-a)/w)**2+((v-b)/h)**2<1;
    if(basin(110,148,12.4,8.9)||basin(122,152,12.7,9.1)||basin(107,155,6.2,4.6)||basin(125,144,5,4.8))
      m.grid[z][x]='f'
  }
  // Occupy the actual fuselage, engine and wing cells. A two-tile aisle
  // at the open cargo hold links the two shores even with the wreck in place.
  function wreck(x,z,model,rows){
    put('prop',x,z,{model,embedded:true});
    for(const [j,left,right] of rows)for(let i=left;i<=right;i++){
      if(i===x&&j===z)continue;
      if(m.grid[j][i]!=='f'||m.used.has([i,j].join()))throw Error('残骸位置冲突 '+[i,j]);
      m.grid[j][i]='F'
    }
  }
  wreck(112,149,'airframe',[[142,111,112],[143,111,112],[144,111,112],[145,111,113],[146,110,113],
    [147,111,113],[148,109,116],[149,107,116],[150,107,115],[151,111,113],[152,110,113],[153,111,113]]);
  wreck(122,148,'tail',[[146,123,123],[147,120,123],[148,120,125],[149,120,124],[150,122,124],[151,123,123]]);
  wreck(115,155,'wingtip',[[154,114,115],[155,114,115],[156,115,116]]);
  for(const [x,z,model] of [[120,152,'debris'],[128,147,'freight'],[108,154,'iceFloes'],[103,146,'iceSlab'],
    [127,156,'iceSlab'],[119,143,'iceSlab'],[131,152,'iceFloes'],[107,147,'iceFloes']])
    put('prop',x,z,{model});
  for(const [x,z] of [[107,139],[104,140],[100,143],[103,159],[104,160],[111,160],[123,162],[130,141],[132,143]]){
    if(m.grid[z][x]==='.')put('pine',x,z)
  }
  put('container',117,149,{model:'pod',name:'运输机 · 空投舱',loot:{ammo:22,core:2,med:1}});
  put('sign',108,151,{name:'机组通话记录',text:'机组　冰湖上空，已经飞出风眼。\n塔台　你前面还有一个！立即返航！\n塔台　收到请回答。'});
  put('container',126,151,{model:'pack',name:'飞行员的随身包',loot:{wire:3,iron:4}});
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
    bear:[[148,95],[129,70]],plow:[[106,58],[182,115]],suppressor:[[176,52],[211,61]],
    alpha:[[120,145]],hare:[[48,160],[62,131],[54,113]],deer:[[83,134],[51,124],[96,149]]
  };
  for(const [kind,spots] of Object.entries(packs))for(const [x,z] of spots)scatter(kind,x,z,14);
  put('container',195,142,{model:'sled',name:'运货雪橇',loot:{med:1,ammo:8}});
  put('container',166,86,{model:'aid',name:'峡谷搜救包',loot:{iron:3,herb:5}});
  put('container',137,92,{model:'pack',name:'登山队 · 远足背包',loot:{ammo:14,wire:4}});
  for(const [x,z] of [[84,41],[225,173]])for(let i=-1;i<=1;i++)m.used.add([x+i,z].join());
  m.trail([[74,35],[68,23],[68,20]],1);m.trail([[116,166],[123,183]],1);
  put('exit',68,20,{name:'北岸救援艇'});put('exit',123,183,{name:'南湾浮桥'});
  // The south rail starts east of the snowy lip of the western landing.
  m.grid[92][59]=m.grid[92][60]=':';
  const map=m.finish([[58,88,93,'雪线冰桥'],[184,108,206,'白桦浮冰'],[143,134,161,'南峡冰桥']]);
  // Watch the far landing of the southern bridge and the northern pass.
  m.patrol(['plow',106,164],['bear',62,53]);
  // Hunt on the southern trail, cover the weather station and guard the east approach.
  m.sentries(['wolf',46,167],['boar',67,167],['wolf',55,141],['owl',45,84],
    ['hound',45,58],['security',63,37],['crawler',94,90],['drone',105,110],
    ['wolf',124,102],['hound',150,164],['drone',178,148],['sled',207,144]);
  // A wide trail can graze the water without crossing it. Keep those
  // slivers as packed bank, and give each rescue landing a full deck
  // after the seeded placement pass, preserving saved object indices.
  for(const [x,z,u,v] of [[146,29,148,30],[90,79,91,80],[92,88,92,88],[197,143,199,145],[150,160,154,163]]){
    for(let j=z;j<=v;j++)for(let i=x;i<=u;i++)if(m.grid[j][i]==='=')m.grid[j][i]=':'
  }
  // Extend the two original trailheads to the sea after scattering, so
  // checkpoints still refer to the same trees, supplies and rescue NPCs.
  map.layout=7;
  map.spawn=[7,168];map.exit=[223,190];
  Object.assign(map.places.find(p=>p.name==='白帆湾'),{x:7,z:168});
  Object.assign(map.places.find(p=>p.name==='曙光港'),{x:223,z:190});
  function move(x,z,u,v,extras){
    const obj=map.objects.find(o=>o.x===x&&o.z===z);
    Object.assign(obj,{x:u,z:v},extras)
  }
  move(68,20,68,19);move(123,183,123,184);
  move(34,163,9,167,{lit:true});
  move(34,167,13,166,{lit:true});
  move(23,166,23,165);move(224,180,225,179);move(222,182,221,182);
  rect(10,166,31,167,':');rect(222,175,224,184,':');
  map.landings=[[67,19,69,20],[122,183,124,184],[152,160,154,162],[3,162,8,168],[9,166,9,168],[222,185,224,190]];
  for(const [x,z,u,v] of map.landings)rect(x,z,u,v,'=');
  map.grid=m.grid.map(row=>row.join(''));
  // Rail coordinates follow the outside edges, including the dog-leg at
  // the keeper's cabin. The two southern cables share the road gradient.
  map.spans=[
    ['suspension',79.5,159.1,103.5,161.8,1],['suspension',79.5,164.7,103.5,167.4,-1],
    ['timber',58.5,88.1,74.5,95.38,1],['timber',74.5,95.38,74.5,102.5,1],
    ['timber',60.5,93.1,71.5,98.45,-1],['timber',71.5,98.45,71.5,104.5,-1],
    ['timber',85.12,62.5,87.4,73.5,-1],['timber',169.4,63.5,167.5,75.5,-1],
    ['timber',172.9,63.5,171.7,72.5,1],['timber',142,126.5,147,120.5,1],
    ['timber',144.8,129.7,150.8,122.7,-1],['timber',151.5,159.5,154.5,159.5,1],
    ['alpine',184.8,113.35,203,131.85,1],['alpine',203,131.85,205.5,138.5,1],
    ['alpine',182.5,116.7,198.65,133.7,-1],['alpine',198.65,133.7,202.14,140.5,-1],
    ['timber',121.5,182,121.5,184.5],['timber',124.5,182,124.5,184.5],
    ['timber',2.5,162,2.5,168.5],['timber',2.5,161.5,8.5,161.5],
    ['timber',221.5,185,221.5,190.5],['timber',224.5,185,224.5,190.5]
  ];
  map.events=[
    {x:24,z:128,name:'猎人木屋',loot:{herb:6,med:1}},
    {x:89,z:121,name:'越冬宿舍',loot:{seed:8,med:1}},
    {x:205,z:151,name:'安置点',loot:{core:2,wire:4}},
    {x:174,z:42,name:'驻军营房',hot:true,loot:{ammo:24,core:3}},
    {x:134,z:54,name:'白岩矿井',hot:true,loot:{ironOre:16,core:3}},
    {x:117,z:149,name:'冰湖残骸',hot:true,loot:{med:1,core:3}}
  ];
  const interiors={
    猎人木屋:['blizzard',['fallenChair',3,1,-1],['fallenPlant',-3,2],
      ['winterKit',1.86,-.87],['papers',1.55,1.21,1],['planks',-1.69,1.35]],
    雪松锯木场:['collapse',['fallenTable',2,1],['tools',2.01,-.35],
      ['planks',-1.57,-1.32],['planks',1.83,1.98],['tins',-1.71,1.86]],
    越冬宿舍:['blizzard',['fallenPlant',-3,2],['laundry',2.24,-.41],['papers',-1.72,1.35],
      ['fallenChair',-3,2,0,2],['winterKit',1.99,-.14,0,2],['books',-1.89,-.12,0,2]],
    科考队食堂:['frost',['fallenTable',2,1],['dishes',1.69,-.31],['tins',-1.76,1.89],
      ['tins',2.08,-.19,0,2],['dishes',-1.73,-.13,0,2]],
    旧图书室:['collapse',['fallenShelf',-3,-2],['fallenBench',-2,1],
      ['books',-1.82,-1.32],['books',1.84,-.43],['papers',1.6,1.76],['planks',-1.43,1.98]],
    驻军营房:['blizzard',['fallenShelf',3,1,-1],['tools',1.76,.59,1],['laundry',-1.98,1.93],
      ['fallenChair',2,1,1,2],['papers',2.03,-.12,0,2],['winterKit',-2.21,-.13,0,2]],
    靶场器械库:['collapse',['fallenShelf',-3,-2],['fallenChair',1,1],
      ['tools',-1.65,-1.13],['planks',2.21,-.61],['tins',-1.37,1.46]],
    安置点:['frost',['fallenCart',-3,2],['meds',-1.64,1.61],['laundry',2.03,-.87],['papers',1.83,.89,1]],
    极光科考中心:['blizzard',
      ['fallenTable',-10,-5],['fallenPlant',3,3,-1],['fallenShelf',12,-8],['fallenChair',8,-4,1],
      ['tools',-10.02,-3.72],['coreTray',-8.51,-6.5,1],['coreTray',-10.98,2.44],['planks',-7.95,5.64],
      ['papers',-3.31,4.71],['tins',-11.72,.48],['books',11.33,-6.71],['papers',9.77,-3.62],
      ['tools',9.21,6.47],['winterKit',7.69,2.69],['papers',3.77,-3.58],['papers',4.23,7.32],
      ['fallenShelf',-11,-2,0,2],['fallenChair',-8,4,1,2],['fallenBench',3,4,0,2],['fallenPlant',10,8,0,2],
      ['books',-10.45,-.59,0,2],['papers',-7.87,-3.42,0,2],['planks',-9.32,-7.14,1,2],
      ['books',-10.61,2.51,0,2],['papers',-8.42,5.72,0,2],['papers',-3.11,-2.43,0,2],
      ['tools',9.61,-6.83,1,2],['papers',10.54,-.58,0,2],['planks',8.1,2.37,0,2],
      ['tools',11.45,5.67,0,2],['papers',3.42,5.49,0,2]]
  };
  for(const b of map.houses){
    const [wear,...entries]=interiors[b.name];
    distressRoom(map,b,wear,entries)
  }
  return {...map,returnAt:[84,41],basement:institute()}
}
function quarantine(){
  const m=plan({id:'quarantine',name:'地下隔离中心',theme:'lab',w:69,h:61,
    subtitle:'第七码头 · 收容区',hint:'在病房与机房分别解除封锁。击败北侧的典狱长后，可乘应急升降机到西岸登艇撤离。',spawn:[34,54],exit:[34,57]},28);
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
  put('lift',43,6,{name:'应急升降机 · 西岸撤离',requires:'clear',to:[16,104]});
  put('container',34,5,{model:'files',name:'航线图档案柜 · 封存航线图',text:'白鸥号离港后改过三次航向。航线图上没有标出风暴的位置。',loot:{portLog:1,core:4,watch:1,iron:9}});
  put('container',8,51,{model:'meds',name:'无菌柜',loot:{med:1,herb:6}});
  put('container',58,50,{model:'work',name:'维修工作台',loot:{ammo:12,iron:8}});
  put('sign',36,52,{name:'隔离中心通行须知',text:'北侧收容区须经两处终端授权。\n西翼　隔离病房　　东翼　机房\n南侧升降机通往临时医疗中心。'});
  for(const [x,z,k] of [[30,42,'security'],[38,42,'crawler'],[9,33,'medic'],[56,39,'fork'],[59,34,'repair'],[13,46,'sweeper'],[34,12,'warden']])enemy(k,x,z);
  // Watch the two cross-corridors, away from the interlock and the boss.
  m.sentries(['sweeper',26,29],['security',42,29]);
  const map=m.finish();
  // Paired lockers break up the line to the records desk. The generators
  // on the entry side leave more room for evading the warden's charge.
  for(const s of [-1,1]){
    for(const u of [3,4])put('prop',34+s*u,8,{model:'barracks',cover:true});
    put('prop',34+s*4,16,{model:'engine',turn:s,cover:true});
    put('prop',34+s*9,12,{model:'barracks',turn:-s,cover:true});
    for(const u of [3,8,11])put('lamp',34+s*u,12);
    put('lamp',34,12+s*5)
  }
  map.layout++;
  return map
}
// Stations along the keel store the half-beam and the rise of the sheer.
// Use the same profile for the walkable deck and the curved steel plating.
const liner={x:126,z:69,sections:[
  [-41.5,0,.46],[-41.1,3,.42],[-39.8,5.5,.34],[-37.4,7.35,.19],[-34,8.28,.09],
  [-31,8.5,0],[-29.5,8.5,0],[-26.5,8.5,0],[-2.5,8.5,0],[2.5,8.5,0],
  [17.5,8.5,0],[20.5,8.5,0],[25,8.05,.13],[30,6.95,.36],[34.5,5.05,.66],[38,2.62,.97],[41,0,1.33]
],gangways:[[0,1,5,8],[0,-1,5,5],[-28,-1,3,2],[19,-1,3,2]]};
// Only the two walking shortcuts cut across the park.
const footpaths=[[96,165,119,180],[133,180,159,165]];
function port(){
  const m=plan({id:'tideport',name:'青苔旧港',theme:'forest',w:256,h:224,liner,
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
    [[44,84],[44,157],[87,157]],[[165,157],[184,157]],[[206,157],[206,44],[126,44]],
    [[19,106],[235,106]],[[37,134],[206,134]],[[45,86],[45,69],[206,69]],
    [[62,69],[62,92]],[[191,69],[191,94]],[[80,157],[80,180],[177,180],[177,157]]
  ])trail(path,2);
  rect(85,109,86,115,':');rect(181,160,184,166,':');
  const spot=(x,z,name)=>places.push({x,z,name});
  const bin=(x,z,model,name,loot)=>put('container',x,z,{model,name,loot});
  const note=(x,z,name,text)=>put('sign',x,z,{name,text});
  const prop=(x,z,model)=>put('prop',x,z,{model});
  const moor=(x,z,u,v,turn,boat)=>put('prop',x,z,{model:'mooring',berth:[u,v,turn,boat]});
  const stash=(x,z,name,model,loot,w=5,d=4)=>{
    const house=room(x,z,w,d,name,model);
    const [fixture,label]={
      潮声渔具店:['creel','渔篓'],海鲜餐厅:['pantry','备餐架'],旅馆:['case','住客行李'],旧公寓:['closet','衣橱'],
      洗衣店:['washer','洗衣机'],幼儿园:['schoolbag','儿童书包'],社区厨房:['pantry','碗柜'],海员住宅:['gear','船员更衣柜'],
      邮局:['mail','分信柜'],活动室:['files','资料柜'],杂货铺:['pantry','杂货架'],裁缝铺:['closet','布料橱'],
      旧钟表店:['work','修表台'],小花店:['seeds','育苗架'],便利店:['pantry','零食架'],药房:['meds','药柜'],
      五金行:['work','工具车'],旧银行:['safe','金库保险柜'],花店:['seeds','育苗架'],玩具店:['schoolbag','玩具背包'],
      珠宝行:['safe','珠宝保险柜'],面包房:['pantry','烘焙架'],修理厂:['work','零件台'],发电站:['gear','电工柜'],
      货运办公室:['files','货单柜']
    }[name];
    bin(x-w+(w===4&&house.loft?1:2),z,fixture,name+' · '+label,loot);
  };
  m.vault(212,92,'pass','维修船坞','到东南货运办公室或西侧护士站找港区通行证。','灯塔维修台',{lens:1,core:2,iron:6,spore:4});
  // A narrow landing pier, in sight of the fishing fleet.
  rect(94,200,156,218,'~');rect(115,194,137,201,'~');rect(123,193,129,208,'=');
  rect(118,195,135,197,'=');
  for(const [x,z] of [[118,196],[121,204],[132,194],[114,198],[139,197],[123,199],[129,201]])grid[z][x]='=';
  rect(113,193,119,198,'=');rect(132,193,140,198,'=');rect(121,203,123,205,'=');
  moor(116,198,117,200.4,0,'skiff');
  moor(134,198,135,200.5,0,'trawler');
  moor(129,206,131.6,206,1,'rescue');
  spot(126,201,'南部渔港');
  bin(129,201,'pack','水手行囊',{med:1,ammo:10,seed:3});
  note(123,199,'南部渔港','西　居民街、临时医疗中心、西岸救生艇\n北　候船大厅、远洋号、北部防波堤\n东　工业区、货运码头');
  for(const [x,z] of [[121,204],[132,194],[114,198],[139,197]])prop(x,z,'nets');
  stash(111,187,'潮声渔具店','nets',{wire:4,iron:3});
  stash(141,187,'海鲜餐厅','cafe',{herb:4,turnip:5});
  bin(118,196,'creel','系绳渔篓',{herb:3,seed:4});
  spot(48,142,'居民街区');
  for(const [i,name] of ['旅馆','旧公寓','洗衣店','幼儿园','社区厨房','海员住宅','邮局','活动室','杂货铺','裁缝铺','旧钟表店','小花店'].entries()){
    const x=[30,56,70][i%3],z=[119,128,142,152][Math.floor(i/3)];
    const style=['lodge','lodge','engine','books','cafe','lodge','books','cafe','shop','shop','timber','shop'][i];
    stash(x,z,name,style,i%3===0?{med:1,herb:3}:i%3===1?{wire:2,seed:3}:{wood:4,turnip:2},4,3);
  }
  note(42,137,'门框上的粉笔字','去候船厅找我们，靠东边寄存处。\n窗台上的天竺葵也带上。');
  spot(126,146,'商业街');
  for(const [i,[name,style,loot]] of [
    ['便利店','cafe',{turnip:4,seed:4}],['药房','clinic',{herb:5,med:1}],
    ['五金行','timber',{iron:7,wire:3}],['旧银行','books',{core:1,wire:4}],
    ['花店','shop',{seed:7,herb:3}],['玩具店','shop',{lacquer:5,wood:6}],
    ['珠宝行','shop',{lacquer:4,core:2}],['面包房','cafe',{turnip:6,herb:3}]
  ].entries())stash([96,113,139,156][i%4],i<4?141:157,name,style,loot,6,5);
  put('radio',156,139,{name:'银行保管室',text:'押运袋封签　珠宝行卷闸钥匙一把。拆封即报警。',loot:{brassKey:1},alarm:[[153,149],[163,146]]});
  put('door',139,162,{name:'珠宝行卷闸',key:'brassKey',hint:'去银行保管室查找黄铜钥匙。'});
  grid[162][138]=grid[162][140]='#';
  spot(47,92,'临时医疗中心');
  room(47,89,17,10,'临时医疗中心','clinic');
  put('npc',43,103,{name:'采药人 · 小榆',portrait:'yu',
    text:'哎，脚往边上挪挪。缝里那棵心心草我留着结籽呢。\n你也来找人的？封港那晚空了十七张床。我在西边护士站翻了半天，也没找着他们转去哪儿了。\n门口两辆救护车，药都搁在车尾。要走的话，顺着这条路往西，有艘救生艇。',
    giftText:'这几棵是我早上采的，你拿去吧。药膏盖子有点松，别倒着装。',loot:{herb:5,med:1}});
  for(const x of [35,40,53,58])for(const z of [84,90,95])prop(x,z,'cot');
  bin(32,94,'trolley','护士站 · 护理推车',{pass:1,med:1});
  bin(59,83,'meds','密封药柜',{med:1,herb:6});
  note(43,83,'护士交班簿','03:00　查房，空床十七张。\n转院单和出院单都没收到。\n早班请跟东门核对人数。');
  put('radio',49,83,{name:'医生办公室 · 隔离权限',text:'准予进入地下隔离中心。请从医院东门外的升降机下楼。',loot:{med:1,wire:2},grant:'isolation'});
  put('hatch',67,96,{name:'进入隔离中心'});
  put('exit',19,106,{name:'西岸救生艇'});
  moor(16,103,12.8,99.3,-1,'rescue');
  spot(126,113,'中央候船厅');
  room(126,114,19,11,'候船大厅','seats');
  for(const x of [111,118,132,139])for(const z of [109,115,121]){
    prop(x,z,'seats');
    const [model,name]=[['pack','旅客背包'],['case','遗落行李箱'],['schoolbag','儿童书包']][(z-109)/6];
    bin(x+2,z,model,name,z===109?{wire:2}:z===115?{lacquer:3}:{seed:4});
  }
  put('radio',121,106,{name:'候船厅广播',text:'“抱孩子的往前走。大件行李请寄存在东边柜台。穿红毛衣的小姑娘，你妈妈在广播室等你。”',loot:{core:1},alarm:[[126,118],[127,108]]});
  // Bring both outer piers alongside. Leave water ahead of the stem and astern.
  spot(liner.x,liner.z,'远洋号');
  rect(65,56,183,85,'~');
  for(const [x,u] of [[62,99],[144,186]])rect(x,56,u,58,'=');
  for(const x of [62,186])rect(x-1,56,x+1,71,'=');
  for(const [i,[a,r]] of liner.sections.entries()){
    if(!i)continue;
    const [b,s]=liner.sections[i-1];
    for(let u=Math.ceil(b);u<a;u++){
      const d=Math.floor(s+(r-s)*(u-b)/(a-b));
      rect(liner.x+u,liner.z-d,liner.x+u,liner.z+d,'i')
    }
  }
  for(const [dx,side,width,length] of liner.gangways){
    const x=liner.x+dx,w=(width-1)/2;
    for(let j=1;j<=length;j++){
      const z=liner.z+side*(8+j);
      rect(x-w,z,x+w,z,'=')
    }
  }
  // Through doors lead to both promenades and to the forecastle and stern.
  m.houses.push({x:126,z:69,w:26,d:5,name:'远洋号',style:'liner',gates:[5,5,5,5],
    decks:['动力舱','客舱','宴会厅','船长室'],flights:[121,139,112]});
  for(let x=100;x<=152;x++)for(let z=64;z<=74;z++){
    const a=abs(x-126),b=abs(z-69);
    if(a===26||b===5)grid[z][x]=min(a,b)<=2?':':'#'
  }
  for(const x of [107,117,122,131,135,145]){
    for(const z of [66,72])prop(x,z,'dining')
  }
  for(const x of [104,121,131,148])for(const z of [65,73])prop(x,z,'salonPost');
  for(const x of [90,96,155,160])for(const s of [-1,1])prop(x,69+s*(x===160?3:5),'capstan');
  for(const x of [94,158])prop(x,69,'mastFoot');
  for(const x of [92,117,135,157])for(const z of [63,75])put('lamp',x,z,{low:true});
  note(123,72,'远洋号宴会厅','北墙西梯　上行至船长室\n北墙东梯　下行至客舱\n往动力舱请在客舱换梯下行。');
  put('radio',114,68,{name:'自动钢琴',text:'曲目卡　远洋号离港舞会　第一支舞《离岸》',loot:{lacquer:3},music:true});
  for(const x of [91,105,147,159])bin(x,70,x<147?'case':'pack','远洋号 · 客舱行李',{wire:3,med:1});
  // All four decks occupy the same footprint. Keep the fore-and-aft aisle
  // and the two landings at either end of each companionway clear.
  for(const [storey,name,style,loot] of [
    [2,'船长室','charts',{core:2,wire:5}],
    [-1,'客舱','berth',{lacquer:7,herb:6}],
    [-2,'动力舱','engine',{iron:10,core:2}]
  ]){
    const place=(kind,x,z,extra)=>m.objects.push({kind,storey,x,z,...extra});
    const item=(x,z,model)=>place('prop',x,z,{model});
    for(const x of [105,118,132,146]){
      item(x,67,style);item(x,72,style);
      if(storey===-1){
        for(const j of [67,72]){item(x+3,j,'cabinDivider');item(x-2,j,'cot')}
      }else{
        item(x+3,72,storey===2?'books':'tools');item(x-2,67,storey===2?'desk':'barrel')
      }
      const [model,label]=storey===2?['files','航海档案柜']:storey===-1?['closet','衣柜']:['work','维修台'];
      place('container',x+2,70,{model,name:name+' · '+label,loot:x===146?loot:{scrap:3,wire:2}})
    }
    for(const x of [104,111,118,125,132,139,146])place('lamp',x,71,{low:true});
    item(126,67,storey===2?'helm':storey===-1?'seats':'turbine');
    item(126,72,storey===2?'consoleDesk':storey===-1?'plant':'tools')
  }
  // Keep sentries in the combat area on the weather deck and beside the piers.
  for(const [kind,x,z] of [['security',98,75],['guard',157,68],['hermit',101,62],
    ['security',149,76],['repair',81,57],['carrier',164,57]])scatter(kind,x,z);
  spot(206,158,'工业区');
  stash(190,157,'修理厂','engine',{scrap:6,iron:8});
  stash(216,158,'发电站','engine',{core:1,wire:5});
  stash(196,143,'货运办公室','books',{pass:1,wire:3});
  bin(219,143,'fuel','维修船油桶',{wire:2,iron:3});
  put('radio',213,143,{name:'泵站 · 远程加油',text:'东堤维修船已加满油。防盗器未解除，发动时会鸣笛报警。',grant:'fuel',loot:{scrap:2}});
  spot(203,119,'集装箱堆场');
  for(let i=0;i<6;i++)for(const z of [115,126]){
    const x=187+i*7;
    for(let j=-2;j<=2;j++)prop(x+j,z,'cargo'+i);
    bin(x,z+2,['work','pack','seeds','aid','gear','safe'][i],['装配台','补给背包','育苗架','医疗背包','电子设备柜','封存保险柜'][i],
      [{iron:4},{wood:6},{seed:5},{med:1},{wire:5},{core:1}][i])
  }
  note(210,111,'烧焦的货单','货号　M-07　　冷藏，避光\n收货单位　〔字迹被刮去〕');
  put('exit',234,106,{name:'东堤维修船',requires:'fuel'});moor(237,107,240.6,103.6,1,'trawler');
  spot(199,67,'货运码头');
  for(const x of [193,212]){prop(x,63,'crane');bin(x,67,'gear','吊机工具柜',{scrap:5,iron:4})}
  spot(125,39,'港务大楼');
  room(125,40,16,10,'港务大楼','books');
  note(114,39,'白鸥号维修单','左舷补板两块，换主帆一面。\n试航合格，准予离港。\n下一港　落叶林场（装木料）');
  put('radio',136,37,{name:'封港记录 · 隔离权限',text:'“末班船已离港。各船听清，谁也别再靠岸。医院的人走东门，隔离中心的升降机给你们开了。”',grant:'isolation',loot:{core:2},alarm:[[129,47],[132,40]]});
  put('radio',117,44,{name:'凌晨三点 · 监控回放',text:'栈桥 C-07　03:17:00 至 03:17:07　七人走向码头。后续录像损坏。',loot:{wire:2},film:true});
  put('container',125,34,{model:'files',name:'隔离记录柜 · 交班档案',text:'记录缺了七页。最后一行写着，病人离开海水后，疼痛明显减轻。但增生速度似乎更快了。',loot:{quarantineLog:1,core:1}});
  for(const x of [112,121,130,138])prop(x,42,'books');
  spot(127,16,'北部防波堤');moor(128,11,131,7.2,0,'rescue');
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
    gull:[[141,193],[119,181],[96,173],[88,70],[118,70],[163,69],[135,21]],
    fisher:[[180,165],[190,103],[59,78],[208,52],[78,107]],
    riot:[[128,115],[156,150],[122,37],[153,73]],
    carrier:[[194,111],[224,134],[193,64]],medic:[[43,93],[65,109],[61,81]],rockcrab:[[23,113],[131,22],[178,57]]
  };
  for(const [kind,points] of Object.entries(groups))for(const [x,z] of points)scatter(kind,x,z,10);
  const events=[
    {x:27,z:119,name:'旅馆',loot:{med:1,herb:4}},
    {x:59,z:83,name:'密封药柜',loot:{med:1,herb:8}},
    {x:92,z:141,name:'便利店',loot:{turnip:7,seed:8}},
    {x:147,z:70,name:'远洋号',hot:true,loot:{core:3,wire:9}},
    {x:222,z:117,name:'黑色保险柜',hot:true,loot:{core:3,iron:8}},
    {x:113,z:109,name:'候船大厅',hot:true,loot:{core:2,lacquer:8}}
  ];
  const crossings=[[73,99,87,'医院浮桥'],[167,113,182,'货场浮桥'],[73,147,82,'商街浮桥']];
  const spans=[];
  for(const [a,b] of [[73.5,86.5],[167.5,181.5]]){
    for(const side of [-1,1])spans.push(['girder',a,106+2.5*side,b,106+2.5*side])
  }
  for(const x of [73.5,173.5]){
    const west=x<100;
    for(const side of [-1,1])spans.push(['arch',x,134+2.5*side,x+8,134+2.5*side]);
    // On the southern T, leave both turns onto the fishing pier open.
    spans.push(['quay',x+(west?1:0),154.5,x+8,154.5],['quay',x,159.5,x+(west?4:1),159.5],
      ['quay',x+(west?4:1),159.5,x+(west?4:1),166.5],['quay',x+(west?8:6),159.5,x+(west?8:6),166.5]);
    if(!west)spans.push(['quay',x+6,159.5,x+8,159.5])
  }
  spans.push(['pier',122.5,198.5,122.5,202.5],['pier',129.5,198.5,129.5,204.5],
    ['pier',60.5,55.5,99.5,55.5],['pier',63.5,58.5,96.5,58.5],
    ['pier',143.5,55.5,187.5,55.5],['pier',146.5,58.5,184.5,58.5],
    ['pier',60.5,55.5,60.5,66.5],['pier',63.5,58.5,63.5,66.5],
    ['pier',184.5,58.5,184.5,66.5],['pier',187.5,55.5,187.5,66.5]);
  // The north-west corner and cardinal heading define each parking space.
  // Keep the emergency entrance, pedestrian crossings and loading aisles clear.
  const vehicles=[
    ['ambulance',51,104,2,'ivory','glass',{med:1,herb:4}],
    ['ambulance',34,100,0,'white','engine',{med:1,herb:5}],
    // Repair yard, container wharf and dock approaches.
    ['boxTruck',194,96,0,'saffron','glass',{scrap:3,wire:2,iron:2}],
    ['flatbed',196,110,2,'ocean','engine',{iron:4,scrap:2}],
    ['boxTruck',197,153,1,'brick','rust',{iron:3,wire:1,lacquer:2}],
    ['flatbed',214,139,0,'saffron','glass',{ironOre:4,iron:2,scrap:1}],
    ['boxTruck',193,76,2,'ocean','rust',{wire:3,scrap:2}],
    ['flatbed',215,103,0,'brick','rust',{scrap:4,iron:2,wire:1}],
    // Residential streets, terminal and market.
    ['sedan',42,118,3,'ocean','engine',{wire:1,scrap:1}],
    ['sedan',37,125,0,'brick','glass',{seed:3,herb:2}],
    ['sedan',45,141,1,'saffron','rust',{wood:3,seed:1}],
    ['sedan',50,137,2,'ocean','glass',{med:1,herb:1}],
    ['sedan',35,160,0,'ivory','engine',{iron:1,scrap:2}],
    ['sedan',51,160,2,'brick','rust',{spore:1,seed:2}],
    ['sedan',30,114,2,'plum','rust',{herb:2,wire:1}],
    ['sedan',127,141,1,'brick','engine',{scrap:1,ammo:4}],
    ['sedan',120,155,3,'ivory','glass',{wood:2,wire:1}],
    ['sedan',98,130,0,'saffron','rust',{seed:2,lacquer:1}],
    ['sedan',145,129,2,'plum','glass',{med:1,ammo:3}],
    ['sedan',152,107,0,'ivory','rust',{scrap:1,iron:1}],
    ['sedan',124,186,3,'ocean','glass',{med:1,seed:2}],
    ['sedan',90,117,1,'plum','engine',{scrap:2,wood:2}],
  ].map(([model,x,z,heading,paint,damage,loot])=>{
    const length=model==='sedan'?4:model==='ambulance'?5:7,width=length===7?3:2;
    const w=heading%2?width:length,d=heading%2?length:width;
    for(let j=z;j<z+d;j++)for(let i=x;i<x+w;i++)m.used.add(i+','+j);
    return {model,x,z,heading,paint,damage,w,d,loot}
  });
  // Salt spray, storm damage, shuttered shops and the overgrown back
  // streets persist across visits. Never roll on the expedition RNG here.
  const wear={
    salt:['海鲜餐厅','幼儿园','社区厨房','药房','面包房'],
    ivy:['旅馆','活动室','小花店','花店','旧银行','临时医疗中心'],
    boards:['邮局','杂货铺','珠宝行','旧钟表店','发电站','货运办公室'],
    storm:['潮声渔具店','洗衣店','裁缝铺','便利店','五金行','候船大厅'],
    ruin:['旧公寓','海员住宅','玩具店','修理厂','港务大楼']
  };
  // Local offsets, quarter turn, optional storey. Tip existing fixtures
  // in place so the indices used by saved searches and co-op stay stable.
  // Small spills are floor art and do not occupy an interaction square.
  const interiors={
    潮声渔具店:[['fallenBench',-2,3],['tools',2,-.23],['planks',-1.86,1.54],['tins',-1.67,-1.73]],
    海鲜餐厅:[['fallenTable',2,1],['dishes',2.51,-.2],['tins',-1.46,-1.76]],
    旅馆:[['fallenPlant',-3,2],['papers',2.12,-.16],['laundry',1.96,-.04,0,2],['papers',-2.05,-.32,0,2]],
    旧公寓:[['fallenChair',3,1,-1],['fallenPlant',-3,2],['laundry',2.3,-.19],['planks',-1.86,1.28],
      ['fallenShelf',3,2,0,2],['books',2.21,-.1,0,2],['papers',.99,1.12,-1,2],['books',-2.25,-.42,0,2]],
    洗衣店:[['fallenShelf',2,1,1],['laundry',1.53,-.46],['laundry',-1.62,1.6],['tools',-1.37,-1.04]],
    幼儿园:[['toys',1.91,-.53],['books',-1.88,1.43]],
    社区厨房:[['dishes',1.93,-.27],['tins',-1.76,1.44]],
    海员住宅:[['fallenTable',3,1,1],['fallenPlant',-3,2],['papers',1.64,.81,1],['laundry',1.94,-1.45],['planks',-1.43,-1.32]],
    邮局:[['fallenShelf',3,-2],['papers',2.13,-.81],['books',-2.34,1.32],['papers',1.63,1.68]],
    活动室:[['fallenTable',2,1],['dishes',1.54,-.36],['books',-1.92,1.33]],
    杂货铺:[['fallenShelf',-3,-2],['tins',-1.99,-1.05],['tins',2.21,-.38],['papers',-1.83,1.66]],
    裁缝铺:[['fallenShelf',3,-2],['laundry',2.18,-.7],['laundry',-1.49,1.48],['papers',-1.77,-1.12]],
    旧钟表店:[['fallenChair',-3,2],['tools',1.83,-.36],['papers',-1.48,-1.06]],
    小花店:[['fallenPlant',2,-1,1],['fallenPlant',-2,1],['papers',1.75,1.73]],
    便利店:[['fallenShelf',-2,1,1],['fallenShelf',3,-2],['fallenPlant',5,4],
      ['tins',-3.24,1.78,-1],['tins',2.68,-.8],['papers',3.78,1.37],['planks',-1.69,-1.46]],
    药房:[['fallenCart',3,-2],['meds',2.85,-.67],['papers',-1.91,2.39],['meds',-2.14,-.76]],
    五金行:[['fallenBench',-2,4],['fallenShelf',-2,-4],['tools',-2.23,.56],['tools',2.85,-.21],
      ['planks',-3.09,2.82],['planks',2.12,2.6],['tins',-1.88,-2.62]],
    旧银行:[['fallenPlant',4,2],['papers',2.19,-.52],['papers',-2.67,2.3],['books',-3.36,-1.08],
      ['fallenShelf',-4,-4,0,2],['fallenChair',2,0,1,2],['papers',2.54,1.46,0,2],
      ['books',-3.88,-2.72,0,2],['papers',-2.79,-1.08,-1,2],['books',4.48,-1.97,1,2]],
    花店:[['fallenPlant',-3,2,1],['fallenPlant',3,-2],['fallenBench',-2,4],['papers',1.96,2.36],['planks',-1.89,-1.42]],
    玩具店:[['fallenShelf',3,-2],['fallenShelf',-3,-2,1],['fallenTable',4,2],['fallenBench',-2,4],
      ['toys',2.34,-.69],['toys',-2.53,2.51,-1],['books',-1.63,-1.96,-1],['papers',1.77,1.47],
      ['planks',3.54,3.4],['toys',4.41,.15,1]],
    珠宝行:[['fallenChair',4,2,-1],['papers',2.25,-.47],['tools',-2.84,2.3],['planks',3.04,3.55]],
    面包房:[['fallenPlant',5,4],['dishes',-2.43,-.34],['tins',3.54,2.32],
      ['fallenTable',2,0,0,2],['tins',2.43,1.37,0,2],['papers',-3.76,-1.4,0,2]],
    临时医疗中心:[
      ['fallenCart',-14,-3],['fallenChair',-9,-8],['fallenPlant',7,-5],['fallenCart',6,3,1],['fallenBench',6,8],
      ['meds',-13.46,-1.71],['papers',-15.38,-3.98,1],['laundry',-10.29,1.56],['meds',-8.63,4.89],
      ['papers',-3.56,3.62],['papers',-9.72,-6.68],['papers',-3.07,-3.84,1],['meds',4.08,-3.29],
      ['laundry',9.46,-5.37,1],['meds',7.54,3.21],['laundry',12.79,1.64],['papers',3.82,6.34],['meds',13.87,5.18],
      ['fallenCart',11,-2,0,2],['fallenCart',-11,4,1,2],['fallenShelf',-8,8,0,2],['fallenBench',3,4,0,2],
      ['meds',10.53,-.66,0,2],['papers',12.64,-2.92,1,2],['laundry',8.37,-5.34,0,2],
      ['meds',-9.88,-6.57,1,2],['papers',-3.04,-2.42,0,2],['laundry',-12.41,-1.23,1,2],
      ['meds',-12.51,4.53,0,2],['books',-8.27,6.62,0,2],['laundry',9.77,3.58,1,2],
      ['papers',2.9,5.44,0,2],['meds',12.35,6.84,0,2]],
    候船大厅:[
      ['fallenBench',-15,-5],['fallenBench',-8,1,1],['fallenBench',6,1],['fallenBench',13,-5,-1],
      ['fallenBench',13,7],['fallenPlant',-4,3],['fallenShelf',16,-8],
      ['papers',-9.26,-6.77],['laundry',-15.29,-3.46],['books',-9.92,-1.03,1],['toys',-8.09,5.73],
      ['papers',-6.33,2.54],['laundry',-15.38,5.36,-1],['papers',-14.56,.04],['planks',-4.74,-2.64,1],
      ['papers',6.66,-6.78],['papers',6.45,2.39],['toys',7.18,5.61,1],['laundry',9.12,-.67],
      ['laundry',15.91,2.7,-1],['books',15.8,-6.72],['planks',13.77,-3.45],['papers',13.67,5.77],
      ['laundry',9.94,7.59],['papers',13.62,-.41]],
    修理厂:[['fallenShelf',-2,-3],['fallenBench',-2,3],['fallenPlant',4,3],['tools',1.81,-.34],
      ['planks',-1.84,-1.52],['tins',-2.45,1.39],['tools',1.73,2.54]],
    发电站:[['fallenChair',-2,3],['tins',-1.68,1.61],['tools',2.47,-.58,1],['planks',1.89,2.42]],
    货运办公室:[['fallenShelf',-2,-3],['fallenPlant',4,3],['papers',2.13,2.34],['books',-1.55,-1.57],['papers',-1.49,.74,1]],
    港务大楼:[
      ['fallenShelf',-13,-7],['fallenShelf',-4,2,1],['fallenChair',-5,-2],['fallenPlant',-4,-6],
      ['fallenTable',-12,5],['fallenBench',5,8],['fallenTable',11,4],['fallenShelf',13,2],['fallenChair',5,-2,-1],
      ['books',-12.89,-5.65],['papers',-11.3,-4.63,-1],['papers',-9.42,-1.79],['books',-5.43,2.24,1],
      ['papers',-5.26,-.76],['planks',-3.48,3.61],['books',-11.54,2.18],['papers',-10.61,4.56,1],
      ['papers',-6.27,7.46],['papers',2.37,-3.73],['books',11.67,-6.3,1],['papers',6.07,-1.07,1],
      ['tools',9.61,-1.58],['planks',13.14,-4.57],['books',12.87,3.21],['papers',9.68,4.36,1],
      ['papers',5.31,3.36],['planks',3.09,7.13,1]]
  };
  for(const b of m.houses){
    if(b.style==='liner')continue;
    const finish=Object.keys(wear).find(k=>wear[k].includes(b.name));
    if(!finish)throw Error('缺少旧港建筑外观 '+b.name);
    distressRoom(m,b,finish,interiors[b.name])
  }
  const map=m.finish(crossings);
  // The fork crosses the western junction. The two streets beyond it
  // lead separately to the rescue boat and to the medical centre.
  m.patrol(['fork',88,181],['riot',27,136],['medic',86,144]);
  // Flank the fish docks, pair units on the main concourse and secure the freight road.
  m.sentries(['gull',105,197],['crawler',147,196],['sweeper',79,181],
    ['scanner',60,166],['sweeper',69,135],['drone',44,128],['crawler',86,137],
    ['sweeper',126,152],['security',144,133],['guard',125,101],['scanner',143,50],
    ['fork',164,181],['crawler',178,171],['security',195,166],['sweeper',208,158]);
  // Keep road and scenery generation anchored at the original junctions.
  map.layout=11;
  map.spawn=[126,208];map.exit=[127,9];
  Object.assign(places.find(p=>p.name==='南部渔港'),{z:208});
  Object.assign(places.find(p=>p.name==='北部防波堤'),{z:9});
  Object.assign(map.objects.find(o=>o.name==='西岸救生艇'),{x:16,z:104});
  Object.assign(map.objects.find(o=>o.name==='东堤维修船'),{x:237,z:108});
  Object.assign(map.objects.find(o=>o.name==='水手行囊'),{z:207,lit:true});
  return {...map,footpaths,spans,vehicles,events,returnAt:[67,98],basement:quarantine()}
}
// A single empty hall, without the settlement, patrol and loot passes in finish().
function trial(){
  const info={id:'trial',name:'试炼大厅',trial:true,theme:'forest',stage:1,layout:1,
    w:51,h:49,spawn:[25,38],exit:[28,38],exitName:'南侧栈桥',
    subtitle:'离线试玩 · 自选怪物和首领，练习走位与出招。',
    hint:'从南门进厅，左手边是怪物召唤器。靠近后可反复召唤、清场或返回家园。'};
  const {rect,grid,objects,put}=plan(info,1);
  rect(9,8,41,35,':');
  rect(22,36,29,38,'=');
  rect(10,9,40,33,'#');
  rect(11,10,39,32,'i');
  rect(24,33,26,33,':');
  put('radio',23,31,{name:'怪物召唤器',summoner:true,lit:true,loot:{},text:'选择要召唤的怪物。'});
  put('exit',9,21,{name:'西侧码头'});
  put('exit',41,21,{name:'东侧码头'});
  const hall={x:25,z:21,w:15,d:12,name:info.name,style:'seats',gates:[0,0,3,0]};
  return {...info,grid:grid.map(row=>row.join('')),houses:[hall],objects,enemies:[]}
}
const terraces=require('./terraces.cjs');
const routes=[snow(),port(),...require('./stage-two.cjs')(plan)];
const papers=require('./field-papers.cjs');
fs.mkdirSync(path.join(__dirname,'..','maps','offline'),{recursive:true});
for(const [i,map] of [...routes,trial()].entries()){
  const file=map.trial?'offline/trial':String(i+1).padStart(2,'0')+'-'+map.id;
  if(!map.trial&&!map.inclines)terraces(map);
  if(map.basement){map.basement.stage=map.stage;terraces(map.basement)}
  // Paper locations never participate in seeded object rolls or saved indices.
  for(const floor of [map,map.basement])if(papers[floor?.id])floor.papers=papers[floor.id];
  // Keep one grid row or placed object per line for straightforward diffs.
  function encode(m,indent='  '){
    const rows=Object.entries(m).map(([key,val])=>{
      const lines=['grid','elevation','roads','spans','vehicles','places','houses','objects','enemies','papers'].includes(key);
      const encoded=lines?'[\n'+val.map(o=>indent+'  '+JSON.stringify(o)).join(',\n')+'\n'+indent+']':
        key==='basement'?encode(val,indent+'  '):JSON.stringify(val);
      return indent+JSON.stringify(key)+': '+encoded
    });
    return '{\n'+rows.join(',\n')+'\n'+indent.slice(2)+'}'
  }
  fs.writeFileSync(path.join(__dirname,'..','maps',file+'.json'),encode(map)+'\n');
  console.log(file,map.w,map.h,map.objects.length,map.enemies.length)
}
