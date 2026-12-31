// The guide follows real game state. Only explicit dismissals are saved.
window.Tutorial=(()=>{
  'use strict';
  const ids=['gather','prepare','retry','search','exit','escort','underground','heal','settle','claim','sail','phone','loot'];
  const initial=()=>({enabled:true,seen:[]});
  const valid=t=>t&&typeof t.enabled==='boolean'&&Array.isArray(t.seen)&&
    t.seen.every(k=>ids.includes(k))&&new Set(t.seen).size===t.seen.length;

  // A quest or one of its steps can specify a stable character ID as guide.
  // Resolve the outfit and name at display time, even after a wardrobe change.
  function speaker(s,task,step){
    return s.characters[step?.guide]||s.characters[task?.guide]||s.characters[s.story.friend]
  }
  function current(g,page='',near,visited={}){
    const {own:s,run:r}=g;
    const tip=(id,target,body,quest='first')=>({id,target,body,quest});
    const use=(id,body)=>tip(id,'interact',body);
    const map=(id,body)=>tip(id,page==='map'?'#atlas':'#mini',body);
    if(!s.story||!s.tutorial.enabled||g.reconnect||g.guest&&!r)return;
    if(r){
      if(page==='search'&&!s.returned)return tip('loot','[data-go="pack:takeAll"]:enabled','等物资显现，再点这里把它们装进背包。');
      if(page&&page!=='map'||g.p.hp<=0||r.exiting)return;
      if(!page&&g.p.hp<g.p.maxHp*.45&&s.bag.med&&!s.tutorial.seen.includes('heal'))
        return tip('heal','heal','先找个安全的地方，按 H 用药膏止血。');
      if(r.below){
        if(!page&&near?.kind==='lift')return use('underground','到升降机了！按 F 回到地表。');
        return map('underground','记住地图上的青色升降机，回到地表才能搭船。')
      }
      const escort=r.allies.length>0;
      if(s.returned&&!escort)return;
      if(!page&&near?.kind==='exit'&&!near.requires)return use('exit','按 F 开始撤离，在绿圈里等 2.5 秒就能回家。');
      if(!page&&near&&!near.used&&['container','vehicle','locker','firstaid'].includes(near.kind))
        return use('search','这儿还有物资，按 F 搜查看看。');
      if(escort)return map('escort','别把同伴落下啦！等大家跟上，再去绿色撤离点。');
      if(Object.values(r.loot).some(n=>n>0)||r.seconds>55)
        return map('exit','顺着绿箭头找撤离点。进圈按 F，守住 2.5 秒。');
      if(!page&&visited.map)return tip('search','container','靠近有金色菱形的物资箱，按 F 搜查。');
      return map('search',page?'找找金色菱形，先去离你近的那一个。':'点开地图或按 Tab，找找金色菱形标出的物资。')
    }
    const first=!s.raids||!s.returned;
    if(page==='gift'&&!visited.visit)return tip('phone','[data-go="takePhone"]','把电话带上吧，以后就能和岛上的大家联络了。');
    if(page==='sail'&&first){
      if(!visited.route)return tip('sail','.chart [aria-label="目的地"]','选一条喜欢的航线。所有岛都能完成第一次出航。');
      return tip('sail','.depart:enabled','准备好了就出发吧！没能撤离的话，随身物资会丢失。')
    }
    if(page==='bag'&&first){
      if(visited.equip)return tip('prepare','[data-go="pack:mount-main"]','装到腰挂就能腾出格子。关掉背包后按 J 或左键试招。');
      if(visited.equipped)return tip('prepare','.dismiss-item','武器拿稳啦！点这里收起详情，看看出征格。');
      if(visited.detail)return;
      if(s.weapon==='unarmed'&&s.bag.sword){
        const sword=s.pack?.items.find(i=>i.k==='sword'&&i.mount);
        if(sword)return tip('prepare',sword.mount==='sling'?'[data-go="pack:draw-sling"]':'[data-go="pack:draw-waist"]','点挂位名称，取出已经装备好的武器。');
        return tip('prepare','.pack-item.piece-sword','这把短剑还在包里呢。点它看看，咱们先把它拿在手上。')
      }
      if(!visited.belt)return tip('prepare','[data-go="pack:toggleRaid"]','点这里看看出征格，把常用的武器和药膏放在手边。');
      return tip('prepare','.belt .bar-raid','把物品拖到格子里就能快捷使用。整理好后关闭背包。')
    }
    if(page==='result')return;
    if(!s.harvests){
      if(page||g.task||g.display||g.carry||g.tool==='hammer')return;
      if(near?.resource)return use('gather','就是这里！按住 F，等圆环填满就能采集。');
      return tip('gather','resource','用 WASD 或摇杆走到这儿，靠近后按住 F 采集。')
    }
    if(first){
      if(page==='quests')return tip('sail','[data-go="questGo:first"]','从这里也能选择航线。');
      if(page)return;
      if(!visited.bag)return tip(s.raids?'retry':'prepare','#portrait',s.raids?'再整理一下装备吧。空手也能按 J 出拳。':'收好啦！点头像或按 B，看看咱们的背包。');
      return tip('sail','#sail','点这里或按 M，选一条航线出海吧。')
    }
    if(!s.quests.claimed.includes('first')&&!s.tutorial.seen.includes('claim')&&(!page||page==='quests')){
      if(!page)return tip('claim','#tracker','咱们平安回来啦！打开任务册，领第一章的奖励吧。');
      return tip('claim','[data-go="claimQuest:first"]','点这里收下金币，以后完成任务也记得来领。')
    }
    if(!s.quests.worked&&s.friends.length&&!s.friends.some(f=>f.job!=='idle')){
      const job=(target,body)=>tip('settle',target,body,'settle');
      if(page==='house'||page==='meet')return job('[data-go="pickJob"], .job-choices','选个岗位分配工作吧。种地和制作都能帮上忙。');
      if(page==='quests')return job('[data-go="questGo:settle"]','点这里看看谁能来帮忙。');
      if(!page)return job('#tracker','要给岛民安排工作，可以点任务册，也可以按 V。')
    }
  }
  // Pick the closest side with enough space. Keep both the button and the
  // card inside the viewport, including when the panel is partially scrolled.
  function layout(rect,w,h,W,H){
    const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
    const l=Math.max(4,rect.left-6),r=Math.min(W-4,rect.left+rect.width+6);
    const t=Math.max(4,rect.top-6),b=Math.min(H-4,rect.top+rect.height+6);
    if(r-l<8||b-t<8)return;
    const x=(l+r)/2,y=(t+b)/2;
    const cx=clamp(x-w/2,8,W-w-8),cy=clamp(y-h/2,8,H-h-8);
    const sides=[[r+16,cy,'left'],[l-w-16,cy,'right'],[cx,b+16,'top'],[cx,t-h-16,'bottom']];
    const fit=sides.filter(([i,j])=>i>=7&&j>=7&&i+w<=W-7&&j+h<=H-7);
    const score=([i,j])=>Math.hypot(i+w/2-W/2,j+h/2-H/2);
    const [left,top,side]=(fit.sort((a,b)=>score(b)-score(a))[0]||
      [cx,y<H/2?H-h-8:8,'none']);
    const vertical=side==='left'||side==='right';
    const arrow=vertical?clamp(y-top,16,h-16):clamp(x-left,16,w-16);
    return {l,t,w:r-l,h:b-t,left,top,side,arrow}
  }
  return {initial,valid,current,speaker,layout}
})();
