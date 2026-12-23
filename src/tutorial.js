// One contextual nudge at a time. Dismissing a tip has no gameplay effect.
window.Tutorial=(()=>{
  'use strict';
  const tips={
    gather:['跟我去采集','用 WASD 走到红旗标出的树木、灌木或石头旁，看到采集提示就按 F。','靠近树木、灌木或石头，按 F 采集。'],
    prepare:['出海之前','按 B 看看行囊。把想用的药膏和武器放进出征格，再按 M 选航线。','按 B 整理装备，再按 M 选择航线。'],
    retry:['重新整装','先从仓库补给。没有武器也能按 J 出拳，按 Shift 翻滚躲开攻击。','按 B 检查行囊，别忘补给再出发。'],
    search:['第一份物资','按 Tab 找金色菱形。靠近物资箱按 F 搜查，拿到物资就可以准备回家了。','按 Tab 看地图，靠近金色菱形按 F 搜查。'],
    exit:['回家的路','沿绿色箭头走进撤离区，按 F 后留在圈内 2.5 秒。','进入绿圈，按 F 后守住 2.5 秒。'],
    escort:['一起回家','等同伴跟上再撤离。保持距离别太远，留意同伴的生命值。','等同伴进入绿圈，再按 F 撤离。'],
    underground:['记住来路','按 Tab 寻找升降机，回到地表才能搭船。','按 Tab 找升降机，先回到地表。'],
    heal:['先稳住','找掩体避开攻击，有药膏时按 H 恢复生命。','找掩体，有药膏时按 H 治疗。'],
    settle:['小岛的新生活','按 V 安排工作。我可以帮忙种地，也能去工坊搭把手。','按 V 给岛民安排工作。']
  };
  const initial=()=>({enabled:true,seen:[]});
  const valid=t=>t&&typeof t.enabled==='boolean'&&Array.isArray(t.seen)&&
    t.seen.every(k=>Object.hasOwn(tips,k))&&new Set(t.seen).size===t.seen.length;
  function current(g){
    const {own:s,run:r}=g;
    let id;
    if(r){
      if(g.p.hp<g.p.maxHp*.45&&s.bag.med)id='heal';
      else if(r.below)id='underground';
      else if(r.allies.length)id='escort';
      else if(!s.returned)id=Object.values(r.loot).some(n=>n>0)||r.seconds>55?'exit':'search'
    }else if(!g.guest){
      if(!s.harvests)id='gather';
      else if(!s.raids)id='prepare';
      else if(!s.returned)id='retry';
      else if(!s.friends.some(f=>f.job!=='idle'))id='settle'
    }
    if(!id)return;
    const [title,body,short]=tips[id];
    return {id,title,body,short}
  }
  return {initial,valid,current}
})();
