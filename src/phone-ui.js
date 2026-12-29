window.PhoneUI=(g,tools)=>{
  'use strict';
  const {btn,ico,esc,open,render,page,notice}=tools;
  const s=g.own,$=id=>document.getElementById(id);
  const name=id=>esc(s.characters[id].name);
  const role=id=>World.jobs[Characters.resident(s,id)?.job]||'岛民';
  const portrait=id=>'<canvas width="56" height="54" data-cast="'+s.characters[id].look+'"></canvas>';
  const tabs={contacts:'通讯录',recent:'通话记录'};
  const caller=c=>(c.topic==='tide'?Phone.topics.tide+'\n':'')+s.characters[c.who].name+' 来电';
  let tab='contacts',call,subject,ring,shown,latest,clock=g.t;
  function screen(){
    const p=s.phone,c=Phone.ringing(s);
    shown=c;latest=p.calls[0];
    const badge=Phone.unread(s);
    const contacts=s.friends.map(f=>f.id);
    const buttons=Object.keys(tabs).map(k=>'<button class="tab" data-go="phoneTab:'+k+'" aria-pressed="'+(tab===k)+'">'+tabs[k]+
      (k==='recent'&&badge?' · '+badge:'')+'</button>').join('');
    const banner=c?'<div class="inbound'+(c.topic==='tide'?' tide-call':'')+'"><strong>'+esc(caller(c))+'</strong>'+btn('接听','answer','primary')+btn('稍后','miss')+'</div>':'';
    const labels={in:'已接',out:'拨出',missed:'未接',ring:'来电'};
    const rows=tab==='contacts'?contacts.map(id=>'<button class="call-row" data-go="dial:'+id+'">'+portrait(id)+
      '<span><b>'+name(id)+'</b><small>'+role(id)+'</small></span>'+
      '<em>拨号</em>'+ico('phone')+'</button>').join(''):
      p.calls.map((v,i)=>'<button class="call-row '+v.status+'" data-go="redial:'+i+'">'+portrait(v.who)+
        '<span><b>'+name(v.who)+'</b><small>第 '+v.day+' 天 · '+Phone.topics[v.topic]+'</small></span><em>'+
        (v.unread?'● ':'')+labels[v.status]+'</em>'+ico('phone')+'</button>').join('');
    return '<div class="receiver"><div class="signal-bar"><span><i></i><i></i><i></i><i></i>潮生岛　·　第 '+s.day+' 天</span>'+
      btn(p.quiet?'勿扰中 · 恢复响铃':'响铃中 · 开启勿扰','quiet','muted')+'</div>'+
      banner+'<div class="tabs">'+buttons+'</div><div class="directory">'+(rows||'<div class="journal-empty">'+ico('phone')+'<p>还没有通话记录</p></div>')+
      '</div><small class="call-hint">'+(p.quiet?'来电直接记为未接，随时可以回拨。':tab==='contacts'?'点击联系人拨号。新岛民入住后会自动加入。':'最近 24 条通话 · 点击未接记录回拨，补听当时的留言。')+'</small></div>'
  }
  function conversation(){
    const id=call.who;
    const choices=[['chat','聊聊天'],['island','岛上怎么样？']];
    const caption=call.topic==='tide'?(call.status==='out'?'回听留言':'通话中')+'　·　'+Phone.topics.tide:'通话中　·　'+role(id);
    return '<div class="on-call"><small>●　'+caption+'</small>'+portrait(id)+'<h2>'+name(id)+'</h2>'+
      '<p aria-live="polite">'+esc(Phone.message(g,call,subject))+'</p><div class="row">'+
      choices.map(([k,label])=>btn(label,'say:'+k,k===subject?'chosen':'muted')).join('')+
      '</div><div class="row">'+btn('挂断','close','hangup')+btn('返回通讯录','phone')+'</div></div>'
  }
  function onOpen(id){
    if(id==='phone'){
      if(call)tab='contacts';
      else if(Phone.unread(s))tab='recent'
    }
    if(id!=='calling')call=null
  }
  function action(a,k){
    if(!Phone.ready(s))return false;
    if(a==='phoneTab'&&page()==='phone'&&Object.hasOwn(tabs,k)){tab=k;render()}
    else if(a==='quiet'&&page()==='phone'){Phone.silence(s);g.save();render()}
    else if(a==='say'&&page()==='calling'&&['chat','island'].includes(k)){subject=k;render()}
    else if(a==='miss'&&Phone.miss(s)){
      g.save();notice('已记入未接来电',{phone:null});if(page()==='phone')render()
    }else if(a==='answer'||page()==='phone'&&(a==='dial'||a==='redial')){
      const old=a==='redial'?s.phone.calls[+k]:null;
      const who=a==='answer'?Phone.ringing(s)?.who:a==='redial'?old?.who:+k;
      const c=Phone.connect(s,who,a==='answer',old);
      if(c){call=c;subject=null;g.save();Sound.play('dial');open('calling')}
    }else return false;
    return true
  }
  function update(){
    const dt=Math.max(0,g.t-clock);clock=g.t;
    const key=$('telephone'),banner=$('incoming');
    key.hidden=!Phone.ready(s);
    if(key.hidden){banner.hidden=true;return}
    if(!page()&&Phone.tick(s,dt,g.run,g.guest))g.save();
    const next=Phone.ringing(s),n=Phone.unread(s);
    if(page()==='phone'&&(shown!==next||latest!==s.phone.calls[0]))render();
    key.classList.toggle('missed',n>0);
    key.setAttribute('aria-label','海岛电话 '+(g.bindings?.label('KeyP')??'P')+(n?'，未接来电 '+n+' 条':''));
    banner.hidden=!next||!!page();
    if(!next){ring=null;return}
    const urgent=next.topic==='tide',title=banner.querySelector('strong'),text=caller(next);
    banner.classList.toggle('tide-call',urgent);
    if(title.textContent!==text)title.textContent=text;
    if(next!==ring&&(!page()||urgent)){
      ring=next;Sound.play('ring');
      if(page()&&page()!=='phone')notice(text,{phone:null},'来电 · '+Phone.topics.tide)
    }
  }
  return {action,update,onOpen,screen,conversation,connected:()=>!!call}
};
