// Calls are private to the island owner. Ringing is a timed invitation,
// never a blocking dialog. Multiple arrivals wait their turn.
window.Phone=(()=>{
  'use strict';
  const topics={landing:'第一次靠岸',escort:'护送同伴',underground:'地下信号',retry:'下次再来',
    home:'平安到家',welcome:'入住问候',daily:'岛上近况',chat:'闲聊'};
  const contact=(s,id)=>Number.isSafeInteger(id)&&!!Characters.resident(s,id);
  const ready=s=>s.phone?.unlocked===true;
  const ringing=s=>s.phone?.calls.find(c=>c.status==='ring');
  const unread=s=>s.phone?.calls.filter(c=>c.unread).length||0;
  const duration=15;
  function initial(s){
    return {unlocked:false,quiet:false,lastDay:s.day,calls:[],queue:[],sent:[],delay:0}
  }
  function valid(s){
    const p=s.phone;
    const validCall=c=>c&&contact(s,c.who)&&Object.hasOwn(topics,c.topic);
    return p&&typeof p.unlocked==='boolean'&&typeof p.quiet==='boolean'&&
      Number.isSafeInteger(p.lastDay)&&p.lastDay>0&&Number.isFinite(p.delay)&&p.delay>=0&&p.delay<=30&&
      Array.isArray(p.sent)&&p.sent.every(k=>Object.hasOwn(topics,k))&&new Set(p.sent).size===p.sent.length&&
      Array.isArray(p.queue)&&p.queue.length<=80&&p.queue.every(validCall)&&
      Array.isArray(p.calls)&&p.calls.length<=24&&p.calls.every(c=>validCall(c)&&Number.isSafeInteger(c.day)&&c.day>0&&
        ['ring','missed','in','out'].includes(c.status)&&(c.unread==null||typeof c.unread==='boolean')&&
        (c.status!=='ring'||Number.isFinite(c.left)&&c.left>0&&c.left<=duration))&&
      p.calls.filter(c=>c.status==='ring').length<=1&&(p.unlocked||!p.calls.length&&!p.queue.length)
  }
  // Old saves can still contain queued or ringing tutorial calls. Keep the history only.
  function retireHints(s){
    const hint=c=>['landing','escort','underground','retry'].includes(c.topic);
    const p=s.phone;
    p.queue=p.queue.filter(c=>!hint(c));
    for(const c of p.calls){
      if(!hint(c))continue;
      c.topic='chat';
      if(c.status==='ring'){c.status='missed';delete c.left}
    }
  }
  function give(s){
    if(!s.phone||ready(s))return false;
    s.phone.unlocked=true;s.phone.lastDay=s.day;return true
  }
  function record(s,who,topic,status){
    const c={who,topic,day:s.day,status};
    if(status==='ring')c.left=duration;
    if(status==='missed')c.unread=true;
    const p=s.phone;
    p.calls.unshift(c);p.calls.length=Math.min(24,p.calls.length);
    p.lastDay=s.day;
    return c
  }
  function miss(s){
    const c=ringing(s);if(!c)return false;
    c.status='missed';c.unread=true;delete c.left;s.phone.delay=10;return true
  }
  function offer(s,topic,who){
    if(!ready(s)||!contact(s,who)||!Object.hasOwn(topics,topic))return false;
    const p=s.phone;
    if(!['welcome','daily'].includes(topic)){
      if(p.sent.includes(topic))return false;
      p.sent.push(topic)
    }
    if(p.quiet)record(s,who,topic,'missed');
    else if(ringing(s)||p.delay>0)p.queue.push({who,topic});
    else record(s,who,topic,'ring');
    return true
  }
  function silence(s){
    const p=s.phone;p.quiet=!p.quiet;
    if(!p.quiet)return;
    miss(s);
    for(const c of p.queue.splice(0))record(s,c.who,c.topic,'missed')
  }
  function connect(s,who,incoming=false,previous){
    if(!ready(s)||!contact(s,who))return;
    const ring=ringing(s),p=s.phone;
    if(incoming&&ring?.who!==who)return;
    p.delay=10;
    if(ring?.who===who){
      ring.status='in';delete ring.left;return ring
    }
    if(ring)miss(s);
    const missed=previous??p.calls.find(c=>c.who===who&&c.unread);
    if(missed?.who===who)delete missed.unread;
    return record(s,who,missed?.who===who&&missed.status==='missed'?missed.topic:'chat','out')
  }
  const residentOfDay=s=>s.friends[(s.day-1)%s.friends.length].id;
  function returned(s,success,arrivals){
    if(!ready(s))return;
    if(success){
      for(const who of arrivals)offer(s,'welcome',who);
      if(!arrivals.length)offer(s,'home',residentOfDay(s))
    }
  }
  function tick(s,dt,run,visiting=false){
    if(!ready(s))return false;
    const p=s.phone,c=ringing(s);
    if(c){
      c.left-=dt;
      return c.left<=0&&miss(s)
    }
    p.delay=Math.max(0,p.delay-dt);
    if(p.delay>0)return false;
    if(p.queue.length){
      const next=p.queue.shift();
      record(s,next.who,next.topic,p.quiet?'missed':'ring');return true
    }
    if(!run&&!visiting&&p.lastDay<s.day)return offer(s,'daily',residentOfDay(s));
    return false
  }
  function message(g,c,subject){
    const s=g.own,{who,topic}=c,f=Characters.resident(s,who);
    if(subject==='island'){
      const work={farm:'我在地里看着庄稼，有成熟的就送进仓库。',craft:'工坊里有我帮忙，制作能快一些。',trade:'我在管店里的事。每天零点，货架会换一批东西。'};
      return (who===World.herbalist?'让我去普通贸易站值班吧，也许能找到硝磺草种子。':work[f.job]||'我刚在码头转了一圈，海风里带着松木的香味。')+
        '岛上现在有 '+s.friends.length+' 位居民，已经收获了 '+s.crops+' 格庄稼。'
    }
    if(subject==='chat')return ['今晚我把灯挂在窗边。你从海上就能看见家了。','海风把我的帽子吹进了菜地。看来得找根绳子系好。','等天晴了，一起去海边捡贝壳吧。'][(s.day+who)%3];
    return ({
      home:'我看到你的船了！灶上的汤还热着，回来喝一碗吧。',
      welcome:'我已经安顿好了，多谢你带我回来。我也想为小岛出一份力。'
    })[topic]||message(g,c,topic==='daily'?'island':'chat')
  }
  return {topics,initial,valid,ready,give,ringing,unread,miss,silence,connect,retireHints,returned,tick,message}
})();
