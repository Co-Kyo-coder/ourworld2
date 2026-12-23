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
  function offer(s,topic,who=s.story?.friend){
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
  function landed(s,hints){
    if(!ready(s))return;
    if(hints)offer(s,'landing')
  }
  function returned(s,success,arrivals,hints){
    if(!ready(s))return;
    const field=c=>['landing','escort','underground'].includes(c.topic);
    if(ringing(s)&&field(ringing(s)))miss(s);
    const p=s.phone;
    for(const c of p.queue.filter(field))record(s,c.who,c.topic,'missed');
    p.queue=p.queue.filter(c=>!field(c));
    if(success){
      for(const who of arrivals)offer(s,'welcome',who);
      if(!arrivals.length)offer(s,'home')
    }else if(hints)offer(s,'retry')
  }
  function tick(s,dt,run,hints,visiting=false){
    if(!ready(s))return false;
    const p=s.phone,c=ringing(s);
    if(c){
      c.left-=dt;
      return c.left<=0&&miss(s)
    }
    p.delay=Math.max(0,p.delay-dt);
    if(p.delay>0)return false;
    while(p.queue.length){
      const next=p.queue.shift();
      if(!hints&&['landing','underground','escort','retry'].includes(next.topic))continue;
      record(s,next.who,next.topic,p.quiet?'missed':'ring');return true
    }
    if(run&&hints){
      if(run.below&&offer(s,'underground'))return true;
      if(run.allies.length&&offer(s,'escort'))return true
    }
    if(!run&&!visiting&&p.lastDay<s.day)return offer(s,'daily',s.friends[(s.day-1)%s.friends.length].id);
    return false
  }
  function message(g,c,subject){
    const s=g.own,{who,topic}=c,f=Characters.resident(s,who),friend=who===s.story.friend;
    if(subject==='island'){
      const work={farm:'我在地里看着庄稼，有成熟的就送进仓库。',craft:'工坊里有我帮忙，制作能快一些。',trade:'我在管店里的事。每天零点，货架会换一批东西。'};
      return (who===World.herbalist?'让我去普通贸易站值班吧，也许能找到硝磺草种子。':work[f.job]||'我刚在码头转了一圈，海风里带着松木的香味。')+
        '岛上现在有 '+s.friends.length+' 位居民，已经收获了 '+s.crops+' 格庄稼。'
    }
    if(subject==='chat')return (friend?
      ['还记得我们拿船桨当晾衣杆的日子吗？现在终于有地方晒被子了。','今晚我把灯挂在窗边。你从海上就能看见家了。','我找到两枚一模一样的贝壳，给你留了一枚。']:
      ['我给新家挑好了位置。谢谢你那天没有丢下我。','海风把我的帽子吹进了菜地。看来得找根绳子系好。','等天晴了，一起去海边捡贝壳吧。'])[(s.day+who)%3];
    if(subject==='help'){
      if(g.run){
        if(g.p.hp<g.p.maxHp*.45)return '听你喘得好急。先躲到掩体后面，有药膏就按 H 治疗。';
        if(g.run.below)return '找升降机回地表。按 Tab 打开地图，看看青色标记。';
        if(g.run.allies.length)return '等等同伴再进绿圈。大家靠近撤离点后按 F，坚持 2.5 秒。';
        return '按 Tab 看绿色撤离标记。搜查物资后记得装进背包。进绿圈按 F，守住 2.5 秒。'
      }
      return '按 B 整理装备，贵重物品先存仓库。按 M 看航线，带上药膏再走吧。'
    }
    return ({
      landing:'听得见吗？按 Tab 看地图，金色菱形是可搜查的物资。靠近按 F，把想要的东西收进背包。看见绿色箭头了吗？顺着它走就能回家。',
      escort:'听起来你身边多了个人。撤离前等同伴也走进绿圈，再按 F 守住 2.5 秒。别把人落下了。',
      underground:'地底下信号不好。记住升降机的位置，按 Tab 找回去的路。要是有危险，就先回地表。',
      retry:'回来就好。仓库里的东西都在，重新补给再出发吧。没武器也能按 J 出拳，按 Shift 翻滚。',
      home:'我看到你的船了！灶上的汤还热着。回岛后按 V 可以给大家安排工作。',
      welcome:'我已经安顿好了，多谢你带我回来。按 V 给我安排份工作吧，我也想出一份力。'
    })[topic]||message(g,c,topic==='daily'?'island':'chat')
  }
  return {topics,initial,valid,ready,give,ringing,unread,miss,silence,connect,landed,returned,tick,message}
})();
