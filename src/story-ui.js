window.StoryUI=(g,tools)=>{
  'use strict';
  const {btn,ico,esc,open,render,page,depart}=tools;
  const s=g.own,$=id=>document.getElementById(id);
  const face=look=>'<canvas width="56" height="54" data-cast="'+look+'"></canvas>';
  const model=k=>Characters.model(s,k);
  const person=id=>esc(s.characters[id].name);
  const lookOf=id=>s.characters[id]?.look??id;
  const name=id=>s.characters[id]?.name??model(lookOf(id)).name;
  let choice,visit,context,since=0;
  function arrival(){
    const draft=s.setup??={step:1};
    const step=draft.step,second=step===2;
    const login=Net.auth.google&&!Net.auth.account?
      '<button class="google-login" data-go="googleAuth" '+(Net.auth.busy?'disabled':'')+'>使用 Google 账号登录</button>':'';
    const foot='<div class="arrival-save">'+(g.profile?esc(Net.auth.account?.label)+' · 服务器存档':'游客 · 本机存档')+
      login+(Net.auth.message?'　'+esc(Net.auth.message):'')+'</div></div>';
    const head='<div class="arrival"><div class="passage">'+['你的角色','你的挚友','确认故事'].map((t,i)=>
      '<span class="'+(step===i+1?'here':'')+'">0'+(i+1)+'　'+t+'</span>').join('<i></i>')+'</div>';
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
  function panel(who,sub,body,actions){
    return '<div class="islander"><div class="islander-face">'+face(s.characters[who].look)+'</div><section><small>'+
      sub+'</small><h2>'+person(who)+'</h2><p>'+body+'</p><div class="row">'+actions+'</div></section></div>'
  }
  function guide(){
    const tip=Tutorial.current(g),enabled=s.tutorial.enabled;
    const greeting=!s.raids&&!s.harvests?'漂了五年，总算可以放下行李了！我来整理屋子，你去找点材料吧。':'';
    const text=tip?greeting+tip.body:'今晚一起去海边走走吧。我在码头捡到了两枚漂亮的贝壳。';
    const action=tip?.id==='gather'?btn('去采集','close','primary')+btn('看地图','map'):
      tip?.id==='settle'?btn('安排工作','house','primary'):btn('整理行囊','bag')+btn('选择航线','sail','primary');
    return panel(s.story.friend,'挚友　/　'+(tip?.title||'岛上的日子'),text,action+btn('任务册','quests')+
      btn(enabled?'关闭教学提示':'开启教学提示','toggleTips','muted'))
  }
  function gift(){
    return panel(s.story.friend,'挚友　/　临行礼物','等等，带上这部电话！我把岛上的号码都存好了。按 P 就能拨给我们。忙的时候就先不用接，之后可以回拨。'+
      '<span class="gift-item">'+ico('phone')+'海岛电话　·　永久保留，不占背包</span>',
      btn(visit?'收下并申请拜访':'收下并出航','takePhone','primary')+btn('收下，稍后再走','keepPhone'))
  }
  function content(id){
    if(id==='arrival')return arrival();
    if(id==='guide')return guide();
    if(id==='gift')return gift()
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
    if(id!=='gift')visit=null
  }
  function action(a,k){
    const q=s.story,p=page();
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
          open('guide');return true
        }else return false;
        const y=$('panel').querySelector('.cast')?.scrollTop;
        render();$('panel').scrollTop=0;
        if(y&&a==='cast')$('panel').querySelector('.cast').scrollTop=y
      }catch(e){tools.notice(e.message)}
    }else if(a==='toggleTips'&&q){
      s.tutorial.enabled=!s.tutorial.enabled;context=null;
      if(s.tutorial.enabled)s.tutorial.seen=[];
      g.save();render();tools.notice(s.tutorial.enabled?'已开启挚友提示':'已关闭教学提示，任务照常记录')
    }else if(a==='dismissTip'&&context){
      if(!s.tutorial.seen.includes(context))s.tutorial.seen.push(context);
      $('mentorTip').hidden=true;g.save()
    }else if(a==='net-visit'&&q&&!Phone.ready(s)){
      visit=k;open('gift')
    }else if((a==='takePhone'||a==='keepPhone')&&p==='gift'&&!Phone.ready(s)){
      Phone.give(s);
      if(!g.save()){s.phone.unlocked=false;return true}
      Sound.play('friend');
      if(a==='keepPhone')open('');
      else if(visit){Net.act('visit',visit);open('net')}
      else depart()
    }else return false;
    return true
  }
  function update(){
    const box=$('mentorTip');
    if(!s.story||!s.tutorial.enabled||page()||g.counter||g.reconnect){
      box.hidden=true;return
    }
    const tip=Tutorial.current(g);
    if(!tip||s.tutorial.seen.includes(tip.id)){box.hidden=true;return}
    if(context!==tip.id){
      context=tip.id;since=g.t;
      box.querySelector('span').textContent=tip.short
    }
    const title=s.characters[s.story.friend].name+' · '+tip.title;
    if(box.querySelector('strong').textContent!==title)box.querySelector('strong').textContent=title;
    const delay=context==='gather'?4:context==='heal'?1:context==='search'?18:6;
    box.hidden=g.t-since<delay;
    if(g.t-since>delay+14){
      s.tutorial.seen.push(context);box.hidden=true;g.save()
    }
  }
  return {content,draw,imported,onOpen,action,update};
};
