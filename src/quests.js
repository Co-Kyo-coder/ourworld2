// The journal reads the player's own island, including in someone else's room.
// Most objectives are durable game statistics. Only transient achievements need flags.
window.Quests=(()=>{
  'use strict';
  const ids=['first','settle','crossing','cargo','rescue','fields','cave'];
  const count=loot=>Object.values(loot).reduce((total,n)=>total+n,0);
  function initial(s){
    return {track:'first',claimed:[],worked:s.friends.some(f=>f.job!=='idle'),below:false,
      cargo:Math.max(0,...s.log.filter(t=>t.success).map(t=>count(t.loot)))}
  }
  function valid(q){
    return q&&(q.track===null||ids.includes(q.track))&&typeof q.worked==='boolean'&&
      typeof q.below==='boolean'&&Number.isSafeInteger(q.cargo)&&q.cargo>=0&&
      Array.isArray(q.claimed)&&new Set(q.claimed).size===q.claimed.length&&q.claimed.every(id=>ids.includes(id))
  }
  function returned(s,loot){
    if(s.quests)s.quests.cargo=Math.max(s.quests.cargo,count(loot))
  }
  const step=(id,title,help,n,goal=1)=>({id,title,help,n:Math.min(Number(n),goal),goal,done:n>=goal});
  function list(s){
    const q=s.quests;
    if(!q)return [];
    const result=[];
    function add(id,kind,name,icon,reward,description,steps,requires,guide=s.story?.friend){
      const completed=steps.filter(t=>t.done).length,locked=!!requires&&!requires.done;
      const claimed=q.claimed.includes(id),done=claimed||!locked&&completed===steps.length;
      const item={id,kind,name,icon,reward,description,steps,guide,completed,locked,claimed,done,
        needs:requires?.name,next:steps.find(t=>!t.done)};
      result.push(item);return item
    }
    const first=add('first','第一章','余温','ship',30,'船靠岸了。在岛上备好物资，去对岸探路，再把船开回家。',[
      step('gather','在岛上采集一次','靠近树木、灌木或岩石，按 F 采集。背包装满时先腾出空位。',s.harvests),
      step('sail','乘船出航','按 B 检查装备，按 M 选择航线。两条航线都可以，联机时由岛主开船。',s.raids),
      step('return','安全撤离','按 Tab 查看地图。跟随绿色箭头，进入绿圈后按 F，留在圈内 2.5 秒。',s.returned)
    ]);
    const settle=add('settle','第二章','屋檐下的灯','house',50,'让小岛运转起来。给伙伴安排工作，收获作物，给新居民留出空间。',[
      step('job','安排一位岛民工作','回到自己的岛，按 V 打开「安排工作」，为任意岛民选择岗位。',q.worked),
      step('crop','收获一格作物','靠近农田按 F 播种、浇水。成熟后再按 F 收获，岛民代收也算。',s.crops),
      step('expand','将小岛扩建到 1 级','备好 6 木材和 4 石材，在木屋的科技树中扩建。',s.level)
    ],first);
    add('crossing','第三章','两岸航图','map',80,'把两条航线都走一遍。看到熟悉的水道和灯塔，才算真正认识这片海。',[
      step('snowpost','从雪松哨站撤离','选择雪松哨站，找到地表的绿色撤离区并安全返航。',s.cleared.includes('snowpost')),
      step('tideport','从青苔旧港撤离','选择青苔旧港，沿岸寻找绿色撤离标记。不需要使用特殊出口。',s.cleared.includes('tideport'))
    ],settle);
    add('cargo','航行委托','满载归航','bag',20,'东西带回岛才算数。选一条你熟悉的航线，给背包留出几个空格。',[
      step('cargo','单次带回 3 件物资','靠近物资按 F 搜查，装进背包再撤离。按件数统计，已消耗的物品不计。',q.cargo,3)
    ]);
    const name=s.characters[World.herbalist].name;
    add('rescue','救援委托','曙光港的呼声','heart',40,'西边的哨站还有一位草药商。有人见过那里的窗户在夜里亮着。',[
      step('rescue','护送'+name+'回岛','前往雪松哨站，在曙光港西侧（217，170）按 F 邀请同行。护送到绿圈后一起撤离。',World.hasHerbalist(s))
    ]);
    add('fields','家园委托','开饭啦','turnip',25,'让第一桌晚餐用上自家种的蔬菜。居民代收和自己采摘都会计入。',[
      step('crop','累计收获 3 格作物','找到农田，按 F 播种、浇水和收获。成熟需要一段游玩时间。',s.crops,3)
    ]);
    add('cave','探索委托','井盖下的回声','lift',35,'循着电机声寻找地表下的通道。只需抵达地下，别忘了记住回来的路。',[
      step('cave','乘升降机进入地下','在雪松哨站寻找检修井，或在青苔旧港取得隔离中心授权。按 Tab 查看已发现的入口。',q.below)
    ]);
    return result
  }
  function objective(g,item){
    if(!item||item.done||item.locked)return;
    if(item.id==='first'&&g.run)return item.steps.find(t=>t.id==='return'&&!t.done)||item.next;
    if(item.id==='crossing'&&g.run)return item.steps.find(t=>t.id===g.w.map.id&&!t.done)||item.next;
    return item.next
  }
  function tracked(s){return s.quests?.track?list(s).find(t=>t.id===s.quests.track):null}
  function target(g,task=tracked(g.own)){
    const step=objective(g,task);
    if(!step||g.guest&&!g.run)return;
    const {w,run,p}=g;
    const closest=items=>items.reduce((a,b)=>!a||World.dist(b,p)<World.dist(a,p)?b:a,null);
    let point,label=step.title;
    if(!run){
      if(step.id==='gather')point=closest(w.objects.filter(o=>o.resource));
      else if(step.id==='crop')point=closest(Object.values(g.own.plots));
      else if(['job','expand'].includes(step.id))point=w.objects.find(o=>o.kind==='cabin');
      else {point=w.objects.find(o=>o.kind==='boat'||o.kind==='dock');label='出航码头'}
    }else if(run.below){
      point=w.objects.find(o=>o.kind==='lift');label='返回地表'
    }else if(step.id==='rescue'&&w.map.id==='snowpost'&&!run.allies.some(a=>a.characterId===World.herbalist)){
      point=w.objects.find(o=>o.keyNpc&&!o.taken);label=g.own.characters[World.herbalist].name
    }else if(step.id==='cave'&&run.found){
      point=w.hatch;label='地下入口'
    }else if(step.id==='cargo'&&count(run.loot)<3){
      // Only guide players to supplies they can already see.
      point=closest((w.near?.(p.x,p.z,15)||[]).filter(o=>o.kind==='container'&&!o.used&&g.sight().visible(o)));
      label='搜查物资'
    }else if(['return','snowpost','tideport','rescue','cargo','job','crop','expand','gather'].includes(step.id)){
      point=closest(w.objects.filter(o=>o.kind==='exit'&&!o.requires))||w.exit;label='撤离点'
    }
    return point&&{x:point.x,z:point.z,label,point}
  }
  function claim(g,id){
    const s=g.own,q=s.quests,item=list(s).find(t=>t.id===id);
    if(!item?.done||item.claimed||g.restoring)return false;
    const track=q.track,coins=s.coins;
    q.claimed.push(id);s.coins=(World.cents(coins)+100*item.reward)/100;
    if(track===id)q.track=list(s).find(t=>!t.locked&&!t.claimed)?.id??null;
    if(g.save()){g.dirty();return true}
    q.claimed.pop();q.track=track;s.coins=coins;
    return false
  }
  return {initial,valid,list,tracked,objective,target,claim,returned}
})();
