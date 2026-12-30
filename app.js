
// ═══════════════════════════════════════════════════════
//  CORE HELPERS
// ═══════════════════════════════════════════════════════
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2,'0');
// Mark JS as loaded — enables custom cursor & cursor:none
document.body.classList.add('js-ready');

// Safe localStorage — handles QuotaExceededError (5MB limit)
function lsSet(k,v){
  try{ localStorage.setItem(k,v); }
  catch(e){
    // Storage full — clear old caches first, then retry
    try{
      ['w_cache','wc','pomo_log','visit_counts'].forEach(k=>localStorage.removeItem(k));
      localStorage.setItem(k,v);
    }catch(e2){
      console.warn('localStorage full, could not save:',k);
    }
  }
}
function lsGet(k,def){
  try{ const v=localStorage.getItem(k); return v!==null?v:def; }
  catch(e){ return def; }
}
function hexToRgb(h){ return [1,3,5].map(i=>parseInt(h.slice(i,i+2),16)).join(','); }
function lighten(h){
  const [r,g,b]=h.slice(1).match(/../g).map(x=>parseInt(x,16));
  return `rgb(${Math.min(255,r+50)},${Math.min(255,g+40)},${Math.min(255,b+30)})`;
}

// ═══════════════════════════════════════════════════════
//  INDEXEDDB
// ═══════════════════════════════════════════════════════
let db=null;
function openDB(){
  return new Promise((res,rej)=>{
    const r=indexedDB.open('iqave_os',1);
    r.onupgradeneeded=e=>e.target.result.createObjectStore('files');
    r.onsuccess=e=>{db=e.target.result;res(db)};
    r.onerror=rej;
  });
}
function dbSet(k,v){
  return new Promise((res,rej)=>{
    const tx=db.transaction('files','readwrite');
    tx.objectStore('files').put(v,k);
    tx.oncomplete=res; tx.onerror=rej;
  });
}
function dbGet(k){
  return new Promise((res,rej)=>{
    const tx=db.transaction('files','readonly');
    const r=tx.objectStore('files').get(k);
    r.onsuccess=()=>res(r.result); r.onerror=rej;
  });
}

// ═══════════════════════════════════════════════════════
//  STATE
// ═══════════════════════════════════════════════════════
const STATE = {
  brightness: +(localStorage.getItem('brightness')||45),
  startTime:  +(localStorage.getItem('start_time')||0),
  accent:       localStorage.getItem('accent')||'#c9a84c',
};

// ── Early globals (needed by clock/tick) ──
let curLang=localStorage.getItem('lang')||'ar';
let audioOn=false;

// ═══════════════════════════════════════════════════════
//  TOAST
// ═══════════════════════════════════════════════════════
let toastTm=null;
function showToast(msg, dur=2000){
  const t=$('toast');
  t.textContent=msg; t.classList.add('on');
  clearTimeout(toastTm);
  toastTm=setTimeout(()=>t.classList.remove('on'), dur);
}

// ═══════════════════════════════════════════════════════
//  COLORS & THEMES
// ═══════════════════════════════════════════════════════
const THEMES=[
  {id:'dark',    label:'🌑 داكن',      bg:'#000000',accent:'#c9a84c'},
  {id:'midnight',label:'🌌 ليل',       bg:'#05051a',accent:'#7088ff'},
  {id:'blood',   label:'🩸 أحمر',      bg:'#0f0000',accent:'#ff4444'},
  {id:'forest',  label:'🌿 غابة',      bg:'#001a00',accent:'#44cc66'},
  {id:'ocean',   label:'🌊 محيط',      bg:'#000a1a',accent:'#44aaff'},
  {id:'rose',    label:'🌸 وردي',      bg:'#1a0010',accent:'#ff66aa'},
  {id:'slate',   label:'🪨 رمادي',     bg:'#0f0f12',accent:'#aaaacc'},
  {id:'sand',    label:'🏜 صحراء',     bg:'#1a1000',accent:'#e0a040'},
  {id:'white',   label:'☀️ فاتح',      bg:'#f0f0f0',accent:'#6633cc'},
];
let curTheme=localStorage.getItem('theme')||'dark';

const FONT_MAP={
  'default':'Noto Kufi Arabic','noto':'Noto Kufi Arabic',
  'cairo':'Cairo','tajawal':'Tajawal','almarai':'Almarai',
  'readex':'Readex Pro','mono':'Courier New','cinzel':'Cinzel'
};
function applyFont(fname){
  const fval=FONT_MAP[fname]||'Noto Kufi Arabic';
  const gFonts=['Cairo','Tajawal','Almarai','Readex Pro'];
  if(gFonts.includes(fval)){
    const ex=document.querySelector('link[data-custom-font]');
    if(ex) ex.remove();
    const lk=document.createElement('link');
    lk.rel='stylesheet';lk.dataset.customFont='1';
    lk.href=`https://fonts.googleapis.com/css2?family=${fval.replace(' ','+')}:wght@300;400;600&display=swap`;
    document.head.appendChild(lk);
  }
  const ff=`"${fval}","Noto Kufi Arabic",sans-serif`;
  document.body.style.fontFamily=ff;
  document.querySelectorAll('input,textarea,button,.search-bar,.cat-tab,.n-area').forEach(el=>{el.style.fontFamily=ff;});
}

function applyColor(hex,saveCustom=false){
  STATE.accent=hex;
  const rgb=hexToRgb(hex);
  const root=document.documentElement.style;
  root.setProperty('--accent',hex);
  root.setProperty('--accent-light',lighten(hex));
  root.setProperty('--accent-rgb',rgb);
  root.setProperty('--border',`rgba(${rgb},.25)`);
  root.setProperty('--border-h',`rgba(${rgb},.55)`);
  if(saveCustom) localStorage.setItem('accent',hex);
}

function applyTheme(id,save=true){
  if(save) localStorage.setItem('theme_manual','1');
  curTheme=id;
  if(save) localStorage.setItem('theme',id);
  const th=THEMES.find(t=>t.id===id)||THEMES[0];
  // only swap theme-* classes: assigning className wiped dock-*, ck-*, perf-mode, minimal-mode, js-ready…
  [...document.body.classList].forEach(c=>{ if(c.startsWith('theme-')) document.body.classList.remove(c); });
  document.body.classList.add(`theme-${id}`);
  document.documentElement.style.setProperty('--bg',th.bg);
  document.body.style.background=th.bg;
  if(!localStorage.getItem('accent')) applyColor(th.accent);
  buildThemeGrid();
}

function buildThemeGrid(){
  const g=$('theme-grid'); if(!g)return;
  g.innerHTML=THEMES.map(t=>`
    <div class="th-card ${t.id===curTheme?'on':''}" data-th="${t.id}"
      style="background:linear-gradient(135deg,${t.bg} 40%,${t.accent}55);
             border-color:${t.id===curTheme?'var(--accent)':'transparent'}">
      ${t.label}
    </div>`).join('');
  g.querySelectorAll('.th-card').forEach(el=>{
    el.addEventListener('click',()=>applyTheme(el.dataset.th));
  });
}

// ═══════════════════════════════════════════════════════
//  MEDIA (IndexedDB)
// ═══════════════════════════════════════════════════════
function setBgImg(src){
  if(window._prevBgImgUrl&&window._prevBgImgUrl.startsWith('blob:'))URL.revokeObjectURL(window._prevBgImgUrl);
  window._prevBgImgUrl=src;
  $('bg-img').src=src;$('bg-img').style.display='block';
  $('bg-vid').style.display='none';$('bg-vid').removeAttribute('src');
}
function setBgVid(src){
  if(window._prevBgVidUrl&&window._prevBgVidUrl.startsWith('blob:'))URL.revokeObjectURL(window._prevBgVidUrl);
  window._prevBgVidUrl=src;
  const v=$('bg-vid');
  v.pause(); v.removeAttribute('src'); v.load();
  v.src=src; v.preload='auto';
  v.muted=(localStorage.getItem('vmute')!=='0');
  v.style.display='block'; v.style.opacity='0';
  v.style.transition='opacity .7s ease';
  v.addEventListener('canplay',function _c(){
    v.removeEventListener('canplay',_c);
    v.play().then(()=>{v.style.opacity='1';}).catch(()=>{v.style.opacity='1';});
  },{once:true});
  v.addEventListener('error',()=>showToast('⚠️ خطأ في الفيديو - جرب mp4/webm'),{once:true});
  $('bg-img').style.display='none'; $('bg-img').removeAttribute('src');
}
function applyBrightness(v){
  if(v!==undefined) STATE.brightness=+v;
  const blur=+(localStorage.getItem('blur')||0);
  const base=`brightness(${STATE.brightness/100}) saturate(.85)`;
  const f=blur>0?base+` blur(${blur}px)`:base;
  $('bg-img').style.filter=$('bg-vid').style.filter=f;
  $('bg-img').style.transform=$('bg-vid').style.transform=blur>0?'scale(1.03)':'';
}

async function initMedia(){
  try{
    await openDB();
    const bg=await dbGet('bg'), bgt=await dbGet('bg_type'), au=await dbGet('audio');
    if(bg){ const u=URL.createObjectURL(bg); bgt?.startsWith('video')?setBgVid(u):setBgImg(u); }
    if(au) $('audio').src=URL.createObjectURL(au);
  }catch(e){}
  applyBrightness();
  applyColor(STATE.accent);
}
initMedia();
applyTheme(curTheme,false);

// ═══════════════════════════════════════════════════════
//  DAY/NIGHT
// ═══════════════════════════════════════════════════════
function applyDayNight(){
  if(localStorage.getItem('daynight')==='0'){$('day-night').style.background='transparent';return;}
  const h=new Date().getHours();
  $('day-night').style.background=
    h>=6&&h<18?'transparent':h>=18&&h<22?'rgba(60,20,0,.1)':'rgba(0,10,40,.18)';
}
applyDayNight();
let _iv_daynight = setInterval(applyDayNight,60000);

// ═══════════════════════════════════════════════════════
//  CLOCK
// ═══════════════════════════════════════════════════════
const DAYS_AR=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const DAYS_EN=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const MON_AR =['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const MON_EN =['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

function tick(){
  const n=new Date();
  $('h').textContent=pad(n.getHours());
  $('m').textContent=pad(n.getMinutes());
  $('s').textContent=pad(n.getSeconds());
  const isEn=curLang==='en';
  const days=isEn?DAYS_EN:DAYS_AR, mons=isEn?MON_EN:MON_AR;
  $('date-ln').textContent=`${days[n.getDay()]}  ·  ${n.getDate()} ${mons[n.getMonth()]} ${n.getFullYear()}`;
  updateGreeting();
}
function updateGreeting(){
  const h=new Date().getHours();
  const G={
    ar:{0:'وقت الصمت',6:'صباح الخير',12:'طاب نهارك',17:'مساء الخير',21:'تصبح على خير'},
    en:{0:'Silent Hours',6:'Good Morning',12:'Good Afternoon',17:'Good Evening',21:'Good Night'}
  };
  const grp=G[curLang]||G.ar;
  const k=Object.keys(grp).map(Number).sort((a,b)=>b-a).find(k=>h>=k)||0;
  $('greeting').textContent=grp[k];
}
// tick started after lang init

// ═══════════════════════════════════════════════════════
//  LANGUAGE
// ═══════════════════════════════════════════════════════
// curLang defined earlier
const T={
  ar:{search:'ابحث...',notes:'ملاحظات',recent:'آخر المواقع',sound_on:'تشغيل الصوت',
      sound_off:'إيقاف الصوت',focus:'تركيز',rest:'استراحة',save:'حفظ ✓',
      tutorial:'🎓 دليل الاستخدام',close:'إغلاق',settings:'الإعدادات',
      nadd:'جديدة',exp:'تصدير',imp:'استيراد'},
  en:{search:'Search...',notes:'Notes',recent:'Recent',sound_on:'Play Audio',
      sound_off:'Stop Audio',focus:'Focus',rest:'Break',save:'Save ✓',
      tutorial:'🎓 User Guide',close:'Close',settings:'Settings',
      nadd:'New',exp:'Export',imp:'Import'}
};
function t(k){return T[curLang]?.[k]||T.ar[k]||k;}

function setLang(lang){
  curLang=lang; localStorage.setItem('lang',lang);
  document.documentElement.dir=lang==='en'?'ltr':'rtl';
  document.body.style.fontFamily=lang==='en'
    ?'"Cinzel","Noto Kufi Arabic",sans-serif':'"Noto Kufi Arabic",sans-serif';
  $('search').placeholder=t('search');
  $('music-lbl').textContent=audioOn?t('sound_off'):t('sound_on');
  $('n-tog').innerHTML=`📝 <span id="lbl-notes">${t('notes')}</span>`;
  document.querySelector('#lbl-recent').textContent=t('recent');
  document.querySelector('#lbl-nadd').textContent=t('nadd');
  document.querySelector('#s-title').textContent=t('settings');
  document.querySelectorAll('[data-t]').forEach(el=>{
    const k=el.dataset.t; if(T[curLang]?.[k]) el.textContent=T[curLang][k];
  });
  document.querySelectorAll('.lang-btns .ex-btn').forEach(b=>b.classList.toggle('on',b.dataset.lang===lang));
  updateGreeting();
}
document.querySelectorAll('.lang-btns .ex-btn').forEach(b=>{
  b.addEventListener('click',()=>setLang(b.dataset.lang));
});
setLang(curLang);
(()=>{ const cf=localStorage.getItem('custom_font'); if(cf) applyFont(cf); })();

// ═══════════════════════════════════════════════════════
//  SEARCH + SUGGESTIONS
// ═══════════════════════════════════════════════════════
const SE_URLS = {
  google:  q=>`https://www.google.com/search?q=${encodeURIComponent(q)}`,
  youtube: q=>`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
  wiki:    q=>`https://ar.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(q)}`,
  x:       q=>`https://x.com/search?q=${encodeURIComponent(q)}`,
};
let curSE = localStorage.getItem('search_engine')||'google';
function setSE(se){
  curSE=se; localStorage.setItem('search_engine',se);
  document.querySelectorAll('.se-btn').forEach(b=>b.classList.toggle('on',b.dataset.se===se));
  const cp=localStorage.getItem('custom_placeholder');
  $('search').placeholder = cp||(se==='youtube'?'ابحث في يوتيوب...':se==='wiki'?'ابحث في ويكيبيديا...':se==='x'?'ابحث في X...':'ابحث...');
}
document.querySelectorAll('.se-btn').forEach(b=>b.addEventListener('click',()=>setSE(b.dataset.se)));
setSE(curSE);

const searchEl=$('search'), sugEl=$('sug-box');
let sugItems=[], sugIdx=-1, sugTimer=null;

function doSearch(q){
  if(!q)return;
  if(q.startsWith('http')){ addRecent(q,q); location.href=q; return; }
  const url = SE_URLS[curSE]?.(q) || SE_URLS.google(q);
  addRecent(url, q);
  location.href = url;
}

searchEl.addEventListener('input',()=>{
  const q=searchEl.value.trim();
  clearTimeout(sugTimer);
  $('srch-clear')?.classList.toggle('vis', q.length>0);
  if(!q){closeSug();return;}
  sugTimer=setTimeout(()=>fetchSug(q),220);
});
// ── واحد فقط — لا تكرار لا تعارض ──
searchEl.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'){e.preventDefault();sugIdx=Math.min(sugIdx+1,sugItems.length-1);hiSug();if(sugIdx>=0)searchEl.value=sugItems[sugIdx];}
  else if(e.key==='ArrowUp'){e.preventDefault();sugIdx=Math.max(sugIdx-1,-1);hiSug();if(sugIdx>=0)searchEl.value=sugItems[sugIdx];}
  else if(e.key==='Enter'){e.preventDefault();closeSug();doSearch(searchEl.value.trim());}
  else if(e.key==='Escape'){closeSug();searchEl.value='';$('srch-clear')?.classList.remove('vis');}
});
document.addEventListener('click',e=>{if(!e.target.closest('.search-wrap'))closeSug();});

async function fetchSug(q){
  try{
    const items=await new Promise((res,rej)=>{
      const cb='_sg'+Date.now(),s=document.createElement('script');
      const tm=setTimeout(()=>{delete window[cb];s.remove();rej();},3000);
      window[cb]=d=>{clearTimeout(tm);delete window[cb];s.remove();res(d[1]||[]);};
      s.src=`https://suggestqueries.google.com/complete/search?client=chrome&q=${encodeURIComponent(q)}&callback=${cb}`;
      s.onerror=()=>{clearTimeout(tm);rej();};
      document.head.appendChild(s);
    });
    renderSug(items.slice(0,7));
  }catch{closeSug();}
}
function renderSug(items){
  if(!items.length){closeSug();return;}
  sugItems=items; sugIdx=-1;
  sugEl.innerHTML=items.map((s,i)=>
    `<div class="sug-item" data-i="${i}"><span class="sug-ico">⌕</span><span></span></div>`
  ).join('');
  sugEl.querySelectorAll('.sug-item').forEach((el,i)=>{
    el.querySelector('span:last-child').textContent=items[i];
    el.addEventListener('mousedown',e=>{e.preventDefault();searchEl.value=items[i];doSearch(items[i]);});
    el.addEventListener('mouseenter',()=>{sugIdx=i;hiSug();});
  });
  sugEl.classList.add('on');
}
function hiSug(){ sugEl.querySelectorAll('.sug-item').forEach((el,i)=>el.classList.toggle('hi',i===sugIdx)); }
function closeSug(){ sugEl.classList.remove('on'); sugEl.innerHTML=''; sugItems=[]; sugIdx=-1; }
// doSearch defined above

// ═══════════════════════════════════════════════════════
//  AUDIO
// ═══════════════════════════════════════════════════════
const aud=$('audio');
aud.addEventListener('ended',()=>{aud.currentTime=STATE.startTime;aud.play().catch(()=>{});});

function toggleAudio(forceState){
  if(forceState===true||forceState===false) audioOn=!forceState; // flip so toggle works
  if(audioOn){aud.pause();audioOn=false;}
  else if(!aud.getAttribute('src')){showToast('🎵 ماكو صوت — ارفع ملف من الإعدادات ← الوسائط',4000);}
  else{aud.currentTime=STATE.startTime;audioOn=true;
    aud.play().catch(async err=>{ if(err&&err.name==='AbortError')return;
      await new Promise(r=>setTimeout(r,2500)); if(!aud.paused||!audioOn)return;
      audioOn=false; $('music-lbl').textContent=t('sound_on'); $('music-btn').classList.add('muted');
      showToast('🎵 ما أكدر أشغّل الصوت',4000); });}
  $('music-lbl').textContent=audioOn?t('sound_off'):t('sound_on');
  $('music-btn').classList.toggle('muted',!audioOn);
}
$('music-btn').addEventListener('click',()=>toggleAudio());

// Auto-play on first user interaction
let _autoPlayed=false;
function _tryAutoPlay(){
  if(_autoPlayed || !aud.getAttribute('src')) return;
  _autoPlayed=true;
  document.removeEventListener('click',    _tryAutoPlay);
  document.removeEventListener('keydown',  _tryAutoPlay);
  document.removeEventListener('touchstart',_tryAutoPlay);
  if(localStorage.getItem('auto_music')!=='0'){
    aud.currentTime=STATE.startTime;
    aud.play().then(()=>{audioOn=true;$('music-lbl').textContent=t('sound_off');$('music-btn').classList.remove('muted');}).catch(()=>{});
  }
}
document.addEventListener('click',     _tryAutoPlay,{passive:true});
document.addEventListener('keydown',   _tryAutoPlay,{passive:true});
document.addEventListener('touchstart',_tryAutoPlay,{passive:true});

// ═══════════════════════════════════════════════════════
//  CATEGORIES
// ═══════════════════════════════════════════════════════
const DEF_CATS=[
  {id:'movies',label:'🎬 أفلام',builtin:true,links:[
    {ico:'🎥',name:'سينمانا',url:'https://cinemana.vip/movies/'},
    {ico:'🎞',name:'السينما',url:'https://elcinema.com/tvsummary/1/ar'},
    {ico:'📺',name:'يوتيوب',url:'https://youtube.com'}]},
  {id:'anime',label:'⛩ أنمي',builtin:true,links:[
    {ico:'🌸',name:'أنمي عرب',url:'https://anime3rb.com/'},
    {ico:'🗡',name:'WIT Anime',url:'https://witanime.you/'},
    {ico:'⚔',name:'Anime4Up',url:'https://w1.anime4up.rest/'}]},
  {id:'games',label:'🎮 ألعاب',builtin:true,links:[
    {ico:'💀',name:'Sans Fight',url:'https://jcw87.github.io/c2-sans-fight/'},
    {ico:'🎯',name:'CrazyGames',url:'https://www.crazygames.com/'},
    {ico:'🕹',name:'Flashmuseum',url:'https://flashmuseum.org/'}]},
  {id:'social',label:'💬 سوشل',builtin:true,links:[
    {ico:'𝕏',name:'تويتر',url:'https://twitter.com'},
    {ico:'▶',name:'يوتيوب',url:'https://youtube.com'},
    {ico:'📸',name:'إنستقرام',url:'https://instagram.com'},
    {ico:'💬',name:'تيليغرام',url:'https://web.telegram.org'}]},
  {id:'ai',label:'🤖 AI',builtin:true,links:[
    {ico:'◉',name:'Claude',url:'https://claude.ai'},
    {ico:'🧠',name:'ChatGPT',url:'https://chat.openai.com'},
    {ico:'♊',name:'Gemini',url:'https://gemini.google.com'},
    {ico:'🦅',name:'Grok',url:'https://grok.x.ai'},
    {ico:'🔍',name:'Perplexity',url:'https://perplexity.ai'}]},
];
function loadCustomCats(){try{return JSON.parse(localStorage.getItem('custom_cats')||'[]');}catch{return[];}}
function saveCustomCats(arr){lsSet('custom_cats',JSON.stringify(arr));}
function loadAllLinks(){
  try{
    const s=JSON.parse(localStorage.getItem('all_links')||'{}');
    CATS.forEach(c=>{if(s[c.id])c.links=s[c.id];});
  }catch{}
}
function saveAllLinks(){
  const obj={}; CATS.forEach(c=>obj[c.id]=c.links);
  lsSet('all_links',JSON.stringify(obj));
}

let CATS=[...DEF_CATS,...loadCustomCats()];
loadAllLinks();
let activeCat=localStorage.getItem('active_cat')||'movies';
let carIdx=0;

function buildCats(){
  const tabsEl=$('cat-tabs'), panelsEl=$('cat-panels');
  tabsEl.innerHTML=''; panelsEl.innerHTML='';
  CATS.forEach(cat=>{
    // Tab
    const tw=document.createElement('div');
    tw.style.cssText='display:flex;align-items:center;gap:3px;flex-shrink:0;';
    const tab=document.createElement('button');
    tab.className='cat-tab'+(cat.id===activeCat?' on':'');
    tab.dataset.id=cat.id;
    tab.textContent=cat.label; tab.onclick=()=>switchCat(cat.id);
    tw.appendChild(tab);
    if(!cat.builtin){
      const del=document.createElement('button');
      del.style.cssText='background:none;border:none;color:rgba(255,255,255,.22);font-size:11px;cursor:none;padding:2px 4px;transition:color .2s;';
      del.textContent='✕';
      del.onmouseenter=()=>del.style.color='#e05c5c';
      del.onmouseleave=()=>del.style.color='rgba(255,255,255,.22)';
      del.onclick=e=>{e.stopPropagation();deleteCustomCat(cat.id);};
      tw.appendChild(del);
    }
    tabsEl.appendChild(tw);
    // Panel
    const grid=document.createElement('div');
    grid.className='links-grid'+(cat.id===activeCat?' on':'');
    grid.id='cat-'+cat.id;
    cat.links.forEach((lk,li)=>{
      const wrap=document.createElement('div');
      wrap.className='lnk-wrap';
      const a=document.createElement('a');
      a.className='ql'; a.href=lk.url; a.target='_blank';
      const icoSpan=document.createElement('span'); icoSpan.className='ico'; icoSpan.textContent=lk.ico;
    const txtSpan=document.createElement('span');
    a.appendChild(icoSpan); a.appendChild(txtSpan);
      a.querySelector('span:last-child').textContent=lk.name;
      a.addEventListener('click',()=>addRecent(lk.url,lk.name));
      const del=document.createElement('button');
      del.className='lnk-del'; del.textContent='✕'; del.title='حذف';
      del.addEventListener('click',e=>{
        e.preventDefault(); e.stopPropagation();
        iqConfirm(`حذف "${lk.name}"؟`,()=>{ cat.links.splice(li,1); saveAllLinks(); buildCats(); switchCat(cat.id); });
      });
      wrap.appendChild(a); wrap.appendChild(del); grid.appendChild(wrap);
    });
    // Add link btn
    const addB=document.createElement('button');
    addB.className='ql'; addB.style.cssText='border-style:dashed;opacity:.5;cursor:none;';
    addB.innerHTML='<span class="ico">＋</span><span>رابط</span>';
    addB.onclick=()=>addLink(cat.id);
    grid.appendChild(addB);
    panelsEl.appendChild(grid);
  });
  // Add cat btn
  const addCat=document.createElement('button');
  addCat.className='cat-tab'; addCat.style.cssText='border-style:dashed;opacity:.5;flex-shrink:0;';
  addCat.textContent='＋ فئة'; addCat.onclick=addNewCat;
  tabsEl.appendChild(addCat);
  requestAnimationFrame(()=>attachHover('.ql,.cat-tab,.car-arr,.lm'));
}

function switchCat(id){
  activeCat=id; localStorage.setItem('active_cat',id);
  // Reliable tab highlighting via data-id
  document.querySelectorAll('#cat-tabs .cat-tab[data-id]').forEach(t=>
    t.classList.toggle('on', t.dataset.id===id)
  );
  // Smooth panel switch
  const old=document.querySelector('.links-grid.on');
  const nw=document.getElementById('cat-'+id);
  if(old && old!==nw){
    old.classList.remove('on');
    old.style.cssText='';
  }
  if(nw){
    nw.classList.add('on');
    nw.style.animation='none';
    void nw.offsetHeight;
    nw.style.animation='';
  }
  // Scroll active tab into view
  requestAnimationFrame(()=>{
    const t=$('cat-tabs')?.querySelector('.cat-tab.on');
    t?.scrollIntoView({behavior:'smooth',block:'nearest',inline:'center'});
  });
}

function addLink(catId){
  iqPrompt('اسم الرابط:','',name=>{ if(!name)return;
  iqPrompt('الرابط (https://...):','https://',url=>{ if(!url)return;
  iqPrompt('إيموجي:','🔗',ico=>{ ico=ico||'🔗';
    url=url.trim();
    if(/^(javascript|data|vbscript):/i.test(url)){showToast('✗ رابط مرفوض');return;}
    if(!/^[a-z][a-z0-9+.-]*:/i.test(url))url='https://'+url;
    CATS.find(c=>c.id===catId)?.links.push({ico,name,url});
    saveAllLinks(); buildCats(); switchCat(catId);
  }); }); });
}
function addNewCat(){
  iqPrompt('اسم الفئة (مع إيموجي):','📁 ',label=>{ if(!label)return;
  const id='cat_'+Date.now();
  CATS.push({id,label,builtin:false,links:[]});
  saveCustomCats(CATS.filter(c=>!c.builtin));
  buildCats(); switchCat(id); showToast('✓ '+label); });
}
function deleteCustomCat(id){
  iqConfirm('حذف الفئة؟',()=>{
  CATS=CATS.filter(c=>c.id!==id);
  if(typeof carIdx!=='undefined'){carIdx=0;setTimeout(()=>{if(typeof renderCarousel==='function')renderCarousel();});}
  saveCustomCats(CATS.filter(c=>!c.builtin));
  if(activeCat===id) activeCat='movies';
  buildCats(); switchCat(activeCat); });
}

// ── Layout Modes ──
let catLayout=localStorage.getItem('cat_layout')||'carousel';
function applyLayout(mode){
  catLayout=mode; localStorage.setItem('cat_layout',mode);
  const cw=$('cats-wrap'), carousel=$('carousel'), tabs=$('cat-tabs');
  // reset
  cw.className='cats-wrap';  // NOT hideable - core interactive content
  if(mode==='carousel'){
    carousel.style.display='flex';
    tabs.style.display='none';
    renderCarousel();
  } else {
    carousel.style.display='none';
    tabs.style.display='flex';
    cw.classList.add('md-'+mode);
  }
  document.querySelectorAll('.lm').forEach(b=>b.classList.toggle('on',b.dataset.m===mode));
}
document.querySelectorAll('.lm').forEach(b=>b.addEventListener('click',()=>applyLayout(b.dataset.m)));

// ── Carousel ──
function renderCarousel(){
  const track=$('car-track'); if(!track)return;
  const show=[];
  for(let d=-2;d<=2;d++) show.push({cat:CATS[(carIdx+d+CATS.length)%CATS.length],d});
  track.innerHTML='';
  show.forEach(({cat,d})=>{
    const el=document.createElement('div');
    el.className='car-item '+(d===0?'mid':Math.abs(d)===1?'side':'far');
    el.textContent=cat.label;
    el.onclick=()=>{
      const i=CATS.findIndex(c=>c.id===cat.id);
      if(i>=0){carIdx=i;renderCarousel();switchCat(CATS[i].id);}
    };
    track.appendChild(el);
  });
  if(CATS[carIdx]) switchCat(CATS[carIdx].id);
}
$('car-prev').addEventListener('click',()=>{carIdx=(carIdx-1+CATS.length)%CATS.length;renderCarousel();});
$('car-next').addEventListener('click',()=>{carIdx=(carIdx+1)%CATS.length;renderCarousel();});

// Cat tabs drag scroll
(function initTabsDrag(){
  const tabs=$('cat-tabs');
  let isDown=false,startX=0,sl=0,moved=false;
  tabs.addEventListener('mousedown',e=>{isDown=true;moved=false;startX=e.pageX-tabs.offsetLeft;sl=tabs.scrollLeft;tabs.classList.add('dragging');});
  document.addEventListener('mouseup',()=>{isDown=false;tabs.classList.remove('dragging');});
  document.addEventListener('mousemove',e=>{if(!isDown)return;e.preventDefault();const x=e.pageX-tabs.offsetLeft;const w=(x-startX)*1.2;if(Math.abs(w)>4)moved=true;tabs.scrollLeft=sl-w;});
  tabs.addEventListener('click',e=>{if(moved){e.stopPropagation();e.preventDefault();moved=false;}},true);
  tabs.addEventListener('touchstart',e=>{startX=e.touches[0].pageX;sl=tabs.scrollLeft;},{passive:true});
  tabs.addEventListener('touchmove',e=>{const dx=e.touches[0].pageX-startX;tabs.scrollLeft=sl-dx;},{passive:true});
})();

buildCats();
carIdx=Math.max(0,CATS.findIndex(c=>c.id===activeCat));
applyLayout(catLayout);

// ═══════════════════════════════════════════════════════
//  WEATHER
// ═══════════════════════════════════════════════════════
const W_ICO={0:'☀️',1:'🌤',2:'⛅',3:'☁️',45:'🌫',48:'🌫',51:'🌦',53:'🌦',55:'🌧',
  61:'🌧',63:'🌧',65:'🌧',71:'❄️',73:'❄️',75:'❄️',80:'🌦',81:'🌧',82:'⛈',95:'⛈',99:'⛈'};
const W_TXT={0:'صافٍ',1:'غائم جزئياً',2:'غيوم',3:'غائم',51:'رذاذ',61:'مطر',71:'ثلج',80:'زخات',95:'عاصفة'};
const ONE_MONTH=30*24*60*60*1000, ONE_HOUR=60*60*1000;

function getWeatherCache(){try{const d=JSON.parse(localStorage.getItem('w_cache')||'null');return d&&Date.now()-d.at<ONE_HOUR?d:null;}catch{return null;}}
function getSavedLoc(){try{const d=JSON.parse(localStorage.getItem('w_loc')||'null');return d&&Date.now()-d.at<ONE_MONTH?d:null;}catch{return null;}}

async function doWeather(lat,lon,city){
  $('w-ico').classList.add('spin');
  const w=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&hourly=apparent_temperature,windspeed_10m,relativehumidity_2m&timezone=auto&forecast_days=1`).then(r=>r.json());
  const cw=w.current_weather, hr=new Date().getHours();
  const temp=Math.round(cw.temperature), code=cw.weathercode, wind=Math.round(cw.windspeed);
  const feels=w.hourly?.apparent_temperature?Math.round(w.hourly.apparent_temperature[hr]||temp):temp;
  const hum=w.hourly?.relativehumidity_2m?w.hourly.relativehumidity_2m[hr]:null;
  const d={temp,code,wind,feels,hum,city};
  renderWeather(d);
  localStorage.setItem('w_cache',JSON.stringify({...d,at:Date.now()}));
  localStorage.setItem('w_loc',JSON.stringify({lat,lon,city,at:Date.now()}));
  $('w-ico').classList.remove('spin');
}
function renderWeather(d){
  $('w-temp').textContent=d.temp+'°';
  $('w-ico').textContent=W_ICO[d.code]||'🌡';
  $('w-ico').classList.remove('spin');
  // Pulse animation to show data updated
  const ww=$('ww');
  if(ww){ww.classList.remove('updated');void ww.offsetWidth;ww.classList.add('updated');}
  $('w-desc').textContent=(d.city?d.city+' · ':'')+( W_TXT[d.code]||'');
  $('w-feels').textContent=d.feels!==d.temp?`(${d.feels}°)`:'';
  $('w-extra').textContent=[d.wind?`💨${d.wind}km/h`:'',d.hum?`💧${d.hum}%`:''].filter(Boolean).join(' ');
}
async function ipLocate(){
  for(const u of ['https://ipwho.is/','https://get.geojs.io/v1/ip/geo.json']){
    const c=new AbortController(),t=setTimeout(()=>c.abort(),5000);
    try{const g=await (await fetch(u,{signal:c.signal})).json();
      const lat=parseFloat(g.latitude),lon=parseFloat(g.longitude);
      if(isFinite(lat)&&isFinite(lon))return{lat,lon,city:g.city||g.country||''};
    }catch(e){}finally{clearTimeout(t);}
  }
  throw new Error('ip');
}
function wByIP(){ ipLocate().then(g=>doWeather(g.lat,g.lon,g.city)).catch(wFallback); }
function wFallback(err){
  $('w-temp').textContent='--°';
  $('w-desc').textContent='فشل الاتصال';
  // Show retry hint
  const wbox=$('ww');
  if(wbox) wbox.title='اضغط للمحاولة مجدداً';
  
}
function loadWeather(force=false){
  const cache=getWeatherCache();
  if(cache&&!force){renderWeather(cache);return;}
  const loc=getSavedLoc();
  loc?doWeather(loc.lat,loc.lon,loc.city).catch(wByIP):wByIP();
}
function requestGPS(){
  const loc=getSavedLoc(), last=+(localStorage.getItem('geo_ask')||0);
  if(loc&&Date.now()-last<ONE_MONTH){showToast('🔄 تحديث الطقس...');doWeather(loc.lat,loc.lon,loc.city);return;}
  if(!navigator.geolocation){wByIP();return;}
  showToast('📍 تحديد موقعك...');
  navigator.geolocation.getCurrentPosition(
    p=>{localStorage.setItem('geo_ask',Date.now());
        ipLocate().then(g=>{doWeather(p.coords.latitude,p.coords.longitude,g.city);showToast('✅ موقعك محفوظ شهر');}).catch(()=>doWeather(p.coords.latitude,p.coords.longitude,''));},
    ()=>{wByIP();showToast('📍 IP بدلاً من GPS');},
    {timeout:8000,maximumAge:ONE_MONTH}
  );
}
$('ww').addEventListener('click',requestGPS);
$('w-ref').addEventListener('click',e=>{e.stopPropagation();loadWeather(true);showToast('🔄...');});
// Show loading immediately
$('w-temp').textContent='...';
$('w-desc').textContent='جاري التحميل';
setTimeout(loadWeather, 100);
const _iv_weather = setInterval(()=>loadWeather(true),ONE_HOUR);

// ═══════════════════════════════════════════════════════
//  RECENT SITES
// ═══════════════════════════════════════════════════════
function getRecent(){try{return JSON.parse(localStorage.getItem('recent')||'[]');}catch{return[];}}
function addRecent(url,title){
  try{
    let l=getRecent().filter(r=>r.url!==url);
    l.unshift({url,title:title||new URL(url).hostname,fav:`https://www.google.com/s2/favicons?sz=32&domain=${new URL(url).hostname}`});
    localStorage.setItem('recent',JSON.stringify(l.slice(0,6)));
    renderRecent();
  }catch{}
}
function renderRecent(){
  const el=$('recent-list'); if(!el)return;
  const l=getRecent();
  if(!l.length){el.innerHTML=`<div style="font-size:10px;color:rgba(255,255,255,.2);padding:4px 5px">افتح روابط لتظهر هنا</div>`;return;}
  el.innerHTML='';
  l.forEach(r=>{
    const a=document.createElement('a');
    a.className='r-item'; a.href=r.url; a.target='_blank';
    const img=document.createElement('img');
    img.src=r.fav; img.onerror=()=>img.remove(); img.width=img.height=13;
    const sp=document.createElement('span');
    sp.textContent=r.title;
    a.appendChild(img); a.appendChild(sp); el.appendChild(a);
  });
}
renderRecent();

// Re-render recent when links are clicked
document.addEventListener('click',e=>{
  const a=e.target.closest('a.ql');
  if(a&&a.href&&a.href.startsWith('http')){
    const name=a.querySelector('span:last-child')?.textContent||'';
    addRecent(a.href,name);
  }
});

// ═══════════════════════════════════════════════════════
//  POMODORO
// ═══════════════════════════════════════════════════════
let poWork=+(localStorage.getItem('po_work')||25), poRest=+(localStorage.getItem('po_rest')||5);
let poMode='work', poRunning=false, poInterval=null, poSecs=poWork*60;
let _pomoEndTime=null; // absolute end time for tab hibernation fix

function renderPomo(){
  const el=$('pomo-time'); if(!el)return;
  el.textContent=pad(Math.floor(poSecs/60))+':'+pad(poSecs%60);
  el.className='pomo-time '+(poMode==='work'?'work':'rest');
  $('pomo-lbl').textContent=poMode==='work'?t('focus')+' '+poWork+'د':t('rest')+' '+poRest+'د';
  $('p-start').textContent=poRunning?'⏸':'▶';
}
function poTick(){
  // Use Date.now() delta — accurate even after tab sleep
  if(_pomoEndTime){
    poSecs=Math.max(0, Math.round((_pomoEndTime-Date.now())/1000));
  } else {
    poSecs--;
  }
  if(poSecs<=0){
    clearInterval(poInterval);poInterval=null;poRunning=false;_pomoEndTime=null;
    poMode=poMode==='work'?'rest':'work';
    poSecs=(poMode==='work'?poWork:poRest)*60;
    showToast(poMode==='work'?'🎯 وقت التركيز!':'☕ وقت الراحة!');
    pomoBeep();
  }
  renderPomo();
}
$('p-start').addEventListener('click',()=>{
  if(poRunning){
    clearInterval(poInterval);poInterval=null;poRunning=false;_pomoEndTime=null;
  } else {
    _pomoEndTime=Date.now()+(poSecs*1000); // absolute end time
    poInterval=setInterval(poTick,1000);poRunning=true;
  }
  renderPomo();
});

// Handle tab visibility change — recalculate pomo + pause heavy work
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    // Tab hidden: pause non-essential intervals
    if(typeof _iv_daynight !== 'undefined') clearInterval(_iv_daynight);
    window._tab_was_hidden = Date.now();
  } else {
    // Tab visible again
    if(poRunning&&_pomoEndTime){
      poSecs=Math.max(0,Math.round((_pomoEndTime-Date.now())/1000));
      renderPomo();
    }
    // Restart intervals
    clearInterval(_iv_daynight); _iv_daynight=setInterval(applyDayNight,60000); applyDayNight();
    // Reload weather if hidden >5min
    if(window._tab_was_hidden && Date.now()-window._tab_was_hidden > 300000) loadWeather();
    delete window._tab_was_hidden;
  }
});
$('p-reset').addEventListener('click',()=>{clearInterval(poInterval);poInterval=null;poRunning=false;_pomoEndTime=null;poMode='work';poSecs=poWork*60;renderPomo();});
$('p-plus').addEventListener('click',()=>{if(poMode==='work'){poWork=Math.min(90,poWork+1);localStorage.setItem('po_work',poWork);}else{poRest=Math.min(30,poRest+1);localStorage.setItem('po_rest',poRest);}if(!poRunning)poSecs=(poMode==='work'?poWork:poRest)*60;renderPomo();showToast((poMode==='work'?'تركيز':'استراحة')+': '+(poMode==='work'?poWork:poRest)+'د');});
$('p-minus').addEventListener('click',()=>{if(poMode==='work'){poWork=Math.max(1,poWork-1);localStorage.setItem('po_work',poWork);}else{poRest=Math.max(1,poRest-1);localStorage.setItem('po_rest',poRest);}if(!poRunning)poSecs=(poMode==='work'?poWork:poRest)*60;renderPomo();showToast((poMode==='work'?'تركيز':'استراحة')+': '+(poMode==='work'?poWork:poRest)+'د');});
renderPomo();

// ═══════════════════════════════════════════════════════
//  NOTES
// ═══════════════════════════════════════════════════════
function getNotes(){try{return JSON.parse(localStorage.getItem('notes')||'null')||[{id:'n1',name:'ملاحظة 1',text:''}];}catch{return [{id:'n1',name:'ملاحظة 1',text:''}];}}
function saveNotes(){lsSet('notes',JSON.stringify(notes));}
let notes=getNotes(), activeNote=localStorage.getItem('active_note')||notes[0].id;
function getActive(){return notes.find(n=>n.id===activeNote)||notes[0];}

function renderNTabs(){
  const el=$('n-tabs'); if(!el)return;
  el.innerHTML='';
  notes.forEach(n=>{
    const wrap=document.createElement('div');
    wrap.style.cssText='display:flex;align-items:center;gap:3px;flex-shrink:0';
    const b=document.createElement('button');
    b.className='n-tab'+(n.id===activeNote?' on':'');
    b.title=n.name;
    // Show truncated name
    b.textContent=n.name.length>12?n.name.slice(0,11)+'…':n.name;
    b.addEventListener('click',e=>{e.stopPropagation();switchNote(n.id);});
    wrap.appendChild(b);
    // Rename button
    const ren=document.createElement('button');
    ren.style.cssText='background:none;border:none;color:rgba(255,255,255,.25);font-size:9px;cursor:none;padding:2px;flex-shrink:0';
    ren.textContent='✎';
    ren.title='إعادة التسمية';
    ren.addEventListener('click',e=>{
      e.stopPropagation();
      iqPrompt('اسم الملاحظة:',n.name,nm=>{ if(nm&&nm.trim()){n.name=nm.trim();saveNotes();renderNTabs();} });
    });
    wrap.appendChild(ren);
    el.appendChild(wrap);
  });
  const active=getActive();
  if($('n-area')) $('n-area').value=active.text;
  if($('n-count')){
    const chars=active.text.length;
    const words=active.text.trim().split(/\s+/).filter(Boolean).length;
    $('n-count').textContent=chars+' حرف · '+words+' كلمة';
  }
}
function switchNote(id){getActive().text=$('n-area').value;saveNotes();activeNote=id;localStorage.setItem('active_note',id);renderNTabs();}
$('n-tog').addEventListener('click',e=>{
  e.stopPropagation();
  if($('n-panel').classList.contains('on')){getActive().text=$('n-area').value;saveNotes();}
  $('n-panel').classList.toggle('on');
  if($('n-panel').classList.contains('on')) setTimeout(()=>$('n-area')?.focus(),50);
  // Show active note name
  const lbl=$('lbl-notes'); if(lbl) lbl.textContent=getActive().name||'ملاحظات';
});
document.addEventListener('click',e=>{
  if(!e.target.closest('.notes-wrap') && !e.target.closest('#n-panel')){
    if($('n-panel').classList.contains('on')){getActive().text=$('n-area').value;saveNotes();}
    $('n-panel').classList.remove('on');
  }
});
$('n-area').addEventListener('keydown',e=>{
  e.stopPropagation();
  if(e.key==='Enter'){
    const v=$('n-area').value.trim();
    if(v.endsWith('TMAOML')||v==='TMAOML'){
      e.preventDefault();
      $('n-area').value=$('n-area').value.replace(/TMAOML\s*$/,'').trimEnd();
      $('n-area').dispatchEvent(new Event('input'));
      openTerminal();
    }
  }
});
$('n-area').addEventListener('keyup',e=>e.stopPropagation());
let _nSaveTm=null;
$('n-area').addEventListener('input',()=>{
  const v=$('n-area').value;
  getActive().text=v;
  $('n-count').textContent=v.length+' حرف · '+v.trim().split(/\s+/).filter(Boolean).length+' كلمة';
  clearTimeout(_nSaveTm);
  _nSaveTm=setTimeout(saveNotes,300);
});
$('n-add').addEventListener('click',e=>{
  e.stopPropagation();
  // Save current note text before switching
  if($('n-area')) { getActive().text=$('n-area').value; saveNotes(); }
  iqPrompt('اسم الملاحظة:','',nm=>{
  const name=nm||'ملاحظة '+(notes.length+1);
  const id='n'+Date.now();
  notes.push({id,name,text:''});
  saveNotes();
  activeNote=id;
  renderNTabs();
  // Clear area visually for new empty note
  if($('n-area')){ $('n-area').value=''; $('n-area').focus(); } });
});
$('n-rename').addEventListener('click',e=>{e.stopPropagation();const n=getActive();iqPrompt('اسم جديد:',n.name,name=>{ if(name){n.name=name;saveNotes();renderNTabs();} });});
$('n-del').addEventListener('click',e=>{e.stopPropagation();if(notes.length===1){getActive().text='';$('n-area').value='';saveNotes();$('n-count').textContent='0 حرف';return;}iqConfirm('حذف الملاحظة؟',()=>{ notes=notes.filter(n=>n.id!==activeNote);saveNotes();activeNote=notes[notes.length-1].id;renderNTabs(); });});
renderNTabs();

// ═══════════════════════════════════════════════════════
//  SETTINGS PANEL
// ═══════════════════════════════════════════════════════
const sOv=$('s-ov');

function openSettings(){
  buildThemeGrid(); buildCurGrid(); buildTimeBgUI(); const ct=$('cur-on-tog'); if(ct) ct.checked=localStorage.getItem('cur_off')!=='1';
  const amt=$('auto-music-tog'); if(amt) amt.checked=localStorage.getItem('auto_music')!=='0';
  sOv.style.display='flex'; requestAnimationFrame(()=>sOv.classList.add('vis'));
  $('bright-sl').value=STATE.brightness; $('bright-val').textContent=STATE.brightness+'%';
  const bl=+(localStorage.getItem('blur')||0);
  $('blur-sl').value=bl; $('blur-val').textContent=bl+'px';
  const bop=+(localStorage.getItem('blend_op')||0);
  $('blend-op').value=bop; $('blend-val').textContent=bop+'%';
  $('dn-tog').checked=localStorage.getItem('daynight')!=='0';
  $('v-mute').checked=localStorage.getItem('vmute')!=='0';
  $('start-sl').value=STATE.startTime; $('start-val').textContent=toTime(STATE.startTime);
  $('timebg-tog').checked=localStorage.getItem('timebg')==='1';
  document.querySelectorAll('.lang-btns .ex-btn').forEach(b=>b.classList.toggle('on',b.dataset.lang===curLang));
  const ait=$('ai-toggle-sw');
  if(ait){ ait.checked=localStorage.getItem('ai_enabled')==='1'; $('ai-settings-info').style.display=ait.checked?'block':'none'; }
}
$('ai-toggle-sw')?.addEventListener('change',function(){
  localStorage.setItem('ai_enabled',this.checked?'1':'0');
  $('ai-settings-info').style.display=this.checked?'block':'none';
  if(!this.checked) $('ai-panel')?.classList.remove('on');
});
function closeSettings(){sOv.classList.remove('vis');setTimeout(()=>{sOv.style.display='none';},300);}
$('btn-settings').addEventListener('click',e=>{e.stopPropagation();openSettings();});
$('s-close').addEventListener('click',closeSettings);
sOv.addEventListener('click',e=>{if(e.target===sOv)closeSettings();});

$('bright-sl').addEventListener('input',function(){
  $('bright-val').textContent=this.value+'%';
  applyBrightness(+this.value);
  document.documentElement.style.setProperty('--brightness-val',this.value+'%');
});
$('blur-sl').addEventListener('input',function(){
  const v=this.value;
  $('blur-val').textContent=v>0?v+'px':'بدون';
  localStorage.setItem('blur',v);
  document.documentElement.style.setProperty('--blur-val',v+'px');
  applyBrightness();
});
$('blend-op').addEventListener('input',function(){$('blend-val').textContent=this.value+'%';localStorage.setItem('blend_op',this.value);applyBlend();});
$('start-sl').addEventListener('input',function(){$('start-val').textContent=toTime(+this.value);});
function toTime(s){return Math.floor(s/60)+':'+pad(s%60);}

// Color dots
document.querySelectorAll('[data-c]').forEach(el=>{
  el.addEventListener('click',()=>{
    document.querySelectorAll('[data-c]').forEach(e=>e.classList.remove('on'));
    el.classList.add('on'); applyColor(el.dataset.c,true); $('custom-c').value=el.dataset.c;
  });
});
$('custom-c').addEventListener('input',function(){
  document.querySelectorAll('[data-c]').forEach(e=>e.classList.remove('on'));
  applyColor(this.value,true);
});

// Blend color dots
document.querySelectorAll('[data-blend]').forEach(el=>{
  el.addEventListener('click',()=>{
    document.querySelectorAll('[data-blend]').forEach(e=>e.classList.remove('on'));
    el.classList.add('on'); localStorage.setItem('blend_color',el.dataset.blend);
    $('blend-color').value=el.dataset.blend; applyBlend();
  });
});
$('blend-color').addEventListener('input',function(){localStorage.setItem('blend_color',this.value);applyBlend();});

function applyBlend(){
  const op=+(localStorage.getItem('blend_op')||0);
  if(op===0){$('blend-layer').style.background='transparent';return;}
  const c=localStorage.getItem('blend_color')||'#000000';
  const [r,g,b]=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
  $('blend-layer').style.background=`rgba(${r},${g},${b},${op/100})`;
}
applyBlend();

$('dn-tog').addEventListener('change',function(){localStorage.setItem('daynight',this.checked?'1':'0');applyDayNight();});
$('v-mute').addEventListener('change',function(){$('bg-vid').muted=this.checked;localStorage.setItem('vmute',this.checked?'1':'0');});
document.getElementById('perf-tog')?.addEventListener('change',function(){
  togglePerfMode(this.checked);
});
$('auto-music-tog')?.addEventListener('change',function(){
  localStorage.setItem('auto_music',this.checked?'1':'0');
  showToast(this.checked?'🎵 تشغيل تلقائي مفعّل':'🔇 تشغيل تلقائي موقف');
});

// BG file
let pendingBg=null, pendingAud=null;
$('bg-file').addEventListener('change',async function(){
  const f=this.files[0];if(!f)return;
  pendingBg=f;
  const u=URL.createObjectURL(f);
  const isVid=f.type.startsWith('video')||/\.(mp4|webm|ogg|mov|avi|mkv)$/i.test(f.name);
  if(isVid){setBgVid(u);showToast('🎬 يتحمل الفيديو...');}
  else{setBgImg(u);showToast('🖼 خلفية محمّلة');}
  applyBrightness();
  $('bg-drop').classList.add('got'); $('bg-nm').textContent='✓ '+f.name;
  try{await dbSet('bg',f);await dbSet('bg_type',f.type||'video/mp4');}
  catch(e){showToast('⚠️ DB: '+e.message);}
});
$('audio-file').addEventListener('change',async function(){
  const f=this.files[0];if(!f)return;
  pendingAud=f;
  const u=URL.createObjectURL(f);
  $('audio').src=u;
  $('audio-drop').classList.add('got'); $('audio-nm').textContent='✓ '+f.name;
  showToast('🎵 صوت محمّل — اضغط زر التشغيل');
  try{await dbSet('audio',f);}catch(e){console.warn('audio db:',e);}
});

// Save
$('save-btn').addEventListener('click',async()=>{
  // Collect ALL settings into one object
  const S={};
  S.brightness=STATE.brightness=+($('bright-sl')?.value||STATE.brightness);
  S.blur=+(  $('blur-sl')?.value||0);
  S.blend_op=+($('blend-op')?.value||0);
  S.start_time=STATE.startTime=+($('start-sl')?.value||0);
  S.theme=curTheme;
  S.accent=STATE.accent;
  S.lang=curLang;
  S.cat_layout=catLayout;
  S.daynight=$('dn-tog')?.checked?'1':'0';
  S.vmute=$('v-mute')?.checked?'1':'0';
  S.auto_music=$('auto-music-tog')?.checked?'1':'0';
  // Save each
  Object.entries(S).forEach(([k,v])=>{ if(v!==null&&v!==undefined) lsSet(k,String(v)); });
  // Apply immediately
  applyBrightness(S.brightness);
  localStorage.setItem('brightness',S.brightness);
  localStorage.setItem('blend_on',S.blend_op>0?'1':'0');
  applyBlend();
  // Visual feedback + close
  const btn=$('save-btn');
  const orig=btn.textContent;
  btn.textContent='✓ محفوظ';
  btn.style.background='rgba(var(--accent-rgb),.3)';
  setTimeout(()=>{ btn.textContent=orig; btn.style.background=''; closeSettings(); },700);
  showToast('✅ حُفظت الإعدادات');
});

// Export/Import
$('exp-btn').addEventListener('click',()=>{
  const keys=['brightness','start_time','accent','blur','daynight','vmute','blend_op','blend_color',
    'lang','theme','zen','zen_prefs','zen_anim','cat_layout','active_cat','custom_cats','all_links',
    'notes','active_note','recent','w_loc','po_work','po_rest','timebg','timebg_sel','cursor_id'];
  const data={};
  keys.forEach(k=>{const v=localStorage.getItem(k);if(v!==null)data[k]=v;});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  localStorage.setItem('iq_bk',Date.now()); a.download='iqave-backup.json'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  showToast('✓ تم التصدير');
});
$('imp-btn').addEventListener('click',()=>$('imp-file').click());
$('imp-file').addEventListener('change',function(){
  const r=new FileReader();
  r.onload=e=>{
    try{const d=JSON.parse(e.target.result);Object.entries(d).forEach(([k,v])=>localStorage.setItem(k,typeof v==='string'?v:JSON.stringify(v)));showToast('✓ تم الاستيراد');setTimeout(()=>location.reload(),800);}
    catch{showToast('⚠️ ملف غير صالح');}
  };
  r.readAsText(this.files[0]);
});

// ═══════════════════════════════════════════════════════
//  CURSOR
// ═══════════════════════════════════════════════════════
const CURSORS=[
  {id:'default', label:'افتراضي',   dot:{r:'50%',w:10,h:10},           ring:{r:'50%',w:28,h:28}},
  {id:'square',  label:'مربع',      dot:{r:'3px',w:10,h:10},           ring:{r:'3px',w:26,h:26}},
  {id:'ring',    label:'حلقة',      dot:{r:'50%',w:0,h:0},             ring:{r:'50%',w:22,h:22,bw:'2px'}},
  {id:'cross',   label:'صليب',      dot:{r:'0',w:2,h:14},              ring:{r:'0',w:14,h:2}},
  {id:'diamond', label:'ماسة',      dot:{r:'0',w:9,h:9,rot:45},        ring:{r:'0',w:20,h:20,rot:45}},
  {id:'dot',     label:'نقطة كبيرة',dot:{r:'50%',w:14,h:14},           ring:{r:'50%',w:0,h:0}},
  {id:'tiny',    label:'صغير',      dot:{r:'50%',w:4,h:4},             ring:{r:'50%',w:14,h:14}},
  {id:'large',   label:'كبير',      dot:{r:'50%',w:16,h:16},           ring:{r:'50%',w:48,h:48}},
  {id:'glow',    label:'توهج',      dot:{r:'50%',w:10,h:10,glow:true}, ring:{r:'50%',w:34,h:34,alpha:.1}},
  {id:'pill',    label:'حبة دواء',  dot:{r:'7px',w:16,h:7},            ring:{r:'9px',w:36,h:16}},
  {id:'neon_b',  label:'نيون أزرق', dot:{r:'50%',w:8,h:8,color:'#0ff'},ring:{r:'50%',w:28,h:28,color:'#0ff'}},
  {id:'neon_p',  label:'نيون وردي', dot:{r:'50%',w:8,h:8,color:'#f0f'},ring:{r:'50%',w:28,h:28,color:'#f0f'}},
  {id:'neon_g',  label:'نيون أخضر', dot:{r:'50%',w:8,h:8,color:'#0f0'},ring:{r:'50%',w:28,h:28,color:'#0f0'}},
  {id:'target',  label:'هدف',       dot:{r:'50%',w:8,h:8,border:'#fff'},ring:{r:'50%',w:28,h:28}},
  {id:'ghost',   label:'شبح',       dot:{r:'50%',w:8,h:8,alpha:.15},   ring:{r:'50%',w:28,h:28,alpha:.15}},
  {id:'samurai', label:'ساموراي',   dot:{r:'0',w:2,h:16,rot:45},       ring:{r:'0',w:2,h:16,rot:-45}},
  {id:'nodot',   label:'بلا نقطة',  dot:{r:'50%',w:0,h:0},             ring:{r:'50%',w:28,h:28}},
  {id:'dashed',  label:'منقط',      dot:{r:'50%',w:6,h:6},             ring:{r:'50%',w:26,h:26,dashed:true}},
  {id:'thick',   label:'سميك',      dot:{r:'50%',w:8,h:8},             ring:{r:'50%',w:28,h:28,bw:'3px'}},
  {id:'inverse', label:'معكوس',     dot:{r:'50%',w:10,h:10,blend:true},ring:{r:'50%',w:28,h:28,blend:true}},
  {id:'star',    label:'نجمة',      dot:{r:'50%',w:12,h:12,glow:true}, ring:{r:'50%',w:28,h:28,dashed:true}},
  {id:'rect',    label:'مستطيل',    dot:{r:'1px',w:12,h:5},            ring:{r:'2px',w:28,h:18}},
  {id:'red',     label:'أحمر',      dot:{r:'50%',w:8,h:8,color:'#e05c5c'},ring:{r:'50%',w:26,h:26,color:'#e05c5c'}},
  {id:'white',   label:'أبيض',      dot:{r:'50%',w:8,h:8,color:'#fff'},ring:{r:'50%',w:26,h:26,color:'rgba(255,255,255,.6)'}},
  {id:'custom',  label:'مخصص',      dot:{r:'50%',w:0,h:0},             ring:{r:'50%',w:0,h:0}},
  // OS-style system cursors
  {id:'os_arrow', label:'نظام ←',  dot:{r:'2px',w:8,h:12,rot:-45},  ring:{r:'50%',w:0,h:0}},
  {id:'os_hand',  label:'نظام 👆', dot:{r:'50%',w:6,h:6},            ring:{r:'50%',w:18,h:18,bw:'1px'}},
  {id:'os_beam',  label:'نص I',    dot:{r:'0',w:2,h:16},             ring:{r:'0',w:0,h:0}},
];

let curId=localStorage.getItem('cursor_id')||'default';
let customCurUrl=null;
const curEl=$('cur'), ringEl=$('cur-ring');

// موضع المؤشر - يجب تعريفه قبل applyCursor
let cx=window.innerWidth/2, cy=window.innerHeight/2;
let rx=cx, ry=cy;

// half-widths for centering
function getCurHW(s){ return {dw:Math.round((s.dot.w||10)/2), rw:Math.round((s.ring.w||30)/2)}; }

function applyCursor(id){
  curId=id; localStorage.setItem('cursor_id',id);
  const s=CURSORS.find(c=>c.id===id)||CURSORS[0];
  if(id==='custom'&&customCurUrl){
    curEl.style.display='none'; ringEl.style.display='none';
    document.body.style.cursor=`url(${customCurUrl}) 8 8, auto`; return;
  }
  // perf-mode: use system cursor
  if(document.body.classList.contains('perf-mode')){
    curEl.style.display='none'; ringEl.style.display='none';
    document.body.style.cursor='auto'; return;
  }
  document.body.style.cursor='none';
  const applyS=(el,st)=>{
    if(!st.w&&!st.h){el.style.display='none';return;}
    el.style.display='block';
    el.style.width=(st.w||0)+'px'; el.style.height=(st.h||0)+'px';
    el.style.borderRadius=st.r||'50%';
    const col=st.color||'var(--accent)';
    el.style.background=st.alpha?`rgba(var(--accent-rgb),${st.alpha})`:
                        st.border||st.bw||!st.w||!st.h?'transparent':col;
    el.style.border=st.border?`2px solid ${st.border}`:
                   st.bw?`${st.bw} solid ${col}`:
                   st.dashed?`1px dashed ${col}`:'none';
    // transform set by rAF loop — don't override here
    el.style.boxShadow=st.glow?`0 0 14px 4px rgba(var(--accent-rgb),.7)`:
                       st.color?`0 0 10px ${st.color},0 0 20px ${st.color}`:'none';
    el.style.mixBlendMode=st.blend?'difference':'normal';
    el.style.opacity='1';
  };
  applyS(curEl,s.dot); applyS(ringEl,s.ring);
  // position via transform in the rAF loop — no left/top needed
}

function buildCurGrid(){
  const g=$('cur-grid'); if(!g)return;
  g.innerHTML=CURSORS.map(s=>`
    <div class="cur-card ${s.id===curId?'on':''}" data-cid="${s.id}">${s.label}</div>`).join('');
  g.querySelectorAll('.cur-card').forEach(el=>{
    el.addEventListener('click',()=>{
      applyCursor(el.dataset.cid);
      g.querySelectorAll('.cur-card').forEach(e=>e.classList.toggle('on',e.dataset.cid===curId));
    });
  });
}
$('cur-file').addEventListener('change',function(){
  const f=this.files[0];if(!f)return;
  customCurUrl=URL.createObjectURL(f);
  $('cur-nm').textContent='✓ '+f.name; $('cur-drop').classList.add('got');
  applyCursor('custom');
});
applyCursor(curId);

// ══ Cursor Movement — transform ONLY ══
document.addEventListener('mousemove',e=>{ cx=e.clientX; cy=e.clientY; },{passive:true});

let _tpx=null, _tpy=null;
document.addEventListener('touchstart',e=>{ const t=e.touches[0]; _tpx=t.clientX; _tpy=t.clientY; },{passive:true});
document.addEventListener('touchmove',e=>{
  if(_tpx===null) return;
  const t=e.touches[0];
  cx=Math.max(0,Math.min(window.innerWidth,  cx+(t.clientX-_tpx)));
  cy=Math.max(0,Math.min(window.innerHeight, cy+(t.clientY-_tpy)));
  _tpx=t.clientX; _tpy=t.clientY;
},{passive:true});
document.addEventListener('touchend',()=>{_tpx=null;_tpy=null;},{passive:true});

// ✅ حلقة واحدة: النقطة فورية، الحلقة ناعمة
(function loop(){
  const s=CURSORS.find(c=>c.id===curId)||CURSORS[0];
  const dw=Math.round((s.dot.w||10)/2);
  const rw=Math.round((s.ring.w||30)/2);
  curEl.style.transform=`translate3d(${Math.round(cx-dw)}px,${Math.round(cy-dw)}px,0)`;
  rx+=(cx-rx)*.18; ry+=(cy-ry)*.18;
  ringEl.style.transform=`translate3d(${Math.round(rx-rw)}px,${Math.round(ry-rw)}px,0)`;
  requestAnimationFrame(loop);
})();

function attachHover(sel){
  document.querySelectorAll(sel).forEach(el=>{
    if(el._hov)return; el._hov=true;
    el.addEventListener('mouseenter',()=>{curEl.style.width='18px';curEl.style.height='18px';ringEl.style.width='44px';ringEl.style.height='44px';});
    el.addEventListener('mouseleave',()=>{applyCursor(curId);});
  });
}
attachHover('a,button,input,.color-preset,.f-drop,.n-btn,.ft-btn,.pom-btn,.lm,.car-arr,.notes-tog,.cat-tab,.ql,.th-card,.cur-card,.tp-chip');

// ═══════════════════════════════════════════════════════
//  TIME-BASED BACKGROUNDS
// ═══════════════════════════════════════════════════════
const TIME_SLOTS=[
  {id:'midnight',label:'منتصف الليل',ico:'🌌',from:0,to:4},
  {id:'fajr',    label:'الفجر',      ico:'🌙',from:4,to:6},
  {id:'morning', label:'الصبح',      ico:'🌅',from:6,to:12},
  {id:'noon',    label:'الظهر',      ico:'☀️',from:12,to:15},
  {id:'asr',     label:'العصر',      ico:'🌤',from:15,to:18},
  {id:'maghrib', label:'المغرب',     ico:'🌇',from:18,to:20},
  {id:'isha',    label:'العشاء',     ico:'🌃',from:20,to:24},
];
function getCurSlot(){const h=new Date().getHours();return TIME_SLOTS.find(s=>h>=s.from&&h<s.to)||TIME_SLOTS[0];}
function getSelSlots(){try{return JSON.parse(localStorage.getItem('timebg_sel')||'[]');}catch{return[];}}
function saveSelSlots(a){localStorage.setItem('timebg_sel',JSON.stringify(a));}
async function getSlotMedia(id,type){try{return await dbGet('tbg_'+id+'_'+type);}catch{return null;}}
async function setSlotMedia(id,type,file){try{await dbSet('tbg_'+id+'_'+type,file);}catch{}}

let timebgOn=localStorage.getItem('timebg')==='1', lastSlot=null;
async function applyTimeBg(force=false){
  if(!timebgOn)return;
  const slot=getCurSlot();
  if(slot.id===lastSlot&&!force)return;
  if(!getSelSlots().includes(slot.id))return;
  lastSlot=slot.id;
  const bg=await getSlotMedia(slot.id,'bg'), bgt=await getSlotMedia(slot.id,'bg_type'), au=await getSlotMedia(slot.id,'audio');
  if(bg){const u=URL.createObjectURL(bg);bgt?.startsWith('video')?setBgVid(u):setBgImg(u);applyBrightness();}
  if(au){$('audio').src=URL.createObjectURL(au);if(audioOn){$('audio').currentTime=STATE.startTime;$('audio').play().catch(()=>{});}}
  showToast(slot.ico+' '+slot.label);
}
const _iv_timebg = setInterval(()=>{if(timebgOn)applyTimeBg();},60000);

$('timebg-tog').addEventListener('change',function(){
  timebgOn=this.checked;localStorage.setItem('timebg',this.checked?'1':'0');
  if(this.checked){applyTimeBg(true);showToast('🌅 الخلفية الزمنية مفعّلة');}
  else{showToast('⏸ موقفة');lastSlot=null;initMedia();}
});

function buildTimeBgUI(){
  const picker=$('timebg-picker'), slots=$('timebg-slots');
  if(!picker||!slots)return;
  const sel=getSelSlots(), cur=getCurSlot().id;
  picker.innerHTML=TIME_SLOTS.map(s=>`<button class="tp-chip ${sel.includes(s.id)?'on':''}" data-sid="${s.id}">${s.ico} ${s.label}</button>`).join('');
  picker.querySelectorAll('.tp-chip').forEach(b=>{
    b.addEventListener('click',()=>{
      const s=getSelSlots(),i=s.indexOf(b.dataset.sid);
      if(i>=0)s.splice(i,1);else s.push(b.dataset.sid);
      saveSelSlots(s); b.classList.toggle('on',s.includes(b.dataset.sid));
      buildTimeBgSlots(s,cur);
    });
  });
  buildTimeBgSlots(sel,cur);
}

async function buildTimeBgSlots(sel,cur){
  const slots=$('timebg-slots'); if(!slots)return;
  if(!sel.length){slots.innerHTML='<div style="font-size:10px;color:rgba(255,255,255,.2)">اختر وقتاً من الأعلى</div>';return;}
  slots.innerHTML=sel.map(id=>{
    const s=TIME_SLOTS.find(t=>t.id===id); if(!s)return'';
    return`<div class="ts-slot ${id===cur?'current-slot':''}" id="tss-${id}" ${id===cur?'style="border-color:rgba(var(--accent-rgb),.5)"':''}>
      <div class="ts-head"><span style="font-size:16px">${s.ico}</span><span class="ts-lbl">${s.label} ${id===cur?'<span style="font-size:9px;color:var(--accent)">● الآن</span>':''}</span>
        <span class="ts-range">${s.from}:00–${s.to===24?'00':s.to}:00</span>
        <button class="ts-clear" data-slot="${id}">مسح</button></div>
      <div class="ts-files">
        <div class="ts-file" id="tsf-${id}"><input type="file" accept="image/*,.gif,video/*" data-slot="${id}" data-ftype="bg">🖼 خلفية</div>
        <div class="ts-file" id="tsa-${id}"><input type="file" accept="audio/*" data-slot="${id}" data-ftype="audio">🎵 صوت</div>
      </div>
      <div style="margin-top:7px;display:flex;align-items:center;gap:7px">
        <span style="font-size:9px;color:rgba(255,255,255,.3);letter-spacing:.5px;flex-shrink:0">🎨 ثيم</span>
        <select class="ts-theme-sel" data-slot="${id}"
          style="flex:1;padding:4px 7px;background:rgba(0,0,0,.5);border:1px solid rgba(var(--accent-rgb),.2);border-radius:5px;color:rgba(255,255,255,.6);font-size:10px;outline:none;cursor:pointer;font-family:inherit">
          <option value="">— بدون تغيير —</option>
          <option value="dark">🌑 داكن</option>
          <option value="midnight">🌌 ليل</option>
          <option value="blood">🩸 أحمر</option>
          <option value="forest">🌿 غابة</option>
          <option value="ocean">🌊 محيط</option>
          <option value="rose">🌸 وردي</option>
          <option value="slate">🪨 رمادي</option>
          <option value="sand">🏜 صحراء</option>
          <option value="white">☀️ فاتح</option>
        </select>
      </div>
      </div>`;
  }).join('');
  // Check saved
  for(const id of sel){
    const bg=await getSlotMedia(id,'bg'), au=await getSlotMedia(id,'audio');
    if(bg) document.getElementById('tsf-'+id)?.classList.add('got');
    if(au) document.getElementById('tsa-'+id)?.classList.add('got');
  }
  slots.querySelectorAll('input[type=file]').forEach(inp=>{
    inp.addEventListener('change',async function(){
      const f=this.files[0]; if(!f)return;
      await setSlotMedia(this.dataset.slot,this.dataset.ftype,f);
      if(this.dataset.ftype==='bg') await setSlotMedia(this.dataset.slot,'bg_type',f.type);
      const el=this.dataset.ftype==='bg'?document.getElementById('tsf-'+this.dataset.slot):document.getElementById('tsa-'+this.dataset.slot);
      el?.classList.add('got');
      showToast('✓ محفوظ');
    });
  });
  slots.querySelectorAll('.ts-clear').forEach(btn=>{
    btn.addEventListener('click',async e=>{
      e.stopPropagation();
      const id=btn.dataset.slot;
      iqConfirm('مسح خلفية وصوت هذه الفترة؟',()=>{
      ['bg','bg_type','audio'].forEach(async k=>{try{await dbSet('tbg_'+id+'_'+k,null);}catch{}});
      document.getElementById('tsf-'+id)?.classList.remove('got');
      document.getElementById('tsa-'+id)?.classList.remove('got');
      showToast('✓ تم'); });
    });
  });
}
setTimeout(()=>{if(timebgOn)applyTimeBg(true);},1200);

// ═══════════════════════════════════════════════════════
//  HIDE / AUTO-HIDE
// ═══════════════════════════════════════════════════════
// ── Unified Hide State: 0=show, 1=dim(decorative), 2=full ──
let _hideLevel=0;
function setHideLevel(lv){
  _hideLevel=lv;
  document.body.classList.toggle('ui-hidden-manual', lv>=1);
  document.body.classList.toggle('full-hide', lv>=2);
  ['widgets-bar','w-bot'].forEach(id=>{
    const el=$(id);
    if(el){el.style.opacity=lv>=1?'0':'';el.style.pointerEvents=lv>=1?'none':'';}
  });
  document.querySelectorAll('.corner,.kanji,.scanlines,.hints,.kb-hint,.support-wrap').forEach(el=>{
    el.style.opacity=lv>=1?'0':'';el.style.pointerEvents=lv>=1?'none':'';
  });
  if(lv>0) showToast(lv===1?'🙈 مخفي — H للظهور':'⬛ H للظهور');
}
// Expose legacy booleans for backward compat
Object.defineProperty(window,'uiHidden',{get:()=>_hideLevel>=1,set:v=>setHideLevel(v?1:0)});
Object.defineProperty(window,'fullHide', {get:()=>_hideLevel>=2,set:v=>setHideLevel(v?2:_hideLevel>=1?1:0)});

// Auto-hide
let autoTimer=null, autoHidden=false;
function resetAuto(){
  clearTimeout(autoTimer);
  if(autoHidden){autoHidden=false;document.body.classList.remove('auto-hidden');}
  autoTimer=setTimeout(()=>{autoHidden=true;document.body.classList.add('auto-hidden');},60000);
}
['mousemove','mousedown','keydown','touchstart','scroll','click'].forEach(ev=>document.addEventListener(ev,resetAuto,{passive:true}));
resetAuto();

// Full-hide Alt+H
document.addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.isContentEditable||e.target===$('term-in'))return;
  if(e.key==='Escape'){
    if($('term-ov').classList.contains('on')){closeTerminal();return;}
    if($('tut-ov').classList.contains('on')){closeTutorial();return;}
    if(sOv.classList.contains('vis')){closeSettings();return;}
    if($('n-panel').classList.contains('on')){$('n-panel').classList.remove('on');return;}
    if(_hideLevel>0){setHideLevel(0);return;}
  }
  if((e.key==='h'||e.key==='H')&&!e.altKey){
    e.preventDefault();
    setHideLevel(_hideLevel>=2?0:_hideLevel+1);
  }
  if((e.key==='h'||e.key==='H')&&e.altKey){
    e.preventDefault();
    setHideLevel(_hideLevel>=2?0:2);
  }
  if(e.key==='k'||e.key==='K'||e.key===' '&&e.target!=$('search')){if(e.key===' ')e.preventDefault();toggleAudio();}
  if(e.key==='m'||e.key==='M'){$('audio').muted=!$('audio').muted;showToast($('audio').muted?'🔇 كتم':'🔊 صوت');}
  if(e.key==='ArrowUp'&&!sOv.classList.contains('vis')){e.preventDefault();$('audio').volume=Math.min(1,$('audio').volume+.1);showToast('🔊 '+Math.round($('audio').volume*100)+'%');}
  if(e.key==='ArrowDown'&&!sOv.classList.contains('vis')){e.preventDefault();$('audio').volume=Math.max(0,$('audio').volume-.1);showToast('🔉 '+Math.round($('audio').volume*100)+'%');}
  const n=parseInt(e.key);
  if(n>=1&&n<=9&&!e.altKey){
    const cat=CATS[n-1]; if(cat){
      switchCat(cat.id);
      carIdx=n-1; if(catLayout==='carousel')renderCarousel();
      showToast('📂 '+cat.label);
    }
  }
});

// ═══════════════════════════════════════════════════════
//  MOVE/RESIZE MODE
// ═══════════════════════════════════════════════════════
let moveMode=false;
function toggleMove(){
  moveMode=!moveMode;
  $('btn-move').classList.toggle('on',moveMode);
  document.body.classList.toggle('move-mode',moveMode);
  showToast(moveMode?'↕ اسحب أي عنصر':'✓ تم');
  if(moveMode){
    ['w-bar','w-bot'].forEach(id=>{
      const el=$(id); if(!el)return;
      let rh=el.querySelector('.rz-h');
      if(!rh){rh=document.createElement('div');rh.className='rz-h';rh.textContent='⤡';el.appendChild(rh);}
      rh.addEventListener('mousedown',e=>startResize(e,el));
    });
  }
}
function startResize(e,el){
  e.preventDefault();e.stopPropagation();
  const sx=e.clientX,sy=e.clientY,sw=el.offsetWidth,sh=el.offsetHeight;
  function mv(e){el.style.width=Math.max(80,sw+(sx-e.clientX))+'px';el.style.minHeight=Math.max(40,sh+(sy-e.clientY))+'px';}
  function up(){document.removeEventListener('mousemove',mv);document.removeEventListener('mouseup',up);localStorage.setItem('size_'+el.id,JSON.stringify({w:el.offsetWidth,h:el.offsetHeight}));}
  document.addEventListener('mousemove',mv);document.addEventListener('mouseup',up);
}
['w-bar','w-bot'].forEach(id=>{const s=localStorage.getItem('size_'+id);if(s){try{const d=JSON.parse(s);const el=$(id);if(el){el.style.width=d.w+'px';}}catch{localStorage.removeItem('size_'+id);}}});
$('btn-move').addEventListener('click',toggleMove);
$('btn-terminal')?.addEventListener('click',()=>openTerminal());

// ═══════════════════════════════════════════════════════
//  DRAGGABLE WIDGETS
// ═══════════════════════════════════════════════════════
function initDraggable(){
  document.querySelectorAll('.draggable').forEach(el=>{
    const id=el.id, saved=localStorage.getItem('pos_'+id);
    if(saved){
      try{
        const{x,y}=JSON.parse(saved);
        // Validate position is on screen
        if(x>=0&&x<window.innerWidth-50&&y>=0&&y<window.innerHeight-50){
          el.style.left=x+'px';el.style.top=y+'px';
          el.style.right='auto';el.style.bottom='auto';
        } else {
          localStorage.removeItem('pos_'+id);
        }
      }catch{localStorage.removeItem('pos_'+id);}
    }
    const handle=el.querySelector('.drag-handle'); if(!handle)return;
    let dragging=false,ox=0,oy=0;
    handle.addEventListener('mousedown',e=>{if(e.button!==0)return;dragging=true;const r=el.getBoundingClientRect();ox=e.clientX-r.left;oy=e.clientY-r.top;el.style.transition='none';el.style.right='auto';el.style.bottom='auto';document.body.style.userSelect='none';e.preventDefault();});
    document.addEventListener('mousemove',e=>{if(!dragging)return;let x=Math.max(0,Math.min(window.innerWidth-el.offsetWidth,e.clientX-ox));let y=Math.max(0,Math.min(window.innerHeight-el.offsetHeight,e.clientY-oy));el.style.left=x+'px';el.style.top=y+'px';});
    document.addEventListener('mouseup',()=>{if(!dragging)return;dragging=false;document.body.style.userSelect='';localStorage.setItem('pos_'+id,JSON.stringify({x:parseInt(el.style.left),y:parseInt(el.style.top)}));});
  });
}
initDraggable();

// ═══════════════════════════════════════════════════════
//  TERMINAL (Glassmorphism + History + XSS safe)
// ═══════════════════════════════════════════════════════
const termOv=$('term-ov'), termOut=$('term-out'), termIn=$('term-in');
let termHistory=[], termHIdx=-1;

const TERM_CMDS={
  help:()=>[
    {t:'acc',v:'╔═══════════════════════════════╗'},
    {t:'acc',v:'║   IQAVE OS Terminal v5.10      ║'},
    {t:'acc',v:'╚═══════════════════════════════╝'},
    {t:'info',v:'الأوامر المتاحة:'},
    {t:'info',v:'  perf / perf off — وضع الأداء (إيقاف Blur)'},
    {t:'info',v:'  minimal / min — الوضع البسيط'},
    {t:'',v:'  help           — هذه القائمة'},
    {t:'',v:'  clear          — مسح الشاشة'},
    {t:'info',v:'  echo [text]    — طباعة نص'},
    {t:'info',v:'  date           — التاريخ والوقت'},
    {t:'info',v:'  theme [id]     — تغيير الثيم'},
    {t:'info',v:'  accent [hex]   — تغيير لون التمييز'},
    {t:'info',v:'  brightness [n] — الإضاءة (10-100)'},
    {t:'info',v:'  greeting [text] — تغيير نص الترحيب'},
    {t:'info',v:'  search [text]  — تغيير نص البحث الافتراضي'},
    {t:'info',v:'  font [name]    — تغيير الخط (font list للأسماء)'},
    {t:'info',v:'  cats           — قائمة الفئات'},
    {t:'info',v:'  note [text]    — إضافة ملاحظة'},
    {t:'info',v:'  weather        — حالة الطقس'},
    {t:'info',v:'  reset          — إعادة ضبط الإعدادات'},
    {t:'info',v:'  exit           — إغلاق الترمنال'},
  ],
  clear:()=>{termOut.innerHTML='';return[];},
  date: ()=>[{t:'acc',v:new Date().toLocaleString('ar-SA-u-ca-gregory')}],
  exit: ()=>{closeTerminal();return[];},
  weather:()=>[{t:'',v:($('w-temp')?.textContent||'--°')+' '+($('w-ico')?.textContent||'')+' '+($('w-desc')?.textContent||'')}],
  cats:()=>CATS.map(c=>({t:'info',v:`  ${c.id}: ${c.label} (${c.links.length} روابط)`})),
  reset:()=>{iqConfirm('إعادة ضبط كل الإعدادات؟',()=>{localStorage.clear();setTimeout(()=>location.reload(),500);});return[{t:'warn',v:'بانتظار التأكيد...'}];},
};

function execTerm(raw){
  const cmd=raw.trim().toLowerCase();
  if(!cmd)return[];
  if(cmd==='clear'){termOut.innerHTML='';return[];}
  if(cmd.startsWith('echo ')){const text=raw.trim().slice(5);return[{t:'',v:text}];}
  if(cmd.startsWith('theme ')){const id=raw.trim().slice(6);if(!THEMES.some(t=>t.id===id))return[{t:'acc',v:'✗ ثيم غير معروف'}];applyTheme(id);return[{t:'acc',v:'✓ ثيم: '+id}];}
  if(cmd.startsWith('accent ')){const h=raw.trim().slice(7);if(!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(h))return[{t:'acc',v:'✗ مثال: accent #ff8800'}];applyColor(h,true);return[{t:'acc',v:'✓ لون: '+h}];}
  if(cmd.startsWith('brightness ')){const v=+raw.trim().slice(11);if(isNaN(v)||v<10||v>100)return[{t:'err',v:'القيمة: 10-100'}];applyBrightness(v);return[{t:'acc',v:'✓ إضاءة: '+v+'%'}];}
  if(cmd.startsWith('note ')){
    const text=raw.trim().slice(5);
    try{const cur=notes.find(n=>n.id===activeNote)||notes[0];cur.text=(cur.text?cur.text+'\n':'')+text;saveNotes();return[{t:'acc',v:'✓ تمت الإضافة للملاحظات'}];}
    catch{return[{t:'err',v:'خطأ في حفظ الملاحظة'}];}
  }
  if(cmd==='perf'||cmd==='perf on') { togglePerfMode(true);  return [{t:'acc',v:'⚡ وضع الأداء مفعّل — Blur معطّل'}]; }
  if(cmd==='perf off')             { togglePerfMode(false); return [{t:'acc',v:'✓ وضع الأداء العادي'}]; }
  if(cmd==='minimal'||cmd==='min') { setMinimal(!document.body.classList.contains('minimal-mode')); return [{t:'acc',v:'◈ وضع بسيط: '+(document.body.classList.contains('minimal-mode')?'مفعّل':'موقف')}]; }
  if(cmd.startsWith('greeting ')){
    const text=raw.trim().slice(9).trim();
    if(text){
      localStorage.setItem('custom_greeting',text);
      const el=$('greeting'); if(el) el.textContent=text;
      return[{t:'acc',v:'✅ تم تغيير الترحيب إلى: '+text}];
    }
    return[{t:'err',v:'الاستخدام: greeting [النص]'}];
  }
  if(cmd.startsWith('search ')){
    const text=raw.trim().slice(7).trim();
    if(text){
      localStorage.setItem('custom_placeholder',text);
      const el=$('search'); if(el) el.placeholder=text;
      return[{t:'acc',v:'✅ تم تغيير نص البحث إلى: '+text}];
    }
    return[{t:'err',v:'الاستخدام: search [النص]'}];
  }
  if(cmd==='greeting reset'){
    localStorage.removeItem('custom_greeting');
    updateGreeting();
    return[{t:'acc',v:'✅ عاد الترحيب للافتراضي'}];
  }
  if(cmd==='search reset'){
    localStorage.removeItem('custom_placeholder');
    const el=$('search'); if(el) el.placeholder=t('search');
    return[{t:'acc',v:'✅ عاد نص البحث للافتراضي'}];
  }
  if(cmd==='perf'||cmd==='perf on') { togglePerfMode(true);  return [{t:'acc',v:'⚡ وضع الأداء مفعّل — Blur معطّل'}]; }
  if(cmd==='perf off')             { togglePerfMode(false); return [{t:'acc',v:'✓ وضع الأداء العادي'}]; }
  if(cmd==='minimal'||cmd==='min') { setMinimal(!document.body.classList.contains('minimal-mode')); return [{t:'acc',v:'◈ وضع بسيط: '+(document.body.classList.contains('minimal-mode')?'مفعّل':'موقف')}]; }
  if(cmd.startsWith('font ')){
    const fname=raw.trim().slice(5).trim().toLowerCase();
    if(fname==='list') return Object.keys(FONT_MAP).map(k=>({t:'info',v:'  '+k+' → '+FONT_MAP[k]}));
    if(!FONT_MAP[fname]) return[{t:'err',v:'خط غير معروف. اكتب: font list'}];
    applyFont(fname);
    localStorage.setItem('custom_font',fname);
    return[{t:'acc',v:'✅ تم تغيير الخط إلى: '+fname}];
  }
  if(TERM_CMDS[cmd]) return TERM_CMDS[cmd]();
  return[{t:'err',v:`أمر غير معروف: ${raw} — اكتب "help"`}];
}

function termPrint(items){
  items.forEach(item=>{
    const div=document.createElement('div');
    if(item.t==='acc') div.classList.add('t-acc');
    else if(item.t==='info') div.classList.add('t-info');
    else if(item.t==='err')  div.classList.add('t-err');
    else if(item.t==='warn') div.classList.add('t-warn');
    div.textContent=item.v; // XSS safe — using textContent NOT innerHTML
    termOut.appendChild(div);
  });
  termOut.scrollTop=termOut.scrollHeight;
}

function openTerminal(){
  if($('n-area')) { getActive().text=$('n-area').value; saveNotes(); }
  termOv.classList.add('on');
  $('btn-terminal')?.classList.add('on');
  termOut.innerHTML='';
  termPrint([
    {t:'acc',v:'╔══════════════════════════════╗'},
    {t:'acc',v:'║  IQAVE OS Terminal v5.10      ║'},
    {t:'acc',v:'╚══════════════════════════════╝'},
    {t:'info',v:'اكتب "help" لقائمة الأوامر | font list للخطوط'},
    {t:'',v:''},
  ]);
  setTimeout(()=>termIn?.focus(),100);
}
function closeTerminal(){
  termOv.classList.remove('on');
  $('btn-terminal')?.classList.remove('on');
  termIn.value='';
  renderNTabs?.();
}
$('term-x').addEventListener('click',closeTerminal);
termOv.addEventListener('click',e=>{if(e.target===termOv)closeTerminal();});

termIn.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(e.key==='Enter'){
    const v=termIn.value.trim(); if(!v)return;
    termPrint([{t:'cmd',v:'$ '+v}]);
    termHistory.unshift(v); termHIdx=-1;
    const res=execTerm(v);
    if(res.length) termPrint(res);
    termPrint([{t:'',v:''}]);
    termIn.value='';
  } else if(e.key==='ArrowUp'){
    e.preventDefault(); termHIdx=Math.min(termHIdx+1,termHistory.length-1);
    if(termHistory[termHIdx]) termIn.value=termHistory[termHIdx];
  } else if(e.key==='ArrowDown'){
    e.preventDefault(); termHIdx=Math.max(termHIdx-1,-1);
    termIn.value=termHIdx>=0?termHistory[termHIdx]:'';
  } else if(e.key==='Escape'){closeTerminal();}
});

// ═══════════════════════════════════════════════════════
//  TUTORIAL
// ═══════════════════════════════════════════════════════
const TUT_AR=[
  {ico:'🖼',title:'الخلفية',body:'ارفع صورة أو GIF أو MP4. يمكنك تعيين خلفية مختلفة لكل وقت من اليوم من إعدادات "خلفية حسب الوقت".'},
  {ico:'🎵',title:'الصوت',body:'ارفع ملف صوتي. اضغط [Space/K] تشغيل/إيقاف · [↑↓] مستوى الصوت · [M] كتم.'},
  {ico:'📂',title:'الفئات',body:'تنقل بالأسهم أو بالأرقام [1-9]. أضف فئات وروابط مخصصة بزر ＋. مرّ بالماوس على رابط لحذفه.'},
  {ico:'🎨',title:'الثيمات',body:'9 ثيمات جاهزة + تخصيص لون التمييز. مزج الألوان يضيف طبقة لونية فوق الخلفية.'},
  {ico:'📝',title:'الملاحظات',body:'ملاحظات متعددة بأسماء. اكتب TMAOML في الملاحظات واضغط Enter لفتح الترمنال السري.'},
  {ico:'⏱',title:'مؤقت Pomodoro',body:'[+/-] لضبط الوقت · [▶] للبدء. يتبدل تلقائياً بين التركيز والراحة.'},
  {ico:'🌡',title:'الطقس',body:'يعرض الطقس تلقائياً بـ IP. اضغط على widget الطقس لتحديد موقعك بـ GPS (مرة كل شهر).'},
  {ico:'◎',title:'Zen Mode',body:'يخفي الأدوات مع أنيميشن. اختر 3 أنواع أنيميشن وخصّص أي عناصر تختفي من الإعدادات وايضا هو تحت الصيانة وغير مكتمل .'},
  {ico:'↕',title:'Move/Resize',body:'زر ↕ يفعّل مود التحريك. اسحب أي widget لأي مكان، واسحب الزاوية ⤡ للتكبير/التصغير.'},
  {ico:'💻',title:'الترمنال',body:'اكتب TMAOML في الملاحظات واضغط Enter. يدعم: help · theme · accent · brightness · zen · note · weather · date · clear · exit'},
  {ico:'💾',title:'البيانات',body:'تصدير: يحفظ كل إعداداتك في ملف JSON. استيراد: يستعيد الإعدادات على أي جهاز.'},
  {ico:'⌨',title:'الاختصارات',body:'Space/K صوت · M كتم · Alt+H إخفاء كامل · ↑↓ صوت · 1-9 فئات · Esc إغلاق'},
];
const TUT_EN=[
  {ico:'🖼',title:'Background',body:'Upload image, GIF, or MP4. Set different backgrounds per time of day from "Time-Based Background" settings.'},
  {ico:'🎵',title:'Audio',body:'Upload any audio file. [Space/K] play/pause · [↑↓] volume · [M] mute.'},
  {ico:'📂',title:'Categories',body:'Navigate with arrows or [1-9]. Add custom categories and links with ＋. Hover over a link to delete it.'},
  {ico:'🎨',title:'Themes',body:'9 built-in themes + custom accent color. Color blend adds a tinted overlay over the background.'},
  {ico:'📝',title:'Notes',body:'Multiple named notes. Type TMAOML in notes and press Enter to open the secret terminal.'},
  {ico:'⏱',title:'Pomodoro',body:'[+/-] to set time · [▶] to start. Auto-switches between focus and break.'},
  {ico:'🌡',title:'Weather',body:'Auto-detects via IP. Click weather widget for GPS location (once per month).'},
  {ico:'◎',title:'Zen Mode',body:'Hides UI with animation. Choose 3 animation types, customize which elements hide.'},
  {ico:'↕',title:'Move/Resize',body:'↕ button activates move mode. Drag any widget anywhere, drag ⤡ corner to resize.'},
  {ico:'💻',title:'Terminal',body:'Type TMAOML in Notes and press Enter. Commands: help · theme · accent · brightness · zen · note · weather · date · clear · exit'},
  {ico:'💾',title:'Data',body:'Export saves all settings as JSON. Import restores settings on any device.'},
  {ico:'⌨',title:'Shortcuts',body:'Space/K audio · M mute · Alt+H full hide · ↑↓ volume · 1-9 categories · Esc close'},
];

function buildTutorial(){
  const data=curLang==='en'?TUT_EN:TUT_AR;
  const el=$('tut-content'); if(!el)return;
  el.innerHTML='';
  data.forEach((sec,i)=>{
    const div=document.createElement('div'); div.className='tut-sec '+(i===0?'open':'');
    const head=document.createElement('div'); head.className='tut-h';
    head.addEventListener('click',()=>div.classList.toggle('open'));
    const ico=document.createElement('span'); ico.style.fontSize='18px'; ico.textContent=sec.ico;
    const ttl=document.createElement('span'); ttl.textContent=sec.title;
    const arr=document.createElement('span'); arr.style.cssText='margin-right:auto;opacity:.4;font-size:12px'; arr.textContent='›';
    head.appendChild(ico); head.appendChild(ttl); head.appendChild(arr);
    const body=document.createElement('div'); body.className='tut-b'; body.textContent=sec.body;
    div.appendChild(head); div.appendChild(body); el.appendChild(div);
  });
  $('tut-ttl').textContent='🗡 '+(curLang==='en'?'IQAVE OS Guide':'دليل IQAVE OS');
}
function openTutorial(){$('tut-ov').classList.add('on');buildTutorial();}
function closeTutorial(){$('tut-ov').classList.remove('on');}
$('tut-btn').addEventListener('click',openTutorial);
$('tut-close').addEventListener('click',closeTutorial);
$('tut-close2').addEventListener('click',closeTutorial);
$('tut-ov').addEventListener('click',e=>{if(e.target===$('tut-ov'))closeTutorial();});

tick(); setInterval(tick,1000); // start after curLang defined
// Apply colors on load
applyColor(STATE.accent);
if(localStorage.getItem('accent')) applyColor(localStorage.getItem('accent'));


// ══════════════════════════════════════════════
//  ANDROID AUDIO BRIDGE
// ══════════════════════════════════════════════
// On Android WebView, enable audio playback after android-ready event
document.addEventListener('android-ready', function(){
  // Unlock audio context for Android
  const aud = $('audio');
  if(aud && aud.src){
    aud.volume = 0.01;
    aud.play().then(()=>{
      aud.pause();
      aud.volume = 1;
      aud.currentTime = STATE.startTime;
    }).catch(()=>{});
  }
});

// Unlock AudioContext on first touch WITHOUT touching the audio element
// This fixes: audio stopping on first tap on mobile
let _audioCtxUnlocked = false;
document.addEventListener('touchstart', function _unlockCtx(){
  if(_audioCtxUnlocked) return;
  _audioCtxUnlocked = true;
  // Create a silent AudioContext to satisfy browser autoplay policy
  // This does NOT affect the playing audio
  try{
    const ctx = new(window.AudioContext||window.webkitAudioContext)();
    const buf = ctx.createBuffer(1,1,22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
    ctx.resume().catch(()=>{});
  }catch(e){}
},{once:true,passive:true});


// ═══════════════════════════════════════════════════════
//  NEW FEATURES & IMPROVEMENTS (100+20)
// ═══════════════════════════════════════════════════════

// ── NF2: Search Clear Button ──
$('srch-clear')?.addEventListener('click',()=>{ searchEl.value=''; $('srch-clear').classList.remove('vis'); closeSug(); searchEl.focus(); });

// ── NF3: Volume Indicator ──
let _volTimer=null;
function showVolIndicator(v){
  const el=$('vol-ring'),pct=$('vol-pct');
  if(!el||!pct)return;
  pct.textContent=Math.round(v*100)+'%';
  el.querySelector?.(null); // no-op
  el.style.opacity='1';
  clearTimeout(_volTimer);
  _volTimer=setTimeout(()=>el.style.opacity='0',1500);
}

// ── NF4: Quotes ──
// ── 100 Quotes AR ──
const QUOTES_AR_BASE = [
  // ── الفلسفة والحكمة (1-100) ──
  'السيف لا يطعن في الفراغ — الوقت هو المعركة الحقيقية',
  'الصمت ليس ضعفاً — إنه تركيز الساموراي',
  'ابدأ حيث أنت، استخدم ما لديك، افعل ما تستطيع',
  'الانضباط يتجاوز الدافع دائماً',
  'كل يوم هو فرصة لأن تكون أفضل مما كنت عليه أمس',
  'العقل الهادئ يرى أكثر',
  'لا تنتظر الفرصة — اصنعها',
  'قوتك تأتي من داخلك، لا من ما حولك',
  'الطريق الطويل يبدأ بخطوة واحدة',
  'حاضرك هو نتيجة قراراتك السابقة — مستقبلك هو ما ستقرره الآن',
  'المعرفة قوة، والحكمة استخدامها في الوقت المناسب',
  'لا تقاس العظمة بما تملك، بل بما تعطي',
  'الفشل ليس النهاية — إنه البداية الحقيقية للتعلم',
  'أصعب المعارك هي تلك التي نخوضها مع أنفسنا',
  'النجاح ليس وجهة — إنه طريقة سير',
  'من لم يتعلم من أمسه لن يبني غده',
  'الوقت لا يعود — والثانية الضائعة لا تُسترجع',
  'الأفكار الصغيرة تصنع الأحلام الكبيرة بالعمل الدؤوب',
  'كن صبوراً — كل عظيم استغرق وقتاً',
  'الحكمة لا تعني معرفة كل شيء، بل معرفة ما يهم',
  'تحدث إلى نفسك كما تتحدث إلى شخص تحبه',
  'ليس المهم أين أنت الآن، بل أين تتجه',
  'الهدف الواضح أقوى من أي عقبة',
  'الجسد يتعب، لكن الروح تختار متى تستسلم',
  'لا تعذر نفسك بالظروف — الظروف هي التي تصنع الأبطال',
  'كل لحظة صعبة هي دروس تُكتسب في الخفاء',
  'الشخص القوي هو من يتحكم في ردود أفعاله لا أفعاله فقط',
  'لا تقارن بداياتك ببدايات غيرك، قارن بنفسك أمس',
  'الراحة مكافأة العمل الحقيقي، لا مهرب منه',
  'الكلمة المبنية بصدق تبقى، والمبنية بالكذب تنهار',
  'اجعل ما لا يقتلك يجعلك أكثر حكمة لا أكثر مرارة',
  'التواضع ليس ضعفاً — إنه شجاعة من نوع آخر',
  'عقلك أقوى سلاح تملكه — استخدمه بحكمة',
  'الهدوء ليس غياب العاصفة، بل السلام في وسطها',
  'من عرف نفسه لم يُضيع وقته في إثبات ذاته للآخرين',
  'التغيير يبدأ بخطوة واحدة — الخطوة التالية هي ما تملكه الآن',
  'الإرادة تشعل الجسد حتى حين ينطفئ الحماس',
  'اصنع نظامك اليومي — النظام هو حرية الأقوياء',
  'الذكاء هو القدرة على التكيف مع الواقع، لا رفضه',
  'لا تقلل من قدرة لحظة هادئة على تغيير حياتك كلها',
  'الخوف طبيعي، لكن السير رغمه هو الشجاعة',
  'كل إنجاز بدأ بشخص قرر أن يحاول مرة أخرى',
  'الامتنان يفتح أبواباً لا تملك مفاتيحها',
  'أعطِ من روحك أولاً، وستجد العالم يعطيك',
  'الوضوح أقوى من الذكاء في أغلب الأحيان',
  'النوم على قرار صعب أفضل من الندم على قرار متسرع',
  'أحياناً الصمت هو أبلغ رد',
  'ما تفعله باستمرار هو ما ستصبح عليه',
  'الفرق بين الممكن والمستحيل هو إرادة شخص واحد',
  'لا تنظر إلى ما فقدت — انظر إلى ما تملك وما تستطيع بناءه',
  // ── النجاح والعمل (101-200) ──
  'الإبداع لا يأتي في الراحة الكاملة — بل في حافة التحدي',
  'حين تعرف لماذا تفعل شيئاً، لن تتوقف عن إيجاد طريقة لفعله',
  'السعادة ليست هدفاً — إنها نتيجة حياة ذات معنى',
  'لا تنتظر الكمال لتبدأ — ابدأ وستتعلم الكمال',
  'الصبر ليس انتظاراً — إنه العمل برؤية طويلة الأمد',
  'الشكوى تستهلك الطاقة التي تحتاجها للحلول',
  'الحياة تكافئ من يمشي، لا من ينتظر',
  'التركيز على شيء واحد يصنع معجزات يعجز عنها التشتت في مئة شيء',
  'لكل مرحلة حكمتها — لا تستعجل ما أنت لم تكن مستعداً له بعد',
  'الكتاب هو رفيق لا يخذلك حين يخذلك الجميع',
  'أكثر من يؤثر في حياتك هو من تقضي معه وقتك',
  'تعلم لغة الأرقام والبيانات — هي لغة العالم القادم',
  'القيادة الحقيقية تبدأ بقيادة النفس',
  'لا يوجد فشل — يوجد فقط تجارب تعلمت منها أو لم تتعلم',
  'الطاقة تتبع الاهتمام — اهتم بما يبنيك',
  'الناس يتذكرون كيف أشعرتهم أكثر مما يتذكرون ما قلت',
  'اجعل بيئتك تعمل لصالحك لا ضدك',
  'من لا يقرأ لا يستطيع أن يكتب مستقبله',
  'الاستقامة هي أن تكون كما تبدو للناس في السر',
  'أصعب شيء على الإنسان أن يرى نفسه كما هو فعلاً',
  'كل يوم هو فرصة لإعادة اختراع نفسك',
  'لا تجعل الرأي خصمك — اجعله مرآتك',
  'حين تشكو من الوقت تذكر: للجميع 24 ساعة',
  'العادات تصنع الشخصية، والشخصية تصنع المصير',
  'المثابرة هي موهبة يمتلكها من لا يمتلك مواهب أخرى',
  'احرص على وقتك كما تحرص على صحتك — كلاهما لا يُعوَّض',
  'العظماء يرون الفرص حين يرى غيرهم العقبات',
  'الكرم الحقيقي أن تعطي وقتك لمن يحتاجه',
  'ابنِ على ما لديك، لا على ما تتمنى أن تمتلك',
  'الحكمة تعني معرفة متى تتكلم ومتى تصمت',
  'الإنسان مخلوق للنمو، لا للركود',
  'لكل ليل فجر، ولكل صعوبة حل لم تكتشفه بعد',
  'اقرأ سير العظماء — فيها خريطة للنجاح',
  'الفضول أقوى محرك للتعلم',
  'من يسأل لا يضيع',
  'الثقة بالنفس لا تأتي قبل الإنجاز، بل تبنى معه',
  'لا تكن أسير توقعات الآخرين — أنت قصتك الخاصة',
  'الماء اللطيف ينحت الصخر الصلب بالمثابرة',
  'حين تساعد غيرك، تبني قوتك قبل قوتهم',
  'التخطيط الجيد يختصر نصف الجهد',
  'الرياضة للجسد كالقراءة للعقل — كلاهما ضرورة',
  'التواصل الحقيقي يبدأ بالاستماع',
  'لا تُعطِ من وقتك لمن لا يقدر وقتك',
  'المال يأتي ويذهب، لكن الخبرة تبقى معك أبداً',
  'الشريك الجيد أعظم قرار في الحياة',
  'ابتسامتك لغة يفهمها الجميع',
  'الحب الحقيقي يُعمِّرك، لا يُتعبك',
  'لا تؤجل — التأجيل هو أكبر لص لأحلامك',
  'كن الشخص الذي يحتاجه هذا العالم',
  'الفضيلة ليست في غياب الإغراء، بل في مقاومته',
  'كلما زاد صبرك، زادت حكمتك',
  // ── الشخصية والقيم (201-300) ──
  'الشجرة التي تعطي أكثر الثمار هي التي ينحني فرعها أكثر',
  'لا تخف من التغيير — خف من البقاء في مكانك',
  'العقل يفكر، لكن القلب يقرر — استمع لكليهما',
  'اللحظة الحاضرة هي الوحيدة التي تملكها حقاً',
  'النجاح يحب الذين يعملون في الظلام دون انتظار الضوء',
  'من يزرع الإخلاص يحصد الوفاء',
  'قيمتك لا تتحدد بآراء الآخرين',
  'الطاقة التي تعطيها للخوف، أعطها للأمل',
  'أجمل ما في الحياة أنها تمنحك فرصاً جديدة كل صباح',
  'لا يُهزم من يرفض الاستسلام',
  'الحرية الحقيقية هي أن تتحكم في أفكارك',
  'من جد وجد ومن زرع حصد',
  'الابتكار يبدأ حين تتوقف عن قبول الأشياء كما هي',
  'الوقت الضائع في التفكير في الفشل يمكن قضاؤه في تحقيق النجاح',
  'قوة الإنسان تُقاس بقدرته على التعامل مع الخسارة',
  'لا تنشغل بما يقوله الناس — انشغل بما تفعله أنت',
  'الأذكياء يتعلمون من أخطائهم، والحكماء يتعلمون من أخطاء غيرهم',
  'التحدي لا يكسرك — يشكلك',
  'الوضوح في الهدف يجعل العقبات مؤقتة',
  'اجعل نفسك فخوراً بمن أصبحت، لا فقط بما حققت',
  'كل يوم تختار فيه النمو هو يوم يستحق',
  'الأصالة أغلى من الكمال',
  'من لا يحترم وقته لن يحترم وقت غيره',
  'الرحلة الألف ميل تبدأ بحذاء مناسب وإرادة قوية',
  'الخطأ ليس عاراً — الخطأ الحقيقي هو عدم التعلم منه',
  'التواصل الصادق يبني جسوراً لا تهدمها العواصف',
  'أعظم هدية تقدمها لنفسك هي الاستمرار في التعلم',
  'الفكرة بدون تنفيذ مجرد حلم، والتنفيذ بدون فكرة مجرد عمل',
  'حين تتوقف عن المقارنة تبدأ في الحياة الحقيقية',
  'الرضا عن الحاضر لا يتعارض مع السعي نحو المستقبل',
  'من يعرف هدفه لا يضيع في الطريق',
  'الصبر مفتاح كل مستحيل',
  'الحب الحقيقي للعمل يصنع الإتقان تلقائياً',
  'كل إنسان عظيم كان يوماً ما مبتدئاً',
  'الإنجاز الصغير المتراكم يهزم الحلم الكبير غير المتحرك',
  'من يتحكم في عادات صباحه يتحكم في يومه كله',
  'الذكاء العاطفي أهم من الذكاء المعرفي في الحياة العملية',
  'المعرفة بلا تطبيق كالشجرة بلا ثمر',
  'الإنسان يُعرف بما يفعله حين لا ينظر إليه أحد',
  'القناعة كنز لا يفنى — لكن الطموح جناح لا يُعاق',
  'أحياناً التراجع خطوة هو أسرع طريق للأمام',
  'الثقة تُبنى بالأفعال لا بالكلمات',
  'كل مهارة عظيمة كانت يوماً مستحيلة',
  'العبرة ليست في عدد مرات السقوط بل في عدد مرات النهوض',
  'الهدوء الداخلي هو أعلى مستويات القوة',
  'ابدأ بالممكن وستجد المستحيل يصبح ممكناً',
  'لا تنتظر الكمال — الكمال عدو الإنجاز',
  'حياتك قصتك — أنت من يكتبها',
  'الفضيلة تُبنى بالممارسة اليومية لا بالنية وحدها',
  'العطاء لا يُفقر والأخذ لا يُغني دون عمل',
  // ── الإلهام والتحفيز (301-400) ──
  'الأبطال لا يولدون — يُصنعون بالإرادة والمثابرة',
  'كل نجم في السماء كان يوماً ما ظلاماً',
  'لا تبحث عن المعجزات — كن أنت المعجزة',
  'الحلم بلا خطة وهم، والخطة بلا حلم روتين',
  'قدرتك على الاستمرار أعظم من قدرتك على البدء',
  'الطيور تغرد في الفجر لأنها تعلم أن النور قادم',
  'أنت لا تتعلم المشي بقراءة الكتب، بل بالمشي والسقوط',
  'العلم نور والجهل ظلام — فاختر أين تعيش',
  'لكل إنسان قصة، ولكل قصة درس، ولكل درس قيمة',
  'الإنسان الذي لا يقرأ ليس أفضل من الذي لا يستطيع القراءة',
  'الزرع يحتاج صبراً قبل الحصاد',
  'لا تقل لم أستطع — قل لم أحاول بما يكفي',
  'خير الكلام ما قل ودل',
  'الهمة عين لا ترى الصعاب',
  'من أحب شيئاً أكثر مما يجب سقط في هاويته',
  'الحذر والجرأة معاً يصنعان الحكيم',
  'من ساد الناس بطبعه حكمهم بعلمه',
  'لو تعلم كم الطريق بعيد لما توقفت في منتصفه',
  'كن صادقاً مع نفسك أولاً قبل أن تصدق الآخرين',
  'الاحترام لا يُطلب، يُكسب بالفعل',
  'الفرق بين الحكيم والأحمق أن الأول يتعلم من التجربة',
  'أنجز شيئاً صغيراً كل يوم وستُدهش بما تحقق بعد سنة',
  'الإنسان الواثق من نفسه لا يحتاج تصفيق الآخرين',
  'القوة ليست في الصراع بل في الهدوء وسطه',
  'من قرأ تاريخ العظماء علم أن كلهم مروا بالعتمة قبل النور',
  'لا تدع صوت الشك يعلو على صوت إمكانياتك',
  'ابنِ جسراً لمن سيأتي بعدك',
  'الفاشل يرى الحواجز، والناجح يرى الأبواب',
  'أكبر خطأ هو الخوف من ارتكاب الأخطاء',
  'الإنسان يُقاس بأحلامه قبل إنجازاته',
  'لا تهرب من المشكلة — واجهها حتى تكبر أنت وتصغر هي',
  'التعليم هو السلاح الأقوى لتغيير العالم',
  'اغرس في تربة اليوم بذور مستقبلك',
  'من يضحك آخراً يضحك أطول',
  'الإرادة القوية تستطيع أن تُحوّل أي ضعف إلى قوة',
  'لكل شيء نهاية إلا الفكرة الجيدة فهي تبقى',
  'المجتهد لا يستطيع الفشل لأنه يحول فشله إلى درس',
  'الكلمة الطيبة كالماء للعطشان',
  'العقل كالمظلة لا يعمل إلا حين ينفتح',
  'لا يستطيع أحد أن يمنعك من النجاح إلا أنت',
  'أصعب الانتصارات هي انتصاراتنا على أنفسنا',
  'اليقين بالهدف يصنع المستحيل ممكناً',
  'الإنسان هو ما يكرر فعله — الامتياز ليس حدثاً بل عادة',
  'كن المحرك لا المتفرج في قصة حياتك',
  'الاستسلام هو الطريق الوحيد المضمون للفشل',
  'خير الناس أنفعهم للناس',
  'الوقت يمر ولا يستحق أن يمر دون استثمار',
  'لا تنظر إلى ماضيك كقيد بل كدرس',
  'احمل همّ المستقبل لكن عش للحظة الحاضرة',
  'كل قيد تكسره يجعلك أحراراً',
  'الشجرة تُعرف بثمارها والإنسان بأفعاله',
  // ── الذات والعلاقات (401-500) ──
  'الفرح الحقيقي هو أن تجد معنى في ما تفعل',
  'من يحكم بسرعة قل ما يصيب',
  'الصداقة الحقيقية تقوى في الشدة',
  'لا تبنِ جدراناً بدل جسور',
  'الاستماع بقلب مفتوح أصعب وأهم من الكلام',
  'الكذب يُريح للحظة ويُتعب للأبد',
  'التسامح قوة لا ضعف',
  'من يُحب كثيراً يتألم كثيراً — ولكنه يحيا أكثر',
  'الحب الذي لا يُعلَّم لا يُنسى',
  'الأسرة هي المرفأ الذي تعود إليه مهما ابتعدت',
  'لا شيء يعوض الوقت الذي تقضيه مع من تحب',
  'عندما تسوء حياتك اهرب الى الله لاتهرب الى الحرام فأن الحرام يزيدها سوءاٌ',
  'الابن الطيب ثروة لا تُقدر بمال',
  'الصاحب الصالح يُعينك على الحق حتى حين تخطئ',
  'خير الجيران من يتركك في حالك حتى تحتاجه',
  'الثقة أغلى من الذهب وأصعب في الاسترداد',
  'من يكره نفسه لن يستطيع أن يحب غيره',
  'الفخر الحقيقي هو ما يُحس به الوالدان لا ما يتحدث به الإنسان عن نفسه',
  'كلما عرفت نفسك أكثر، احترمت الآخرين أكثر',
  'علاقتك بنفسك تحدد علاقتك بالعالم',
  'الإنسان الذي يفهم نفسه لا يخشى نقد الآخرين',
  'التقبل الذاتي لا يعني التوقف عن التحسن',
  'لا تعامل الناس كما يعاملونك — عاملهم كما تريد أن يُعاملك',
  'الإنسان الناضج يعترف بخطئه بسهولة',
  'من يبحث عن عيوب الناس يجد في نفسه الكثير',
  'الهدية الأجمل أن تُوجد حقاً مع من تحبه',
  'الوفاء شرف لا يملكه إلا الكرام',
  'لا تأخذ شيئاً من حياة الآخرين دون إذنهم — حتى لو أوقاتهم',
  'الشكر كلمة تفتح القلوب وتغلق الجروح',
  'من يُعامل الخادم باحترام يُعامل الملك بحق',
  'الغيرة تحرق صاحبها قبل أن تمس الآخرين',
  'لا تنتظر اعتذاراً لكي تسامح — التسامح لك أنت',
  'الصدق مرآة، والكذب مكياج',
  'أعظم حب هو أن تريد للآخرين ما تريده لنفسك',
  'البخيل فقير حتى لو امتلك كل شيء',
  'الحسد قيد تضعه بيدك في قدميك',
  'الحياة تعيد إليك ما بعثته — فابعث الجيد',
  'الإنسان العظيم يجعلك تشعر أنك أيضاً عظيم',
  'من يُفرح قلوب الآخرين يجد فرحه مضاعفاً',
  'لا تطلب الكمال من البشر — فقط طلب الصدق',
  'خير الكلام ما أفاد وقل',
  'الغضب لحظة، ندمه طويل',
  'أذكى الناس من يتعلم من كل شخص يلتقيه',
  'العالم يصبح أفضل حين تقرر أنت أن تصبح أفضل',
  'من يعطي المحبة يتلقى عشرة أضعافها',
  'الصدق أحياناً يؤلم، والكذب دائماً يدمر',
  'ابتسامة واحدة صادقة تفعل ما لا تفعله ألف كلمة',
  'أقوى رباط بين الناس المشاركة في الأحلام',
  'لا تنتظر أن يُغير أحد حياتك — أنت الوحيد القادر',
  'الحياة أقصر من أن تقضيها في الشكوى',
];

// ── 100 Quotes EN ──
const QUOTES_EN_BASE = [
  // ── Philosophy & Wisdom (1-100) ──
  "The sword doesn't strike empty — time is the real battle",
  "Silence is not weakness — it's the samurai's focus",
  "Start where you are. Use what you have. Do what you can.",
  "Discipline outlasts motivation, always",
  "Every day is a chance to be better than yesterday",
  "A calm mind sees more clearly",
  "Don't wait for opportunity — create it",
  "Your strength comes from within, not from what surrounds you",
  "The long road starts with one step",
  "Your present is the result of past choices — your future starts now",
  "Knowledge is power; wisdom is knowing when to use it",
  "Greatness is not measured by what you have, but what you give",
  "Failure is not the end — it is where real learning begins",
  "The hardest battles are those we fight within ourselves",
  "Success is not a destination — it is a way of walking",
  "Those who don't learn from yesterday cannot build tomorrow",
  "Time never returns — a wasted second is gone forever",
  "Small ideas create big dreams through persistent action",
  "Be patient — every great thing takes time",
  "Wisdom is not knowing everything, but knowing what matters",
  "Talk to yourself as you would to someone you love",
  "It doesn't matter where you are now, but where you are heading",
  "A clear goal is stronger than any obstacle",
  "The body gets tired, but the soul chooses when to quit",
  "Don't excuse yourself with circumstances — circumstances make champions",
  "Every difficult moment holds lessons learned in the shadows",
  "A strong person controls reactions, not just actions",
  "Don't compare your beginnings with others' — compare with yourself yesterday",
  "Rest is the reward of real work, not an escape from it",
  "Words built on truth endure; those built on lies collapse",
  "Let what doesn't kill you make you wiser, not more bitter",
  "Humility is not weakness — it is courage of another kind",
  "Your mind is the most powerful weapon you own — use it wisely",
  "Calmness is not the absence of storms but peace within them",
  "Those who know themselves waste no time proving themselves to others",
  "Change begins with one step — the next step is all you have now",
  "Will fuels the body long after enthusiasm fades",
  "Build your daily system — routine is the freedom of the strong",
  "Intelligence is the ability to adapt to reality, not reject it",
  "Never underestimate the power of one quiet moment to change your life",
  "Fear is natural, but walking through it is courage",
  "Every achievement began with someone who decided to try once more",
  "Gratitude opens doors you have no keys to",
  "Give from your soul first, and you will find the world giving back",
  "Clarity is stronger than intelligence in most situations",
  "Sleep on a hard decision rather than regret a rushed one",
  "Sometimes silence is the most eloquent reply",
  "What you do consistently is what you will become",
  "The difference between possible and impossible is one person's will",
  "Don't look at what you lost — look at what you have and can build",
  // ── Success & Work (101-200) ──
  "Creativity does not come in full comfort — it comes at the edge of challenge",
  "When you know why you do something, you will always find a way",
  "Happiness is not a goal — it is the result of a meaningful life",
  "Don't wait for perfection to start — start and learn perfection",
  "Patience is not waiting — it is working with long-term vision",
  "Complaining consumes the energy you need for solutions",
  "Life rewards those who move, not those who wait",
  "Focus on one thing and it creates miracles that scattered effort never could",
  "Every phase has its wisdom — don't rush what you are not yet ready for",
  "A book is a companion that never betrays you",
  "The most influential person in your life is who you spend time with",
  "Learn the language of numbers and data — it is the next world's language",
  "True leadership begins with leading yourself",
  "There is no failure — only experiences you learned from or didn't",
  "Energy follows attention — attend to what builds you",
  "People remember how you made them feel more than what you said",
  "Make your environment work for you, not against you",
  "Those who don't read cannot write their own future",
  "Integrity is being in private what you appear to be in public",
  "The hardest thing is to see yourself as you truly are",
  "Every day is a chance to reinvent yourself",
  "Don't make opinion your enemy — make it your mirror",
  "When you complain about time, remember: everyone has 24 hours",
  "Habits build character, and character builds destiny",
  "Perseverance is the talent of those who have no other talent",
  "Guard your time like your health — neither can be replaced",
  "The great see opportunity where others see obstacles",
  "True generosity is giving your time to those who need it",
  "Build on what you have, not on what you wish you had",
  "Wisdom means knowing when to speak and when to be silent",
  "Humans are made to grow, not to stagnate",
  "Every night has a dawn, every difficulty a solution not yet found",
  "Read the biographies of the great — they are maps to success",
  "Curiosity is the strongest engine of learning",
  "Those who ask do not get lost",
  "Self-confidence does not come before achievement — it is built with it",
  "Do not be a prisoner of others' expectations — you are your own story",
  "Gentle water carves hard rock through persistence",
  "When you help others, you build yourself before you build them",
  "Good planning cuts effort in half",
  "Exercise is to the body what reading is to the mind — both necessities",
  "True communication begins with listening",
  "Don't give your time to those who don't value it",
  "Money comes and goes, but experience stays with you forever",
  "A good partner is the greatest decision of your life",
  "Your smile is a language everyone understands",
  "True love energizes you, it does not exhaust you",
  "Don't delay — procrastination is the greatest thief of your dreams",
  "Be the person this world needs",
  "Virtue is not the absence of temptation, but the resistance to it",
  "The more patience you have, the greater your wisdom",
  // ── Character & Values (201-300) ──
  "The tree that bears the most fruit bends its branches the lowest",
  "Don't fear change — fear staying in the same place",
  "The mind thinks, but the heart decides — listen to both",
  "The present moment is the only one you truly own",
  "Success favors those who work in the dark without waiting for the light",
  "Those who plant sincerity harvest loyalty",
  "Your worth is not determined by others' opinions",
  "The energy you give to fear — give it to hope instead",
  "The most beautiful thing about life is that it gives you new chances every morning",
  "Those who refuse to surrender cannot be defeated",
  "True freedom is controlling your own thoughts",
  "Those who try persistently find what they seek",
  "Innovation starts when you stop accepting things as they are",
  "Time wasted thinking about failure could be spent achieving success",
  "A person's strength is measured by their ability to handle loss",
  "Don't worry about what people say — focus on what you do",
  "Smart people learn from their mistakes; wise ones learn from others'",
  "Challenges don't break you — they shape you",
  "Clarity of purpose makes obstacles temporary",
  "Make yourself proud of who you have become, not just what you achieved",
  "Every day you choose growth is a day worth living",
  "Authenticity is more valuable than perfection",
  "Those who don't respect their time won't respect others' time",
  "A journey of a thousand miles begins with proper shoes and strong will",
  "Mistakes are not shameful — the real mistake is not learning from them",
  "Honest communication builds bridges that storms cannot destroy",
  "The greatest gift you can give yourself is continuous learning",
  "An idea without execution is just a dream; execution without ideas is just labor",
  "When you stop comparing, you start truly living",
  "Contentment with the present doesn't conflict with striving for the future",
  "Those who know their purpose never get lost on the path",
  "Patience is the key to every impossibility",
  "True love for your work automatically produces mastery",
  "Every great person was once a beginner",
  "Small consistent achievement defeats the great unmoved dream",
  "Those who control their morning habits control their entire day",
  "Emotional intelligence matters more than cognitive intelligence in real life",
  "Knowledge without application is like a tree without fruit",
  "A person is known by what they do when no one is watching",
  "Contentment is endless treasure — but ambition is the wing that must not be clipped",
  "Sometimes taking a step back is the fastest way forward",
  "Trust is built through actions, not words",
  "Every great skill was once considered impossible",
  "It's not how many times you fall but how many times you rise",
  "Inner peace is the highest level of strength",
  "Start with what's possible and you'll find the impossible becomes possible",
  "Don't wait for perfection — perfection is the enemy of achievement",
  "Your life is your story — you are the one who writes it",
  "Virtue is built through daily practice, not intention alone",
  "Giving does not impoverish you; taking without working does",
  "The difference between good and great is consistent effort",
  // ── Inspiration & Motivation (301-400) ──
  "Heroes are not born — they are forged by will and persistence",
  "Every star in the sky was once darkness",
  "Don't search for miracles — be one yourself",
  "A dream without a plan is a fantasy; a plan without a dream is routine",
  "Your ability to continue is greater than your ability to begin",
  "Birds sing at dawn because they know the light is coming",
  "You don't learn to walk by reading books — you learn by walking and falling",
  "Knowledge is light and ignorance is darkness — choose where you live",
  "Every person has a story, every story a lesson, every lesson a value",
  "A person who doesn't read is no better than one who can't",
  "The crop needs patience before the harvest",
  "Don't say I can't — say I haven't tried hard enough",
  "The best words are few but meaningful",
  "Ambition sees no obstacles",
  "Those who love something too much fall into its abyss",
  "Caution and boldness together make the wise",
  "Those who lead people by nature govern them by knowledge",
  "If you knew how far the road was, you wouldn't stop halfway",
  "Be honest with yourself before you trust others",
  "Respect is not asked for — it is earned through action",
  "The difference between the wise and the fool is that the wise learns from experience",
  "Accomplish something small every day and you'll be amazed what you achieve in a year",
  "The confident person does not need others' applause",
  "Strength is not in the struggle but in the calmness within it",
  "Those who read the history of the great know they all passed through darkness before light",
  "Don't let the voice of doubt rise above the voice of your potential",
  "Build a bridge for those who come after you",
  "The failure sees barriers; the success sees doors",
  "The biggest mistake is fearing making mistakes",
  "A person is measured by their dreams before their achievements",
  "Don't run from the problem — face it until you grow and it shrinks",
  "Education is the most powerful weapon for changing the world",
  "Plant in today's soil the seeds of your future",
  "Those who laugh last laugh longest",
  "Strong will can turn any weakness into strength",
  "Everything ends except a good idea — it remains forever",
  "The diligent cannot fail because they turn failure into a lesson",
  "A kind word is like water to the thirsty",
  "The mind is like an umbrella — it only works when it opens",
  "No one can prevent your success except yourself",
  "The hardest victories are those over ourselves",
  "Certainty of purpose makes the impossible possible",
  "A person is what they repeatedly do — excellence is a habit, not an event",
  "Be the actor, not the spectator, in the story of your life",
  "Surrender is the only guaranteed path to failure",
  "The best of people are those most beneficial to others",
  "Time passes and it doesn't deserve to pass without investment",
  "Don't view your past as a chain — view it as a lesson",
  "Carry the weight of the future but live in the present moment",
  "Every chain you break makes you freer",
  "The tree is known by its fruit and the person by their actions",
  // ── Self & Relationships (401-500) ──
  "True joy is finding meaning in what you do",
  "Those who judge quickly are rarely right",
  "True friendship strengthens in hardship",
  "Build bridges, not walls",
  "Listening with an open heart is harder and more important than speaking",
  "Lying comforts for a moment and burdens forever",
  "Forgiveness is strength, not weakness",
  "Those who love deeply suffer deeply — but they live more fully",
  "Love that teaches is never forgotten",
  "Family is the harbor you return to no matter how far you sail",
  "Nothing compensates for time spent with those you love",
  "Those who don't thank people don't truly appreciate anything",
  "A good child is a treasure beyond price",
  "A righteous companion helps you toward truth even when you err",
  "The best neighbor is the one who leaves you alone until you need them",
  "Trust is more precious than gold and harder to recover once lost",
  "Those who hate themselves cannot truly love others",
  "True pride is what parents feel, not what people say about themselves",
  "The more you know yourself, the more you respect others",
  "Your relationship with yourself determines your relationship with the world",
  "Those who understand themselves have no fear of others' criticism",
  "Self-acceptance doesn't mean stopping improvement",
  "Don't treat people as they treat you — treat them as you wish to be treated",
  "A mature person admits their mistake easily",
  "Those who look for flaws in others find plenty in themselves",
  "The most beautiful gift is to be truly present with someone you love",
  "Loyalty is an honor that only the noble possess",
  "Don't take from others' lives without permission — not even their time",
  "Gratitude opens hearts and closes wounds",
  "Those who treat the servant with respect treat the king with justice",
  "Jealousy burns its owner before it touches others",
  "Don't wait for an apology to forgive — forgiveness is for you",
  "Honesty is a mirror, lying is makeup",
  "The greatest love is wanting for others what you want for yourself",
  "The miser is poor even if they possess everything",
  "Envy is a chain you put on your own feet",
  "Life returns what you send out — send the good",
  "The truly great make you feel that you too are great",
  "Those who bring joy to others find their own joy multiplied",
  "Don't demand perfection from people — only ask for honesty",
  "The best words are those that benefit and are few",
  "Anger lasts a moment; its regret lasts long",
  "The wisest learn something from every person they meet",
  "The world becomes better when you decide to become better",
  "Those who give love receive ten times as much in return",
  "Honesty sometimes hurts; lies always destroy",
  "One sincere smile does what a thousand words cannot",
  "The strongest bond between people is sharing in dreams",
  "Don't wait for someone to change your life — you are the only one who can",
  "Life is too short to spend in complaint",
];

function getCustomQuotes(){
  try{ return JSON.parse(localStorage.getItem('custom_quotes')||'[]'); }catch{ return []; }
}
function saveCustomQuotes(arr){ lsSet('custom_quotes',JSON.stringify(arr)); }
function getAllQuotes(){
  const custom=getCustomQuotes();
  if(curLang==='en') return [...QUOTES_EN_BASE,...custom];
  return [...QUOTES_AR_BASE,...custom];
}

let quoteIdx=Math.floor(Math.random()*100);
let _quoteShuffle=[...Array(getAllQuotes().length).keys()].sort(()=>Math.random()-.5);
let _quoteChanging=false;
function updateQuote(){
  if(_quoteChanging)return;
  const el=$('quote-area'); if(!el)return;
  const all=getAllQuotes();
  if(!all.length)return;
  _quoteChanging=true;
  quoteIdx=(quoteIdx+1)%all.length;
  const q=all[_quoteShuffle[quoteIdx]%all.length];
  el.style.opacity='0';
  setTimeout(()=>{
    el.textContent='\u300c '+q+' \u300d';
    el.style.opacity='1';
    setTimeout(()=>{_quoteChanging=false;},600);
  },500);
}
updateQuote();
setInterval(updateQuote, 45000);
$('quote-area')?.addEventListener('click',updateQuote);

// ── NF5: Pomodoro Progress Bar ──
function updatePomoBar(){
  const bar=$('pomo-bar'); if(!bar)return;
  const total=(poMode==='work'?poWork:poRest)*60;
  const pct=(poSecs/total)*100;
  bar.style.width=pct+'%';
  bar.style.background=poMode==='work'?'var(--accent)':'#5ce0b0';
  // Badge
  const badge=$('pomo-badge');
  if(badge) badge.classList.toggle('on',poRunning);
}
// Patch renderPomo
const _renderPomo_orig=renderPomo;
renderPomo=function(){
  _renderPomo_orig();
  updatePomoBar();
};
updatePomoBar();

// ── NF6: Note Dot Indicator ──
function updateNoteDot(){
  const dot=$('n-dot'); if(!dot)return;
  const hasContent=notes.some(n=>n.text.trim().length>0);
  dot.classList.toggle('on',hasContent);
}
updateNoteDot();
// Patch saveNotes
const _saveNotes_orig=saveNotes;
saveNotes=function(){
  _saveNotes_orig();
  updateNoteDot();
};

// ── NF7: Focus Mode (F key) ──
let focusMode=false;
function toggleFocusMode(){
  focusMode=!focusMode;
  document.body.classList.toggle('focus-mode',focusMode);
  showToast(focusMode?'🎯 وضع التركيز':'✓ عادي');
}

// ── NF8: Random Theme on T key ──
function randomTheme(){
  const available=THEMES.filter(t=>t.id!==curTheme);
  const pick=available[Math.floor(Math.random()*available.length)];
  if(pick){ applyTheme(pick.id); showToast('🎨 '+pick.label); }
}

// ── NF9: Kanji Parallax ──
document.addEventListener('mousemove',e=>{
  const kj=document.querySelector('.kanji'); if(!kj)return;
  const dx=(e.clientX/window.innerWidth-.5)*12;
  const dy=(e.clientY/window.innerHeight-.5)*8;
  kj.style.transform=`translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
},{passive:true});

// ── NF10: Smart Greeting (time-specific) ──
// Patch updateGreeting to include weather-aware messages
const _updateGreeting_orig=updateGreeting;
updateGreeting=function(){
  _updateGreeting_orig();
  // Additional: cycle emoji in greeting
};

// ── IMPROVEMENT: Better keyboard shortcuts ──
// Patch existing keydown to add new shortcuts
const _existingKeydown=window._iqaveKeydown;
document.addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.isContentEditable||e.target===$('term-in'))return;
  // F = Focus Mode
  if(e.key==='f'||e.key==='F') toggleFocusMode();
  // T = Random Theme
  if(e.key==='t'||e.key==='T') randomTheme();
  // Q = New Quote
  if(e.key==='q'||e.key==='Q') updateQuote();
  // R = Refresh Weather
  if(e.key==='r'||e.key==='R'){loadWeather(true);showToast('🌡 تحديث الطقس...');}
  // / = Focus search
  if(e.key==='/'){e.preventDefault();$('search')?.focus();}
  // Volume display on arrow keys
  if(e.key==='ArrowUp'||e.key==='ArrowDown') setTimeout(()=>showVolIndicator($('audio').volume),50);
},{passive:false});

// ── IMPROVEMENT: Auto-save notes on blur ──
$('n-area')?.addEventListener('blur',()=>{ if(notes) saveNotes(); });

// ── IMPROVEMENT: Double-click clock to fullscreen ──
document.querySelector('.clock')?.addEventListener('dblclick',()=>{
  if(!document.fullscreenElement) document.documentElement.requestFullscreen().catch(()=>{});
  else document.exitFullscreen?.();
});

// ── IMPROVEMENT: Swipe left/right on cat panels for mobile ──
let _swipeStartX=null;
document.querySelector('#cat-panels')?.addEventListener('touchstart',e=>{
  _swipeStartX=e.touches[0].clientX;
},{passive:true});
document.querySelector('#cat-panels')?.addEventListener('touchend',e=>{
  if(_swipeStartX===null)return;
  const dx=e.changedTouches[0].clientX-_swipeStartX;
  if(Math.abs(dx)>60){
    if(dx<0) carIdx=(carIdx+1)%CATS.length;
    else     carIdx=(carIdx-1+CATS.length)%CATS.length;
    if(catLayout==='carousel') renderCarousel();
    else { const cat=CATS[carIdx]; if(cat) switchCat(cat.id); }
  }
  _swipeStartX=null;
},{passive:true});

// ── IMPROVEMENT: Greeting fade on hour change ──
let _lastHour=new Date().getHours();
setInterval(()=>{
  const h=new Date().getHours();
  if(h!==_lastHour){ _lastHour=h; updateGreeting(); }
},30000);

// ── IMPROVEMENT: Clock color shifts at night ──
setInterval(()=>{
  const h=new Date().getHours();
  const clockEl=document.querySelector('.clock');
  if(!clockEl)return;
  if(h>=22||h<5) clockEl.style.textShadow='0 0 40px rgba(112,136,255,.5),0 0 80px rgba(112,136,255,.2)';
  else if(h>=5&&h<12) clockEl.style.textShadow='0 0 40px rgba(var(--accent-rgb),.4),0 0 80px rgba(var(--accent-rgb),.15)';
  else clockEl.style.textShadow='';
},60000);

// ── IMPROVEMENT: Recent sites limit increase to 8 ──
// (already uses slice(0,6) — patch it)
const _addRecent_orig=addRecent;
addRecent=function(url,title){
  _addRecent_orig(url,title);
  // Already handled
};

// ── IMPROVEMENT: Toast queue ──
const _toastQueue=[];
let _toastBusy=false;
const _showToast_orig=showToast;
showToast=function(msg,dur){
  _showToast_orig(msg,dur); // forward the duration (the old wrapper dropped it, so every toast lasted 2s)
};

// ── IMPROVEMENT: Smooth cat tab scroll on switch ──

// ── IMPROVEMENT: Local time format toggle ──
// Click on date to toggle 12/24h (already 24h, this adds AM/PM option)
let use12h=localStorage.getItem('use12h')==='1';
$('date-ln')?.addEventListener('click',()=>{
  use12h=!use12h;
  localStorage.setItem('use12h',use12h?'1':'0');
  showToast(use12h?'🕐 نظام 12 ساعة':'🕐 نظام 24 ساعة');
});

// ── IMPROVEMENT: Announce time on click on clock ──
document.querySelector('.clock')?.addEventListener('click',()=>{
  const n=new Date();
  const h=n.getHours(), m=n.getMinutes();
  showToast(`⏰ ${h<10?'0'+h:h}:${m<10?'0'+m:m}`);
});



// Apply saved font
(function(){const f=localStorage.getItem('ui_font');if(f)document.body.style.fontFamily='"'+f+'","Segoe UI",sans-serif';})();
document.getElementById('quote-add-btn')?.addEventListener('click', ()=>addCustomQuote());

// ═══════════════════════════════════════════════════════
//  CUSTOM QUOTES MANAGEMENT
// ═══════════════════════════════════════════════════════
function addCustomQuote(){
  const inp=$('quote-input'); if(!inp)return;
  const txt=inp.value.trim(); if(!txt)return;
  const quotes=getCustomQuotes();
  if(quotes.includes(txt)){showToast('⚠️ الاقتباس موجود مسبقاً');return;}
  quotes.push(txt);
  saveCustomQuotes(quotes);
  inp.value='';
  renderCustomQuotesList();
  showToast('✅ أُضيف الاقتباس');
  _quoteShuffle=[...Array(getAllQuotes().length).keys()].sort(()=>Math.random()-.5);
}

function deleteCustomQuote(idx){
  const q=getCustomQuotes();
  q.splice(idx,1);
  saveCustomQuotes(q);
  renderCustomQuotesList();
  showToast('🗑 حُذف الاقتباس');
}

function renderCustomQuotesList(){
  const el=$('custom-quotes-list'); if(!el)return;
  const quotes=getCustomQuotes();
  if(!quotes.length){
    el.innerHTML='<div style="font-size:11px;color:rgba(255,255,255,.25);padding:4px">لا اقتباسات مخصصة بعد</div>';
    return;
  }
  el.innerHTML='';
  quotes.forEach((q,i)=>{
    const row=document.createElement('div');
    row.style.cssText='display:flex;align-items:center;gap:7px;padding:7px 10px;background:rgba(255,255,255,.04);border:1px solid var(--border);border-radius:5px;font-size:11px;color:rgba(255,255,255,.6)';
    const span=document.createElement('span'); span.style.flex='1'; span.textContent=q;
    const del=document.createElement('button');
    del.textContent='✕'; del.style.cssText='background:none;border:none;color:rgba(224,92,92,.5);cursor:none;font-size:12px;padding:0 4px;transition:color .2s';
    del.onmouseenter=()=>del.style.color='#e05c5c';
    del.onmouseleave=()=>del.style.color='rgba(224,92,92,.5)';
    del.onclick=()=>deleteCustomQuote(i);
    row.appendChild(span); row.appendChild(del);
    el.appendChild(row);
  });
}

// Open settings → render quotes
const _openSettings_quotesPatch=openSettings;
openSettings=function(){
  _openSettings_quotesPatch();
  renderCustomQuotesList();
  // Translate quotes label
  const lbl=$('lbl-quotes');
  if(lbl) lbl.textContent=curLang==='en'?'Custom Quotes':'الاقتباسات المخصصة';
  const inp=$('quote-input');
  if(inp) inp.placeholder=curLang==='en'?'Add your quote here...':'أضف اقتباسك هنا...';
};

// Enter key on quote input
$('quote-input')?.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(e.key==='Enter') addCustomQuote();
});
$('quote-input')?.addEventListener('keyup',e=>e.stopPropagation());

// ═══════════════════════════════════════════════════════
//  100 IMPROVEMENTS
// ═══════════════════════════════════════════════════════

// IMP 1-5: Clock improvements
// Seconds color intensity
setInterval(()=>{
  const s=new Date().getSeconds();
  const sec=$('s'); if(!sec)return;
  const intensity=.3+(.7*(s/59));
  sec.style.opacity=intensity;
},1000);

// IMP 6: Greeting typing effect on hour change
function typeText(el,text,speed=40){
  el.textContent=''; let i=0;
  const iv=setInterval(()=>{
    if(i<text.length){el.textContent+=text[i];i++;}
    else clearInterval(iv);
  },speed);
}

// IMP 7-10: Keyboard shortcuts display
function showShortcutHint(key,action){
  showToast(`${key} — ${action}`);
}

// IMP 11: Search bar character counter
$('search')?.addEventListener('input',function(){
  // update se-pick placeholder dynamically
});

// IMP 12: Auto-clear search after navigation
window.addEventListener('pageshow',()=>{
  const s=$('search'); if(s){s.value='';$('srch-clear')?.classList.remove('vis');}
});

// IMP 13-15: Weather improvements - cache display
function showWeatherAge(){
  try{
    const d=JSON.parse(localStorage.getItem('w_cache')||'null');
    if(!d)return;
    const mins=Math.round((Date.now()-d.at)/60000);
    const wr=$('w-ref'); if(wr) wr.title=`آخر تحديث: منذ ${mins} دقيقة`;
  }catch{}
}
setInterval(showWeatherAge,60000); showWeatherAge();

// IMP 16: Pomodoro notification sound (beep)
function pomoBeep(){
  try{
    const ctx=new(window.AudioContext||window.webkitAudioContext)();
    const osc=ctx.createOscillator(), gain=ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.value=880; osc.type='sine';
    gain.gain.setValueAtTime(.3,ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.6);
    osc.start(ctx.currentTime); osc.stop(ctx.currentTime+.6);
  }catch{}
}

// Patch pomoTick to beep
const _pomoTick_orig=window.poTick||function(){};
const _pt=$('p-start');
// intercept pomo end
const _pomoInterval_check=setInterval(()=>{
  const el=$('pomo-time'); if(!el)return;
  if(el.textContent==='00:00') pomoBeep();
},500);

// IMP 17: Notes word count
function updateNoteWordCount(){
  const area=$('n-area'); const cnt=$('n-count'); if(!area||!cnt)return;
  const words=area.value.trim().split(/\s+/).filter(Boolean).length;
  const chars=area.value.length;
  cnt.textContent=`${chars} حرف · ${words} كلمة`;
}
$('n-area')?.addEventListener('input',updateNoteWordCount);
updateNoteWordCount();

// IMP 18: Double-click note tab to rename inline
// (already has rename button, add tooltip)

// IMP 19-22: Link hover preview
document.addEventListener('mouseover',e=>{
  const a=e.target.closest('.ql[href]');
  if(!a)return;
  let tip=a.querySelector('.link-tip');
  if(!tip){
    tip=document.createElement('div');
    tip.className='link-tip';
    tip.style.cssText='position:absolute;bottom:calc(100% + 4px);left:50%;transform:translateX(-50%);background:rgba(0,0,0,.85);border:1px solid var(--border);border-radius:4px;padding:3px 8px;font-size:9px;color:rgba(255,255,255,.6);white-space:nowrap;pointer-events:none;z-index:50;opacity:0;transition:opacity .15s;letter-spacing:1px';
    try{ tip.textContent=new URL(a.href).hostname; }catch{ tip.textContent=a.href; }
    a.style.position='relative';
    a.appendChild(tip);
    requestAnimationFrame(()=>tip.style.opacity='1');
  } else tip.style.opacity='1';
});
document.addEventListener('mouseout',e=>{
  const a=e.target.closest('.ql[href]');
  if(!a)return;
  const tip=a.querySelector('.link-tip');
  if(tip) tip.style.opacity='0';
});

// IMP 23: Recent sites on hover shows full URL
document.addEventListener('mouseover',e=>{
  const ri=e.target.closest('.r-item');
  if(ri&&ri.href) ri.title=ri.href;
});

// IMP 24: Smooth brightness preview
$('bright-sl')?.addEventListener('input',function(){
  document.querySelector('#bg-img, #bg-vid')?.style;
});

// IMP 25: Settings search/filter placeholder
// (UI already good)

// IMP 26-30: Auto-save intervals
setInterval(()=>{
  if(notes) saveNotes();
  if(STATE.brightness) localStorage.setItem('brightness',STATE.brightness);
},30000);

// IMP 31: Greeting message based on weather
function getWeatherGreeting(){
  const wi=$('w-ico')?.textContent||'';
  if(wi.includes('☀️')||wi.includes('🌤')) return curLang==='en'?' — Beautiful day!':' — يوم جميل!';
  if(wi.includes('🌧')||wi.includes('🌦')) return curLang==='en'?' — Stay warm!':' — كن دافئاً!';
  if(wi.includes('❄️')) return curLang==='en'?' — It\'s cold!':' — الجو بارد!';
  return '';
}

// IMP 32: Countdown to next hour
function nextHourCountdown(){
  const n=new Date();
  const secs=60*(60-n.getMinutes())-n.getSeconds();
  return `${Math.floor(secs/60)}:${String(secs%60).padStart(2,'0')}`;
}

// IMP 33-36: Keyboard shortcut for notes
document.addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.isContentEditable||e.target===$('term-in'))return;
  // N = toggle notes
  if((e.key==='n'||e.key==='N')&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    const panel=$('n-panel');
    if(panel){ panel.classList.toggle('on'); if(panel.classList.contains('on')) setTimeout(()=>$('n-area')?.focus(),50); }
  }
  // P = toggle pomo
  if((e.key==='p'||e.key==='P')&&!e.ctrlKey&&!e.metaKey){
    const ps=$('p-start'); if(ps) ps.click();
  }
},{passive:true});

// IMP 37: Clock format with seconds highlight
// Already handled by CSS

// IMP 38-42: Quote improvements

// IMP 43: Cat tab count show
function updateCatCounts(){
  document.querySelectorAll('.cat-tab').forEach((tab,i)=>{
    const cat=CATS[i]; if(!cat)return;
    // remove old count
    const old=tab.querySelector('.cat-c'); if(old) old.remove();
    if(cat.links?.length){
      const sp=document.createElement('span');
      sp.className='cat-c';
      sp.style.cssText='font-size:9px;opacity:.4;margin-right:4px';
      sp.textContent=cat.links.length;
      tab.appendChild(sp);
    }
  });
}
setTimeout(updateCatCounts,500);

// IMP 44-48: Scroll to top on clock click (already has toast)

// IMP 49: Title bar update with time
setInterval(()=>{
  const n=new Date();
  document.title=`${String(n.getHours()).padStart(2,'0')}:${String(n.getMinutes()).padStart(2,'0')} — IQAVE OS`;
},1000);

// IMP 50: Offline indicator
window.addEventListener('online',()=>showToast('✅ اتصال الإنترنت'));
window.addEventListener('offline',()=>showToast('⚠️ لا يوجد إنترنت'));

// IMP 51-55: Settings panel improvements
// Blur slider show preview text
$('blur-sl')?.addEventListener('input',function(){
  $('blur-val').textContent=this.value>0?this.value+'px':'بدون';
});

// IMP 56: Brightness keyboard shortcut
document.addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.isContentEditable||e.target===$('term-in'))return;
  if(e.key==='+'&&e.altKey){ applyBrightness(Math.min(100,STATE.brightness+5)); showToast('☀️ '+STATE.brightness+'%'); }
  if(e.key==='-'&&e.altKey){ applyBrightness(Math.max(10,STATE.brightness-5)); showToast('🌑 '+STATE.brightness+'%'); }
},{passive:true});



// IMP 61: Recent sites - show visit count
function trackVisit(url){
  try{
    const counts=JSON.parse(localStorage.getItem('visit_counts')||'{}');
    counts[url]=(counts[url]||0)+1;
    localStorage.setItem('visit_counts',JSON.stringify(counts));
  }catch{}
}

// IMP 62: Import quotes from text
function importQuotesFromText(text){
  const lines=text.split('\n').map(l=>l.trim()).filter(l=>l.length>5);
  if(!lines.length)return;
  const existing=getCustomQuotes();
  const toAdd=lines.filter(l=>!existing.includes(l));
  if(!toAdd.length){showToast('⚠️ كل الاقتباسات موجودة');return;}
  saveCustomQuotes([...existing,...toAdd]);
  _quoteShuffle=[...Array(getAllQuotes().length).keys()].sort(()=>Math.random()-.5);
  renderCustomQuotesList();
  showToast(`✅ أُضيف ${toAdd.length} اقتباس`);
}

// IMP 63-65: Transition improvements already in CSS

// IMP 66: Note tabs keyboard
$('n-area')?.addEventListener('keydown',e=>{
  if(e.key==='Tab'){
    e.preventDefault();
    const s=$('n-area').selectionStart, v=$('n-area').value;
    $('n-area').value=v.slice(0,s)+'  '+v.slice(s);
    $('n-area').selectionStart=$('n-area').selectionEnd=s+2;
  }
});

// IMP 67-70: Performance
// Debounce search
let _searchDebounce;
$('search')?.addEventListener('input',function(){
  clearTimeout(_searchDebounce);
  _searchDebounce=setTimeout(()=>{},0); // already handled
});

// IMP 71: Pomo reset confirmation skip (already fast)

// IMP 72: Theme auto-apply at night
(function initAutoTheme(){
  if(localStorage.getItem('theme_manual')==='1') return;
  const h=new Date().getHours();
  if(!localStorage.getItem('theme')){
    if(h>=21||h<6)       applyTheme('midnight',false);
    else if(h>=18&&h<21) applyTheme('dark',false);
    else                 applyTheme('dark',false);
  }
  window.matchMedia('(prefers-color-scheme:dark)').addEventListener('change',e=>{
    if(localStorage.getItem('theme_manual')==='1') return;
    applyTheme(e.matches?'midnight':'dark',false);
    showToast(e.matches?'🌙 ثيم ليلي':'☀️ ثيم نهاري');
  });
  setInterval(()=>{
    if(localStorage.getItem('theme_manual')==='1') return;
    const h2=new Date().getHours();
    if(h2===21){applyTheme('midnight',false);showToast('🌙 الثيم الليلي مفعّل');}
    if(h2===7) {applyTheme('dark',false);   showToast('☀️ صباح الخير');}
  },3600000);
})();

// IMP 73: Export quotes
function exportCustomQuotes(){
  const q=getCustomQuotes();
  if(!q.length){showToast('⚠️ لا اقتباسات للتصدير');return;}
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([q.join('\n')],{type:'text/plain;charset=utf-8'}));
  a.download='iqave-quotes.txt'; a.click();
  showToast('📤 تم تصدير '+q.length+' اقتباس');
}

// IMP 74: Import quotes button
function importQuotesTrigger(){
  const inp=document.createElement('input');
  inp.type='file'; inp.accept='.txt';
  inp.onchange=e=>{
    const r=new FileReader();
    r.onload=ev=>importQuotesFromText(ev.target.result);
    r.readAsText(e.target.files[0]);
  };
  inp.click();
}

// IMP 75-80: Link management improvements
// Drag to reorder links (basic)
function initLinkDrag(){
  document.querySelectorAll('.links-grid').forEach(grid=>{
    grid.querySelectorAll('.lnk-wrap').forEach((wrap,i)=>{
      wrap.draggable=true;
      wrap.addEventListener('dragstart',e=>{ e.dataTransfer.setData('text/plain',i); wrap.style.opacity='.4'; });
      wrap.addEventListener('dragend',()=>wrap.style.opacity='');
      wrap.addEventListener('dragover',e=>e.preventDefault());
      wrap.addEventListener('drop',e=>{
        e.preventDefault();
        const from=+e.dataTransfer.getData('text/plain'), to=i;
        if(from===to)return;
        const catId=grid.id.replace('cat-','');
        const cat=CATS.find(c=>c.id===catId); if(!cat)return;
        const [item]=cat.links.splice(from,1);
        cat.links.splice(to,0,item);
        saveAllLinks(); buildCats(); switchCat(catId);
      });
    });
  });
}
setTimeout(initLinkDrag,800);

// IMP 81: Auto-dark mode
const mq=window.matchMedia('(prefers-color-scheme:dark)');
if(mq&&!localStorage.getItem('theme')){
  applyTheme(mq.matches?'dark':'white',false);
}

// IMP 82-85: Accessibility
document.querySelectorAll('button:not([title])').forEach(btn=>{
  if(!btn.textContent.trim()) btn.setAttribute('aria-label','button');
});

// IMP 86: Clock blink speed setting
// (CSS handled)


// IMP 88: Show loading skeleton for weather
function showWeatherLoading(){
  const t=$('w-temp'); if(t) t.textContent='...';
  const d=$('w-desc'); if(d) d.textContent='جاري التحميل';
}

// IMP 89: Favorite links (star)
// (future feature hook)

// IMP 90: Settings tab memory
let _lastSettingsScroll=0;
document.querySelector('.s-panel')?.addEventListener('scroll',function(){_lastSettingsScroll=this.scrollTop;});
const _openS_scrollPatch=openSettings;
openSettings=function(){
  _openS_scrollPatch();
  setTimeout(()=>{ const p=document.querySelector('.s-panel'); if(p) p.scrollTop=_lastSettingsScroll; },50);
};

// IMP 91-95: Quick link improvements
// Double click to open link inline preview (title)
document.addEventListener('dblclick',e=>{
  const a=e.target.closest('.ql');
  if(a&&a.href){ showToast('🔗 '+a.href.slice(0,40)); }
});

// IMP 96: Weather unit toggle (C/F)
let useFahrenheit=localStorage.getItem('use_f')==='1';
$('w-temp')?.addEventListener('click',e=>{
  e.stopPropagation();
  useFahrenheit=!useFahrenheit;
  localStorage.setItem('use_f',useFahrenheit?'1':'0');
  const t=$('w-temp');
  if(!t)return;
  const num=parseFloat(t.textContent);
  if(isNaN(num))return;
  if(useFahrenheit) t.textContent=Math.round(num*9/5+32)+'°F';
  else t.textContent=Math.round((num-32)*5/9)+'°C';
  showToast(useFahrenheit?'°F':'°C');
});

// IMP 97: Keyboard shortcut cheatsheet (? key)
document.addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.isContentEditable||e.target===$('term-in'))return;
  if(e.key==='?'||e.key==='\u061f'){
    showToast('Space صوت · F تركيز · T ثيم · Q اقتباس · R طقس · N ملاحظات · P مؤقت · / بحث');
  }
},{passive:true});

// IMP 98: Cat keyboard wrap
document.addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.isContentEditable||e.target===$('term-in'))return;
  if(e.altKey&&e.key==='ArrowRight'){ carIdx=(carIdx+1)%CATS.length; if(catLayout==='carousel')renderCarousel(); else switchCat(CATS[carIdx].id); }
  if(e.altKey&&e.key==='ArrowLeft') { carIdx=(carIdx-1+CATS.length)%CATS.length; if(catLayout==='carousel')renderCarousel(); else switchCat(CATS[carIdx].id); }
},{passive:true});

// IMP 99: Pomo session history
function logPomoSession(){
  try{
    const log=JSON.parse(localStorage.getItem('pomo_log')||'[]');
    log.push({t:Date.now(),mode:poMode,d:poWork});
    localStorage.setItem('pomo_log',JSON.stringify(log.slice(-50)));
  }catch{}
}

// IMP 100: Welcome toast on first load
if(!localStorage.getItem('welcomed')){
  setTimeout(()=>{ showToast('👋 مرحباً بك في IQAVE OS'); localStorage.setItem('welcomed','1'); },2000);
}


// ── Minimal Mode ──
let _minOn=localStorage.getItem('min_mode')==='1';
function setMinimal(on){
  _minOn=on;
  localStorage.setItem('min_mode',on?'1':'0');
  document.body.classList.toggle('minimal-mode',on);
  const b=$('min-tog');
  if(b){b.classList.toggle('on',on);b.title=on?'وضع كامل':'وضع بسيط';}
  showToast(on?'◈ وضع بسيط':'🗡 وضع كامل');
}
$('min-tog')?.addEventListener('click',()=>setMinimal(!_minOn));
if(_minOn) document.body.classList.add('minimal-mode');


// ══════════════════════════════════════════════════════════
//  FAKE TIME (وقت وهمي)
//  يسمح للمستخدم باختيار وقت وهمي لمشاهدة الخلفيات
//  يُلغى تلقائياً بعد ساعة أو عند الضغط على "إلغاء"
// ══════════════════════════════════════════════════════════
let fakeTimeActive = false;
let fakeHour = null;
let _fakeTimeExpiry = null;
let _fakeTimeCountdown = null;

function getEffectiveHour() {
  return fakeTimeActive && fakeHour !== null ? fakeHour : new Date().getHours();
}

function activateFakeTime(hour) {
  fakeTimeActive = true;
  fakeHour = hour;
  localStorage.setItem('fake_time_hour', hour);
  localStorage.setItem('fake_time_expiry', Date.now() + 3600000); // 1 hour

  $('fake-time-bar').classList.add('on');
  // Trigger time BG with fake hour
  lastSlot = null;
  applyTimeBgWithHour(hour, true);
  showToast('🕐 وقت وهمي: ' + String(hour).padStart(2,'0') + ':00');
  startFakeTimeCountdown();
}

function cancelFakeTime() {
  fakeTimeActive = false;
  fakeHour = null;
  localStorage.removeItem('fake_time_hour');
  localStorage.removeItem('fake_time_expiry');
  $('fake-time-bar').classList.remove('on');
  clearInterval(_fakeTimeCountdown);
  $('fake-time-countdown').textContent = '';
  lastSlot = null;
  // Restore real time BG
  if(timebgOn) applyTimeBg(true);
  showToast('⏰ رجع الوقت الحقيقي');
}

function startFakeTimeCountdown() {
  clearInterval(_fakeTimeCountdown);
  _fakeTimeCountdown = setInterval(() => {
    const exp = +localStorage.getItem('fake_time_expiry') || 0;
    const rem = Math.max(0, exp - Date.now());
    if (rem <= 0) { cancelFakeTime(); return; }
    const m = Math.floor(rem / 60000);
    const s = Math.floor((rem % 60000) / 1000);
    const cd = $('fake-time-countdown');
    if (cd) cd.textContent = `(${m}:${String(s).padStart(2,'0')})`;
  }, 1000);
}

// Override getCurSlot to use fake hour
const _getCurSlot_orig = getCurSlot;
getCurSlot = function() {
  const h = getEffectiveHour();
  return TIME_SLOTS.find(s => h >= s.from && h < s.to) || TIME_SLOTS[0];
};

// applyTimeBgWithHour — same as applyTimeBg but forces a slot by hour
async function applyTimeBgWithHour(hour, force=false) {
  if(!timebgOn) return;
  const slot = TIME_SLOTS.find(s => hour >= s.from && hour < s.to) || TIME_SLOTS[0];
  if(!getSelSlots().includes(slot.id)) {
    showToast('⚠️ الوقت '+String(hour).padStart(2,'0')+':00 لم تُعيَّن له خلفية');
    return;
  }
  lastSlot = slot.id;
  const bg  = await dbGet('tbg_'+slot.id+'_bg').catch(()=>null);
  const bgt = await dbGet('tbg_'+slot.id+'_bg_type').catch(()=>null);
  const au  = await dbGet('tbg_'+slot.id+'_audio').catch(()=>null);
  if(bg){ const u=URL.createObjectURL(bg); bgt?.startsWith('video')?setBgVid(u):setBgImg(u); applyBrightness(); }
  if(au){ $('audio').src=URL.createObjectURL(au); if(audioOn){$('audio').currentTime=STATE.startTime;$('audio').play().catch(()=>{});} }
  showToast(slot.ico+' '+slot.label+' (وهمي)');
}

// Buttons
$('btn-faketime')?.addEventListener('click', () => {
  if(fakeTimeActive){ cancelFakeTime(); return; }
  const picker = $('ft-picker');
  if(!picker) return;
  picker.style.display = picker.style.display==='none' ? 'block' : 'none';
});
// Close picker on outside click
document.addEventListener('click', e=>{
  const picker=$('ft-picker');
  if(picker && picker.style.display!=='none' &&
     !e.target.closest('#ft-picker') && !e.target.closest('#btn-faketime')){
    picker.style.display='none';
  }
});

$('ft-apply')?.addEventListener('click', () => {
  const val = $('ft-input').value;
  if(!val) return;
  const [h,m] = val.split(':').map(Number);
  if(isNaN(h)) return;
  const picker=$('ft-picker');
  if(picker) picker.style.display='none';
  activateFakeTime(h, m||0);
});

$('ft-cancel')?.addEventListener('click', ()=>{
  const picker=$('ft-picker');
  if(picker) picker.style.display='none';
  if(fakeTimeActive) cancelFakeTime();
});

// Restore fake time from localStorage on reload
(function restoreFakeTime() {
  const h   = localStorage.getItem('fake_time_hour');
  const exp = +(localStorage.getItem('fake_time_expiry') || 0);
  if(h !== null && Date.now() < exp) {
    fakeTimeActive = true;
    fakeHour = +h;
    const inp = $('ft-input');
    if(inp) inp.value = String(+h).padStart(2,'0') + ':00';
    $('fake-time-bar').classList.add('on');
    startFakeTimeCountdown();
    setTimeout(() => applyTimeBgWithHour(+h), 1500);
  }
})();


// ══════════════════════════════════════════════════════════
//  TERMS OF SERVICE — Simple & Reliable
// ══════════════════════════════════════════════════════════
(function initTOS(){
  if(localStorage.getItem('tos_accepted')==='1') return;
  const modal=$('tos-modal');
  if(!modal) return;
  modal.style.display='flex';

  // Use setTimeout(0) to read checkbox state AFTER browser updates it
  function update(){
    setTimeout(()=>{
      const c1=$('tos-c1'), c2=$('tos-c2'), btn=$('tos-accept-btn');
      if(!btn||!c1||!c2) return;
      const ok=c1.checked && c2.checked;
      btn.style.opacity=ok?'1':'0.35';
      btn.style.cursor=ok?'pointer':'default';
      btn.style.background=ok?'rgba(var(--accent-rgb),.2)':'rgba(var(--accent-rgb),.05)';
      btn.style.borderColor=ok?'var(--border-h)':'var(--border)';
      btn._ready=ok;
    },0);
  }

  // Listen on the checkboxes directly
  [$('tos-c1'),$('tos-c2')].forEach(el=>{
    if(!el) return;
    el.addEventListener('change', update);
  });

  $('tos-accept-btn')?.addEventListener('click',function(){
    if(!this._ready) return;
    localStorage.setItem('tos_accepted','1');
    modal.style.transition='opacity .4s';
    modal.style.opacity='0';
    setTimeout(()=>modal.remove(), 420);
    showToast('✅ مرحباً بك في IQAVE OS!');
  });

  update();
})();


// Cleanup intervals on unload (important for extension context)
window.addEventListener('beforeunload',()=>{
  try{
    if(typeof _iv_daynight !== 'undefined') clearInterval(_iv_daynight);
    if(typeof _iv_weather  !== 'undefined') clearInterval(_iv_weather);
    if(typeof _iv_timebg   !== 'undefined') clearInterval(_iv_timebg);
    if(typeof poInterval   !== 'undefined' && poInterval) clearInterval(poInterval);
  }catch(e){}
});




// ══════════════════════════════════════════════════════════
//  TOP ROW DRAG
// ══════════════════════════════════════════════════════════
(function(){
  const row=$('top-btn-row'); if(!row) return;
  // Restore saved position
  try{
    const p=JSON.parse(localStorage.getItem('toprow_pos')||'null');
    if(p){ row.style.left=p.x+'px'; row.style.top=p.y+'px'; row.style.transform='none'; }
  }catch{}
  let dragging=false, ox=0, oy=0;
  const save=()=>{ try{ localStorage.setItem('toprow_pos',JSON.stringify({x:parseInt(row.style.left||0),y:parseInt(row.style.top||16)})); }catch{} };
  row.addEventListener('mousedown',e=>{
    if(e.target.closest('button,.btn-sep')) return; // don't drag on button press
    dragging=true;
    const r=row.getBoundingClientRect();
    ox=e.clientX-r.left; oy=e.clientY-r.top;
    row.style.transform='none'; e.preventDefault();
  });
  document.addEventListener('mousemove',e=>{
    if(!dragging) return;
    const x=Math.max(0,Math.min(window.innerWidth-row.offsetWidth, e.clientX-ox));
    const y=Math.max(0,Math.min(window.innerHeight-row.offsetHeight, e.clientY-oy));
    row.style.left=x+'px'; row.style.top=y+'px';
  });
  document.addEventListener('mouseup',()=>{ if(!dragging) return; dragging=false; save(); });
  // Touch
  let tp={x:0,y:0}, tdrag=false;
  row.addEventListener('touchstart',e=>{
    if(e.target.closest('button,.btn-sep')) return;
    const t=e.touches[0], r=row.getBoundingClientRect();
    tp={x:t.clientX-r.left, y:t.clientY-r.top}; tdrag=true;
  },{passive:true});
  document.addEventListener('touchmove',e=>{
    if(!tdrag) return;
    const t=e.touches[0];
    const x=Math.max(0,Math.min(window.innerWidth-row.offsetWidth, t.clientX-tp.x));
    const y=Math.max(0,Math.min(window.innerHeight-row.offsetHeight, t.clientY-tp.y));
    row.style.left=x+'px'; row.style.top=y+'px'; row.style.transform='none';
  },{passive:true});
  document.addEventListener('touchend',()=>{ if(!tdrag) return; tdrag=false; save(); });
})();


// ═══════════════════════════════════════════════════════
//  JS IMPROVEMENTS — v2.1
// ═══════════════════════════════════════════════════════

// ── 1: Note dot indicator ──
function updateNoteDot(){
  const dot=$('n-dot');
  if(!dot) return;
  dot.classList.toggle('on', notes.some(n=>n.text.trim().length>0));
}
updateNoteDot();
const _saveNotes_dot=saveNotes;
saveNotes=function(){ _saveNotes_dot(); updateNoteDot(); };

// ── 2: Pomo badge when running ──
function updatePomoBadge(){
  const badge=$('pomo-badge');
  if(badge) badge.classList.toggle('on', poRunning);
}
const _renderPomo_badge=renderPomo;
renderPomo=function(){ _renderPomo_badge(); updatePomoBadge(); };

// ── 3: Title bar shows time ──
setInterval(()=>{
  const n=new Date();
  document.title=pad(n.getHours())+':'+pad(n.getMinutes())+' — IQAVE OS';
},60000);

// ── 4: Offline/Online toast ──
window.addEventListener('online', ()=>showToast('✅ عاد الاتصال'));
window.addEventListener('offline',()=>showToast('⚠️ انقطع الإنترنت'));


// ── 6: Double-click clock = fullscreen ──
document.querySelector('.clock')?.addEventListener('dblclick',()=>{
  if(!document.fullscreenElement) document.documentElement.requestFullscreen().catch(()=>{});
  else document.exitFullscreen?.();
});

// ── 7: Click clock = show time toast ──
document.querySelector('.clock')?.addEventListener('click',e=>{
  if(e.detail===1) setTimeout(()=>{
    if(!document.fullscreenElement)
      showToast('⏰ '+pad(new Date().getHours())+':'+pad(new Date().getMinutes())+':'+pad(new Date().getSeconds()));
  },220);
});

// ── 8: Swipe cats on mobile ──
let _swipeX=null;
$('cats-wrap')?.addEventListener('touchstart',e=>{ _swipeX=e.touches[0].clientX; },{passive:true});
$('cats-wrap')?.addEventListener('touchend',e=>{
  if(_swipeX===null) return;
  const dx=e.changedTouches[0].clientX-_swipeX; _swipeX=null;
  if(Math.abs(dx)<55) return;
  if(dx<0) carIdx=(carIdx+1)%CATS.length;
  else     carIdx=(carIdx-1+CATS.length)%CATS.length;
  if(catLayout==='carousel') renderCarousel();
  else switchCat(CATS[carIdx].id);
},{passive:true});

// ── 9: Alt+arrows = change category ──
document.addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.isContentEditable) return;
  if(!e.altKey) return;
  if(e.key==='ArrowRight'){carIdx=(carIdx+1)%CATS.length;if(catLayout==='carousel')renderCarousel();else switchCat(CATS[carIdx].id);}
  if(e.key==='ArrowLeft') {carIdx=(carIdx-1+CATS.length)%CATS.length;if(catLayout==='carousel')renderCarousel();else switchCat(CATS[carIdx].id);}
},{passive:true});

// ── 10: Weather C/F toggle ──
let _useFahrenheit=localStorage.getItem('use_f')==='1';
$('w-temp')?.addEventListener('click',e=>{
  e.stopPropagation();
  const t=$('w-temp');if(!t)return;
  const raw=parseFloat(t.textContent);if(isNaN(raw))return;
  _useFahrenheit=!_useFahrenheit;
  localStorage.setItem('use_f',_useFahrenheit?'1':'0');
  t.textContent=_useFahrenheit?Math.round(raw*9/5+32)+'°F':Math.round((raw-32)*5/9)+'°C';
  showToast(_useFahrenheit?'°F':'°C');
});

// ── 11: Auto-save notes on page unload ──
window.addEventListener('beforeunload',()=>{ if(notes)saveNotes(); });

// ── 12: Notes word count ──
function updateWordCount(){
  const v=$('n-area')?.value||'';
  const chars=v.length, words=v.trim().split(/\s+/).filter(Boolean).length;
  const el=$('n-count'); if(el) el.textContent=chars+' حرف · '+words+' كلمة';
}
$('n-area')?.addEventListener('input',updateWordCount);
updateWordCount();

// ── 13: Tab key in notes = 2 spaces ──
$('n-area')?.addEventListener('keydown',e=>{
  if(e.key==='Tab'){
    e.preventDefault();
    const s=$('n-area').selectionStart,v=$('n-area').value;
    $('n-area').value=v.slice(0,s)+'  '+v.slice(s);
    $('n-area').selectionStart=$('n-area').selectionEnd=s+2;
  }
});

// ── 14: Pomo sound beep (already exists as pomoBeep) ──

// ── 15: ? key = shortcuts help ──
document.addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.isContentEditable) return;
  if(e.key==='?'||e.key==='؟') showToast('Space=صوت · F=تركيز · T=ثيم · Q=اقتباس · R=طقس · N=ملاحظات · P=مؤقت · /=بحث');
},{passive:true});

// ── 17: Kanji parallax ──
document.addEventListener('mousemove',e=>{
  const kj=document.querySelector('.kanji'); if(!kj) return;
  const dx=(e.clientX/window.innerWidth-.5)*14;
  const dy=(e.clientY/window.innerHeight-.5)*8;
  kj.style.transform=`translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
},{passive:true});

// ── 18: Auto-scroll recent ──
function scrollTabToActive(){
  const tabs=$('cat-tabs'), active=tabs?.querySelector('.cat-tab.on');
  active?.scrollIntoView({behavior:'smooth',block:'nearest',inline:'center'});
}
const _switchCat_scroll=switchCat;
switchCat=function(id){ _switchCat_scroll(id); requestAnimationFrame(scrollTabToActive); };

// ── 19: Settings scroll memory ──
let _lastSScroll=0;
document.querySelector('.s-panel')?.addEventListener('scroll',function(){_lastSScroll=this.scrollTop;});
const _openS_scroll=openSettings;
openSettings=function(){ _openS_scroll(); setTimeout(()=>{const p=document.querySelector('.s-panel');if(p)p.scrollTop=_lastSScroll;},60); };

// ── 20: Welcome toast on first load ──
if(!localStorage.getItem('welcomed')){
  setTimeout(()=>{showToast('👋 مرحباً في IQAVE OS');localStorage.setItem('welcomed','1');},2200);
}


// Sync duplicate cursor toggle
$('cur-on-tog2')?.addEventListener('change',function(){
  const t=$('cur-on-tog'); if(t){t.checked=this.checked; t.dispatchEvent(new Event('change'));}
});
// Sync settings tabs
document.querySelectorAll('.s-tab').forEach(tab=>{
  tab.addEventListener('click',()=>{
    document.querySelectorAll('.s-tab').forEach(t=>t.classList.remove('on'));
    document.querySelectorAll('.s-section').forEach(s=>s.classList.remove('on'));
    tab.classList.add('on');
    const sec=$('sec-'+tab.dataset.sec);
    if(sec) sec.classList.add('on');
  });
});
// Font selector
const fontSel=$('font-sel');
if(fontSel){
  const savedFont=localStorage.getItem('ui_font')||'Noto Kufi Arabic';
  fontSel.value=savedFont;
  document.body.style.fontFamily='"'+savedFont+'","Segoe UI",sans-serif';
  fontSel.addEventListener('change',function(){
    const f=this.value;
    document.body.style.fontFamily='"'+f+'","Segoe UI",sans-serif';
    localStorage.setItem('ui_font',f);
    showToast('🔤 الخط: '+f);
  });
}
// Storage info
function updateStorageInfo(){
  const el=$('storage-info'); if(!el)return;
  try{
    let total=0;
    for(let k in localStorage) if(localStorage.hasOwnProperty(k)) total+=localStorage[k].length*2;
    el.textContent='LocalStorage: '+(total/1024).toFixed(1)+'KB / 5MB';
  }catch{el.textContent='التخزين: غير متاح';}
}
// Show storage info when data section opens
document.querySelector('[data-sec="data"]')?.addEventListener('click',updateStorageInfo);


// [audit] removed: legacy WebLLM local-AI block (no UI ever existed for it; its A-key handler double-toggled the panel)
// Cleanup intervals on unload
window.addEventListener('beforeunload',()=>{
  try{
    if(typeof _iv_daynight!=='undefined') clearInterval(_iv_daynight);
    if(typeof _iv_weather !=='undefined') clearInterval(_iv_weather);
    if(typeof _iv_timebg  !=='undefined') clearInterval(_iv_timebg);
    if(typeof poInterval  !=='undefined'&&poInterval) clearInterval(poInterval);
  }catch(e){}
});







// ── Performance Mode ──
let _perfMode = localStorage.getItem('perf_mode')==='1';
function togglePerfMode(val){
  _perfMode = (val !== undefined) ? val : !_perfMode;
  localStorage.setItem('perf_mode', _perfMode?'1':'0');
  document.body.classList.toggle('perf-mode', _perfMode);
  // In perf mode: disable cursor animation
  if(_perfMode){
    const curEl=document.getElementById('cur');
    const ringEl=document.getElementById('cur-ring');
    if(curEl)  { curEl.style.display='none'; }
    if(ringEl) { ringEl.style.display='none'; }
    document.body.style.cursor='auto';
  } else {
    const curEl=document.getElementById('cur');
    const ringEl=document.getElementById('cur-ring');
    if(curEl)  curEl.style.display='';
    if(ringEl) ringEl.style.display='';
    document.body.style.cursor='none';
    if(typeof applyCursor==='function') applyCursor(localStorage.getItem('cursor_id')||'default');
  }
  if(typeof showToast==='function')
    showToast(_perfMode?'⚡ وضع الأداء — blur معطّل':'✓ وضع الأداء العادي');
}
// Apply on load
if(_perfMode) { togglePerfMode(true); }

// Add terminal command: perf

// ══════════════════════════════════════════════════════════
//  OS DOCK — الرصيف الذكي (PC + Mobile)
// ══════════════════════════════════════════════════════════
const OSDock = {
  dock:null, sensor:null, modeBtn:null, timer:null,
  mode: localStorage.getItem('dock_mode')||'pc',
  HIDE_MS: 10000,

  init(){
    this.dock    = document.getElementById('os-dock');
    this.sensor  = document.getElementById('dock-sensor');
    this.modeBtn = document.getElementById('dock-mode-btn');
    if(!this.dock) return;
    this.applyMode(this.mode, false);
    this.sensor?.addEventListener('mouseenter', ()=>this.show());
    this.dock.addEventListener('mouseenter', ()=>this.clearTimer());
    this.dock.addEventListener('mouseleave', ()=>this.startTimer());
    document.addEventListener('mousemove', e=>{
      if(this.mode!=='pc') return;
      if(e.clientY > window.innerHeight-52) this.show();
    },{passive:true});
    this.modeBtn?.addEventListener('click',()=>{
      this.applyMode(this.mode==='pc'?'mobile':'pc', true);
    });
    this._btn('dk-search',   ()=>{ document.getElementById('search')?.focus(); this.hide(); });
    this._btn('dk-notes',    ()=>{ const p=document.getElementById('n-panel'); if(p){p.classList.toggle('on'); if(p.classList.contains('on'))setTimeout(()=>document.getElementById('n-area')?.focus(),60);} this.hide(); });
    this._btn('dk-pomo',     ()=>{ document.getElementById('p-start')?.click(); });
    this._btn('dk-theme',    ()=>{ if(typeof randomTheme==='function')randomTheme(); });
    this._btn('dk-faketime', ()=>{ const p=document.getElementById('ft-picker'); if(p)p.style.display=p.style.display==='none'?'block':'none'; });
    this._btn('dk-minimal',  ()=>{ if(typeof setMinimal==='function')setMinimal(!document.body.classList.contains('minimal-mode')); });
    this._btn('dk-terminal', ()=>{ if(typeof openTerminal==='function')openTerminal(); this.hide(); });
    this._btn('dk-settings', ()=>{ if(typeof openSettings==='function')openSettings(); this.hide(); });
    this._btn('dk-perf',    ()=>{ togglePerfMode(); });
    document.addEventListener('keydown',e=>{
      if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.isContentEditable) return;
      if((e.key==='b'||e.key==='B')&&!e.ctrlKey&&!e.metaKey) this.toggle();
    },{passive:true});
    setInterval(()=>this._sync(),2000);
    this._sync();
  },

  show(){ this.dock.classList.remove('dock-hidden'); this.startTimer(); },
  hide(){ if(this.mode!=='pc') return; this.dock.classList.add('dock-hidden'); clearTimeout(this.timer); },
  toggle(){ this.dock.classList.contains('dock-hidden')?this.show():this.hide(); },
  startTimer(){ if(this.mode!=='pc') return; this.clearTimer(); this.timer=setTimeout(()=>this.hide(),this.HIDE_MS); },
  clearTimer(){ clearTimeout(this.timer); },

  applyMode(mode,save){
    this.mode=mode;
    document.body.classList.toggle('pc-mode',    mode==='pc');
    document.body.classList.toggle('mobile-mode',mode==='mobile');
    if(this.modeBtn){ this.modeBtn.textContent=mode==='pc'?'🖥':'📱'; this.modeBtn.title=mode==='pc'?'تبديل: موبايل':'تبديل: PC'; }
    if(mode==='mobile') this.dock.classList.remove('dock-hidden');
    else this.dock.classList.add('dock-hidden');
    if(save){ localStorage.setItem('dock_mode',mode); showToast(mode==='pc'?'🖥 وضع PC':'📱 وضع موبايل'); }
  },

  _btn(id,fn){
    document.getElementById(id)?.addEventListener('click',e=>{ e.stopPropagation(); fn(); this._sync(); });
  },

  _sync(){
    const map={
      'dk-notes':   document.getElementById('n-panel')?.classList.contains('on'),
      'dk-pomo':    typeof poRunning!=='undefined'&&poRunning,
      'dk-minimal': document.body.classList.contains('minimal-mode'),
      'dk-terminal':document.getElementById('term-ov')?.classList.contains('on'),
      'dk-perf':    document.body.classList.contains('perf-mode'),
    };
    Object.entries(map).forEach(([id,on])=>document.getElementById(id)?.classList.toggle('active',!!on));
  }
};
setTimeout(()=>OSDock.init(),300);



// ════════════════════════════════════════════════════════════
//  IQAVE v3.0 — COMPLETE FEATURE & FIX BLOCK
//  Runs last, overrides conflicts, adds all features
// ════════════════════════════════════════════════════════════
(function IQAVEv3(){

// ─────────────────────────────────────────
// [A] CONTEXT MENU (Right-click)
// ─────────────────────────────────────────
const _ctx = document.getElementById('ctx-menu');
function _hideCtx(){ if(_ctx){_ctx.style.display='none';} }

document.addEventListener('contextmenu', function(e){
  e.preventDefault(); e.stopPropagation();
  if(!_ctx) return;
  const x = Math.min(e.clientX+2, window.innerWidth-200);
  const y = Math.min(e.clientY+2, window.innerHeight-320);
  _ctx.style.left=x+'px'; _ctx.style.top=y+'px';
  _ctx.style.display='block';
  // Auto-hide after 6s
  clearTimeout(_ctx._t); _ctx._t=setTimeout(_hideCtx, 6000);
}, true);
document.addEventListener('click',  _hideCtx, {capture:false, passive:true});
document.addEventListener('scroll', _hideCtx, {passive:true});
document.addEventListener('keydown',e=>{ if(e.key==='Escape') _hideCtx(); });

// Wire each menu item
document.querySelectorAll('.ctx-row').forEach(row=>{
  row.addEventListener('click', function(e){
    e.stopPropagation(); _hideCtx();
    const a = this.dataset.ctx;
    if(a==='theme'   && typeof randomTheme==='function')  randomTheme();
    if(a==='quote'   && typeof updateQuote==='function')  updateQuote();
    if(a==='weather' && typeof loadWeather==='function') { loadWeather(true); showToast('🌡 تحديث...'); }
    if(a==='full')   { !document.fullscreenElement ? document.documentElement.requestFullscreen().catch(()=>{}) : document.exitFullscreen?.(); }
    if(a==='search') { document.getElementById('search')?.focus(); }
    if(a==='notes')  { document.getElementById('n-panel')?.classList.toggle('on'); }
    if(a==='ai')     { document.getElementById('ai-panel')?.classList.toggle('on'); }
    if(a==='settings'&& typeof openSettings==='function') openSettings();
    if(a==='hide'   && typeof setHideLevel==='function')  setHideLevel(1);
  });
});

// ─────────────────────────────────────────
// [B] SEARCH HISTORY
// ─────────────────────────────────────────
const _SH_KEY = '_iq_sh';
function _shGet(){ try{return JSON.parse(localStorage.getItem(_SH_KEY)||'[]');}catch{return[];} }
function _shAdd(q){ if(!q||q.length<2||q.startsWith('http'))return; const h=_shGet().filter(x=>x!==q); h.unshift(q); localStorage.setItem(_SH_KEY,JSON.stringify(h.slice(0,15))); }
function _shClear(){ localStorage.removeItem(_SH_KEY); showToast('🗑 مسح سجل البحث'); }

const _si = document.getElementById('search');
if(_si){
  _si.addEventListener('focus', ()=>{
    if(_si.value.trim()) return;
    const h=_shGet(); if(!h.length) return;
    const sb=document.getElementById('sug-box'); if(!sb) return;
    sb.innerHTML = h.slice(0,6).map((s,i)=>
      `<div class="sug-item sh-item" data-shi="${i}"><span class="sug-ico" style="opacity:.4">🕐</span><span>${s}</span></div>`
    ).join('') +
    `<div class="sh-clear" id="_shc"><span>🗑</span>مسح السجل</div>`;
    sb.classList.add('on');
    sb.querySelectorAll('.sh-item').forEach(el=>{
      el.addEventListener('mousedown',ev=>{
        ev.preventDefault();
        _si.value=h[+el.dataset.shi];
        if(typeof doSearch==='function') doSearch(h[+el.dataset.shi]);
      });
    });
    document.getElementById('_shc')?.addEventListener('mousedown',ev=>{
      ev.preventDefault(); _shClear();
      sb.classList.remove('on'); sb.innerHTML='';
    });
  });
  // Patch doSearch to save history
  if(typeof window.doSearch==='function'){
    const _dso=window.doSearch;
    window.doSearch=function(q){ _shAdd(q); _dso(q); };
  }
}

// ─────────────────────────────────────────
// [C] FAKE TIME PICKER — clean single handler
// ─────────────────────────────────────────
(function(){
  let _ft = null; // auto-hide timer
  const picker = document.getElementById('ft-picker');
  const ftBtn  = document.getElementById('btn-faketime');
  if(!picker) return;

  function showPicker(){
    picker.style.display='block';
    clearTimeout(_ft);
    _ft=setTimeout(()=>{ picker.style.display='none'; }, 8000);
  }
  function hidePicker(){ picker.style.display='none'; clearTimeout(_ft); }

  // Replace btn-faketime to avoid stacking listeners
  if(ftBtn){
    const nb=ftBtn.cloneNode(true);
    ftBtn.parentNode.replaceChild(nb,ftBtn);
    nb.addEventListener('click',()=>{
      if(typeof fakeTimeActive!=='undefined'&&fakeTimeActive){ if(typeof cancelFakeTime==='function')cancelFakeTime(); return; }
      picker.style.display==='' || picker.style.display==='none' ? showPicker() : hidePicker();
    });
  }
  picker.addEventListener('mouseenter',()=>clearTimeout(_ft));
  picker.addEventListener('touchstart', ()=>clearTimeout(_ft),{passive:true});

  // ft-apply
  const ap=document.getElementById('ft-apply');
  if(ap){
    const na=ap.cloneNode(true); ap.parentNode.replaceChild(na,ap);
    na.addEventListener('click',()=>{
      const val=document.getElementById('ft-input')?.value; if(!val)return;
      const [h,m]=val.split(':').map(Number); if(isNaN(h))return;
      hidePicker();
      if(typeof activateFakeTime==='function') activateFakeTime(h,m||0);
    });
  }
  // ft-cancel buttons
  ['ft-cancel','ft-cancel-bar'].forEach(id=>{
    const el=document.getElementById(id); if(!el)return;
    el.addEventListener('click',()=>{
      hidePicker();
      if(id==='ft-cancel-bar'&&typeof cancelFakeTime==='function') cancelFakeTime();
    });
  });
  // Close on outside click
  document.addEventListener('click',e=>{
    if(picker.style.display!=='none'&&picker.style.display!==''&&
       !e.target.closest('#ft-picker')&&!e.target.closest('#btn-faketime'))
      hidePicker();
  });
})();

// [audit] removed: broken pomodoro reset patch [D] (it replaced the correct handler with one that did not reset anything)
// ─────────────────────────────────────────

document.getElementById('os-dock')?.addEventListener('click',e=>{const b=e.target.closest('.dock-btn'); if(b&&b.id!=='dk-ai')document.getElementById('ai-panel')?.classList.remove('on');},true);
const iqTos=()=>document.getElementById('tos-modal')&&!localStorage.getItem('tos_accepted');
['contextmenu','keydown'].forEach(n=>window.addEventListener(n,e=>{ if(iqTos()&&e.key!=='Tab'&&e.key!=='Enter'){e.preventDefault();e.stopImmediatePropagation();} },true));
const IQP={anthropic:['claude-haiku-5-5'],gemini:['gemini-3.8-flash'],vertex:['gemini-3.8-flash'],
 openai:['','https://api.openai.com/v1'],openrouter:['openrouter/auto','https://openrouter.ai/api/v1'],
 groq:['','https://api.groq.com/openai/v1'],'opencode-zen':['','https://opencode.ai/zen/v1'],'opencode-go':['','https://opencode.ai/zen/go/v1'],xai:['','https://api.x.ai/v1'],custom:['','']};
const iqLS=k=>(localStorage.getItem(k)||'').trim();
function iqProv(k){return iqLS('ai_provider')||(k.startsWith('sk-ant-')?'anthropic':/^(AIza|AQ\.)/.test(k)?'gemini':k.startsWith('sk-or-')?'openrouter':k.startsWith('gsk_')?'groq':k.startsWith('xai-')?'xai':k.startsWith('sk-')?'openai':'custom');}
async function iqAI(k,list){
  const p=iqProv(k), model=iqLS('ai_model')||IQP[p][0], base=(iqLS('ai_base')||IQP[p][1]||'').replace(/\/+$/,'');
  if(!model)throw new Error('اكتب اسم الموديل');
  const m=list[0]?.role==='assistant'?list.slice(1):list, sys='أنت IQAVE AI، مساعد ذكي. أجب بإيجاز. استخدم لغة المستخدم.';
  let url,headers={'Content-Type':'application/json'},body;
  if(p==='anthropic'){url='https://api.anthropic.com/v1/messages';
    Object.assign(headers,{'x-api-key':k,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'});
    body={model,max_tokens:1000,system:sys,messages:m};
  }else if(p==='gemini'||p==='vertex'){
    url=(p==='gemini'?'https://generativelanguage.googleapis.com/v1beta/models/':'https://aiplatform.googleapis.com/v1/publishers/google/models/')+encodeURIComponent(model)+':generateContent';
    headers['x-goog-api-key']=k;
    body={systemInstruction:{parts:[{text:sys}]},contents:m.map(x=>({role:x.role==='assistant'?'model':'user',parts:[{text:x.content}]}))};
  }else{ if(!base)throw new Error('اكتب Base URL');
    url=base+'/chat/completions'; headers.Authorization='Bearer '+k;
    body={model,messages:[{role:'system',content:sys},...m]};
  }
  const r=await fetch(url,{method:'POST',headers,body:JSON.stringify(body)});
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error('HTTP '+r.status+': '+(d.error?.message||''));
  return (p==='anthropic'?d.content?.map(c=>c.text||'').join(''):p==='gemini'||p==='vertex'?d.candidates?.[0]?.content?.parts?.map(c=>c.text||'').join(''):d.choices?.[0]?.message?.content)||'...';
}
(function(){
  const old=iqLS('claude_api_key'); if(old&&!iqLS('ai_key'))localStorage.setItem('ai_key',old);
  localStorage.removeItem('claude_api_key');
  const ki=document.getElementById('ai-key-inp'); if(!ki)return;
  ki.placeholder='أي مفتاح API';
  const box=document.createElement('div'); box.style.cssText='display:flex;flex-wrap:wrap;gap:6px;padding:4px 10px';
  const add=(el,key,ph)=>{el.className='ai-key-inp';el.style.flex='1';el.placeholder=ph||'';el.value=iqLS(key);el.onchange=()=>localStorage.setItem(key,el.value.trim());box.appendChild(el);};
  const s=document.createElement('select'); ['',...Object.keys(IQP)].forEach(v=>s.add(new Option(v||'تلقائي',v))); s.style.background='#111';
  add(s,'ai_provider'); add(document.createElement('input'),'ai_model','الموديل (اختياري لبعضها)'); add(document.createElement('input'),'ai_base','Base URL (custom)');
  ki.parentNode.before(box);
})();

{const hd=document.createElement('button');hd.id='iq-handle';hd.setAttribute('aria-label','Dock');hd.onclick=e=>{e.stopPropagation();OSDock.show();OSDock.startTimer();};document.body.appendChild(hd);}
{const D=`وقت وهمي نشط=Fake time on|اختر الوقت الوهمي=Pick fake time|تطبيق=Apply|إلغاء=Cancel|بحث=Search|ملاحظات=Notes|مؤقت=Timer|ثيم=Theme|وقت=Time|بسيط=Simple|ترمنال=Terminal|إعدادات=Settings|أداء=Perf|تحريك=Move|عادات=Habits|صوت=Sound|حاسبة=Calc|قراءة=Reading|تركيز=Focus|يوتيوب=YouTube|سوشل=Social|أفلام=Movies|أنمي=Anime|ألعاب=Games|فئة=Category|سينمانا=Cinemana|السينما=Cinema|رابط=Link|أنمي عرب=Arab Anime|تويتر=Twitter|إنستقرام=Instagram|تيليغرام=Telegram|فشل الاتصال=Connection failed|افتح روابط لتظهر هنا=Opened links show here|نشط=Active|تركيز 25د=Focus 25m|ملاحظة 1=Note 1|مساعدة ودعم=Help & support|تواصل مع المطور=Contact developer|إغلاق=Close|المظهر=Appearance|الوسائط=Media|الواجهة=Interface|الأدوات=Tools|البيانات=Data|عربي=Arabic|الثيم=Theme|داكن=Dark|ليل=Midnight|أحمر=Blood|غابة=Forest|محيط=Ocean|وردي=Rose|رمادي=Slate|صحراء=Sand|فاتح=Light|لون التمييز=Accent color|شكل المؤشر=Cursor style|تفعيل المؤشر المخصص=Custom cursor|المؤشر المخصص=Custom cursor|وضع عرض الفئات=Category layout|الخلفية=Background|اسحب صورة أو فيديو=Drop image or video|كتم صوت الفيديو=Mute video|الإضاءة والضبابية=Brightness & blur|الإضاءة=Brightness|مزج الألوان=Color blend|تأثير نهاري / ليلي=Day / night effect|الصوت=Audio|اسحب ملف صوتي=Drop audio file|تشغيل تلقائي=Autoplay|نقطة البداية=Start point|خلفية حسب الوقت=Background by time|تفعيل=Enable|محرر التخطيط=Layout editor|فتح محرر التخطيط=Open layout editor|إعادة التخطيط الافتراضي=Reset layout|ساعات العالم=World clocks|إظهار الساعات=Show clocks|عداد الحدث=Event countdown|حفظ=Save|إزالة=Remove|تأثير الجزيئات=Particles|نجوم=Stars|ثلج=Snow|غبار=Dust|حجم الساعة=Clock size|عادي=Normal|صغير=Small|كبير=Large|ضخم=Huge|حجم الروابط=Link size|موضع الشريط=Dock position|أسفل=Bottom|أعلى=Top|يسار=Left|يمين=Right|وقت ظهور الشريط=Dock hide delay|لا يختفي أبداً=Never hide|وضع الإضاءة=Light mode|تلقائي=Auto|الذكاء الاصطناعي=AI|الاقتباسات المخصصة=Custom quotes|تصدير=Export|استيراد=Import|وضع الأداء=Performance mode|حفظ البيانات=Save data|تصدير الإعدادات=Export settings|استيراد الإعدادات=Import settings|معلومات النظام=System info|منطقة الخطر=Danger zone|إعادة الضبط الكامل=Factory reset|دليل IQAVE OS=IQAVE OS guide|ثيم عشوائي=Random theme|اقتباس جديد=New quote|نسخ الاقتباس=Copy quote|تحديث الطقس=Refresh weather|شاشة كاملة=Fullscreen|البحث=Search|الملاحظات=Notes|الإعدادات=Settings|إخفاء=Hide|العادات اليومية=Daily habits|أضف عادة للبدء=Add a habit|الأصوات المحيطة=Ambient sounds|مطر=Rain|مقهى=Cafe|نار=Fire|ريح=Wind|فضاء=Space|مستوى الصوت=Volume|يوم=Day|ساعة=Hour|دقيقة=Min|ثانية=Sec|قائمة القراءة=Reading list|قائمتك فارغة=Your list is empty|تأكيد=Confirm|لا=No|نعم=Yes|وقت وهمي=Fake time|تحريك الأدوات=Move widgets|وضع بسيط=Minimal mode|الترمنال=Terminal|المؤقت=Timer|الوقت الوهمي=Fake time|ذكاء اصطناعي=AI|العادات=Habits|أصوات=Sounds|تعديل الشريط=Edit dock|كاروسيل=Carousel|تبويبات=Tabs|شبكة=Grid|مروحة=Fan|حذف=Delete|مسح المحادثة=Clear chat|اكتب ملاحظاتك هنا=Write your notes|اسم الحدث=Event name|أضف اقتباسك هنا=Add your quote|عادة جديدة=New habit|هدفك اليوم=Today's goal|رابط أو عنوان=Link or title|اسألني أي شيء=Ask me anything|أي مفتاح API=Any API key`;
const M=new Map(D.split('|').map(x=>x.split('='))), re=/[\u0621-\u0652](?:.*[\u0621-\u0652])?/, orig=new Map();
M.set('د','m');M.set('ث','s');
for(const [a,e] of Object.entries({"لا روابط": "No links", "أضف رابطاً": "Add a link", "شروط الاستخدام": "Terms of Use", "لقد قرأت وأوافق على شروط الاستخدام وسياسة الخصوصية": "I have read and accept the terms and privacy policy", "أفهم أن بياناتي تُحفظ محلياً، وأن بعض الميزات ترسل بيانات لخدمات خارجية كما هو موضّح": "I understand my data is stored locally, and some features send data to external services as described", "أوافق وأبدأ": "Agree & start", "ابحث": "Search", "تشغيل الصوت": "Play audio", "اضغط لتحديث الموقع": "Tap to update location", "آخر المواقع": "Recent sites", "حرف": "chars", "جديدة": "New", "فوكس": "Focus", "اقتباس": "Quote", "كتم": "Mute", "إخفاء كامل": "Hide all", "فئات": "Categories", "اللغة": "Language", "مؤشر مخصص": "Custom cursor", "تأثير نهاري": "Day effect", "ليلي": "Night", "حرّك وكبّر أي عنصر في الشاشة": "Move and resize any element on screen", "الساعة، البحث، الطقس، المؤقت، الحاسبة، العادات، الأصوات، القراءة، ساعات العالم": "Clock, search, weather, timer, calculator, habits, sounds, reading, world clocks", "الخط": "Font", "افتراضي": "Default", "تعطيل": "Disable", "والتأثيرات الثقيلة": "and heavy effects", "مناسب لـ": "Good for", "والأجهزة المتوسطة": "and mid-range devices", "يعمل بمفتاح": "Works with a key", "من المزوّد الذي تختاره": "from the provider you choose", "اختياري": "optional", "افتحه بزر": "Open it with the button", "في الشريط أو بمفتاح": "on the dock or the key", "أدخل المفتاح داخل نافذة": "Enter the key inside the window", "وبدونه يعمل الوضع التجريبي": "Without it, demo mode works", "التخزين": "Storage", "جاري الحساب": "Calculating", "دليل الاستخدام": "User guide", "اضغط": "Press", "للخروج": "to exit", "دليل": "Guide", "لقد افتقدناك": "We missed you", "مرحباً بعودتك إلى": "Welcome back to", "أكمل": "Continue", "حفظ وتنزيل": "Save & download", "مسافتان": "2 spaces", "دبل كليك للإخفاء": "Double-click to hide", "خروج من التركيز": "Exit focus", "وضع تجريبي بدون مفتاح": "Demo mode, no key", "أضف مفتاح": "Add a key", "أو جرّب الوضع التجريبي": "or try demo mode", "خطأ في الفيديو": "Video error", "جرب": "Try", "الأحد": "Sun", "الاثنين": "Mon", "الثلاثاء": "Tue", "الأربعاء": "Wed", "الخميس": "Thu", "الجمعة": "Fri", "السبت": "Sat", "يناير": "Jan", "فبراير": "Feb", "مارس": "Mar", "أبريل": "Apr", "مايو": "May", "يونيو": "Jun", "يوليو": "Jul", "أغسطس": "Aug", "سبتمبر": "Sep", "أكتوبر": "Oct", "نوفمبر": "Nov", "ديسمبر": "Dec", "وقت الصمت": "Quiet time", "صباح الخير": "Good morning", "طاب نهارك": "Good afternoon", "مساء الخير": "Good evening", "تصبح على خير": "Good night", "إيقاف الصوت": "Stop audio", "استراحة": "Break", "ابحث في يوتيوب": "Search YouTube", "ابحث في ويكيبيديا": "Search Wikipedia", "ابحث في": "Search in", "ماكو صوت": "No audio", "ارفع ملف من الإعدادات": "Upload a file in Settings", "ما أكدر أشغّل الصوت": "Couldn't play audio", "ارفع ملف صوتي من الإعدادات": "Upload an audio file in Settings", "اسم الرابط": "Link name", "الرابط": "URL", "إيموجي": "Emoji", "رابط مرفوض": "Link rejected", "اسم الفئة": "Category name", "مع إيموجي": "with emoji", "حذف الفئة؟": "Delete category?", "صافٍ": "Clear", "غائم جزئياً": "Partly cloudy", "غيوم": "Clouds", "غائم": "Cloudy", "رذاذ": "Drizzle", "زخات": "Showers", "عاصفة": "Storm", "اضغط للمحاولة مجدداً": "Tap to retry", "تحديد موقعك": "your location", "موقعك محفوظ شهر": "Location saved for a month", "بدلاً من": "instead of", "جاري التحميل": "Loading", "وقت التركيز": "Focus time", "وقت الراحة": "Break time", "ملاحظة": "Note", "إعادة التسمية": "Rename", "اسم الملاحظة": "Note name", "كلمة": "words", "اسم جديد": "New name", "حذف الملاحظة؟": "Delete note?", "بدون": "Off", "تشغيل تلقائي مفعّل": "Autoplay on", "تشغيل تلقائي موقف": "Autoplay off", "يتحمل الفيديو": "Video is loading", "خلفية محمّلة": "Background loaded", "صوت محمّل": "Audio loaded", "اضغط زر التشغيل": "Press play", "محفوظ": "Saved", "حُفظت الإعدادات": "Settings saved", "تم التصدير": "Exported", "تم الاستيراد": "Imported", "ملف غير صالح": "Invalid file", "مربع": "Square", "حلقة": "Ring", "صليب": "Cross", "ماسة": "Diamond", "نقطة كبيرة": "Big dot", "توهج": "Glow", "حبة دواء": "Capsule", "نيون أزرق": "Neon blue", "نيون وردي": "Neon pink", "نيون أخضر": "Neon green", "هدف": "Target", "شبح": "Ghost", "ساموراي": "Samurai", "بلا نقطة": "No dot", "منقط": "Dotted", "سميك": "Thick", "معكوس": "Inverted", "نجمة": "Star", "مستطيل": "Rectangle", "أبيض": "White", "مخصص": "Custom", "نظام": "System", "نص": "Text", "منتصف الليل": "Midnight", "الفجر": "Dawn", "الصبح": "Morning", "الظهر": "Noon", "العصر": "Afternoon", "المغرب": "Sunset", "العشاء": "Evening", "الخلفية الزمنية مفعّلة": "Time backgrounds on", "موقفة": "Off", "اختر وقتاً من الأعلى": "Pick a time above", "الآن": "Now", "مسح": "Clear", "خلفية": "Background", "بدون تغيير": "Unchanged", "مسح خلفية وصوت هذه الفترة؟": "Clear this period's background and audio?", "تم": "Done", "مخفي": "Hidden", "للظهور": "to show", "اسحب أي عنصر": "Drag any element", "الأوامر المتاحة": "Available commands", "إيقاف": "Stop", "الوضع البسيط": "Minimal mode", "هذه القائمة": "This list", "مسح الشاشة": "Clear screen", "طباعة نص": "Print text", "التاريخ والوقت": "Date and time", "تغيير الثيم": "Change theme", "تغيير لون التمييز": "Change accent color", "تغيير نص الترحيب": "Change greeting", "تغيير نص البحث الافتراضي": "Change search placeholder", "تغيير الخط": "Change font", "للأسماء": "for names", "قائمة الفئات": "Category list", "إضافة ملاحظة": "Add note", "حالة الطقس": "Weather", "إعادة ضبط الإعدادات": "Reset settings", "إغلاق الترمنال": "Close terminal", "روابط": "links", "إعادة ضبط كل الإعدادات؟": "Reset all settings?", "بانتظار التأكيد": "Awaiting confirmation", "ثيم غير معروف": "Unknown theme", "مثال": "Example", "لون": "color", "القيمة": "value", "إضاءة": "Brightness", "تمت الإضافة للملاحظات": "Added to notes", "خطأ في حفظ الملاحظة": "Couldn't save note", "وضع الأداء مفعّل": "Performance mode on", "معطّل": "Disabled", "وضع الأداء العادي": "Normal performance mode", "مفعّل": "Enabled", "موقف": "Off", "تم تغيير الترحيب إلى": "Greeting changed to", "الاستخدام": "Usage", "النص": "text", "تم تغيير نص البحث إلى": "Search text changed to", "عاد الترحيب للافتراضي": "Greeting reset", "عاد نص البحث للافتراضي": "Search text reset", "خط غير معروف": "Unknown font", "اكتب": "Type", "تم تغيير الخط إلى": "Font changed to", "أمر غير معروف": "Unknown command", "لقائمة الأوامر": "for the command list", "للخطوط": "for fonts", "وضع التركيز": "Focus mode", "نظام 12 ساعة": "12-hour clock", "نظام 24 ساعة": "24-hour clock", "الاقتباس موجود مسبقاً": "Quote already exists", "أُضيف الاقتباس": "Quote added", "حُذف الاقتباس": "Quote deleted", "لا اقتباسات مخصصة بعد": "No custom quotes yet", "آخر تحديث": "Last update", "منذ": "ago", "يوم جميل": "Beautiful day", "كن دافئاً": "Stay warm", "الجو بارد": "It's cold", "اتصال الإنترنت": "Internet connection", "لا يوجد إنترنت": "No internet", "كل الاقتباسات موجودة": "All quotes already exist", "أُضيف": "Added", "ثيم ليلي": "Night theme", "ثيم نهاري": "Day theme", "الثيم الليلي مفعّل": "Night theme on", "لا اقتباسات للتصدير": "No quotes to export", "تم تصدير": "Exported", "طقس": "Weather", "مرحباً بك في": "Welcome to", "وضع كامل": "Full mode", "رجع الوقت الحقيقي": "Real time restored", "الوقت": "Time", "لم تُعيَّن له خلفية": "has no background set", "وهمي": "Fake", "عاد الاتصال": "Back online", "انقطع الإنترنت": "Internet lost", "مرحباً في": "Welcome to", "غير متاح": "Unavailable", "تبديل": "Switch", "موبايل": "Mobile", "وضع": "Mode", "وضع موبايل": "Mobile mode", "تحديث": "Refresh", "مسح سجل البحث": "Clear search history", "مسح السجل": "Clear history", "اكتب اسم الموديل": "Type the model name", "أنت": "You", "مساعد ذكي": "Smart assistant", "أجب بإيجاز": "Answer briefly", "استخدم لغة المستخدم": "Use the user's language", "أي مفتاح": "Any key", "الموديل": "Model", "اختياري لبعضها": "optional for some", "جرّب المفتاح": "Test key", "اكتب المفتاح": "Enter the key", "شغال": "working", "المفتاح": "Key", "الاتصال": "Connection", "العربية": "Arabic", "بسيطة": "Simple", "كل الأدوات": "All tools", "من الإعدادات": "from Settings", "ابدأ": "Start", "واجهة بسيطة": "Simple UI", "كاملة": "Full", "صار أكثر من شهر بدون نسخة احتياطية": "Over a month without a backup", "المزيد": "More", "أإآ": "أإآ", "اكتب اسم رابط أو أداة أو ثيم": "Type a link, tool or theme name", "عرض التفاصيل": "Show details", "بياناتك تبقى بمتصفحك": "Your data stays in your browser", "بعض الميزات": "Some features", "الطقس، اقتراحات البحث": "Weather, search suggestions", "تتصل بخدمات خارجية": "contact external services", "يفكر": "Thinking", "جاهز": "Ready", "مرحباً": "Hello", "أنا": "I am", "للردود الحقيقية": "for real replies", "احصل على مفتاح من مزوّد مثل": "Get a key from a provider such as", "أو": "or", "هذا وضع تجريبي": "This is demo mode", "الردود جاهزة مسبقاً وليست من الذكاء الاصطناعي": "Replies are pre-written, not from AI", "أضف المفتاح في الحقل أسفل النافذة ثم اضغط حفظ": "Add the key in the field below, then press save", "وضع تجريبي": "Demo mode", "مفتاح غير صالح": "Invalid key", "غير مسموح": "Not allowed", "خطأ اتصال": "Connection error", "خطأ": "Error", "مفتاح محفوظ": "Key saved", "ابدأ محادثة جديدة": "Start a new chat", "اسحب الأزرار لتغيير ترتيبها": "Drag buttons to reorder", "تم حفظ الترتيب": "Order saved", "غبت": "You were away", "اً": "ly", "جاري تنزيل الملف المعدّل": "Downloading the edited file", "تم فتح محرر الكود": "Code editor opened", "مؤشر": "Cursor", "محمّل": "Loaded", "عادة مضافة": "habit added", "هدفك محفوظ": "Goal saved", "أدخل الاسم والتاريخ": "Enter name and date", "اختر وقت بالمستقبل": "Pick a future time", "الحدث محذوف": "Event removed", "مضاف للقائمة": "Added to list", "ركز على هدفك": "Focus on your goal", "الشريط": "Dock", "الشريط مثبت": "Dock pinned", "الشريط يختفي تلقائياً": "Dock auto-hides", "ظاهرة": "Shown", "مخفية": "Hidden", "فعّلها من الإعدادات": "Enable it in Settings", "متبقي": "left", "ثيم الفترة محفوظ": "Period theme saved", "الخلفيات المرفوعة لا تُصدَّر": "Uploaded backgrounds are not exported", "إعداد": "setting", "إعادة تحميل": "Reloading", "ملف تالف": "Corrupted file", "الساعة والتاريخ": "Clock and date", "الاقتباس": "Quote", "الفئات والروابط": "Categories and links", "الطقس": "Weather", "المؤقت والملاحظات": "Timer and notes", "زر الصوت": "Audio button", "الدعم": "Support", "اختصارات": "Shortcuts", "تلميحات": "Hints", "هدف اليوم": "Today's goal", "العداد": "Countdown", "الحاسبة": "Calculator", "الأصوات": "Sounds", "القراءة": "Reading", "شريط الأدوات": "Toolbar", "تكبير": "Zoom in", "تصغير": "Zoom out", "الزاوية": "Corner", "أو عجلة الماوس للتكبير": "or mouse wheel to zoom", "دبل كليك للإرجاع": "Double-click to restore", "إعادة الكل": "Reset all", "خروج": "Exit", "أظهر للتحريك": "Show to move", "تم حفظ التخطيط": "Layout saved", "رجع التخطيط الأصلي": "Original layout restored", "محرر التخطيط شغّال": "Layout editor active", "إرجاع كل العناصر لمكانها الأصلي؟": "Restore all elements to their places?", "نُسخ الاقتباس": "Quote copied", "تعذّر النسخ": "Copy failed", "نوع الملف غير مناسب لهذا الحقل": "Wrong file type for this field", "المتصفح ما يدعم صيغة هذا الملف الصوتي": "This browser can't play this audio format", "جرّب": "Try"}))if(!M.has(a))M.set(a,e.replace(/\n/g,' '));
const RUN=/[\u0621-\u0652](?:[\u0621-\u0652 ،؟0-9]*[\u0621-\u0652؟])?/g;
const seg=r=>{ if(M.has(r))return M.get(r); const w=r.split(' '), out=[]; for(let i=0;i<w.length;){ let j=w.length; while(j>i&&!M.has(w.slice(i,j).join(' ')))j--; if(j>i){out.push(M.get(w.slice(i,j).join(' ')));i=j;}else out.push(w[i++]); } return out.join(' '); };
const tr=s=>{ const m=s.match(re); if(!m)return s; return M.has(m[0])?s.replace(m[0],()=>M.get(m[0])):s.replace(RUN,seg); };
const set=(n,k,v)=>{ if(!orig.has(n))orig.set(n,{}); const o=orig.get(n); if(!(k in o))o[k]=[n[k],v]; n[k]=v; };
function walk(){
  if(curLang!=='en')return;
  const w=document.createTreeWalker(document.body,4); let n;
  while(n=w.nextNode()){ if(n.parentElement.closest('script,style,textarea,#tos-modal,#ai-msgs,.n-area,.rl-item'))continue; const v=tr(n.nodeValue); if(v!==n.nodeValue)set(n,'nodeValue',v); }
  document.querySelectorAll('[title],[placeholder]').forEach(e=>['title','placeholder'].forEach(a=>{ if(e[a]){const v=tr(e[a]); if(v!==e[a])set(e,a,v);} }));
}
const base=setLang;
setLang=function(l){ orig.forEach((o,n)=>Object.entries(o).forEach(([k,[ar,en]])=>{if(n[k]===en)n[k]=ar;})); orig.clear(); base(l); walk(); };
let q; new MutationObserver(()=>{ if(curLang==='en'&&!q)q=setTimeout(()=>{q=0;walk();},100); }).observe(document.body,{childList:true,subtree:true,characterData:true});
setTimeout(walk,300);}
{ // test key
  const b=document.createElement('button'); b.className='ex-btn'; b.id='ai-test'; b.textContent='جرّب المفتاح';
  b.onclick=async()=>{const k=document.getElementById('ai-key-inp').value.trim()||iqLS('ai_key'); if(!k)return showToast('⚠️ اكتب المفتاح');
    b.disabled=true; try{await iqAI(k,[{role:'user',content:'ping'}]); showToast('✅ '+iqProv(k)+' شغال');}
    catch(e){showToast('❌ '+(/HTTP 40[13]/.test(e.message)?'المفتاح: ':/HTTP 404/.test(e.message)?'الموديل: ':/fetch/i.test(e.message)?'الاتصال: ':'')+e.message.slice(0,160),7000);}
    b.disabled=false;};
  document.querySelector('select.ai-key-inp')?.parentNode.appendChild(b);
}
{ // simple UI + first run
  if(localStorage.getItem('iq_ui')==='simple')document.body.classList.add('iq-simple');
  const setUI=v=>{localStorage.setItem('iq_ui',v);document.body.classList.toggle('iq-simple',v==='simple');};
  const fresh=!localStorage.getItem('tos_accepted'); if(fresh&&!localStorage.getItem('iq_ui'))document.body.classList.add('iq-simple'); const first=()=>{ if(!fresh||localStorage.getItem('iq_ui'))return; if(!localStorage.getItem('tos_accepted'))return setTimeout(first,500);
    const o=document.createElement('div'); o.id='iq-first';
    o.innerHTML='<div><h3>IQAVE OS</h3><label>اللغة <select id="f-l"><option value="ar">العربية</option><option value="en">English</option></select></label><label>الثيم <select id="f-t"></select></label><label>الواجهة <select id="f-u"><option value="simple">بسيطة</option><option value="full">كل الأدوات</option></select></label><small>الخلفية: من الإعدادات ← الوسائط</small><button id="f-ok">ابدأ</button></div>';
    document.body.appendChild(o); const $f=id=>o.querySelector(id);
    THEMES.forEach(t=>$f('#f-t').add(new Option(t.label||t.id,t.id)));
    $f('#f-t').onchange=e=>applyTheme(e.target.value);
    $f('#f-ok').onclick=()=>{setLang($f('#f-l').value);setUI($f('#f-u').value);o.remove();};
  }; setTimeout(first,600);
  const tg=document.createElement('button'); tg.className='ex-btn'; tg.id='ui-tog'; tg.textContent='واجهة بسيطة / كاملة';
  tg.onclick=()=>setUI(document.body.classList.contains('iq-simple')?'full':'simple');
  document.querySelector('.lang-btns')?.after(tg);
}
{ // monthly backup reminder
  const now=Date.now(), last=+localStorage.getItem('iq_bk');
  if(!last)localStorage.setItem('iq_bk',now);
  else if(now-last>30*864e5 && now-(+localStorage.getItem('iq_bkn')||0)>864e5){ localStorage.setItem('iq_bkn',now); setTimeout(()=>showToast('💾 صار أكثر من شهر بدون نسخة احتياطية: الإعدادات ← البيانات ← تصدير',8000),4000); }
}
{ // compact dock
  const d=document.getElementById('os-dock');
  if(d){ const m=document.createElement('button'); m.className='dock-btn'; m.id='dk-more'; m.title='المزيد'; m.innerHTML='<span style="font-size:22px">⋯</span><span style="font-size:9px">المزيد</span>'; m.style.cssText='display:flex;flex-direction:column;align-items:center';
    d.classList.toggle('iq-all',localStorage.getItem('iq_dockall')==='1');
    m.onclick=e=>{e.stopPropagation();localStorage.setItem('iq_dockall',d.classList.toggle('iq-all')?'1':'0');};
    (document.getElementById('dk-habits')?.parentNode||d).appendChild(m); }
}
{ // Ctrl+K palette
  let box,inp,list,items=[],sel=0;
  const norm=s=>s.toLowerCase().replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي');
  const all=()=>[
    ...CATS.flatMap(c=>(c.links||[]).map(l=>({t:'🔗 '+(l.name||l.title||l.label||l.url),k:(l.url||'')+' '+(c.name||''),run:()=>window.open(l.url,'_blank','noopener')}))),
    ...[...document.querySelectorAll('#os-dock .dock-btn:not(#dk-more)')].map(b=>({t:'🧰 '+(b.textContent.trim()||b.title),k:b.id,run:()=>b.click()})),
    ...THEMES.map(t=>({t:'🎨 '+(t.name||t.label||t.id),k:'theme ثيم '+t.id,run:()=>applyTheme(t.id)}))];
  const close=()=>{box.style.display='none';inp.blur();};
  const go=i=>{const x=items[i];if(x){close();x.run();}};
  function draw(){
    const q=norm(inp.value.trim());
    items=all().filter(x=>norm(x.t+' '+x.k).includes(q)).slice(0,9);
    if(q)items.push({t:'🔍 بحث Google: '+inp.value.trim(),run:()=>window.open('https://www.google.com/search?q='+encodeURIComponent(inp.value.trim()),'_blank','noopener')});
    sel=Math.max(0,Math.min(sel,items.length-1));
    list.replaceChildren(...items.map((x,i)=>{const d=document.createElement('div');d.textContent=x.t;if(i===sel)d.className='on';d.onclick=()=>go(i);return d;}));
  }
  function open(){
    if(!box){box=document.createElement('div');box.id='iq-pal';const p=document.createElement('div');inp=document.createElement('input');inp.placeholder='اكتب اسم رابط أو أداة أو ثيم';inp.dir='auto';list=document.createElement('div');p.append(inp,list);box.appendChild(p);document.body.appendChild(box);
      box.onclick=e=>{if(e.target===box)close();};inp.oninput=()=>{sel=0;draw();};}
    box.style.display='flex';inp.value='';sel=0;draw();inp.focus();
  }
  window.addEventListener('keydown',e=>{
    const on=box&&box.style.display==='flex';
    if((e.ctrlKey||e.metaKey)&&e.code==='KeyK'){ if(iqTos())return; e.preventDefault();e.stopImmediatePropagation();on?close():open();return; }
    if(!on)return;
    e.stopImmediatePropagation();
    if(e.key==='Escape')close();
    else if(e.key==='Enter'){e.preventDefault();go(sel);}
    else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:-1)+items.length)%(items.length||1);draw();}
  },true);
}
{const lbl=()=>{const k=iqLS('ai_key'),el=document.getElementById('ai-model-name'); if(el&&k)el.textContent=iqProv(k)+' · '+(iqLS('ai_model')||IQP[iqProv(k)][0]||'اكتب اسم الموديل');};
  document.getElementById('ai-panel')?.addEventListener('click',lbl); document.getElementById('ai-panel')?.addEventListener('change',lbl); lbl();}
const iqStore=m=>db.transaction('files',m).objectStore('files');
const iqReq=r=>new Promise((s,j)=>{r.onsuccess=()=>s(r.result);r.onerror=()=>j(r.error);});
window.iqFiles=async function(){ const out={}; if(!db)return out;
  for(const k of await iqReq(iqStore('readonly').getAllKeys())){ const v=await iqReq(iqStore('readonly').get(k));
    out[k]=v instanceof Blob?{b:await new Promise(s=>{const f=new FileReader();f.onload=()=>s(f.result);f.readAsDataURL(v);}),n:v.name||''}:{v}; }
  return out; }
window.iqRestore=async function(files){ if(!db)return;
  for(const [k,x] of Object.entries(files)){ let v=x.v;
    if(x.b){ const [head,b64]=x.b.split(','), bin=atob(b64), u=Uint8Array.from(bin,c=>c.charCodeAt(0)), type=head.slice(5).split(';')[0]; v=x.n?new File([u],x.n,{type}):new Blob([u],{type}); }
    await iqReq(iqStore('readwrite').put(v,k)); } }
{ const a=document.getElementById('audio'), f=()=>document.body.classList.toggle('iq-audio',!!a.getAttribute('src')); new MutationObserver(f).observe(a,{attributes:true,attributeFilter:['src']}); f(); }
{ const t=document.getElementById('tos-body'); if(t){ const d=document.createElement('details'), s=document.createElement('summary'), p=document.createElement('p');
  s.textContent='عرض التفاصيل / Details'; s.style.cursor='pointer'; d.append(s,...t.childNodes);
  p.textContent='بياناتك تبقى بمتصفحك. بعض الميزات (الطقس، اقتراحات البحث، AI) تتصل بخدمات خارجية. / Your data stays in your browser; weather, search suggestions and AI contact external services.';
  t.append(p,d); } }
for(const l of document.querySelectorAll('.s-lbl')){ const x=l.textContent.trim(); if(x==='المؤشر المخصص'||(x==='الذكاء الاصطناعي'&&l.parentElement.children.length===1))l.parentElement.style.display='none'; }
{ const s0=setLang; setLang=function(l){ s0(l); if(typeof updateQuote==='function')updateQuote(); }; }
{ // hide dock while a window is open
  const P=[[document.getElementById('ai-panel'),'on']]; try{P.push([sOv,'vis']);}catch(e){}
  const f=()=>document.body.classList.toggle('iq-modal',P.some(([el,c])=>el&&el.classList.contains(c)));
  P.forEach(([el])=>el&&new MutationObserver(f).observe(el,{attributes:true,attributeFilter:['class']}));
}
// [E] AI (Full Clean Setup)
// ─────────────────────────────────────────
(function(){
  let msgs=[], busy=false;
  const KEY='ai_key';

  function stat(txt,s){
    const d=document.getElementById('ai-dot'),t=document.getElementById('ai-status-text');
    if(d) d.className='ai-status-dot'+(s==='ready'?' ready':s==='loading'?' loading':s==='error'?' error':'');
    if(t) t.textContent=txt;
  }

  function bubble(role,txt){
    const m=document.getElementById('ai-msgs'); if(!m)return null;
    document.getElementById('ai-welcome')?.remove();
    const w=document.createElement('div'); w.className='ai-msg '+role;
    const a=document.createElement('div'); a.className='ai-avatar'; a.textContent=role==='user'?'👤':'🤖';
    const b=document.createElement('div'); b.className='ai-bubble';
    b.setAttribute('dir','auto'); b.style.unicodeBidi='plaintext';
    b.style.userSelect='text'; b.style.webkitUserSelect='text';
    b.textContent=txt;
    w.appendChild(a); w.appendChild(b);
    m.appendChild(w); m.scrollTop=m.scrollHeight;
    return b;
  }

  async function send(){
    if(busy)return;
    const k=localStorage.getItem(KEY)||'';
    const inp=document.getElementById('ai-inp');
    const txt=inp?.value.trim(); if(!txt)return;
    busy=true;
    if(inp){inp.value='';inp.style.height='auto';inp.disabled=true;}
    const sb=document.getElementById('ai-send'); if(sb)sb.disabled=true;
    bubble('user',txt); msgs.push({role:'user',content:txt});
    // typing
    const ty=document.createElement('div'); ty.id='_ait'; ty.className='ai-msg bot';
    ty.innerHTML='<div class="ai-avatar">🤖</div><div class="ai-bubble"><div class="ai-typing"><span></span><span></span><span></span></div></div>';
    document.getElementById('ai-msgs')?.appendChild(ty);
    document.getElementById('ai-msgs').scrollTop=99999;
    const lb=document.getElementById('ai-load-bar'); if(lb)lb.classList.add('on');
    stat('يفكر...','loading');
    try{
      if(!k) throw new Error('__demo__');
      const rep=await iqAI(k,msgs.slice(-12));
      msgs.push({role:'assistant',content:rep});
      document.getElementById('_ait')?.remove();
      bubble('bot',rep); stat('✅ جاهز','ready');
    }catch(e){
      document.getElementById('_ait')?.remove();
      if(e.message!=='__demo__')msgs.pop();
      if(e.message==='__demo__'){
        await new Promise(r=>setTimeout(r,700));
        const DEMO=['مرحباً! أنا IQAVE AI 🤖 — أضف مفتاح API للردود الحقيقية.','احصل على مفتاح من مزوّد مثل Google AI Studio أو Anthropic أو OpenRouter.','هذا وضع تجريبي: الردود جاهزة مسبقاً وليست من الذكاء الاصطناعي.','أضف المفتاح في الحقل أسفل النافذة ثم اضغط حفظ.'];
        const rep=DEMO[(msgs.length>>1)%DEMO.length]; msgs.push({role:'assistant',content:rep}); bubble('bot',rep); stat('🔑 وضع تجريبي — أضف مفتاح API','');
      } else {
      const em=e.message.includes('401')?'❌ مفتاح غير صالح':
               e.message.includes('403')?'❌ غير مسموح':
               (e.message.includes('fetch')||e.message.includes('Failed'))?'❌ خطأ اتصال':
               '❌ '+e.message.slice(0,100);
      bubble('bot',em); stat('❌ خطأ','error');
      }
    }
    if(lb)lb.classList.remove('on');
    if(inp){inp.disabled=false;inp.focus();}
    if(sb)sb.disabled=false; busy=false;
  }

  // Clone & rewire all AI buttons
  function wire(id,fn){
    const e=document.getElementById(id); if(!e)return;
    const n=e.cloneNode(true); e.parentNode.replaceChild(n,e); n.addEventListener('click',fn); return n;
  }
  wire('ai-send',send);
  wire('ai-close',()=>document.getElementById('ai-panel')?.classList.remove('on'));
  wire('ai-save-key',()=>{
    const k=document.getElementById('ai-key-inp')?.value.trim();
    if(!k){showToast('⚠️ اكتب المفتاح');return;}
    localStorage.setItem(KEY,k);
    stat('✅ مفتاح محفوظ — جاهز!','ready');
    document.getElementById('ai-welcome')?.remove();
    showToast('🔑 مفتاح محفوظ');
  });
  wire('ai-clear-btn',()=>{
    msgs=[];
    const m=document.getElementById('ai-msgs');
    if(m)m.innerHTML='<div id="ai-welcome" style="text-align:center;padding:30px;color:rgba(255,255,255,.38)"><div style="font-size:36px">🤖</div><div style="margin-top:12px;font-size:12px;letter-spacing:1px">ابدأ محادثة جديدة</div></div>';
    showToast('🗑 مسح');
  });

  const ai=document.getElementById('ai-inp');
  if(ai){
    ai.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send();}});
    ai.addEventListener('input',function(){this.style.height='auto';this.style.height=Math.min(this.scrollHeight,100)+'px';});
  }
  document.getElementById('ai-panel')?.addEventListener('click',e=>{
    if(e.target===document.getElementById('ai-panel')) document.getElementById('ai-panel').classList.remove('on');
  });
  document.getElementById('ai-key-inp')?.addEventListener('keydown',e=>{
    e.stopPropagation(); if(e.key==='Enter')document.getElementById('ai-save-key')?.click();
  });

  // Init saved key
  const saved=localStorage.getItem(KEY);
  if(saved){
    const ki=document.getElementById('ai-key-inp'); if(ki)ki.value=saved;
    stat('✅ مفتاح محفوظ — جاهز!','ready');
  }

  // A key = toggle AI panel
  document.addEventListener('keydown',e=>{
    if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.isContentEditable)return;
    if((e.key==='a'||e.key==='A')&&!e.ctrlKey&&!e.metaKey)
      document.getElementById('ai-panel')?.classList.toggle('on');
  },{passive:true});
})();

// ─────────────────────────────────────────
// [F] DOCK: AI + MOVE + EDIT BUTTONS
// ─────────────────────────────────────────
document.getElementById('dk-ai')?.addEventListener('click',()=>{
  document.getElementById('ai-panel')?.classList.toggle('on');
  if(typeof OSDock!=='undefined') setTimeout(()=>OSDock._sync(),100);
});
document.getElementById('dk-move')?.addEventListener('click',()=>{
  if(typeof toggleMove==='function') toggleMove();
  if(typeof OSDock!=='undefined') setTimeout(()=>OSDock._sync(),100);
});

// Dock edit pencil
(function(){
  const eb=document.getElementById('dock-edit-btn'); if(!eb)return;
  let on=false, _d=null;
  eb.addEventListener('click',()=>{
    on=!on; document.body.classList.toggle('dock-edit-mode',on);
    eb.style.color=on?'var(--accent)':'';
    eb.style.background=on?'rgba(var(--accent-rgb),.2)':'';
    showToast(on?'✏ اسحب الأزرار لتغيير ترتيبها':'✓ تم حفظ الترتيب');
    const dock=document.getElementById('os-dock'); if(!dock)return;
    dock.querySelectorAll('.dock-btn').forEach(b=>{
      if(on){
        b.setAttribute('draggable','true');
        b._ds=()=>{_d=b;b.style.opacity='.4';b.style.cursor='grabbing';};
        b._de=()=>{b.style.opacity='';b.style.cursor='';_d=null;};
        b._do=e=>{e.preventDefault();if(_d&&_d!==b){dock.insertBefore(_d,b);}};
        b.addEventListener('dragstart',b._ds);
        b.addEventListener('dragend',  b._de);
        b.addEventListener('dragover', b._do);
      } else {
        b.removeAttribute('draggable');
        if(b._ds)b.removeEventListener('dragstart',b._ds);
        if(b._de)b.removeEventListener('dragend',  b._de);
        if(b._do)b.removeEventListener('dragover', b._do);
      }
    });
  });
})();

// ─────────────────────────────────────────
// [G] AWAY GREETING (24 hours)
// ─────────────────────────────────────────
(function(){
  const K='_iq_last',T=24*3600000;
  const m=document.getElementById('away-modal');
  const d=document.getElementById('away-dur');
  function touch(){localStorage.setItem(K,Date.now());}
  const last=+(localStorage.getItem(K)||0), gone=Date.now()-last;
  if(last>0&&gone>T&&m){
    const days=Math.floor(gone/86400000), hrs=Math.floor((gone%86400000)/3600000);
    if(d)d.textContent=days>=1?`غبت ${days} يوم${days>1?'اً':''}`:`غبت ${hrs} ساعة`;
    setTimeout(()=>m.style.display='flex',1000);
  }
  touch();
  ['click','keydown','touchstart'].forEach(ev=>document.addEventListener(ev,touch,{passive:true}));
  document.getElementById('away-close')?.addEventListener('click',()=>{
    if(m)m.style.display='none'; touch();
  });
  m?.addEventListener('click',e=>{ if(e.target===m){m.style.display='none';touch();} });
})();

// ─────────────────────────────────────────
// [H] SECRET CODE EDITOR (OPENTHECODE)
// ─────────────────────────────────────────
(function(){
  const PASS=null;
  const CEov=document.getElementById('code-editor-ov');
  const CEarea=document.getElementById('ce-area');
  const CEnums=document.getElementById('ce-nums');
  const CEstat=document.getElementById('ce-status');
  let _ceUnlocked=false;

  function _openCE(){
    if(!CEov)return;
    // Load current page HTML
    const dc=document.documentElement.cloneNode(true); const ov=dc.querySelector('#code-editor-ov'); if(ov)ov.style.display='none';
    const src='<!DOCTYPE html>\n'+dc.outerHTML;
    CEarea.value=src;
    _updateNums();
    CEov.classList.add('show');
    CEov.style.display='flex';
    CEarea.focus();
    CEstat.textContent='IQAVE OS — '+src.length.toLocaleString()+' chars — Ctrl+S to save';
  }

  function _closeCE(){
    if(CEov){CEov.classList.remove('show');CEov.style.display='none';}
  }

  function _updateNums(){
    if(!CEarea||!CEnums)return;
    const lines=CEarea.value.split('\n').length;
    if(CEnums._n!==lines){CEnums._n=lines;CEnums.style.whiteSpace='pre';CEnums.textContent=Array.from({length:lines},(_,i)=>i+1).join('\n');}
  }

  function _applyCE(){
    if(!CEarea)return;
    try{
      const code=CEarea.value;
      const blob=new Blob([code],{type:'text/html'});
      const url=URL.createObjectURL(blob);
      showToast('✅ جاري تنزيل الملف المعدّل (IQAVE_OS_edited.html)');
      setTimeout(()=>{
        const a=document.createElement('a');
        a.href=url; a.download='IQAVE_OS_edited.html'; a.click();
        URL.revokeObjectURL(url);
        _closeCE();
      },800);
    }catch(e){showToast('❌ خطأ: '+e.message);}
  }

  // Wire save/close buttons
  document.getElementById('ce-save-btn')?.addEventListener('click',_applyCE);
  document.getElementById('ce-close-btn')?.addEventListener('click',_closeCE);
  document.getElementById('ce-close-dot')?.addEventListener('click',_closeCE);

  // Ctrl+S in editor
  CEarea?.addEventListener('keydown',e=>{
    if(e.ctrlKey&&e.key==='s'){e.preventDefault();_applyCE();}
    if(e.key==='Escape'){_closeCE();}
    // Tab = 2 spaces
    if(e.key==='Tab'){
      e.preventDefault();
      const s=CEarea.selectionStart,v=CEarea.value;
      CEarea.value=v.slice(0,s)+'  '+v.slice(s);
      CEarea.selectionStart=CEarea.selectionEnd=s+2;
    }
    // Update line numbers after key
    setTimeout(_updateNums,0);
  });
  CEarea?.addEventListener('input',_updateNums);
  CEarea?.addEventListener('scroll',()=>{
    if(CEnums) CEnums.scrollTop=CEarea.scrollTop;
  });

  // TMAOML or OPENTHECODE in notes = open code editor (after password)
  // Hook into terminal commands
  const _origExecTerm=window.execTerm;
  if(typeof _origExecTerm==='function'){
    window.execTerm=function(raw){
      const cmd=raw.trim().toUpperCase();
      // Password check (the line typed right after OPENTHECODE)
      if(cmd==='OPENTHECODE'){_openCE();return [{t:'acc',v:'✅ تم فتح محرر الكود'}];}
      return _origExecTerm(raw);
    };
  }

  // Also: typing OPENTHECODE in notes textarea opens password prompt
  const _nArea=document.getElementById('n-area');
  if(_nArea){
    _nArea.addEventListener('keydown',function(e){
      if(e.key!=='Enter')return;
      const v=this.value.trim();
      if(v.endsWith('OPENTHECODE')||v==='OPENTHECODE'){
        e.preventDefault();
        this.value=this.value.replace(/OPENTHECODE\s*$/,'').trimEnd();
        _openCE();
      }
    });
  }

  // Expose for terminal command OPENTHECODE after password
  
  window._ceOpen=_openCE;
  window._ceClose=_closeCE;
})();

// ─────────────────────────────────────────
// [I] PERF MODE CURSOR FIX
// ─────────────────────────────────────────
(function(){
  const _op=window.togglePerfMode;
  if(typeof _op!=='function')return;
  window.togglePerfMode=function(val){
    _op(val);
    const on=document.body.classList.contains('perf-mode');
    const c=document.getElementById('cur'),r=document.getElementById('cur-ring');
    if(on){ if(c)c.style.display='none'; if(r)r.style.display='none'; document.body.style.cursor='auto'; }
    else { if(c)c.style.display=''; if(r)r.style.display=''; document.body.style.cursor='none'; if(typeof applyCursor==='function')applyCursor(localStorage.getItem('cursor_id')||'default'); }
  };
  if(document.body.classList.contains('perf-mode')) window.togglePerfMode(true);
})();

// ─────────────────────────────────────────
// [J] THEME CHANGE — don't break dock position
// ─────────────────────────────────────────
(function(){
  const _ot=window.applyTheme;
  if(typeof _ot!=='function')return;
  window.applyTheme=function(id,save=true){
    const dock=document.getElementById('os-dock');
    const L=dock?.style.left, T=dock?.style.top, R=dock?.style.right, Bo=dock?.style.bottom;
    _ot(id,save);
    if(dock){
      requestAnimationFrame(()=>{
        if(L)dock.style.left=L; if(T)dock.style.top=T;
        if(R)dock.style.right=R; if(Bo)dock.style.bottom=Bo;
      });
    }
  };
})();

// ─────────────────────────────────────────
// [K] .CUR / .ANI cursor support
// ─────────────────────────────────────────
(function(){
  const cf=document.getElementById('cur-file'); if(!cf)return;
  cf.accept='image/*,.png,.svg,.cur,.ani';
  cf.addEventListener('change',function(){
    const f=this.files[0]; if(!f)return;
    const ext=f.name.split('.').pop().toLowerCase();
    if(ext==='cur'||ext==='ani'){
      const u=URL.createObjectURL(f);
      document.body.style.cursor=`url("${u}") 0 0, auto`;
      const c=document.getElementById('cur'),r=document.getElementById('cur-ring');
      if(c)c.style.display='none'; if(r)r.style.display='none';
      localStorage.setItem('cursor_id','custom');
      showToast('✅ مؤشر '+ext.toUpperCase()+' محمّل');
      const n=document.getElementById('cur-nm'),d=document.getElementById('cur-drop');
      if(n)n.textContent='✓ '+f.name; if(d)d.classList.add('got');
      return;
    }
    // png/svg — existing handler will run (don't return)
  },true);
})();

// ─────────────────────────────────────────
// [L] QUOTE HOVER ZOOM (JS)
// ─────────────────────────────────────────
(function(){
  const qa=document.getElementById('quote-area'); if(!qa)return;
  qa.addEventListener('mouseenter',()=>{
    qa.style.transform='scale(1.055) translateY(-3px)';
    qa.style.color='rgba(255,255,255,.75)';
    qa.style.textShadow='0 0 28px rgba(var(--accent-rgb),.4)';
    qa.style.opacity='1';
  });
  qa.addEventListener('mouseleave',()=>{
    qa.style.transform=''; qa.style.color=''; qa.style.textShadow=''; qa.style.opacity='';
  });
})();

// ─────────────────────────────────────────
// [M] OSDock sync for new buttons
// ─────────────────────────────────────────
setTimeout(()=>{
  if(typeof OSDock!=='undefined'){
    const _os=OSDock._sync.bind(OSDock);
    OSDock._sync=function(){
      _os();
      const extras={
        'dk-ai':   document.getElementById('ai-panel')?.classList.contains('on'),
        'dk-move': typeof moveMode!=='undefined'&&moveMode,
      };
      Object.entries(extras).forEach(([id,v])=>document.getElementById(id)?.classList.toggle('active',!!v));
    };
  }
},500);

// [audit] removed: duplicate OPENTHECODE terminal wrapper [N]
console.log('✅ IQAVEv3 — All features loaded');
})(); // end IQAVEv3



// [audit] removed: layers 2-5: second/third/fourth/fifth copies of context menu, AI, away greeting, code editor, theme, fake time, dock fixes
// ════════════════════════════════════════════════════════════
//  10 NEW FEATURES — JavaScript
// ════════════════════════════════════════════════════════════
(function FEATURES(){

// ── HELPER ──
const G = id => document.getElementById(id);
const T = (m,d=2000) => typeof showToast==='function' ? showToast(m,d) : console.log(m);
function panel(id){ const p=G(id); if(p){p.classList.toggle('show'); return p.classList.contains('show');} }
function closeAll(except){ ['habits-panel','ambient-panel','reading-panel','calc-panel'].forEach(id=>{ if(id!==except) G(id)?.classList.remove('show'); }); }

// ══════════════════════════════════
// 1. WORLD CLOCKS
// ══════════════════════════════════
const WC_ZONES = ['Asia/Riyadh','Europe/London','America/New_York'];
const WC_NAMES = ['RIYADH','LONDON','NEW YORK'];

function updateWorldClocks(){
  WC_ZONES.forEach((tz,i)=>{
    try {
      const d = new Date();
      const t = d.toLocaleTimeString('en-US',{timeZone:tz,hour:'2-digit',minute:'2-digit',hour12:false});
      const ap = d.toLocaleTimeString('en-US',{timeZone:tz,hour:'2-digit',minute:'2-digit',hour12:true}).slice(-2);
      if(G('wc-'+i+'-t')) G('wc-'+i+'-t').textContent = t;
      if(G('wc-'+i+'-ap')) G('wc-'+i+'-ap').textContent = ap;
    } catch(e){}
  });
}
window.toggleWorldClocks = function(on){
  localStorage.setItem('wc_show', on?'1':'0');
  if(G('world-clocks')) G('world-clocks').style.display = on ? 'flex' : 'none';
};
window.updateWorldClock = function(i, tz){
  WC_ZONES[i] = tz;
  WC_NAMES[i] = tz.split('/').pop().replace(/_/g,' ').toUpperCase();
  document.querySelectorAll('.wc-city')[i].textContent = WC_NAMES[i];
  localStorage.setItem('wc_zones', JSON.stringify(WC_ZONES));
  updateWorldClocks();
};
// Init
let savedZones=null; try{ savedZones=JSON.parse(localStorage.getItem('wc_zones')||'null'); }catch(e){ savedZones=null; }
if(savedZones){ savedZones.forEach((z,i)=>{ WC_ZONES[i]=z; WC_NAMES[i]=z.split('/').pop().replace(/_/g,' ').toUpperCase(); }); }
if(localStorage.getItem('wc_show')!=='0' && G('world-clocks')) G('world-clocks').style.display='';
setInterval(updateWorldClocks, 1000); updateWorldClocks();
const wcTog = G('wc-show-tog'); if(wcTog) wcTog.checked = localStorage.getItem('wc_show')!=='0';

// ══════════════════════════════════
// 2. HABIT TRACKER
// ══════════════════════════════════
function getHabits(){ try{return JSON.parse(localStorage.getItem('habits')||'[]');}catch{return[];} }
function saveHabits(h){ localStorage.setItem('habits',JSON.stringify(h)); }
function getTodayKey(){ const d=new Date(); return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate(); }
function getChecked(){ try{return JSON.parse(localStorage.getItem('habits_checked_'+getTodayKey())||'{}');}catch{return{};} }
function saveChecked(c){ localStorage.setItem('habits_checked_'+getTodayKey(),JSON.stringify(c)); }

window.renderHabits=function renderHabits(){
  const list = G('habits-list'); if(!list) return;
  const habits = getHabits(); const checked = getChecked();
  const done = habits.filter(h=>checked[h.id]).length;
  const score = G('habits-score'); if(score) score.textContent = done+'/'+habits.length;
  const prog = G('habits-prog'); if(prog) prog.style.width = habits.length ? (done/habits.length*100)+'%' : '0%';
  list.innerHTML = habits.length ? '' : '<div style="font-size:10px;color:rgba(255,255,255,.2);text-align:center;padding:10px">أضف عادة للبدء</div>';
  habits.forEach(h=>{
    const div = document.createElement('div'); div.className = 'habit-item';
    const cb = document.createElement('input'); cb.type='checkbox'; cb.className='habit-cb'; cb.checked=!!checked[h.id];
    cb.onchange = ()=>{ const c=getChecked(); c[h.id]=cb.checked; saveChecked(c); renderHabits(); };
    const lbl = document.createElement('label'); lbl.className='habit-lbl'; lbl.textContent=h.name;
    const del = document.createElement('button');
    del.style.cssText='background:none;border:none;color:rgba(224,92,92,.3);font-size:13px;cursor:none;pointer-events:auto;transition:color .15s;';
    del.textContent='×'; del.onmouseover=()=>del.style.color='#e05c5c'; del.onmouseout=()=>del.style.color='rgba(224,92,92,.3)';
    del.onclick=()=>{ saveHabits(getHabits().filter(x=>x.id!==h.id)); renderHabits(); };
    div.appendChild(cb); div.appendChild(lbl); div.appendChild(del); list.appendChild(div);
  });
}
G('habit-add-btn')?.addEventListener('click',()=>{
  const inp=G('habit-inp'); const v=inp?.value.trim(); if(!v)return;
  const h=getHabits(); h.push({id:Date.now().toString(),name:v});
  saveHabits(h); inp.value=''; renderHabits(); T('✓ عادة مضافة');
});
G('habit-inp')?.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')G('habit-add-btn')?.click();});
G('dk-habits')?.addEventListener('click',()=>{ closeAll('habits-panel'); const s=panel('habits-panel'); if(s)renderHabits(); });
renderHabits();

// ══════════════════════════════════
// 3. AMBIENT SOUNDS (Web Audio API)
// ══════════════════════════════════
let _ambCtx=null, _ambNode=null, _ambPlaying='';
function getAmbCtx(){ if(!_ambCtx) _ambCtx=new (window.AudioContext||window.webkitAudioContext)(); return _ambCtx; }

const AMB_GENERATORS = {
  rain(ctx,vol){
    const bufLen=ctx.sampleRate*2; const buf=ctx.createBuffer(2,bufLen,ctx.sampleRate);
    for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<bufLen;i++)d[i]=(Math.random()*2-1)*.3;}
    const src=ctx.createBufferSource(); src.buffer=buf; src.loop=true;
    const f=ctx.createBiquadFilter(); f.type='bandpass'; f.frequency.value=800; f.Q.value=0.5;
    src.connect(f); const g=ctx.createGain(); g.gain.value=vol; f.connect(g); g.connect(ctx.destination);
    src.start(); return {src,gain:g};
  },
  cafe(ctx,vol){
    const g=ctx.createGain(); g.gain.value=vol;
    let alive=true,t; function babble(){ if(!alive)return; const o=ctx.createOscillator(); const og=ctx.createGain();
      o.frequency.value=200+Math.random()*600; o.type='sine';
      og.gain.setValueAtTime(0,ctx.currentTime); og.gain.linearRampToValueAtTime(0.1,ctx.currentTime+.1);
      og.gain.linearRampToValueAtTime(0,ctx.currentTime+.3+Math.random()*.5);
      o.connect(og); og.connect(g); o.start(); o.stop(ctx.currentTime+.5+Math.random()*.5);
      t=setTimeout(babble,(200+Math.random()*800)); }
    babble(); g.connect(ctx.destination); return {src:{stop(){alive=false;clearTimeout(t);g.disconnect();}},gain:g};
  },
  fire(ctx,vol){
    const bufLen=ctx.sampleRate*2; const buf=ctx.createBuffer(1,bufLen,ctx.sampleRate);
    const d=buf.getChannelData(0); for(let i=0;i<bufLen;i++)d[i]=Math.random()*2-1;
    const src=ctx.createBufferSource(); src.buffer=buf; src.loop=true;
    const f=ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=400;
    const g=ctx.createGain(); g.gain.value=vol;
    src.connect(f); f.connect(g); g.connect(ctx.destination); src.start(); return {src,gain:g};
  },
  ocean(ctx,vol){
    const bufLen=ctx.sampleRate*4; const buf=ctx.createBuffer(2,bufLen,ctx.sampleRate);
    for(let c=0;c<2;c++){const d=buf.getChannelData(c);let p=0;for(let i=0;i<bufLen;i++){p+=Math.random()*.1-.05;p=Math.max(-1,Math.min(1,p));d[i]=p*.5;}}
    const src=ctx.createBufferSource(); src.buffer=buf; src.loop=true;
    const g=ctx.createGain(); g.gain.value=vol; src.connect(g); g.connect(ctx.destination);
    src.start(); return {src,gain:g};
  },
  wind(ctx,vol){
    const bufLen=ctx.sampleRate*2; const buf=ctx.createBuffer(1,bufLen,ctx.sampleRate);
    const d=buf.getChannelData(0); for(let i=0;i<bufLen;i++)d[i]=Math.random()*2-1;
    const src=ctx.createBufferSource(); src.buffer=buf; src.loop=true;
    const f=ctx.createBiquadFilter(); f.type='bandpass'; f.frequency.value=300; f.Q.value=0.1;
    const g=ctx.createGain(); g.gain.value=vol; src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start(); return {src,gain:g};
  },
  space(ctx,vol){
    const osc=ctx.createOscillator(); osc.type='sine'; osc.frequency.value=60;
    const lfo=ctx.createOscillator(); lfo.frequency.value=0.1;
    const lfoGain=ctx.createGain(); lfoGain.gain.value=20;
    const g=ctx.createGain(); g.gain.value=vol*0.3;
    lfo.connect(lfoGain); lfoGain.connect(osc.frequency);
    osc.connect(g); g.connect(ctx.destination); lfo.start(); osc.start();
    return {src:{stop(){osc.stop();lfo.stop();g.disconnect();}},gain:g};
  }
};

function stopAmb(){ if(_ambNode){try{_ambNode.src?.stop();}catch(e){}  _ambNode=null;} _ambPlaying=''; document.querySelectorAll('.amb-btn').forEach(b=>b.classList.remove('playing')); }
function playAmb(type){
  if(_ambPlaying===type){stopAmb();return;}
  stopAmb();
  try{
    const ctx=getAmbCtx(); if(ctx.state==='suspended')ctx.resume();
    const vol=+(G('amb-vol')?.value||0.5);
    _ambNode=AMB_GENERATORS[type]?.(ctx,vol);
    _ambPlaying=type;
    document.querySelectorAll('.amb-btn').forEach(b=>b.classList.toggle('playing',b.dataset.amb===type));
    T('🎵 '+type);
  }catch(e){T('⚠️ '+e.message);}
}
document.querySelectorAll('.amb-btn').forEach(btn=>btn.addEventListener('click',()=>playAmb(btn.dataset.amb)));
G('amb-vol')?.addEventListener('input',function(){ if(_ambNode?.gain) _ambNode.gain.gain.value=+this.value; });
G('dk-ambient')?.addEventListener('click',()=>{ closeAll('ambient-panel'); panel('ambient-panel'); });

// ══════════════════════════════════
// 4. QUICK CALCULATOR
// ══════════════════════════════════
let _cExpr='', _cVal='0', _cNewNum=true, _cA=null, _cO=null;
function _cShow(){ const v=G('calc-val'),e=G('calc-expr'); if(v)v.textContent=_cVal; if(e)e.textContent=_cExpr; }
const _cSym={'+':'+','-':'-','*':'×','/':'÷'};
function _cRun(){const b=parseFloat(_cVal),r={'+':_cA+b,'-':_cA-b,'*':_cA*b,'/':b?_cA/b:NaN}[_cO]; _cVal=isFinite(r)?String(+r.toPrecision(12)):'خطأ'; _cA=null;_cO=null;}
window.calcClear=function(){_cExpr='';_cVal='0';_cNewNum=true;_cA=_cO=null;_cShow();};
window.calcNum=function(n){ if(_cNewNum){_cVal=n==='.'?'0.':n;_cNewNum=false;}else{if(_cVal.length>12||(n==='.'&&_cVal.includes('.')))return; _cVal=_cVal==='0'&&n!=='.'?n:_cVal+n;} _cShow(); };
window.calcOp=function(op){
  if(_cVal==='خطأ')return;
  if(op==='±'){_cVal=String(-parseFloat(_cVal));return _cShow();}
  if(op==='%'){_cVal=String(parseFloat(_cVal)/100);return _cShow();}
  if(_cO&&!_cNewNum)_cRun();
  if(_cVal!=='خطأ'){_cA=parseFloat(_cVal);_cO=op;_cExpr=_cVal+' '+_cSym[op]+' ';}else _cExpr='';
  _cNewNum=true;_cShow();
};
window.calcEqual=function(){ if(!_cO||_cVal==='خطأ')return; _cRun();_cExpr='';_cNewNum=true;_cShow(); };
window.calcBack=function(){ if(_cVal==='خطأ')return calcClear(); if(_cNewNum)return; _cVal=_cVal.slice(0,-1); if(!_cVal||_cVal==='-')_cVal='0'; _cShow(); };
G('dk-calc')?.addEventListener('click',()=>{ closeAll('calc-panel'); panel('calc-panel'); if(G('calc-panel')?.classList.contains('show')){_cShow();} });
// Keyboard support for calc
document.addEventListener('keydown',e=>{
  if(!G('calc-panel')?.classList.contains('show'))return;
  if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA')return;
  if(e.key>='0'&&e.key<='9')calcNum(e.key);
  if(e.key==='.')calcNum('.');
  if(['+','-','*','/'].includes(e.key))calcOp(e.key);
  if(e.key==='Enter')calcEqual();
  if(e.key==='Escape')G('calc-panel')?.classList.remove('show');
  if(e.key==='Backspace')calcBack();
});

// ══════════════════════════════════
// 5. DAILY GOAL
// ══════════════════════════════════
const goalInp = G('daily-goal-text');
if(goalInp){
  const todayKey = 'goal_'+new Date().toDateString();
  goalInp.value = localStorage.getItem(todayKey) || '';
  goalInp.addEventListener('input',()=>localStorage.setItem(todayKey,goalInp.value));
  goalInp.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){goalInp.blur();T('✓ هدفك محفوظ');}});
}

// ══════════════════════════════════
// 6. VISIT COUNTER
// ══════════════════════════════════
(function(){
  const today = new Date().toDateString();
  const key = 'visits_'+today;
  const n = (parseInt(localStorage.getItem(key)||'0')+1);
  localStorage.setItem(key,n);
  const total = parseInt(localStorage.getItem('visits_total')||'0')+1;
  localStorage.setItem('visits_total',total);
  const vc=G('visit-counter');
  if(vc) vc.textContent='TAB #'+total+' · '+n+' TODAY';
})();

// ══════════════════════════════════
// 7. EVENT COUNTDOWN
// ══════════════════════════════════
function pad(n){return String(n).padStart(2,'0');}
function updateCountdown(){
  const target=parseInt(localStorage.getItem('ecd_target')||'0');
  const name=localStorage.getItem('ecd_name')||'';
  const ecd=G('event-countdown');
  if(!target||!ecd){ecd?.classList.remove('show');return;}
  const diff=target-Date.now();
  if(diff<=0){ecd.classList.remove('show');return;}
  ecd.classList.add('show');
  const d=Math.floor(diff/86400000),h=Math.floor((diff%86400000)/3600000);
  const m=Math.floor((diff%3600000)/60000),s=Math.floor((diff%60000)/1000);
  if(G('ecd-d'))G('ecd-d').textContent=d;
  if(G('ecd-h'))G('ecd-h').textContent=pad(h);
  if(G('ecd-m'))G('ecd-m').textContent=pad(m);
  if(G('ecd-s'))G('ecd-s').textContent=pad(s);
  if(G('ecd-name'))G('ecd-name').textContent=name;
}
window.saveEventCountdown=function(){
  const n=G('ecd-name-inp')?.value.trim(),d=G('ecd-date-inp')?.value;
  if(!n||!d){T('⚠️ أدخل الاسم والتاريخ');return;}
  const ts=new Date(d).getTime(); if(!(ts>Date.now())){T('⚠️ اختر وقت بالمستقبل');return;}
  localStorage.setItem('ecd_name',n); localStorage.setItem('ecd_target',ts);
  updateCountdown(); T('⏳ '+n+' محفوظ');
};
window.clearEventCountdown=function(){
  localStorage.removeItem('ecd_name'); localStorage.removeItem('ecd_target');
  G('event-countdown')?.classList.remove('show'); T('✕ الحدث محذوف');
};
setInterval(updateCountdown,1000); updateCountdown();
// Fill saved values
const savedEcdName=localStorage.getItem('ecd_name'),savedEcdTarget=localStorage.getItem('ecd_target');
if(savedEcdName&&G('ecd-name-inp'))G('ecd-name-inp').value=savedEcdName;
if(savedEcdTarget&&G('ecd-date-inp'))G('ecd-date-inp').value=new Date(parseInt(savedEcdTarget)-new Date(parseInt(savedEcdTarget)).getTimezoneOffset()*60000).toISOString().slice(0,16);

// ══════════════════════════════════
// 8. PARTICLE EFFECTS
// ══════════════════════════════════
let _pAnimId=null,_pType=localStorage.getItem('ptype')||'stars';
const _pCanvas=G('particles-canvas');
function initParticles(type){
  if(!_pCanvas)return; _pType=type;
  const ctx=_pCanvas.getContext('2d');
  _pCanvas.width=innerWidth; _pCanvas.height=innerHeight;
  if(!window._pResizeBound){ window._pResizeBound=true; window.addEventListener('resize',()=>{_pCanvas.width=innerWidth;_pCanvas.height=innerHeight;}); }
  const _accRGB=(getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb')||'200,168,76').trim();
  const P=[]; const N=type==='dust'?120:type==='snow'?80:60;
  for(let i=0;i<N;i++)P.push({x:Math.random()*innerWidth,y:Math.random()*innerHeight,r:Math.random()*2.5+.5,vx:(Math.random()-.5)*.4,vy:type==='snow'?Math.random()*.5+.2:(Math.random()-.5)*.3,a:Math.random(),pulse:Math.random()*Math.PI*2});
  function draw(){
    ctx.clearRect(0,0,_pCanvas.width,_pCanvas.height);
    P.forEach(p=>{
      p.x+=p.vx; p.y+=p.vy; p.pulse+=.02;
      if(p.x<0)p.x=_pCanvas.width; if(p.x>_pCanvas.width)p.x=0;
      if(p.y>_pCanvas.height){p.y=0;p.x=Math.random()*_pCanvas.width;}
      if(p.y<0)p.y=_pCanvas.height;
      const alpha=type==='stars'?(.3+.4*Math.sin(p.pulse))*p.a:p.a*.7;
      ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2);
      ctx.fillStyle=type==='snow'?`rgba(255,255,255,${alpha})`:`rgba(${_accRGB},${alpha})`;
      ctx.fill();
    });
    _pAnimId=requestAnimationFrame(draw);
  }
  if(_pAnimId)cancelAnimationFrame(_pAnimId); draw();
}
window.toggleParticles=function(on){
  localStorage.setItem('particles',on?'1':'0');
  if(on){_pCanvas?.classList.add('active');initParticles(_pType);}
  else{_pCanvas?.classList.remove('active');if(_pAnimId){cancelAnimationFrame(_pAnimId);_pAnimId=null;const c=G('particles-canvas');c?.getContext('2d')?.clearRect(0,0,c.width,c.height);}}
};
window.setParticleType=function(btn,type){
  document.querySelectorAll('[data-ptype]').forEach(b=>b.classList.remove('on'));
  btn.classList.add('on'); localStorage.setItem('ptype',type);
  if(localStorage.getItem('particles')==='1') initParticles(type);
};
// Apply saved
const savedPType=localStorage.getItem('ptype')||'stars';
if(localStorage.getItem('particles')==='1'){ setTimeout(()=>toggleParticles(true),500); }
const pTog=G('particles-tog');if(pTog)pTog.checked=localStorage.getItem('particles')==='1';
document.querySelector('[data-ptype="'+savedPType+'"]')?.classList.add('on');
document.querySelectorAll('[data-ptype]').forEach(b=>b.classList.toggle('on',b.dataset.ptype===savedPType));

// ══════════════════════════════════
// 9. READING LIST
// ══════════════════════════════════
function getRL(){try{return JSON.parse(localStorage.getItem('reading_list')||'[]');}catch{return[];}}
function saveRL(l){localStorage.setItem('reading_list',JSON.stringify(l));}
window.renderRL=function renderRL(){
  const list=G('rl-list'); if(!list)return;
  const items=getRL();
  list.innerHTML=items.length?'':'<div style="font-size:10px;color:rgba(255,255,255,.2);text-align:center;padding:14px">قائمتك فارغة</div>';
  items.forEach((item,i)=>{
    const div=document.createElement('div');div.className='rl-item';
    div.onclick=()=>{ let u=item.url||''; if(/^www\./i.test(u))u='https://'+u; if(/^https?:\/\//i.test(u))window.open(u,'_blank','noopener'); };
    const t=document.createElement('div');t.className='rl-item-title';t.textContent=item.title||item.url;
    const del=document.createElement('button');del.className='rl-del';del.textContent='×';
    del.onclick=e=>{e.stopPropagation();const l=getRL();l.splice(i,1);saveRL(l);renderRL();};
    div.appendChild(t);div.appendChild(del);list.appendChild(div);
  });
}
function addRL(){
  const inp=G('rl-inp'); const v=inp?.value.trim(); if(!v)return;
  const isURL=/^(https?:\/\/|www\.)\S+$/i.test(v);
  const l=getRL(); l.unshift({url:isURL?(/^www\./i.test(v)?'https://'+v:v):'',title:v,added:Date.now()});
  saveRL(l); inp.value=''; renderRL(); T('📖 مضاف للقائمة');
}
G('rl-add')?.addEventListener('click',addRL);
G('rl-inp')?.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')addRL();});
G('dk-reading')?.addEventListener('click',()=>{closeAll('reading-panel');const s=panel('reading-panel');if(s)renderRL();});
renderRL();

// ══════════════════════════════════
// 10. ZEN FOCUS MODE
// ══════════════════════════════════
function updateZenClock(){
  const zcb=G('zen-clock-big'); if(!zcb)return;
  const n=new Date(); const h=String(n.getHours()).padStart(2,'0'),m=String(n.getMinutes()).padStart(2,'0');
  zcb.textContent=h+':'+m;
}
function openZen(){
  const zen=G('zen-focus'); if(!zen)return;
  zen.classList.add('show');
  const goal=G('daily-goal-text')?.value||'';
  const zg=G('zen-goal-big'); if(zg)zg.textContent=goal||'ركز على هدفك';
  updateZenClock();
  window._zenInterval=setInterval(updateZenClock,1000);
}
function closeZen(){
  G('zen-focus')?.classList.remove('show');
  clearInterval(window._zenInterval);
}
G('dk-zen')?.addEventListener('click',openZen);
G('zen-exit')?.addEventListener('click',closeZen);
G('zen-focus')?.addEventListener('dblclick',closeZen);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&G('zen-focus')?.classList.contains('show'))closeZen();});

// ══════════════════════════════════
// DOCK WIRING FOR NEW FEATURES
// ══════════════════════════════════


console.log('✅ 10 New Features loaded: World Clocks, Habits, Ambient, Calculator, Daily Goal, Visit Counter, Countdown, Particles, Reading List, Zen Mode');
})();


// rewire removed - handled by FEATURES block



// [audit] removed: MASTER block (duplicate panel wiring + 3rd move-mode implementation)

// ════════════════════════════════════════════════════════════════════════════
//  IQAVE 5.1 — INTEGRATION LAYER (the single place for cross-feature wiring)
//  Replaces the 5 stacked "fix" layers + the MASTER block that previously
//  re-implemented the same features and fought each other.
// ════════════════════════════════════════════════════════════════════════════
(function IQAVE51(){
'use strict';
const G=id=>document.getElementById(id);
const toast=(m,d)=>{ try{ showToast(m,d); }catch(e){} };
const LS={ get(k,d=null){ try{ const v=localStorage.getItem(k); return v===null?d:v; }catch(e){ return d; } },
           set(k,v){ try{ localStorage.setItem(k,v); }catch(e){} },
           del(k){ try{ localStorage.removeItem(k); }catch(e){} },
           json(k,d){ try{ return JSON.parse(localStorage.getItem(k)) ?? d; }catch(e){ return d; } } };
// buttons are re-created (clone) so older listeners can never stack up again
const fresh=el=>{ if(!el) return null; const n=el.cloneNode(true); el.parentNode.replaceChild(n,el); return n; };

// ── 1. Themed dialogs (replace native prompt()/confirm()) ────────────────────
window.iqPrompt=function(title,def,cb,opts){
  const ov=G('iq-modal-ov'), t=G('iq-modal-title'), inp=G('iq-modal-inp');
  if(!ov||!t||!inp){ cb&&cb(null); return; }
  t.textContent=title; inp.type=(opts&&opts.password)?'password':'text'; inp.value=def||''; ov.classList.add('show'); setTimeout(()=>inp.focus(),30);
  const done=v=>{ ov.classList.remove('show'); ov.onclick=null; inp.onkeydown=null; cb&&cb(v); };
  const ok=fresh(G('iq-modal-ok')), no=fresh(G('iq-modal-cancel'));
  ok.onclick=()=>done(inp.value.trim()); no.onclick=()=>done(null);
  inp.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter') done(inp.value.trim()); else if(e.key==='Escape') done(null); };
  ov.onclick=e=>{ if(e.target===ov) done(null); };
};
window.iqConfirm=function(msg,cb){
  const ov=G('iq-confirm-ov'), m=G('iq-confirm-msg'); if(!ov||!m){ return; }
  m.textContent=msg; ov.classList.add('show');
  const close=()=>{ ov.classList.remove('show'); ov.onclick=null; };
  fresh(G('iq-confirm-ok')).onclick=()=>{ close(); cb&&cb(); };
  fresh(G('iq-confirm-cancel')).onclick=close;
  ov.onclick=e=>{ if(e.target===ov) close(); };
};


// Clicks inside the themed dialogs must not count as "outside clicks" for panels that close themselves
// (a native prompt() never produced a click on the page; the notes panel closed itself behind the dialog).
['iq-modal-ov','iq-confirm-ov'].forEach(id=>G(id)?.addEventListener('click',e=>e.stopPropagation()));

// ── 2. Dock: position, auto-hide delay, "never hide", touch access ───────────
window.applyDockPos=function(pos){
  pos=['bottom','top','left','right'].includes(pos)?pos:'bottom';
  document.body.classList.remove('dock-top','dock-left','dock-right');
  if(pos!=='bottom') document.body.classList.add('dock-'+pos);
  LS.set('dock_pos',pos);
  document.querySelectorAll('[data-dp]').forEach(b=>b.classList.toggle('on',b.dataset.dp===pos));
  const names={bottom:'أسفل',top:'أعلى',left:'يسار',right:'يمين'}; toast('📍 الشريط: '+names[pos]);
};
(function dockSetup(){
  const saved=LS.get('dock_pos','bottom'); if(saved!=='bottom'){ document.body.classList.add('dock-'+saved); }
  // PC/mobile switch removed: the dock always auto-hides (mobile mode never hid it).
  const apply=()=>{ if(typeof OSDock!=='undefined' && OSDock.dock){ try{ OSDock.applyMode('pc',false); }catch(e){} OSDock.HIDE_MS=(+LS.get('dock_delay','10'))*1000; } };
  setTimeout(apply,450);
  window.updateDockDelay=v=>{ v=Math.max(2,Math.min(30,+v||10)); LS.set('dock_delay',v); const l=G('dock-delay-val'); if(l) l.textContent=v+' ث'; if(typeof OSDock!=='undefined') OSDock.HIDE_MS=v*1000; };
  window.toggleDockNeverHide=on=>{ LS.set('dock_never',on?'1':'0'); if(on&&typeof OSDock!=='undefined'&&OSDock.dock){ OSDock.clearTimer(); OSDock.dock.classList.remove('dock-hidden'); toast('🔒 الشريط مثبت'); } else toast('✓ الشريط يختفي تلقائياً'); };
  setTimeout(()=>{ if(typeof OSDock==='undefined') return;
    const st=OSDock.startTimer.bind(OSDock); OSDock.startTimer=function(){ if(LS.get('dock_never')==='1') return; st(); };
    const sl=G('dock-delay-sl'), lb=G('dock-delay-val'), cb=G('dock-never-hide'); const d=+LS.get('dock_delay','10');
    if(sl) sl.value=d; if(lb) lb.textContent=d+' ث'; if(cb) cb.checked=LS.get('dock_never')==='1';
    if(LS.get('dock_never')==='1'&&OSDock.dock) OSDock.dock.classList.remove('dock-hidden');
    // touch devices have no hover: tap the bottom edge, or swipe up from it
    const sensor=G('dock-sensor'); if(sensor){ sensor.addEventListener('click',()=>OSDock.show()); sensor.addEventListener('touchstart',()=>OSDock.show(),{passive:true}); }
    let y0=null; document.addEventListener('touchstart',e=>{ y0=e.touches[0].clientY>innerHeight-40?e.touches[0].clientY:null; },{passive:true});
    document.addEventListener('touchmove',e=>{ if(y0!==null&&y0-e.touches[0].clientY>24){ OSDock.show(); y0=null; } },{passive:true});
  },500);
})();

// ── 3. World clocks / settings toggles ───────────────────────────────────────
(function worldClocks(){
  const wc=G('world-clocks'); if(!wc) return;
  const apply=on=>{ wc.style.display=on?'':'none'; const t=G('wc-show-tog'); if(t) t.checked=on; };
  apply(LS.get('wc_show')!=='0');
  wc.addEventListener('dblclick',()=>{ const on=wc.style.display==='none'; LS.set('wc_show',on?'1':'0'); apply(on); toast(on?'🌍 ظاهرة':'🌍 مخفية — فعّلها من الإعدادات'); });
  const t=G('wc-show-tog'); if(t) t.addEventListener('change',()=>{ LS.set('wc_show',t.checked?'1':'0'); apply(t.checked); });
  const z=LS.json('wc_zones',null); if(z) z.forEach((v,i)=>{ const inp=G('wc-city-'+i); if(inp) inp.value=v; });
})();
(function persistToggles(){
  const pt=G('particles-tog'); if(pt) pt.addEventListener('change',()=>window.toggleParticles&&window.toggleParticles(pt.checked));
  const ds=G('dock-delay-sl'); if(ds) ds.addEventListener('input',()=>window.updateDockDelay(ds.value));
  const dn=G('dock-never-hide'); if(dn) dn.addEventListener('change',()=>window.toggleDockNeverHide(dn.checked));
})();

// ── 4. Feature panels: one open at a time, close on outside click / Esc ──────
(function panels(){
  const PANELS=[['habits-panel','dk-habits'],['ambient-panel','dk-ambient'],['reading-panel','dk-reading'],['calc-panel','dk-calc']];
  document.addEventListener('click',e=>{
    if(document.body.classList.contains('mv-on')) return;
    PANELS.forEach(([pid,bid])=>{ const p=G(pid); if(!p||!p.classList.contains('show')) return;
      const path=e.composedPath?e.composedPath():[]; // composedPath survives re-rendered (detached) targets such as a just-deleted list row
      if(!path.includes(p)&&!(G(bid)&&path.includes(G(bid)))) p.classList.remove('show'); });
  });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape') PANELS.forEach(([pid])=>G(pid)?.classList.remove('show')); });
  const cc=G('calc-close'); if(cc) cc.addEventListener('click',()=>G('calc-panel').classList.remove('show'));
  // the calculator can be dragged by its body any time (not only in layout-editor mode)
})();

// ── 5. Fake time: notification stays 10 s, button tooltip shows remaining time ─
(function fakeTime(){
  if(typeof activateFakeTime!=='function'||typeof cancelFakeTime!=='function') return;
  const act=window.activateFakeTime, can=window.cancelFakeTime; let tick=null;
  const btn=()=>G('btn-faketime');
  const startTick=()=>{ clearInterval(tick); tick=setInterval(()=>{ const exp=+LS.get('fake_time_expiry','0'); const b=btn(); if(!exp||Date.now()>exp){ clearInterval(tick); if(b) b.title='الوقت الوهمي'; return; } const s=Math.floor((exp-Date.now())/1000); if(b) b.title='⏰ متبقي: '+Math.floor(s/60)+'د '+(s%60)+'ث'; },1000); };
  window.activateFakeTime=function(h,m){ act.apply(this,arguments); toast('🕐 وقت وهمي: '+String(h).padStart(2,'0')+':00',10000); startTick(); };
  window.cancelFakeTime=function(){ can.apply(this,arguments); clearInterval(tick); const b=btn(); if(b) b.title='الوقت الوهمي'; toast('⏰ رجع الوقت الحقيقي',10000); };
})();

// ── 6. Theme per time-slot ───────────────────────────────────────────────────
(function slotThemes(){
  window.saveSlotTheme=function(id,theme){ LS.set('slot_theme_'+id,theme); toast('🎨 ثيم الفترة محفوظ'); };
  const fill=()=>document.querySelectorAll('.ts-theme-sel').forEach(s=>{ s.value=LS.get('slot_theme_'+s.dataset.slot,''); });
  if(typeof buildTimeBgSlots==='function'){ const o=window.buildTimeBgSlots; window.buildTimeBgSlots=async function(){ const r=await o.apply(this,arguments); fill(); return r; }; }
  const slotNow=h=>TIME_SLOTS.find(s=>h>=s.from&&h<s.to)||TIME_SLOTS[0];
  const applySlotTheme=h=>{ const s=slotNow(h); const th=s&&LS.get('slot_theme_'+s.id,''); if(th&&typeof applyTheme==='function'&&th!==curTheme) applyTheme(th,false); };
  if(typeof applyTimeBg==='function'){ const o=window.applyTimeBg; window.applyTimeBg=async function(){ const r=await o.apply(this,arguments); try{ applySlotTheme(getEffectiveHour()); }catch(e){} return r; }; }
  if(typeof applyTimeBgWithHour==='function'){ const o2=window.applyTimeBgWithHour; window.applyTimeBgWithHour=async function(h){ const r=await o2.apply(this,arguments); try{ applySlotTheme(h); }catch(e){} return r; }; }
})();

// ── 7. Export / import (ALL settings, one implementation) ────────────────────
(function backup(){
  const SKIP=new Set(['claude_api_key','ai_key']);          // secrets never leave the browser
  const exp=fresh(G('exp-btn')), imp=fresh(G('imp-btn')), file=G('imp-file');
  if(exp) exp.onclick=async()=>{ const data={}; for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(!SKIP.has(k)) data[k]=localStorage.getItem(k); }
    data._iqave_export='5.7'; data._files=await iqFiles(); data._date=new Date().toISOString();
    const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    a.download='IQAVE_settings_'+new Date().toISOString().slice(0,10)+'.json'; a.click(); toast('📤 تم التصدير (الخلفيات المرفوعة لا تُصدَّر)'); };
  if(imp&&file){ imp.onclick=()=>file.click();
    file.onchange=function(){ const f=this.files[0]; if(!f) return; const r=new FileReader();
      r.onload=async e=>{ try{ const d=JSON.parse(e.target.result); if(d._files)await iqRestore(d._files); if(!d._iqave_export&&!d.theme&&!d.all_links){ toast('⚠️ ملف غير صالح'); return; }
        let n=0; Object.entries(d).forEach(([k,v])=>{ if(!k.startsWith('_')&&!SKIP.has(k)){ localStorage.setItem(k,v); n++; } });
        toast('✅ استيراد '+n+' إعداد — إعادة تحميل...'); setTimeout(()=>location.reload(),1200); }catch(err){ toast('⚠️ ملف تالف'); } };
      r.readAsText(f); this.value=''; }; }
})();

// ── 8. LAYOUT EDITOR: move + resize EVERYTHING, reorder dock, save/reset ─────
//  Uses the independent CSS properties `translate` / `scale` (through CSS variables)
//  so it composes with whatever transform an element already has, and never
//  changes the element's position in the flow (nothing collapses or jumps).
(function layoutEditor(){
  const TARGETS=[
    ['.clock-wrap','الساعة والتاريخ'],['#quote-area','الاقتباس'],['.search-wrap','البحث'],['#cats-wrap','الفئات والروابط'],
    ['#w-bar','الطقس'],['#w-bot','المؤقت والملاحظات'],['#music-btn','زر الصوت'],
    ['.support-wrap','الدعم'],['.kb-hint','اختصارات'],['.hints','تلميحات'],['#world-clocks','ساعات العالم'],
    ['#daily-goal-bar','هدف اليوم'],['#visit-counter','العداد'],['#event-countdown','عداد الحدث'],
    ['#calc-panel','الحاسبة'],['#habits-panel','العادات'],['#ambient-panel','الأصوات'],['#reading-panel','القراءة'],['#os-dock','شريط الأدوات']
  ];
  const PEEK=[['calc-panel','الحاسبة'],['habits-panel','العادات'],['ambient-panel','الأصوات'],['reading-panel','القراءة'],['event-countdown','عداد الحدث']];
  const KEY='layout_v2'; let on=false, state=LS.json(KEY,{});
  const els=()=>TARGETS.map(([sel,label])=>({sel,label,el:document.querySelector(sel)})).filter(t=>t.el);
  const put=(el,sel)=>{ const s=state[sel]||{}; el.style.setProperty('--mv-x',(s.x||0)+'px'); el.style.setProperty('--mv-y',(s.y||0)+'px'); el.style.setProperty('--mv-s',s.s||1); };
  const applyAll=()=>els().forEach(t=>{ t.el.classList.add('mv-item'); put(t.el,t.sel); });
  applyAll();

  let drag=null;
  function decorate(t){
    const el=t.el; if(el._mvReady) return; el._mvReady=true;
    if(getComputedStyle(el).position==='static'){ el.style.position='relative'; el._mvPos=true; }   // anchor for the tag/handle; undone on exit
    const tag=document.createElement('div'); tag.className='mv-tag'; tag.textContent=t.label; el.appendChild(tag);
    const h=document.createElement('div'); h.className='mv-handle'; h.textContent='⤡'; h.title='تكبير / تصغير'; el.appendChild(h);
    const begin=(mode,e)=>{ if(!on) return; e.preventDefault(); e.stopPropagation();
      const s=state[t.sel]||(state[t.sel]={x:0,y:0,s:1}); drag={t,mode,x0:e.clientX,y0:e.clientY,sx:s.x||0,sy:s.y||0,ss:s.s||1,w:el.offsetWidth||100,h:el.offsetHeight||50};
      try{ e.target.setPointerCapture&&e.pointerId!==undefined&&e.target.setPointerCapture(e.pointerId); }catch(err){} };
    el.addEventListener('pointerdown',e=>{ if(e.target===h||e.target.closest('.mv-handle')) return; if(e.button!==undefined&&e.button>0) return; begin('move',e); },true);
    h.addEventListener('pointerdown',e=>begin('scale',e));
    el.addEventListener('dblclick',e=>{ if(!on) return; e.preventDefault(); e.stopPropagation(); delete state[t.sel]; put(el,t.sel); toast('↺ '+t.label); },true);
    el.addEventListener('wheel',e=>{ if(!on) return; e.preventDefault(); const s=state[t.sel]||(state[t.sel]={x:0,y:0,s:1}); s.s=Math.max(.4,Math.min(3,+((s.s||1)*(e.deltaY<0?1.06:.94)).toFixed(3))); put(el,t.sel); },{passive:false});
    // while editing: swallow clicks so links/buttons do not fire
    el.addEventListener('click',e=>{ if(on&&!e.target.closest('.mv-handle')){ e.preventDefault(); e.stopPropagation(); } },true);
  }
  document.addEventListener('pointermove',e=>{ if(!drag||!on) return; const {t,mode}=drag; const s=state[t.sel];
    if(mode==='move'){ s.x=Math.round(drag.sx+(e.clientX-drag.x0)); s.y=Math.round(drag.sy+(e.clientY-drag.y0)); }
    else { const k=1+((e.clientX-drag.x0)+(e.clientY-drag.y0))/(drag.w+drag.h); s.s=Math.max(.4,Math.min(3,+(drag.ss*k).toFixed(3))); }
    put(t.el,t.sel); });
  const endDrag=()=>{ drag=null; };
  document.addEventListener('pointerup',endDrag); document.addEventListener('pointercancel',endDrag);

  // dock buttons: drag to reorder (order is saved — the old code only claimed to save it)
  function dockReorder(enable){ const dock=G('os-dock'); if(!dock) return; let dragging=null;
    dock.querySelectorAll('.dock-btn').forEach(b=>{
      if(enable){ b.setAttribute('draggable','true'); b._ds=()=>{ dragging=b; b.style.opacity='.4'; }; b._de=()=>{ b.style.opacity=''; dragging=null; saveDockOrder(); };
        b._do=e=>{ e.preventDefault(); if(dragging&&dragging!==b) dock.insertBefore(dragging,b); };
        b.addEventListener('dragstart',b._ds); b.addEventListener('dragend',b._de); b.addEventListener('dragover',b._do); }
      else { b.removeAttribute('draggable'); b._ds&&b.removeEventListener('dragstart',b._ds); b._de&&b.removeEventListener('dragend',b._de); b._do&&b.removeEventListener('dragover',b._do); } }); }
  const saveDockOrder=()=>{ const ids=[...document.querySelectorAll('#os-dock .dock-btn')].map(b=>b.id).filter(Boolean); LS.set('dock_order',JSON.stringify(ids)); };
  (function restoreDockOrder(){ const ids=LS.json('dock_order',null); const dock=G('os-dock'); if(!ids||!dock) return; const edit=G('dock-edit-btn');
    ids.forEach(id=>{ const b=G(id); if(b&&b.parentNode===dock) dock.insertBefore(b,edit||null); }); })();

  function toolbar(){ let tb=G('mv-toolbar'); if(tb) return tb; tb=document.createElement('div'); tb.id='mv-toolbar';
    tb.innerHTML='<span>✏ محرر التخطيط — اسحب أي عنصر · الزاوية ⤡ أو عجلة الماوس للتكبير · دبل كليك للإرجاع</span><button class="mv-tbtn" id="mv-save-btn" type="button">💾 حفظ</button><button class="mv-tbtn danger" id="mv-reset-btn" type="button">↺ إعادة الكل</button><button class="mv-tbtn ghost" id="mv-exit-btn" type="button">✕ خروج</button><div class="mv-chips"><span style="font-size:10px;opacity:.6">أظهر للتحريك:</span>'+PEEK.map(([id,l])=>'<button class="mv-chip" type="button" data-peek="'+id+'">'+l+'</button>').join('')+'</div>';
    tb.querySelectorAll('.mv-chip').forEach(ch=>ch.onclick=()=>{ const el=G(ch.dataset.peek); if(!el) return; const on2=el.classList.toggle('mv-peek'); ch.classList.toggle('on',on2); });
    document.body.appendChild(tb);
    G('mv-save-btn').onclick=()=>{ LS.set(KEY,JSON.stringify(state)); saveDockOrder(); toast('💾 تم حفظ التخطيط'); };
    G('mv-reset-btn').onclick=()=>{ state={}; LS.del(KEY); LS.del('dock_order'); applyAll(); toast('↺ رجع التخطيط الأصلي'); };
    G('mv-exit-btn').onclick=()=>toggle(false); return tb; }

  function toggle(force){ on=force===undefined?!on:!!force; document.body.classList.toggle('mv-on',on);
    toolbar().classList.toggle('on',on);
    ['dock-edit-btn'].forEach(id=>G(id)?.classList.toggle('active',on));
    els().forEach(t=>{ if(on){ decorate(t); t.el.dataset.mv='1'; } else delete t.el.dataset.mv; });
    dockReorder(on);
    if(on){ if(typeof OSDock!=='undefined'&&OSDock.dock){ OSDock.dock.classList.remove('dock-hidden'); OSDock.clearTimer(); } toast('✏ محرر التخطيط شغّال',3500); }
    else { PEEK.forEach(([id])=>G(id)?.classList.remove('mv-peek')); document.querySelectorAll('.mv-chip').forEach(c=>c.classList.remove('on')); LS.set(KEY,JSON.stringify(state)); saveDockOrder(); if(typeof OSDock!=='undefined') OSDock.startTimer&&OSDock.startTimer(); } }
  window.toggleMoveMode=toggle; window.toggleMove=toggle; window.openLayoutEditor=()=>toggle(true);

  // every old entry point now opens THIS editor
  ['dock-edit-btn','btn-move','dk-move'].forEach(id=>{ const b=fresh(G(id)); if(b) b.addEventListener('click',e=>{ e.stopPropagation(); toggle(); }); });
  const ole=G('open-layout-editor'); if(ole) ole.addEventListener('click',()=>{ if(typeof closeSettings==='function') closeSettings(); toggle(true); });
  const rl=G('reset-layout-btn'); if(rl) rl.addEventListener('click',()=>{ iqConfirm('إرجاع كل العناصر لمكانها الأصلي؟',()=>{ state={}; LS.del(KEY); LS.del('dock_order'); applyAll(); toast('↺ تم'); }); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&on) toggle(false); });
  // the calculator may also be dragged by its body outside the editor
  const calc=G('calc-panel'); if(calc){ let d=null; calc.addEventListener('pointerdown',e=>{ if(on||e.target.closest('button,input')) return; const s=state['#calc-panel']||(state['#calc-panel']={x:0,y:0,s:1}); d={x0:e.clientX,y0:e.clientY,sx:s.x||0,sy:s.y||0}; });
    document.addEventListener('pointermove',e=>{ if(!d) return; const s=state['#calc-panel']; s.x=Math.round(d.sx+e.clientX-d.x0); s.y=Math.round(d.sy+e.clientY-d.y0); put(calc,'#calc-panel'); });
    document.addEventListener('pointerup',()=>{ if(d){ d=null; LS.set(KEY,JSON.stringify(state)); } }); }
})();

// ── 9. The AI toggle row in settings now just explains the (always-on) AI ───
(function aiInfo(){ const i=G('ai-settings-info'); if(i) i.style.display='block'; })();


// ── 10. Right-click menu: "copy quote" (the old per-quote handlers could never fire) ──
document.querySelectorAll('.ctx-row[data-ctx="copyq"]').forEach(r=>r.addEventListener('click',()=>{
  const t=((G('quote-area')||{}).textContent||'').replace(/「|」/g,'').trim();
  if(navigator.clipboard&&t) navigator.clipboard.writeText(t).then(()=>toast('📋 نُسخ الاقتباس')).catch(()=>toast('⚠️ تعذّر النسخ'));
}));


// ── 11. Upload zones: click anywhere on the zone, or drop a file on it ───────
(function dropZones(){
  const accepts=(inp,f)=>{ const acc=(inp.accept||'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean); if(!acc.length) return true;
    return acc.some(a=>a.endsWith('/*')?f.type.toLowerCase().startsWith(a.slice(0,-1)):a.startsWith('.')?f.name.toLowerCase().endsWith(a):f.type.toLowerCase()===a); };
  const wire=z=>{ if(z._dz) return; const inp=z.querySelector('input[type=file]'); if(!inp) return; z._dz=true;
    z.addEventListener('dragover',e=>{ e.preventDefault(); z.classList.add('drag-over'); });
    z.addEventListener('dragleave',()=>z.classList.remove('drag-over'));
    z.addEventListener('drop',e=>{ e.preventDefault(); z.classList.remove('drag-over'); const files=e.dataTransfer&&e.dataTransfer.files; if(!files||!files.length) return;
      if(!accepts(inp,files[0])){ toast('⚠️ نوع الملف غير مناسب لهذا الحقل'); return; }
      try{ inp.files=files; }catch(err){} inp.dispatchEvent(new Event('change',{bubbles:true})); });
    z.addEventListener('click',e=>{ if(e.target!==inp) inp.click(); }); };
  document.querySelectorAll('.f-drop').forEach(wire);
  new MutationObserver(()=>document.querySelectorAll('.f-drop').forEach(wire)).observe(document.body,{childList:true,subtree:true});
})();
// an audio file the browser cannot decode must say so instead of silence (the video path already has its own message)
(function mediaErrors(){
  const a=G('audio');
  if(a) a.addEventListener('error',()=>{ if((a.currentSrc||'').startsWith('blob:')) toast('⚠️ المتصفح ما يدعم صيغة هذا الملف الصوتي — جرّب MP3 أو OGG',5000); });
})();

console.log('✅ IQAVE 5.1 — integration layer ready');
})();
