/* engine.js — deterministic core for غزو الأمم 1.2
   كل اللعبة = state واحد قابل للتسلسل، وكل تغيير = أمر (command) يمر عبر reduce().
   نفس الـstate + نفس الأمر = نفس النتيجة دائمًا (كل العشوائية من state.rng). */
(function(root){
'use strict';

var DAY_SECONDS = 3;          // يوم لعبة = 3 ثواني حقيقية
var EPOCH = [2027,0,1];       // 1 يناير 2027

var MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

var UNITS = {
  inf: {name:'مشاة',   cost:{gold:120,food:40},         power:10, upkeep:{food:0.6}},
  arm: {name:'مدرعات', cost:{gold:260,iron:60},         power:26, upkeep:{oil:0.8}},
  air: {name:'طيران',  cost:{gold:420,oil:80},          power:44, upkeep:{oil:1.4}},
  nav: {name:'بحرية',  cost:{gold:380,iron:90},         power:34, upkeep:{oil:1.0}},
  ad:  {name:'دفاع جوي',cost:{gold:300,iron:70},        power:30, upkeep:{oil:0.7}}
};

var TECH = [
  {id:'n1', br:'nuke', name:'بحوث نووية',   cost:60,  req:[]},
  {id:'n2', br:'nuke', name:'تخصيب اليورانيوم', cost:110, req:['n1'], eff:{mil:0.05}},
  {id:'n3', br:'nuke', name:'أول اختبار',    cost:170, req:['n2']},
  {id:'n4', br:'nuke', name:'ترسانة نووية',  cost:240, req:['n3'], eff:{warheads:2}},
  {id:'n5', br:'nuke', name:'ردع شامل',      cost:320, req:['n4'], eff:{mil:0.12}},
  {id:'a1', br:'ai',   name:'مراكز حوسبة',   cost:55,  req:[], eff:{income:0.05}},
  {id:'a2', br:'ai',   name:'نماذج لغوية',   cost:100, req:['a1']},
  {id:'a3', br:'ai',   name:'أتمتة الصناعة', cost:160, req:['a2'], eff:{income:0.12}},
  {id:'a4', br:'ai',   name:'استخبارات آلية',cost:230, req:['a3'], eff:{attack:0.08}},
  {id:'a5', br:'ai',   name:'أسلحة ذاتية',   cost:310, req:['a4'], eff:{attack:0.15}},
  {id:'m1', br:'mis',  name:'صواريخ بالستية',cost:80,  req:[], eff:{attack:0.06}},
  {id:'m2', br:'mis',  name:'صواريخ فرط صوتية',cost:180, req:['m1'], eff:{attack:0.10}},
  {id:'s1', br:'sea',  name:'أسطول ساحلي',   cost:70,  req:[], eff:{navy:0.10}},
  {id:'s2', br:'sea',  name:'حاملات طائرات', cost:220, req:['s1'], eff:{navy:0.20}},
  {id:'t1', br:'arm',  name:'دروع حديثة',    cost:75,  req:[], eff:{armor:0.10}},
  {id:'t2', br:'arm',  name:'مدفعية دقيقة',  cost:170, req:['t1'], eff:{armor:0.18}}
];

function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
function rnd(state){ var f=mulberry32(state.rng); var v=f(); state.rng=(state.rng+0x9E3779B9)|0; return v; }
function rndf(state){ return mulberry32(state.rng)(); }

function clone(s){ return JSON.parse(JSON.stringify(s)); }
function round2(v){ return Math.round(v*100)/100; }

function dateOf(day){
  var d = new Date(Date.UTC(EPOCH[0],EPOCH[1],EPOCH[2]));
  d.setUTCDate(d.getUTCDate()+day);
  return {y:d.getUTCFullYear(), m:d.getUTCMonth(), d:d.getUTCDate(),
          text:d.getUTCDate()+' '+MONTHS[d.getUTCMonth()]+' '+d.getUTCFullYear()};
}

function newGame(world, opts){
  opts = opts || {};
  var sandbox = !!opts.sandbox;
  var st = {
    v:2, seed: opts.seed || 20270101, rng: opts.seed || 20270101,
    player: opts.player || 'EGY', ruler: opts.ruler || null, traits: opts.traits || {},
    day:0, daySeconds:DAY_SECONDS,
    res:{gold:sandbox?9999999:1240, oil:sandbox?9999999:860, iron:sandbox?9999999:940, food:sandbox?9999999:1380},
    army:{inf:sandbox?400:6, arm:sandbox?300:2, air:sandbox?300:1, nav:sandbox?300:1, ad:sandbox?300:1},
    owner:{}, tech:{}, research:{nuke:0, ai:0, mis:0, sea:0, arm:0},
    trade:[], log:[], wars:[], sandbox:sandbox, stats:{battles:0, wins:0, lost:0, captured:0},
    intel:{}, debuff:{}, tribute:[], vassal:{}, pacts:{}, ops:0
  };
  for(var iso in world.terr){ var o0=world.terr[iso].owner; st.owner[iso]=(o0==='p'?'n':o0); }
  st.owner[st.player] = 'p';
  if(sandbox){ TECH.forEach(function(t){ st.tech[t.id]=1; }); }
  var pname = (world.terr[st.player]||{}).name || st.player;
  log(st, 'بدأت الحملة في '+dateOf(0).text+' — القيادة في '+pname+'.');
  return st;
}

function log(st, text){
  st.log.unshift({day:st.day, text:text});
  if(st.log.length>120) st.log.length=120;
}

function ownedBy(st, who){
  var out=[]; for(var iso in st.owner) if(st.owner[iso]===who) out.push(iso); return out;
}
function ownedCount(st){ return ownedBy(st,'p').length; }

function techEff(st){
  var e={income:0, attack:0, mil:0, armor:0, navy:0, warheads:0};
  var tr=st.traits||{};
  for(var tk in tr) if(typeof tr[tk]==='number') e[tk]=(e[tk]||0)+tr[tk];
  for(var i=0;i<TECH.length;i++){
    var t=TECH[i]; if(st.tech[t.id] && t.eff){
      for(var k in t.eff) e[k]=(e[k]||0)+t.eff[k];
    }
  }
  return e;
}

/* إنتاج يوم واحد من كل الدول المملوكة + خطوط التجارة */
function income(st, world, stats){
  var inc={gold:0, oil:0, iron:0, food:0};
  var mine = ownedBy(st,'p');
  for(var i=0;i<mine.length;i++){
    var iso=mine[i], t=world.terr[iso], p=t.prod||{gold:0,oil:0,iron:0,food:0};
    inc.gold+=p.gold; inc.oil+=p.oil; inc.iron+=p.iron; inc.food+=p.food;
  }
  var e=techEff(st);
  var mult=1+(e.income||0);
  for(var k in inc) inc[k]=round2(inc[k]*mult);
  for(var j=0;j<st.trade.length;j++){
    var d=st.trade[j];
    if(d.from==='p'){ inc[d.give]=round2(inc[d.give]-d.amount); inc[d.take]=round2(inc[d.take]+d.rate); }
    else { inc[d.give]=round2(inc[d.give]+d.rate); inc[d.take]=round2(inc[d.take]-d.amount); }
  }
  return inc;
}

function upkeep(st){
  var u={gold:0,oil:0,iron:0,food:0};
  for(var k in st.army){
    var def=UNITS[k]; if(!def) continue;
    for(var r in def.upkeep) u[r]=round2(u[r]+def.upkeep[r]*st.army[k]);
  }
  return u;
}

/* قوة هجوم الجيش */
function armyPower(st){
  var p=0;
  for(var k in st.army){ var d=UNITS[k]; if(d) p+=d.power*st.army[k]; }
  var e=techEff(st);
  return Math.round(p*(1+(e.attack||0)));
}

/* حامية دولة */
function garrison(st, iso, world){
  var t=world.terr[iso]; if(!t) return 0;
  var fac=t.owner==='p'?'p':(t.owner==='n'?1:1.25);
  var own=st.owner[iso]||t.owner;
  var f=(own==='p')?1:(own==='n'?1:1.25);
  var d=(st.debuff||{})[iso];
  if(d&&d.gar) f*=(1-d.gar);
  return Math.round((t.pw||100)*f);
}

/* ---- الأوامر ---- */

function cmdTick(st, cmd, world, stats){
  var days = Math.max(0, Math.min(cmd.days||1, 4000));
  for(var i=0;i<days;i++){
    st.day++;
    var inc=income(st, world, stats), up=upkeep(st);
    for(var k in st.res){ st.res[k]=round2(Math.max(0, st.res[k]+inc[k]-(up[k]||0))); }
    // نقاط البحث: من البحث والتطوير وبراءات الاختراع في الدول المملوكة
    var rp=0, mine=ownedBy(st,'p');
    for(var j=0;j<mine.length;j++){
      var s=(stats&&stats[mine[j]])||null;
      if(s) rp += (s[5]||0)*2.2 + Math.log10((s[6]||0)+1)*0.35;
    }
    rp=Math.max(0.4, rp*0.5);
    st.research.nuke=round2(st.research.nuke+rp);
    st.research.ai=round2(st.research.ai+rp);
    st.research.mis=round2(st.research.mis+rp*0.8);
    st.research.sea=round2(st.research.sea+rp*0.8);
    st.research.arm=round2(st.research.arm+rp*0.8);
    // الجزية والولايات والعقوبات
    for(var vi in st.vassal){ st.res.gold=round2(st.res.gold+st.vassal[vi].rate); }
    for(var ti=st.tribute.length-1;ti>=0;ti--){ st.tribute[ti].left--; st.res.gold=round2(st.res.gold+st.tribute[ti].rate);
      if(st.tribute[ti].left<=0){ log(st,'انتهى عقد الجزية مع '+((world.terr[st.tribute[ti].iso]||{}).name||st.tribute[ti].iso)+'.'); st.tribute.splice(ti,1); } }
    for(var di in st.debuff){ st.debuff[di].left--; if(st.debuff[di].left<=0) delete st.debuff[di]; }
    // انتهاء عقود التجارة
    for(var t=st.trade.length-1;t>=0;t--){
      st.trade[t].left--;
      if(st.trade[t].left<=0){ log(st,'انتهى الخط التجاري مع '+st.trade[t].with+' بعد '+st.trade[t].days+' يوم.'); st.trade.splice(t,1); }
    }
  }
  return st;
}

function cmdUpgrade(st, cmd, world, stats){
  var d=UNITS[cmd.unit]; if(!d) return {error:'وحدة غير معروفة'};
  var n=cmd.count||1;
  var cost={};
  for(var r in d.cost){
    cost[r]=d.cost[r]*n;
    if(st.sandbox) continue;
    if((st.res[r]||0) < cost[r]) return {error:'موارد غير كافية: '+r};
  }
  if(!st.sandbox) for(var r2 in cost) st.res[r2]=round2(st.res[r2]-cost[r2]);
  st.army[cmd.unit]=(st.army[cmd.unit]||0)+n;
  log(st,'تم تجنيد '+n+' '+d.name+'.');
  return {ok:true};
}

function cmdAttack(st, cmd, world, stats){
  var to=cmd.to, from=cmd.from||'EGY';
  if(!world.terr[to]) return {error:'دولة غير معروفة'};
  if(st.owner[to]==='p') return {error:'هذه أرضك'};
  if(st.owner[from]!=='p') return {error:'لازم تهاجم من أرضك'};
  var units=cmd.units||{};
  var commit={}, total=0;
  for(var k in units){
    var n=Math.min(units[k]||0, st.army[k]||0);
    if(n>0){ commit[k]=n; total+=UNITS[k].power*n; }
  }
  if(total<=0) return {error:'اختر وحدات'};
  var e=techEff(st);
  var atk=Math.round(total*(1+(e.attack||0)));
  var def=garrison(st,to,world);
  var roll=0.88+rndf(st)*0.24;              // ±12%
  var ratio=(atk*roll)/Math.max(def,1);
  st.stats.battles++;
  var res={to:to, atk:atk, def:def, ratio:round2(ratio)};
  if(ratio>=1){
    var lossFrac=Math.min(0.55, 0.18+0.32*(def/Math.max(atk,1)));
    for(var k2 in commit){
      var lost=Math.round(commit[k2]*lossFrac);
      st.army[k2]=Math.max(0,st.army[k2]-lost);
      res['lost_'+k2]=lost;
    }
    st.owner[to]='p'; st.stats.wins++; st.stats.captured++;
    log(st,'انتصار! تم ضم '+world.terr[to].name+' ('+dateOf(st.day).text+').');
    res.win=true;
  } else {
    var lossFrac2=Math.min(0.7, 0.30+0.30*(atk/Math.max(def,1)));
    for(var k3 in commit){
      var lost2=Math.round(commit[k3]*lossFrac2);
      st.army[k3]=Math.max(0,st.army[k3]-lost2);
      res['lost_'+k3]=lost2;
    }
    st.stats.lost++;
    log(st,'هزيمة أمام '+world.terr[to].name+' — انسحاب بعد خسائر.');
    res.win=false;
  }
  res.lossFrac=res.win?round2(Math.min(0.55,0.18+0.32*(def/Math.max(atk,1)))):round2(Math.min(0.7,0.30+0.30*(atk/Math.max(def,1))));
  return res;
}

function cmdResearch(st, cmd){
  var t=null; for(var i=0;i<TECH.length;i++) if(TECH[i].id===cmd.node) t=TECH[i];
  if(!t) return {error:'بحث غير معروف'};
  if(st.tech[t.id]) return {error:'مكتمل بالفعل'};
  for(var j=0;j<t.req.length;j++) if(!st.tech[t.req[j]]) return {error:'يحتاج بحث سابق'};
  if((st.research[t.br]||0) < t.cost) return {error:'نقاط بحث غير كافية'};
  st.research[t.br]=round2(st.research[t.br]-t.cost);
  st.tech[t.id]=1;
  log(st,'اكتمل بحث: '+t.name+' ('+dateOf(st.day).text+').');
  return {ok:true};
}

function cmdTrade(st, cmd, world){
  var withIso=cmd.with;
  if(!world.terr[withIso]) return {error:'دولة غير معروفة'};
  var fee=Math.round((world.terr[withIso].pw||100)*0.45);
  if(st.res.gold<fee && !st.sandbox) return {error:'ذهب غير كافٍ لرسم العبور'};
  if(!st.sandbox) st.res.gold=round2(st.res.gold-fee);
  var deal={id:'t'+st.day+'_'+withIso, from:'p', with:withIso, give:cmd.give, take:cmd.take,
            amount:cmd.amount, rate:cmd.rate, days:cmd.days||10, left:cmd.days||10, fee:fee};
  st.trade.push(deal);
  log(st,'خط تجاري جديد مع '+world.terr[withIso].name+': تصدير '+cmd.give+' واستيراد '+cmd.take+'.');
  return {ok:true, deal:deal, fee:fee};
}


/* ---------- عمليات سرية ---------- */
var OPS={
  spy:{name:'تخسس',cost:120,base:0.72,desc:'كشف الحامية والاحتياطي الحقيقي قبل الهجوم'},
  sab:{name:'تخريب',cost:260,base:0.55,desc:'إضعاف حامية الدولة 25% لمدة 30 يومًا'},
  coup:{name:'انقلاب',cost:900,base:0.34,desc:'حاكم موالٍ لك — تدفع جزية يومية ولا تحتاج حامية'},
  trib:{name:'مطالبة بالجزية',cost:0,base:0.5,desc:'دفعة ذهب يومية لمدة 40 يومًا'},
  siege:{name:'حصار اقتصادي',cost:320,base:0.6,desc:'خصم 30% من إنتاج الدولة لمدة 40 يومًا'},
  pact:{name:'تحالف دفاعي',cost:400,base:0.65,desc:'+15% دفاع عند الهجوم عليك من جيرانها'}
};
function opOdds(st, iso, kind, world){
  var t=world.terr[iso]||{}, pw=t.pw||100;
  var mine=0; var mineArr=ownedBy(st,'p');
  for(var i=0;i<mineArr.length;i++) mine+=(world.terr[mineArr[i]].pw||0);
  var ratio=mine/Math.max(pw,1);
  var e=techEff(st);
  var base=OPS[kind].base;
  var techBonus=(e.attack||0)*0.3;
  var odds=base*(0.55+0.45*Math.min(2,ratio/3))+techBonus;
  if(st.intel[iso]) odds+=0.08;
  return Math.max(0.05, Math.min(0.93, Math.round(odds*100)/100));
}
function cmdOp(st, cmd, world, stats){
  var iso=cmd.to, kind=cmd.kind, op=OPS[kind];
  if(!op) return {error:'عملية غير معروفة'};
  if(!world.terr[iso]) return {error:'دولة غير معروفة'};
  if(st.owner[iso]==='p') return {error:'هذه أرضك'};
  var cost=op.cost;
  if(!st.sandbox && st.res.gold<cost) return {error:'ذهب غير كافٍ'};
  if(!st.sandbox) st.res.gold=round2(st.res.gold-cost);
  st.ops=(st.ops||0)+1;
  var odds=opOdds(st,iso,kind,world);
  var roll=rndf(st);
  var success=roll<odds;
  var res={kind:kind,name:op.name,to:iso,odds:odds,roll:round2(roll),cost:cost,win:success};
  var nm=world.terr[iso].name;
  if(kind==='spy'){
    if(success){
      var army=Math.round((world.terr[iso].pw||100)*1.4);
      st.intel[iso]={garrison:garrison(st,iso,world),reserve:army,tech:Math.max(1,Math.round(((stats&&stats[iso]&&stats[iso][5])||0)*2.2)),day:st.day};
      log(st,'نجح التخسس على '+nm+' — الحامية '+st.intel[iso].garrison+' والاحتياطي '+army+'.');
      res.intel=st.intel[iso];
    } else log(st,'فشل التخسس على '+nm+' — انكشف أحد عملائك.');
  } else if(kind==='sab'){
    if(success){
      st.debuff[iso]={gar:0.25,prod:0.15,left:30};
      log(st,'نجح التخريب في '+nm+' — حاميتهم أضعف 25% لثلاثين يومًا.');
    } else log(st,'فشل التخريب في '+nm+'.');
  } else if(kind==='coup'){
    if(success){
      st.vassal[iso]={rate:Math.max(3,Math.round((world.terr[iso].pw||100)*0.06)),day:st.day};
      log(st,'نجح الانقلاب في '+nm+' — حاكم موالٍ لك ويدفع جزية يومية.');
      res.vassal=true;
    } else log(st,'فشل الانقلاب في '+nm+' — الحاكم أحكم قبضته.');
  } else if(kind==='trib'){
    if(success){
      var rate=Math.max(4,Math.round((world.terr[iso].pw||100)*0.08));
      st.tribute.push({iso:iso,rate:rate,left:40});
      log(st,'استجاب '+nm+' لمطلب الجزية — '+rate+' ذهب يوميًا لأربعين يومًا.');
      res.rate=rate;
    } else log(st,nm+' رفض مطلب الجزية.');
  } else if(kind==='siege'){
    if(success){
      st.debuff[iso]={gar:0.1,prod:0.30,left:40,siege:true};
      log(st,'حصار اقتصادي على '+nm+' — إنتاجهم أقل 30% لأربعين يومًا.');
    } else log(st,'فشل الحصار على '+nm+'.');
  } else if(kind==='pact'){
    if(success){
      st.pacts[iso]={day:st.day};
      log(st,'تحالف دفاعي مع '+nm+'.');
    } else log(st,nm+' رفض التحالف الدفاعي.');
  }
  return res;
}

function reduce(state, cmd, world, stats){
  var st=clone(state);
  var out={state:st};
  switch(cmd.t){
    case 'tick': out.state=cmdTick(st,cmd,world,stats); break;
    case 'upgrade': out.result=cmdUpgrade(st,cmd,world,stats); break;
    case 'attack': out.result=cmdAttack(st,cmd,world,stats); break;
    case 'research': out.result=cmdResearch(st,cmd); break;
    case 'trade': out.result=cmdTrade(st,cmd,world); break;
    case 'op': out.result=cmdOp(st,cmd,world,stats); break;
    default: out.result={error:'أمر غير معروف'};
  }
  return out;
}

var API={OPS:OPS,opOdds:opOdds,DAY_SECONDS:DAY_SECONDS, EPOCH:EPOCH, UNITS:UNITS, TECH:TECH, MONTHS:MONTHS,
  newGame:newGame, reduce:reduce, income:income, upkeep:upkeep, armyPower:armyPower,
  garrison:garrison, dateOf:dateOf, ownedBy:ownedBy, ownedCount:ownedCount, techEff:techEff, log:log};
if(typeof module!=='undefined'&&module.exports) module.exports=API;
root.WCG_ENGINE=API;
})(typeof window!=='undefined'?window:globalThis);
