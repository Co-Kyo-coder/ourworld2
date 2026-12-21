window.Interface=(g)=>{
 const $=id=>document.getElementById(id),s=g.own,ui=$('panel'),veil=$('veil'),{db,recipes,craft,jobs,tech}=World;
 const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const ico=k=>`<img draggable="false" src="${Icons.url(k)}">`;
 const btn=(text,go,cls='',disabled=false)=>`<button class="btn ${cls}" data-go="${go}" ${disabled?'disabled':''}>${text}</button>`;
 const tab=(id,text)=>`<button class="tab ${page===id?'selected':''}" data-go="${id}">${text}</button>`;
 const title={bag:'随身背包',house:'岛屿管理',craft:'工坊制作',jobs:'职业与科技',build:'建造设施',skins:'角色衣橱',friends:'岛民与救援',sail:'选择航线',map:'区域地图',help:'航行手册',net:'联机好友',result:'航行记录',leave:'放弃本次行动',settings:'设置与存档',restore:'恢复岛屿存档'};
 const icon={bag:'bag',house:'house',craft:'hammer',jobs:'blueprint',build:'house',skins:'shirt',friends:'people',sail:'ship',map:'map',help:'book',net:'people',result:'map',leave:'ship',settings:'gear',restore:'house'};
 const tabs=(...ids)=>'<div class="tabs">'+ids.map(t=>tab(t,title[t])).join('')+'</div>';
 const grid=html=>'<div class="grid">'+html+'</div>';
 const row=html=>'<div class="row">'+html+'</div>';
 const list=(d,f)=>Object.keys(d).map(f).join('');
 const gather=(bag)=>'<div class="items">'+(list(bag,k=>bag[k]?`<div class="item">${ico(k)}<span>${db[k]}<small>× ${bag[k]}</small></span></div>`:'')||'<p>暂无物品</p>')+'</div>';
 const card=(k,head,detail,go,active=false,off=false)=>`<button class="recipe ${active?'active':''}" data-go="${go}" ${off?'disabled':''}>${ico(k)}<span>${head}<small>${detail}</small></span></button>`;
 const price=obj=>list(obj,k=>`<span style="color:${(s.bag[k]||0)>=obj[k]?'#b1d9c9':'#ffab83'}">${db[k]} ${s.bag[k]||0}/${obj[k]}</span>`).replaceAll('</span><span','</span> · <span');
 const workers={wood:'伐木',stone:'采石',farm:'务农'};
 const canvasName=i=>`<canvas width="40" height="40" data-skin="${i}"></canvas>${esc(g.originalSkin(i).name)}`;
 let page='',saved=null,bar='',avatar=-1,refresh=0,miniTurn=-1;
 document.querySelectorAll('[data-icon]').forEach(n=>n.src=Icons.url(n.dataset.icon));
 const touch=window.matchMedia?.('(pointer:coarse)');
 const fitting={yaw:.39,pitch:.31,pose:'idle',elapsed:0};
 function wardrobe(){
   return '<div class="wardrobe"><div class="fitting"><b>'+esc(g.mySkin.name)+'</b>'+
     '<canvas id="modelViewer" width="140" height="118" aria-label="拖动旋转角色模型"></canvas>'+
     '<small>拖动旋转 · 双击复位</small>'+
     row([['idle','站立'],['walk','行走'],['sword','挥剑']].map(([key,label])=>btn(label,'pose:'+key,fitting.pose===key?'primary':'')).join(''))+
     '</div>'
 }
 function drawModel(){
   const c=$('modelViewer');if(!c)return;
   const {yaw,pitch,pose,elapsed:t}=fitting,ctx=c.getContext('2d');
   ctx.clearRect(0,0,c.width,c.height);
   Iso.ellipse(ctx,70,100,44,11,'#14273b');
   Iso.ellipse(ctx,70,97,44,11,'#426a7d');
   Iso.ellipse(ctx,70,96,41,10,'#2f5267');
   Iso.ellipse(ctx,70,96,23,6,'#1d3549');
   const swing=pose==='sword';
   Skins.draw(ctx,g.mySkin,70,96,{scale:2.1,dx:Math.sin(yaw),dy:Math.cos(yaw),pitch,time:t,
     moving:pose==='walk',weapon:swing?'sword':null,attack:swing?Math.max(0,1-(t%1.35)*2):0})
 }
 function initModel(){
   const c=$('modelViewer');if(!c)return;
   let drag;
   c.onpointerdown=e=>{
     if(!e.isPrimary)return;
     c.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,...fitting}
   };
   c.onpointermove=e=>{
     if(!drag||!c.hasPointerCapture(e.pointerId))return;
     fitting.yaw=drag.yaw+(e.clientX-drag.x)*.022;
     fitting.pitch=Math.min(1.25,Math.max(-.12,drag.pitch+(e.clientY-drag.y)*.012));
     drawModel()
   };
   c.onlostpointercapture=()=>drag=null;
   c.ondblclick=()=>{fitting.yaw=.39;fitting.pitch=.31;drawModel()};
   drawModel()
 }
 function notice(t){
   const el=document.createElement('div');el.textContent=t;
   $('toasts').append(el);while($('toasts').children.length>3)$('toasts').firstChild.remove();
   setTimeout(()=>el.remove(),Math.min(7500,2200+t.length*71))
 }
 function content(){
   const r=g.run,locked=g.guest||!!r;
   const inventory=()=>grid(['sword','bow','gun'].filter(k=>k==='sword'||s.bag[k]).map(k=>card(k,db[k]+(k==='sword'?' +'+s.upgrade:''),s.weapon===k?'已装备':locked?'回岛更换':'点击装备','equip:'+k,s.weapon===k,locked)).join(''));
   switch(page){
     case 'bag':return (r?'<h2>本局搜获 · 撤离后入库</h2>'+gather(r.loot):'')+'<h2>武器 · '+db[s.job]+'</h2>'+inventory()+'<h2>岛上库存</h2>'+gather(s.bag)+row(btn('使用药膏  +45','heal')+(!locked?btn('制作','craft')+btn('换装','skins')+btn('岛民','friends'):''));
     case 'house':return tabs('craft','build','jobs','house')+`<h2>潮生岛 · 扩建 ${s.level} / 3</h2><p>已撤离 ${s.returned} 次　收成 ${s.crops} 次　常住岛民 ${s.friends.length} 人</p>`+grid(card('sun','休息到清晨','恢复生命，推进生产与生长','sleep')+card('block','扩大岛屿',s.level===3?'已经满级':price(g.expandCost()),'expand','',s.level===3)+card('people','安排岛民工作','伐木、采石或自动浇水','friends')+card('pin','返回岛心','离开洞穴或回到出生点','home'))+`<h2>最近航行</h2>${s.log.slice(0,4).map(a=>'<p>'+esc(a.map)+' · '+esc(a.reason)+(a.friend?' · '+esc(a.friend)+' 成为岛民':'')+'</p>').join('')||'<p>按 M 开始第一次航行。</p>'}`;
     case 'craft':return tabs('craft','build','jobs','house')+inventory()+'<h2>选择配方即可制作</h2>'+grid(list(craft,k=>{
       const facility=({gun:'factory',ammo:'factory',bow:'greenhouse'})[k];
       const done=(k==='sword'&&s.upgrade>=3)||(['gun','bow'].includes(k)&&s.bag[k]);
       const need=facility&&!g.has(facility);
       return card(k,(k==='sword'?'强化短剑':db[k])+(World.count[k]?' ×'+World.count[k]:''),done?'已完成':need?'需要'+db[facility]:price(craft[k]),'craft:'+k,false,done)
     }))+'<p>硝黄草可以制作弹药。药膏用白萝卜制成。进入副本后，弹药和药膏会从库存中扣除。</p>';
     case 'build':return tabs('craft','build','jobs','house')+'<p>选中设施后，持锤左键建造，右键取消。搬迁已有设施按 X，拆除自建设施按 2 后点击，可取回全部材料。</p>'+grid(list(recipes,k=>{
       const missing=tech[k]&&!s.blueprints.includes(tech[k]);
       const info={cabin:'休息',workshop:'制作',factory:'枪手',greenhouse:'游侠',tower:'扩岛'}[k];
       return card(({factory:'gun',greenhouse:'herb',workshop:'hammer',lamp:'sun',tower:'pin',fence:'wood',bench:'wood',sign:'wood'})[k]||'house',db[k]+(info?' · '+info:''),missing?'寻找'+db[tech[k]]:price(recipes[k]),'build:'+k,false,missing)
     }))+'<p>先清理菜田下方的苹果树与石块，可腾出枪械厂的空地。</p>';
     case 'jobs':return tabs('craft','build','jobs','house')+'<h2>选择职业</h2>'+grid(list(jobs,k=>{
       const f=({warden:'workshop',gunner:'factory',ranger:'greenhouse'})[k];
       return card(({scout:'bag',warden:'shield',gunner:'gun',ranger:'bow'})[k],db[k]+(s.job===k?' · 当前':f?' · '+db[f]:''),jobs[k],'job:'+k,s.job===k,f&&!g.has(f))
     }))+'<h2>研究路线</h2><div class="inset"><p><strong>枪械图纸 '+(s.blueprints.includes('blueprint')?'✓':'')+'</strong>　雪松哨站 → 守桥人 → 军械库 → 撤离 → 枪械厂 → 转轮枪。种硝黄草补充弹药。</p><p><strong>聚光镜片 '+(s.blueprints.includes('lens')?'✓':'')+'</strong>　哨站或工坊取得通行证 → 青苔旧港 → 船坞 → 撤离 → 温室 → 猎弓。温室让作物生长速度提高 70%。</p></div>';
     case 'skins':case 'friends':{
       const people=page==='friends';
       return tabs('skins','friends')+(people?'<p>将角色加入待救名单。每局会遇到排在最前的候选人，按 F 邀请同行，护送到撤离点。联机遇到岛主选的人物，成功后双方各自解救名单首位。</p>':'<p>支持头部、躯干、左右手和双腿独立建模。旧版皮肤导入时自动转换为立体模型。导入后也可以把这个人物加入待救名单。</p>')+
       row(btn('导入皮肤 JSON','import','primary')+btn('下载皮肤开发包','kit')+btn('导出当前皮肤','exportSkin'))+
       (people?'':wardrobe())+'<div class="avatars">'+[...Skins.builtins,...s.custom].map((v,i)=>{
         const j=s.friends.findIndex(f=>f.skin===i),q=s.queue.indexOf(i);
         return `<div class="avatar ${(people?q===0:s.skin===i)?'active':''}">${canvasName(i)}<div>${people?j>=0?btn('工作 · '+workers[s.friends[j].job],'worker:'+j,'chosen'):btn(q<0?'加入待救':q===0?'下次遇到':'排队 '+(q+1),'candidate:'+i,q===0?'chosen':'')+(q>0?btn('优先','priority:'+i):''):btn(s.skin===i?'已穿戴':'穿戴','skin:'+i,s.skin===i?'chosen':'')}</div></div>`
       }).join('')+'</div>'+(people?'<p>点击岗位可轮换。每 40 秒，伐木和采石各产出 2 份材料。务农会自动浇水并提供种子。再次点击待救标记可移出名单。</p>':'</div>')
     }
     case 'sail':return `<p>装备 ${db[s.weapon]}　职业 ${db[s.job]}　药膏 ×${s.bag.med||0}　弹药 ×${s.bag.ammo||0}</p>`+
       '<div class="mapgrid">'+Maps.map((m,i)=>`<div class="mapcard"><canvas data-preview="${i}" width="360" height="300"></canvas><h2>${esc(m.name)}${s.cleared.includes(m.id)?' ✓':''}</h2><p>${esc(m.subtitle)}</p><small class="sub">${esc(m.hint)}</small>${btn(g.peer?'双人出航':'独自出航','go:'+i,'primary',g.peer&&!g.coop)}</div>`).join('')+'</div>'+
       row(btn('待救 · '+(s.queue.length?esc(g.skin(s.queue[0]).name):'无人'),'friends')+btn('调整装备','bag')+btn('联机好友','net'))+'<p>倒下或放弃将丢失本次搜获。到绿色撤离点按 F 坚守 2.5 秒。双人组队需一同到达，双方都能获得本局搜获。</p>';
     case 'map':return '<canvas id="atlas" class="bigmap" width="360" height="300"></canvas><p>白箭头是你，蓝点是队友。金箱可搜刮，紫色为交谈点，红点为敌人，绿箭头可撤离。</p>'+(r?'<p>'+esc(g.w.map.hint)+'</p>':!g.guest?row(btn('出航','sail','primary')+btn('岛屿管理','house')):'');
     case 'help':return tabs('help','settings')+(r?'<p><strong>'+esc(g.w.map.name)+'</strong>　'+esc(g.w.map.hint)+'</p>':'')+
       `<div class="inset"><p><strong>WASD 移动　Shift 冲刺　空格 跳跃　F 互动</strong></p>
       <p><strong>视角</strong>　移动鼠标让角色转向，WASD 可横移、后退。按住 Q 向左、E 向右缓慢旋转，松开即停。滚轮缩放。联机时各自控制视角。</p>
       <p><strong>移动</strong>　左右 Shift 都能冲刺。角色不会自动上台阶，朝台阶移动时按空格，可跳上一格高的地面。</p>
       <p>1–9 选择快捷栏，左键使用。B 换武器，G 制作，7 持锤建造，C 换装，N 联机，Tab 查看区域。</p>
       <p><strong>搬运</strong>　X 或 9，左键拿起树木、设施或地表方块，再点一次放下。蓝绿色可放，红色不可放。放下前原位保留，右键、Esc 或换工具取消。物件保留原尺寸，码头和船固定。</p>
       <p><strong>采集与拆除</strong>　2 持镐，左键采集树木或岩石。点击设施拆除，左右键均可。拆初始木屋、工坊和灯塔需在 3 秒内再点一次。主要建筑和自建设施返还材料，初始装饰不返还。</p>
       <p><strong>种田</strong>　4 开垦，5 播种，再按 5 换种子，6 浇水。36 秒后按 F 收获，也可以进木屋休息。右键锄头能复原农田。</p>
       <p><strong>地形</strong>　2 持镐左键下挖，地下右键横挖。3 举起方块，左键堆土或填海，右键补平。地下自动剖开顶层，按 R 回岛心。</p>
       <p><strong>出击</strong>　M 选图。按住左键瞄准攻击或按住 J 自动锁敌，8 用药。先去雪松哨站找守桥人。靠近绿圈按 F 撤离。队友倒地时靠近按 F 救援。</p></div>`+
       row(btn('继续游戏','close','primary')+(r&&!g.guest?btn('放弃行动','leave','warn'):!locked?btn('岛屿管理','house')+btn('职业科技','jobs'):'')+btn('联机好友','net'));
     case 'settings':return tabs('help','settings')+`<h2>潮汐小岛 · Tidehaven</h2><p>本机自动存档。离线版与联机网址使用各自的浏览器存储，可在这里导出后互相迁移。好友码与联机账户不包含在存档中。</p>`+
       row(btn('音乐与音效 · '+(s.audio?'开':'关'),'audio')+btn('缩小','out')+btn('放大','in'))+row(btn('导出存档','save')+btn('导入存档','load','',locked||g.peer)+btn('操作说明','help'));
     case 'restore':return '<p>用导入的岛屿覆盖本机存档？当前存档会先下载备份。</p>'+row(btn('取消','settings')+btn('备份并恢复','confirmRestore','warn'));
     case 'net':return online();
     case 'result':{
       const a=s.log[0];return `<div class="inset"><h1>${esc(a.reason)}</h1><p>${esc(a.map)} · ${a.success?'物资已入库':'本次搜获未能带回'}</p>${a.friend?'<h2>'+esc(a.friend)+' 搬上了小岛</h2>':''}</div><h2>${a.success?'带回物资':'遗失物资'}</h2>${gather(a.loot)}${row(btn(g.guest?'继续做客':'回到岛上','close','primary')+(g.guest?'':btn('查看科技','jobs')+btn('岛民','friends')))}`
     }
     case 'leave':return '<p>放弃行动会丢失所有本局搜获，同行者也会返回岛屿。</p>'+row(btn('继续行动','close','primary')+btn('确认放弃','abandon','warn'))
   }
   return ''
 }
 function online(){
   const n=Net.state;if(!n.online)return `<div class="inset"><h2>${location.protocol==='file:'?'当前是离线版':'尚未连接联机服务'}</h2><p>在完整项目目录双击「联机启动.cmd」或运行 <code>node server.cjs</code>。两位玩家在同一局域网打开服务窗口显示的同一个网址。</p><p>互加好友后，一方申请拜访，岛主同意就可以一起出航。单机进度可通过设置中的存档导入导出迁移。</p></div>${row(btn('存档设置','settings')+btn('返回','close','primary'))}`;
   let html=`<div class="inset"><b>我的好友码　<code>${esc(n.id)}</code></b>${row('<input id="nick" maxlength="12" value="'+esc(n.name)+'" placeholder="昵称">'+btn('改名','rename'))}</div>`;
   if(n.room)html+='<h2>'+esc(n.room.peer.name)+(g.guest?' 的岛屿':' 正在做客')+'</h2><p>岛主可按 M 选择双人航线。做客期间可自由参观，家园设施由岛主操作。联机打开菜单时游戏继续运行。</p>'+row(btn('回到游戏','close','primary')+btn('结束联机','net-leave','warn')+(!g.guest&&!g.run?btn('双人出航','sail'):''));
   if(!n.room)html+=row('<input id="code" maxlength="7" inputmode="numeric" placeholder="对方的 7 位好友码">'+btn('添加好友','add','primary'));
   for(const [group,label,yes,no] of [['requests','好友申请','accept','decline'],['visits','拜访申请','allow','deny']]){
     if(n[group].length)html+='<h2>'+label+'</h2>';
     html+=n[group].map(a=>row('<b>'+esc(a.name)+'</b>　'+esc(a.id)+btn('同意','net-'+yes+':'+a.id,'primary',!!g.run&&yes==='allow')+btn('拒绝','net-'+no+':'+a.id))).join('')
   }
   return html+'<h2>我的好友</h2>'+(n.friends.map(a=>row('<b>'+esc(a.name)+'</b> '+(a.online?'在线':'离线')+' · '+esc(a.id)+btn('申请拜访','net-visit:'+a.id,'',!a.online||g.run||n.room)+btn('移除','net-remove:'+a.id,'',!!n.room))).join('')||'<p>还没有好友。把上面的好友码告诉一起玩的伙伴。</p>')
 }
 function render(){
   if(!page)return;
   const y=ui.scrollTop;
   ui.innerHTML=`<header><div class="topic">${ico(icon[page])}<h1>${title[page]}</h1></div><button class="close" data-go="close" aria-label="关闭">×</button></header>`+content();
   for(const c of ui.querySelectorAll('[data-skin]'))Skins.draw(c.getContext('2d'),g.originalSkin(+c.dataset.skin),20,35,{time:1,scale:.8,pitch:.29,dx:.38,dy:1});
   for(const c of ui.querySelectorAll('[data-preview]')){
     const map=Maps[+c.dataset.preview],p={x:map.spawn[0],z:map.spawn[1],dx:1,dz:0};
     Mini.draw(c,{w:World.raid(map),p,t:0,run:{candidate:s.queue[0],c:{enemies:[]}}},true)
   }
   if($('atlas'))Mini.draw($('atlas'),g,true);
   if(page==='skins')initModel();
   ui.scrollTop=y
 }
 function open(next){
   if(!next||next==='close'){page='';veil.hidden=true;g.paused=false;ui.innerHTML='';return}
   g.cancelWork();
   if((g.run||g.guest)&&['house','craft','build','jobs','skins','friends','sail'].includes(next))next=g.run?'map':'net';
   page=next;veil.hidden=false;g.paused=true;$('toasts').replaceChildren();ui.scrollTop=0;render();Sound.play('click')
 }
 function download(name,data){
   const link=document.createElement('a');link.href=typeof data==='string'?data:URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1200)
 }
 function go(code){
   let [a,k]=code.split(':');
   if((k===undefined&&Object.hasOwn(title,a))||a==='close')return open(a);
   if(a.startsWith('net-')){Net.act(a.slice(4),k);return}
   switch(a){
     case 'pose':fitting.pose=k;fitting.elapsed=0;render();return;
     case 'rename':Net.act('rename',$('nick').value.trim());return;
     case 'add':Net.act('add',$('code').value.trim());return;
     case 'slot':slot(+k);return;
     case 'import':$('inSkin').click();return;
     case 'kit':download('Tidehaven-SkinKit.zip',window.SKIN_KIT);return;
     case 'exportSkin':download('Tidehaven-'+g.mySkin.name+'.json',g.mySkin);return;
     case 'save':download('Tidehaven-save.json',s);return;
     case 'load':$('inSave').click();return;
     case 'confirmRestore':
       if(!saved||g.peer||g.run)return;
       download('Tidehaven-backup.json',s);localStorage.setItem(Game.SAVE,JSON.stringify(saved));location.reload();return;
     case 'in':case 'out':g.view.zoom(a==='in'?1.12:1/1.12);return;
     case 'audio':s.audio=!s.audio;Sound.set(s.audio);g.save();render();return;
     case 'go':g.start(Maps[+k]);return;
     case 'abandon':if(!g.guest)g.finish(false,'主动放弃');return;
     case 'heal':g.heal();break;
     case 'build':g.build=k;g.tool='hammer';open('');notice('点击空地建造'+db[k]+'，右键取消');break;
     default:g.action(a,['skin','worker','priority','candidate'].includes(a)?Number(k):k);
       if(a==='home'||a==='sleep')open('');else render()
   }
   bar=''
 }
 $('inSkin').onchange=async e=>{
   const f=e.target.files[0];if(!f)return;e.target.value='';
   try{
     if(f.size>65536)throw Error('皮肤不能超过 64 KiB');
     if(s.custom.length>=32)throw Error('本机已存 32 个自定义角色');
     const skin=Skins.parse(await f.text());s.custom.push(skin);const id=s.custom.length+Skins.builtins.length-1;
     if(page==='friends')s.queue.unshift(id);else g.action('skin',id);
     g.changed();render();notice('已导入 '+skin.name)
   }catch(err){notice(err.message)}
 };
 $('inSave').onchange=async e=>{
   const f=e.target.files[0];if(!f)return;e.target.value='';
   try{
     if(f.size>3500000)throw Error();
     const data=Game.decode(JSON.parse(await f.text()));World.home(data);
     saved=data;open('restore')
   }catch{notice('无法读取这份岛屿存档')}
 };
 document.addEventListener('click',e=>{
   let b=e.target.closest('[data-go]');if(b&&!b.disabled)go(b.dataset.go);
   if(e.target===veil)open('')
 });
 function slot(i){
   if(i===7)return g.heal();
   if(g.run||g.guest)return;
   if(i===8)return g.select('carry');
   if(i===4&&g.tool===g.seed)g.seed=g.seed==='seed'?'spore':'seed';
   g.select([s.weapon,'pick','block','hoe',g.seed,'water','hammer'][i]||s.weapon);bar=''
 }
 function update(dt){
   if(page==='skins'){fitting.elapsed+=Math.min(.05,dt);drawModel()}
   const {p,w,run:r}=g;
   refresh-=dt;
   if(refresh>0&&bar){
     if(miniTurn!==Iso.turn){miniTurn=Iso.turn;Mini.draw($('mini').querySelector('canvas'),g)}
     return
   }
   miniTurn=Iso.turn;refresh=.09;
   const meter=(k,n,m)=>{$(k).style.width=Math.max(0,n/m*100)+'%';$(k).nextElementSibling.textContent=Math.ceil(Math.max(0,n))+' / '+m};
   meter('hp',p.hp,p.maxHp);meter('en',p.energy,100);
   const minute=Math.floor(g.s.minute),p2=n=>String(n).padStart(2,'0');
   const clock=$('clock');clock.querySelector('b').textContent='第 '+g.s.day+' 天';clock.querySelector('time').textContent=p2(Math.floor(minute/60))+':'+p2(minute%60);
   clock.querySelector('img').src=Icons.url(minute>1080||minute<370?'moon':'sun');
   $('mini').querySelector('span').textContent=r?w.map.name:p.y<0?'地下 '+(-p.y)+' 层':g.guest?'好友小岛':'潮生岛';
   Mini.draw($('mini').querySelector('canvas'),g);
   if(page==='map'&&$('atlas'))Mini.draw($('atlas'),g,true);
   if(avatar!==s.skin){let c=$('portrait').querySelector('canvas'),ctx=c.getContext('2d');ctx.clearRect(0,0,36,36);Skins.draw(ctx,g.mySkin,18,38,{time:1,scale:.88,pitch:.27,dx:.27,dy:1});avatar=s.skin}
   const slots=r||g.guest?[[s.weapon,0],['med',7],['map','Tab'],['bag','B']]:[s.weapon,'pick','block','hoe',g.seed,'water','hammer','med','carry'].map((k,i)=>[k,i]);
   const next=slots.map(([k,i])=>k+i+':'+(s.bag[k]||0)).join()+g.tool+(s.bag.ammo||0);
   if(next!==bar){
     bar=next;
     $('hotbar').innerHTML=slots.map(([k,i])=>{
       const n=['seed','spore','med','block'].includes(k)?s.bag[k]||0:k==='gun'?s.bag.ammo||0:null;
       const action=typeof i==='number'?'slot:'+i:k, shortcut=typeof i==='number'?i+1:i;
       const label=k==='carry'?'搬运 · X':db[k]+(i===4?' · 再按换种':'');
       return `<button class="${k===g.tool?'active':''}" data-go="${action}" aria-label="${label}"><b>${shortcut}</b>${ico(k)}${n!==null?'<em>'+n+'</em>':''}</button>`
     }).join('');
   }
   $('sail').hidden=!!r||g.guest;$('tools').querySelector('i').className=Net.state.requests.length||Net.state.visits.length?'on':'';
   let o=g.find(),text=g.label(o);
   const carrying=!r&&!g.guest&&g.tool==='carry';
   if(carrying)text=touch?.matches
     ?(g.carry?'轻点放下 · 换工具取消':'点选树木、设施或地表方块')
     :(g.carry?'左键放下 · 右键或 Esc 取消':'左键拿起树木、设施或地表方块');
   if(!r&&g.guest)text='';
   if(p.hp<=0)text='倒地 · 等待好友救援';
   if(r?.exiting)text='撤离中　'+Math.max(0,r.timer).toFixed(1)+' s';
   if(g.build)text='放置'+db[g.build]+' · 右键取消';
   const offset=g.view.carryShift||0;
   $('prompt').style.marginTop=(offset*100)+'vh';
   if(offset>.16)text='';
   if(g.confirmBreak)text='再次点击拆除初始'+db[g.confirmBreak.o.kind]+'并回收材料 · '+Math.ceil(g.confirmBreak.until-g.t)+' 秒';
   $('prompt').innerHTML=text?((g.build||carrying||g.confirmBreak||r?.exiting||p.hp<=0?'':'<kbd>F</kbd>')+esc(text)):'';
   $('tips').innerHTML=(r?'<kbd>J</kbd> 自动攻击':'<kbd>WASD</kbd> 移动')+'　<kbd>Q</kbd> <kbd>E</kbd> 按住旋转<br><kbd>Shift</kbd> 冲刺　<kbd>空格</kbd> 跳跃　<kbd>F</kbd> 互动';
   $('target').innerHTML=r?'<b>搜获 '+Object.values(r.loot).reduce((a,b)=>a+b,0)+' 件</b> '+(g.ally?' · 护送中 '+Math.ceil(g.ally.hp)+' HP':' · 绿圈撤离')+(g.peer?'<br>队友 '+Math.max(0,Math.ceil(g.peer.hp))+' HP':''):g.peer?esc(Net.state.room?.peer.name)+(g.guest?' 的岛屿':' 正在做客'):g.tool==='pick'?'点击设施拆除 · 左键采挖 · 右键横挖':g.tool==='block'?'左键堆土 · 右键补平':g.tool==='hoe'?'左键开垦 · 右键复原':g.tool===g.seed?db[g.seed]+' · 再按 5 换种':'';
 }
 g.menu=open;g.notice=notice;g.dirty=(network)=>{bar='';if(network&&page==='net')render()};
 return {open,slot,update,notice,get page(){return page}}
};
