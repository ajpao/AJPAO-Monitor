/* AJPAO-Monitor dashboard v2
 * LOCAL mode : fetch('/api/*')  — Flask + SQLite (LAN)
 * CLOUD mode : Firestore SDK    — Firebase Hosting (Cloud)
 */

const firebaseConfig = {
  apiKey:            "AIzaSyAGXb05vU8jYVmZGBecNCnvAOh1TDWRAXg",
  authDomain:        "ajpao-monitor.firebaseapp.com",
  projectId:         "ajpao-monitor",
  storageBucket:     "ajpao-monitor.firebasestorage.app",
  messagingSenderId: "487891341769",
  appId:             "1:487891341769:web:3e8228b373b9fc73e85818",
};

Chart.register(ChartDataLabels);

const C = {
  ok:'#00e5a0', info:'#3399ff', warn:'#ffcc00', danger:'#ff3355',
  accent:'#ff6b00', purple:'#a855f7', dim:'#7b8cae', text:'#e0eaff',
  grid:'rgba(29,47,80,.5)', panel:'#0c1424',
};

const charts = {};
let MODE = null, db = null, auth = null;
let cloudStatus = null, deviceTimer = null, bbTimer = null;

// ─── UI settings (theme / สี / ฟอนต์ / ขนาด) ─────────────────────────────────────

const NUM_FONTS = {
  jetbrains:"'JetBrains Mono',ui-monospace,monospace",
  plexmono: "'IBM Plex Mono',ui-monospace,monospace",
  sharetech:"'Share Tech Mono',ui-monospace,monospace",
  orbitron: "'Orbitron',ui-monospace,monospace",
  oxanium:  "'Oxanium',ui-monospace,monospace",
  chakra:   "'Chakra Petch','Noto Sans Thai',monospace",
  rajdhani: "'Rajdhani','Noto Sans Thai',sans-serif",
  teko:     "'Teko','Noto Sans Thai',sans-serif",
  space:    "'Space Grotesk','Noto Sans Thai',sans-serif",
  inter:    "'Inter','Noto Sans Thai',sans-serif",
};
const UI_FONTS = {
  inter:   "'Inter','Noto Sans Thai',ui-sans-serif,system-ui,sans-serif",
  plexsans:"'IBM Plex Sans','Noto Sans Thai',ui-sans-serif,sans-serif",
  roboto:  "'Roboto','Noto Sans Thai',ui-sans-serif,sans-serif",
  poppins: "'Poppins','Noto Sans Thai',ui-sans-serif,sans-serif",
  manrope: "'Manrope','Noto Sans Thai',ui-sans-serif,sans-serif",
  outfit:  "'Outfit','Noto Sans Thai',ui-sans-serif,sans-serif",
  system:  "ui-sans-serif,system-ui,'Noto Sans Thai',sans-serif",
};
const ACCENTS = ['#ff6b00','#3399ff','#00c170','#a855f7','#ec4899','#ff3355','#14b8a6','#eab308'];
// ── 10 ธีม (id ตรงกับ [data-theme="…"] ใน CSS) — bg/ac/tx ใช้วาด preview ในหน้า settings ──
const THEMES = [
  { id:'cyber',     name:'Cyber Tech',      bg:'#0b1422', ac:'#00e5ff', tx:'#d8f1ff' },
  { id:'clean',     name:'Clean Modern',    bg:'#ffffff', ac:'#6366f1', tx:'#1f2937' },
  { id:'minimal',   name:'Minimalist',      bg:'#ffffff', ac:'#111111', tx:'#141414' },
  { id:'matrix',    name:'Midnight Matrix', bg:'#040904', ac:'#00ff66', tx:'#5cff8f' },
  { id:'solarized', name:'Solarized',       bg:'#fdf6e3', ac:'#268bd2', tx:'#586e75' },
  { id:'retro',     name:'Retro Arcade',    bg:'#270f45', ac:'#ff2e88', tx:'#ffe600' },
  { id:'nordic',    name:'Nordic Frost',    bg:'#ffffff', ac:'#5e81ac', tx:'#2e3440' },
  { id:'glass',     name:'Glassmorphism',   bg:'#241b46', ac:'#a78bfa', tx:'#f3f0ff' },
  { id:'ocean',     name:'Deep Ocean',      bg:'#0c2840', ac:'#ff7e5f', tx:'#e8f4ff' },
  { id:'obsidian',  name:'Luxury Obsidian', bg:'#181715', ac:'#d4af37', tx:'#ece6d8' },
  { id:'superblack',name:'Super Black OLED', bg:'#000000', ac:'#0a84ff', tx:'#f5f5f7' },
  { id:'liquidglass',name:'Liquid Glass',   bg:'#eaf0fb', ac:'#0a84ff', tx:'#1c1c2e' },
  { id:'liquidglassdark',name:'Liquid Glass Dark', bg:'#0b1020', ac:'#0a84ff', tx:'#f2f5fb' },
  { id:'liquidglassblack',name:'Liquid Glass Black', bg:'#0a0a0c', ac:'#0a84ff', tx:'#f4f4f6' },
];
const THEME_IDS = THEMES.map(t=>t.id);
const LIGHT_THEMES = new Set(['clean','minimal','solarized','nordic','liquidglass']);
const UI_DEFAULT = { theme:'liquidglassblack', scale:23.5, numFont:'oxanium', accent:'#e3c4c4', uiFont:'manrope', bgFx:false, anim:true, gfPage:false, btnStyle:'liquid-glass-dark' };

// 10 สไตล์ปุ่ม/เมนู (+ default = ดีไซน์ปัจจุบัน)
const BTN_STYLES = [
  { id:'default',      name:'Default' },
  { id:'cyber-neon',   name:'Cyber Neon' },
  { id:'rounded-soft', name:'Rounded Soft' },
  { id:'flat-minimal', name:'Flat Minimal' },
  { id:'retro-8bit',   name:'Retro 8-Bit' },
  { id:'glass-frost',  name:'Glass Frost' },
  { id:'industrial',   name:'Industrial' },
  { id:'luxury-gold',  name:'Luxury Gold' },
  { id:'skeuo-3d',     name:'Skeuomorphic 3D' },
  { id:'nordic-split', name:'Nordic Split' },
  { id:'cyber-glitch', name:'Cyberpunk Glitch' },
  { id:'liquid-glass', name:'Liquid Glass' },
  { id:'liquid-glass-dark', name:'Liquid Glass Dark' },
  { id:'liquid-glass-black', name:'Liquid Glass Black' },
];
const BTN_STYLE_IDS = BTN_STYLES.map(s=>s.id);

// แปลงค่าเก่า (dark/light) → ชื่อธีมใหม่
function migrateTheme(s){
  if(!s) return s;
  if(s.theme==='dark'){ s.theme='cyber'; if(s.accent==='#ff6b00') s.accent=''; }
  else if(s.theme==='light'){ s.theme='clean'; if(s.accent==='#ff6b00') s.accent=''; }
  else if(s.theme && !THEME_IDS.includes(s.theme)) s.theme='cyber';
  return s;
}
let UI = loadLocalSettings();

function loadLocalSettings(){
  try{ const s=JSON.parse(localStorage.getItem('ui_settings')||'null'); if(s) return Object.assign({},UI_DEFAULT,migrateTheme(s)); }catch(e){}
  const t=localStorage.getItem('theme'); return Object.assign({},UI_DEFAULT, migrateTheme(t?{theme:t}:{}));
}
function saveLocalSettings(){ try{ localStorage.setItem('ui_settings', JSON.stringify(UI)); }catch(e){} }

function applySettings(){
  const r=document.documentElement;
  r.setAttribute('data-theme', THEME_IDS.includes(UI.theme)?UI.theme:'cyber');
  r.style.fontSize=(UI.scale||23.5)+'px';
  const uiF = UI_FONTS[UI.uiFont]||UI_FONTS.inter;
  r.style.setProperty('--font-display', NUM_FONTS[UI.numFont]||NUM_FONTS.jetbrains);
  r.style.setProperty('--font-sans', uiF);
  r.style.setProperty('--font-mono', uiF);   // ฟอนต์อังกฤษคุมทั้ง label/ค่า (ที่ใช้ --font-mono) ด้วย
  // accent ว่าง = ใช้สี accent ประจำธีม (CSS), ถ้าผู้ใช้เลือกเอง = override
  if(UI.accent) r.style.setProperty('--accent', UI.accent); else r.style.removeProperty('--accent');
  r.classList.toggle('no-bg', UI.bgFx===false);
  r.classList.toggle('no-anim', UI.anim===false);
  r.setAttribute('data-btnstyle', BTN_STYLE_IDS.includes(UI.btnStyle)?UI.btnStyle:'default');
  requestAnimationFrame(syncTopbarH);   // ความสูง topbar เปลี่ยนตาม scale → อัปเดต sticky-top ของเมนู
}

// วัดความสูง topbar จริง → ใช้เป็น top ของแถบเมนู sticky (กันขอบทับ topbar)
function syncTopbarH(){
  const tb=document.querySelector('.topbar');
  if(tb) document.documentElement.style.setProperty('--topbar-h', tb.offsetHeight+'px');
}
window.addEventListener('resize', syncTopbarH);
window.addEventListener('load', syncTopbarH);

function syncChartColors(){
  const cs = getComputedStyle(document.documentElement);
  const g = n => cs.getPropertyValue(n).trim();
  C.text=g('--text'); C.dim=g('--dim'); C.ok=g('--ok'); C.info=g('--info');
  C.warn=g('--warn'); C.danger=g('--danger'); C.accent=g('--accent'); C.purple=g('--purple');
  C.panel=g('--panel');
  C.grid = LIGHT_THEMES.has(UI.theme) ? 'rgba(120,140,175,.28)' : 'rgba(255,255,255,.06)';
}
function applyThemeIcon(){
  const light = LIGHT_THEMES.has(UI.theme);
  const btn = document.getElementById('themeBtn');
  // ปุ่มอยู่ในหน้าตั้งค่า (ย้ายออกจากแถบหัว 11 ธ.ค.) — ไอคอน + บอกโหมดปัจจุบัน
  if(btn){ btn.innerHTML = `<i data-lucide="${light?'sun':'moon'}"></i><span>${light?'โหมดสว่าง':'โหมดมืด'} · กดเพื่อสลับ</span>`; if(window.lucide) lucide.createIcons(); }
}
function rerenderCharts(){
  syncChartColors();
  if(typeof loadCompare==='function') loadCompare();
  if(typeof loadDash24==='function') loadDash24();
  if(currentPanel==='system'){ loadUsageCompare(); loadDatePanel('system'); destroyNetChart(); renderNetChart(); }
  else if(currentPanel==='monthly'){ loadMonthlyCompare(); loadMonthly(); }
  else if(currentPanel==='temp') loadDatePanel('temp');
  else if(currentPanel==='history') loadHistory(histRange);
}

// เรียกเมื่อ settings เปลี่ยน — apply + บันทึก (local + cloud) + วาดกราฟใหม่
function commitSettings(){ applySettings(); applyThemeIcon(); saveLocalSettings(); syncChartColors(); rerenderCharts(); saveCloudSettings(); }

// custom accent (input type=color): ลากแล้ว preview เบา ๆ ไม่ rebuild picker (กัน native picker รีเซ็ต)
function accentLive(val){
  UI.accent = val;
  document.documentElement.style.setProperty('--accent', val);
  syncChartColors();
  const sw=document.getElementById('setAccent');
  if(sw) sw.querySelectorAll('.set-sw').forEach(el=>el.classList.remove('on'));   // ไฮไลต์ swatch โดยไม่แตะ input
}
function accentCommit(val){ setUI('accent', val); }   // ปล่อยแล้วค่อย commit เต็ม (save + render + cloud)

// ปุ่ม sun/moon บน topbar — สลับเร็วระหว่างธีมสว่าง/มืด (เก็บธีมล่าสุดแต่ละโหมด)
let _lastDark = LIGHT_THEMES.has(UI.theme)?'cyber':UI.theme;
let _lastLight = LIGHT_THEMES.has(UI.theme)?UI.theme:'clean';
function toggleTheme(){
  if(LIGHT_THEMES.has(UI.theme)){ _lastLight=UI.theme; UI.theme=_lastDark; }
  else { _lastDark=UI.theme; UI.theme=_lastLight; }
  UI.accent=''; commitSettings(); renderSettingsControls();
}
function setUI(key, val){
  UI[key]=val;
  if(key==='theme'){ UI.accent=''; if(LIGHT_THEMES.has(val)) _lastLight=val; else _lastDark=val; }
  if(key==='scale') document.getElementById('setScaleVal').textContent=val+'px';
  commitSettings(); renderSettingsControls();
}
function resetSettings(){ UI=Object.assign({},UI_DEFAULT); commitSettings(); renderSettingsControls(); }

function openSettings(){ renderSettingsControls(); loadSecurity(); document.getElementById('settingsModal').classList.add('open'); }
function closeSettings(){ document.getElementById('settingsModal').classList.remove('open'); }

function renderSettingsControls(){
  const tg=document.getElementById('setTheme');
  if(tg){ tg.innerHTML = THEMES.map(t=>
    `<div class="theme-sw${t.id===UI.theme?' on':''}" title="${t.name}" onclick="setUI('theme','${t.id}')">
       <div class="theme-prev" style="background:${t.bg}"><i style="background:${t.ac}"></i><i style="background:${t.tx}"></i></div>
       <div class="theme-name">${t.name}</div>
     </div>`).join(''); }
  document.querySelectorAll('#setFont button').forEach(b=>b.classList.toggle('on', b.dataset.v===UI.numFont));
  document.querySelectorAll('#setUiFont button').forEach(b=>b.classList.toggle('on', b.dataset.v===UI.uiFont));
  document.querySelectorAll('#setBgFx button').forEach(b=>b.classList.toggle('on', (b.dataset.v==='on')===(UI.bgFx!==false)));
  document.querySelectorAll('#setAnim button').forEach(b=>b.classList.toggle('on', (b.dataset.v==='on')===(UI.anim!==false)));
  const bs=document.getElementById('setBtnStyle');
  if(bs){ bs.innerHTML = BTN_STYLES.map(s=>`<button data-v="${s.id}" onclick="setUI('btnStyle','${s.id}')">${s.name}</button>`).join('');
    bs.querySelectorAll('button').forEach(b=>b.classList.toggle('on', b.dataset.v===(UI.btnStyle||'default'))); }
  const sc=document.getElementById('setScale'); if(sc){ sc.value=UI.scale; document.getElementById('setScaleVal').textContent=UI.scale+'px'; }
  const sw=document.getElementById('setAccent');
  if(sw){ sw.innerHTML=
      `<div class="set-sw${!UI.accent?' on':''}" style="background:conic-gradient(#00e5ff,#6366f1,#00ff66,#ff2e88,#ff7e5f,#d4af37,#00e5ff);outline:1px dashed var(--dim);outline-offset:-3px" title="สี accent ของธีม" onclick="setUI('accent','')"></div>`
    + ACCENTS.map(c=>`<div class="set-sw${c===UI.accent?' on':''}" style="background:${c}" onclick="setUI('accent','${c}')"></div>`).join('')
    + `<label class="set-sw" style="background:conic-gradient(red,orange,yellow,lime,cyan,blue,magenta,red);display:inline-flex;align-items:center;justify-content:center" title="เลือกเอง"><input type="color" value="${UI.accent||'#ff6b00'}" style="opacity:0;width:100%;height:100%;cursor:pointer" oninput="accentLive(this.value)" onchange="accentCommit(this.value)"></label>`; }
  const note=document.getElementById('setSyncNote'); if(note) note.textContent = (MODE==='cloud'?'sync: cloud':'sync: LAN→cloud');
}

// cloud sync (เหมือน notes)
async function fetchCloudSettings(){
  try{
    if(MODE==='local') return (await fetch('/api/settings').then(r=>r.json())).settings||null;
    if(db){ const d=await db.collection('settings').doc('ui').get(); return d.exists?d.data():null; }
  }catch(e){}
  return null;
}
async function saveCloudSettings(){
  try{
    if(MODE==='local') await fetch('/api/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(UI)});
    else if(db) await db.collection('settings').doc('ui').set(UI,{merge:true});
  }catch(e){}
}
async function syncCloudSettings(){
  const cs=await fetchCloudSettings();
  if(cs && Object.keys(cs).length){
    UI=Object.assign({},UI_DEFAULT,cs);
    applySettings(); applyThemeIcon(); saveLocalSettings(); syncChartColors(); rerenderCharts(); renderSettingsControls();
  }
}

applySettings();   // ใช้ค่าจาก localStorage ทันที (เผื่อ head script พลาด)

// ─── generic modal (confirm / prompt) + toast — แทน confirm()/prompt()/alert() ────

function uiModal({title='ยืนยัน', msg='', icon='⚠️', input=false, value='', confirmText='ยืนยัน', danger=true, buttons=null, wide=false}={}){
  if(!buttons) buttons=[
    {label:confirmText, val:'__ok',     cls:'modal-confirm'+(danger?'':' accent')},
    {label:'ยกเลิก',    val:'__cancel', cls:'modal-cancel'},
  ];
  return new Promise(resolve=>{
    const modal=document.getElementById('uiModal');
    document.getElementById('uiModalIcon').textContent=icon;
    document.getElementById('uiModalTitle').textContent=title;
    document.getElementById('uiModalMsg').innerHTML=msg;
    const inp=document.getElementById('uiModalInput');
    if(input){ inp.style.display=''; inp.value=value; } else inp.style.display='none';
    modal.querySelector('.modal-box').classList.toggle('wide', input||wide);
    const wrap=document.getElementById('uiModalBtns'); wrap.innerHTML='';
    const finish=(val)=>{
      modal.classList.remove('open'); modal.onclick=inp.onkeydown=null; document.removeEventListener('keydown',onKey);
      resolve(val==='__ok' ? (input?inp.value:true) : val==='__cancel' ? (input?null:false) : val);
    };
    buttons.forEach(b=>{ const el=document.createElement('button'); el.className=b.cls||'modal-cancel';
      el.innerHTML=(b.icon?`<i data-lucide="${b.icon}"></i>`:'')+`<span>${b.label}</span>`;
      el.onclick=()=>finish(b.val); wrap.appendChild(el); });
    if(window.lucide) lucide.createIcons();
    const onKey=e=>{ if(e.key==='Escape') finish('__cancel'); };
    modal.classList.add('open');
    if(input) setTimeout(()=>{ inp.focus(); inp.select(); },60);
    modal.onclick=e=>{ if(e.target===modal) finish('__cancel'); };
    inp.onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); finish('__ok'); } };
    document.addEventListener('keydown',onKey);
  });
}
function showConfirm(o){ return uiModal({...o, input:false}); }
async function showPrompt(o){ const v=await uiModal({...o, input:true, danger:false}); return v==null?null:String(v).trim(); }
function showChoice(o){ return uiModal(o); }   // o.buttons = [{label,val,cls}]

function toast(msg, type='info', ms=3200){
  const wrap=document.getElementById('toastWrap'); if(!wrap) return;
  const icon = type==='ok'?'circle-check' : type==='error'?'circle-x' : 'info';
  const el=document.createElement('div');
  el.className='toast '+type;
  el.innerHTML=`<i data-lucide="${icon}"></i><span></span>`;
  el.querySelector('span').textContent=msg;
  wrap.appendChild(el);
  if(window.lucide) lucide.createIcons();
  setTimeout(()=>{ el.classList.add('out'); setTimeout(()=>el.remove(),250); }, ms);
}

// มือถือ (ไม่มี hover) ดู tooltip ไม่ได้ → แตะแถวในการ์ดข้อมูลที่มีคำอธิบาย (title) แล้วโชว์เป็น toast แทน
document.addEventListener('click', e => {
  if(!window.matchMedia('(hover: none)').matches) return;
  const row = e.target.closest('.info-row[title]');
  if(row && !e.target.closest('a,button')) toast(row.getAttribute('title'), 'info', 8000);
});

// ─── date helpers ────────────────────────────────────────────────────────────

const pad = n => String(n).padStart(2,'0');
function toDateStr(d){ return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; }
function todayStr(){ return toDateStr(new Date()); }
function yesterdayStr(){ const d=new Date(); d.setDate(d.getDate()-1); return toDateStr(d); }
function fmtDateTH(s){
  const [y,m,day]=s.split('-');
  const months=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  return `${+day} ${months[+m-1]} ${+y+543}`;
}
function uptimeFmt(bootTs){
  const sec = Math.floor((Date.now()/1000) - bootTs);
  const d=Math.floor(sec/86400), h=Math.floor((sec%86400)/3600), m=Math.floor((sec%3600)/60);
  return d>0 ? `${d}d ${h}h ${m}m` : h>0 ? `${h}h ${m}m` : `${m}m`;
}

// ─── chart helpers ───────────────────────────────────────────────────────────

function destroyChart(id){ if(charts[id]){ charts[id].destroy(); delete charts[id]; } }

function tempColor(v){ return v>=70?C.danger:v>=55?C.accent:v>=50?C.warn:C.info; }

// ─── heat ramp: ไล่เฉดสีตามอุณหภูมิแบบต่อเนื่อง (เย็น→ฟ้า, ร้อน→แดง) ───
// ใช้กับกราฟแท่ง temp เพื่ออ่าน "ช่วงไหนร้อน" ได้ไว — ยึดสี theme (info→ok→warn→danger)
function _colRgb(col){
  const x=_colRgb._x||(_colRgb._x=document.createElement('canvas').getContext('2d'));
  x.fillStyle='#000'; x.fillStyle=col; const s=x.fillStyle;          // canvas normalize → #rrggbb / rgb()
  if(s[0]==='#'){ let h=s.slice(1); if(h.length===3)h=h.split('').map(c=>c+c).join('');
    const n=parseInt(h,16); return [n>>16&255, n>>8&255, n&255]; }
  const m=s.match(/[\d.]+/g)||[0,0,0]; return [+m[0],+m[1],+m[2]];
}
const _hxByte=n=>Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,'0');
function _mixCol(a,b,t){ const A=_colRgb(a),B=_colRgb(b);
  return '#'+_hxByte(A[0]+(B[0]-A[0])*t)+_hxByte(A[1]+(B[1]-A[1])*t)+_hxByte(A[2]+(B[2]-A[2])*t); }
function tempHeat(v){
  if(v==null) return C.info;
  const s=[[38,C.info],[50,C.ok],[62,C.warn],[75,C.danger]];          // °C → สี
  if(v<=s[0][0])               return _mixCol(s[0][1], s[0][1], 0);
  if(v>=s[s.length-1][0])      return _mixCol(s[s.length-1][1], s[s.length-1][1], 0);
  for(let i=0;i<s.length-1;i++) if(v<=s[i+1][0])
    return _mixCol(s[i][1], s[i+1][1], (v-s[i][0])/(s[i+1][0]-s[i][0]));
  return _mixCol(s[s.length-1][1], s[s.length-1][1], 0);
}
function sysColor(v){ return v>=80?C.danger:v>=50?C.accent:null; }

// จัดแกน Y ให้ min/max หาร step ลงตัว → เส้น grid ห่างเท่ากันทุกช่อง
function niceY(mn, mx, pad){
  let lo=Math.max(0, mn-pad), hi=mx+pad;
  if(hi-lo<1) hi=lo+1;
  const step=[1,2,5,10,20,25,50,100].find(s=> (hi-lo)/s <= 5) || 100;
  lo=Math.floor(lo/step)*step;
  hi=Math.ceil(hi/step)*step;
  if(hi<=lo) hi=lo+step;
  return {min:lo, max:hi, step};
}

const commonOpts = (unit,ny) => ({
  responsive:true, maintainAspectRatio:false,
  interaction:{mode:'index',intersect:false},
  plugins:{
    legend:{display:false},
    tooltip:{callbacks:{label:ctx=>` ${ctx.parsed.y.toFixed(1)}${unit}`},
      backgroundColor:'rgba(12,20,36,.95)',borderColor:'rgba(29,47,80,.8)',borderWidth:1,
      titleColor:C.dim,bodyColor:C.text,padding:10},
    datalabels:{anchor:'end',align:'end',offset:1,color:C.dim,
      font:{size:11,weight:'bold',family:'Inter'},
      formatter:v=>v==null?'':v.toFixed(1)},
  },
  layout:{padding:{top:18}},
  scales:{
    x:{ticks:{color:C.dim,font:{size:13,family:'Inter'},maxRotation:0},
       grid:{color:C.grid}},
    y:{min:ny.min,max:ny.max,
       ticks:{color:C.dim,font:{size:13,family:'Inter'},stepSize:ny.step,callback:v=>Math.round(v)+unit},
       grid:{color:C.grid}},
  },
});

function makeBarChart(id, labels, data, colorFn, unit, yPad=5){
  destroyChart(id);
  const el = document.getElementById(id);
  if(!el) return;
  if(!data||!data.length){ return; }
  const vals = data.filter(v=>v!=null);
  if(!vals.length) return;
  const mn=Math.min(...vals), mx=Math.max(...vals);
  const opts = commonOpts(unit, niceY(mn, mx, yPad));
  charts[id] = new Chart(el, {
    type:'bar',
    data:{labels,datasets:[{
      data, borderRadius:4, borderSkipped:false,
      backgroundColor: data.map(v=>v==null?'transparent':colorFn(v)),
    }]},
    options:opts,
  });
}

function summaryHtml(data, unit){
  const vals = data.filter(v=>v!=null);
  if(!vals.length) return '';
  const mn=Math.min(...vals), mx=Math.max(...vals), avg=vals.reduce((a,b)=>a+b,0)/vals.length;
  return `
    <span class="sm-item"><span class="sm-lbl">MIN</span><span class="sm-min">${mn.toFixed(1)}${unit}</span></span>
    <span class="sm-item"><span class="sm-lbl">AVG</span><span class="sm-avg">${avg.toFixed(1)}${unit}</span></span>
    <span class="sm-item"><span class="sm-lbl">MAX</span><span class="sm-max">${mx.toFixed(1)}${unit}</span></span>`;
}

// ─── compare chart (today vs yesterday) ──────────────────────────────────────

function makeCompareChart(todayByHour, yestByHour){
  destroyChart('compareChart');
  const el = document.getElementById('compareChart');
  if(!el) return;

  const hours24 = Array.from({length:24},(_,i)=>`${pad(i)}:00`);
  const todayData  = hours24.map((_,i) => todayByHour[i] ?? null);
  const yestData   = hours24.map((_,i) => yestByHour[i]  ?? null);

  const todayVals = todayData.filter(v=>v!=null);
  const yestVals  = yestData.filter(v=>v!=null);
  const allVals   = [...todayVals,...yestVals];
  if(!allVals.length) return;

  const mn = Math.min(...allVals), mx = Math.max(...allVals);

  charts['compareChart'] = new Chart(el, {
    type:'bar',
    data:{
      labels:hours24,
      datasets:[
        { type:'bar', label:'วันนี้', data:todayData, order:2,
          backgroundColor:todayData.map(v=>v==null?'transparent':tempHeat(v)+'cc'),
          borderRadius:3, borderSkipped:false },
        { type:'line', label:'เมื่อวาน', data:yestData, order:1,
          borderColor:'rgba(123,140,174,.55)', backgroundColor:'transparent',
          borderWidth:1.5, borderDash:[4,4],
          pointRadius:2, pointBackgroundColor:'rgba(123,140,174,.55)',
          spanGaps:true, tension:0.3, fill:false },
      ],
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      interaction:{mode:'index',intersect:false},
      plugins:{
        legend:{display:false},
        tooltip:{
          backgroundColor:'rgba(12,20,36,.95)',borderColor:'rgba(29,47,80,.8)',borderWidth:1,
          titleColor:C.dim,bodyColor:C.text,padding:10,
          callbacks:{label:ctx=>` ${ctx.dataset.label}: ${ctx.parsed.y!=null?ctx.parsed.y.toFixed(1)+'°C':'--'}`},
        },
        datalabels:{   // โชว์ตัวเลขเฉพาะแท่ง "วันนี้" (ข้ามเส้นเมื่อวาน + ช่องว่าง)
          display:ctx=>ctx.dataset.type==='bar' && ctx.dataset.data[ctx.dataIndex]!=null,
          anchor:'end', align:'end', offset:1, color:C.dim,
          font:{size:10,weight:'bold',family:'Inter'},
          formatter:v=>v==null?'':v.toFixed(1)},
      },
      layout:{padding:{top:18}},
      scales:{
        x:{ticks:{color:C.dim,font:{size:15,family:'Inter'},maxRotation:0,maxTicksLimit:12},
           grid:{color:C.grid}},
        y:{...niceY(mn,mx,3),
           ticks:{color:C.dim,font:{size:15,family:'Inter'},stepSize:niceY(mn,mx,3).step,callback:v=>Math.round(v)+'°'},
           grid:{color:C.grid}},
      },
    },
  });

  // delta chip
  if(todayVals.length && yestVals.length){
    const tAvg = todayVals.reduce((a,b)=>a+b,0)/todayVals.length;
    const yAvg = yestVals.reduce((a,b)=>a+b,0)/yestVals.length;
    const diff = tAvg - yAvg;
    const chip = document.getElementById('deltaChip');
    chip.textContent = `${tAvg.toFixed(1)}° vs ${yAvg.toFixed(1)}° (${diff>=0?'+':''}${diff.toFixed(1)}°)`;
    chip.className = 'delta-chip ' + (diff>0.5?'up':diff<-0.5?'down':'');
  }

  // compare stats row
  if(todayVals.length){
    const tAvg = todayVals.reduce((a,b)=>a+b,0)/todayVals.length;
    const yAvg = yestVals.length ? yestVals.reduce((a,b)=>a+b,0)/yestVals.length : null;
    document.getElementById('cmpStats').innerHTML = `
      <div class="cs-item"><span class="cs-lbl"><i data-lucide="bar-chart-2"></i>วันนี้ AVG</span><span class="cs-val">${tAvg.toFixed(1)}°C</span></div>
      ${yAvg!=null?`<div class="cs-item"><span class="cs-lbl"><i data-lucide="history"></i>เมื่อวาน AVG</span><span class="cs-val">${yAvg.toFixed(1)}°C</span></div>`:''}
      <div class="cs-item"><span class="cs-lbl"><i data-lucide="arrow-down"></i>วันนี้ MIN</span><span class="cs-val ok">${Math.min(...todayVals).toFixed(1)}°C</span></div>
      <div class="cs-item"><span class="cs-lbl"><i data-lucide="arrow-up"></i>วันนี้ MAX</span><span class="cs-val danger">${Math.max(...todayVals).toFixed(1)}°C</span></div>`;
  }

  // บทวิเคราะห์แนวโน้ม (ภาษาคน)
  const ins = document.getElementById('cmpInsight');
  if(ins){
    ins.innerHTML = tempInsight(todayByHour, yestByHour);
    if(window.lucide) lucide.createIcons();
  }
}

// สร้างคำอธิบายแนวโน้มอุณหภูมิแบบอ่านง่าย
function tempInsight(todayByHour, yestByHour){
  const tHours = Object.keys(todayByHour).map(Number).filter(h=>todayByHour[h]!=null).sort((a,b)=>a-b);
  if(!tHours.length) return '';
  const tVals = tHours.map(h=>todayByHour[h]);
  const tAvg  = tVals.reduce((a,b)=>a+b,0)/tVals.length;

  const yVals = Object.values(yestByHour).filter(v=>v!=null);
  const yAvg  = yVals.length ? yVals.reduce((a,b)=>a+b,0)/yVals.length : null;

  // จุดร้อนสุด
  let maxH=tHours[0], maxV=todayByHour[maxH];
  tHours.forEach(h=>{ if(todayByHour[h]>maxV){ maxV=todayByHour[h]; maxH=h; } });

  // แนวโน้มล่าสุด (เทียบ ~3 ชม.ก่อนหน้า)
  const lastH=tHours[tHours.length-1], lastV=todayByHour[lastH];
  const refH = tHours.find(h=>h>=lastH-3) ?? tHours[0];
  const slope = lastV - todayByHour[refH];
  const span  = Math.max(1, lastH-refH);

  const L=[];
  // 1) เทียบเมื่อวาน
  if(yAvg!=null){
    const diff=tAvg-yAvg, a=Math.abs(diff);
    if(a<0.5)      L.push(['minus','',        `วันนี้เฉลี่ย <b>${tAvg.toFixed(1)}°</b> — พอๆ กับเมื่อวาน`]);
    else if(diff<0)L.push(['trending-down','ok',  `วันนี้เฉลี่ย <b>${tAvg.toFixed(1)}°</b> เย็นกว่าเมื่อวาน <b>${a.toFixed(1)}°</b>`]);
    else           L.push(['trending-up','warn',  `วันนี้เฉลี่ย <b>${tAvg.toFixed(1)}°</b> อุ่นกว่าเมื่อวาน <b>${a.toFixed(1)}°</b>`]);
  } else {
    L.push(['thermometer','', `วันนี้เฉลี่ย <b>${tAvg.toFixed(1)}°</b> (ยังไม่มีข้อมูลเมื่อวานให้เทียบ)`]);
  }
  // 2) จุดร้อนสุด
  L.push(['flame','', `ร้อนสุดวันนี้ <b>${maxV.toFixed(1)}°</b> ตอน <b>${pad(maxH)}:00</b>`]);
  // 3) แนวโน้มล่าสุด
  if(tHours.length>=2 && Math.abs(slope)>=0.4){
    if(slope<0) L.push(['arrow-down-right','ok',  `ช่วงนี้กำลัง<b>เย็นลง</b> (${slope.toFixed(1)}° ใน ~${span} ชม.)`]);
    else        L.push(['arrow-up-right','warn',  `ช่วงนี้กำลัง<b>ร้อนขึ้น</b> (+${slope.toFixed(1)}° ใน ~${span} ชม.)`]);
  } else if(tHours.length>=2){
    L.push(['minus','', `อุณหภูมิ<b>ทรงตัว</b>ในช่วงไม่กี่ชั่วโมงนี้`]);
  } else {
    L.push(['minus','', `ข้อมูลวันนี้ยัง<b>มีน้อย</b> รอเก็บเพิ่ม`]);
  }
  // 4) ประเมินภาพรวม (จากจุดสูงสุด)
  if(maxV>=60)      L.push(['alert-triangle','danger', `เคยแตะจุด<b>ร้อนมาก</b> ควรเช็คการระบายความร้อน`]);
  else if(maxV>=52) L.push(['alert-circle','warn',     `เคยขึ้นระดับ<b>อุ่น</b> แต่ยังอยู่ในเกณฑ์รับได้`]);
  else              L.push(['circle-check','ok',        `อุณหภูมิอยู่ใน<b>เกณฑ์ปกติ</b>ดี`]);

  return L.map(([i,c,t])=>`<div class="ci-line ${c}"><i data-lucide="${i}"></i><span>${t}</span></div>`).join('');
}

// ─── generic compare card (ใช้กับ USAGE + MONTHLY) ───────────────────────────────

function buildCompareCard(cfg, todayBy, yestBy){
  destroyChart(cfg.canvas);
  const el=document.getElementById(cfg.canvas); if(!el) return;
  const todayData=cfg.idx.map(i=> todayBy[i] ?? null);
  const yestData =cfg.idx.map(i=> yestBy[i]  ?? null);
  const tv=todayData.filter(v=>v!=null), yv=yestData.filter(v=>v!=null);
  const all=[...tv,...yv];
  const statsEl=document.getElementById(cfg.statsId), insEl=document.getElementById(cfg.insightId), deltaEl=document.getElementById(cfg.deltaId);
  if(!all.length){ if(statsEl)statsEl.innerHTML=''; if(insEl)insEl.innerHTML=''; if(deltaEl)deltaEl.textContent='— vs —'; return; }
  const mn=Math.min(...all), mx=Math.max(...all);
  charts[cfg.canvas]=new Chart(el,{type:'bar',data:{labels:cfg.labels,datasets:[
    {type:'bar',label:cfg.todayLabel,data:todayData,order:2,borderRadius:3,borderSkipped:false,
      backgroundColor:todayData.map(v=>v==null?'transparent':cfg.barColor(v))},
    {type:'line',label:cfg.yestLabel,data:yestData,order:1,borderColor:'rgba(123,140,174,.55)',backgroundColor:'transparent',
      borderWidth:1.5,borderDash:[4,4],pointRadius:2,pointBackgroundColor:'rgba(123,140,174,.55)',spanGaps:true,tension:0.3,fill:false},
  ]},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},
    plugins:{legend:{display:false},
      tooltip:{backgroundColor:'rgba(12,20,36,.95)',borderColor:'rgba(29,47,80,.8)',borderWidth:1,titleColor:C.dim,bodyColor:C.text,padding:10,
        callbacks:{label:ctx=>` ${ctx.dataset.label}: ${ctx.parsed.y!=null?ctx.parsed.y.toFixed(1)+cfg.unit:'--'}`}},
      datalabels:{display:false}},
    layout:{padding:{top:8}},
    scales:{x:{ticks:{color:C.dim,font:{size:15,family:'Inter'},maxRotation:0,maxTicksLimit:12},grid:{color:C.grid}},
      y:{...niceY(mn,mx,3),ticks:{color:C.dim,font:{size:15,family:'Inter'},stepSize:niceY(mn,mx,3).step,callback:v=>Math.round(v)+cfg.axis},grid:{color:C.grid}}}}});
  if(deltaEl && tv.length && yv.length){
    const tAvg=tv.reduce((a,b)=>a+b,0)/tv.length, yAvg=yv.reduce((a,b)=>a+b,0)/yv.length, diff=tAvg-yAvg;
    deltaEl.textContent=`${tAvg.toFixed(1)}${cfg.axis} vs ${yAvg.toFixed(1)}${cfg.axis} (${diff>=0?'+':''}${diff.toFixed(1)}${cfg.axis})`;
    deltaEl.className='delta-chip '+(diff>0.5?'up':diff<-0.5?'down':'');
  }
  if(statsEl && tv.length){
    const tAvg=tv.reduce((a,b)=>a+b,0)/tv.length, yAvg=yv.length?yv.reduce((a,b)=>a+b,0)/yv.length:null;
    statsEl.innerHTML=`
      <div class="cs-item"><span class="cs-lbl"><i data-lucide="bar-chart-2"></i>${cfg.todayWord} AVG</span><span class="cs-val">${tAvg.toFixed(1)}${cfg.unit}</span></div>
      ${yAvg!=null?`<div class="cs-item"><span class="cs-lbl"><i data-lucide="history"></i>${cfg.yestWord} AVG</span><span class="cs-val">${yAvg.toFixed(1)}${cfg.unit}</span></div>`:''}
      <div class="cs-item"><span class="cs-lbl"><i data-lucide="arrow-down"></i>${cfg.todayWord} MIN</span><span class="cs-val ok">${Math.min(...tv).toFixed(1)}${cfg.unit}</span></div>
      <div class="cs-item"><span class="cs-lbl"><i data-lucide="arrow-up"></i>${cfg.todayWord} MAX</span><span class="cs-val danger">${Math.max(...tv).toFixed(1)}${cfg.unit}</span></div>`;
  }
  if(insEl){ insEl.innerHTML=compareInsight(cfg, todayBy, yestBy); if(window.lucide) lucide.createIcons(); }
}

function compareInsight(cfg, todayBy, yestBy){
  const ci=cfg.ins;
  const tk=Object.keys(todayBy).map(Number).filter(k=>todayBy[k]!=null).sort((a,b)=>a-b);
  if(!tk.length) return '';
  const tVals=tk.map(k=>todayBy[k]); const tAvg=tVals.reduce((a,b)=>a+b,0)/tVals.length;
  const yVals=Object.values(yestBy).filter(v=>v!=null); const yAvg=yVals.length?yVals.reduce((a,b)=>a+b,0)/yVals.length:null;
  let maxK=tk[0],maxV=todayBy[maxK]; tk.forEach(k=>{ if(todayBy[k]>maxV){maxV=todayBy[k];maxK=k;} });
  const lastK=tk[tk.length-1], lastV=todayBy[lastK];
  const refK=tk.find(k=>k>=lastK-3)??tk[0]; const slope=lastV-todayBy[refK]; const span=Math.max(1,lastK-refK);
  const L=[];
  if(yAvg!=null){
    const diff=tAvg-yAvg, a=Math.abs(diff);
    if(a<0.5)       L.push(['minus','',`${cfg.todayWord}เฉลี่ย <b>${tAvg.toFixed(1)}${ci.unit}</b> — พอๆ กับ${cfg.yestWord}`]);
    else if(diff<0) L.push(['trending-down',ci.lowerCls,`${cfg.todayWord}เฉลี่ย <b>${tAvg.toFixed(1)}${ci.unit}</b> ${ci.lowerWord}${cfg.yestWord} <b>${a.toFixed(1)}${ci.unit}</b>`]);
    else            L.push(['trending-up',ci.higherCls,`${cfg.todayWord}เฉลี่ย <b>${tAvg.toFixed(1)}${ci.unit}</b> ${ci.higherWord}${cfg.yestWord} <b>${a.toFixed(1)}${ci.unit}</b>`]);
  } else {
    L.push([ci.avgIcon,'',`${cfg.todayWord}เฉลี่ย <b>${tAvg.toFixed(1)}${ci.unit}</b> (ยังไม่มีข้อมูล${cfg.yestWord}ให้เทียบ)`]);
  }
  L.push([ci.peakIcon,'',`${ci.peakWord} <b>${maxV.toFixed(1)}${ci.unit}</b> ${ci.xFmt(maxK)}`]);
  if(tk.length>=2 && Math.abs(slope)>=0.4){
    if(slope<0) L.push(['arrow-down-right',ci.lowerCls,`ช่วงท้ายกำลัง<b>${ci.downWord}</b> (${slope.toFixed(1)}${ci.unit} ใน ~${span} ${ci.trendUnit})`]);
    else        L.push(['arrow-up-right',ci.higherCls,`ช่วงท้ายกำลัง<b>${ci.upWord}</b> (+${slope.toFixed(1)}${ci.unit} ใน ~${span} ${ci.trendUnit})`]);
  } else if(tk.length>=2){
    L.push(['minus','',`ค่อนข้าง<b>ทรงตัว</b>`]);
  } else {
    L.push(['minus','',`ข้อมูลยัง<b>มีน้อย</b> รอเก็บเพิ่ม`]);
  }
  L.push(ci.assess(maxV));
  return L.map(([i,c,t])=>`<div class="ci-line ${c}"><i data-lucide="${i}"></i><span>${t}</span></div>`).join('');
}

// factory สร้าง config การ์ด compare (hour=วันนี้/เมื่อวาน, day=เดือนนี้/เดือนก่อน)
function mkCmpCfg(prefix, span, metric, colorKey){
  const isHour=span==='hour', isTemp=metric==='temp';
  const today=isHour?'วันนี้':'เดือนนี้', yest=isHour?'เมื่อวาน':'เดือนก่อน';
  const xFmt=isHour?(k=>`ตอน <b>${pad(k)}:00</b>`):(k=>`วันที่ <b>${k}</b>`);
  const trendUnit=isHour?'ชม.':'วัน';
  const ins=isTemp?{
    unit:'°',lowerWord:'เย็นกว่า',higherWord:'ร้อนกว่า',lowerCls:'ok',higherCls:'warn',
    avgIcon:'thermometer',peakWord:'ร้อนสุด',peakIcon:'flame',xFmt,upWord:'ร้อนขึ้น',downWord:'เย็นลง',trendUnit,
    assess:mx=> mx>=60?['alert-triangle','danger','เคยแตะ<b>ร้อนมาก</b> ควรเช็คระบายความร้อน']:mx>=52?['alert-circle','warn','เคยขึ้นระดับ<b>อุ่น</b> แต่ยังรับได้']:['circle-check','ok','อุณหภูมิอยู่ใน<b>เกณฑ์ปกติ</b>'],
  }:{
    unit:'%',lowerWord:'ต่ำกว่า',higherWord:'สูงกว่า',lowerCls:'ok',higherCls:'warn',
    avgIcon:'activity',peakWord:'ใช้งานสูงสุด',peakIcon:'activity',xFmt,upWord:'สูงขึ้น',downWord:'ลดลง',trendUnit,
    assess:mx=> mx>=90?['alert-triangle','danger','เคยพีคเกือบ<b>เต็ม</b> ระวังงานหนัก']:mx>=60?['alert-circle','warn','เคยขึ้นระดับ<b>ใช้งานสูง</b> แต่ยังโอเค']:['circle-check','ok','การใช้งานอยู่ใน<b>เกณฑ์ปกติ</b>'],
  };
  return {
    canvas:prefix+'Chart', deltaId:prefix+'Delta', statsId:prefix+'Stats', insightId:prefix+'Insight',
    idx:isHour?Array.from({length:24},(_,i)=>i):Array.from({length:31},(_,i)=>i+1),
    labels:isHour?Array.from({length:24},(_,i)=>`${pad(i)}:00`):Array.from({length:31},(_,i)=>String(i+1)),
    unit:isTemp?'°C':'%', axis:isTemp?'°':'%',
    barColor:isTemp?(v=>tempHeat(v)+'cc'):(v=>(v>=80?C.danger:v>=50?C.accent:C[colorKey])+'cc'),
    todayLabel:today, yestLabel:yest, todayWord:today, yestWord:yest, ins,
  };
}

const U_CPU =mkCmpCfg('uCpu','hour','usage','info'),  U_RAM =mkCmpCfg('uRam','hour','usage','purple'),  U_DISK =mkCmpCfg('uDisk','hour','usage','warn');
const MC_TEMP=mkCmpCfg('mcTemp','day','temp'), MC_CPU=mkCmpCfg('mcCpu','day','usage','info'), MC_RAM=mkCmpCfg('mcRam','day','usage','purple'), MC_DISK=mkCmpCfg('mcDisk','day','usage','warn');

const hourMap = (labels,arr)=>{ const m={}; (labels||[]).forEach((l,i)=>{ const h=parseInt(l); if(!isNaN(h)) m[h]=arr?.[i]; }); return m; };

// month helpers
function ymStr(offset){ const d=new Date(); d.setDate(1); d.setMonth(d.getMonth()+offset); return `${d.getFullYear()}-${pad(d.getMonth()+1)}`; }

async function fetchMonthTemp(m){ return MODE==='local' ? localFetchMonthTemp(m) : cloudFetchMonthTemp(m); }
async function localFetchMonthTemp(m){
  const d=await fetch(`/api/monthly?month=${m}`).then(r=>r.json());
  const by={}; (d.labels||[]).forEach((lbl,i)=>{ by[parseInt(lbl)]=d.data[i]; }); return by;
}
async function cloudFetchMonthTemp(m){
  const start=new Date(m+'-01T00:00:00'); const end=new Date(start); end.setMonth(end.getMonth()+1);
  const snap=await db.collection('readings').where('ts','>=',start).where('ts','<',end).orderBy('ts').get();
  const byDay={};
  snap.forEach(doc=>{ const x=doc.data(); if(x.temp_c!=null){ const day=x.ts.toDate().getDate(); (byDay[day]=byDay[day]||[]).push(x.temp_c); } });
  const by={}; Object.keys(byDay).forEach(day=>{ const a=byDay[day]; by[day]=Math.round(a.reduce((p,q)=>p+q,0)/a.length*10)/10; }); return by;
}

async function fetchMonthSys(m){ return MODE==='local' ? localFetchMonthSys(m) : cloudFetchMonthSys(m); }
async function localFetchMonthSys(m){
  const d=await fetch(`/api/system_monthly?month=${m}`).then(r=>r.json());
  const mk=arr=>{ const by={}; (d.labels||[]).forEach((l,i)=>{ by[parseInt(l)]=arr?.[i]; }); return by; };
  return { cpu:mk(d.cpu), ram:mk(d.ram), disk:mk(d.disk) };
}
async function cloudFetchMonthSys(m){
  const start=new Date(m+'-01T00:00:00'); const end=new Date(start); end.setMonth(end.getMonth()+1);
  const snap=await db.collection('readings').where('ts','>=',start).where('ts','<',end).orderBy('ts').get();
  const b={cpu:{},ram:{},disk:{}};
  snap.forEach(doc=>{ const x=doc.data(); const day=x.ts.toDate().getDate();
    if(x.cpu_pct!=null)(b.cpu[day]=b.cpu[day]||[]).push(x.cpu_pct);
    if(x.ram_pct!=null)(b.ram[day]=b.ram[day]||[]).push(x.ram_pct);
    if(x.disk_pct!=null)(b.disk[day]=b.disk[day]||[]).push(x.disk_pct); });
  const avg=o=>{ const r={}; Object.keys(o).forEach(d=>{ const a=o[d]; r[d]=Math.round(a.reduce((p,q)=>p+q,0)/a.length*10)/10; }); return r; };
  return { cpu:avg(b.cpu), ram:avg(b.ram), disk:avg(b.disk) };
}

async function loadUsageCompare(){
  try{
    const [td,yd]=await Promise.all([fetchDate(todayStr()),fetchDate(yesterdayStr())]);
    buildCompareCard(U_CPU,  hourMap(td.labels,td.cpu),  hourMap(yd.labels,yd.cpu));
    buildCompareCard(U_RAM,  hourMap(td.labels,td.ram),  hourMap(yd.labels,yd.ram));
    buildCompareCard(U_DISK, hourMap(td.labels,td.disk), hourMap(yd.labels,yd.disk));
  }catch(e){ console.error('usage compare',e); }
}
async function loadMonthlyCompare(){
  try{
    const m0=ymStr(0), m1=ymStr(-1);
    const [t0,t1,s0,s1]=await Promise.all([fetchMonthTemp(m0),fetchMonthTemp(m1),fetchMonthSys(m0),fetchMonthSys(m1)]);
    buildCompareCard(MC_TEMP, t0, t1);
    buildCompareCard(MC_CPU,  s0.cpu, s1.cpu);
    buildCompareCard(MC_RAM,  s0.ram, s1.ram);
    buildCompareCard(MC_DISK, s0.disk, s1.disk);
  }catch(e){ console.error('month compare',e); }
}

// ─── LOCAL helpers ────────────────────────────────────────────────────────────

async function localFetchDate(date){
  return fetch(`/api/date?date=${date}`).then(r=>r.json());
}
async function localFetchMonthly(){
  const [temp, sys] = await Promise.all([
    fetch('/api/monthly').then(r=>r.json()),
    fetch('/api/system_monthly').then(r=>r.json()),
  ]);
  return {temp, sys};
}

function localToHourMap(labels, data){
  const m = {};
  labels.forEach((lbl,i)=>{ const h=parseInt(lbl); if(!isNaN(h)) m[h]=data[i]; });
  return m;
}

// ─── CLOUD helpers ────────────────────────────────────────────────────────────

const pad2 = n=>String(n).padStart(2,'0');

async function cloudFetchDate(dateStr){
  const d = new Date(dateStr+'T00:00:00');
  const nd = new Date(d); nd.setDate(nd.getDate()+1);
  const snap = await db.collection('readings').where('ts','>=',d).where('ts','<',nd).orderBy('ts').get();
  const rows = snap.docs.map(doc=>{
    const x=doc.data();
    return {h:x.ts.toDate().getHours(), temp:x.temp_c, cpu:x.cpu_pct, ram:x.ram_pct, disk:x.disk_pct};
  });
  const hourly = {};
  for(const r of rows){
    if(!hourly[r.h]) hourly[r.h]={t:[],c:[],r:[],d:[]};
    if(r.temp!=null) hourly[r.h].t.push(r.temp);
    if(r.cpu!=null)  hourly[r.h].c.push(r.cpu);
    if(r.ram!=null)  hourly[r.h].r.push(r.ram);
    if(r.disk!=null) hourly[r.h].d.push(r.disk);
  }
  const avg = a=>a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length*10)/10:null;
  const labels=[],temp=[],cpu=[],ram=[],disk=[];
  for(const h of Object.keys(hourly).map(Number).sort((a,b)=>a-b)){
    labels.push(`${pad2(h)}:00`);
    temp.push(avg(hourly[h].t)); cpu.push(avg(hourly[h].c));
    ram.push(avg(hourly[h].r));  disk.push(avg(hourly[h].d));
  }
  return {date:dateStr, labels, temp, cpu, ram, disk, count:rows.length};
}

async function cloudFetchMonthly(){
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const snap = await db.collection('readings').where('ts','>=',start).orderBy('ts').get();
  const rows = snap.docs.map(doc=>{
    const x=doc.data(), d=x.ts.toDate();
    return {day:d.getDate(), temp:x.temp_c, cpu:x.cpu_pct, ram:x.ram_pct, disk:x.disk_pct};
  });
  const buckets = {};
  for(const r of rows){
    if(!buckets[r.day]) buckets[r.day]={t:[],c:[],r:[],d:[]};
    if(r.temp!=null) buckets[r.day].t.push(r.temp);
    if(r.cpu!=null)  buckets[r.day].c.push(r.cpu);
    if(r.ram!=null)  buckets[r.day].r.push(r.ram);
    if(r.disk!=null) buckets[r.day].d.push(r.disk);
  }
  const avg = a=>a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length*10)/10:null;
  const days=Object.keys(buckets).map(Number).sort((a,b)=>a-b);
  const labels=days.map(String);
  const month=now.toLocaleDateString('th-TH',{month:'long',year:'numeric'});
  const temp=days.map(d=>avg(buckets[d].t)), cpu=days.map(d=>avg(buckets[d].c));
  const ram=days.map(d=>avg(buckets[d].r));
  return {temp:{labels,data:temp,month}, sys:{labels,cpu,ram,disk:days.map(d=>avg(buckets[d].d)),month}};
}

// ─── data fetcher (auto-select LOCAL / CLOUD) ─────────────────────────────────

async function fetchDate(date){
  return MODE==='local' ? localFetchDate(date) : cloudFetchDate(date);
}
async function fetchMonthly(){
  return MODE==='local' ? localFetchMonthly() : cloudFetchMonthly();
}

// ─── load compare (top card) ─────────────────────────────────────────────────

async function loadCompare(){
  try {
    const [td, yd] = await Promise.all([fetchDate(todayStr()), fetchDate(yesterdayStr())]);
    const todayMap={}, yestMap={};
    td.labels.forEach((lbl,i)=>{ const h=parseInt(lbl); if(!isNaN(h)) todayMap[h]=td.temp[i]; });
    yd.labels.forEach((lbl,i)=>{ const h=parseInt(lbl); if(!isNaN(h)) yestMap[h]=yd.temp[i]; });
    makeCompareChart(todayMap, yestMap);
  } catch(e){ console.error('compare error',e); }
}

// การ์ด 24 ชม. บน dashboard — สลับ metric ได้ (ใช้ระบบ History เดิม)
let dash24Metric = 'temp';
const D24 = {
  temp:{ name:'อุณหภูมิ', color:()=>C.accent, unit:'°C' },
  cpu: { name:'CPU',     color:()=>C.info,   unit:'%' },
  ram: { name:'RAM',     color:()=>C.purple, unit:'%' },
  disk:{ name:'Disk',    color:()=>C.warn,   unit:'%' },
};
function setDash24(m){
  dash24Metric=m;
  document.querySelectorAll('#dash24Tabs .d24-tab').forEach(b=>b.classList.toggle('active', b.dataset.m===m));
  loadDash24();
}
async function loadDash24(){
  try{
    const el=document.getElementById('dash24Chart'); if(!el) return;
    const d=await fetchHistory('24h');
    const cfg=D24[dash24Metric]||D24.temp, arr=d[dash24Metric];
    const t=document.getElementById('dash24Title'); if(t) t.textContent=cfg.name;
    const sum=document.getElementById('dash24Sum');
    if(!d.labels||!d.labels.length||!arr){ destroyChart('dash24Chart'); if(sum) sum.innerHTML=''; return; }
    makeHistChart('dash24Chart', d.labels, arr, cfg.color(), cfg.unit);
    if(sum) sum.innerHTML = summaryHtml(arr, cfg.unit);
  }catch(e){ console.error('dash24 error',e); }
}

// Health Score 0–100 = คะแนนจากค่าสด (เย็น/ว่าง = สูง) − หักคะแนนเมื่อเจอปัญหาจริง
// 29 พ.ย. 2569: อุณหภูมิใช้เกณฑ์ Pi 5 (50°→100, 80°→0 · firmware ลดสปีดเองที่ 80°C — เดิม 40/70 ของ Pi 4)
// + หัก: ไฟตก/ลดสปีด (throttle), SSD error/ดับกะทันหัน, SSD/PCIe หลุด, service ล่ม (d.health จาก server)
function healthScore(d){
  if(!d || d.temp==null) return null;
  const sTemp = Math.max(0, Math.min(100, (80-d.temp)/(80-50)*100));  // 50°→100, 80°→0
  const sCpu  = Math.max(0, 100-(d.cpu||0));
  const sRam  = Math.max(0, 100-(d.ram||0));
  const sDisk = Math.max(0, 100-(d.disk||0));
  let score = 0.30*sTemp + 0.20*sCpu + 0.20*sRam + 0.30*sDisk;
  const why = [];                                   // เหตุผลที่โดนหัก (โชว์ข้างคะแนน)
  const pen = (pts, txt)=>{ score -= pts; why.push(txt); };
  const t = d.throttle;
  if(t && t.now && Object.values(t.now).some(Boolean)) pen(30, 'ไฟตก/ลดสปีดอยู่');
  else if(t && t.past && Object.values(t.past).some(Boolean)) pen(15, 'เคยไฟตก/ลดสปีด');
  const h = d.health || {};
  if((h.ssd_media_errors||0) > 0 || (h.ssd_crit_warn && h.ssd_crit_warn!=='0x00')) pen(30, 'SSD error');
  if((h.ssd_unsafe_since||0) > 0) pen(Math.min(20, 10*h.ssd_unsafe_since), 'เคยดับกะทันหัน');
  if((h.disk_errors_boot||0) > 0) pen(20, 'SSD/PCIe หลุด');
  if(h.services_down && h.services_down.length) pen(Math.min(30, 15*h.services_down.length), 'service ล่ม: '+h.services_down.join(', '));
  return { score: Math.max(0, Math.round(score)), why };
}

// ─── alerts + event log ─────────────────────────────────────────────────────────
const ALERTS = { cfg:null };
const AL_METRICS = ['temp','cpu','ram','disk'];
const AL_NAMES = { temp:'อุณหภูมิ', cpu:'CPU', ram:'RAM', disk:'Disk' };
const AL_UNITS = { temp:'°C', cpu:'%', ram:'%', disk:'%' };
const AL_INPUT = { temp:'alTemp', cpu:'alCpu', ram:'alRam', disk:'alDisk' };

async function loadAlertCfg(){
  try{
    if(MODE==='local'){ ALERTS.cfg = (await fetch('/api/alert_config').then(r=>r.json())).config; }
    else if(db){ const d=await db.collection('settings').doc('alerts').get(); ALERTS.cfg = d.exists?d.data():null; }
  }catch(e){}
  if(!ALERTS.cfg) ALERTS.cfg = { enabled:true, telegram:true, temp:70, cpu:90, ram:90, disk:90 };
  updateBell();
}
function initAlerts(){ loadAlertCfg(); }

// alert ที่กำลัง active = ค่าสด ≥ เกณฑ์ (คำนวณ client-side → ใช้ได้ทั้ง LAN/Cloud)
function activeAlerts(){
  const c=ALERTS.cfg, d=window.lastData;
  if(!c || c.enabled===false || !d) return [];
  const out=[];
  AL_METRICS.forEach(m=>{
    const v = m==='temp'?d.temp : m==='cpu'?d.cpu : m==='ram'?d.ram : d.disk;
    if(v!=null && c[m]!=null && v>=c[m]) out.push({metric:m, value:v, thr:c[m]});
  });
  const t=d.throttle;                       // throttle/undervoltage = สถานะ boolean (ไม่มี threshold)
  if(t && t.now){
    const tb=[]; if(t.now.undervoltage)tb.push('ไฟไม่พอ'); if(t.now.throttled||t.now.freq_capped)tb.push('ลดสปีด'); if(t.now.soft_temp)tb.push('ร้อนเกิน');
    if(tb.length) out.push({metric:'throttle', value:tb.join(', '), thr:null});
  }
  return out;
}
function updateBell(){
  const act=activeAlerts();
  const badge=document.getElementById('bellBadge');
  if(badge){ if(act.length){ badge.textContent=act.length; badge.style.display=''; } else badge.style.display='none'; }
  document.getElementById('alertBtn')?.classList.toggle('has-alert', act.length>0);
  if(document.getElementById('alertsModal')?.classList.contains('open')) renderActive();
}
function renderActive(){
  const el=document.getElementById('alActive'); if(!el) return;
  if(ALERTS.cfg && ALERTS.cfg.enabled===false){ el.innerHTML='<span class="al-ok" style="color:var(--dim)">⏸ ระบบแจ้งเตือนปิดอยู่</span>'; return; }
  const act=activeAlerts();
  if(!act.length){ el.innerHTML='<span class="al-ok"><i data-lucide="check-circle"></i> ทุกอย่างปกติ</span>'; if(window.lucide)lucide.createIcons(); return; }
  el.innerHTML=act.map(a=> a.metric==='throttle'
    ? `<span class="al-chip" style="border-color:var(--danger);color:var(--danger)">⚡ ${a.value}</span>`
    : `<span class="al-chip">${AL_NAMES[a.metric]} ${a.value.toFixed(1)}${AL_UNITS[a.metric]} ≥ ${a.thr}${AL_UNITS[a.metric]}</span>`
  ).join('');
}

function openAlerts(){
  document.getElementById('alertsModal').classList.add('open');
  loadAlertCfg().then(()=>{ renderAlertCfg(); renderActive(); });
  loadEvents();
}
function closeAlerts(){ document.getElementById('alertsModal').classList.remove('open'); }

function renderAlertCfg(){
  const c=ALERTS.cfg||{}, isLocal=MODE==='local';
  AL_METRICS.forEach(m=>{ const inp=document.getElementById(AL_INPUT[m]); if(inp){ inp.value=c[m]??''; inp.disabled=!isLocal; } });
  document.querySelectorAll('#alEnabled button').forEach(b=>{ b.classList.toggle('on',(b.dataset.v==='on')===(c.enabled!==false)); b.disabled=!isLocal; });
  document.querySelectorAll('#alTelegram button').forEach(b=>{ b.classList.toggle('on',(b.dataset.v==='on')===(c.telegram!==false)); b.disabled=!isLocal; });
  const hint=document.getElementById('alLanHint'); if(hint) hint.textContent = isLocal?'':'(แก้ไขได้เฉพาะใน LAN)';
  const btn=document.getElementById('alSaveBtn'); if(btn) btn.style.display = isLocal?'':'none';
}
function alSetToggle(key,val){ if(MODE!=='local') return; if(!ALERTS.cfg) ALERTS.cfg={}; ALERTS.cfg[key]=val; renderAlertCfg(); renderActive(); }

async function alSaveConfig(){
  if(MODE!=='local'){ toast('แก้ไขเกณฑ์ได้เฉพาะตอนเปิดใน LAN','info'); return; }
  const c=Object.assign({}, ALERTS.cfg||{});
  AL_METRICS.forEach(m=>{ const inp=document.getElementById(AL_INPUT[m]); if(inp&&inp.value!=='') c[m]=parseFloat(inp.value); });
  try{
    const r=await fetch('/api/alert_config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(c)}).then(r=>r.json());
    if(r.config) ALERTS.cfg=r.config;
    const n=document.getElementById('alSaveNote'); if(n){ n.textContent='บันทึกแล้ว ✓'; setTimeout(()=>{n.textContent='';},2000); }
    updateBell(); renderActive(); loadEvents();
  }catch(e){ toast('บันทึกไม่สำเร็จ','error'); }
}

function fmtEvTs(d){ return `${pad2(d.getDate())}/${pad2(d.getMonth()+1)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
async function loadEvents(){
  const el=document.getElementById('alEvents'); if(!el) return;
  try{
    let evs=[];
    if(MODE==='local'){ evs=(await fetch('/api/events?limit=60').then(r=>r.json())).events||[]; }
    else if(db){
      const snap=await db.collection('events').orderBy('ts','desc').limit(60).get();
      evs=snap.docs.map(d=>{ const x=d.data(); return {ts:(x.ts&&x.ts.toDate)?fmtEvTs(x.ts.toDate()):x.ts, type:x.type, metric:x.metric, value:x.value, severity:x.severity, message:x.message}; });
    }
    renderEvents(evs);
  }catch(e){ el.innerHTML='<div class="proc-empty">โหลด event ไม่สำเร็จ</div>'; }
}
function renderEvents(evs){
  const el=document.getElementById('alEvents'); if(!el) return;
  if(!evs.length){ el.innerHTML='<div class="proc-empty">ยังไม่มี event</div>'; return; }
  const ICON={alert:'alert-triangle',recovery:'check-circle',info:'info',config:'sliders-horizontal',system:'power'};
  el.innerHTML=evs.map(e=>{
    const sev=e.severity||'info';
    const ts=(typeof e.ts==='string')?e.ts.slice(5,16):(e.ts||'');
    return `<div class="ev-row ev-${sev}"><i data-lucide="${ICON[e.type]||'circle'}"></i><span class="ev-msg">${e.message||e.type}</span><span class="ev-ts">${ts}</span></div>`;
  }).join('');
  if(window.lucide) lucide.createIcons();
}

// ─── load date panel ──────────────────────────────────────────────────────────

async function loadDatePanel(type){
  const dateInput = document.getElementById(type==='temp'?'tempDate':'sysDate');
  const date = dateInput.value || todayStr();
  dateInput.value = date;

  const isToday = date===todayStr(), isYest=date===yesterdayStr();
  ['today','yest'].forEach(k=>{
    const el=document.getElementById(`tq-${k}-${type}`);
    if(el) el.classList.remove('active');
  });
  if(isToday) document.getElementById(`tq-today-${type}`)?.classList.add('active');
  else if(isYest) document.getElementById(`tq-yest-${type}`)?.classList.add('active');

  const labelEl = document.getElementById(type==='temp'?'tempDateLabel':'sysDateLabel');
  if(labelEl) labelEl.textContent = isToday?'วันนี้':isYest?'เมื่อวาน':fmtDateTH(date);

  try {
    const d = await fetchDate(date);
    const count = d.count || 0;
    const countEl = document.getElementById(type==='temp'?'tempCount':'sysCount');
    if(countEl) countEl.textContent = count>0?`${count} records`:'';

    if(type==='temp'){
      const noData = document.getElementById('tempNoData');
      const canvas = document.getElementById('tempChart');
      if(!d.labels||!d.labels.length){
        noData.style.display='flex'; canvas.style.display='none';
        document.getElementById('tempSum').innerHTML=''; return;
      }
      noData.style.display='none'; canvas.style.display='block';
      makeBarChart('tempChart', d.labels, d.temp, tempHeat, '°C', 5);
      document.getElementById('tempSum').innerHTML = summaryHtml(d.temp,'°C');
    } else {
      const noData = document.getElementById('sysNoData');
      const canvas = document.getElementById('cpuChart');
      if(!d.labels||!d.labels.length){
        noData.style.display='flex'; canvas.style.display='none';
        ['cpuSum','ramSum','diskSum'].forEach(id=>document.getElementById(id).innerHTML='');
        return;
      }
      noData.style.display='none'; canvas.style.display='block';
      makeBarChart('cpuChart', d.labels, d.cpu, v=>sysColor(v)||C.info, '%');
      makeBarChart('ramChart', d.labels, d.ram, v=>sysColor(v)||C.purple, '%');
      makeBarChart('diskChart',d.labels, d.disk,v=>sysColor(v)||C.warn, '%');
      document.getElementById('cpuSum').innerHTML  = summaryHtml(d.cpu,'%');
      document.getElementById('ramSum').innerHTML  = summaryHtml(d.ram,'%');
      document.getElementById('diskSum').innerHTML = summaryHtml(d.disk,'%');
    }
  } catch(e){ console.error('loadDatePanel error',e); }
}

function quickDate(type, which){
  const inputId = type==='temp'?'tempDate':'sysDate';
  document.getElementById(inputId).value = which==='today'?todayStr():yesterdayStr();
  loadDatePanel(type);
}

// ─── load monthly ─────────────────────────────────────────────────────────────

async function loadMonthly(){
  try {
    const {temp, sys} = await fetchMonthly();
    if(temp.month) document.getElementById('mTempTitle').textContent=temp.month;
    makeBarChart('mTempChart', temp.labels, temp.data, tempHeat, '°C', 3);
    makeBarChart('mCpuChart',  sys.labels,  sys.cpu,   v=>sysColor(v)||C.info, '%');
    makeBarChart('mRamChart',  sys.labels,  sys.ram,   v=>sysColor(v)||C.purple, '%');
    makeBarChart('mDiskChart', sys.labels,  sys.disk,  v=>sysColor(v)||C.warn, '%');
    document.getElementById('mTempSum').innerHTML = summaryHtml(temp.data,'°C');
    document.getElementById('mCpuSum').innerHTML  = summaryHtml(sys.cpu,'%');
    document.getElementById('mRamSum').innerHTML  = summaryHtml(sys.ram,'%');
    document.getElementById('mDiskSum').innerHTML = summaryHtml(sys.disk,'%');
  } catch(e){ console.error('monthly error',e); }
}

// ─── history (24h / 7d / 30d) ──────────────────────────────────────────────────

let histRange = '24h';
const HIST_LABELS = { '24h':'24 ชม.', '7d':'7 วัน', '30d':'30 วัน' };

async function fetchHistory(range){
  return MODE==='local' ? localFetchHistory(range) : cloudFetchHistory(range);
}
async function localFetchHistory(range){
  return fetch(`/api/history_range?range=${range}`).then(r=>r.json());
}
async function cloudFetchHistory(range){
  const now = Date.now();
  const spanMs   = { '24h':24*3600e3, '7d':7*864e5, '30d':30*864e5 }[range] || 24*3600e3;
  const bucketMs = range==='24h' ? 3600e3 : range==='7d' ? 3*3600e3 : 864e5;
  const dayMode  = range==='30d';
  const start = new Date(now - spanMs);
  const snap  = await db.collection('readings').where('ts','>=',start).orderBy('ts').get();
  const buckets = {};
  snap.forEach(doc=>{
    const x=doc.data(), dt=x.ts.toDate();
    let key, ord;
    if(dayMode){ key=`${dt.getFullYear()}-${pad2(dt.getMonth()+1)}-${pad2(dt.getDate())}`;
                 ord=new Date(dt.getFullYear(),dt.getMonth(),dt.getDate()).getTime(); }
    else { key=Math.floor(dt.getTime()/bucketMs)*bucketMs; ord=key; }
    const b = buckets[key] || (buckets[key]={t:[],c:[],r:[],d:[],ord});
    if(x.temp_c!=null) b.t.push(x.temp_c);
    if(x.cpu_pct!=null) b.c.push(x.cpu_pct);
    if(x.ram_pct!=null) b.r.push(x.ram_pct);
    if(x.disk_pct!=null) b.d.push(x.disk_pct);
  });
  const keys = Object.keys(buckets).sort((a,b)=>buckets[a].ord-buckets[b].ord);
  const avg = a=>a.length?Math.round(a.reduce((p,q)=>p+q,0)/a.length*10)/10:null;
  const lbl = k=>{
    const d=new Date(buckets[k].ord);
    if(dayMode) return `${d.getDate()}/${d.getMonth()+1}`;
    if(range==='24h') return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    return `${d.getDate()}/${d.getMonth()+1} ${pad2(d.getHours())}:00`;
  };
  return { range, labels:keys.map(lbl),
           temp:keys.map(k=>avg(buckets[k].t)), cpu:keys.map(k=>avg(buckets[k].c)),
           ram:keys.map(k=>avg(buckets[k].r)), disk:keys.map(k=>avg(buckets[k].d)), count:snap.size };
}

// line chart สำหรับ history (จุดเยอะ — ปิด datalabels, เน้นเส้น + พื้นไล่สี)
function makeHistChart(id, labels, data, color, unit){
  destroyChart(id);
  const el=document.getElementById(id); if(!el) return;
  const vals=(data||[]).filter(v=>v!=null);
  if(!vals.length) return;
  const ny=niceY(Math.min(...vals), Math.max(...vals), unit==='°C'?5:8);
  const ctx=el.getContext('2d');
  const grad=ctx.createLinearGradient(0,0,0,el.clientHeight||220);
  grad.addColorStop(0,color+'55'); grad.addColorStop(1,color+'08');
  charts[id]=new Chart(el,{
    type:'line',
    data:{labels,datasets:[{
      data, borderColor:color, backgroundColor:grad, fill:true,
      borderWidth:2, tension:0.35, pointRadius:0, pointHoverRadius:4,
      pointHoverBackgroundColor:color, spanGaps:true }]},
    options:{
      responsive:true, maintainAspectRatio:false,
      interaction:{mode:'index',intersect:false},
      plugins:{
        legend:{display:false},
        tooltip:{callbacks:{label:ctx=>` ${ctx.parsed.y==null?'-':ctx.parsed.y.toFixed(1)}${unit}`},
          backgroundColor:'rgba(12,20,36,.95)',borderColor:'rgba(29,47,80,.8)',borderWidth:1,
          titleColor:C.dim,bodyColor:C.text,padding:10},
        datalabels:{display:false},
      },
      scales:{
        x:{ticks:{color:C.dim,font:{size:11,family:'Inter'},maxRotation:0,autoSkip:true,maxTicksLimit:8},
           grid:{display:false}},
        y:{min:ny.min,max:ny.max,
           ticks:{color:C.dim,font:{size:12,family:'Inter'},stepSize:ny.step,callback:v=>Math.round(v)+unit},
           grid:{color:C.grid}},
      },
    },
  });
}

async function loadHistory(range){
  histRange=range;
  ['24h','7d','30d'].forEach(r=>document.getElementById('hq-'+r)?.classList.toggle('active', r===range));
  const lblEl=document.getElementById('histRangeLabel'); if(lblEl) lblEl.textContent=HIST_LABELS[range];
  try{
    const d=await fetchHistory(range);
    document.getElementById('histCount').textContent = d.count ? `${d.count} records` : '';
    const noData=document.getElementById('histNoData'), canvas=document.getElementById('histTempChart');
    if(!d.labels||!d.labels.length){
      noData.style.display='flex'; canvas.style.display='none';
      ['histTempSum','histCpuSum','histRamSum','histDiskSum'].forEach(id=>{const e=document.getElementById(id); if(e) e.innerHTML='';});
      destroyChart('histCpuChart'); destroyChart('histRamChart'); destroyChart('histDiskChart');
      return;
    }
    noData.style.display='none'; canvas.style.display='block';
    makeHistChart('histTempChart', d.labels, d.temp, C.accent, '°C');
    makeHistChart('histCpuChart',  d.labels, d.cpu,  C.info,   '%');
    makeHistChart('histRamChart',  d.labels, d.ram,  C.purple, '%');
    makeHistChart('histDiskChart', d.labels, d.disk, C.warn,   '%');
    document.getElementById('histTempSum').innerHTML = summaryHtml(d.temp,'°C');
    document.getElementById('histCpuSum').innerHTML  = summaryHtml(d.cpu,'%');
    document.getElementById('histRamSum').innerHTML  = summaryHtml(d.ram,'%');
    document.getElementById('histDiskSum').innerHTML = summaryHtml(d.disk,'%');
  }catch(e){ console.error('history error',e); }
}
function setupHistory(){ loadHistory(histRange); }

// ─── device tab (network / OS / processes) ─────────────────────────────────────

function setText(id,v){ const el=document.getElementById(id); if(el) el.textContent=v; }
// "Raspberry Pi 4 Model B Rev 1.2" → "Pi 4 Model B"
function shortModel(m){ return (m||'').replace(/^Raspberry\s+/i,'').replace(/\s+Rev.*$/i,'').trim() || m; }
// ความเร็วเน็ตแสดงเป็น Mbps (หน่วยเดียวกับแพ็กเกจเน็ต/speedtest) — server ส่งมาเป็น KiB/s (bytes/1024)
// 27→29 พ.ย. 2026 user ขอ: เดิม KB/s · MB/s อ่านแล้วต้องคูณ 8 ในหัว
function fmtSpeed(kbps){
  const m = (kbps||0) * 1024 * 8 / 1e6;
  if(m >= 100) return m.toFixed(0)+' Mbps';
  if(m >= 1)   return m.toFixed(1)+' Mbps';
  if(m >= 0.01) return m.toFixed(2)+' Mbps';
  return '0 Mbps';
}

async function loadDevice(){
  if(MODE==='local'){
    try { renderDeviceLocal(await fetch('/api/sysinfo').then(r=>r.json())); }
    catch(e){ console.error('sysinfo error',e); }
  } else {
    renderDeviceCloud();
  }
}

function renderDeviceLocal(d){
  const o=d.os, n=d.net;
  setText('dModel',o.model); setText('dOS',o.os); setText('dKernel',o.kernel);
  setText('dHost',o.hostname); setText('dPy',o.python);
  setText('dUptime', uptimeFmt(o.boot_time));
  const net=document.getElementById('dNet');
  if(n.internet){ net.className='ir-val online';  net.innerHTML='<span class="live-dot"></span>ONLINE'; }
  else          { net.className='ir-val offline'; net.innerHTML='<span class="live-dot off"></span>OFFLINE'; }
  setText('dIP', n.ip||'--');
  document.getElementById('dIfaces').innerHTML = n.interfaces.map(i=>
    `<div class="info-row"><span class="ir-label">${i.name} ${i.up?'🟢':'⚪'}</span><span class="ir-val">${i.ip||'—'}</span></div>`
  ).join('');
  setText('dDown','↓ '+fmtSpeed(n.down_kbps));
  setText('dUp','↑ '+fmtSpeed(n.up_kbps));
  setText('dTotal',`↓ ${n.total_recv_mb} MB · ↑ ${n.total_sent_mb} MB`);
  renderProcs(d.procs);
  setText('dProcNote', (d.procs?.length||0)+' procs · live');
  renderPartitions(d.disks);
}

function renderPartitions(disks){
  const el=document.getElementById('dskList'); if(!el) return;
  const note=document.getElementById('dskNote');
  if(!disks||!disks.length){ el.innerHTML='<div class="proc-empty">ไม่มีข้อมูล</div>'; if(note)note.textContent=''; return; }
  if(note) note.textContent=disks.length+' partitions';
  el.innerHTML=disks.map(p=>{
    const col=p.pct>=90?C.danger:p.pct>=75?C.warn:C.ok;
    return `<div class="dsk-item"><div class="dsk-top">`
      +`<span><span class="dsk-mount">${p.mount}</span> <span class="dsk-dev">${p.device} · ${p.fstype}</span></span>`
      +`<span class="dsk-stat">${p.used_gb}/${p.total_gb} GB · ว่าง ${p.free_gb} GB · <b style="color:${col}">${p.pct}%</b></span>`
      +`</div><div class="dsk-bar"><div class="dsk-fill" style="width:${Math.min(100,p.pct)}%;background:${col}"></div></div></div>`;
  }).join('');
}

function renderProcs(procs){
  const body=document.getElementById('dProcBody');
  if(!procs||!procs.length){ body.innerHTML='<tr><td colspan="4" class="proc-empty">ไม่มีข้อมูล</td></tr>'; return; }
  body.innerHTML = procs.map(p=>{
    const cls = p.cpu>=50?'cpu-hi':p.cpu>=15?'cpu-mid':'';
    return `<tr><td class="pid">${p.pid}</td><td>${p.name}</td><td class="num ${cls}">${p.cpu.toFixed(1)}</td><td class="num">${p.mem.toFixed(1)}</td></tr>`;
  }).join('');
}

function renderDeviceCloud(){
  const x = cloudStatus || {};
  setText('dModel',x.model||'--'); setText('dOS',x.os||'--'); setText('dKernel',x.kernel||'--');
  setText('dHost',x.hostname||'--'); setText('dPy','—');
  setText('dUptime', x.uptime?uptimeFmt(x.uptime):'--');
  const net=document.getElementById('dNet'); net.textContent='—'; net.className='ir-val';
  setText('dIP', x.ip||'--');
  document.getElementById('dIfaces').innerHTML='';
  setText('dDown','—'); setText('dUp','—'); setText('dTotal','—');
  document.getElementById('dProcBody').innerHTML='<tr><td colspan="4" class="proc-empty">⚠ ดู process / speed สดได้เฉพาะตอนเปิดใน LAN</td></tr>';
  setText('dProcNote','LAN only');
  const dsk=document.getElementById('dskList'); if(dsk) dsk.innerHTML='<div class="proc-empty">⚠ ดู partition ได้เฉพาะตอนเปิดใน LAN</div>';
  setText('dskNote','LAN only');
  const lb=document.getElementById('logBox'); if(lb) lb.textContent='⚠ ดู log ได้เฉพาะตอนเปิดใน LAN';
}

// ─── blackbox: เฝ้าไฟ / ดิสก์ / NVMe ───────────────────────────────────────────
// LOCAL : /api/blackbox — ค่าสดจาก process ที่รันอยู่
// CLOUD : status/heartbeat ที่ heartbeat_loop ดันขึ้นทุกนาที
// doc นั้นคือกล่องดำที่รอดตอนเครื่องแฮงก์ เพราะ SQLite ในเครื่องตายไปพร้อมดิสก์

const BB_STALE_SEC = 180;   // heartbeat เต้นทุก 60s — เงียบเกิน 3 นาที = ตายแล้ว

async function loadBlackbox(){
  try{
    if(MODE==='local'){
      const d = await fetch('/api/blackbox').then(r=>r.json());
      // เทียบ ts กับ server_ts ของ Pi เอง — ทั้งคู่เป็นเวลาท้องถิ่นเครื่องเดียวกัน
      // timezone จึงหักล้างกันหมด ไม่ต้องพึ่งนาฬิกา/โซนเวลาของเบราว์เซอร์
      d.age_sec = bbDiffSec(d.latest && d.latest.ts, d.server_ts);
      renderBlackbox(d);
    }else{
      const s = await db.collection('status').doc('heartbeat').get();
      if(!s.exists){ bbEmpty('no heartbeat data'); return; }
      const v = s.data();
      // cloud ใช้ updated_at ที่เป็น server timestamp ของ Firestore (UTC จริง) เทียบตรง ๆ ได้
      const upd = v.updated_at && v.updated_at.toDate ? v.updated_at.toDate() : null;
      renderBlackbox({ latest:v, recent:v.recent||[], smart:v.smart||{}, watchdog:null,
                       age_sec: upd ? Math.max(0, Math.round((Date.now()-upd.getTime())/1000)) : null });
    }
  }catch(e){ console.error('blackbox error',e); bbEmpty('load failed'); }
}

// ต่างกันกี่วินาที ระหว่างเวลา 2 ค่าที่มาจากเครื่องเดียวกัน (รูปแบบ "YYYY-MM-DD HH:MM:SS")
function bbDiffSec(then, now){
  if(!then || !now) return null;
  const a=Date.parse(String(then).replace(' ','T')), b=Date.parse(String(now).replace(' ','T'));
  return (isNaN(a)||isNaN(b)) ? null : Math.max(0, Math.round((b-a)/1000));
}

function bbEmpty(msg){
  setText('bbNote', msg);
  ['bbBeat','bbPower','bbDisk','bbGuard'].forEach(id=>{
    const el=document.getElementById(id); if(el){ el.className='bb-val bb-idle'; el.textContent='—'; }
  });
  ['bbBeatSub','bbPowerSub','bbDiskSub','bbGuardSub'].forEach(id=>setText(id,'—'));
  const sp=document.getElementById('bbSpark'); if(sp) sp.innerHTML='';
  const nv=document.getElementById('bbNvme'); if(nv) nv.innerHTML='';
}

function bbAgeSec(ts){
  if(!ts) return null;
  const t=Date.parse(String(ts).replace(' ','T'));   // เวลาท้องถิ่นของ Pi ไม่มี tz
  return isNaN(t) ? null : Math.max(0, Math.round((Date.now()-t)/1000));
}
function bbAgo(sec){
  if(sec<60) return sec+'s ago';
  const m=Math.floor(sec/60);
  return m<60 ? m+'m ago' : Math.floor(m/60)+'h ago';
}
function bbSet(id, text, cls){
  const el=document.getElementById(id); if(!el) return;
  el.className='bb-val'+(cls?' '+cls:'');
  el.innerHTML=text;
}

function renderBlackbox(d){
  const s=d.latest||{}, rec=d.recent||[], sm=d.smart||{}, wd=d.watchdog;

  // 1) กล่องดำยังหายใจอยู่ไหม
  const age = (d.age_sec!==undefined && d.age_sec!==null) ? d.age_sec : bbAgeSec(s.ts);
  const dead = (age===null||age>BB_STALE_SEC);
  bbSet('bbBeat', `<span class="live-dot${dead?' off':''}"></span><span class="t">${dead?'STALE':'LIVE'}</span>`,
        dead?'bb-bad':'bb-ok');
  setText('bbBeatSub', age===null ? 'no timestamp'
                                  : `updated ${bbAgo(age)} · every ${d.interval||60}s`);

  // 2) ไฟเลี้ยง — ตัวที่สงสัยว่าทำให้เครื่องแฮงก์
  const raw=s.throttle_raw;
  const now_bad=s.uv_now||s.thr_now||s.cap_now, ever_bad=s.uv_boot||s.thr_boot;
  let pTxt='—', pCls='bb-idle';
  if(raw!==undefined&&raw!==null){
    if(now_bad){ pTxt='UNDERVOLT'; pCls='bb-bad'; }
    else if(ever_bad){ pTxt='RECOVERED'; pCls='bb-warn'; }
    else { pTxt='NORMAL'; pCls='bb-ok'; }
  }
  bbSet('bbPower', `<span class="t">${pTxt}</span>`, pCls);
  setText('bbPowerSub', [
    s.volts_core!=null ? s.volts_core+' V' : null,
    s.clock_mhz!=null  ? s.clock_mhz+' MHz' : null,
    raw!=null ? '0x'+Number(raw).toString(16) : null
  ].filter(Boolean).join(' · ') || '—');

  // 3) ดิสก์ตอบสนอง — latency ที่ไต่ขึ้นคือกล่อง USB/NVMe กำลังจะหลุด
  const ms=rec.map(r=>r.disk_ms).filter(v=>typeof v==='number');
  const cur=(typeof s.disk_ms==='number')?s.disk_ms:null;
  bbSet('bbDisk', `<span class="t">${cur==null?'—':cur.toFixed(2)+' ms'}</span>`,
        cur==null?'bb-idle': cur>500?'bb-bad' : cur>100?'bb-warn':'bb-ok');
  setText('bbDiskSub', ms.length
    ? `min ${Math.min(...ms).toFixed(2)} · avg ${(ms.reduce((a,b)=>a+b,0)/ms.length).toFixed(2)} · max ${Math.max(...ms).toFixed(2)} ms`
    : '—');

  // 4) watchdog — เกราะที่ทำให้เครื่องรีบูตเองเวลาค้าง (อ่านได้เฉพาะ LAN)
  if(!wd){
    bbSet('bbGuard','<span class="t">LAN ONLY</span>','bb-idle');
    setText('bbGuardSub','watchdog state is available on LAN only');
  }else{
    const armed = (wd.armed===true && wd.daemon==='active');
    bbSet('bbGuard', `<span class="t">${armed?'ARMED':'DISARMED'}</span>`, armed?'bb-ok':'bb-bad');
    setText('bbGuardSub', armed ? `auto-resets in ${wd.timeout||'?'}s if it hangs`
                                : `daemon=${wd.daemon||'?'} · device=${wd.armed?'active':'inactive'}`);
  }

  bbSpark(rec);
  bbNvme(sm);
  setText('bbNote', dead ? 'heartbeat stopped'
                         : (rec.length ? rec.length+' samples' : 'collecting…'));
  if(window.lucide) lucide.createIcons();
}

function bbSpark(rec){
  const el=document.getElementById('bbSpark'), lbl=document.getElementById('bbSparkRange');
  if(!el) return;
  const pts=rec.map(r=>r.disk_ms).filter(v=>typeof v==='number');
  if(pts.length<2){ el.innerHTML=''; if(lbl) lbl.textContent='not enough data'; return; }
  const W=300,H=40, max=Math.max(...pts), min=Math.min(...pts), span=(max-min)||1;
  const X=i=>i*(W/(pts.length-1)), Y=v=>H-2-((v-min)/span)*(H-6);
  const line=pts.map((v,i)=>`${i?'L':'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const col = max>500?'var(--danger)' : max>100?'var(--warn)' : 'var(--ok)';
  el.innerHTML =
    `<path d="${line} L${W},${H} L0,${H} Z" fill="${col}" opacity=".13"/>`+
    `<path d="${line}" fill="none" stroke="${col}" stroke-width="1.6" vector-effect="non-scaling-stroke" `+
    `stroke-linejoin="round" stroke-linecap="round"/>`;
  if(lbl) lbl.textContent=`${min.toFixed(2)}–${max.toFixed(2)} ms · ${pts.length} pts`;
}

function bbNvme(sm){
  const el=document.getElementById('bbNvme'); if(!el) return;
  if(!sm || !Object.keys(sm).length){ el.innerHTML=''; return; }
  const chip=(l,v,c)=>`<span class="bb-chip${c?' '+c:''}">${l} <b>${v}</b></span>`;
  const t=sm.nvme_temp_c, used=sm.nvme_used_pct, spare=sm.nvme_spare_pct;
  const err=Number(sm.nvme_media_errors||0), crit=sm.nvme_crit_warn||'0x00';
  const out=[];
  if(t!=null)     out.push(chip('NVMe', t+'°C', t>=70?'bad':t>=60?'warn':''));
  if(used!=null)  out.push(chip('wear', used+'%', used>=80?'warn':''));
  if(spare!=null) out.push(chip('spare', spare+'%', spare<=20?'warn':''));
  out.push(chip('media err', err, err>0?'bad':''));
  out.push(chip('crit', crit, (crit&&crit!=='0x00')?'bad':''));
  if(sm.nvme_unsafe_since!=null){
    // ตัวนับใน SSD รีเซ็ตไม่ได้ — แสดงจำนวนตั้งแต่วันเริ่มนับ (baseline) + ค่าสะสมจริงตัวเล็ก
    const bd=(sm.smart_baseline_date||'').split('-'), since=bd.length===3?` ตั้งแต่ ${+bd[2]}/${+bd[1]}`:'';
    out.push(`<span class="bb-chip${sm.nvme_unsafe_since>0?' warn':''}" title="SSD นับสะสม ${sm.nvme_unsafe_shutdowns} ครั้ง">`+
             `unsafe${since} <b>${sm.nvme_unsafe_since}</b> <span style="opacity:.6">(รวม ${sm.nvme_unsafe_shutdowns})</span></span>`);
  } else if(sm.nvme_unsafe_shutdowns!=null) out.push(chip('unsafe', sm.nvme_unsafe_shutdowns));
  if(sm.nvme_cycles_since!=null) out.push(chip('power cycles', sm.nvme_cycles_since));
  if(sm.nvme_power_on_hours!=null)   out.push(chip('hours', Number(sm.nvme_power_on_hours).toLocaleString()));
  el.innerHTML=out.join('');
}

// ─── service manager ───────────────────────────────────────────────────────────

async function loadServices(){
  const list=document.getElementById('svcList');
  if(MODE!=='local'){
    list.innerHTML='<div class="proc-empty">⚠ จัดการ service ได้เฉพาะตอนเปิดใน LAN</div>';
    setText('svcNote','LAN only'); return;
  }
  try{
    const d=await fetch('/api/services').then(r=>r.json());
    renderServices(d.services||[]);
  }catch(e){ list.innerHTML='<div class="proc-empty">โหลดไม่สำเร็จ</div>'; }
}

function renderServices(svcs){
  const list=document.getElementById('svcList');
  setText('svcNote', svcs.length+' services');
  if(!svcs.length){ list.innerHTML='<div class="proc-empty">ไม่มี service ในรายการ</div>'; return; }
  list.innerHTML=svcs.map(s=>{
    const on=s.active==='active', fail=s.active==='failed';
    const badge=fail?'fail':on?'on':'off';
    const btxt=(s.active||'?').toUpperCase();
    return `<div class="svc-row">
      <div class="svc-info">
        <div class="svc-name"><i data-lucide="box"></i>${s.name} <span class="svc-badge ${badge}">${btxt}</span></div>
        <div class="svc-desc">${s.desc||''}${s.enabled?' · '+s.enabled:''}</div>
      </div>
      <div class="svc-btns">
        <button class="svc-btn start" onclick="svcAction('${s.name}','start',this)" ${on?'disabled':''}>Start</button>
        <button class="svc-btn stop" onclick="svcAction('${s.name}','stop',this)" ${on?'':'disabled'}>Stop</button>
        <button class="svc-btn restart" onclick="svcAction('${s.name}','restart',this)">Restart</button>
      </div>
    </div>`;
  }).join('');
  if(window.lucide) lucide.createIcons();
}

async function svcAction(name, action, btn){
  const row=btn.closest('.svc-row');
  row.querySelectorAll('button').forEach(b=>b.disabled=true);
  btn.textContent='…';
  try{
    const d=await fetch(`/api/service/${name}/${action}`,{method:'POST'}).then(r=>r.json());
    if(!d.ok) toast('สั่ง '+action+' '+name+' ไม่สำเร็จ: '+(d.error||d.output||''),'error');
    else toast(action+' '+name+' สำเร็จ','ok');
  }catch(e){ toast('error: '+(e?.message||e),'error'); }
  setTimeout(loadServices, 700);   // รอ systemd อัปเดตสถานะ
}

// ─── reboot history / speedtest / CSV export ─────────────────────────────────────

async function loadReboots(){
  const el=document.getElementById('rbList'); if(!el) return;
  const note=document.getElementById('rbNote');
  if(MODE!=='local'){
    el.innerHTML='<div class="proc-empty">⚠ ดูประวัติการบูตได้เฉพาะตอนเปิดใน LAN</div>';
    if(note) note.textContent='LAN only'; return;
  }
  try{
    const d=await fetch('/api/reboots').then(r=>r.json());
    const rb=d.reboots||[];
    if(note) note.textContent=rb.length?rb.length+' boots':'';
    if(!rb.length){ el.innerHTML='<div class="proc-empty">ไม่มีข้อมูล</div>'; return; }
    el.innerHTML=rb.map(r=>{
      const tag=r.current?`ทำงานอยู่ · ${durFmt(r.duration_sec)}`:`uptime ${durFmt(r.duration_sec)}`;
      return `<div class="rb-row${r.current?' cur':''}"><span class="rb-dot"></span>`
        +`<span class="rb-when">${fmtRbTime(r.boot)}</span><span class="rb-dur">${tag}</span></div>`;
    }).join('');
  }catch(e){ el.innerHTML='<div class="proc-empty">โหลดประวัติไม่สำเร็จ</div>'; }
}
function fmtRbTime(s){   // "2026-06-07 15:29:06" → "07/06 15:29"
  const m=(s||'').match(/(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
  return m?`${m[3]}/${m[2]} ${m[4]}:${m[5]}`:(s||'--');
}
function durFmt(sec){
  sec=Math.max(0,sec|0); const d=Math.floor(sec/86400), h=Math.floor(sec%86400/3600), mn=Math.floor(sec%3600/60);
  return d>0?`${d}d ${h}h`:h>0?`${h}h ${mn}m`:`${mn}m`;
}

async function runSpeedtest(){
  if(MODE!=='local'){ toast('Speedtest ใช้ได้เฉพาะตอนเปิดใน LAN','error'); return; }
  const btn=document.getElementById('stBtn'), orig=btn.innerHTML;
  btn.disabled=true; btn.innerHTML='<i data-lucide="loader"></i>กำลังวัด… ~20 วิ'; if(window.lucide) lucide.createIcons();
  document.getElementById('stMeta').textContent='กำลังทดสอบ — อย่าปิดหน้านี้';
  try{
    const d=await fetch('/api/speedtest',{method:'POST'}).then(r=>r.json());
    if(!d.ok){ toast('Speedtest: '+(d.error||'ไม่สำเร็จ'),'error'); document.getElementById('stMeta').textContent=''; }
    else{
      document.getElementById('stEmpty').style.display='none';
      document.getElementById('stGrid').style.display='';
      document.getElementById('stDown').textContent=d.down_mbps;
      document.getElementById('stUp').textContent=d.up_mbps;
      document.getElementById('stPing').textContent=d.ping_ms;
      const bits=[]; if(d.server) bits.push('เซิร์ฟเวอร์: '+d.server); if(d.isp) bits.push(d.isp);
      bits.push('วัดเมื่อ '+(d.ts||''));
      document.getElementById('stMeta').textContent=bits.join(' · ');
    }
  }catch(e){ toast('Speedtest error: '+(e?.message||e),'error'); document.getElementById('stMeta').textContent=''; }
  finally{ btn.disabled=false; btn.innerHTML=orig; if(window.lucide) lucide.createIcons(); }
}

function downloadBlob(content, mime, fname){
  const url=URL.createObjectURL(new Blob([content],{type:mime}));
  const a=document.createElement('a'); a.href=url; a.download=fname;
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}
function fmtCsvTs(dt){
  return `${dt.getFullYear()}-${pad(dt.getMonth()+1)}-${pad(dt.getDate())} `
    +`${pad(dt.getHours())}:${pad(dt.getMinutes())}:${pad(dt.getSeconds())}`;
}
async function exportCSV(){
  if(MODE==='local'){ window.location.href='/api/export.csv?days=30'; return; }   // LAN: ให้ backend stream ไฟล์
  const btn=document.getElementById('csvBtn'), orig=btn?btn.innerHTML:'';          // cloud: สร้างจาก Firestore readings
  try{
    if(btn){ btn.disabled=true; btn.innerHTML='<i data-lucide="loader"></i>'; if(window.lucide) lucide.createIcons(); }
    const since=new Date(Date.now()-30*864e5);
    const snap=await db.collection('readings').where('ts','>=',since).orderBy('ts').get();
    let csv='timestamp,temp_c,cpu_pct,ram_pct,disk_pct\n';
    snap.forEach(doc=>{ const x=doc.data();
      const t=(x.ts&&x.ts.toDate)?fmtCsvTs(x.ts.toDate()):'';
      csv+=`${t},${x.temp_c??''},${x.cpu_pct??''},${x.ram_pct??''},${x.disk_pct??''}\n`; });
    const n=new Date();
    downloadBlob(csv,'text/csv',`ajpao-monitor_${n.getFullYear()}${pad(n.getMonth()+1)}${pad(n.getDate())}_${pad(n.getHours())}${pad(n.getMinutes())}.csv`);
    toast('ดาวน์โหลด CSV แล้ว ('+snap.size+' แถว)','ok');
  }catch(e){ toast('export ไม่สำเร็จ: '+(e?.message||e),'error'); }
  finally{ if(btn){ btn.disabled=false; btn.innerHTML=orig; if(window.lucide) lucide.createIcons(); } }
}

async function loadLogs(){
  if(MODE!=='local'){ toast('ดู log ได้เฉพาะตอนเปิดใน LAN','error'); return; }
  const box=document.getElementById('logBox'), btn=document.getElementById('logBtn'), orig=btn.innerHTML;
  btn.disabled=true; btn.innerHTML='<i data-lucide="loader"></i>โหลด…'; if(window.lucide) lucide.createIcons();
  box.textContent='กำลังโหลด…';
  try{
    const d=await fetch('/api/logs?lines=200').then(r=>r.json());
    box.textContent = d.ok ? (d.log||'(ว่าง)') : ('error: '+(d.error||''));
    box.scrollTop=box.scrollHeight;   // เลื่อนไปบรรทัดล่าสุด
  }catch(e){ box.textContent='โหลด log ไม่สำเร็จ: '+(e?.message||e); }
  finally{ btn.disabled=false; btn.innerHTML=orig; if(window.lucide) lucide.createIcons(); }
}

// ─── web terminal (full PTY ผ่าน WebSocket — ไม่มี timeout) ───────────────────────

let term=null, termSock=null, fitAddon=null, termInit=false;

function setupTerminal(){
  const note=document.getElementById('termNote');
  if(MODE!=='local'){
    note.textContent='⚠ ใช้ได้เฉพาะใน LAN';
    if(!termInit){
      termInit=true;
      document.getElementById('xterm').innerHTML=
        '<div class="proc-empty" style="padding:40px">Web Terminal (PTY) ใช้ได้เฉพาะตอนเปิดใน LAN<br>'
        +'(cloud เชื่อมต่อ shell ของ Pi โดยตรงไม่ได้)</div>';
    }
    return;
  }
  if(termInit){
    // กลับเข้าแท็บอีกครั้ง — เชื่อมใหม่ถ้าหลุด + จัดขนาด
    if(!termSock || termSock.readyState>1) connectTerm();
    if(fitAddon) setTimeout(()=>{ fitAddon.fit(); sendResize(); },60);
    if(term) term.focus();
    return;
  }
  termInit=true;
  term=new Terminal({fontFamily:"ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", fontSize:15, cursorBlink:true,
    theme:{
      background:'#121212', foreground:'#e0e0e0', cursor:'#2ecc71', cursorAccent:'#121212', selectionBackground:'#0e4a5c',
      black:'#1a1a1a', red:'#ff6b6b', green:'#2ecc71', yellow:'#f1c40f', blue:'#3b8eea',
      magenta:'#c678dd', cyan:'#00d2ff', white:'#e0e0e0',
      brightBlack:'#5c6370', brightRed:'#ff8787', brightGreen:'#43e07f', brightYellow:'#ffd866',
      brightBlue:'#00d2ff', brightMagenta:'#d18bff', brightCyan:'#5fe6ff', brightWhite:'#ffffff'
    }});
  fitAddon=new FitAddon.FitAddon();
  term.loadAddon(fitAddon);
  term.open(document.getElementById('xterm'));
  const fitNow=()=>{ try{ fitAddon.fit(); sendResize(); }catch(e){} };
  setTimeout(fitNow,60); setTimeout(fitNow,320);   // fit + ส่ง cols ให้ PTY ตรงกัน (กันตัวอักษรซ้อน)
  term.onData(d=>{ if(termSock && termSock.readyState===1) termSock.send(JSON.stringify({type:'input',data:d})); });
  connectTerm();
  window.addEventListener('resize',()=>{
    if(fitAddon && document.getElementById('panel-terminal').classList.contains('active')){
      fitAddon.fit(); sendResize();
    }
  });
}

function connectTerm(){
  const proto = location.protocol==='https:'?'wss':'ws';
  termSock = new WebSocket(`${proto}://${location.host}/ws/terminal`);
  termSock.onopen    = ()=>{ try{ fitAddon && fitAddon.fit(); }catch(e){} sendResize(); if(term) term.focus(); };
  termSock.onmessage = e=>{ if(term) term.write(e.data); };
  termSock.onclose   = ()=>{ if(term) term.write('\r\n\x1b[31m[การเชื่อมต่อปิด — กดแท็บอื่นแล้วกลับมาเพื่อเชื่อมใหม่]\x1b[0m\r\n'); };
}

function sendResize(){
  if(termSock && termSock.readyState===1 && term)
    termSock.send(JSON.stringify({type:'resize',cols:term.cols,rows:term.rows}));
}

// ส่งคีย์ดิบเข้า PTY (เช่น Ctrl+C = \x03)
function termSendKey(data){
  if(MODE!=='local'){ toast('Web Terminal ใช้ได้เฉพาะตอนเปิดใน LAN','info'); return; }
  if(termSock && termSock.readyState===1){ termSock.send(JSON.stringify({type:'input', data})); if(term) term.focus(); }
}

// คำสั่งด่วน — ส่งคำสั่ง + Enter เข้า PTY ทันที
function termSendCmd(cmd){
  if(MODE!=='local'){ toast('Web Terminal ใช้ได้เฉพาะตอนเปิดใน LAN','info'); return; }
  const fire=()=>{
    if(termSock && termSock.readyState===1){
      termSock.send(JSON.stringify({type:'input', data:cmd+'\r'}));   // \r = กด Enter
      if(term) term.focus();
    }
  };
  if(termSock && termSock.readyState===1){ fire(); }
  else { setupTerminal(); setTimeout(fire, 450); }   // ยังไม่เชื่อม → เชื่อมก่อนแล้วค่อยส่ง
}

// ─── file transfer / dropzone (HTTP — LAN only) ──────────────────────────────────

let filesInit=false;

function setupFiles(){
  const note=document.getElementById('filesNote');
  const dz=document.getElementById('dropZone');
  if(MODE!=='local'){
    note.textContent='⚠ LAN only';
    dz.style.opacity='.5'; dz.style.pointerEvents='none';
    document.getElementById('filesBody').innerHTML='<tr><td colspan="4" class="proc-empty">รับ-ส่งไฟล์ได้เฉพาะตอนเปิดใน LAN</td></tr>';
    const fl=document.getElementById('flogList'); if(fl) fl.innerHTML='<div class="proc-empty">ดูประวัติได้เฉพาะตอนเปิดใน LAN</div>';
    return;
  }
  if(!filesInit){ filesInit=true; bindDropzone(); }
  loadFiles();
}

function bindDropzone(){
  const dz=document.getElementById('dropZone'), inp=document.getElementById('fileInput');
  dz.addEventListener('click',()=>inp.click());
  inp.addEventListener('change',()=>{ if(inp.files.length) uploadFiles(inp.files); inp.value=''; });
  ['dragenter','dragover'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('drag');}));
  ['dragleave','dragend'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove('drag');}));
  dz.addEventListener('drop',e=>{ e.preventDefault(); dz.classList.remove('drag');
    if(e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files); });
}

async function uploadFiles(fileList){
  const files=[...fileList];
  // ชื่อไฟล์ที่มีอยู่แล้ว (ดึงสด)
  let names;
  try{ names=new Set(((await fetch('/api/files').then(r=>r.json())).files||[]).map(f=>f.name)); }
  catch(e){ names=new Set(); }

  const plan=[];   // {file, name}
  for(const f of files){
    let name=f.name;
    if(names.has(name)){
      let c=await showChoice({ title:'ไฟล์ซ้ำ', icon:'⚠️', wide:true,
        msg:`มีไฟล์ชื่อนี้อยู่แล้ว — ต้องการทำอย่างไร?<div class="dup-name">${agEsc(name)}</div>`,
        buttons:[
          {label:'ทับไฟล์เดิม', val:'overwrite', cls:'modal-confirm', icon:'refresh-cw'},
          {label:'เปลี่ยนชื่อ',  val:'rename',    cls:'modal-confirm accent', icon:'pencil'},
          {label:'ข้าม',         val:'skip',      cls:'modal-cancel', icon:'skip-forward'},
        ]});
      if(c==='rename'){
        // วน prompt จนได้ชื่อที่ไม่ซ้ำ หรือผู้ใช้เลือกทับ/ข้าม
        while(true){
          const nn=await showPrompt({title:'เปลี่ยนชื่อก่อนอัปโหลด', icon:'✏️', value:name, confirmText:'ใช้ชื่อนี้'});
          if(!nn){ c='skip'; break; }
          if(!names.has(nn) && !plan.some(p=>p.name===nn)){ name=nn; c='ok'; break; }
          const c2=await showChoice({ title:'ยังซ้ำอยู่', icon:'⚠️', wide:true,
            msg:`ชื่อนี้ก็มีอยู่แล้ว — ต้องการทำอย่างไร?<div class="dup-name">${agEsc(nn)}</div>`,
            buttons:[
              {label:'ทับไฟล์เดิม', val:'overwrite', cls:'modal-confirm', icon:'refresh-cw'},
              {label:'เปลี่ยนชื่อใหม่', val:'rename', cls:'modal-confirm accent', icon:'pencil'},
              {label:'ข้าม',         val:'skip',      cls:'modal-cancel', icon:'skip-forward'},
            ]});
          if(c2==='overwrite'){ name=nn; c='ok'; break; }
          if(c2!=='rename'){ c='skip'; break; }
        }
      }
      if(c==='skip' || c===false || c==null) continue;   // ข้ามไฟล์นี้
      // overwrite หรือ ok → ใช้ name ปัจจุบัน (ทับถ้าซ้ำ)
    }
    plan.push({file:f, name});
    names.add(name);   // กันซ้ำกันเองในชุดเดียว
  }
  if(!plan.length){ toast('ไม่มีไฟล์ที่อัปโหลด','info'); return; }

  const fd=new FormData();
  plan.forEach(p=>fd.append('files', p.file, p.name));   // arg ที่ 3 = ชื่อที่จะเซฟ
  const bar=document.getElementById('upBar'), fill=document.getElementById('upBarFill');
  bar.style.display=''; fill.style.width='0';
  const pct=document.getElementById('upPct'), meta=document.getElementById('upMeta');
  pct.textContent='0%'; meta.textContent='';
  const xhr=new XMLHttpRequest();
  xhr.open('POST','/api/files/upload');
  // แนบชื่อไฟล์ไว้ใน header ด้วย — ถ้าพังก่อน Pi อ่าน body ได้ ประวัติจะยังบอกได้ว่าไฟล์ไหน
  xhr.setRequestHeader('X-Upload-Names', encodeURIComponent(plan.map(p=>p.name).join('\n')));
  xhr.upload.onprogress=e=>{ if(e.lengthComputable){
    const p=e.loaded/e.total*100;
    fill.style.width=p+'%';
    pct.textContent=p.toFixed(0)+'%';
    meta.textContent=fmtFileSize(e.loaded)+' / '+fmtFileSize(e.total);
  } };
  // ส่งครบแล้วแต่ Pi ยังเขียนไฟล์ลงดิสก์อยู่ (ไฟล์ใหญ่หลาย GB ใช้เวลาพักหนึ่ง) — บอกไว้ไม่ให้ดูเหมือนค้าง
  xhr.upload.onload=()=>{ pct.textContent='100%'; meta.textContent='ส่งครบแล้ว · กำลังบันทึกบน Pi…'; };
  xhr.onload=()=>{ fill.style.width='100%'; pct.textContent='100%'; setTimeout(()=>bar.style.display='none',700);
    if(xhr.status===200){ loadFiles(); toast('อัปโหลดสำเร็จ','ok'); return; }
    let msg=''; try{ msg=JSON.parse(xhr.responseText).error||''; }catch(e){}
    toast('อัปโหลดไม่สำเร็จ'+(msg?' — '+msg:' ('+xhr.status+')'),'error'); loadFiles(); };
  xhr.onerror=()=>{ bar.style.display='none'; toast('อัปโหลดไม่สำเร็จ — เชื่อมต่อไม่ได้','error'); };
  xhr.send(fd);
}

async function loadFiles(){
  try{ renderFiles(await fetch('/api/files',{cache:'no-store'}).then(r=>r.json())); }
  catch(e){ document.getElementById('filesBody').innerHTML='<tr><td colspan="4" class="proc-empty">โหลดรายการไม่สำเร็จ</td></tr>'; }
  loadFileLog();   // ทุกครั้งที่รายการไฟล์เปลี่ยน (อัป/ลบ/เปลี่ยนชื่อ) ประวัติก็อัปเดตตาม
}

// ─── ประวัติงานไฟล์: ทำอะไร · ไฟล์ไหน · ใช้เวลา · ใคร · สำเร็จ/ล้มเหลวเพราะอะไร ───
let flogOnlyFail=false, flogLast='';
const FLOG_ACT={ upload:['upload','อัปโหลด'], download:['download','ดาวน์โหลด'], delete:['trash-2','ลบ'], rename:['pencil','เปลี่ยนชื่อ'], clear:['eraser','ล้างประวัติ'] };
let flogCounts={total:0,fails:0};

function fmtDurMs(ms){
  const s=ms/1000;
  if(s<60) return s.toFixed(1)+' วิ';
  const m=Math.floor(s/60), r=Math.floor(s%60);
  return m<60 ? `${m} นาที ${r} วิ` : `${Math.floor(m/60)} ชม. ${m%60} นาที`;
}
function fmtLogTs(ts){            // 'YYYY-MM-DD HH:MM:SS' → 'วันนี้ 15:27:06' / 'เมื่อวาน …' / '14/12 …'
  const [d,t]=(ts||'').split(' '); if(!d) return '';
  const ymd=x=>`${x.getFullYear()}-${pad(x.getMonth()+1)}-${pad(x.getDate())}`;
  const now=new Date();
  const day = d===ymd(now) ? 'วันนี้' : d===ymd(new Date(now-864e5)) ? 'เมื่อวาน'
            : d.slice(8,10)+'/'+d.slice(5,7)+(d.slice(0,4)==String(now.getFullYear())?'':'/'+d.slice(2,4));
  return day+' '+t;
}

function renderFileLog(d){
  const list=document.getElementById('flogList'); if(!list) return;
  const key=JSON.stringify([flogOnlyFail,d]);
  if(key===flogLast) return;       // ไม่มีอะไรเปลี่ยน ไม่ต้องวาดใหม่ (กันกระพริบตอนรีเฟรชอัตโนมัติ)
  flogLast=key;
  flogCounts={total:d.total||0, fails:d.fails||0};
  document.getElementById('flogClearAll').disabled=!flogCounts.total;
  document.getElementById('flogClearFail').disabled=!flogCounts.fails;
  document.getElementById('flogNote').textContent = d.total ? `${d.total} รายการ`+(d.fails?` · ล้มเหลว ${d.fails}`:'') : '';
  document.getElementById('flogFail').innerHTML='<i data-lucide="circle-x"></i>เฉพาะที่ล้มเหลว'+(d.fails?` (${d.fails})`:'');
  const rows=d.log||[];
  if(!rows.length){
    list.innerHTML=`<div class="proc-empty">${flogOnlyFail?'ไม่มีรายการที่ล้มเหลว':'ยังไม่มีประวัติ — อัปโหลด / ดาวน์โหลด / ลบ / เปลี่ยนชื่อไฟล์ แล้วจะขึ้นที่นี่'}</div>`;
    if(window.lucide) lucide.createIcons(); return;
  }
  list.innerHTML=rows.map(r=>{
    const [ico,label]=FLOG_ACT[r.action]||['file',r.action];
    const meta=[label];
    if(r.size) meta.push(fmtFileSize(r.size));
    if(r.duration_ms!=null && (r.action==='upload'||r.action==='download')){
      let s='ใช้เวลา '+fmtDurMs(r.duration_ms);
      if(r.ok && r.size>1048576 && r.duration_ms>500) s+=` (${fmtFileSize(Math.round(r.size/(r.duration_ms/1000)))}/s)`;
      meta.push(s);
    }
    const who=[r.device,r.ip].filter(Boolean).join(' · ')||'—';
    const cls=r.action==='clear'?'info':(r.ok?'ok':'fail');
    return `<div class="flog-row ${cls}">
      <div class="flog-ico"><i data-lucide="${ico}"></i></div>
      <div class="flog-main">
        <div class="flog-top"><span class="flog-name" title="${agEsc(r.name||'')}">${agEsc(r.name||'(ไม่ทราบชื่อไฟล์)')}</span>
          <span class="flog-st">${r.action==='clear'?'<i data-lucide="info"></i>บันทึกระบบ':r.ok?'<i data-lucide="check"></i>สำเร็จ':'<i data-lucide="x"></i>ล้มเหลว'}</span></div>
        <div class="flog-meta">${agEsc(meta.join(' · '))}</div>
        ${r.ok?'':`<div class="flog-err"><i data-lucide="triangle-alert"></i><span>${agEsc(r.error||'ไม่ทราบสาเหตุ')}</span></div>`}
        ${r.detail?`<div class="flog-detail">${agEsc(r.detail)}</div>`:''}
        <div class="flog-who"><i data-lucide="monitor-smartphone"></i>${agEsc(who)} · ${fmtLogTs(r.ts)}</div>
      </div></div>`;
  }).join('');
  if(window.lucide) lucide.createIcons();
}

async function loadFileLog(){
  if(MODE!=='local') return;
  try{ renderFileLog(await fetch('/api/files/log?limit=200'+(flogOnlyFail?'&fail=1':''),{cache:'no-store'}).then(r=>r.json())); }
  catch(e){ flogLast=''; const l=document.getElementById('flogList'); if(l) l.innerHTML='<div class="proc-empty">โหลดประวัติไม่สำเร็จ</div>'; }
}
function flogFilter(fail){
  flogOnlyFail=fail;
  document.getElementById('flogAll').classList.toggle('active',!fail);
  document.getElementById('flogFail').classList.toggle('active',fail);
  loadFileLog();
}
async function clearFileLog(mode){
  const all=mode==='all', n=all?flogCounts.total:flogCounts.fails;
  if(!n) return;
  if(!(await showConfirm({title:all?'ล้างประวัติทั้งหมด?':'ล้างรายการที่ล้มเหลว?', icon:'🗑️', wide:true,
    msg: all ? `ประวัติการทำงานทั้งหมด <b>${n} รายการ</b> จะถูกลบถาวร กู้คืนไม่ได้`
             : `รายการที่ล้มเหลว <b>${n} รายการ</b> จะถูกลบถาวร กู้คืนไม่ได้<br>(รายการที่สำเร็จยังเก็บไว้เหมือนเดิม)`,
    confirmText: all?'ล้างทั้งหมด':'ล้างที่ล้มเหลว', danger:true}))) return;
  try{
    const d=await fetch('/api/files/log/clear',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({mode})}).then(r=>r.json());
    if(!d.ok) throw new Error(d.error||'');
    toast(`ล้างประวัติแล้ว ${d.deleted} รายการ`,'ok');
    if(!all && flogOnlyFail) flogFilter(false); else { flogLast=''; loadFileLog(); }
  }catch(e){ toast('ล้างประวัติไม่สำเร็จ'+(e.message?' — '+e.message:''),'error'); }
}
async function refreshFileLog(){
  const ic=document.getElementById('flogRefresh')?.querySelector('svg,i');
  if(ic) ic.classList.add('spin');
  flogLast=''; await loadFileLog();
  setTimeout(()=>{ if(ic) ic.classList.remove('spin'); },400);
}
// ดาวน์โหลดจะลงประวัติตอนส่งจบ (เกิดทีหลัง) — รีเฟรชเองทุก 10 วิ เฉพาะตอนเปิดแท็บ FILES อยู่
setInterval(()=>{ if(typeof currentPanel!=='undefined' && currentPanel==='files' && MODE==='local' && !document.hidden) loadFileLog(); },10000);

async function refreshFiles(){
  const ic=document.getElementById('filesRefresh')?.querySelector('svg,i');
  if(ic) ic.classList.add('spin');
  await loadFiles();
  setTimeout(()=>{ if(ic) ic.classList.remove('spin'); }, 400);
}

let filesData=[], filesSearch='', filesSort='new';

function renderFiles(data){
  filesData=(data&&data.files)||[];
  const u=document.getElementById('filesUsage');
  if(u){
    if(data && data.used!=null){
      u.style.display='';
      u.innerHTML=`<span><i data-lucide="folder"></i>ใช้ไป <b>${fmtFileSize(data.used)}</b></span>`
        + `<span><i data-lucide="database"></i>เหลือว่างสำหรับอัปโหลด <b>${fmtFileSize(data.free)}</b></span>`;
      if(window.lucide) lucide.createIcons();
    } else u.style.display='none';
  }
  drawFiles();
}

function filesDoSearch(v){ filesSearch=v||''; drawFiles(); }
function filesToggleSort(group){
  if(group==='date')      filesSort = filesSort==='new' ? 'old' : 'new';
  else if(group==='name') filesSort = filesSort==='az'  ? 'za'  : 'az';
  else if(group==='size') filesSort = filesSort==='big' ? 'small': 'big';
  updateFilesSortBtns(); drawFiles();
}
function updateFilesSortBtns(){
  const d=document.getElementById('filesSortDate'), n=document.getElementById('filesSortName'), s=document.getElementById('filesSortSize');
  if(!d) return;
  d.classList.toggle('active', filesSort==='new'||filesSort==='old');
  n.classList.toggle('active', filesSort==='az'||filesSort==='za');
  s.classList.toggle('active', filesSort==='big'||filesSort==='small');
  d.innerHTML = filesSort==='old'  ? '<i data-lucide="arrow-up-wide-narrow"></i>เก่าสุด'  : '<i data-lucide="arrow-down-wide-narrow"></i>ใหม่สุด';
  n.innerHTML = filesSort==='za'   ? '<i data-lucide="arrow-up-z-a"></i>Z→A'             : '<i data-lucide="arrow-down-a-z"></i>A→Z';
  s.innerHTML = filesSort==='small'? '<i data-lucide="arrow-up-narrow-wide"></i>เล็กสุด' : '<i data-lucide="arrow-down-wide-narrow"></i>ใหญ่สุด';
  if(window.lucide) lucide.createIcons();
}

function sortFilesArr(arr){
  return arr.slice().sort((a,b)=>{
    if(filesSort==='old')   return a.mtime-b.mtime;
    if(filesSort==='az')    return a.name.localeCompare(b.name,'th');
    if(filesSort==='za')    return b.name.localeCompare(a.name,'th');
    if(filesSort==='big')   return b.size-a.size;
    if(filesSort==='small') return a.size-b.size;
    return b.mtime-a.mtime;   // new
  });
}
function drawFiles(){
  const q=filesSearch.trim().toLowerCase();
  let arr=sortFilesArr(filesData.filter(f=> !q || f.name.toLowerCase().includes(q)));
  setText('filesNote', q ? `${arr.length} / ${filesData.length} files` : `${filesData.length} files`);
  const body=document.getElementById('filesBody');
  if(!filesData.length){ body.innerHTML='<tr><td colspan="4" class="proc-empty">ยังไม่มีไฟล์</td></tr>'; return; }
  if(!arr.length){ body.innerHTML='<tr><td colspan="4" class="proc-empty">ไม่พบไฟล์ที่ค้นหา</td></tr>'; return; }
  body.innerHTML=arr.map(f=>{
    const enc=encodeURIComponent(f.name);
    const isText=/\.(txt|log|md|markdown|csv|tsv|json|conf|cfg|ini|ya?ml|sh|bash|py|js|ts|css|html?|xml|env|service|list|properties)$/i.test(f.name);
    const isImage=FILE_IMG_RE.test(f.name);
    return `<tr>
      <td class="ft-name" title="${agEsc(f.name)}">${agEsc(f.name)}</td>
      <td class="num">${fmtFileSize(f.size)}</td>
      <td class="ft-time hide-sm">${fmtFileTime(f.mtime)}</td>
      <td><div class="ft-act">
        ${(isText||isImage)?`<button class="ft-btn pv" onclick="previewFile('${enc}')" title="พรีวิว"><i data-lucide="eye"></i></button>`:''}
        <button class="ft-btn dl" onclick="downloadFile('${enc}')"><i data-lucide="download"></i>โหลด</button>
        <button class="ft-btn rn" onclick="renameFile('${enc}')" title="เปลี่ยนชื่อ"><i data-lucide="pencil"></i></button>
        <button class="ft-btn del" onclick="deleteFile('${enc}')"><i data-lucide="trash-2"></i></button>
      </div></td></tr>`;
  }).join('');
  if(window.lucide) lucide.createIcons();
}

function downloadFile(enc){ window.location.href='/api/files/download/'+enc; }   // cookie ติดไปเอง

const FILE_IMG_RE=/\.(jpe?g|png|gif|webp|bmp|svg|ico|avif)$/i;
let pvText='', pvImgUrl='';
async function previewFile(enc){
  const name=decodeURIComponent(enc);

  if(FILE_IMG_RE.test(name)){ openLightbox(name); return; }   // ── รูปภาพ → lightbox เต็มจอ ──

  // ── ข้อความ ──
  const content=document.getElementById('pvContent');
  const copyBtn=document.getElementById('pvCopyBtn'), openBtn=document.getElementById('pvOpenBtn');
  document.getElementById('pvTitle').textContent=name;
  document.getElementById('pvNote').textContent=''; pvText=''; pvImgUrl='';
  document.getElementById('previewModal').classList.add('open');
  content.classList.remove('pv-img');
  if(copyBtn) copyBtn.style.display='';
  if(openBtn) openBtn.style.display='none';
  content.textContent='กำลังโหลด…';
  try{
    const d=await fetch('/api/files/view/'+enc).then(r=>r.json());
    if(d.error){ content.textContent='โหลดไม่สำเร็จ: '+d.error; return; }
    pvText=d.text||'';
    content.textContent=pvText||'(ไฟล์ว่าง)';
    document.getElementById('pvNote').textContent=(d.truncated?'⚠ แสดงบางส่วน (ไฟล์ใหญ่เกิน 1MB) · ':'')+fmtFileSize(d.size);
  }catch(e){ content.textContent='โหลดไม่สำเร็จ'; }
}
function pvOpenImage(){ if(pvImgUrl) window.open(pvImgUrl,'_blank'); }
function pvImgError(img){ const p=img.parentNode; p.innerHTML='<div class="pv-imgerr">โหลดรูปไม่สำเร็จ</div>'; }
function closePreview(){ document.getElementById('previewModal').classList.remove('open'); }
async function copyPreview(){
  try{ await navigator.clipboard.writeText(pvText); toast('คัดลอกแล้ว','ok'); return; }catch(e){}
  // fallback (LAN http ไม่ใช่ secure context — clipboard API ใช้ไม่ได้)
  try{
    const r=document.createRange(); r.selectNodeContents(document.getElementById('pvContent'));
    const s=getSelection(); s.removeAllRanges(); s.addRange(r);
    document.execCommand('copy'); s.removeAllRanges(); toast('คัดลอกแล้ว','ok');
  }catch(e2){ toast('คัดลอกไม่สำเร็จ — ลองเลือกข้อความเองแล้ว Ctrl+C','error'); }
}
document.getElementById('previewModal').addEventListener('click',e=>{ if(e.target===e.currentTarget) closePreview(); });

// ─── image lightbox เต็มจอ (สไตล์เดียวกับ pj travel) ──────────────────────────────
const LBX_ZOOMS=[1,1.5,2,3,4];
let _lbx={ list:[], idx:0, zoom:1, panX:0, panY:0, drag:null, baseW:0, baseH:0 };

function lbxImages(){ return sortFilesArr((filesData||[]).filter(f=>FILE_IMG_RE.test(f.name))); }

function openLightbox(name){
  _lbx.list=lbxImages();
  _lbx.idx=Math.max(0,_lbx.list.findIndex(f=>f.name===name));
  if(!_lbx.list.length){ _lbx.list=[{name,size:0}]; _lbx.idx=0; }
  document.getElementById('imgLbx').classList.add('open');
  document.body.style.overflow='hidden';
  lbxRender();
}
function closeLightbox(){
  document.getElementById('imgLbx').classList.remove('open');
  document.body.style.overflow='';
  if(document.fullscreenElement) document.exitFullscreen&&document.exitFullscreen().catch(()=>{});
  document.getElementById('lbxImgWrap').innerHTML='';
}
function lbxRender(){
  const f=_lbx.list[_lbx.idx]; if(!f) return;
  _lbx.zoom=1; _lbx.panX=0; _lbx.panY=0; _lbx.drag=null; _lbx.baseW=0; _lbx.baseH=0;
  const enc=encodeURIComponent(f.name);
  document.getElementById('lbxName').textContent=f.name;
  document.getElementById('lbxSize').textContent=f.size?fmtFileSize(f.size):'';
  const wrap=document.getElementById('lbxImgWrap');
  wrap.classList.remove('drag');
  wrap.innerHTML='<img src="/api/files/download/'+enc+'?pv=1" alt="" draggable="false">'   // pv=1 = ดูในหน้า ไม่นับเป็นดาวน์โหลด
    +'<span class="lbx-spin" id="lbxSpin"><i data-lucide="loader-2"></i></span>';
  const img=wrap.querySelector('img');
  img.addEventListener('load',()=>{
    const s=document.getElementById('lbxSpin'); if(s) s.remove();
    const r=img.getBoundingClientRect(); _lbx.baseW=r.width; _lbx.baseH=r.height;   // ขนาดรูปตอนพอดีจอ (zoom 1) ไว้คูณตอนซูม
  });
  img.addEventListener('error',()=>{ wrap.innerHTML='<div class="lbx-err">โหลดรูปไม่สำเร็จ</div>'; });
  const multi=_lbx.list.length>1;
  document.getElementById('lbxPrev').style.display=multi?'':'none';
  document.getElementById('lbxNext').style.display=multi?'':'none';
  document.getElementById('lbxCount').style.display=multi?'':'none';
  // รีเซ็ตมุมมองเป็นพอดีจอ (zoom 1)
  wrap.style.transition='none';
  wrap.style.transform='translate(0px,0px) scale(1)';
  wrap.style.cursor='default';
  lbxUpdateHud();
  if(window.lucide) lucide.createIcons();
}
function lbxImgEl(){ const w=document.getElementById('lbxImgWrap'); return w&&w.querySelector('img'); }
function lbxUpdateHud(){
  if(_lbx.list.length>1){
    document.getElementById('lbxCount').textContent=(_lbx.idx+1)+' / '+_lbx.list.length+(_lbx.zoom>1?' · '+Math.round(_lbx.zoom*100)+'%':'');
  }
  document.getElementById('lbxZoomIn').disabled=_lbx.zoom>=LBX_ZOOMS[LBX_ZOOMS.length-1];
  document.getElementById('lbxZoomOut').disabled=_lbx.zoom<=1;
}
let _lbxBake=null;
// แอนิเมชันซูม fromZoom → zoom โดย "ไม่ขยาย texture" เลย:
// เรนเดอร์รูปที่ขนาดจริง*ซูมสูงสุดของช่วง (คมเต็มที่) แล้วใช้ scale ≤1 ย่อลงตลอดแอนิเมชัน
// (การย่อ = minify ไม่เกิดเส้น tile เหมือนการขยาย) จบแล้วค่อยอบเป็นขนาดจริง
function lbxAnimZoom(fromZoom){
  clearTimeout(_lbxBake);
  const wrap=document.getElementById('lbxImgWrap'), img=lbxImgEl();
  wrap.style.cursor=_lbx.zoom>1?'grab':'default';
  lbxUpdateHud();
  if(!img) return;
  if(!_lbx.baseW){   // ยังไม่รู้ขนาดพอดีจอ (รูปยังโหลดไม่เสร็จ) → ตั้งเฉยๆ ไม่แอนิเมชัน
    img.style.width=''; img.style.height=''; img.style.maxWidth=''; img.style.maxHeight='';
    wrap.style.transition='none'; wrap.style.transform='translate('+_lbx.panX+'px,'+_lbx.panY+'px)';
    return;
  }
  const zmax=Math.max(fromZoom,_lbx.zoom);
  img.style.maxWidth='none'; img.style.maxHeight='none';
  img.style.width=(_lbx.baseW*zmax)+'px';     // เรนเดอร์คมที่ขนาดใหญ่สุดของช่วง
  img.style.height=(_lbx.baseH*zmax)+'px';
  wrap.style.transition='none';
  wrap.style.transform='translate('+_lbx.panX+'px,'+_lbx.panY+'px) scale('+(fromZoom/zmax)+')';  // จุดเริ่ม (ย่อ ≤1)
  void wrap.offsetWidth;
  wrap.style.transition='transform .2s ease-out';
  wrap.style.transform='translate('+_lbx.panX+'px,'+_lbx.panY+'px) scale('+(_lbx.zoom/zmax)+')'; // สไลด์ไปเป้าหมาย (ย่อ ≤1)
  _lbxBake=setTimeout(lbxBake,210);
}
// อบ: ตั้งขนาดจริงตามซูมปัจจุบัน ถอด scale ออก เหลือ translate (คม ไม่มีเส้น)
function lbxBake(){
  if(!_lbx.baseW || _lbx.drag) return;
  const wrap=document.getElementById('lbxImgWrap'), img=lbxImgEl();
  if(!img) return;
  wrap.style.transition='none';
  if(_lbx.zoom<=1){
    img.style.width=''; img.style.height=''; img.style.maxWidth=''; img.style.maxHeight='';
    wrap.style.transform='translate(0px,0px)';
  }else{
    img.style.maxWidth='none'; img.style.maxHeight='none';
    img.style.width=(_lbx.baseW*_lbx.zoom)+'px';
    img.style.height=(_lbx.baseH*_lbx.zoom)+'px';
    wrap.style.transform='translate('+_lbx.panX+'px,'+_lbx.panY+'px)';
  }
}
// เลื่อนดู (pan) บนรูปขนาดจริงที่อบแล้ว — translate อย่างเดียว ไม่ยุ่งกับ scale
function lbxApplyPan(){
  const wrap=document.getElementById('lbxImgWrap');
  wrap.style.transition='none';
  wrap.style.transform='translate('+_lbx.panX+'px,'+_lbx.panY+'px)';
  wrap.style.cursor=_lbx.drag?'grabbing':'grab';
}
function lbxGo(d){ if(_lbx.list.length<2) return; _lbx.idx=(_lbx.idx+d+_lbx.list.length)%_lbx.list.length; lbxRender(); }
function lbxSetZoom(z){ const from=_lbx.zoom; _lbx.zoom=z; if(z===1){_lbx.panX=0;_lbx.panY=0;} lbxAnimZoom(from); }
function lbxZoomIn(){ lbxSetZoom(LBX_ZOOMS.find(z=>z>_lbx.zoom)||LBX_ZOOMS[LBX_ZOOMS.length-1]); }
function lbxZoomOut(){ lbxSetZoom([...LBX_ZOOMS].reverse().find(z=>z<_lbx.zoom)||1); }
function lbxToggleFs(){ const lbx=document.getElementById('imgLbx');
  if(document.fullscreenElement) document.exitFullscreen&&document.exitFullscreen();
  else lbx.requestFullscreen&&lbx.requestFullscreen().catch(()=>{}); }

(function lbxInit(){
  const lbx=document.getElementById('imgLbx'); if(!lbx) return;
  const stage=document.getElementById('lbxStage'), wrap=document.getElementById('lbxImgWrap');
  document.getElementById('lbxClose').addEventListener('click',closeLightbox);
  document.getElementById('lbxPrev').addEventListener('click',()=>lbxGo(-1));
  document.getElementById('lbxNext').addEventListener('click',()=>lbxGo(1));
  document.getElementById('lbxZoomIn').addEventListener('click',lbxZoomIn);
  document.getElementById('lbxZoomOut').addEventListener('click',lbxZoomOut);
  document.getElementById('lbxDl').addEventListener('click',()=>{ const f=_lbx.list[_lbx.idx]; if(f) downloadFile(encodeURIComponent(f.name)); });
  document.getElementById('lbxOpen').addEventListener('click',()=>{ const f=_lbx.list[_lbx.idx]; if(f) window.open('/api/files/download/'+encodeURIComponent(f.name)+'?pv=1','_blank'); });
  document.getElementById('lbxFs').addEventListener('click',lbxToggleFs);
  // คลิกพื้นที่ว่าง (ไม่โดนตัวรูป) เพื่อปิด
  stage.addEventListener('click',e=>{ if((e.target===stage||e.target===wrap)&&!_lbx.drag&&_lbx.zoom===1) closeLightbox(); });
  // ล้อเมาส์ซูม
  stage.addEventListener('wheel',e=>{ if(!lbx.classList.contains('open'))return; e.preventDefault(); if(e.deltaY<0) lbxZoomIn(); else lbxZoomOut(); },{passive:false});
  // ดับเบิลคลิกซูม
  wrap.addEventListener('dblclick',()=>lbxSetZoom(_lbx.zoom>1?1:2));
  // ซูมแล้วลากเลื่อน
  wrap.addEventListener('pointerdown',e=>{ if(_lbx.zoom===1)return; clearTimeout(_lbxBake); lbxBake(); _lbx.drag={x:e.clientX,y:e.clientY,px:_lbx.panX,py:_lbx.panY}; wrap.setPointerCapture&&wrap.setPointerCapture(e.pointerId); lbxApplyPan(); });
  wrap.addEventListener('pointermove',e=>{ if(!_lbx.drag)return; _lbx.panX=_lbx.drag.px+(e.clientX-_lbx.drag.x); _lbx.panY=_lbx.drag.py+(e.clientY-_lbx.drag.y); lbxApplyPan(); });
  const endDrag=()=>{ if(_lbx.drag){ _lbx.drag=null; lbxApplyPan(); } };
  wrap.addEventListener('pointerup',endDrag); wrap.addEventListener('pointercancel',endDrag);
  // มือถือ: ปัดซ้าย/ขวาเปลี่ยนรูป (เฉพาะตอนไม่ซูม)
  let tc=null;
  stage.addEventListener('touchstart',e=>{ tc={x:e.touches[0].clientX,y:e.touches[0].clientY}; },{passive:true});
  stage.addEventListener('touchend',e=>{ if(!tc||_lbx.list.length<2||_lbx.zoom>1){tc=null;return;} const t=e.changedTouches[0]; const dx=t.clientX-tc.x, dy=t.clientY-tc.y; tc=null; if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5) lbxGo(dx<0?1:-1); },{passive:true});
  // คีย์บอร์ด
  document.addEventListener('keydown',e=>{
    if(!lbx.classList.contains('open'))return;
    if(e.key==='Escape') closeLightbox();
    else if(e.key==='ArrowLeft') lbxGo(-1);
    else if(e.key==='ArrowRight') lbxGo(1);
    else if(e.key==='+'||e.key==='=') lbxZoomIn();
    else if(e.key==='-') lbxZoomOut();
    else if(e.key==='f'||e.key==='F') lbxToggleFs();
  });
  document.addEventListener('fullscreenchange',()=>{
    const b=document.getElementById('lbxFs'); if(!b)return;
    b.innerHTML=document.fullscreenElement?'<i data-lucide="minimize"></i>':'<i data-lucide="maximize"></i>';
    if(window.lucide) lucide.createIcons();
  });
})();

async function renameFile(enc){
  const oldName=decodeURIComponent(enc);
  const newName=await showPrompt({title:'เปลี่ยนชื่อไฟล์', icon:'✏️', msg:'ตั้งชื่อไฟล์ใหม่:', value:oldName, confirmText:'เปลี่ยนชื่อ'});
  if(!newName || newName===oldName) return;
  try{
    const d=await fetch('/api/files/rename',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({old:oldName, new:newName})}).then(r=>r.json());
    if(d.ok){ loadFiles(); toast('เปลี่ยนชื่อแล้ว','ok'); } else toast('เปลี่ยนชื่อไม่สำเร็จ: '+(d.error||''),'error');
  }catch(e){ toast('เปลี่ยนชื่อไม่สำเร็จ','error'); }
}

async function deleteFile(enc){
  const name=decodeURIComponent(enc);
  if(!(await showConfirm({title:'ลบไฟล์?', icon:'🗑️', wide:true,
    msg:`ต้องการลบไฟล์นี้ถาวร?<div class="dup-name">${agEsc(name)}</div>`,
    confirmText:'ลบไฟล์', danger:true}))) return;
  try{
    const d=await fetch('/api/files/delete',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({name})}).then(r=>r.json());
    if(d.ok){ loadFiles(); toast('ลบไฟล์แล้ว','ok'); } else toast('ลบไม่สำเร็จ','error');
  }catch(e){ toast('ลบไม่สำเร็จ','error'); }
}

function fmtFileSize(b){
  if(b>=1073741824) return (b/1073741824).toFixed(1)+' GB';
  if(b>=1048576)    return (b/1048576).toFixed(1)+' MB';
  if(b>=1024)       return (b/1024).toFixed(1)+' KB';
  return b+' B';
}
function fmtFileTime(sec){
  const d=new Date(sec*1000);
  return `${pad(d.getDate())}/${pad(d.getMonth()+1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ─── notes (เขียนโน้ต / แปะลิงก์) — LAN ผ่าน API / Cloud ผ่าน Firestore realtime ──

let notesData=[], notesEditing=null, notesUnsub=null, notesSort='new', notesSearch='';

function notesDoSearch(v){ notesSearch=v||''; drawNotes(); }
const noteCreated = n => n.created || n.updated || 0;

// notesSort: 'new' | 'old' | 'az' | 'za'
function notesToggleDate(){
  notesSort = notesSort==='new' ? 'old' : notesSort==='old' ? 'new' : 'new';
  updateSortBtns(); drawNotes();
}
function notesToggleTitle(){
  notesSort = notesSort==='az' ? 'za' : notesSort==='za' ? 'az' : 'az';
  updateSortBtns(); drawNotes();
}
function updateSortBtns(){
  const db=document.getElementById('notesSortBtn'), tb=document.getElementById('notesSortTitleBtn');
  if(!db||!tb) return;
  const dateMode = (notesSort==='new'||notesSort==='old');
  db.classList.toggle('active', dateMode);
  tb.classList.toggle('active', !dateMode);
  db.innerHTML = notesSort==='old'
    ? '<i data-lucide="arrow-up-wide-narrow"></i>เก่าสุด'
    : '<i data-lucide="arrow-down-wide-narrow"></i>ใหม่สุด';
  tb.innerHTML = notesSort==='za'
    ? '<i data-lucide="arrow-up-z-a"></i>Z→A'
    : '<i data-lucide="arrow-down-a-z"></i>A→Z';
  if(window.lucide) lucide.createIcons();
}

function setupNotes(){
  const ta=document.getElementById('noteNew');
  if(ta && !ta._bound){ ta._bound=true; ta.addEventListener('keydown',e=>{ if((e.ctrlKey||e.metaKey)&&e.key==='Enter') noteAdd(); }); }
  if(MODE==='local'){ loadNotes(); }
  else if(!notesUnsub){                    // cloud: realtime onSnapshot
    notesUnsub = db.collection('notes').onSnapshot(snap=>{
      const arr=[]; snap.forEach(d=>{ const x=d.data();
        arr.push({id:d.id,title:x.title||'',text:x.text||'',updated:x.updated||0,created:x.created||x.updated||0}); });
      renderNotes(arr);
    }, err=>console.error('notes snapshot',err));
  }
}

async function loadNotes(){
  try{ renderNotes((await fetch('/api/notes').then(r=>r.json())).notes||[]); }
  catch(e){ document.getElementById('notesList').innerHTML='<div class="note-empty">โหลดไม่สำเร็จ</div>'; }
}

function renderNotes(arr){ notesData=arr; drawNotes(); }

function noteLinkify(text){
  return agEsc(text)
    .replace(/(https?:\/\/[^\s<]+)/g,'<a href="$1" target="_blank" rel="noopener">$1</a>')
    .replace(/\n/g,'<br>');
}
function noteTime(sec){ if(!sec) return ''; const d=new Date(sec*1000);
  return `${pad(d.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; }

function drawNotes(){
  const list=document.getElementById('notesList');
  const q=notesSearch.trim().toLowerCase();
  let arr=notesData.filter(n=> !q || (n.title||'').toLowerCase().includes(q) || (n.text||'').toLowerCase().includes(q));
  if(notesSort==='az' || notesSort==='za'){
    arr.sort((a,b)=>{
      const ta=(a.title||'').trim(), tb=(b.title||'').trim();
      if(!ta && !tb) return noteCreated(b)-noteCreated(a);
      if(!ta) return 1;  if(!tb) return -1;            // โน้ตไม่มีหัวข้อ → ไว้ล่างสุด
      const c=ta.localeCompare(tb,'th');
      return notesSort==='za' ? -c : c;
    });
  } else {
    arr.sort((a,b)=> notesSort==='old' ? noteCreated(a)-noteCreated(b) : noteCreated(b)-noteCreated(a));
  }
  setText('notesNote', q ? `${arr.length} / ${notesData.length} notes` : `${notesData.length} notes`);
  if(!notesData.length){ list.innerHTML='<div class="note-empty">ยังไม่มีโน้ต — เขียนหรือแปะลิงก์ด้านบนได้เลย</div>'; return; }
  if(!arr.length){ list.innerHTML='<div class="note-empty">ไม่พบโน้ตที่ค้นหา</div>'; return; }
  list.innerHTML=arr.map(n=>{
    if(n.id===notesEditing){
      return `<div class="note-card">
        <input class="note-title-input" id="noteEditTitle-${n.id}" value="${agEsc(n.title||'')}" placeholder="หัวข้อ (ไม่ใส่ก็ได้)">
        <textarea class="note-input" id="noteEdit-${n.id}" style="width:100%">${agEsc(n.text)}</textarea>
        <div class="note-foot"><span class="note-time">กำลังแก้ไข</span>
          <div class="note-acts">
            <button class="note-btn save" onclick="noteSave('${n.id}')"><i data-lucide="check"></i>บันทึก</button>
            <button class="note-btn" onclick="noteCancelEdit()"><i data-lucide="x"></i></button>
          </div></div></div>`;
    }
    const titleHtml = n.title ? `<div class="note-title"><i data-lucide="bookmark"></i>${agEsc(n.title)}</div>` : '';
    return `<div class="note-card">
      ${titleHtml}
      <div class="note-text">${noteLinkify(n.text)}</div>
      <div class="note-foot">
        <span class="note-times">
          <span class="note-time"><i data-lucide="calendar-plus"></i>สร้างเมื่อ ${noteTime(noteCreated(n))}</span>
          ${ (n.updated && n.created && n.updated > n.created+1) ? `<span class="note-edited"><i data-lucide="pencil"></i>แก้ไขล่าสุด ${noteTime(n.updated)}</span>` : '' }
        </span>
        <div class="note-acts">
          <button class="note-btn edit" onclick="noteEdit('${n.id}')"><i data-lucide="pencil"></i>แก้ไข</button>
          <button class="note-btn del" onclick="noteDelete('${n.id}')"><i data-lucide="trash-2"></i></button>
        </div></div></div>`;
  }).join('');
  if(window.lucide) lucide.createIcons();
}

function noteEdit(id){ notesEditing=id; drawNotes(); }
function noteCancelEdit(){ notesEditing=null; drawNotes(); }

async function noteAdd(){
  const ta=document.getElementById('noteNew'); const text=ta.value.trim();
  const ti=document.getElementById('noteNewTitle'); const title=ti.value.trim();
  if(!text && !title) return;
  ta.value=''; ti.value='';
  if(MODE==='local'){ await fetch('/api/notes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title,text})}); loadNotes(); }
  else { const t=Math.floor(Date.now()/1000); await db.collection('notes').add({title,text,updated:t,created:t}); }
}

async function noteSave(id){
  const text=document.getElementById('noteEdit-'+id).value.trim();
  const title=(document.getElementById('noteEditTitle-'+id)?.value||'').trim();
  notesEditing=null;
  if(MODE==='local'){ await fetch('/api/notes/'+id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title,text})}); loadNotes(); }
  else { await db.collection('notes').doc(id).set({title,text,updated:Math.floor(Date.now()/1000)},{merge:true}); }
}

async function noteDelete(id){
  if(!(await showConfirm({title:'ลบโน้ต?', msg:'ลบโน้ตนี้ออกถาวร?', confirmText:'ลบ', danger:true}))) return;
  if(MODE==='local'){ await fetch('/api/notes/'+id+'/delete',{method:'POST'}); loadNotes(); }
  else { await db.collection('notes').doc(id).delete(); }
}

// ─── status cards ─────────────────────────────────────────────────────────────

// อัปเดตวงแหวน % การใช้งาน (pathLength=100 → dasharray เป็นเปอร์เซ็นต์ตรง ๆ)
function setRing(id, pct, color){
  const el=document.getElementById(id); if(!el) return;
  const p=Math.max(0,Math.min(100,pct||0));
  el.style.strokeDasharray = `${p.toFixed(1)} 100`;
  if(color) el.style.stroke = color;
}

// ไล่สีต่อเนื่องตามค่า — interpolate ระหว่าง stops [[value,hex],...] (เรียงน้อย→มาก)
function _hx(h){ h=h.replace('#',''); return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)]; }
function rampColor(v, stops){
  if(v<=stops[0][0]) return stops[0][1];
  const last=stops[stops.length-1];
  if(v>=last[0]) return last[1];
  for(let i=0;i<stops.length-1;i++){
    const [v0,c0]=stops[i], [v1,c1]=stops[i+1];
    if(v>=v0 && v<=v1){
      const t=(v-v0)/(v1-v0), a=_hx(c0), b=_hx(c1);
      const m=k=>Math.round(a[k]+(b[k]-a[k])*t).toString(16).padStart(2,'0');
      return '#'+m(0)+m(1)+m(2);
    }
  }
  return last[1];
}
// คงสีประจำการ์ดตอนค่าต่ำ แล้วเฟด → ส้ม → แดง ตอนค่าสูง (temp ใช้ °C, ที่เหลือใช้ %)
const RING_RAMP = {
  temp: [[55,C.ok],   [62,C.warn], [72,C.accent], [80,C.danger]],   // Pi 5 (ลดสปีดเองที่ 80°C)
  cpu:  [[0, C.info], [55,C.accent], [80,C.danger]],
  ram:  [[0, C.purple],[60,C.accent], [82,C.danger]],
  disk: [[0, C.warn], [72,C.accent], [92,C.danger]],
};

// บรรทัดล่างการ์ด RAM/Disk: "ใช้ 890 MB · ว่าง 3.1 GB"
// ค่าเป็น MB · ตั้งแต่ 1024 MB แสดงเป็น GB · GB ≥100 ไม่มีทศนิยม · ไม่มีค่าใช้ (server เก่า) = "ว่าง …" อย่างเดียว
function usedFreeText(usedMb, freeMb){
  const f = v => v>=1024 ? [(v/1024>=100 ? Math.round(v/1024) : (v/1024).toFixed(1)), 'GB'] : [Math.round(v), 'MB'];
  const [fv, fu] = f(freeMb||0);
  if(usedMb==null) return `ว่าง ${fv} ${fu}`;
  const [uv, uu] = f(usedMb);
  return `ใช้ ${uv} ${uu} · ว่าง ${fv} ${fu}`;          // ใส่หน่วยทั้งสองค่าเสมอ (user ขอ)
}

function updateCards(d){
  if(!d) return;
  // ป้าย/สีการ์ดใช้เกณฑ์ Pi 5 เดียวกับ Telegram + Health Score: <60 ปกติ · 60 เริ่มอุ่น · 70 อุ่น · 80 ร้อนมาก
  const tc = d.temp>=80?C.danger:d.temp>=70?C.accent:d.temp>=60?C.warn:C.ok;
  const tempEl = document.getElementById('sTemp');
  tempEl.innerHTML = d.temp.toFixed(1)+'°<span class="unit-c">C</span>';   // C ตัวเล็ก เข้าชุดกับป้าย SSD xx°C
  tempEl.style.color = tc;
  document.querySelector('.sc-temp .sc-bar').style.background = tc;
  setRing('sTempRing', d.temp/90*100, rampColor(d.temp, RING_RAMP.temp));   // temp เทียบสเกล 0–90°C
  const st = d.temp>=80?'🔥 ร้อนมาก!':d.temp>=70?'⚠️ อุ่น':d.temp>=60?'🟡 เริ่มอุ่น':'✅ ปกติ';
  document.getElementById('sTempSub').textContent = st;
  // SSD M.2 (Micron 2500 เตือนที่ 83°C) — เขียวปกติ · เหลือง ≥60 · แดง ≥70
  const ssd = document.getElementById('sSsd');
  if(ssd){
    if(d.nvme_c==null){ ssd.hidden = true; }
    else {
      const sc = d.nvme_c>=70?C.danger:d.nvme_c>=60?C.warn:C.ok;
      ssd.style.setProperty('--ssd-c', sc);
      ssd.innerHTML = `SSD <b>${Math.round(d.nvme_c)}°C</b>`;
      ssd.hidden = false;
    }
  }

  const cpuC = d.cpu>=80?C.danger:d.cpu>=50?C.accent:C.info;
  // ความเร็ว CPU ตอนนี้ (governor ondemand ลดเองตอนว่าง) แทนคำ Processing เดิม
  const clk = document.getElementById('sCpuClk');
  if(clk){ const mhz = d.throttle && d.throttle.clock_mhz;
    clk.textContent = mhz ? (mhz/1000).toFixed(1)+' GHz' : ''; }
  // กำลังไฟตอนนี้ (W) ป้ายเล็กแบบเดียวกับ SSD — เขียว <4 W ว่าง · ฟ้า <7 W ทำงาน · เหลือง ≥7 W หนัก
  const pw = document.getElementById('sPow');
  if(pw){
    if(d.power_w==null){ pw.hidden = true; }
    else {
      pw.style.setProperty('--ssd-c', d.power_w>=7?C.warn:d.power_w>=4?C.info:C.ok);
      pw.innerHTML = `Power <b>${d.power_w.toFixed(1)} W</b>`;   // มีคำนำหน้าแบบป้าย SSD
      pw.hidden = false;
    }
  }
  document.getElementById('sCpu').textContent = d.cpu.toFixed(1)+'%';
  document.getElementById('sCpu').style.color = cpuC;
  document.querySelector('.sc-cpu .sc-bar').style.background = cpuC;
  setRing('sCpuRing', d.cpu, rampColor(d.cpu, RING_RAMP.cpu));

  const ramC = d.ram>=80?C.danger:d.ram>=60?C.accent:C.purple;
  document.getElementById('sRam').textContent = d.ram.toFixed(1)+'%';
  document.getElementById('sRam').style.color = ramC;
  document.querySelector('.sc-ram .sc-bar').style.background = ramC;
  document.getElementById('sRamSub').textContent = usedFreeText(d.ram_used_mb, d.ram_free_mb);
  setRing('sRamRing', d.ram, rampColor(d.ram, RING_RAMP.ram));

  const diskC = d.disk>=90?C.danger:d.disk>=70?C.accent:C.warn;
  document.getElementById('sDisk').textContent = d.disk.toFixed(1)+'%';
  document.getElementById('sDisk').style.color = diskC;
  document.querySelector('.sc-disk .sc-bar').style.background = diskC;
  document.getElementById('sDiskSub').textContent = usedFreeText(d.disk_used_gb!=null ? d.disk_used_gb*1024 : null, d.disk_free_gb*1024);
  setRing('sDiskRing', d.disk, rampColor(d.disk, RING_RAMP.disk));

  if(d.uptime) document.getElementById('iUptime').textContent = uptimeFmt(d.uptime);
  if(d.model)    setText('iModel', shortModel(d.model));
  if(d.hostname) setText('iHostname', d.hostname);
  if(d.ip)       setText('iIP', d.ip);
  if(d.down_kbps!=null || d.up_kbps!=null)
    setText('iSpeed', `↓ ${fmtSpeed(d.down_kbps||0)} · ↑ ${fmtSpeed(d.up_kbps||0)}`);

  // Power / Throttle (เฉพาะ Pi) — undervoltage/throttle เป็นต้นเหตุยอดฮิตที่ทำ Pi รวน
  const tRow=document.getElementById('iPowerRow'), tEl=document.getElementById('iPower');
  if(tRow && tEl){
    const t=d.throttle;
    if(!t){ tRow.style.display='none'; }
    else {
      tRow.style.display='';
      const extra=[];
      // กำลังไฟชิป/บอร์ดจาก PMIC (Pi 5) — ไม่รวม SSD/พัดลม/USB ที่ดึง 5V ตรง · ว่าง ~2.5–3 W
      if(d.power_w!=null)   extra.push(d.power_w.toFixed(1)+' W');
      if(t.volts!=null)     extra.push(t.volts.toFixed(2)+'V');
      if(t.clock_mhz!=null) extra.push((t.clock_mhz/1000).toFixed(1)+' GHz');
      const sub=extra.length?` <span style="color:var(--dim);font-size:.82em;margin-left:5px">${extra.join(' · ')}</span>`:'';
      const flags=o=>{const a=[]; if(o.undervoltage)a.push('ไฟไม่พอ'); if(o.throttled||o.freq_capped)a.push('ลดสปีด'); if(o.soft_temp)a.push('ร้อนเกิน'); return a;};
      const nowBad=flags(t.now), pastBad=flags(t.past);
      if(nowBad.length)       tEl.innerHTML=`<b style="color:${C.danger}">⚠ ${nowBad.join(', ')}</b>${sub}`;
      else if(pastBad.length) tEl.innerHTML=`<b style="color:${C.warn}">เคย: ${pastBad.join(', ')}</b>${sub}`;
      else                    tEl.innerHTML=`<b style="color:${C.ok}">ปกติ</b>${sub}`;
    }
  }

  // รอบพัดลม (Pi 5 Active Cooler) — ซ่อนแถวถ้าเครื่องไม่มีพัดลมที่อ่านรอบได้ (Pi 4)
  const fRow=document.getElementById('iFanRow'), fEl=document.getElementById('iFan');
  if(fRow && fEl){
    const rpm=d.fan_rpm;
    if(rpm==null){ fRow.style.display='none'; }
    else {
      fRow.style.display='';
      const lab = rpm===0 ? 'หยุด' : rpm<4000 ? 'เบา' : rpm<7000 ? 'กลาง' : 'แรง';
      const col = rpm===0 ? C.ok : rpm<4000 ? C.ok : rpm<7000 ? C.info : C.warn;
      fEl.innerHTML = rpm===0
        ? `<b style="color:${col}">${lab}</b><span style="color:var(--dim);font-size:.82em;margin-left:5px">0 RPM</span>`
        : `<b style="color:${col}">${rpm.toLocaleString()} RPM</b><span style="color:var(--dim);font-size:.82em;margin-left:5px">${lab}</span>`;
    }
  }

  const now = new Date();
  document.getElementById('iLastSeen').textContent =
    `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  window.lastData = d;
  if(typeof updateBell==='function') updateBell();
  const H = healthScore(d);
  if(H!=null){
    const hs=H.score, el=document.getElementById('iHealth');
    if(el){ const lab=hs>=85?'ดีมาก':hs>=70?'ดี':hs>=50?'พอใช้':'ควรเช็ก';
      const col=hs>=85?C.ok:hs>=70?C.info:hs>=50?C.warn:C.danger;
      const why=H.why.join(' · ');
      el.title = H.why.length ? 'โดนหักคะแนน: '+H.why.join(', ') : 'ไม่มีปัญหาที่ต้องหักคะแนน';
      el.innerHTML=`<b style="color:${col}">${hs}</b><span style="color:var(--dim);font-size:.82em;margin-left:6px">${lab}</span>`
        + (why?`<span class="hs-why" style="color:${C.warn}">${agEsc(why)}</span>`:''); }
  }
  netPush(d);
  if(currentPanel==='system') renderNetChart();
}

// ─── Network throughput (live) — กราฟ in/out บนหน้า Usage ────────────────────────

const NET = { down:[], up:[], t:[], MAX:40 };        // buffer วนสำหรับกราฟสด (เก็บ ≤40 จุด)
function netPush(d){
  if(!d) return;
  const n=new Date(), lbl=`${pad(n.getHours())}:${pad(n.getMinutes())}:${pad(n.getSeconds())}`;
  NET.down.push(d.down_kbps||0); NET.up.push(d.up_kbps||0); NET.t.push(lbl);
  ['down','up','t'].forEach(k=>{ while(NET[k].length>NET.MAX) NET[k].shift(); });
}
function netFade(el,color){
  const ctx=el.getContext('2d'); const h=el.clientHeight||el.height||60;
  const g=ctx.createLinearGradient(0,0,0,h);
  g.addColorStop(0,color+'55'); g.addColorStop(1,color+'08'); return g;
}
function renderNetChart(){
  const id='netTsChart', el=document.getElementById(id); if(!el) return;
  if(charts[id]){ const c=charts[id]; c.data.labels=NET.t.slice();
    c.data.datasets[0].data=NET.down.slice(); c.data.datasets[1].data=NET.up.slice(); c.update('none'); return; }
  charts[id]=new Chart(el,{type:'line',
    data:{labels:NET.t.slice(),datasets:[
      {label:'Download',data:NET.down.slice(),borderColor:C.info,backgroundColor:netFade(el,C.info),
        borderWidth:2,fill:true,tension:.3,pointRadius:0},
      {label:'Upload',  data:NET.up.slice(),  borderColor:C.ok,  backgroundColor:netFade(el,C.ok),
        borderWidth:2,fill:true,tension:.3,pointRadius:0},
    ]},
    options:{responsive:true,maintainAspectRatio:false,animation:false,interaction:{intersect:false,mode:'index'},
      scales:{x:{grid:{display:false},ticks:{color:C.dim,font:{size:11},maxTicksLimit:6,maxRotation:0}},
              y:{grid:{color:C.grid},grace:'10%',ticks:{color:C.dim,font:{size:11},maxTicksLimit:5,callback:v=>fmtSpeed(v)}}},
      plugins:{legend:{display:false},datalabels:{display:false},
        tooltip:{enabled:true,callbacks:{label:ctx=>` ${ctx.dataset.label}: ${fmtSpeed(ctx.parsed.y||0)}`}}}}});
}
function destroyNetChart(){ if(charts['netTsChart']){ charts['netTsChart'].destroy(); delete charts['netTsChart']; } }

// ─── AdGuard widget ─────────────────────────────────────────────────────────────

let agProtection=false, agEverSeen=false, agLoaded=false, currentPanel='temp';

// การ์ด AdGuard โชว์เฉพาะหน้า dashboard (แท็บ "อุณหภูมิ")
function applyAdguardVisibility(){
  document.getElementById('adguardCard').style.display = (currentPanel==='temp') ? '' : 'none';
  document.getElementById('airconCard').style.display = (currentPanel==='temp' && acSeen) ? '' : 'none';
}

// ─── AJPAO Home widget (:5100 บน Pi เครื่องเดียวกัน, LAN เท่านั้น) ─────────────
let acSeen=false;
// LAN: Pi เครื่องเดียวกับหน้านี้ · Cloud (web.app): ใช้ IP ของ Pi ในบ้าน (เปิดได้เฉพาะตอนอยู่ใน Wi-Fi บ้าน)
const AC_URL = /^(\d+\.){3}\d+$|\.local$|^localhost$/.test(location.hostname) ? `http://${location.hostname}:5100` : 'http://192.168.1.252:5100';
async function pollAircon(){
  try{
    const d = await fetch(`${AC_URL}/api/public/summary`, {cache:'no-store'}).then(r=>r.json());
    acSeen = true;
    const r = d.reading || {};
    setText('acTemp', r.temp!=null ? `${r.temp}°C` : '--');
    setText('acHum',  r.humidity!=null ? `${r.humidity}%` : '--');
    const on = d.ac && d.ac.P===1;
    setText('acState', on ? `ON · ${d.ac.T}°` : 'OFF');
    setText('acSub', d.auto ? `Auto: ${d.auto.name} ถึง ${d.auto.end.slice(11,16)}` : 'Air Conditioner');
    document.getElementById('acIco').className = 'ag-ico ' + (on ? 'ac-on' : 'ac-off');
    document.getElementById('acOpen').href = AC_URL + '/';
  }catch(e){ acSeen = false; }
  applyAdguardVisibility();
}

// สลับ 3 สถานะของการ์ด: skeleton (กำลังโหลด) / data (มีข้อมูล) / offline (ติดต่อไม่ได้)
function setAgState(which){
  const sk=document.getElementById('agSkeleton');
  const body=document.getElementById('agBody');
  const off=document.getElementById('agOffline');
  if(sk)   sk.style.display   = which==='skeleton' ? '' : 'none';
  if(body) body.style.display = which==='data'     ? '' : 'none';
  if(off)  off.style.display  = which==='offline'  ? 'flex' : 'none';
}

function updateAdguard(ag){
  agLoaded = true;
  applyAdguardVisibility();

  if(!ag){                                  // ติดต่อ AdGuard ไม่ได้ / Offline → ซ่อน skeleton แสดงเตือน
    setAgState('offline');
    document.getElementById('agDot').className='ag-dot off';
    setText('agStatusText','OFFLINE');
    if(window.lucide) lucide.createIcons();
    return;
  }

  agEverSeen=true;
  setAgState('data');                       // มีข้อมูลแล้ว → ซ่อน skeleton แสดงข้อมูลจริง
  const total   = ag.dns_queries || 0;
  const blocked = ag.blocked_filtering || 0;
  const rate    = total>0 ? (blocked/total*100) : 0;   // Block Rate = (blocked / total) × 100
  setText('agTotal',   total.toLocaleString());
  setText('agBlocked', blocked.toLocaleString());
  setText('agRate',    rate.toFixed(1)+'%');

  agProtection = !!ag.protection_enabled;
  const st = document.getElementById('agState');
  st.innerHTML = agProtection
    ? '<i data-lucide="shield-check"></i>Active'
    : '<i data-lucide="pause-circle"></i>Paused';
  st.className = 'ag-protect-state '+(agProtection?'active':'paused');
  document.getElementById('agDot').className = 'ag-dot '+(agProtection?'on':'off');
  setText('agStatusText', agProtection ? 'Protection ON' : 'Protection OFF');
  document.getElementById('agToggleBtn').innerHTML =
    agProtection ? '<i data-lucide="power"></i>Disable' : '<i data-lucide="power"></i>Enable';
  renderAgTops(ag);
  if(window.lucide) lucide.createIcons();
}

function agEsc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

function renderAgTop(id, arr, key){
  const el=document.getElementById(id);
  if(!el) return;
  if(!arr || !arr.length){ el.innerHTML='<div class="ag-top-empty">No data available</div>'; return; }
  el.innerHTML = arr.map((it,i)=>{
    const name=agEsc(it[key]||'-'), count=(it.count||0).toLocaleString();
    return `<div class="ag-top-row"><span class="ag-top-rank">${i+1}</span>`
      +`<span class="ag-top-name" title="${name}">${name}</span>`
      +`<span class="ag-top-count">${count}</span></div>`;
  }).join('');
}

function renderAgTops(ag){
  renderAgTop('agTopBlocked', ag.top_blocked, 'domain');
  renderAgTop('agTopQueries', ag.top_queries, 'domain');
  renderAgTop('agTopClients', ag.top_clients, 'client');
}

// เปิด/ปิด protection — LAN ยิง API ตรง / Cloud เขียน command doc (ต้องล็อกอิน PIN แล้ว)
async function agControl(enabled, duration){
  if(MODE==='local'){
    try{
      const d=await fetch('/api/adguard/protection',{method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({enabled, duration:duration||0})}).then(r=>r.json());
      if(!d.ok){ toast('AdGuard: '+(d.error||'ทำคำสั่งไม่สำเร็จ'),'error'); return; }
      if(d.adguard){ updateAdguard(d.adguard); toast('อัปเดต AdGuard แล้ว','ok'); }
    }catch(e){ toast('error: '+(e?.message||e),'error'); }
  } else {
    try{
      const user=requireCloudUser();
      await db.collection('commands').doc('adguard').set({
        enabled, duration:duration||0,
        requested_at:firebase.firestore.FieldValue.serverTimestamp(),
        requested_by:'cloud (PIN)', handled:false,
      });
      toast('ส่งคำสั่งแล้ว — Pi จะอัปเดตภายใน ~15 วินาที','info');
    }catch(e){ toast('error: '+(e?.message||e),'error'); }
  }
}
function agToggle(){ agControl(!agProtection, 0); }
function agPause5(){ agControl(false, 300000); }   // ปิดชั่วคราว 5 นาที

// ─── panel switcher ───────────────────────────────────────────────────────────

const panelLoaded = {};

// แท็บ ↔ #hash ใน URL (ใช้ชื่อตามปุ่ม) — refresh แล้วยังอยู่แท็บเดิม และแชร์/บุ๊กมาร์กแท็บได้
const PANEL_HASH = {temp:'dashboard', system:'usage', monthly:'monthly', history:'history',
                    device:'system', terminal:'terminal', files:'files', notes:'notes'};

function panelBtn(name){
  return document.querySelector(`.sn-btn[onclick*="switchPanel('${name}'"]`);
}

function openPanelFromHash(){
  const want = decodeURIComponent(location.hash.slice(1)).toLowerCase();
  const name = Object.keys(PANEL_HASH).find(k => PANEL_HASH[k] === want);
  const btn = name && panelBtn(name);
  if(btn && name !== currentPanel) switchPanel(name, btn);
}

window.addEventListener('hashchange', openPanelFromHash);

function switchPanel(name, btn){
  const h = PANEL_HASH[name];
  if(h && location.hash !== '#'+h) history.replaceState(null, '', '#'+h);
  document.querySelectorAll('.sn-btn').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.s-panel').forEach(p=>p.classList.remove('active'));
  document.getElementById('panel-'+name).classList.add('active');

  currentPanel = name;
  const dh=document.getElementById('dashHead');
  if(dh) dh.style.display = (name==='temp') ? '' : 'none';   // dashboard head โชว์เฉพาะแท็บ "อุณหภูมิ"
  applyAdguardVisibility();   // โชว์ AdGuard เฉพาะแท็บ "อุณหภูมิ"

  if(deviceTimer){ clearInterval(deviceTimer); deviceTimer=null; }
  if(bbTimer){ clearInterval(bbTimer); bbTimer=null; }

  if(!panelLoaded[name]){
    panelLoaded[name]=true;
    if(name==='system'){ loadUsageCompare(); loadDatePanel('system'); }
    else if(name==='monthly'){ loadMonthlyCompare(); loadMonthly(); }
    else if(name==='history'){ setupHistory(); loadDatePanel('temp'); }   // history = range trends + อุณหภูมิรายชั่วโมง/วัน
    else if(name==='device'){ loadBlackbox(); loadDevice(); loadServices(); loadReboots(); }
    else if(name==='terminal') setupTerminal();
    else if(name==='files') setupFiles();
    else if(name==='notes') setupNotes();
  } else if(name==='device'){
    loadBlackbox(); loadDevice(); loadServices(); loadReboots();
  } else if(name==='files'){
    setupFiles();
  } else if(name==='notes'){
    setupNotes();
  }

  if(name==='system') renderNetChart();   // กราฟ throughput สด — วาด/อัปเดตทันทีที่เปิดหน้า Usage

  if(name==='device' && MODE==='local'){
    deviceTimer = setInterval(loadDevice, 5000);   // refresh speed/processes สด
  }
  if(name==='device'){
    // heartbeat เต้นทุก 60s อยู่แล้ว — 20s พอให้เห็นว่ามันหยุดเต้นเร็ว ๆ โดยไม่เรียกถี่เกิน
    bbTimer = setInterval(loadBlackbox, 20000);
  }
  if(name==='terminal' && MODE==='local'){
    const t=document.getElementById('termIn'); if(t && !t.disabled) t.focus();
  }
}

// ─── reboot ────────────────────────────────────────────────────────────────────

let pendingAction = 'reboot';

const POWER = {
  reboot:   { icon:'⚠️',  title:'ยืนยัน Reboot?',  btn:'ยืนยัน Reboot',
              subLocal:'Raspberry Pi จะ Restart และใช้เวลาประมาณ 1-2 นาทีกว่าจะกลับมา',
              subCloud:'ต้อง login ก่อนถึงจะสั่ง Reboot ได้ — Pi จะ Restart และใช้เวลา 1-2 นาที' },
  shutdown: { icon:'⏻',   title:'ยืนยัน Shutdown?', btn:'ยืนยัน Shutdown',
              subLocal:'Raspberry Pi จะปิดเครื่อง — ต้องไปกดเปิดที่เครื่องเองถึงจะกลับมา ⚠️',
              subCloud:'ต้อง login ก่อนถึงจะสั่ง Shutdown ได้ — Pi จะปิดเครื่อง (ต้องเปิดเองที่เครื่อง)' },
};

function confirmPower(action){
  pendingAction = action;
  const p = POWER[action];
  document.getElementById('modalIcon').textContent = p.icon;
  document.getElementById('modalTitle').textContent = p.title;
  document.getElementById('modalConfirm').textContent = p.btn;
  document.getElementById('rebootMsg').textContent = MODE==='cloud' ? p.subCloud : p.subLocal;
  document.getElementById('rebootModal').classList.add('open');
}
function closeModal(){ document.getElementById('rebootModal').classList.remove('open'); }
document.getElementById('rebootModal').addEventListener('click',e=>{ if(e.target===e.currentTarget) closeModal(); });
document.getElementById('settingsModal').addEventListener('click',e=>{ if(e.target===e.currentTarget) closeSettings(); });
document.getElementById('alertsModal').addEventListener('click',e=>{ if(e.target===e.currentTarget) closeAlerts(); });

async function doPower(){
  closeModal();
  const action = pendingAction;
  const btn = document.getElementById(action==='shutdown'?'shutdownBtn':'rebootBtn');
  const orig = btn.innerHTML;
  btn.textContent = '… '+action; btn.disabled = true;
  try {
    if(MODE==='local'){
      await fetch('/api/'+action,{method:'POST'});
    } else {
      requireCloudUser();
      await db.collection('commands').doc(action).set({
        requested_at: firebase.firestore.FieldValue.serverTimestamp(),
        requested_by: 'cloud (PIN)', handled:false,
      });
    }
  } catch(e){
    toast('สั่ง '+action+' ไม่สำเร็จ: '+(e?.message||e),'error');
    btn.innerHTML = orig; btn.disabled = false;
  }
}

// ─── init ─────────────────────────────────────────────────────────────────────

async function detectMode(){
  try {
    const r = await fetch('/api/ping',{cache:'no-store'});
    if(r.ok){
      const d = await r.json();
      if(d && d.local) return 'local';
    }
  } catch(e){}
  return 'cloud';
}

// ─── login gate (LAN) ──────────────────────────────────────────────────────────

let _pinBuf = '';       // ตัวเลขที่กดอยู่
let _pinLock = false;   // กันกดซ้ำระหว่างเช็ค PIN

function showLogin(){
  const g = document.getElementById('loginGate');
  g.style.display = 'flex';
  _pinBuf=''; _pinLock=false; renderPin();
  document.getElementById('loginErr').textContent='';
  const pad = document.getElementById('pinPad');
  if(pad && !pad._wired){
    // iPhone: click ต้องรอ Safari ดูว่าแตะสองครั้ง (ซูม) ไหม -> กดเลขเร็ว ๆ หน่วง/ไม่ติด (30 ต.ค. 2026)
    // -> รับตอนนิ้วแตะ (pointerdown) · click เหลือไว้เฉพาะกดผ่านคีย์บอร์ด (Enter/Space บนปุ่ม = detail 0)
    pad.addEventListener('pointerdown', e=>{
      const b=e.target.closest('.pin-key'); if(!b || b.disabled) return;
      e.preventDefault();
      b.classList.add('hit'); setTimeout(()=>b.classList.remove('hit'), 120);   // แทน :active
      pinInput(b.dataset.d);
    });
    pad.addEventListener('click', e=>{
      const b=e.target.closest('.pin-key'); if(b && e.detail===0) pinInput(b.dataset.d);
    });
    pad._wired=true;
  }
  if(!document._pinKeys){
    document.addEventListener('keydown', e=>{
      if(document.getElementById('loginGate').style.display!=='flex') return;
      if(e.key>='0' && e.key<='9') pinInput(e.key);
      else if(e.key==='Backspace'){ e.preventDefault(); pinInput('del'); }
      else if(e.key==='Escape') pinInput('clr');
    });
    document._pinKeys=true;
  }
}
function hideLogin(){ document.getElementById('loginGate').style.display='none'; }

function renderPin(shake){
  document.querySelectorAll('#pinDots .pin-dot').forEach((d,i)=>d.classList.toggle('on', i<_pinBuf.length));
  if(shake){
    const w=document.getElementById('pinDots');
    w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake');
  }
}

function pinInput(d){
  if(_pinLock) return;
  if(d==='clr'){ _pinBuf=''; renderPin(); return; }
  if(d==='del'){ _pinBuf=_pinBuf.slice(0,-1); renderPin(); return; }
  if(!/^[0-9]$/.test(d) || _pinBuf.length>=4) return;
  _pinBuf += d;
  document.getElementById('loginErr').textContent='';
  renderPin();
  if(_pinBuf.length===4) doLogin();
}

async function doLogin(){
  const err = document.getElementById('loginErr');
  _pinLock = true;
  try {
    const r = await fetch('/api/login',{
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({password:_pinBuf}),
    });
    if(r.ok){ hideLogin(); startLocal(); return; }
    const d=await r.json().catch(()=>({}));
    err.textContent = d.error || 'PIN ไม่ถูกต้อง';
    _pinBuf=''; renderPin(true); _pinLock=false;
  } catch(e){ err.textContent='เชื่อมต่อไม่ได้'; _pinBuf=''; renderPin(true); _pinLock=false; }
}

async function doLogout(){
  if(MODE==='cloud' && auth){ try{ await auth.signOut(); }catch(e){} location.reload(); return; }
  try { await fetch('/api/logout',{method:'POST'}); } catch(e){}
  location.reload();
}

// ─── security: sessions (LAN เท่านั้น) ───────────────────────────────────────────
async function loadSecurity(){
  const row=document.getElementById('secRow'); if(!row) return;
  if(MODE!=='local'){ row.style.display='none'; return; }
  row.style.display='';
  document.getElementById('secHint').textContent='';
  loadSessions();
}
async function loadSessions(){
  const el=document.getElementById('secSessions'); if(!el) return;
  try{
    const ss=(await fetch('/api/sessions').then(r=>r.json())).sessions||[];
    if(!ss.length){ el.innerHTML='<div class="proc-empty">—</div>'; return; }
    el.innerHTML=ss.map(s=>{
      const dev=(s.ua||'').replace(/\(.*?\)/g,'').slice(0,40).trim()||'unknown';
      return `<div class="sess-row ${s.current?'cur':''}">
        <div class="sess-main"><div class="sess-ip">${s.ip||'?'} ${s.current?'<span class="sess-cur-badge">อุปกรณ์นี้</span>':''}</div>
        <div class="sess-meta">${dev} · ล่าสุด ${(s.last_seen||'').slice(5,16)}</div></div>
        ${s.current?'':`<button class="sess-revoke" title="เพิกถอน" onclick="revokeSession('${s.sid}')"><i data-lucide="x"></i></button>`}
      </div>`;
    }).join('');
    if(window.lucide) lucide.createIcons();
  }catch(e){ el.innerHTML='<div class="proc-empty">โหลดไม่สำเร็จ</div>'; }
}
async function revokeSession(sid){
  try{ await fetch('/api/sessions/revoke',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sid})}); loadSessions(); }catch(e){}
}
async function revokeOthers(){
  try{ await fetch('/api/sessions/revoke',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({all:true})}); loadSessions(); toast('ออกจากระบบอุปกรณ์อื่นแล้ว','ok'); }catch(e){}
}

// ─── login gate (Cloud — PIN 6 หลัก, Pi เป็นผู้ตรวจ) ───────────────────────────────
// 1) signInAnonymously  2) เขียน pinLogin/{anon uid} = {pin, ts}
// 3) Pi ตรวจ PIN แล้วตอบที่ pinResult/{anon uid}  4) PIN ถูก → signInWithCustomToken (owner, claim mon)
// หน้าเว็บไม่รู้ PIN จริง/ไม่ตรวจ PIN เอง และไม่ได้สิทธิ์อะไรจนกว่า Pi จะออก token ให้ (ดู cloud_pin.py + firestore.rules)

const CLOUD_PIN_LEN = 6;
const CLOUD_PIN_WAIT = 20000;   // ms — รอ Pi ตอบ (ปกติ 1–3 วิ)
let cloudPinBusy = false;

async function isCloudOwner(user){
  if(!user || user.isAnonymous) return false;
  try { return (await user.getIdTokenResult()).claims.mon === true; } catch(e){ return false; }
}
function requireCloudUser(){
  const u = auth && auth.currentUser;
  if(!u || u.isAnonymous) throw new Error('ยังไม่ได้เข้าสู่ระบบ — ใส่ PIN ก่อน');
  return u;
}

function showCloudLogin(){
  const g = document.getElementById('cloudGate');
  g.style.display = 'flex';
  const inp = document.getElementById('cloudPin');
  if(!inp._wired){
    inp.addEventListener('input', ()=>{
      const v = inp.value.replace(/\D/g,'').slice(0, CLOUD_PIN_LEN);
      if(v !== inp.value) inp.value = v;
      renderCloudPin();
      document.getElementById('cloudErr').textContent = '';
      if(v.length === CLOUD_PIN_LEN) doCloudPin();
    });
    document.getElementById('cloudPinForm').addEventListener('submit', e=>{ e.preventDefault(); doCloudPin(); });
    document.getElementById('cloudPinDots').addEventListener('click', ()=>inp.focus());
    inp._wired = true;
  }
  renderCloudPin();
  setTimeout(()=>{ try{ inp.focus(); }catch(e){} }, 60);
}
function hideCloudLogin(){ document.getElementById('cloudGate').style.display='none'; }

function renderCloudPin(shake){
  const n = document.getElementById('cloudPin').value.length;
  document.querySelectorAll('#cloudPinDots .pin-dot').forEach((d,i)=>d.classList.toggle('on', i<n));
  document.getElementById('cloudPinBtn').disabled = cloudPinBusy || n !== CLOUD_PIN_LEN;
  if(shake){
    const w = document.getElementById('cloudPinDots');
    w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake');
  }
}

function setCloudPinBusy(on, msg){
  cloudPinBusy = on;
  const inp = document.getElementById('cloudPin');
  inp.readOnly = on;
  document.getElementById('cloudPinStatus').textContent = msg || '';
  renderCloudPin();
}

// ส่ง PIN ให้ Pi ตรวจ — คืนผลที่ Pi เขียนไว้ใน pinResult/{uid}
function askPiForToken(uid, pin){
  return new Promise((resolve, reject)=>{
    let unsub = ()=>{};
    const timer = setTimeout(()=>{ unsub(); reject(new Error('timeout')); }, CLOUD_PIN_WAIT);
    const fail = e=>{ clearTimeout(timer); unsub(); reject(e); };
    unsub = db.collection('pinResult').doc(uid).onSnapshot(s=>{
      if(s.exists){ clearTimeout(timer); unsub(); resolve(s.data()); }
    }, fail);
    db.collection('pinLogin').doc(uid).set({
      pin, ts: firebase.firestore.FieldValue.serverTimestamp(),
    }).catch(fail);
  });
}

async function doCloudPin(){
  const inp = document.getElementById('cloudPin');
  const err = document.getElementById('cloudErr');
  const pin = inp.value;
  if(cloudPinBusy || !/^\d{6}$/.test(pin)) return;
  err.textContent = '';
  setCloudPinBusy(true, 'กำลังตรวจ PIN กับ Pi…');
  let res = null;
  try {
    if(auth.currentUser) await auth.signOut();          // เริ่มจากบัญชี anonymous ใหม่ทุกครั้ง
    const cred = await auth.signInAnonymously();
    res = await askPiForToken(cred.user.uid, pin);
    if(res && res.ok && res.token){
      await auth.signInWithCustomToken(res.token);     // onAuthStateChanged จะเปิด dashboard ต่อเอง
      inp.value = '';
      setCloudPinBusy(false);
      return;
    }
  } catch(e){
    const code = e && (e.code || e.message);
    res = { error: code==='timeout'
      ? 'Pi ไม่ตอบ — อาจออฟไลน์อยู่ ลองใหม่ภายหลังหรือเข้าผ่าน LAN'
      : code==='auth/operation-not-allowed' ? 'ยังไม่ได้เปิด Anonymous sign-in ในโปรเจกต์'
      : code==='auth/network-request-failed' ? 'เชื่อมต่ออินเทอร์เน็ตไม่ได้'
      : 'เข้าสู่ระบบไม่สำเร็จ: '+(e?.message||e) };
  }
  try { if(auth.currentUser && auth.currentUser.isAnonymous) await auth.signOut(); } catch(e){}
  err.textContent = (res && res.error) || 'PIN ไม่ถูกต้อง';
  inp.value = '';
  setCloudPinBusy(false);
  renderCloudPin(true);
  try{ inp.focus(); }catch(e){}
}

// ─── start (per mode) ──────────────────────────────────────────────────────────

function startLocal(){
  document.getElementById('logoutBtn').style.display = 'inline-flex';
  const pollStatus = async () => {
    try {
      const d = await fetch('/api/status').then(r=>r.json());
      updateCards(d);
      updateAdguard(d.adguard);
    } catch(e){}
  };
  pollStatus();
  setInterval(pollStatus, 10000);
  pollAircon();
  setInterval(pollAircon, 30000);
  startDashboard();
  syncCloudSettings();
}

let cloudStarted = false;

function startCloud(){
  firebase.initializeApp(firebaseConfig);
  db = firebase.firestore();
  auth = firebase.auth();
  // ทดสอบกับ emulator: เปิด http://localhost:5002/?emu=1 (มีผลเฉพาะ localhost)
  if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('emu')){
    auth.useEmulator('http://127.0.0.1:9099');
    db.useEmulator('127.0.0.1', 8080);
  }
  // บังคับล็อกอินด้วย PIN ก่อนใช้งาน cloud — ผ่านเฉพาะ token ที่ Pi ออกให้ (claim mon)
  auth.onAuthStateChanged(async user=>{
    if(await isCloudOwner(user)){ hideCloudLogin(); startCloudData(); return; }
    if(user && !user.isAnonymous){ try{ await auth.signOut(); }catch(e){} return; }   // session Google เดิม
    showCloudLogin();
  });
}

function startCloudData(){
  document.getElementById('logoutBtn').style.display = 'inline-flex';
  if(cloudStarted) return;       // กัน onAuthStateChanged ยิงซ้ำ
  cloudStarted = true;
  db.collection('status').doc('latest').onSnapshot(doc=>{
    if(!doc.exists) return;
    const x=doc.data();
    cloudStatus = x;
    updateCards({
      temp:x.temp_c, cpu:x.cpu_pct, ram:x.ram_pct, disk:x.disk_pct,
      ram_free_mb:x.ram_free_mb, disk_free_gb:x.disk_free_gb, ram_used_mb:x.ram_used_mb, disk_used_gb:x.disk_used_gb, uptime:x.uptime,
      model:x.model, hostname:x.hostname, ip:x.ip,
      down_kbps:x.down_kbps, up_kbps:x.up_kbps, throttle:x.throttle, fan_rpm:x.fan_rpm, health:x.health, nvme_c:x.nvme_c, power_w:x.power_w,
    });
    updateAdguard(x.adguard);
    if(document.getElementById('panel-device').classList.contains('active') && MODE==='cloud')
      renderDeviceCloud();
  });
  startDashboard();
  syncCloudSettings();
}

function startDashboard(){
  applyAdguardVisibility();            // โชว์การ์ด AdGuard (skeleton) ทันทีระหว่างรอข้อมูล
  loadCompare();
  loadDash24();
  initAlerts();
  loadDatePanel('temp');
  panelLoaded['temp'] = true;
  setInterval(()=>{ loadCompare(); loadDash24(); loadAlertCfg(); }, 300000);   // refresh ทุก 5 นาที
  openPanelFromHash();                 // เปิดแท็บตาม #hash (เช่น #system) หลัง refresh
}

async function init(){
  syncChartColors();
  applyThemeIcon();
  MODE = await detectMode();
  const badge = document.getElementById('modeBadge');
  badge.innerHTML = MODE==='local' ? '<i data-lucide="network"></i>LAN Mode' : '<i data-lucide="cloud"></i>Cloud Mode';
  if(window.lucide) lucide.createIcons();
  badge.className = 'mode-badge '+MODE;
  const piStat = document.getElementById('iPiStatus');
  if(piStat) piStat.innerHTML = '<span class="live-dot"></span>Online ('+(MODE==='local'?'LAN':'Cloud')+' Mode)';

  const today = todayStr();
  ['tempDate','sysDate'].forEach(id=>{ const el=document.getElementById(id); el.value=today; el.max=today; });

  if(MODE==='local'){
    let me = {authed:true, auth_required:false};
    try { me = await fetch('/api/me').then(r=>r.json()); } catch(e){}
    if(me.auth_required && !me.authed){ showLogin(); return; }   // รอ login ก่อน
    startLocal();
  } else {
    startCloud();
  }
}

// clock
setInterval(()=>{
  const n=new Date();
  document.getElementById('hTime').textContent =
    `${pad(n.getHours())}:${pad(n.getMinutes())}:${pad(n.getSeconds())}`;
},1000);

init();
