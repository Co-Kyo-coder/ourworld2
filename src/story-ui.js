window.StoryUI=(g,tools)=>{
  'use strict';
  const {btn,ico,esc,open,render,page,depart}=tools;
  const s=g.own,$=id=>document.getElementById(id);
  const face=look=>'<canvas width="56" height="54" data-cast="'+look+'"></canvas>';
  const model=k=>Characters.model(s,k);
  const lookOf=id=>s.characters[id]?.look??id;
  const name=id=>s.characters[id]?.name??model(lookOf(id)).name;
  let choice,visit,context,anchor,lastFace,lastLayout;
  let visited={};
  function arrival(){
    const draft=s.setup??={step:1};
    const step=draft.step,second=step===2;
    const login=Net.auth.google&&!Net.auth.account?
      '<button class="google-login" data-go="googleAuth" '+(Net.auth.busy?'disabled':'')+'>使用 Google 账号登录</button>':'';
    const foot='<div class="arrival-save">'+(g.profile?esc(Net.auth.account?.label)+' · 服务器存档':'游客 · 本机存档')+
      login+(Net.auth.message?'　'+esc(Net.auth.message):'')+'</div></div>';
    const head='<div class="arrival"><div class="passage">'+['你的角色','你的挚友','确认故事'].map((t,i)=>
      '<span class="'+(step===i+1?'here':'')+'">0'+(i+1)+'　'+t+'</span>').join('<i></i>')+'</div>'+(tools.godButton?.()||'');
    if(step===3){
      const tile=(id,label,n)=>'<div>'+face(lookOf(id))+'<small>'+label+'</small><strong>'+esc(n)+'</strong></div>';
      return head+'<h2>从今天起，这里就是家</h2><p>漂泊五年后，你们的小船终于靠岸了。</p>'+
        '<div class="pair">'+tile(draft.self,'玩家',draft.selfName)+ico('heart')+tile(draft.friend,'挚友',draft.friendName)+'</div>'+
        '<p>确认后将固定两人的身份。今后仍可自由改名和更换外观。</p>'+
        '<div class="row cast-controls">'+btn('重新选择','recast')+btn('开始冒险','beginStory','primary')+'</div>'+foot
    }
    const list=Characters.starters(s,second);
    const preferred=second?draft.friend:draft.self;
    if(!list.includes(choice))choice=list.includes(preferred)?preferred:list[0];
    const cards=list.map(k=>'<button data-go="cast:'+k+'" aria-pressed="'+(k===choice)+'">'+
      face(lookOf(k))+'<span>'+esc(name(k))+'</span></button>').join('');
    const current=choice===preferred&&(second?draft.friendName:draft.selfName)||name(choice);
    return head+'<h2>'+(second?'谁是你的挚友？':'选择你的角色')+'</h2><p>'+
      (second?esc(draft.selfName)+'，选一位与你共同漂泊了五年的朋友。关键角色和已入住岛民不可选。':'大涨潮后的第十二年。你将以什么模样登上潮生岛？')+'</p>'+
      '<div class="cast">'+cards+'</div><label class="cast-name">'+(second?'挚友的名字':'你的名字')+
      '<input id="castName" maxlength="12" autocomplete="off" value="'+esc(current)+'"></label>'+
      '<div class="row cast-controls">'+(second?btn('重选自己','recast','muted'):'')+btn(ico('shirt')+'导入角色 JSON','import')+
      btn(second?'下一步 · 确认故事':'下一步 · 选择挚友','confirmCast','primary')+'</div>'+foot
  }
  function content(id){
    if(id==='arrival')return arrival();
    if(id==='gift')return '<p>启用后，按 '+esc(g.bindings?.label('KeyP')??'P')+' 打开通讯录。新入住的岛民会自动加入，你可以随时拨号或回拨未接来电。</p>'+
      '<div class="gift-item">'+ico('phone')+'海岛电话　·　永久保留，不占背包</div><div class="row">'+
      btn(visit?'启用并申请拜访':'启用并出航','takePhone','primary')+btn('启用，稍后再走','keepPhone')+'</div>'
  }
  function draw(ui){
    for(const c of ui.querySelectorAll('[data-cast]')){
      const i=c.dataset.cast,ctx=c.getContext('2d');
      Iso.ellipse(ctx,28,47,16,4,'#143846');
      Skins.draw(ctx,model(i),28,46,{time:1,scale:1,pitch:.22,dx:.32,dy:1})
    }
  }
  function imported(id){
    choice=id;render();
    $('panel').querySelector('[data-go="cast:'+id+'"]')?.scrollIntoView({block:'nearest'})
  }
  function onOpen(id){
    if(id!=='gift')visit=null;
    if(id==='bag'){visited.bag=true;visited.belt=false}
    if(id==='map'&&g.run)visited.map=true;
    if(id==='sail')visited.route=false;
    hide()
  }
  function action(a,k){
    const q=s.story,p=page();
    if(a==='destination'&&p==='sail')visited.route=true;
    if(a==='pack'&&k==='toggleRaid')visited.belt=!visited.belt;
    if(p==='arrival'&&['cast','confirmCast','recast','beginStory'].includes(a)){
      const draft=s.setup;
      const second=draft.step===2;
      if(a==='cast'&&/^\d+$/.test(k))k=Number(k);
      const options=Characters.starters(s,second);
      try{
        if(a==='cast'&&options.includes(k)){
          choice=k;Sound.play('click')
        }else if(a==='confirmCast'&&draft.step!==3&&options.includes(choice)){
          const value=Characters.nameFor(s,$('castName').value,choice);
          if(second){
            if(value===draft.selfName)throw Error('你和挚友的名字不能相同');
            Object.assign(draft,{friend:choice,friendName:value,step:3})
          }else Object.assign(draft,{self:choice,selfName:value,step:2});
          choice=null;g.save()
        }else if(a==='recast'&&draft.step>1){
          draft.step--;choice=null;g.save()
        }else if(a==='beginStory'&&draft.step===3){
          Characters.start(g,draft.self,draft.friend,draft.selfName,draft.friendName);
          open('');return true
        }else return false;
        const y=$('panel').querySelector('.cast')?.scrollTop;
        render();$('panel').scrollTop=0;
        if(y&&a==='cast')$('panel').querySelector('.cast').scrollTop=y
      }catch(e){tools.notice(e.message)}
    }else if(a==='toggleTips'&&q){
      s.tutorial.enabled=!s.tutorial.enabled;visited={};hide();
      if(s.tutorial.enabled)s.tutorial.seen=[];
      g.save();render();tools.notice(s.tutorial.enabled?'已开启教学提示':'已关闭教学提示，任务照常记录')
    }else if(a==='dismissTip'&&context){
      if(!s.tutorial.seen.includes(context))s.tutorial.seen.push(context);
      hide();g.save()
    }else if(a==='net-visit'&&q&&!Phone.ready(s)){
      visit=k;open('gift')
    }else if((a==='takePhone'||a==='keepPhone')&&p==='gift'){
      if(Phone.give(s)&&!g.save()){s.phone.unlocked=false;return true}
      Sound.play('friend');
      if(a==='keepPhone')open('');
      else if(visit){Net.act('visit',visit);open('net')}
      else depart()
    }else return false;
    return true
  }
  function hide(){
    if(!context)return;
    $('mentorTip').hidden=true;
    if(anchor===$('prompt'))anchor.classList.remove('guided');
    context=anchor=lastLayout=null
  }
  function position(){
    if(!context)return;
    const box=$('mentorTip'),card=box.querySelector('aside');
    let rect=typeof anchor==='string'?g.view.guideBounds(anchor,g.p):anchor.getBoundingClientRect();
    if(!rect||!rect.width||!rect.height){box.hidden=true;return}
    box.hidden=false;
    const place=Tutorial.layout(rect,card.offsetWidth,card.offsetHeight,innerWidth,innerHeight);
    if(!place){box.hidden=true;return}
    const {l,t,w,h,left,top,side,arrow}=place;
    const key=[l,t,w,h,left,top,side,arrow].join();
    if(key===lastLayout)return;
    lastLayout=key;
    const frame=box.querySelector('.guide-frame');
    frame.style.transform='translate('+l+'px,'+t+'px)';
    frame.style.width=w+'px';frame.style.height=h+'px';
    card.style.transform='translate('+left+'px,'+top+'px)';
    card.dataset.side=side;
    card.style.setProperty('--arrow',arrow+'px')
  }
  function update(near,readingSign){
    const p=page();
    if(readingSign||g.reconnect||g.view.counterLayout&&p!=='meet'||!$('incoming').hidden||!$('boss').hidden)return hide();
    const panel=$('panel');
    const detail=p==='bag'&&panel.querySelector('.dismiss-item');
    const equip=detail&&panel.querySelector('[data-go="pack:mount-main"]');
    const equipped=detail&&panel.querySelector('[data-go="pack:unarmed"]');
    const tip=Tutorial.current(g,p,near,{...visited,visit,detail,equip,equipped});
    if(!tip||s.tutorial.seen.includes(tip.id))return hide();
    const box=$('mentorTip');
    if(p&&panel.inert)return hide();
    let target=tip.target;
    if(target==='interact')target=$('use').offsetWidth?$('use'):$('prompt');
    else if(target==='heal'){
      target=document.querySelector('#hotbar [data-name^="药膏"]')||$('portrait');
      if(target===$('portrait'))tip.body='先找个安全的地方，按 H 或从背包使用药膏。'
    }
    else if(target==='resource'||target==='container'){
      if(!g.view.guideBounds(target,g.p)){
        tip.body=target==='resource'?'用 WASD 或摇杆移动，按 L 查看采集任务。':'按 Tab 看看周围，找找金色菱形。';
        target=$(target==='resource'?'tracker':'mini')
      }
    }else target=(p?panel:document).querySelector(target);
    if(!target)return hide();
    if(target!==anchor){
      hide();
      if(p&&p!=='meet')target.scrollIntoView({block:'nearest',inline:'nearest'});
      if(target===$('prompt'))target.classList.add('guided')
    }
    context=tip.id;anchor=target;
    const task=Quests.list(s).find(item=>item.id===tip.quest);
    const person=Tutorial.speaker(s,task,Quests.objective(g,task));
    const skin=Characters.face(s,person.id);
    if(lastFace!==skin){
      const ctx=box.querySelector('canvas').getContext('2d');
      ctx.clearRect(0,0,64,64);ctx.drawImage(Skins.avatar(skin),0,0);
      lastFace=skin
    }
    const name=box.querySelector('strong'),body=box.querySelector('span');
    if(name.textContent!==person.name)name.textContent=person.name;
    const text=g.bindings?.hint(tip.body)??tip.body;
    if(body.textContent!==text)body.textContent=text;
    position()
  }
  return {content,draw,imported,onOpen,action,update,position};
};
