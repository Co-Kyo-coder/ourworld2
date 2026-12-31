// Stage II · 异样. Each route owns its coastline, path graph, encounters and local objective.
// Coordinates are inclusive. The same plans generate the collision, atlas and rendered terrain.
'use strict';
const terraces=require('./terraces.cjs');
const {abs,hypot,round,sin,cos}=Math;
const w=224,h=192;
// Mark existing mineral nodes after the scenery pass. Never consume a seed
// or insert an object ahead of a saved container, encounter or rescue.
const goldVeins={
  timberland:[[51,155],[88,119],[51,98],[136,42],[163,98],[171,148]],
  windfarm:[[107,157],[27,103],[91,100],[124,60],[189,67],[153,122]],
  whitebay:[[163,163],[162,136],[168,49],[112,59],[35,105],[64,122]],
  goldrealm:[[109,165],[131,165],[68,150],[155,150],[60,127],[181,136],[38,105],[203,101],[70,116],
    [119,119],[148,88],[77,64],[33,69],[179,87],[101,42],[162,69],[65,49],[187,42]]
};
function coast(plan,info,seed){
  const m=plan({...info,stage:2,theme:'forest',w,h},seed);
  const {grid,rect,put,places}=m;
  const spans=[],events=[],crossings=[],shelves=[],links=[],clear=new Set();
  const key=(x,z)=>z*w+x;
  function reserve(x,z,u,v){
    for(let j=z;j<=v;j++)for(let i=x;i<=u;i++)clear.add(key(i,j))
  }
  function place(x,z,name){places.push({x,z,name})}
  function shelf(x,z,u,v,y){
    shelves.push([x,z,u,v,y]);
    // Don't plant trees in narrow channels between a cliff and a retaining wall.
    for(const i of [x,u])reserve(i-1,z-1,i+1,v+1);
    for(const j of [z,v])reserve(x-1,j-1,u+1,j+1)
  }
  function climb(x,z,dir,kind,width=3){
    const [dx,dz]={N:[0,-1],S:[0,1],E:[1,0],W:[-1,0]}[dir];
    const n=kind==='ramp'?6:4;
    const a=x-dx*n/2,b=z-dz*n/2;
    links.push([kind,a,b,dir,width,n]);
    for(let i=-2;i<=n+1;i++)for(let j=-(width+1)/2;j<=(width+1)/2;j++){
      const u=a+dx*i-dz*j,v=b+dz*i+dx*j;
      clear.add(key(u,v));
      if(abs(j)<width/2){
        if(!'.:'.includes(grid[v][u]))throw Error([info.id,'climb',u,v,grid[v][u]]);
        grid[v][u]=':'
      }
    }
  }
  function bridge(a,b,z,style,width=3){
    const r=(width-1)/2;
    rect(a,z-r,b,z+r,'=');
    for(const side of [-1,1])spans.push([style,a-.5,z+side*width/2,b+.5,z+side*width/2]);
    reserve(a-2,z-r-1,b+2,z+r+1)
  }
  function shortcut(a,z,b,name){
    crossings.push([a,z,b,name]);reserve(a-2,z-2,b+2,z+2);
    for(let j=z-1;j<=z+1;j++){
      for(const x of [a,b])if(!'.:'.includes(grid[j][x]))throw Error([info.id,name,'bank',x,j,grid[j][x]]);
      if(!grid[j].slice(a,b).includes('~'))throw Error([info.id,name,'dry',j])
    }
  }
  // The end caps face open sea. The landing is wide enough for two players and escorts.
  function pier(x,z,dir,n,name,lock){
    const [dx,dz]={N:[0,1],W:[1,0],E:[-1,0],S:[0,-1]}[dir];
    for(let i=-8;i<n;i++)for(let j=-2;j<=2;j++){
      const a=x+i*dx+j*dz,b=z+i*dz-j*dx;
      if(i<0||grid[b][a]==='~'||i<5)grid[b][a]=i<0?'~':'=';
      clear.add(key(a,b))
    }
    for(const side of [-2.5,2.5]){
      const a=x+side*dz,b=z-side*dx;
      spans.push(['pier',a,b,a+dx*4,b+dz*4])
    }
    if(dir==='S')place(x,z,name);
    else if(dir!=='N')put('exit',x,z,{name,...lock})
  }
  function prop(model,x,z,turn=0){put('prop',x,z,{model,turn})}
  function monument(model,x,z,name){
    rect(x-1,z-1,x+1,z+1,'H');grid[z][x]='.';prop(model,x,z);
    reserve(x-4,z-3,x+4,z+4);if(name)places.push({x,z,name,icon:model})
  }
  function box(x,z,name,model,loot){put('container',x,z,{name,model,loot})}
  function event(x,z,hot,name,model,loot,bonus){
    box(x,z,name,model,loot);events.push({x,z,hot,name,loot:bonus})
  }
  function radio(x,z,name,text,extra={}){put('radio',x,z,{name,text,loot:{},...extra})}
  function villager(x,z,portrait,name,text,giftText,loot,extra={}){
    put('npc',x,z,{portrait,name,giftText,text,loot,...extra})
  }
  function house(x,z,name,style,model,loot,wear,detail){
    // The cabinet, desk and bed leave a clear aisle from the south door.
    reserve(x-7,z-6,x+7,z+7);
    const upper={
      伐木工宿舍:['夜班宿舍','lodge',{med:1,herb:4}],
      巡山队哨所:['山火瞭望室','barracks',{core:1,stoneArrow:16}],
      佃户小院:['阁楼种箱','books',{spore:3,wireSeed:2}],
      水利员宿舍:['泵站图纸室','books',{wire:5,core:1,goldChart:1}],
      船工饭铺:['风干鱼库','cafe',{turnip:5,med:1}],
      潮汐学堂:['海图室','books',{core:1,lacquer:3,goldChart:1}],
      淘金客栈:['称金房','books',{watch:1,core:2}],
      远航商会:['遗物寄存处','barracks',{ammo:18,shell:8,med:1}]
    }[name];
    const room=m.room(x,z,upper?6:5,upper?5:4,name,style,upper);
    room.wear=wear;
    const spill=({books:'papers',timber:'planks',clinic:'meds',engine:'tools',lodge:'laundry',cafe:'dishes',nets:'tools',shop:'tins',barracks:'books'})[style];
    room.debris=[[spill,-2.7,-.8,1],['papers',1.45,2.45],['planks',3.4,-1.15,-1]];
    if(upper)room.debris.push(['books',-2.5,-.6,1,2],['papers',1.2,2.1,0,2]);
    box(x-3,z+1,name+' · '+({meds:'急救柜',gear:'装备箱',work:'工具台',files:'档案柜',closet:'衣橱',seeds:'种子袋',pantry:'储物架',samples:'样品柜',safe:'保险箱',creel:'鱼篓'})[model],model,loot);
    prop(detail,x+3,z-1);
    put('lamp',x-1,z-2,{low:true});
    put('lamp',x+3,z+room.d+1,{low:true})
  }
  function cache(x,z,name,lock,boxName,loot,guard,props){
    // Leave a full two-cell buffer around the reward to prevent through-wall searches.
    reserve(x-8,z-13,x+8,z+2);
    rect(x-7,z-12,x+7,z,'#');rect(x-6,z-11,x+6,z-1,'.');grid[z][x]=':';
    put('door',x,z,{name,...lock});
    box(x,z-7,boxName,'safe',loot);
    for(const s of [-1,1]){
      prop(props[0],x+5*s,z-9);prop(props[1],x+4*s,z-3);
      put('lamp',x+s*3,z-10);put('lamp',x+s*2,z+1)
    }
    m.enemy(guard,x-3,z-6);
    place(x,z-6,name)
  }
  function pack(kind,...points){
    for(const [x,z] of points){
      if(clear.has(key(x,z))&&links.some(([,a,b,d,r,n])=>{
        const u='EW'.includes(d)?x-a:z-b,v='EW'.includes(d)?z-b:x-a;
        return abs(v)<r/2&&u*('SE'.includes(d)?1:-1)>=0&&abs(u)<n
      }))throw Error([info.id,kind,'on incline',x,z]);
      m.enemy(kind,x,z)
    }
  }
  function verge(...lines){
    for(const [x,z,u,v] of lines){
      const len=hypot(u-x,v-z);
      for(let n=3;n<len-2;n+=7){
        const side=n%2?1:-1;
        const a=round(x+((u-x)*n-(v-z)*side*2)/len),b=round(z+((v-z)*n+(u-x)*side*2)/len);
        if(grid[b][a]==='.'&&m.empty(a,b)&&!clear.has(key(a,b)))put('lamp',a,b,{roadside:true,low:true})
      }
    }
  }
  function done(patrols,...sentries){
    // Limit gathering nodes to contiguous land. In particular, a vein should never
    // be trapped on a one-tile islet, deep inside a thicket or against a crag.
    for(let z=1;z<h-1;z++)for(let x=1;x<w-1;x++){
      if(grid[z][x]!=='.')continue;
      if([grid[z-1][x],grid[z+1][x],grid[z][x-1],grid[z][x+1]].some(c=>'~^H#'.includes(c)))clear.add(key(x,z))
    }
    const map=m.finish(crossings,(x,z)=>clear.has(key(x,z)));
    for(const [x,z] of goldVeins[info.id]||[]){
      const ore=map.objects.find(o=>o.kind==='ore'&&o.x===x&&o.z===z);
      if(!ore||ore.gold)throw Error([info.id,'invalid gold vein',x,z]);
      Object.assign(ore,{gold:true,name:'金矿石'})
    }
    m.patrol(...patrols);
    m.sentries(...sentries);
    Object.assign(map,{layout:0,events,spans});
    terraces(map,{shelves,links});
    return map
  }
  return {...m,place,reserve,shelf,climb,bridge,shortcut,pier,prop,monument,box,event,radio,villager,house,cache,pack,verge,done}
}


// An open-air enclosure, reached through the gate on the upper deer trail.
function nursery(){
  const margin=12,w=41+margin*2,h=35+margin*2,objects=[];
  const put=(kind,x,z,props)=>objects.push({kind,x:x+margin,z:z+margin,...props});
  // The deer trail connects a sheltered feeding hollow, a broad glade
  // and the narrow southern gate. A stream cuts into its eastern bank.
  const clearing=[],elevation=[];
  const grid=Array.from({length:h},(_,j)=>{
    let row='',levels='';
    const ground=Array.from({length:w},(_,i)=>{
      const x=i-margin,z=j-margin,seed=(i*149+j*227+i*j*89)%127;
      const oval=(u,v,a,b)=>(Math.hypot((x-u)/a,(z-v)/b)-1)*Math.min(a,b);
      const edge=Math.min(oval(19,15,16.7,11.7),oval(9,7,7.4,5.4),oval(10,21,9.8,6.6),
        oval(28,23,6.25,6.2),oval(20,26,5.5,8.5),oval(29,11,9.5,5.8),oval(15,26,3.5,3.6))+
        .75*Math.sin(.74*x+.37*z)+.47*Math.sin(1.17*z-.13*x)+seed/245+
        2.5*Math.exp(-((x-3)**2+(z-15)**2)/7);
      const creek=Math.abs(x-36+3.4*Math.cos((z-21)*.36))<Math.min(2.4+.8*Math.sin(.47*z)+seed/290,(z-12)*.85);
      const channel=creek&&edge<1.6;
      // Leave the fighting floor flat. Broken rock shelves rise toward the
      // rim and flatten at the south pass so the entrance stays in view.
      const pass=Math.max(0,1-Math.abs(x-20)/7)*Math.max(0,Math.min(1,(z-27)/6));
      const rim=edge*(.76+.17*Math.cos(x*.32+z*.26)+.09*Math.sin(z*.71))*(1-.68*pass);
      // Cut a level track through the bank behind the open gates.
      const track=z>=34&&z<=39&&Math.abs(x-20+.21*(z-34))<(z<37?1.28:.91);
      row+=channel||edge>0&&!track?'#':'.';
      const level=edge<=0||channel||track?0:Math.min(6,1+Math.floor(rim*.83));
      levels+=level;
      if(channel)return '~';
      if(track)return ':';
      if(level){
        const copse=Math.sin(x*.67)+Math.cos(z*.69)>.46;
        if(edge>2.5&&edge<11&&copse&&seed<21&&pass<.45){
          put(seed%3?'pine':'apple',x,z);return '.'
        }
        if(level<=2&&seed<9){put('rock',x,z);return '.'}
        return level===1||level===4||level===6&&seed>22?'.':'^'
      }
      const trail=20+2.4*Math.sin((32-z)*.38)*Math.min(1,Math.max(0,(32-z)/4));
      return edge<=0&&z>=23&&Math.abs(x-trail)<.87+(z>27?.38:0)?':':'.'
    }).join('');
    clearing.push(row);elevation.push(levels);return ground
  });
  for(const [x,z] of [[5,6],[30,9],[7,23],[28,26],[17,6],[18,30],[23,29]])put('lamp',x,z);
  for(const [x,z] of [[6,15],[33,14],[20,5],[11,24],[28,24]])put('rock',x,z);
  for(const [x,z,model] of [[7,7,'hayBale'],[8,7,'barrel'],[30,8,'cutLogs'],[31,8,'stump'],[8,25,'hayBale'],[29,26,'barrel']])
    put('prop',x,z,{model});
  // Reuse the settlement fence, with a gap at the shed and the deer trail.
  for(const [x,z,n,turn] of [[5,10,4,0],[14,6,3,1],[15,5,3,0],[15,27,3,0],[18,28,2,1],[24,29,3,0]])
    for(let i=0;i<n;i++)put('prop',x+(turn?0:i),z+(turn?i:0),{model:'fence',turn});
  put('container',9,7,{name:'护林员的急救包',model:'aid',loot:{med:1}});
  put('radio',11,6,{name:'摇动黄色雨衣',text:'老柏留下的雨衣。',raincoat:true,loot:{}});
  put('sign',17,29,{name:'七号的木牌',text:'它拿蹄子敲两下，你才给它开门。\n挂在棚边那件雨衣给我留着。\n老柏'});
  // Append the two fence runs so the old loot and raincoat indices stay put.
  for(const x of [16,17,18,22,23,24])put('prop',x,32,{model:'fence',turn:0});
  return {id:'nursery',name:'林间育幼场',theme:'forest',stage:2,layout:1,w,h,grid,clearing,elevation,
    margin,spawn:[32,41],exit:[32,44],subtitle:'鹿鸣岭 · 旧鹿舍',hint:'林子里传来两声蹄响。南门通往鹿鸣岭。',
    objects,houses:[],places:[{name:'旧鹿舍',x:20,z:18}],enemies:[{kind:'seven',x:32,z:26}],
    timber:[[24,27],[40,23],[38,34]],perches:[[18,27],[32,17],[45,26],[40,36],[23,36]]}
}

function timberland(plan){
  const m=coast(plan,{id:'timberland',name:'落叶林场',spawn:[54,180],exit:[145,8],exitName:'北岸木排',
    subtitle:'秋林峡谷 · 双岸运材线',hint:'西岸护林小屋有木场钥匙。过河到东岸锯台启动绞盘，可放下东滩的木筏。'},20031);
  const {grid,shapes,trail,place,pier,bridge,shortcut,shelf,climb,house,prop,monument,box,event,put,radio,villager,cache,pack,verge}=m;
  shapes([[60,100,50,74],[57,51,37,35],[51,145,32,28],[99,89,59,69],[106,51,53,34],
    [154,86,55,70],[175,98,36,55],[147,139,43,29],[187,47,25,27]]);
  shapes([[31,33,9,7],[35,145,10,9],[79,72,7,12],[136,63,8,10],[186,129,12,12],[182,34,17,10]],'^');
  // The drive runs out to sea at both ends. Two permanent bridges close a large loop.
  for(let z=1;z<h-1;z++){
    const channel=round(103+5*sin(z*.085)+2*cos(z*.27)),r=round(6+2*sin(.17*z));
    for(let x=channel-r;x<=channel+r;x++)grid[z][x]='~'
  }
  trail([[54,172],[54,132],[54,102],[54,40],[140,40],[145,35],[145,18]]);
  trail([[54,132],[82,132],[123,132],[160,132],[160,121],[160,91],[160,40]]);
  trail([[19,100],[41,100],[54,100],[78,93],[88,93]]);
  trail([[31,100],[31,63],[54,63],[65,63],[70,63],[70,40]]);
  trail([[120,93],[160,93],[178,93],[190,105],[203,105]]);
  trail([[125,132],[125,93],[125,40]]);
  trail([[144,93],[144,77],[174,77],[182,77],[182,66]]);
  trail([[160,112],[189,112],[190,105]]);
  trail([[54,155],[69,155],[82,145],[82,132]]);
  pier(54,180,'S',12,'南溪渡口');pier(145,8,'N',14);pier(8,100,'W',15,'西崖小艇');
  pier(215,105,'E',17,'东滩木筏',{needs:['winch'],hint:'先去锯台放下木筏'});
  bridge(89,112,40,'suspension');bridge(87,114,132,'timber');
  shortcut(91,65,117,'鹿径索桥');shortcut(88,93,119,'旧轨浮桥');shortcut(84,148,122,'顺流木排');
  shelf(28,50,72,117,2);shelf(36,42,63,49,2);shelf(73,86,78,103,2);
  shelf(40,55,65,81,4);shelf(44,82,58,85,4);
  shelf(122,49,193,119,2);shelf(133,44,170,48,2);shelf(165,38,171,43,2);shelf(162,43,164,43,2);shelf(142,120,179,124,2);
  shelf(142,69,172,101,4);shelf(153,62,165,68,4);
  climb(54,118,'N','ramp',5);climb(28,100,'E','stairs');climb(54,42,'S','stairs');
  climb(78,93,'W','ramp');climb(31,50,'S','ramp');climb(70,50,'S','stairs');climb(54,86,'N','stairs');
  climb(40,63,'E','ramp');climb(54,55,'S','stairs');climb(65,63,'W','stairs');
  climb(160,125,'N','ramp',5);climb(125,120,'N','stairs');climb(122,93,'E','stairs');
  climb(125,49,'S','ramp');climb(160,44,'S','ramp');climb(193,105,'W','stairs');
  climb(160,102,'N','stairs',5);climb(142,93,'E','ramp');climb(172,77,'W','stairs');
  climb(160,62,'S','ramp');climb(172,93,'W','stairs');
  place(53,143,'伐木营地');place(44,71,'鹿鸣岭');place(79,125,'放排场');place(136,40,'北线索道');
  place(154,137,'河东货场');place(129,100,'检修坡');
  house(43,133,'伐木工宿舍','lodge','closet',{herb:5,wire:3},'ivy','fallenChair');
  house(66,140,'山脚食堂','cafe','pantry',{turnip:5,med:1},'boards','barrel');
  house(42,108,'木材检尺房','timber','work',{wood:12,iron:4},'storm','fallenBench');
  house(65,105,'林区诊所','clinic','meds',{med:1,spore:2},'ivy','fallenCart');
  house(47,72,'护林小屋','lodge','files',{brassKey:1,ammo:9},'storm','fallenChair');
  house(43,32,'巡山队哨所','barracks','gear',{shell:6,stoneArrow:12},'boards','bags');
  house(132,111,'绞盘修理所','engine','work',{iron:5,wire:4},'storm','fallenBench');
  house(151,54,'索道值班室','books','files',{watch:1,core:1,goldChart:1},'ruin','fallenShelf');
  house(153,84,'锯片工房','timber','gear',{ironOre:8,iron:4},'boards','engine');
  house(179,105,'旧工头的家','lodge','closet',{lacquer:3,med:1},'ivy','desk');
  house(142,140,'运材行','shop','work',{wood:14,scrap:5},'salt','barrel');
  monument('sawmill',163,83,'高架锯台');
  radio(163,86,'放排绞盘','木筏已在东滩靠岸。警铃引来了两只机械蟹。',{grant:'winch',brief:'东滩木筏已放下',alarm:[[166,90],[158,96]]});
  cache(182,66,'封存木场',{key:'brassKey',hint:'鹿鸣岭护林小屋的档案柜里有黄铜钥匙。'},'巡山队封条箱',{greataxe:1,core:3,iron:6},'sawbot',['cutLogs','stump']);
  villager(50,148,'forester','检尺员 · 老柏','瞧我这袖子。昨晚给鹿让道，慢了半步。\n领头那只我认得，左耳缺个角。以前我穿黄雨衣，它就跟我一路走到河边。\n现在见它低头，你可得往旁边躲。','药跟箭都带上。要开东边的木场，去鹿鸣岭护林小屋翻翻档案柜，钥匙在里头。',{med:1,stoneArrow:10});
  radio(59,68,'林间录音机','〔敲门声，两下〕“七号？你怎么从河边跑回来了？等等，我给你开。哎，头低一点，低一点！”');
  radio(152,141,'装船清单','白鸥号　最后一批木料暂存河东货场。船先去风车农庄接人，保管费记船东账上。');
  put('sign',57,161,{name:'南溪渡口',text:'往北　伐木营地、鹿鸣岭\n往东北　放排场、运材桥\n东滩木筏由高架锯台的绞盘放行。'});
  put('sign',86,129,{name:'运材桥西头',text:'过桥往东　河东货场\n到货场往北　高架锯台\n封存木场在锯台东北方。'});
  put('sign',56,96,{name:'鹿鸣岭南坡',text:'向北上石阶　护林小屋\n向西下山　西崖小艇'});
  for(const [x,z,t] of [[39,126,0],[47,143,1],[76,127,0],[80,127,0],[85,136,1],[131,96,1],[149,75,0],[152,75,0],[157,89,1],[166,79,0],[166,80,0],[166,87,1],[176,114,0],[146,147,1]])prop('cutLogs',x,z,t);
  for(const [x,z] of [[43,146],[58,152],[71,135],[35,76],[60,76],[63,72],[68,92],[134,100],[150,95],[164,74],[169,90],[186,83],[164,134]])prop('stump',x,z);
  prop('cutLogs',56,173);prop('stump',52,171);
  box(56,171,'防水行囊','pack',{med:1,ammo:6});box(63,59,'护林人箭囊','case',{stoneArrow:15,herb:2});
  box(33,91,'割脂工的桶','case',{lacquer:4,wood:8});box(124,34,'索道急救包','aid',{med:1});
  box(174,122,'退役工具车','trolley',{wire:4,scrap:4});box(190,97,'木排工腰包','pack',{wire:3,ammo:9});
  event(76,136,false,'放排场','pack',{wood:9},{iron:3,med:1});
  event(42,96,false,'西坡林道','aid',{herb:3},{med:1,stoneArrow:10});
  event(132,135,false,'东岸滩头','case',{ironOre:5},{wire:3,core:1});
  event(60,78,true,'鹿鸣岭','gear',{ammo:9},{shell:8,core:2});
  event(147,96,true,'高架锯台','work',{wire:3},{iron:6,castingCore:1});
  event(176,81,true,'封存木场外','safe',{iron:3},{magicCrystal:2,watch:1});
  pack('stag',[41,122],[62,114],[40,89],[47,79],[57,60],[61,74],[74,44],[134,81],[148,119],[161,142],[171,116]);
  pack('sawbot',[82,135],[139,105],[154,97],[166,74],[177,73],[158,53],[147,130]);
  pack('crawler',[46,155],[69,150],[27,112],[82,98],[120,139],[190,111]);
  pack('drone',[36,103],[64,87],[84,52],[126,79],[171,104],[182,88]);
  pack('repair',[81,129],[139,115],[150,78],[165,95],[176,68]);
  pack('security',[51,115],[53,76],[130,38],[144,84],[163,116],[181,93]);
  pack('guard',[61,65],[142,44],[167,91],[184,71]);
  pack('wolf',[48,141],[35,113],[56,99],[49,61],[60,45],[30,75],[72,109],[137,127]);
  pack('hound',[73,145],[134,87],[172,111],[185,97]);
  verge([54,169,54,128],[58,132,88,132],[114,132,155,132],[125,128,125,39],[160,121,160,40],[54,119,54,45],[16,100,54,100],[55,40,144,40]);
  // Patrol the west end of the log bridge and support the cableway guard.
  const map=m.done([['sawbot',91,134],['repair',142,40]],
    ['stag',75,169],['wolf',53,136],['stag',55,106],['wolf',53,47],
    ['drone',116,133],['hound',153,133],['stag',124,111],['hound',126,72],
    ['security',159,72],['crawler',123,40])
  // Append after all generated props so saved container indices stay stable.
  map.objects.push({kind:'hatch',x:37,z:49,name:'轻敲林间木门',deerGate:true});
  map.layout++;
  return {...map,returnAt:[37,51],basement:nursery()}
}


// The service ladder opens into the dry side of the millrace. The brake
// operates the original western landmark on the floor above.
function millvale(){
  const w=53,h=47,objects=[],elevation=[];
  const put=(kind,x,z,rest={})=>objects.push({kind,x,z,...rest});
  const prop=(model,x,z,turn=0)=>put('prop',x,z,{model,turn});
  const grid=Array.from({length:h},(_,z)=>{
    let levels='';
    const row=Array.from({length:w},(_,x)=>{
      const bay=(l,t,r,b)=>x>=l&&x<=r&&z>=t&&z<=b;
      const room=bay(17,16,34,27)||bay(21,12,31,17)||bay(24,27,28,32)||bay(15,21,19,25)||bay(31,19,37,23);
      const water=room&&(bay(17,18,34,19)||bay(29,19,30,27))&&!bay(23,18,25,19)&&!bay(29,22,30,23);
      levels+=room?0:1;
      return !room?'#':water?'~':'.'
    }).join('');
    elevation.push(levels);return row
  });
  for(const [x,z] of [[18,17],[27,17],[22,14],[30,14],[17,24],[28,26],[32,20],[25,30]])put('lamp',x,z);
  for(const [x,z,n] of [[17,20,5],[26,20,3],[31,20,1],[19,17,4],[28,17,5],[21,27,3]])for(let i=0;i<n;i++)prop('fence',x+i,z);
  for(const [x,z] of [[18,26],[19,26],[30,16],[33,24],[32,24],[35,22]])prop('barrel',x,z);
  for(const [x,z] of [[22,16],[27,14],[33,26],[16,23]])prop('hayBale',x,z);
  prop('millDrive',26,15);
  put('container',35,21,{name:'检修工的工具包',model:'case',loot:{med:1,ammo:12}});
  put('sign',21,23,{name:'停磨记录',text:'风停了整整三天。昨晚西岭那台旧磨又出了半袋面。\n拆开轴套，里面有东西跟着我的脉搏一起跳。\n制动闸已锁死，别再动那根红柄。'});
  put('radio',25,16,{name:'松开制动闸',text:'铁链一直通到上面的磨盘。',millBrake:true,loot:{}});
  return {id:'millvale',name:'西岭传动间',subtitle:'风车谷 · 旧引水渠',theme:'forest',stage:2,layout:1,
    hint:'沿木桥走到北侧，红柄制动闸控制着地面的旧风车。',w,h,grid,elevation,objects,
    spawn:[26,28],exit:[26,31],houses:[],places:[{name:'主传动轴',x:26,z:15}],enemies:[]}
}

function windfarm(plan){
  const fields=[[83,133,101,143],[116,134,134,143],[83,148,101,157],[116,148,132,157],
    [27,95,36,102],[23,109,34,119],[88,74,103,86],[116,75,130,84],[85,50,100,59],
    [124,50,135,59],[174,73,185,82],[181,88,196,98],[147,124,162,138],[166,126,173,141],
    [31,58,47,68],[39,72,50,78]];
  const m=coast(plan,{id:'windfarm',name:'风车农庄',spawn:[110,180],exit:[110,8],exitName:'北渠渡口',fields,
    subtitle:'金穗梯田 · 两道灌渠',hint:'分别启动西渠和东渠的水闸，再上风车台开粮仓。两闸顺序不限，沿田埂可以绕过收割机。'},20047);
  const {grid,shapes,trail,place,pier,bridge,shortcut,shelf,climb,house,prop,monument,box,event,put,radio,villager,cache,pack,verge,reserve}=m;
  shapes([[110,92,73,76],[112,130,50,44],[113,50,46,35],[65,75,50,45],[45,112,33,53],
    [62,119,44,44],[164,105,44,51],[177,80,32,48],[169,133,38,28],[80,44,48,24],[100,161,21,13]]);
  shapes([[39,40,11,8],[72,54,8,7],[125,29,11,6],[190,121,9,11],[144,153,6,8]],'^');
  for(let z=1;z<h-1;z++){
    const canal=(x,r)=>{for(let i=x-r;i<=x+r;i++)grid[z][i]='~'};
    if(z>70)canal(round(66+2*sin(.14*z)),z>117?5:4);
    if(z<109)canal(round(152+3*cos(.14*z)),z<62?4:6)
  }
  trail([[110,172],[110,122],[110,64],[110,19]],2);
  trail([[38,145],[38,106],[38,86],[53,86],[53,64],[110,64],[186,64]]);
  trail([[18,130],[52,130],[52,106],[86,106],[110,106],[132,106],[132,64]]);
  trail([[79,145],[110,145],[138,145],[138,116],[176,116],[176,101],[202,101]]);
  trail([[86,106],[86,89],[132,89]]);
  trail([[110,124],[138,124]]);trail([[167,116],[167,64],[167,41],[189,41]]);
  trail([[41,106],[41,86],[22,86]]);
  pier(110,180,'S',12,'南田埠');pier(110,8,'N',14);pier(8,130,'W',15,'牧草湾');
  pier(215,101,'E',16,'东堤货船');
  bridge(59,72,106,'timber');bridge(144,161,64,'girder');
  shortcut(56,139,79,'苜蓿浮桥');shortcut(142,87,164,'引水渠便桥');shortcut(139,41,166,'上游浮桥');
  shelf(78,46,138,129,2);shelf(91,37,124,45,2);shelf(89,130,127,132,2);
  shelf(89,92,130,118,4);shelf(103,90,117,91,4);shelf(137,118,138,129,0);shelf(102,119,118,121,4);
  shelf(23,81,54,123,2);shelf(28,71,54,80,2);
  shelf(166,49,196,107,2);shelf(172,108,188,110,2);shelf(178,111,184,114,2);
  climb(110,133,'N','ramp',5);climb(110,122,'N','stairs',5);climb(96,92,'S','ramp');climb(123,92,'S','stairs');
  climb(110,37,'S','stairs',5);climb(89,106,'E','stairs');climb(130,106,'W','ramp');
  climb(78,106,'E','ramp');climb(78,64,'E','stairs');climb(138,64,'W','stairs');
  climb(138,87,'W','ramp');climb(138,116,'W','stairs');
  climb(54,106,'W','stairs');climb(38,124,'N','ramp');climb(52,124,'N','stairs');climb(53,71,'S','ramp');
  climb(23,86,'E','stairs');climb(166,64,'E','stairs');climb(167,49,'S','stairs');climb(167,108,'N','stairs');climb(136,124,'W','stairs');climb(176,111,'N','ramp');
  climb(196,101,'W','stairs');climb(189,49,'S','ramp');
  for(const r of fields)reserve(...r);
  place(110,148,'收获广场');place(38,90,'西渠水闸');place(185,67,'东渠水闸');
  place(50,130,'牧草集市');place(108,58,'种植试验区');place(160,116,'灌溉所');
  monument('windmill',101,100,'双风车台');monument('windmill',119,100,'');
  monument('windmill',46,116,'西岭磨坊');
  house(95,164,'佃户小院','lodge','closet',{wire:3,turnip:4},'ivy','desk');
  house(122,164,'麦香食铺','cafe','pantry',{turnip:7,med:1},'salt','barrel');
  house(49,140,'牧场诊室','clinic','meds',{med:1,herb:4},'boards','fallenCart');
  house(32,137,'挤奶工宿舍','lodge','closet',{scrap:3,ammo:8},'ivy','fallenChair');
  house(47,94,'洗种房','shop','seeds',{wireSeed:3,seed:6},'storm','planter');
  house(57,54,'西渠宿舍','lodge','closet',{herb:4,med:1},'boards','bags');
  house(96,69,'育种室','clinic','samples',{spore:3,wireSeed:2},'ivy','plant');
  house(121,69,'农事档案室','books','files',{wire:3,watch:1},'storm','fallenShelf');
  house(97,112,'磨粉间','cafe','pantry',{turnip:5,herb:4},'salt','oven');
  house(122,112,'齿轮间','engine','work',{iron:6,wire:4},'ruin','engine');
  house(180,55,'东堤泵房','engine','gear',{ironOre:9,core:1},'storm','fallenBench');
  house(175,93,'机耕队工棚','timber','work',{wood:9,iron:4},'boards','tools');
  house(155,105,'水利员宿舍','lodge','files',{ammo:12,wire:2},'ivy','desk');
  house(180,135,'谷物中转站','shop','gear',{shell:6,scrap:4},'boards','bags');
  // Both gates vent the grain dryer, so either wing can be explored first.
  radio(38,90,'西渠水闸','西渠通水，水车转了。叶片上系着一根小孩的鞋带。',{grant:'west',brief:'西渠已通水',alarm:[[33,85],[43,101]]});
  radio(185,67,'东渠水闸','东渠通水，粮仓的东闩已收回。泵房南边响起了警报。',{grant:'east',brief:'东渠已通水',alarm:[[174,66],[191,72]]});
  cache(110,102,'风车粮仓',{needs:['west','east'],hint:'先启动东西两处水闸'},'封蜡种箱',{wireSeed:5,spore:5,magicCrystal:3,castingCore:2},'reaper',['hayBale','barrel']);
  radio(106,94,'仓内留声机','“各家听好了，别再生火做饭了。第二声汽笛一响，都到南田埠来。白鸥号接咱们去白沙渔村。”');
  villager(114,152,'farmer','守田人 · 芦婶','我就去田里赶了趟猪，回来喊谁都不应。\n挨家推门进去看，饭还冒热气呢。大人孩子一个都找不着。\n村长录的那盘带子在风车底下的粮仓里。东西两道闸都得开，仓门才拉得动。','西闸在磨坊北头，东闸在泵房东南角。路上当心点，那猪还在地里。',{med:1,herb:4});
  radio(125,80,'田间广播','“老齐！老齐！……老齐！”〔收割机鸣笛〕“我问你家到了几口人，摁喇叭我怎么记？”');
  put('sign',114,140,{name:'收获广场',text:'往北上坡　双风车台、风车粮仓\n去西渠　上风车台后往西过木桥\n去东堤　沿东边田埂往北走'});
  put('sign',112,85,{name:'风车粮仓北坡',text:'往北到试验田路口\n向西　西渠水闸　　向东　东渠水闸\n两闸通水后，请从粮仓南门进。'});
  put('sign',57,103,{name:'西渠桥头',text:'西北　西渠水闸\n往南　西岭磨坊、牧草集市\n去牧草湾请下坡后向西走。'});
  for(const [x,z,t] of [[96,143,0],[87,157,1],[115,155,1],[123,149,0],[115,137,0],[100,128,0],[97,126,1],[35,116,0],[48,110,0],[46,71,0],[93,83,1],[126,84,0],[98,102,0],[117,103,1],[176,77,1],[189,93,0],[158,129,1],[155,135,1]])prop('hayBale',x,z,t);
  for(const [x,z] of [[95,152],[128,140],[32,99],[40,64],[93,78],[125,56],[186,90],[151,130]])prop('scarecrow',x,z);
  prop('scarecrow',114,173);prop('hayBale',115,174);prop('hayBale',106,172);
  box(112,171,'田头的午餐包','pack',{med:1,turnip:3});box(104,150,'稻草下的挎包','pack',{herb:4,ammo:6});
  box(24,91,'除草工具','case',{iron:4,wire:3});box(111,51,'田畔样本','samples',{spore:3,herb:3});
  box(136,76,'轻便播种车','trolley',{seed:8,wireSeed:2});box(143,113,'水渠工具袋','pack',{iron:4,wire:3});
  box(192,99,'堤岸钓具','creel',{wire:5,med:1});box(52,65,'秋播留种','seeds',{seed:5,spore:2});
  event(121,145,false,'南田垄','pack',{herb:3},{med:1,ammo:8});
  event(47,128,false,'集市','case',{turnip:4},{wireSeed:3,herb:2});
  event(164,121,false,'灌溉所','aid',{med:1},{iron:5,wire:3});
  event(30,83,true,'西渠','gear',{wire:4},{core:2,shell:8});
  event(186,74,true,'东渠','work',{iron:4},{magicCrystal:2,core:1});
  event(127,98,true,'风车台','safe',{watch:1},{castingCore:2,wireSeed:2});
  pack('thornboar',[94,138],[124,154],[128,133],[40,98],[30,118],[50,81],[93,58],[123,77],[180,80],[194,97],[158,136],[147,125]);
  pack('reaper',[39,111],[36,83],[96,81],[133,58],[98,105],[125,103],[183,83],[169,122]);
  pack('drone',[49,126],[33,97],[57,66],[88,75],[126,88],[156,117],[190,71]);
  pack('security',[107,143],[83,104],[53,99],[108,82],[103,52],[170,72],[188,60],[122,106]);
  pack('crawler',[88,155],[44,133],[38,63],[112,31],[173,117],[167,88],[136,128]);
  pack('repair',[60,105],[90,88],[99,97],[125,97],[184,70],[162,130]);
  pack('guard',[45,85],[110,106],[190,83],[110,58]);
  pack('boar',[134,148],[36,149],[45,105],[30,72],[99,76],[87,58],[156,124],[174,143]);
  pack('hound',[54,132],[45,66],[87,97],[136,70],[169,102],[150,138]);
  verge([79,145,138,145],[38,145,38,84],[53,64,187,64],[38,106,134,106],[138,116,178,116],[167,105,167,64]);
  // A moving firing line across the open western fields.
  const map=m.done([['reaper',80,146]],
    ['boar',102,158],['thornboar',139,142],['hound',112,138],['drone',110,113],
    ['crawler',58,118],['thornboar',38,142],['hound',64,65],['security',128,63],
    ['crawler',143,88],['drone',168,56],['thornboar',176,103]);
  map.mill=[46,116];
  map.objects.find(o=>o.x===46&&o.z===116&&o.model==='windmill').quixote=true;
  // Retain the original object order, clearing a turning radius for the sails.
  for(const [x,z,u,v] of [[41,116,31,120],[41,118,32,121],[44,111,45,104],[49,121,34,122],[41,111,35,113],[50,110,50,104],[40,115,33,121],[36,119,33,122]]){
    const tree=map.objects.find(o=>o.x===x&&o.z===z);
    Object.assign(tree,{x:u,z:v})
  }
  map.objects.push({kind:'hatch',x:46,z:119,millGate:true,name:'沿检修梯进入西岭传动间'});
  map.layout++;
  return {...map,returnAt:[46,121],basement:millvale()}
}


function whitebay(plan){
  const m=coast(plan,{id:'whitebay',name:'白沙渔村',spawn:[149,180],exit:[158,8],exitName:'北堤救生艇',
    subtitle:'环湾栈道 · 熄灭的灯塔',hint:'西岸修船铺或东岸发电房都能供电。到西北岬点亮灯塔，再去东北避风所找白鸥号水手。'},20063);
  const {grid,shapes,trail,place,pier,bridge,shortcut,shelf,climb,house,prop,monument,box,event,put,radio,villager,cache,pack,verge}=m;
  // A tidal lagoon, open to the south. High paths skirt both sides of the water.
  shapes([[140,110,68,60],[173,103,38,54],[151,61,52,44],[103,47,63,28],[57,81,44,61],
    [52,121,35,43],[77,134,41,31],[135,145,39,28],[178,50,26,24]]);
  shapes([[34,53,10,17],[79,39,9,8],[35,134,11,8],[193,91,7,11],[185,149,9,6],[129,33,8,8]],'^');
  shapes([[107,103,28,44],[101,130,18,23],[112,82,21,20]],'~');
  for(let z=129;z<183;z++){
    const x=round(106+6*sin(.1*z));
    for(let i=x-10;i<=x+10;i++)grid[z][i]='~'
  }
  trail([[149,172],[149,147],[166,147],[166,98],[166,55],[158,55],[158,18]]);
  trail([[132,147],[166,147],[166,126],[201,126]]);
  trail([[166,98],[54,98],[54,57],[54,41],[67,41],[67,53],[111,53],[127,53],[154,53],[158,55]]);
  trail([[54,98],[54,121],[54,129],[64,136],[64,149]]);
  trail([[18,75],[74,75],[74,98]]);trail([[45,114],[73,114],[73,98]]);
  trail([[146,61],[146,118],[166,118]]);
  trail([[166,82],[181,82],[182,76],[182,62]]);
  trail([[54,121],[31,121],[31,75]]);trail([[158,42],[172,42],[172,46]]);
  pier(149,180,'S',14,'晒网滩');pier(158,8,'N',17);pier(215,126,'E',19,'鱼市外堤');
  pier(8,75,'W',16,'灯下渡船',{needs:['beacon'],hint:'请先点亮西北岬灯塔'});
  bridge(73,142,98,'arch',5);
  shortcut(76,79,139,'北湾浮桥');shortcut(75,118,139,'渔排连桥');shortcut(82,141,133,'浅滩跳板');
  shelf(29,69,68,117,2);shelf(43,35,69,68,2);shelf(70,46,73,61,2);
  shelf(35,64,42,68,2);shelf(43,118,60,124,2);shelf(41,123,42,124,2);shelf(47,45,63,67,4);shelf(64,49,65,60,4);
  shelf(153,37,192,88,2);shelf(141,45,152,78,2);shelf(161,27,179,36,2);
  shelf(160,45,180,72,4);shelf(164,73,175,75,4);
  shelf(156,108,190,139,2);shelf(142,116,155,137,2);shelf(165,103,183,107,2);
  climb(29,75,'E','stairs');climb(68,75,'W','ramp');climb(68,98,'W','stairs');
  climb(31,117,'N','ramp');climb(43,121,'E','stairs');climb(54,125,'N','stairs');climb(68,114,'W','stairs');
  climb(54,68,'N','ramp',5);climb(54,45,'S','stairs');climb(65,53,'W','stairs');
  climb(73,53,'W','ramp');
  climb(141,53,'E','ramp');climb(158,37,'S','stairs');climb(166,89,'N','stairs');
  climb(146,79,'N','ramp');climb(181,89,'N','stairs');climb(166,76,'N','ramp');
  climb(180,62,'W','stairs');climb(160,55,'E','stairs');climb(172,45,'S','stairs');
  climb(166,103,'S','stairs');climb(146,116,'S','stairs');climb(166,140,'N','ramp',5);
  climb(190,126,'W','ramp');climb(149,138,'N','stairs');
  place(170,126,'潮汐鱼市');place(165,66,'避风所');place(103,53,'北环海堤');
  place(53,107,'修船铺');place(62,142,'盐仓码头');place(179,107,'东岸发电房');
  house(136,154,'补网婆婆家','nets','creel',{wire:5,herb:2},'salt','nets');
  house(158,154,'船工饭铺','cafe','pantry',{turnip:6,med:1},'ivy','barrel');
  house(179,116,'鱼市冰库','shop','gear',{wire:3,iron:5},'salt','barrel');
  house(182,133,'旧鱼行','shop','safe',{watch:1,lacquer:3},'ruin','fallenBench');
  house(152,127,'海堤药局','clinic','meds',{med:1,herb:4},'storm','fallenCart');
  house(152,69,'岸防所','barracks','gear',{ammo:14,shell:6},'boards','barracks');
  house(171,61,'海难避风所','lodge','closet',{med:1,wire:4},'storm','cot');
  house(186,51,'气象联络点','books','files',{core:1,scrap:4},'salt','charts');
  house(107,43,'潮汐学堂','books','files',{watch:1,herb:4},'ivy','fallenShelf');
  house(43,84,'灯塔守望室','lodge','files',{iron:3,wire:4},'boards','desk');
  house(62,87,'水手宿舍','lodge','closet',{ammo:10,med:1},'ruin','bags');
  house(46,105,'船底修理铺','engine','work',{ironOre:8,iron:3},'storm','engine');
  house(61,106,'帆具行','nets','creel',{wire:5,wood:8},'salt','nets');
  house(57,145,'晒盐人家','lodge','pantry',{turnip:4,lacquer:4},'ivy','barrel');
  monument('lighthouse',54,54,'西北岬灯塔');
  radio(54,57,'修复灯塔','灯塔打出了回港信号。西岸可以登船，封潮盐仓也能进了。东北避风所的窗口有人回灯。',{grant:'beacon',needs:['power'],hint:'先到修船铺或发电房供电',brief:'灯已亮，去东北避风所',alarm:[[49,61],[60,52]]});
  radio(51,112,'接通备用电缆','西岸备用线已接通。沿岸往北上坡，到灯塔底座检修。',{grant:'power',brief:'已供电，去西北岬灯塔'});
  radio(179,107,'启动发电机','东岸发电机已向西北岬供电。灯塔还得上山修。',{grant:'power',brief:'已供电，去西北岬灯塔',alarm:[[183,110],[172,106]]});
  villager(146,151,'weaver','织网人 · 阿婶','白鸥号上的阿屿？我才给他送过汤。\n人在东北边的避风所。门就开这么一条缝，我只好把碗搁在门槛上。\n他说西北岬的灯一亮他就出来。那盏灯，你会修吗？','带上这卷线。西岸修船铺、东岸发电房，挑个顺路的给灯塔送上电就成。',{med:1,wire:2});
  villager(165,66,'sailor','白鸥号水手 · 阿屿','三短一长，回港。是你把灯修好的？\n那晚风往岸上吹，我们收了帆，海流还是拖着白鸥号往外海跑。\n我往水里扔了只空桶。船都过了防波堤了，桶还在那根红浮标旁边打转。\n你要回去，灯塔底下有渡船。碰上阿婶，跟她说碗搁门口了。','这块表是从船上带下来的。你拿着吧，还有些零件和药。',{watch:1,core:2,med:1},{needs:['beacon'],hint:'点亮灯塔后再来找水手'});
  cache(69,136,'封潮盐仓',{needs:['beacon'],hint:'点亮灯塔恢复盐仓门禁'},'白鸥号救生柜',{trident:1,core:3,wire:6},'reefcrab',['netRack','lobsterPot']);
  radio(111,56,'海堤留声筒','“白鸥号，报一下航向。”\n“报……一……下……航……向。”\n“把监听关了。怎么又是我自己的声音？”');
  put('sign',151,165,{name:'晒网滩',text:'往北上石阶　潮汐鱼市\n鱼市以北　发电房、拱桥\n去修船铺请过桥往西。'});
  put('sign',142,95,{name:'拱桥东头',text:'往西过桥　修船铺、西北岬灯塔\n往东北　海难避风所\n灯塔可接修船铺或东岸发电房供电。'});
  put('sign',51,78,{name:'西北岬',text:'往北上坡　灯塔　　往南　修船铺\n塔灯亮后，西边渡船开航，盐仓开门。'});
  for(const [x,z,t] of [[146,166,0],[153,166,1],[142,145,0],[137,142,1],[172,138,0],[174,122,1],[184,122,0],[194,132,0],[155,95,1],[134,50,0],[43,93,0],[39,119,1],[49,119,0],[70,142,1]])prop('netRack',x,z,t);
  for(const [x,z] of [[145,166],[143,149],[144,149],[151,150],[162,129],[173,124],[174,124],[181,122],[191,130],[41,92],[36,118],[37,118],[66,145]])prop('lobsterPot',x,z);
  m.reserve(55,59,57,62);prop('netRack',52,56);prop('netRack',146,172);prop('lobsterPot',145,171);
  box(151,171,'赶海鱼篓','creel',{herb:3,med:1});box(134,142,'船主防水袋','pack',{wire:4,ammo:7});
  box(191,119,'退冰车','trolley',{iron:4,scrap:6});box(145,88,'海堤救生包','aid',{med:1});
  box(168,39,'桅顶工具箱','gear',{iron:4,core:1});box(93,49,'遗失的书袋','schoolbag',{watch:1,herb:2});
  box(59,60,'灯油储柜','fuel',{wire:4,iron:3});box(49,92,'值班水手背包','pack',{med:1,stoneArrow:12});
  box(38,109,'退役船机','work',{ironOre:7,iron:3});box(70,148,'盐工行囊','pack',{lacquer:3,herb:4});
  event(161,144,false,'晒网滩','creel',{wire:3},{med:1,ammo:9});
  event(120,50,false,'北环海堤','aid',{herb:3},{med:1,spore:2});
  event(37,91,false,'西村','pack',{wood:6},{iron:4,wire:4});
  event(171,113,true,'鱼市','gear',{iron:3},{core:2,shell:7});
  event(176,69,true,'避风所','case',{med:1},{magicCrystal:2,watch:1});
  event(58,48,true,'灯塔顶坪','safe',{wire:4},{castingCore:2,iron:5});
  pack('tern',[143,159],[163,148],[159,120],[170,129],[148,104],[137,98],[114,98],[83,98],[43,97],[30,82],[65,113],[61,137],[93,54],[129,53],[167,71],[177,39]);
  pack('reefcrab',[158,145],[181,123],[164,114],[150,91],[125,98],[62,100],[43,75],[66,141],[158,51],[175,68]);
  pack('crawler',[154,161],[144,130],[170,136],[197,121],[44,113],[51,93],[72,85],[101,50]);
  pack('drone',[153,114],[183,111],[167,81],[169,48],[122,56],[58,74],[50,51]);
  pack('repair',[175,129],[173,109],[152,78],[47,112],[57,59]);
  pack('security',[157,137],[165,124],[176,75],[150,60],[89,48],[46,95],[62,81]);
  pack('guard',[171,120],[167,55],[60,63],[53,105]);
  pack('hermit',[136,148],[170,143],[148,84],[55,132],[22,99]);
  pack('fisher',[175,135],[171,98],[98,98],[46,120],[70,139],[153,49]);
  pack('gull',[148,141],[190,128],[39,70],[55,86],[130,47]);
  pack('rockcrab',[70,144],[61,76],[159,30]);
  verge([149,170,149,146],[166,141,166,42],[167,126,205,126],[146,118,146,63],[157,53,61,53],[54,46,54,124],[21,75,74,75],[31,75,31,109]);
  // Outer fish market and the eastern bank of the seasonal crossing.
  return m.done([['reefcrab',193,139],['rockcrab',125,142]],
    ['gull',167,154],['tern',131,169],['fisher',145,123],['crawler',165,95],
    ['tern',202,126],['hermit',136,105],['drone',132,71],['crawler',180,81],
    ['tern',115,54],['reefcrab',68,48],['fisher',31,89],['gull',58,113],['tern',30,122])
}
module.exports=plan=>[timberland(plan),windfarm(plan),whitebay(plan),require('./goldrealm.cjs')(plan,coast)];
