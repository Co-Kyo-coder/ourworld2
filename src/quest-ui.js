window.QuestUI=(g,tools)=>{
  'use strict';
  const {btn,ico,esc,open,render,page,notice}=tools;
  const s=g.own,$=id=>document.getElementById(id);
  let tab='active',selected,previous;
  const group=t=>t.claimed?'history':t.done?'reward':'active';
  const labels={active:'进行中',reward:'待领取',history:'已完成'};
  const targetName=id=>({job:'安排工作',expand:'岛屿管理',sail:'选择航线',snowpost:'前往雪松哨站',
    tideport:'前往青苔旧港',rescue:'前往雪松哨站',return:'选择航线',cave:'选择航线',cargo:'选择航线'})[id];
  function onOpen(){
    const t=Quests.tracked(s),items=Quests.list(s);
    const active=t&&!t.claimed&&!t.locked?t:items.find(i=>i.done&&!i.claimed)||items.find(i=>!i.locked&&!i.claimed)||items[0];
    selected=active.id;tab=group(active)
  }
  function detail(t){
    const q=s.quests,current=Quests.objective(g,t);
    const steps=t.steps.map(o=>'<li class="'+(o.done?'finished':o===current?'next':'')+'"><b>'+(o.done?'✓':'')+'</b>'+
      '<span>'+esc(o.title)+'</span><small>'+o.n+' / '+o.goal+'</small></li>').join('');
    const progress=t.steps.reduce((sum,o)=>sum+o.n/o.goal,0)/t.steps.length;
    const pin=q.track===t.id;
    const go=!g.run&&!g.guest&&targetName(current?.id);
    const actions=t.claimed?'<strong class="paid">✓ 已领取</strong>':t.done?btn('领取奖励','claimQuest:'+t.id,'primary'):
      btn(pin?'取消追踪':'追踪任务','pinQuest:'+t.id,pin?'muted':'primary')+
      btn(go||'在地图查看','questGo:'+t.id,go||pin?'primary':'');
    let help=current?.help;
    if(current&&g.guest&&!g.run)help='你正在做客。回到自己的岛屿后可继续家园目标，或跟随岛主一起出航。';
    else if(current&&g.run&&['crop','job','expand','gather'].includes(current.id))help='需返回自己的岛屿完成。先到绿色撤离点安全返航。';
    else if(current?.id==='cargo'&&g.run){
      const total=Object.values(g.run.loot).reduce((n,v)=>n+v,0);
      help='本次携带 '+total+' 件物资。'+(total>=3?'已经足够，安全撤离后结算。':'搜查物资并装进背包，还差 '+(3-total)+' 件。')
    }
    else if(current?.id==='rescue'&&g.run?.allies.some(a=>a.characterId===World.herbalist))help='草药商已跟上队伍。等她进入绿圈，再按 F 撤离。';
    if(help&&g.bindings)help=g.bindings.hint(help);
    return '<article class="quest-detail"><div class="quest-title">'+ico(t.icon)+'<div><small>'+t.kind+
      (pin&&!t.claimed?'　◆ 追踪中':'')+'</small><h2>'+t.name+'</h2></div></div><p>'+t.description+'</p>'+
      '<div class="quest-progress"><i style="width:'+100*progress+'%"></i></div>'+
      '<ul>'+steps+'</ul>'+(help?'<div class="quest-help">'+ico('pin')+'<span>'+esc(help)+'</span></div>':'')+
      '<footer><span>'+ico('coin')+'奖励　'+t.reward+' 金币</span><div class="row">'+actions+'</div></footer></article>'
  }
  function content(){
    const items=Quests.list(s);
    const groups=Object.fromEntries(Object.keys(labels).map(key=>[key,items.filter(t=>!t.locked&&group(t)===key)]));
    const tabs=Object.keys(labels).map(k=>'<button class="tab" aria-pressed="'+(k===tab)+'" data-go="questTab:'+k+'">'+labels[k]+' '+groups[k].length+'</button>').join('');
    const options=groups[tab],current=options.find(t=>t.id===selected)||options[0];
    selected=current?.id;
    const entries=options.map(t=>'<button class="quest-row" aria-pressed="'+(current===t)+'" data-go="questSelect:'+t.id+'">'+
      ico(t.icon)+'<span><small>'+t.kind+'</small><b>'+t.name+'</b></span>'+
      '<em>'+(t.done?'✓':s.quests.track===t.id?'◆':t.completed+'/'+t.steps.length)+'</em></button>').join('');
    const next=items.find(t=>t.locked);
    const empty={active:'所有任务均已达成。',history:'领取奖励后，任务会收录在这里。',reward:'暂时没有可领取的奖励。'};
    return '<div class="quest-bar"><div class="tabs">'+tabs+'</div>'+
      btn(ico('book')+'教学提示 · '+(s.tutorial.enabled?'开':'关'),'toggleTips','muted')+'</div>'+
      (current?'<div class="journal-layout"><nav>'+entries+(tab==='active'&&next?'<div class="quest-lock">'+ico('lock')+
        '<span>'+next.kind+' · '+next.name+'<small>完成「'+next.needs+'」解锁</small></span></div>':'')+
        '</nav>'+detail(current)+'</div>':'<div class="journal-empty">'+ico('book')+'<p>'+empty[tab]+'</p></div>')
  }
  function action(a,k){
    if(page()!=='quests')return false;
    const t=Quests.list(s).find(t=>t.id===k&&!t.locked);
    if(a==='questTab'&&Object.hasOwn(labels,k)){tab=k;selected=null}
    else if(!t||group(t)!==tab)return false;
    else if(a==='questSelect')selected=k;
    else if(a==='claimQuest'&&Quests.claim(g,k)){
      Sound.play('loot');notice('获得 '+t.reward+' 金币',{coin:t.reward});
      onOpen()
    }else if(a==='pinQuest'&&!t.done){
      s.quests.track=s.quests.track===k?null:k;g.save()
    }else if(a==='questGo'&&!t.done){
      const {id}=Quests.objective(g,t);
      s.quests.track=k;g.save();
      if(!g.run&&!g.guest&&targetName(id)){
        if(['job','expand'].includes(id))open('house');
        else open('sail',{route:id==='rescue'?'snowpost':id})
      }else open('map');
      return true
    }else return false;
    render();return true
  }
  function update(){
    if(!s.quests)return;
    if(g.w.map?.trial){
      g.questMark=null;
      const tracker=$('tracker');
      tracker.querySelector('span').textContent='离线试玩';
      tracker.classList.toggle('reward',false);
      return
    }
    const items=Quests.list(s),t=items.find(i=>i.id===s.quests.track&&!i.locked);
    const goal=Quests.objective(g,t);
    g.questMark=t?Quests.target(g,t):null;
    const tracker=$('tracker');
    let text=t?.done?t.name+' · 领奖':goal?goal.title+(goal.goal>1?' '+goal.n+'/'+goal.goal:''):'任务册';
    if(goal?.id==='cargo'&&g.run){
      const total=Object.values(g.run.loot).reduce((n,v)=>n+v,0);
      text=total>=3?'带着物资安全撤离':'装入物资 '+total+'/3'
    }
    if(tracker.querySelector('span').textContent!==text)tracker.querySelector('span').textContent=text;
    tracker.classList.toggle('reward',items.some(i=>i.done&&!i.claimed));
    const pending=items.filter(i=>i.done&&!i.claimed).map(i=>i.id);
    if(previous)for(const id of pending)if(!previous.includes(id)){
      const prompt='按 '+(g.bindings?.label('KeyL')??'L')+' 领奖';
      notice('任务达成 · '+items.find(t=>t.id===id).name+'，'+prompt,{book:null},'任务达成 · '+prompt)
    }
    if(page()==='quests'&&previous&&previous.join()!==pending.join()){onOpen();render()}
    previous=pending
  }
  return {onOpen,content,action,update}
};
