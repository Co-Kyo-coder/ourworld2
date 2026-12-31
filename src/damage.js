// Combat and item inspection share the same calculations. Only describe()
// builds display strings, so combat can resolve a hit without constructing UI.
window.WeaponDamage=(()=>{
  'use strict';
  const {round}=Math;
  const magic={
    pulse:{cost:8,damage:22,delay:.48,speed:12,color:'#9c8aff'},
    fireball:{cost:14,damage:42,splash:26,delay:.68,speed:9,color:'#ff762e'},
    frost:{cost:18,damage:28,delay:.78,speed:13,color:'#52dfff'},
    gust:{cost:16,damage:13,delay:.78,speed:13,range:6,blades:3,spread:.22,color:'#74f0df'},
    lightning:{cost:24,damage:34,delay:.95,speed:19,color:'#b28aff'},
    slime:{cost:32,delay:.9,life:20,interval:1.25,damage:23,speed:9,color:'#a4ef61'},
    haste:{cost:22,delay:.5,duration:8,multiplier:1.5,color:'#65ecff'},
    wisp:{cost:28,delay:.8,life:12,interval:1.2,damage:16,speed:10,color:'#53ffc7'},
    sentinel:{cost:40,delay:1,life:18,interval:1.45,damage:30,speed:15,color:'#ffcf52'},
    mend:{cost:25,heal:35,delay:1.2,color:'#62ff9f'},
    refresh:{cost:18,energy:30,delay:1.2,color:'#d6ed63'},
    barrier:{cost:32,shield:40,delay:1.5,color:'#7bcfff'}
  };
  // A weapon's quality is already included in its base damage. Equipment
  // modifiers apply to the resulting hit, including the ammunition bonus.
  const wears=(pack,id)=>!!pack&&World.hasAccessory(pack,id);
  const factor=(pack,stat)=>pack?1+World.bonus(pack,stat)/100:1;
  const spellCost=(k,pack)=>wears(pack,'luxPendant')?magic[k].cost*4/5:magic[k].cost;
  const starter={get damage(){return World.swordDamage},reach:1.66,delay:.48},punch={damage:12,reach:1.08,delay:.3};
  const attackSpec=k=>k==='sword'?starter:k==='unarmed'?punch:k==='poisonPotion'?World.poison:World.armory[k];
  const typeOf=kind=>kind==='poisonPotion'?World.poison.type:magic[kind]||kind==='frostPupil'||kind==='burn'?'spell':'physical';
  const physicalBonus=(pack,mode,profile)=>World.bonus(pack,'physical')+World.bonus(pack,mode)+World.foodBonus(profile).damage;
  function melee(k,quality,pack,move,profile){
    const base=World.scaledDamage(attackSpec(k).damage,quality);
    return World.scaledDamage(base*(move.power??1),physicalBonus(pack,'melee',profile))
  }
  function anchor(k,quality,pack,profile){
    const thrown=World.scaledDamage(World.scaledDamage(attackSpec(k).damage,quality),physicalBonus(pack,'melee',profile));
    return {thrown,spin:round(thrown*World.attacks[k].spinThrow.power)}
  }
  const spellDamage=(n,quality,pack,profile)=>World.scaledDamage(World.scaledDamage(n,quality),World.bonus(pack,'magic')+World.foodBonus(profile).damage);
  function burnTotal(quality,pack,profile){
    const {burnDamage,burnSeconds}=World.armory.torch;
    return spellDamage(burnDamage*burnSeconds,quality,pack,profile)
  }
  const healing=pack=>World.scaledDamage(magic.mend.heal,World.bonus(pack,'healing'));
  const poolDamage=pack=>World.scaledDamage(World.poison.poolDamage,World.bonus(pack,'alchemy'));
  const toxicArrow=k=>k==='poisonStoneArrow'||k==='poisonIronArrow';
  const coatedArrows=(pack,k)=>pack?.items?.reduce((n,i)=>n+(i.k===k&&i.coating?i.n:0),0)||0;
  const tasselBonus=.05,tasselCap=5,lensDelay=3,armorBonus=.6,drawBonus=.8;
  // Choose the stronger value for each individual ability. A component
  // takes priority only where its standalone effect is stronger.
  const ability=(pack,id,full,reduced)=>World.wearing(pack,id)?full:wears(pack,id)?reduced:0;
  const poisonBonus=(pack,k)=>World.isKnife(k)&&wears(pack,'lethalBelt')?0.4:World.wearing(pack,'sampleVial')?0.2:0;
  function poisonTotal(pack,k){
    const dose=World.scaledDamage(World.poison.damage*World.poison.seconds,World.bonus(pack,'alchemy'));
    return round(dose*(1+poisonBonus(pack,k)))
  }
  const castWard=pack=>ability(pack,'tideEarring',6,4);
  const meleeHaste=(pack,trailTime)=>trailTime>0&&wears(pack,'trailBracer')?0.25:World.wearing(pack,'loggersBracer')?0.15:0;
  const drawTime=(charge,pack)=>charge.seconds*(1-ability(pack,'coastGuardTab',.4,.35));
  const ammoFor=(k,stock)=>{
    const ammo=World.armory[k]?.ammo;
    return World.throwable(k)?k:World.ammoOrder[ammo]?.find(id=>stock(id)>0)??ammo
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
  function ranged(k,quality,pack,boosted=false,profile){
    const spec=attackSpec(k),knife=World.isKnife(k);
    const side=knife?ability(pack,'knifeStrap',.6,.5):0;
    const quick=knife?ability(pack,'knifeBadge',.25,.2):0;
    const toxin=knife&&!spec.poison?ability(pack,'toxinBelt',.3,.25):0;
    const boost=!boosted?0:spec.branch==='弓弩'?drawBonus:ability(pack,'beaconLens',1,.9);
    const bonus=physicalBonus(pack,'ranged',profile);
    return {base:World.scaledDamage(spec.damage,quality),bonus,boost,knife,toxin,side,quick,
      pellets:spec.pellets+(side?2:0),spread:side&&!spec.spread ? .18 : spec.spread,
      delay:spec.delay/(1+quick)}
  }
  function projectile(stats,ammo,side=false){
    const hit=stats.base+(World.arrows[ammo]??World.roundBonus[ammo]??0);
    const main=World.scaledDamage(hit*(1+stats.boost),stats.bonus);
    return side?round(main*stats.side):main
  }
  const arrowSplash=stats=>World.scaledDamage(World.fieldGoods.blastArrow.splash*(1+stats.boost),stats.bonus);
  const signed=n=>(n>0?'+':'')+n;
  // These are pre-mitigation values for one specific copy. Target-dependent
  // modifiers stay separate until the hit lands.
  function describe(k,{profile={},pack,copy,loot}={}){
    const isArrow=World.arrowOrder.includes(k);
    if(!isArrow&&!World.isCombatTool(k))return null;
    const lines=[],bonuses=[],conditions=[],quality=Inventory.damageBonus(copy);
    const stock=id=>(profile.bag?.[id]||0)+(loot?.[id]||0);
    const line=(type,label,value)=>lines.push({type,label,value:String(value)});
    const stat=id=>{
      const n=World.bonus(pack,id);
      if(n)bonuses.push(World.affixes[id].name+' '+signed(n)+'%')
    };
    function periodic(type,label,total,seconds){
      const low=Math.floor(total/seconds),high=Math.ceil(total/seconds);
      const tick=low===high?low:low+'～'+high;
      line(type,label,total+' 点 · '+seconds+' 秒，每秒 '+tick+' 点')
    }
    function poison(chance){
      periodic(World.poison.type,'毒伤害（炼金）',poisonTotal(pack,k),World.poison.seconds);
      stat('alchemy');
      if(chance)conditions.push('每把飞刀有 '+chance*100+'% 概率使目标中毒');
      if(poisonBonus(pack,k))bonuses.push('毒伤已计入中毒增伤 +'+poisonBonus(pack,k)*100+'%')
    }
    let action='',damaging=true;
    if(k==='poisonPotion'){
      const {poolSeconds,radius,range,delay}=World.poison;
      line(World.poison.type,'毒水滩（炼金）','每秒 '+poolDamage(pack)+' 点 · 持续 '+poolSeconds+' 秒');
      stat('alchemy');
      action='射程 '+range+' 格 · 毒水滩半径 '+radius+' 格 · 投掷间隔 '+delay+' 秒';
      return {lines,bonuses,conditions,action}
    }
    if(World.recoverable(k)){
      const chance=World.breakChance(k,Inventory.rank(k,copy));
      conditions.push('命中敌人或墙壁时有 '+round(chance*100)+'% 概率损坏')
    }
    if(isArrow){
      line('physical','箭矢物理伤害','+'+World.arrows[k]);
      if(copy?.coating||toxicArrow(k))poison(false);
      return {lines,bonuses,conditions,action}
    }
    const spec=attackSpec(k),moves=World.attacks[k];
    if(World.casters.includes(k)){
      const id=(copy?World.itemSpell(profile,copy):World.spellFor(profile,k))||'pulse',spell=magic[id];
      if(!spell)return null;
      const ready=World.knows(profile,k)&&World.canCast(profile,id);
      action=World.db[id]+' · '+spellCost(id,pack)+' 魔力 · 基础间隔 '+spell.delay+' 秒';
      if(!ready)conditions.push('尚未学习，无法施法');
      damaging=!!spell.damage;
      const ward=castWard(pack);
      if(ward)bonuses.push('每次施法获得 '+ward+' 点护盾，上限为生命上限的 30%');
      const power=n=>spellDamage(n,quality,pack,profile);
      if(spell.damage){
        line('spell',spell.life?'召唤物法术伤害':'法术伤害',power(spell.damage)+(spell.life?' / 次':spell.blades?' × '+spell.blades:''));
        if(spell.blades)action+=' · 扇形射程 '+spell.range+' 格，近身可多道命中';
        if(spell.splash)line('spell','溅射法术伤害',power(spell.splash)+' · 仅波及周围敌人');
        if(spell.life)action+=' · 持续 '+spell.life+' 秒';
        if(id==='lightning')action+=' · 最多 3 个目标';
        stat('magic')
      }else if(id==='mend'){
        line('support','恢复生命',healing(pack));stat('healing')
      }else if(id==='barrier')line('support','护盾',spell.shield);
      else if(id==='refresh')line('support','恢复体力',spell.energy);
      else line('support','移动速度','+'+round((spell.multiplier-1)*100)+'% · '+spell.duration+' 秒')
    }else if(moves.mode==='melee'){
      action=AttackAnimations.describe(moves);
      if(moves.spinThrow){
        const {spin,thrown}=anchor(k,quality,pack,profile),{drain,range}=moves.spinThrow;
        line('physical','旋转物理伤害',spin+' / 圈');
        line('physical','投掷物理伤害',thrown);
        action='按住旋转，每秒消耗 '+drain+' 体力。松手掷出 '+range+' 格，靠近落点按 F 捡回。'
      }else{
        const hits=moves.steps.map(move=>melee(k,quality,pack,move,profile));
        const combo=hits.some(n=>n!==hits[0]);
        line('physical',combo?'连段物理伤害':'物理伤害',combo?hits.join(' / '):hits[0]);
        if(!combo)action+=' · 基础间隔 '+spec.delay+' 秒'
      }
      stat('physical');stat('melee');
      if(k==='torch'){
        periodic(typeOf('burn'),'燃烧伤害（魔法）',burnTotal(quality,pack,profile),spec.burnSeconds);
        stat('magic');
        conditions.push('再次命中会刷新燃烧时间，伤害不叠加')
      }
      if(copy?.coating)poison(false);
      if(k!=='unarmed'){
        if(meleeHaste(pack,0))bonuses.push('近战攻速 +15%');
        if(wears(pack,'trailBracer'))conditions.push('翻滚后 3 秒内近战攻速加成为 25%');
      }
      if(wears(pack,'slowWatch'))conditions.push('1 秒后残影在原地重复攻击，造成 35% 伤害');
      if(wears(pack,'captainTassel'))conditions.push('剑穗每层 +'+tasselBonus*100+'%，最多 '+tasselCap+' 层'+(moves.spinThrow?'（仅旋转）':''))
    }else{
      const shot=ranged(k,quality,pack,false,profile),bow=spec.branch==='弓弩';
      const arrows=bow?arrowsFor(shot.pellets,stock):[];
      const ready=bow&&arrows.length===shot.pellets;
      const ammo=ammoFor(k,stock);
      action=spec.action+' · 基础间隔 '+Number(shot.delay.toFixed(3))+' 秒';
      if(moves.charge)action+=' · 蓄力 '+Number(drawTime(moves.charge,pack).toFixed(3))+' 秒';
      stat('physical');stat('ranged');
      if(shot.side)bonuses.push('额外飞刀 +2 把，每把造成主刀 '+shot.side*100+'% 的直击伤害');
      if(shot.quick)bonuses.push('投掷频率 +'+shot.quick*100+'%');
      if(bow&&wears(pack,'hunterRing'))conditions.push('满蓄后远程伤害 +'+drawBonus*100+'%');
      if(spec.kick&&wears(pack,'patrolSling'))bonuses.push('无后退和连射瞄准偏移');
      let poisoned=false;
      if(ready){
        const groups=new Map();
        for(const arrow of arrows)groups.set(arrow,(groups.get(arrow)||0)+1);
        for(const [arrow,n] of groups){
          const coated=Math.min(n,coatedArrows(pack,arrow));
          if(coated||toxicArrow(arrow))poisoned=true;
          const label=World.db[arrow]+(coated?'（附毒'+(coated<n?' '+coated+' 支':'')+'）':'');
          line('physical',label+' · 物理伤害',projectile(shot,arrow)+(n>1?' × '+n:''));
          if(arrow==='blastArrow')line('physical','溅射物理伤害',arrowSplash(shot)+' / 支')
        }
      }else{
        line('physical',shot.side?'主刀物理伤害':'物理伤害',projectile(shot,ammo)+(!shot.side&&shot.pellets>1?' × '+shot.pellets:''));
        if(shot.side)line('physical','侧刀物理伤害',projectile(shot,ammo,true)+' × 2');
        if(bow)conditions.push('需 '+shot.pellets+' 支箭，当前未计箭矢加成');
        if(World.roundBonus[ammo])bonuses.push(World.db[ammo]+' '+(shot.pellets>1?'每颗弹丸':'每发')+' +'+World.roundBonus[ammo]);
        if(ammo==='armorRound')conditions.push('穿甲弹对重甲目标 +'+armorBonus*100+'%');
        if(spec.kick&&wears(pack,'beaconLens')){
          const first=ranged(k,quality,pack,true,profile);
          conditions.push('停火 '+lensDelay+' 秒后，首发伤害 '+projectile(first,ammo)+(shot.pellets>1?' × '+shot.pellets:'')+'（+'+first.boost*100+'%）')
        }
      }
      if(copy?.coating||spec.poison||shot.toxin||poisoned)poison(copy?.coating?0:shot.toxin)
    }
    const food=World.foodBonus(profile).damage;
    if(food&&lines.some(l=>l.type==='spell'||l.type==='physical'))bonuses.push('料理攻击力 +'+food+'%');
    if(damaging&&poisonBonus(pack,k))conditions.push('对已中毒目标的伤害 +'+poisonBonus(pack,k)*100+'%');
    return {lines,bonuses,conditions,action}
  }
  return {magic,spellCost,wears,factor,attackSpec,typeOf,melee,anchor,spellDamage,healing,burnTotal,poisonTotal,poolDamage,
    toxicArrow,coatedArrows,poisonBonus,tasselBonus,tasselCap,lensDelay,armorBonus,castWard,meleeHaste,drawTime,
    ammoFor,arrowsFor,ranged,projectile,arrowSplash,describe}
})();
