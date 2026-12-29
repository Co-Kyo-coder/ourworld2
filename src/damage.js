// Combat and item inspection share the same calculations. Only describe()
// builds display strings, so combat can resolve a hit without constructing UI.
window.WeaponDamage=(()=>{
  'use strict';
  const {round}=Math;
  const magic={
    pulse:{cost:8,damage:22,delay:.48,speed:12,color:'#9c8aff'},
    fireball:{cost:14,damage:42,splash:26,delay:.68,speed:9,color:'#ff762e'},
    frost:{cost:18,damage:28,delay:.78,speed:13,color:'#52dfff'},
    lightning:{cost:24,damage:34,delay:.95,speed:19,color:'#b28aff'},
    slime:{cost:32,delay:.9,life:20,interval:1.25,damage:23,speed:9,color:'#a4ef61'},
    haste:{cost:22,delay:.5,duration:8,multiplier:1.5,color:'#65ecff'},
    wisp:{cost:28,delay:.8,life:12,interval:1.2,damage:16,speed:10,color:'#53ffc7'},
    sentinel:{cost:40,delay:1,life:18,interval:1.45,damage:30,speed:15,color:'#ffcf52'},
    mend:{cost:25,heal:35,delay:1.2,color:'#62ff9f'},
    barrier:{cost:32,shield:40,delay:1.5,color:'#7bcfff'}
  };
  // A weapon's quality is already included in its base damage. Equipment
  // modifiers apply to the resulting hit, including the ammunition bonus.
  const wears=(pack,id)=>!!pack&&World.hasAccessory(pack,id);
  const factor=(pack,stat)=>pack?1+World.bonus(pack,stat)/100:1;
  const spellCost=(k,pack)=>wears(pack,'luxPendant')?magic[k].cost*4/5:magic[k].cost;
  const starter={get damage(){return World.swordDamage},reach:1.66,delay:.48},punch={damage:12,reach:1.08,delay:.3};
  const attackSpec=k=>k==='sword'?starter:k==='unarmed'?punch:World.armory[k];
  const typeOf=kind=>magic[kind]?'spell':'physical';
  const strength=profile=>World.knows(profile,'strength')?5:0;
  const physicalBonus=(pack,mode,profile)=>World.bonus(pack,'physical')+World.bonus(pack,mode)+World.foodBonus(profile).damage;
  function melee(k,quality,pack,training,move,profile){
    const base=World.scaledDamage(attackSpec(k).damage,quality)+(k==='sword'?training||0:0);
    return World.scaledDamage(base*(move.power??1),physicalBonus(pack,'melee',profile))
  }
  function anchor(k,quality,pack,profile){
    const thrown=World.scaledDamage(World.scaledDamage(attackSpec(k).damage,quality),physicalBonus(pack,'melee',profile));
    return {thrown,spin:round(thrown*World.attacks[k].spinThrow.power)}
  }
  const spellDamage=(n,quality,pack,profile)=>World.scaledDamage(World.scaledDamage(n,quality),World.bonus(pack,'magic')+World.foodBonus(profile).damage);
  const healing=pack=>World.scaledDamage(magic.mend.heal,World.bonus(pack,'healing'));
  const poisonTotal=pack=>World.scaledDamage(World.poison.damage*World.poison.seconds,World.bonus(pack,'alchemy'));
  const toxicArrow=k=>k==='poisonStoneArrow'||k==='poisonIronArrow';
  const poisonChance=.1,poisonBonus=.2,tasselBonus=.05,tasselCap=5;
  const lensBonus=.35,lensDelay=1.5,armorBonus=.6,throughPower=.7;
  const vulnerable=(pack,k)=>wears(pack,'sampleVial')||World.isKnife(k)&&wears(pack,'lethalBelt');
  const ammoFor=(k,stock)=>{
    const ammo=World.armory[k]?.ammo;
    return World.isKnife(k)?k:ammo==='ammo'&&stock('armorRound')?'armorRound':ammo
  };
  function arrowsFor(count,stock){
    const arrows=[];
    for(const k of World.arrowOrder){
      const n=Math.min(count-arrows.length,stock(k));
      for(let j=0;j<n;j++)arrows.push(k);
      if(arrows.length===count)break
    }
    return arrows
  }
  // A shared shot profile applies the ammunition bonus before equipment
  // modifiers. Extra knives cost no more ammo and roll poison separately.
  function ranged(k,quality,pack,rested=false,profile){
    const spec=attackSpec(k),knife=World.isKnife(k),master=knife&&wears(pack,'knifeMaster');
    const extra=master||knife&&wears(pack,'knifeStrap');
    const quick=master||knife&&wears(pack,'knifeBadge');
    const toxin=knife&&!spec.poison&&(wears(pack,'toxinBelt')||wears(pack,'lethalBelt'));
    const bonus=physicalBonus(pack,'ranged',profile);
    return {base:World.scaledDamage(spec.damage,quality),bonus,rested,knife,toxin,extra,quick,
      pellets:spec.pellets+(extra?2:0),spread:extra&&!spec.spread ? .18 : spec.spread,
      delay:quick?spec.delay/1.25:spec.delay}
  }
  function projectile(stats,arrow){
    const hit=stats.base+(arrow?World.arrows[arrow]:0);
    return World.scaledDamage(stats.rested?hit*(1+lensBonus):hit,stats.bonus)
  }
  const arrowSplash=stats=>World.scaledDamage(World.fieldGoods.blastArrow.splash,stats.bonus);
  const signed=n=>(n>0?'+':'')+n;
  // These are pre-mitigation values for one specific copy. Target-dependent
  // modifiers stay separate until the hit lands.
  function describe(k,{profile={},pack,copy,loot}={}){
    const isArrow=toxicArrow(k);
    if(!isArrow&&!World.isCombatTool(k))return null;
    const lines=[],bonuses=[],conditions=[],quality=Inventory.damageBonus(copy);
    const stock=id=>(profile.bag?.[id]||0)+(loot?.[id]||0);
    const line=(type,label,value)=>lines.push({type,label,value:String(value)});
    const stat=id=>{
      const n=World.bonus(pack,id);
      if(n)bonuses.push(World.affixes[id].name+' '+signed(n)+'%')
    };
    function poison(chance){
      const total=poisonTotal(pack),seconds=World.poison.seconds;
      const low=Math.floor(total/seconds),high=Math.ceil(total/seconds);
      const tick=low===high?low:low+'～'+high;
      line(World.poison.type,'毒伤害（炼金）',total+' 点 · '+seconds+' 秒，每秒 '+tick+' 点');
      stat('alchemy');
      if(chance)conditions.push('每把飞刀有 '+poisonChance*100+'% 概率使目标中毒')
    }
    let action='',direct=true;
    if(isArrow){
      poison(false);
      return {lines,bonuses,conditions,action}
    }
    const spec=attackSpec(k),moves=World.attacks[k];
    if(World.casters.includes(k)){
      const id=World.spellFor(profile,k)||'pulse',spell=magic[id];
      if(!spell)return null;
      const ready=World.knows(profile,k)&&World.canCast(profile,id);
      action=World.db[id]+' · '+spellCost(id,pack)+' 魔力 · 基础间隔 '+spell.delay+' 秒';
      if(!ready)conditions.push('尚未学习，无法施法');
      direct=!!spell.damage&&!spell.life;
      const power=n=>spellDamage(n,quality,pack,profile);
      if(spell.damage){
        line('spell',spell.life?'召唤物法术伤害':'法术伤害',power(spell.damage)+(spell.life?' / 次':''));
        if(spell.splash)line('spell','溅射法术伤害',power(spell.splash)+' · 仅波及周围敌人');
        if(spell.life)action+=' · 持续 '+spell.life+' 秒';
        if(id==='lightning')action+=' · 最多 3 个目标';
        stat('magic')
      }else if(id==='mend'){
        line('support','恢复生命',healing(pack));stat('healing')
      }else if(id==='barrier')line('support','护盾',spell.shield);
      else line('support','移动速度','+'+round((spell.multiplier-1)*100)+'% · '+spell.duration+' 秒')
    }else if(moves.mode==='melee'){
      const training=k==='sword'?strength(profile):0;
      action=AttackAnimations.describe(moves);
      if(moves.spinThrow){
        const {spin,thrown}=anchor(k,quality,pack,profile),{drain,range}=moves.spinThrow;
        line('physical','旋转物理伤害',spin+' / 圈');
        line('physical','投掷物理伤害',thrown);
        action='按住旋转，每秒消耗 '+drain+' 体力。松手掷出 '+range+' 格，靠近落点按 F 捡回。'
      }else{
        const hits=moves.steps.map(move=>melee(k,quality,pack,training,move,profile));
        const combo=hits.some(n=>n!==hits[0]);
        line('physical',combo?'连段物理伤害':'物理伤害',combo?hits.join(' / '):hits[0]);
        if(!combo)action+=' · 基础间隔 '+spec.delay+' 秒'
      }
      if(training)bonuses.push('臂力 +'+training);
      stat('physical');stat('melee');
      if(wears(pack,'captainTassel'))conditions.push('剑穗每层 +'+tasselBonus*100+'%，最多 '+tasselCap+' 层'+(moves.spinThrow?'（仅旋转）':''))
    }else{
      const shot=ranged(k,quality,pack,false,profile),bow=spec.branch==='弓弩';
      const arrows=bow?arrowsFor(shot.pellets,stock):[];
      const ready=bow&&arrows.length===shot.pellets;
      const ammo=ammoFor(k,stock);
      action=spec.action+' · 基础间隔 '+Number(shot.delay.toFixed(3))+' 秒';
      if(moves.charge)action+=' · 蓄力 '+moves.charge.seconds+' 秒';
      stat('physical');stat('ranged');
      if(shot.extra)bonuses.push('额外飞刀 +2 把');
      if(shot.quick)bonuses.push('投掷频率 +25%');
      if(ready){
        const groups=new Map();
        for(const arrow of arrows)groups.set(arrow,(groups.get(arrow)||0)+1);
        for(const [arrow,n] of groups){
          line('physical',World.db[arrow]+' · 物理伤害',projectile(shot,arrow)+(n>1?' × '+n:''));
          if(arrow==='blastArrow')line('physical','溅射物理伤害',arrowSplash(shot)+' / 支')
        }
        if(wears(pack,'hunterRing'))conditions.push('满蓄后 0.3 秒内发射，穿透后伤害为 '+throughPower*100+'%')
      }else{
        line('physical','物理伤害',projectile(shot)+(shot.pellets>1?' × '+shot.pellets:''));
        if(bow)conditions.push('需 '+shot.pellets+' 支箭，当前未计箭矢加成');
        if(ammo==='armorRound')conditions.push('穿甲弹对重甲目标 +'+armorBonus*100+'%');
        if(spec.kick&&wears(pack,'beaconLens'))conditions.push('单片镜停火 '+lensDelay+' 秒后，首发伤害 '+projectile(ranged(k,quality,pack,true,profile))+(shot.pellets>1?' × '+shot.pellets:'')+'（+'+lensBonus*100+'%）')
      }
      if(spec.poison||shot.toxin||ready&&arrows.some(toxicArrow))poison(shot.toxin)
    }
    const food=World.foodBonus(profile).damage;
    if(food&&lines.some(l=>l.type==='spell'||l.type==='physical'))bonuses.push('料理攻击力 +'+food+'%');
    if(direct&&vulnerable(pack,k))conditions.push('对已中毒目标的直接伤害 +'+poisonBonus*100+'%');
    return {lines,bonuses,conditions,action}
  }
  return {magic,spellCost,wears,factor,attackSpec,typeOf,strength,melee,anchor,spellDamage,healing,poisonTotal,
    toxicArrow,poisonChance,poisonBonus,tasselBonus,tasselCap,lensBonus,lensDelay,armorBonus,throughPower,
    vulnerable,ammoFor,arrowsFor,ranged,projectile,arrowSplash,describe}
})();
