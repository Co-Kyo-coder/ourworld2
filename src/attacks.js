// Shared attack timelines. Resolve once when the weapon catalogue is built.
window.AttackAnimations=(()=>{
  'use strict';
  const melee=(...steps)=>({mode:'melee',steps,link:steps.length>1 ? .07 : 0});
  const arc=(name,start,turn,pitch,rise,tip)=>({
    name,kind:Math.abs(turn)>5?'spin':'sweep',motion:{type:'arc',start,turn,pitch,rise,tip}
  });
  const thrust=(name,width,tip,lift)=>({name,kind:'cleave',motion:{type:'thrust',width,tip,lift}});
  const slam=(name,width,tip,tilt)=>({name,kind:'cleave',motion:{type:'slam',width,tip,tilt}});
  const single=(mode,name,options={})=>({mode,steps:[{name}],...options});
  const sweep={name:'普通挥砍',kind:'sweep'};
  const draw={seconds:.8,maxSpeed:1.6};
  const bow=single('bow','拉弓射击',{charge:draw,tilt:.27,lift:1});
  const crossbow=single('crossbow','托弩直射',{charge:{...draw,seconds:1},settle:.39,strength:.37,raise:1.5});
  const pistol=single('pistol','单手速射',{settle:.39,strength:.8,raise:1.5});
  const rifle=single('rifle','架枪精射',{settle:.23,strength:.91,raise:3.8});
  const staff=single('staff','举杖施法'),book=single('book','托书施法');
  const toss=single('throw','甩腕投掷');
  const overhead=melee(slam('双手过顶劈',.58,23,.14),arc('回身横斩',1.63,-3.26,.32,-.57,23));

  // Without a duration each step uses the weapon's attack interval. A link
  // starts the next wind-up early and keeps the total combo duration unchanged.
  const unique={
    unarmed:melee(thrust('出拳',.22,0,0)),
    sword:melee(sweep),
    saber:{...melee(
      {...sweep,name:'横劈',duration:.34},
      {name:'竖劈',kind:'cleave',duration:.39,reach:.2,power:1.2},
      {name:'回旋劈',kind:'spin',duration:.54,reach:.23,power:1.5}
    ),link:.14,reset:.85,tip:19},
    anchor:{...melee(arc('原地旋转',-.68,Math.PI*2,.02,0,21),{name:'直线掷出',kind:'throw'}),
      spinThrow:{period:.82,drain:24,power:.4,range:8,speed:12}},
    carbine:{...rifle,steps:[{name:'抵肩连射'}],settle:.56,strength:.52,raise:2.9}
  };
  const types={
    火把:melee(arc('挥火横扫',1.25,-2.55,.22,-.46,14)),
    匕首:melee(arc('反手上挑',.94,-1.98,-.44,1.25,10),arc('斜切',-1.14,2.2,.64,-.92,10),
      arc('回划',1.2,-2.43,.12,-.26,10),thrust('突刺',.26,10,.5)),
    细剑:melee(thrust('弓步直刺',.19,21,1.5),thrust('低刺',.21,21,-2),
      arc('挑剑',-.87,1.94,-.66,1.38,21),arc('反切',1.1,-2.24,.58,-.94,21),thrust('挺身突刺',.28,21,.2)),
    长刀:melee(arc('斜斩',-1.48,3.04,.42,-.69,19),arc('回斩',1.56,-3.12,-.28,.64,19)),
    阔剑:overhead,
    长枪:melee(thrust('收枪平扎',.28,27,0),thrust('挑刺',.32,27,2.4)),
    长柄刀:melee(arc('低位横扫',-1.82,3.75,-.34,.48,25),slam('压刀下劈',.6,25,-.17)),
    三叉戟:melee(thrust('下潜叉击',.64,24,-3),thrust('翻腕上挑',.62,24,2.6)),
    戟:melee(arc('回身钩斩',2.3,-4.55,.78,-1.03,26),thrust('踏步直刺',.4,26,0)),
    重锤:melee(arc('蓄力旋锤',-.94,Math.PI*2,-.12,.26,16)),
    战棍:melee(arc('侧身抡击',1.47,-2.68,.28,-.66,16),arc('反手抡击',-1.31,2.7,-.22,.52,16)),
    战斧:melee(arc('转腰大回砍',-2.36,4.86,.36,-.61,21),slam('劈落',.68,21,.08)),
    投掷物:toss,弓:bow,弩:crossbow,霰弹枪:{...rifle,steps:[{name:'腰射散弹'}],strength:1.1,raise:-1.4,pump:3}
  };
  const defaults={
    '近战/冷兵器/单手':melee(sweep), '近战/冷兵器/双手':overhead,
    '远程/冷兵器/单手':toss, '远程/冷兵器/双手':bow,
    '远程/热兵器/单手':pistol, '远程/热兵器/双手':rifle,
    '远程/法器/单手':staff, '远程/法器/双手':book
  };
  function resolve(id,tags=[]){
    const profile=Object.hasOwn(unique,id)?unique[id]:
      Object.hasOwn(types,tags[3])?types[tags[3]]:defaults[tags.slice(0,3).join('/')];
    if(!profile||!(profile.steps?.length>=1&&profile.steps.length<=5))throw Error('武器动作缺失或段数超限 '+id);
    return profile
  }
  const describe=profile=>profile.steps.map(step=>step.name).join('、');
  return {resolve,describe,unique,types,defaults}
})();
