(function(){
'use strict';
var D=window.WCG_DATA,S=window.WCG_STATS,I2=window.WCG_ISO2,E=window.WCG_ENGINE;
var world={terr:D.terr,W:D.W,H:D.H};
var NS='http://www.w3.org/2000/svg';
var COL={p:'#e0b64f',f1:'#4177ad',f2:'#ad4038',f3:'#468254',f4:'#71579c',n:'#4f6274'};
var LIT={p:'#f6dc9a',f1:'#6ba0d0',f2:'#d2716a',f3:'#6fae7d',f4:'#9c85c6',n:'#7b8ea1'};
var FAC={p:'إمبراطوريتك',f1:'التحالف الأطلسي',f2:'الاتحاد الشرقي',f3:'حلف الجنوب',f4:'تحالف الشمال',n:'دول محايدة'};
var TRAITS={
  war:{id:'war',name:'قائد عسكري',desc:'+12% قوة الهجوم',eff:{attack:0.12}},
  tech:{id:'tech',name:'تكنوقراطي',desc:'+10% إنتاج و +10% أبحاث',eff:{income:0.10}},
  econ:{id:'econ',name:'رجل اقتصاد',desc:'+15% إنتاج',eff:{income:0.15}},
  diplo:{id:'diplo',name:'دبلوماسي',desc:'+5% إنتاج و +5% هجوم',eff:{income:0.05,attack:0.05}}
};
var SAVE_KEY='ghazw2_save';
window.WCG_FALLBACK='img/ld/arab-1.jpg';
var state=null, view='map', sel=null, mode='play';
var scale=1,tx=0,ty=0,acc=0,timer=null,labelsG=null,pinG=null,svgPaths={};
var $=function(id){return document.getElementById(id);};

function num(v){return Math.round(v).toLocaleString('en-US');}
function money(v){var u=[[1e12,'تريليون'],[1e9,'مليار'],[1e6,'مليون']];
  for(var i=0;i<u.length;i++) if(v>=u[i][0]) return (v/u[i][0]).toFixed(v/u[i][0]>=100?0:1)+' '+u[i][1];
  return num(v);}
function flag(iso,cls){var t=D.terr[iso]||{}; if(t.fl) return '<img class="'+(cls||'flg')+'" src="flags/'+t.fl+'.png" alt="">';
  return '<em class="cc">'+iso.slice(0,2)+'</em>';}
function hash(s,salt){var h=2166136261; s=s+(salt||''); for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);} return (h>>>0);}
function dateText(day){return E.dateOf(day).text;}

/* ---------- rulers ---------- */
var NAMES={
  arab:{m:['محمد','خالد','سعود','طارق','يوسف','عمر','فيصل','سالم','راشد','ماجد','عبدالله','حمد'],
        f:['نورة','لطيفة','مريم','سارة','هند','أمل','ريم','دانة'],
        fam:['الحربي','العتيبي','القحطاني','المنصوري','الفهد','الدوسري','الشمري','الزهراني','العنزي','الغامدي','السبيعي','المطيري'],
        title:['الملك','الرئيس','الأمير','رئيس الوزراء']},
  afr:{m:['كوامي','تشيدي','أوبي','سامسون','موسى','كابيلو','ثابو','إيميكا'],
       f:['أما','ناديا','زينب','تشيدينما','فاطمة','ليراتو'],
       fam:['منساه','أوكوي','نكوسي','دلاميني','مبيكي','كامارا','أوباسانجو','تشيبو'],
       title:['الرئيس','الحاكم العسكري','رئيس الوزراء']},
  eur:{m:['لوكاس','ماركوس','أندريه','بيتر','توماس','نيكولا','فلاديمير','جان'],
       f:['إيلينا','صوفيا','آنا','كاتارينا','ماريا','كلارا'],
       fam:['نوفاك','شميت','دوبوا','روسي','يوهانسون','كوفاتش','بيتروف','لارسون'],
       title:['الرئيس','المستشار','رئيس الوزراء']},
  asi:{m:['كينجي','هيرو','تشين','راجيف','أرجون','سونغ','لي','هيروشي'],
       f:['مي','يوكي','بريا','أنيكا','لين','سونيا'],
       fam:['تاناكا','لي','تشاو','باتيل','كيم','نغوين','ساتو','شودري'],
       title:['الرئيس','رئيس الوزراء','الزعيم الأعلى']}
};
var POOL={arab:'arab',afr:'afr',asi:'asi',eur:'eur',na:'eur',lat:'eur',oce:'eur'};
var TRAIT_KEYS=['war','tech','econ','diplo'];
var LD2=true; // flip to true once img/ld2 faces are generated
var TITLES={war:'القائد العسكري',tech:'التكنوقراطي',econ:'وزير الاقتصاد',diplo:'الدبلوماسي'};
var TRAIT_BY_TITLE={}; Object.keys(TITLES).forEach(function(k){TRAIT_BY_TITLE[TITLES[k]]=k;});
function candidates(iso){
  var t=D.terr[iso], out=[];
  var lk=t.lt||TRAIT_BY_TITLE[t.leader.title]||'war';
  out.push({name:t.leader.name,title:TITLES[lk]||t.leader.title,img:t.leader.img,trait:TRAITS[lk]});
  var pool=POOL[t.region]||'eur';
  (t.cand||[]).forEach(function(c){
    var m=/-m\.jpg$/.test(c.i);
    var img=LD2?c.i:('img/ld/'+pool+(m?'-1':'-2')+'.jpg');
    out.push({name:c.n,title:TITLES[c.t]||TRAITS[c.t].name,img:img,trait:TRAITS[c.t]});
  });
  return out;
}


/* ---------- persistence ---------- */
function save(){ if(!state) return; try{
  state.savedAt=Date.now();
  var s=JSON.stringify(state);
  localStorage.setItem(SAVE_KEY,s);
  if(window.NativeStore&&window.NativeStore.save) window.NativeStore.save(s);
}catch(e){} }
function loadSaved(){ try{ var s=localStorage.getItem(SAVE_KEY); if(!s&&window.NativeStore&&window.NativeStore.load) s=window.NativeStore.load();
  return s?JSON.parse(s):null; }catch(e){ return null; } }

/* ---------- map ---------- */
function buildMap(){
  var svg=$('svg');
  svg.setAttribute('viewBox','0 0 '+D.W+' '+D.H);
  svg.setAttribute('width',D.W); svg.setAttribute('height',D.H);
  var defs='<defs><filter id="land" x="-10%" y="-10%" width="130%" height="130%"><feDropShadow dx="0" dy="1.2" stdDeviation="1.4" flood-color="#000" flood-opacity=".55"/></filter>';
  for(var k in COL) defs+='<linearGradient id="g-'+k+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+LIT[k]+'"/><stop offset="1" stop-color="'+COL[k]+'"/></linearGradient>';
  svg.innerHTML=defs+'</defs>';
  var g=document.createElementNS(NS,'g'); g.setAttribute('filter','url(#land)');
  svgPaths={};
  for(var id in D.terr){
    var p=document.createElementNS(NS,'path');
    p.setAttribute('d',D.terr[id].d); p.setAttribute('class','terr');
    p.setAttribute('fill','url(#g-'+(state?state.owner[id]:D.terr[id].owner)+')');
    p.dataset.id=id; p.addEventListener('click',onPick); g.appendChild(p); svgPaths[id]=p;
  }
  svg.appendChild(g);
  labelsG=document.createElementNS(NS,'g');
  for(var id2 in D.terr){ var t=D.terr[id2]; if((t.w||0)<5) continue;
    var tx2=document.createElementNS(NS,'text'); tx2.setAttribute('x',t.cx); tx2.setAttribute('y',t.cy);
    tx2.setAttribute('text-anchor','middle'); tx2.setAttribute('class','lbl'); tx2.textContent=t.name;
    labelsG.appendChild(tx2); }
  svg.appendChild(labelsG);
  pinG=document.createElementNS(NS,'g');
  pinG.innerHTML='<circle class="pinring" r="1.2"/><circle class="pin" r="1.4"/>';
  pinG.setAttribute('opacity','0'); svg.appendChild(pinG);
  recolor();
}
function recolor(){
  for(var id in svgPaths){ if(!svgPaths[id]) continue;
    var o=state?state.owner[id]:D.terr[id].owner;
    svgPaths[id].setAttribute('fill','url(#g-'+o+')'); }
}
function apply(){ $('svg').style.transform='translate('+tx+'px,'+ty+'px) scale('+scale+')';
  var show=scale>=2.4; if(labelsG){ labelsG.style.display=show?'':'none';
    if(show){ var fs=2.9/scale; var ts=labelsG.childNodes; for(var i=0;i<ts.length;i++) ts[i].setAttribute('font-size',fs);} } }
function fit(){ var r=$('stage').getBoundingClientRect(); var W=r.width||540,H=r.height||320;
  scale=Math.min(W/D.W,H/D.H)*0.99; tx=(W-D.W*scale)/2; ty=(H-D.H*scale)/2; apply(); }
/* لو مساحة الخريطة اتغيرت (دوران الشاشة أو الهيدر اتلف) نعيد الضبط تلقائيًا */
(function(){
  var lastW=0,lastH=0;
  function refit(){ if(view!=='map') return; var r=$('stage').getBoundingClientRect();
    if(Math.abs(r.width-lastW)<2&&Math.abs(r.height-lastH)<2) return;
    lastW=r.width; lastH=r.height; fit(); }
  if(window.ResizeObserver) new ResizeObserver(refit).observe($('stage'));
  window.addEventListener('resize',refit);
  window.addEventListener('orientationchange',function(){ setTimeout(refit,120); });
})();
function centerOn(iso){ var t=D.terr[iso]; var r=$('stage').getBoundingClientRect();
  scale=Math.max(scale,2.4); tx=r.width/2-t.cx*scale; ty=r.height/2-t.cy*scale; apply(); }
function onPick(ev){
  var id=ev.currentTarget.dataset.id; sel=id;
  for(var k in svgPaths) svgPaths[k].classList.toggle('sel',k===id);
  if(mode==='pick'){ renderPickBar(); rulerModal(id); return; }
  var t=D.terr[id];
  if(pinG){ pinG.setAttribute('transform','translate('+t.cx+','+t.cy+')');
    pinG.setAttribute('opacity',state&&state.owner[id]==='p'?1:0); }
  renderPanel();
}
function dragBind(){
  var st=$('stage'), d=null;
  st.addEventListener('pointerdown',function(e){ d={x:e.clientX,y:e.clientY,tx:tx,ty:ty}; st.classList.add('grabbing'); });
  window.addEventListener('pointermove',function(e){ if(!d) return; tx=d.tx+(e.clientX-d.x); ty=d.ty+(e.clientY-d.y); apply(); });
  window.addEventListener('pointerup',function(){ d=null; st.classList.remove('grabbing'); });
  st.addEventListener('wheel',function(e){ e.preventDefault(); var f=e.deltaY<0?1.12:0.89;
    var r=st.getBoundingClientRect(), mx=e.clientX-r.left, my=e.clientY-r.top;
    tx=mx-(mx-tx)*f; ty=my-(my-ty)*f; scale*=f; apply(); },{passive:false});
  $('zin').onclick=function(){ scale*=1.25; apply(); };
  $('zout').onclick=function(){ scale/=1.25; apply(); };
}

/* ---------- header / panel ---------- */
function worldPower(){ var s=0; for(var id in D.terr) s+=(D.terr[id].pw||0); return s; }
function myPower(){ var s=0; for(var id in state.owner) if(state.owner[id]==='p') s+=(D.terr[id].pw||0); return s; }
function renderTop(){
  if(!state){ $('chips').innerHTML=''; return; }
  var share=(myPower()/worldPower()*100);
  $('genname').textContent=state.ruler?state.ruler.name:'القيادة';
  $('genrank').textContent=(state.ruler?state.ruler.title:'—')+' · '+share.toFixed(1)+'% من العالم';
  if(state.ruler&&state.ruler.img) $('genimg').src=state.ruler.img;
  var r=state.res;
  $('chips').innerHTML=
    (state.sandbox?'<div class="chip sandbox">نسخة تجربة</div>':'')+
    '<div class="chip date"><span style="color:#e3bd63;display:inline-flex"><svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l9 10-9 10-9-10z"/></svg></span>'+dateText(state.day)+' · اليوم '+(state.day+1)+'</div>'+
    '<div class="chip"><i style="background:#e3bd63"></i>ذهب '+num(r.gold)+'</div>'+
    '<div class="chip"><i style="background:#6d8fae"></i>نفط '+num(r.oil)+'</div>'+
    '<div class="chip"><i style="background:#9aa6ad"></i>حديد '+num(r.iron)+'</div>'+
    '<div class="chip"><i style="background:#7fb069"></i>غذاء '+num(r.food)+'</div>';
}
function estTag(iso,k){var e=(window.WCG_EST||{})[iso]||[];return e.indexOf(k)>=0?' <i class="est">تقديري</i>':'';}
function statRows(iso){
  var st=S[iso]||[0,0,0,0,0,0,0,0], t=D.terr[iso];
  var pop=st[0],gdp=st[1],mil=st[2],pers=st[3],oil=st[4],rd=st[5],pat=st[6],nuc=st[7];
  return '<div class="row"><span>السكان</span><b><bdi dir="ltr">'+money(pop)+'</bdi></b></div>'+
    '<div class="row"><span>الناتج المحلي</span><b><bdi dir="ltr">$'+money(gdp)+'</bdi></b></div>'+
    '<div class="row"><span>الميزانية العسكرية'+estTag(iso,'mil')+'</span><b><bdi dir="ltr">$'+money(mil)+'</bdi></b></div>'+
    '<div class="row"><span>أفراد الجيش'+estTag(iso,'pers')+'</span><b><bdi dir="ltr">'+money(pers)+'</bdi></b></div>'+
    '<div class="row"><span>عائدات النفط</span><b><bdi dir="ltr">'+oil.toFixed(1)+'%</bdi> من الناتج</b></div>'+
    '<div class="row"><span>السلاح النووي</span><b class="'+(nuc?'nuc':'')+'">'+(nuc?'<bdi dir="ltr">'+num(nuc)+'</bdi> رأس':'لا يمتلك')+'</b></div>';
}
function renderPanel(){
  var iso=sel||state.player, t=D.terr[iso], o=state.owner[iso];
  var pr=t.prod||{gold:0,oil:0,iron:0,food:0};
  var gar=E.garrison(state,iso,world), mine=E.armyPower(state);
  var odds=Math.round(100/(1+Math.pow(Math.max(gar,1)/Math.max(mine,1),2.6)));
  $('panel').innerHTML=
   '<div class="card"><h3><span>'+flag(iso)+' '+t.name+'</span><span style="color:'+LIT[o]+';font-size:9.5px">'+FAC[o]+'</span></h3>'+
    '<div class="lead"><img src="'+t.leader.img+'" onerror="this.onerror=null;this.src=window.WCG_FALLBACK"><div><div class="nm">'+t.leader.name+'</div><div class="ti">'+t.leader.title+
      '</div><div style="font-size:8.5px;color:var(--muted);margin-top:2px">'+t.cap+' · '+t.cur+'</div>'+
      '<div style="font-size:13px;color:#e3bd63;font-weight:700;margin-top:2px">'+num(t.pw||0)+' <span style="font-size:8.5px;color:var(--muted);font-weight:400">قوة من 1000</span></div></div></div></div>'+
   '<div class="card"><h3><span>بيانات وإنتاج اليوم</span><span style="font-size:8.5px;color:var(--muted)">البنك الدولي</span></h3>'+
    statRows(iso)+
    '<div class="prodrow" style="margin-top:4px">'+
      '<div><span>ذهب</span><b><bdi dir="ltr">+'+pr.gold+'</bdi></b></div>'+
      '<div><span>نفط</span><b><bdi dir="ltr">+'+pr.oil+'</bdi></b></div>'+
      '<div><span>حديد</span><b><bdi dir="ltr">+'+pr.iron+'</bdi></b></div>'+
      '<div><span>غذاء</span><b><bdi dir="ltr">+'+pr.food+'</bdi></b></div></div></div>'+
   '<div class="card"><h3><span>مواجهة</span><span style="font-size:8.5px;color:'+(odds>55?'#9fe0b1':odds>35?'#f0d894':'#eda79a')+'">فرصة الفوز '+odds+'%</span></h3>'+
     '<div class="row"><span>قوة جيشك</span><b>'+num(mine)+'</b></div>'+
     '<div class="row"><span>حامية الدولة</span><b>'+num(gar)+'</b></div>'+
     '<div class="bar"><i style="width:'+odds+'%"></i></div></div>'+
   '<div class="pactions">'+
   (o==='p'
     ? '<button class="btn gold big" id="panelArmy">جيشك — جند واهجم</button>'+
       '<button class="btn" id="openCountry">صفحة الدولة</button>'
     : '<button class="btn red big" id="panelAttack">شن الهجوم على '+t.name+'</button>'+
       '<button class="btn" id="panelCovert">عمليات سرية</button>'+
       '<button class="btn" id="openCountry">صفحة الدولة</button>')+
   '</div>';
  if($('panelArmy')) $('panelArmy').onclick=function(){ show('army'); };
  if($('panelAttack')) $('panelAttack').onclick=function(){ attackModal(iso); };
  if($('panelCovert')) $('panelCovert').onclick=function(){ show('covert'); renderCovert(iso); };
  $('openCountry').onclick=function(){ show('country'); renderCountry(iso); };
  if(!localStorage.getItem('ghazw_hint')&&state&&iso===state.player){
    try{localStorage.setItem('ghazw_hint','1');}catch(e){}
    setTimeout(function(){toast('اضغط على أي دولة على الخريطة، وهتلاقي زر الهجوم جاهز في اللوحة');},700);
  }
}

/* ---------- country page ---------- */
function renderCountry(iso){
  iso=iso||sel||state.player;
  var t=D.terr[iso], o=state.owner[iso], st=S[iso]||[0,0,0,0,0,0,0,0];
  var pr=t.prod||{gold:0,oil:0,iron:0,food:0};
  var gar=E.garrison(state,iso,world), mine=E.armyPower(state);
  var odds=Math.round(100/(1+Math.pow(Math.max(gar,1)/Math.max(mine,1),2.6)));
  var exp=(st[4]>6?'oil':'food'), exv=Math.max(1,Math.round((st[4]>6?pr.oil:pr.food)*3*10)/10);
  var imv=Math.max(2,Math.round(pr.gold*3*10)/10), fee=Math.round((t.pw||100)*0.45);
  var tech=Math.max(1,Math.min(10,Math.round((st[5]||0)*2.2+Math.log10((st[6]||0)+1)*0.9)));
  $('view-country').innerHTML=
   '<div class="ph"><button class="btn sm" id="backMap"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;margin-inline-end:4px"><path d="M9 5l7 7-7 7"/></svg>رجوع</button>'+flag(iso,'bigflag')+
     '<div><div class="ttl">'+t.name+'</div><div class="sub">'+FAC[o]+' · '+t.cap+' · '+t.cur+(t.lang?' · '+t.lang:'')+'</div></div></div>'+
   '<div class="grid2">'+
     '<div class="portrait"><img src="'+t.leader.img+'" onerror="this.onerror=null;this.src=window.WCG_FALLBACK"><div class="pn">'+t.leader.name+'</div><div class="pt">'+t.leader.title+'</div>'+
       '<div class="pw">'+num(t.pw||0)+'<span> / 1000</span></div><div style="font-size:8.5px;color:#93a7ba">قوة الدولة</div></div>'+
     '<div class="pcol" style="flex:1">'+
       '<div class="card"><h3><span>إحصاءات الدولة — بيانات حقيقية</span><span style="font-size:8.5px;color:var(--muted)">البنك الدولي</span></h3>'+
         '<div class="stats">'+
           '<div><span>السكان</span><b>'+money(st[0])+'</b></div>'+
           '<div><span>الناتج المحلي</span><b>$'+money(st[1])+'</b></div>'+
           '<div><span>الميزانية العسكرية'+estTag(iso,'mil')+'</span><b>$'+money(st[2])+'</b></div>'+
           '<div><span>أفراد الجيش'+estTag(iso,'pers')+'</span><b>'+money(st[3])+'</b></div>'+
           '<div><span>عائدات النفط</span><b>'+st[4].toFixed(1)+'%</b></div>'+
           '<div><span>البحث والتطوير</span><b>'+(st[5]?st[5].toFixed(2)+'%':'—')+'</b></div>'+
           '<div><span>براءات الاختراع</span><b>'+(st[6]?money(st[6]):'—')+'</b></div>'+
           '<div><span>'+((st[7]||0)?'رؤوس نووية':'السلاح النووي')+'</span><b class="'+((st[7]||0)?'nuc':'')+'">'+((st[7]||0)?num(st[7]):'لا يمتلك')+'</b></div>'+
         '</div></div>'+
       '<div class="card"><h3><span>الإنتاج اليومي</span><span style="font-size:8.5px;color:var(--muted)">مستوى التقنية '+tech+'/10</span></h3>'+
         '<div class="prodrow"><div><span>ذهب</span><b><bdi dir="ltr">+'+pr.gold+'</bdi></b></div><div><span>نفط</span><b><bdi dir="ltr">+'+pr.oil+'</bdi></b></div>'+
         '<div><span>حديد</span><b><bdi dir="ltr">+'+pr.iron+'</bdi></b></div><div><span>غذاء</span><b><bdi dir="ltr">+'+pr.food+'</bdi></b></div></div></div>'+
     '</div>'+
     '<div class="pcol" style="width:212px;flex:0 0 auto">'+
       '<div class="card"><h3><span>خط تجاري مقترح</span><span style="font-size:8.5px;color:var(--muted)">10 أيام</span></h3>'+
         '<div class="row"><span>تصدير</span><b>'+(exp==='oil'?'نفط':'غذاء')+' <bdi dir="ltr">+'+exv+'</bdi>/يوم</b></div>'+
         '<div class="row"><span>استيراد</span><b>ذهب <bdi dir="ltr">+'+imv+'</bdi>/يوم</b></div>'+
         '<div class="row"><span>رسم العبور (مرة)</span><b style="color:#eda79a">−<bdi dir="ltr">'+fee+'</bdi></b></div>'+
         '<div class="row"><span>صافي 10 أيام</span><b style="color:#9fe0b1"><bdi dir="ltr">+'+Math.round((imv-exv*0.2)*10-fee)+'</bdi></b></div></div>'+
       (o==='p'
         ? '<button class="btn gold" id="goArmy">إدارة الجيش</button>'
         : '<button class="btn red" id="atkBtn">شن الهجوم على الدولة</button>')+
       '<button class="btn" id="tradeBtn">اقتراح خط تجاري</button>'+
       (o==='p'?'':'<button class="btn" id="covertBtn">عمليات سرية</button>')+
     '</div>'+
   '</div>';
  $('backMap').onclick=function(){ show('map'); };
  if($('atkBtn')) $('atkBtn').onclick=function(){ attackModal(iso); };
  if($('goArmy')) $('goArmy').onclick=function(){ show('army'); };
  $('tradeBtn').onclick=function(){ show('trade'); };
  if($('covertBtn')) $('covertBtn').onclick=function(){ show('covert'); renderCovert(iso); };
}

/* ---------- army ---------- */
function renderArmy(){
  var up=E.upkeep(state);
  var upTxt=[]; for(var rk in up) if(up[rk]) upTxt.push((rk==='gold'?'ذهب ':rk==='oil'?'نفط ':rk==='iron'?'حديد ':'غذاء ')+up[rk]);
  var html='<div class="ph"><div><div class="ttl">الجيش</div><div class="sub">قوة الهجوم '+num(E.armyPower(state))+
    ' · الصيانة اليومية: '+(upTxt.length?upTxt.join(' · '):'لا شيء')+'</div></div></div><div class="list">';
  for(var k in E.UNITS){
    var u=E.UNITS[k], n=state.army[k]||0;
    html+='<div class="item"><img class="unitimg" src="img/units/'+k+'.jpg" onerror="this.remove()"><div class="g"><div class="t1">'+u.name+' — '+n+'</div>'+
      '<div class="t2">قوة الوحدة '+u.power+' · التكلفة: '+u.cost.gold+' ذهب'+(u.cost.iron?' + '+u.cost.iron+' حديد':'')+(u.cost.oil?' + '+u.cost.oil+' نفط':'')+(u.cost.food?' + '+u.cost.food+' غذاء':'')+'</div></div>'+
      '<button class="btn sm" data-u="'+k+'" data-n="1"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" style="vertical-align:-1px;margin-inline-end:4px"><path d="M12 5v14M5 12h14"/></svg>تجنيد 1</button>'+
      '<button class="btn sm gold" data-u="'+k+'" data-n="10"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" style="vertical-align:-1px;margin-inline-end:4px"><path d="M12 5v14M5 12h14"/></svg>تجنيد 10</button></div>';
  }
  html+='</div>';
  $('view-army').innerHTML=html;
  var btns=$('view-army').querySelectorAll('button[data-u]');
  for(var i=0;i<btns.length;i++) btns[i].onclick=function(){
    var r=dispatch({t:'upgrade',unit:this.dataset.u,count:+this.dataset.n});
    if(r&&r.error) toast(r.error); else renderArmy();
  };
}

/* ---------- trade ---------- */
function neighbors(){
  var out=[], mine={}; for(var id in state.owner) if(state.owner[id]==='p') mine[id]=1;
  for(var id2 in mine){ var adj=D.adj[id2]||[]; for(var i=0;i<adj.length;i++) if(!mine[adj[i]]) out.push(adj[i]); }
  return out.filter(function(v,ix,a){return a.indexOf(v)===ix;});
}
function renderTrade(){
  var html='<div class="ph"><div><div class="ttl">التجارة</div><div class="sub">خطوط تجارية بينك وبين جيرانك — أرقام يومية حقيقية</div></div></div>';
  html+='<div class="list">';
  if(!state.trade.length) html+='<div class="item"><div class="g"><div class="t1">لا توجد خطوط تجارية</div><div class="t2">افتح خطًا مع أي دولة مجاورة لأراضيك</div></div></div>';
  state.trade.forEach(function(d,ix){
    var t=D.terr[d.with]||{name:d.with};
    html+='<div class="item"><div class="g"><div class="t1">'+flag(d.with)+' '+t.name+'</div>'+
      '<div class="t2">تصدير '+d.give+' '+d.amount+'/يوم · استيراد '+d.take+' '+d.rate+'/يوم · باقي '+d.left+' يوم</div></div>'+
      '<button class="btn sm" data-ix="'+ix+'">إلغاء</button></div>';
  });
  var nb=neighbors();
  html+='</div><div class="card grow"><h3><span>خط تجاري جديد</span><span style="font-size:8.5px;color:var(--muted)">اختر جارًا</span></h3><div class="list">';
  nb.slice(0,24).forEach(function(iso){
    var t=D.terr[iso], pr=t.prod||{gold:0,oil:0,iron:0,food:0};
    var exp=(pr.oil>pr.food?'oil':'food'), exv=Math.max(1,Math.round((exp==='oil'?pr.oil:pr.food)*3*10)/10);
    var imv=Math.max(2,Math.round(pr.gold*3*10)/10), fee=Math.round((t.pw||100)*0.45);
    html+='<div class="item"><div class="g"><div class="t1">'+flag(iso)+' '+t.name+'</div>'+
      '<div class="t2">تصدير '+(exp==='oil'?'نفط':'غذاء')+' '+exv+'/يوم مقابل ذهب '+imv+'/يوم · رسم '+fee+'</div></div>'+
      '<button class="btn sm gold" data-open="'+iso+'" data-exp="'+exp+'" data-exv="'+exv+'" data-imv="'+imv+'">فتح</button></div>';
  });
  html+='</div></div>';
  $('view-trade').innerHTML=html;
  var cs=$('view-trade').querySelectorAll('button[data-ix]');
  for(var i=0;i<cs.length;i++) cs[i].onclick=function(){ state.trade.splice(+this.dataset.ix,1); save(); renderTrade(); renderTop(); };
  var os=$('view-trade').querySelectorAll('button[data-open]');
  for(var j=0;j<os.length;j++) os[j].onclick=function(){
    var iso=this.dataset.open;
    var r=dispatch({t:'trade',with:iso,give:this.dataset.exp,take:'gold',
      amount:+this.dataset.exv,rate:+this.dataset.imv,days:10});
    if(r&&r.error) toast(r.error); else { toast('تم فتح الخط التجاري'); renderTrade(); }
  };
}

/* ---------- research ---------- */
var BR={nuke:'النووي',ai:'الذكاء الاصطناعي',mis:'الصواريخ',sea:'البحرية',arm:'المدرعات'};
function renderResearch(){
  var html='<div class="ph"><div><div class="ttl">الأبحاث</div><div class="sub">نقاط البحث تتراكم كل يوم لعبة من البحث والتطوير وبراءات الاختراع في دولك</div></div></div><div class="cols">';
  for(var br in BR){
    var pts=state.research[br]||0;
    html+='<div class="col"><div class="card" style="padding:4px 6px"><h3 style="margin:0"><span>'+BR[br]+'</span><span style="font-size:9px;color:#9fe0b1">'+num(pts)+'</span></h3></div>';
    E.TECH.filter(function(t){return t.br===br;}).forEach(function(t){
      var done=!!state.tech[t.id];
      var reqOk=t.req.every(function(r){return !!state.tech[r];});
      var can=!done&&reqOk&&pts>=t.cost;
      html+='<div class="node '+(done?'done':(can?'ready':''))+'">'+
        '<div class="nn">'+t.name+'</div>'+
        '<div class="nc">'+(done?'مكتمل':(reqOk?('التكلفة '+t.cost):'يحتاج بحثًا سابقًا'))+'</div>'+
        (done?'':'<button class="btn sm '+(can?'gold':'')+'" data-node="'+t.id+'" '+(can?'':'disabled')+'>ابحث</button>')+
        '</div>';
    });
    html+='</div>';
  }
  html+='</div>';
  $('view-research').innerHTML=html;
  var bs=$('view-research').querySelectorAll('button[data-node]');
  for(var i=0;i<bs.length;i++) bs[i].onclick=function(){
    var r=dispatch({t:'research',node:this.dataset.node});
    if(r&&r.error) toast(r.error); else { toast('اكتمل البحث'); renderResearch(); }
  };
}

/* ---------- alliance / board ---------- */
function renderAlliance(){
  var agg={}; for(var id in state.owner){ var o=state.owner[id]; agg[o]=agg[o]||{n:0,pw:0}; agg[o].n++; agg[o].pw+=(D.terr[id].pw||0); }
  var tot=worldPower();
  var html='<div class="ph"><div><div class="ttl">التحالفات</div><div class="sub">مجلس التحالف — توزيع السيطرة على العالم</div></div></div><div class="list">';
  ['p','f1','f2','f3','f4','n'].forEach(function(k){
    var a=agg[k]||{n:0,pw:0}, pct=(a.pw/tot*100);
    html+='<div class="item"><div class="g"><div class="t1" style="color:'+LIT[k]+'">'+FAC[k]+' — '+a.n+' دولة</div>'+
      '<div class="bar" style="margin-top:3px"><i style="width:'+pct.toFixed(1)+'%;background:'+COL[k]+'"></i></div></div>'+
      '<div style="font-size:12px;color:#fff;font-weight:700">'+pct.toFixed(1)+'%</div></div>';
  });
  html+='</div>';
  $('view-alliance').innerHTML=html;
}
function renderBoard(){
  var arr=[]; for(var id in D.terr) arr.push({id:id,pw:D.terr[id].pw||0,own:state.owner[id]});
  arr.sort(function(a,b){return b.pw-a.pw;});
  var myRank=0, myId=state.player;
  for(var i=0;i<arr.length;i++) if(arr[i].id===myId) myRank=i+1;
  var html='<div class="ph"><div><div class="ttl">الصدارة</div><div class="sub">ترتيبك '+myRank+' من '+arr.length+' · سيطرتك '+(myPower()/worldPower()*100).toFixed(1)+'% من العالم</div></div></div><div class="list">';
  arr.slice(0,18).forEach(function(c,ix){
    var t=D.terr[c.id];
    html+='<div class="item"><div style="width:20px;color:#93a7ba;font-size:11px">'+(ix+1)+'</div>'+
      '<div class="g"><div class="t1">'+flag(c.id)+' '+t.name+(c.own==='p'?' <span style="color:#e3bd63">(أنت)</span>':'')+'</div>'+
      '<div class="t2">'+FAC[c.own]+' · '+t.cap+'</div></div>'+
      '<div style="font-size:12px;color:#e3bd63;font-weight:700">'+num(c.pw)+'</div></div>';
  });
  html+='</div>';
  $('view-board').innerHTML=html;
}

/* ---------- modals ---------- */
function closeModal(){ $('modal').classList.add('hidden'); $('modal').innerHTML=''; }
function toast(msg){
  $('modal').classList.remove('hidden');
  $('modal').innerHTML='<div class="box"><h2>تنبيه</h2><p>'+msg+'</p><button class="btn gold" id="mok">حسنًا</button></div>';
  $('mok').onclick=closeModal;
}
function attackModal(iso){
  var t=D.terr[iso], gar=E.garrison(state,iso,world);
  var mine=E.armyPower(state);
  var odds=Math.round(100/(1+Math.pow(Math.max(gar,1)/Math.max(mine,1),2.6)));
  var rows='';
  for(var k in E.UNITS){
    var n=state.army[k]||0;
    rows+='<div class="stepper"><span class="u">'+E.UNITS[k].name+' ('+n+')</span>'+
      '<button class="btn sm" data-m="'+k+'"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" style="vertical-align:-1px;margin-inline-end:4px"><path d="M5 12h14"/></svg>أقل</button><span class="v" id="v-'+k+'">0</span><button class="btn sm" data-p="'+k+'"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" style="vertical-align:-1px;margin-inline-end:4px"><path d="M12 5v14M5 12h14"/></svg>أكثر</button></div>';
  }
  $('modal').classList.remove('hidden');
  $('modal').innerHTML='<div class="box"><h2>هجوم على '+t.name+'</h2>'+
    '<p>حامية الدولة: <b>'+num(gar)+'</b> · قوة جيشك كله: <b>'+num(mine)+'</b> · فرصة الفوز لو هاجمت بكل الجيش: <b>'+odds+'%</b></p>'+
    rows+'<p id="selinfo" style="color:#93a7ba">اختر الوحدات المشاركة</p>'+
    '<button class="btn red" id="goAtk">تنفيذ الهجوم</button><button class="btn" id="cancelAtk" style="margin-top:5px">إلغاء</button></div>';
  var pick={};
  function refresh(){
    var atk=0,cnt=0;
    for(var k in pick){ atk+=E.UNITS[k].power*pick[k]; cnt+=pick[k]; }
    var e=E.techEff(state); atk=Math.round(atk*(1+(e.attack||0)));
    var od=Math.round(100/(1+Math.pow(Math.max(gar,1)/Math.max(atk,1),2.6)));
    var have=0; for(var k2 in state.army){ have+=(state.army[k2]||0); }
    if(cnt===0){
      $('selinfo').innerHTML = have===0
        ? '<b style="color:#ffb84d">جيشك فاضي</b> — درّب وحدات الأول من شاشة «الجيش» ثم ارجع هنا.'
        : '<b style="color:#ffb84d">اختار وحدات الأول</b> — اضغط «أكثر» جنب أي وحدة عشان تبعتها في الهجوم.';
    } else {
      $('selinfo').innerHTML='القوة المرسلة: <b>'+num(atk)+'</b> · فرصة الفوز: <b>'+od+'%</b>';
    }
    var gb=$('goAtk'); gb.disabled=cnt===0;
    gb.style.opacity=cnt===0?'0.45':'1';
    gb.style.filter=cnt===0?'grayscale(0.75)':'none';
    gb.style.cursor=cnt===0?'not-allowed':'pointer';
  }
  $('modal').querySelectorAll('button[data-p]').forEach(function(b){
    b.onclick=function(){ var k=this.dataset.p; pick[k]=Math.min((pick[k]||0)+1,state.army[k]||0); $('v-'+k).textContent=pick[k]; refresh(); };
  });
  $('modal').querySelectorAll('button[data-m]').forEach(function(b){
    b.onclick=function(){ var k=this.dataset.m; pick[k]=Math.max((pick[k]||0)-1,0); $('v-'+k).textContent=pick[k]; refresh(); };
  });
  $('cancelAtk').onclick=closeModal;
  $('goAtk').onclick=function(){
    var r=dispatch({t:'attack',from:state.player,to:iso,units:pick});
    closeModal();
    if(r&&r.error){ toast(r.error); return; }
    resultModal(r,iso);
  };
  refresh();
}
function resultModal(r,iso){
  var t=D.terr[iso];
  var lost=[]; for(var k in r) if(k.indexOf('lost_')===0&&r[k]>0) lost.push(E.UNITS[k.slice(5)].name+': '+r[k]);
  $('modal').classList.remove('hidden');
  $('modal').innerHTML='<div class="box"><h2>'+(r.win?'انتصار':'هزيمة')+'</h2>'+
    '<p>'+flag(iso)+' '+t.name+'</p>'+
    '<p>قوتك: <b>'+num(r.atk)+'</b> · حاميتهم: <b>'+num(r.def)+'</b></p>'+
    (lost.length?'<p>الخسائر: '+lost.join(' · ')+'</p>':'<p>بدون خسائر</p>')+
    (r.win?'<p class="badge-win">تم ضم الدولة إلى إمبراطوريتك.</p>':'<p class="badge-lose">فشل الهجوم — أعد تنظيم جيشك.</p>')+
    '<button class="btn gold" id="mok">متابعة</button></div>';
  $('mok').onclick=function(){ closeModal(); recolor(); renderTop(); if(view==='map') renderPanel(); else if(view==='country') renderCountry(iso); else renderArmy(); };
  recolor(); renderTop();
}


/* ---------- covert actions ---------- */
function renderCovert(iso){
  iso=iso||sel||state.player;
  var t=D.terr[iso], o=state.owner[iso];
  var html='<div class="ph"><button class="btn sm" id="backC"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;margin-inline-end:4px"><path d="M9 5l7 7-7 7"/></svg>رجوع</button>'+flag(iso,'bigflag')+
    '<div><div class="ttl">عمليات سرية — '+t.name+'</div><div class="sub">'+(o==='p'?'هذه أرضك':FAC[o])+' · كل عملية بتكلفة ونسبة نجاح وعواقب</div></div></div>';
  var intel=state.intel[iso];
  if(intel){
    html+='<div class="card"><h3><span>ملف استخباراتي</span><span style="font-size:8.5px;color:#9fe0b1">محدّث</span></h3>'+
      '<div class="row"><span>الحامية الحقيقية</span><b>'+num(intel.garrison)+'</b></div>'+
      '<div class="row"><span>الاحتياطي</span><b>'+num(intel.reserve)+'</b></div>'+
      '<div class="row"><span>مستوى التقنية</span><b>'+intel.tech+'/10</b></div>'+
      '<div class="row"><span>تاريخ الملف</span><b>'+dateText(intel.day)+'</b></div></div>';
  }
  html+='<div class="list">';
  for(var k in E.OPS){
    var op=E.OPS[k], odds=Math.round(E.opOdds(state,iso,k,world)*100);
    var can=state.res.gold>=op.cost;
    html+='<div class="item"><div class="g"><div class="t1">'+op.name+' <span style="color:'+(odds>60?'#9fe0b1':odds>40?'#f0d894':'#eda79a')+';font-size:10px">'+odds+'%</span></div>'+
      '<div class="t2">'+op.desc+' · التكلفة: '+(op.cost?op.cost+' ذهب':'مجانًا')+'</div></div>'+
      '<button class="btn sm '+(can?'gold':'')+'" data-op="'+k+'" '+(can?'':'disabled')+'>تنفيذ</button></div>';
  }
  html+='</div>';
  $('view-covert').innerHTML=html;
  $('backC').onclick=function(){ show('country'); renderCountry(iso); };
  var bs=$('view-covert').querySelectorAll('button[data-op]');
  for(var i=0;i<bs.length;i++) bs[i].onclick=function(){
    var kind=this.dataset.op;
    var r=dispatch({t:'op',kind:kind,to:iso});
    if(r&&r.error){ toast(r.error); return; }
    opResult(r,iso);
  };
}
function opResult(r,iso){
  var t=D.terr[iso];
  $('modal').classList.remove('hidden');
  $('modal').innerHTML='<div class="box"><h2>'+r.name+' — '+(r.win?'نجحت':'فشلت')+'</h2>'+
    '<p>'+flag(iso)+' '+t.name+' · نسبة النجاح كانت '+Math.round(r.odds*100)+'%</p>'+
    (r.intel?'<p>الحامية: <b>'+num(r.intel.garrison)+'</b> · الاحتياطي: <b>'+num(r.intel.reserve)+'</b></p>':'')+
    (r.rate?'<p>الجزية اليومية: <b>'+r.rate+'</b> ذهب</p>':'')+
    '<p class="'+(r.win?'badge-win':'badge-lose')+'">'+(r.win?'تمت العملية.':'انكشفت العملية وخسرت رجالًا وذهبًا.')+'</p>'+
    '<button class="btn gold" id="mok">متابعة</button></div>';
  $('mok').onclick=function(){ closeModal(); renderCovert(iso); renderTop(); };
  renderTop();
}

/* ---------- core loop ---------- */
function dispatch(cmd){
  var r=E.reduce(state,cmd,world,S);
  state=r.state;
  save(); renderTop();
  return r.result;
}
function show(v){
  view=v;
  document.body.classList.toggle('onboarding', v==='start');
  ['map','country','army','trade','research','alliance','board','covert','start'].forEach(function(x){
    var el=$('view-'+x); if(el) el.classList.toggle('on',x===v);
  });
  var navs=$('nav').children;
  for(var i=0;i<navs.length;i++) navs[i].classList.toggle('on',navs[i].dataset.v===v);
  if(v==='army') renderArmy();
  if(v==='trade') renderTrade();
  if(v==='research') renderResearch();
  if(v==='alliance') renderAlliance();
  if(v==='board') renderBoard();
  if(v==='map'&&state) renderPanel();
}
function tickLoop(){
  if(timer) clearInterval(timer);
  timer=setInterval(function(){
    if(!state||view==='start') return;
    acc+=1000;
    if(acc>=E.DAY_SECONDS*1000){
      var days=Math.floor(acc/(E.DAY_SECONDS*1000)); acc-=days*E.DAY_SECONDS*1000;
      dispatch({t:'tick',days:days});
      if(view==='map') renderPanel();
      else if(view==='army') renderArmy();
      else if(view==='research') renderResearch();
    }
  },1000);
}

/* ---------- onboarding ---------- */
function startScreen(){
  mode='start';
  $('view-start').innerHTML=
   '<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center">'+
     '<div style="font-size:26px;font-weight:800;color:#e3bd63;letter-spacing:2px">غزو الأمم</div>'+
     '<div style="font-size:12px;color:#93a7ba;max-width:520px;line-height:1.7">175 دولة بحدودها الحقيقية وإحصاءاتها الحقيقية. اختر دولتك، اختر حاكمك، وابدأ الحملة في 1 يناير 2027.</div>'+
     '<button class="btn gold" id="beginBtn" style="width:220px"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-inline-end:6px"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.7 2.6 15.3 0 18M12 3c-2.6 2.7-2.6 15.3 0 18"/></svg>اختر دولتك</button>'+
     '<div style="font-size:10px;color:#5c7186">يوم اللعبة = 3 ثوانٍ · سنة كاملة ≈ 18 دقيقة</div>'+
   '</div>';
  $('beginBtn').onclick=function(){ pickCountry(); };
  show('start');
}
function clearPickHint(){ var h=$('pickHint'); if(h) h.parentNode.removeChild(h); }
function pickCountry(){
  mode='pick'; sel=state?state.player:'EGY';
  show('map'); buildMap(); fit(); renderTop();
  renderPickBar();
  var h=$('pickHint');
  if(!h){ h=document.createElement('div'); h.id='pickHint'; h.className='pickhint';
    h.textContent='اضغط على دولتك على الخريطة'; $('stage').appendChild(h); }
}
function renderPickBar(){
  var iso=sel, t=D.terr[iso], st=S[iso]||[0,0,0,0,0,0,0,0];
  $('panel').innerHTML=
   '<div class="card"><h3><span>'+flag(iso)+' '+t.name+'</span><span style="font-size:9px;color:#93a7ba">دولتك</span></h3>'+
     '<div class="lead"><img src="'+t.leader.img+'" onerror="this.onerror=null;this.src=window.WCG_FALLBACK"><div><div class="nm">'+t.cap+'</div><div class="ti">'+t.cur+'</div>'+
     '<div style="font-size:13px;color:#e3bd63;font-weight:700;margin-top:2px">'+num(t.pw||0)+' <span style="font-size:8.5px;color:#93a7ba;font-weight:400">قوة</span></div></div></div></div>'+
   '<div class="card"><h3><span>لمحة</span></h3>'+statRows(iso)+'</div>'+
   '<button class="btn gold" id="pickGo">ابدأ بهذه الدولة</button>'+
   '<div style="font-size:9.5px;color:#93a7ba;text-align:center">اضغط أي دولة على الخريطة</div>';
  $('pickGo').onclick=function(){ rulerModal(iso); };
}
function rulerModal(iso){
  var cands=candidates(iso), t=D.terr[iso];
  var html='<div class="box" style="width:min(720px,92vw)"><h2>من يحكم '+t.name+'؟</h2>'+
    '<p style="color:#93a7ba">لكل حاكم مزية مختلفة تبقى معك طول الحملة.</p><div style="display:flex;gap:8px">';
  cands.forEach(function(c,ix){
    html+='<div class="card" data-c="'+ix+'" style="flex:1;cursor:pointer;text-align:center">'+
      '<img src="'+c.img+'" onerror="this.onerror=null;this.src=window.WCG_FALLBACK" style="width:100%;height:120px;object-fit:cover;border:1px solid #c79a3c;border-radius:5px">'+
      '<div style="font-size:12px;color:#fff;font-weight:700;margin-top:4px">'+c.name+'</div>'+
      '<div style="font-size:9.5px;color:#e3bd63">'+c.title+'</div>'+
      '<div style="font-size:9.5px;color:#9fe0b1;margin-top:3px">'+c.trait.name+'</div>'+
      '<div style="font-size:9px;color:#93a7ba">'+c.trait.desc+'</div></div>';
  });
  html+='</div></div>';
  $('modal').classList.remove('hidden'); $('modal').innerHTML=html;
  $('modal').querySelectorAll('[data-c]').forEach(function(el){
    el.onclick=function(){
      var c=cands[+el.dataset.c];
      closeModal();
      state=E.newGame(world,{player:iso,ruler:{name:c.name,title:c.title,img:c.img},traits:c.trait.eff,sandbox:!!window.WCG_SANDBOX});
      clearPickHint(); mode='play'; save(); buildMap(); fit(); renderTop(); show('map'); renderPanel(); tickLoop();
      toast('بدأت الحملة — أنت تحكم '+t.name+' في 1 يناير 2027');
    };
  });
}

/* ---------- boot ---------- */
function boot(){
  dragBind();
  var navs=$('nav').children;
  for(var i=0;i<navs.length;i++) navs[i].onclick=function(){ if(!state) return; show(this.dataset.v); };
  var saved=loadSaved();
  if(saved&&saved.terr!==undefined) saved=null;
  if(saved&&saved.owner){
    state=saved;
    var elapsed=Math.max(0,Math.floor((Date.now()-(state.savedAt||Date.now()))/1000));
    var days=Math.min(2000,Math.floor(elapsed/E.DAY_SECONDS));
    if(days>0){ state=E.reduce(state,{t:'tick',days:days},world,S).state; E.log(state,'مرحبًا بعودتك — تقدمت '+days+' يوم لعبة أثناء غيابك.'); }
    clearPickHint(); mode='play'; buildMap(); fit(); renderTop(); show('map'); renderPanel(); tickLoop();
  } else {
    startScreen();
  }
}
window.WCG_DEBUG={get state(){return state;},dispatch:dispatch,show:show,
  pickIso:function(iso){sel=iso;for(var k in svgPaths) svgPaths[k].classList.toggle('sel',k===iso);
    if(mode==='pick'){renderPickBar();}else{var t=D.terr[iso];if(pinG){pinG.setAttribute('transform','translate('+t.cx+','+t.cy+')');pinG.setAttribute('opacity',state&&state.owner[iso]==='p'?1:0);}renderPanel();}},
  country:function(iso){show('country');renderCountry(iso);},
  covert:function(iso){show('covert');renderCovert(iso);},
  newGame:function(o){state=E.newGame(world,o);clearPickHint();mode='play';buildMap();fit();renderTop();show('map');renderPanel();}};
boot();
})();
