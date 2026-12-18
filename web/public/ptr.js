/* eslint-disable */
(function () {
/*
ดึงลงเพื่อรีเฟรช (pull to refresh) — 17 ธ.ค. 2026
ใช้ร่วมกันทุกเว็บแอป AJPAO (ไฟล์เดียวกัน คัดลอกไปแต่ละโปรเจกต์)
- ทำงานเฉพาะจอมือถือ (นิ้วสัมผัส + จอแคบ) หรือเปิดเป็นแอปบนหน้าจอ iPhone (standalone ไม่มีปุ่มรีเฟรช)
- เริ่มดึงได้เฉพาะตอนหน้าอยู่บนสุด และนิ้วไม่ได้อยู่ใน modal / lightbox / รายการที่เลื่อนได้เอง /
  ช่องกรอก / องค์ประกอบ position:fixed / touch-action ที่ JS คุมเอง (แผนที่ ตัวดูรูป) / [data-no-ptr]
- ไม่เริ่มถ้ามีช่องกรอกโฟกัสอยู่ (คีย์บอร์ดเปิด) หรือหน้าถูกล็อกเลื่อน (body overflow hidden = มี modal)
- ปัดแนวนอน (เช่นปัดเปลี่ยนวัน / ปัดลบ) ไม่นับเป็นการดึง
- ตัวบอกสถานะเป็นเม็ดยาเล็กลอยลงมาจากด้านบน ไม่ขยับเนื้อหาหน้า (ไม่ชน header/nav แบบ fixed)
- ผล (อัปเดตแล้ว / ไม่สำเร็จ) ส่งให้ toast ของแอปได้ผ่าน opts.notify — 18 ธ.ค. 2026
*/
const PTR_STYLE = `
.ptr-pill{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + var(--ptr-top));z-index:2147483000;
  display:flex;align-items:center;gap:6px;height:28px;padding:0 10px 0 4px;border-radius:999px;
  background:var(--ptr-bg);color:var(--ptr-text);box-shadow:var(--ptr-shadow);border:1px solid var(--ptr-border);
  font-family:var(--ptr-font);font-size:12px;font-weight:500;line-height:1;letter-spacing:0;white-space:nowrap;pointer-events:none;opacity:0;
  transform:translate(-50%,-70px);will-change:transform,opacity}
.ptr-pill.ptr-anim{transition:transform .28s cubic-bezier(.2,.8,.2,1),opacity .2s}
.ptr-ico{position:relative;width:20px;height:20px;flex:none;display:grid;place-items:center;border-radius:999px;
  background:var(--ptr-soft);color:var(--ptr-accent)}
.ptr-ico svg{width:12px;height:12px;transition:transform .18s}
.ptr-pill.ptr-armed .ptr-ico{background:var(--ptr-accent);color:var(--ptr-on-accent)}
.ptr-pill.ptr-armed .ptr-ico svg{transform:rotate(180deg)}
.ptr-pill.ptr-busy .ptr-ico svg{display:none}
.ptr-pill.ptr-busy .ptr-ico::after{content:"";width:10px;height:10px;border-radius:999px;
  border:2px solid var(--ptr-accent);border-right-color:transparent;animation:ptr-spin .7s linear infinite}
.ptr-pill.ptr-ok .ptr-ico,.ptr-pill.ptr-warn .ptr-ico{background:var(--ptr-accent);color:var(--ptr-on-accent)}
.ptr-pill.ptr-warn .ptr-ico{background:var(--ptr-warn)}
.ptr-pill.ptr-ok .ptr-ico svg,.ptr-pill.ptr-warn .ptr-ico svg{transform:none}
@keyframes ptr-spin{to{transform:rotate(360deg)}}
html.ptr-on{overscroll-behavior-y:contain}
@media (prefers-reduced-motion:reduce){.ptr-pill.ptr-anim{transition:opacity .2s}}
`
const PTR_ICONS = {
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12l7 7 7-7"/></svg>',
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 7v6M12 17h.01"/></svg>',
}
const PTR_BLOCK_SEL =
  '[data-no-ptr],[role="dialog"],[aria-modal="true"],input,textarea,select,[contenteditable=""],[contenteditable="true"]'

let ptrLastInput = 0
const ptrSleep = (ms) => new Promise((r) => setTimeout(r, ms))

const ptrIsStandalone = () =>
  window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches

const ptrIsEditable = (el) =>
  !!el && el !== document.body && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))

// reload ทั้งหน้าแบบปลอดภัย: ถอดโฟกัสช่องกรอก (ให้ช่องที่เซฟตอน blur ได้เซฟ) แล้วรอให้หยุดพิมพ์อย่างน้อย 1.5 วิ
// ก่อน (เผื่อ debounce auto-save ที่ยังไม่ได้ยิง) — ใช้แทน location.reload() ตรง ๆ
async function reloadSafely() {
  if (ptrIsEditable(document.activeElement)) document.activeElement.blur()
  for (let i = 0; i < 20 && Date.now() - ptrLastInput < 1500; i++) await ptrSleep(200)
  window.location.reload()
  return new Promise(() => {}) // ค้างตัวหมุนไว้จนหน้าโหลดใหม่
}

function initPullToRefresh(opts = {}) {
  const o = {
    onRefresh: reloadSafely, // async () => string|void — ข้อความที่คืนมาจะโชว์ตอนเสร็จ
    canStart: () => true, // เงื่อนไขเพิ่มเติมตอนเริ่มแตะ (เช่น แท็บ terminal ไม่ให้ดึง)
    notify: null, // (ข้อความ, 'ok'|'warn'|'fail') => void — ส่งผลไปโชว์ที่ toast ของแอปเอง (ด้านล่างจอ) แทนเม็ดยาด้านบน
    threshold: 70,
    max: 120,
    mobileQuery: '(max-width: 820px)',
    labels: {},
    theme: {},
    ...opts,
  }
  const L = {
    pull: 'ดึงลงเพื่อรีเฟรช',
    release: 'ปล่อยเพื่อรีเฟรช',
    busy: 'กำลังโหลดใหม่…',
    done: 'อัปเดตแล้ว',
    fail: 'รีเฟรชไม่สำเร็จ',
    ...o.labels,
  }
  const T = {
    accent: '#2563eb',
    onAccent: '#ffffff',
    soft: 'rgba(37,99,235,.12)',
    bg: '#ffffff',
    text: '#334155',
    border: 'rgba(15,23,42,.08)',
    shadow: '0 6px 20px rgba(15,23,42,.16)',
    warn: '#f59e0b',
    font: 'inherit',
    top: '10px',
    ...o.theme,
  }

  if (!document.getElementById('ptr-style')) {
    const s = document.createElement('style')
    s.id = 'ptr-style'
    s.textContent = PTR_STYLE
    document.head.appendChild(s)
  }
  const pill = document.createElement('div')
  pill.className = 'ptr-pill'
  pill.setAttribute('role', 'status')
  pill.setAttribute('aria-live', 'polite')
  pill.innerHTML = `<span class="ptr-ico">${PTR_ICONS.arrow}</span><span class="ptr-txt"></span>`
  const vars = { accent: T.accent, 'on-accent': T.onAccent, soft: T.soft, bg: T.bg, text: T.text, border: T.border, shadow: T.shadow, warn: T.warn, font: T.font, top: T.top }
  for (const k in vars) pill.style.setProperty('--ptr-' + k, vars[k])
  document.body.appendChild(pill)
  const ico = pill.firstChild
  const txt = pill.lastChild

  const enabled = () =>
    ptrIsStandalone() ||
    (window.matchMedia('(pointer: coarse)').matches && window.matchMedia(o.mobileQuery).matches)
  const syncRoot = () => document.documentElement.classList.toggle('ptr-on', enabled())
  syncRoot()
  const mq = window.matchMedia(o.mobileQuery)
  mq.addEventListener?.('change', syncRoot)

  const atTop = () => (window.scrollY || document.documentElement.scrollTop || 0) <= 0
  const pageLocked = () =>
    getComputedStyle(document.body).overflowY === 'hidden' ||
    getComputedStyle(document.documentElement).overflowY === 'hidden'

  const blockedTarget = (t) => {
    for (let el = t; el && el.nodeType === 1 && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      if (el.matches(PTR_BLOCK_SEL)) return true
      const cs = getComputedStyle(el)
      if (cs.position === 'fixed') return true // modal / sheet / lightbox / แถบเมนูลอย
      const ta = cs.touchAction
      if (ta && ta !== 'auto' && ta !== 'manipulation' && !ta.includes('pan-y')) return true // JS คุมการลากเอง
      if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) return true // รายการที่เลื่อนได้เอง
    }
    return false
  }

  let st = null // { x, y, dist, pulling }
  let busy = false
  let hideTimer = null

  const show = (dist, anim) => {
    pill.classList.toggle('ptr-anim', !!anim)
    const y = Math.round(dist - 40)
    pill.style.transform = `translate(-50%,${y}px)`
    pill.style.opacity = String(Math.min(1, Math.max(0, dist / (o.threshold * 0.7))))
  }
  const setState = (cls, icon, label) => {
    pill.classList.remove('ptr-armed', 'ptr-busy', 'ptr-ok', 'ptr-warn')
    if (cls) pill.classList.add(cls)
    if (icon) ico.innerHTML = PTR_ICONS[icon]
    txt.textContent = label
  }
  const hide = () => {
    pill.classList.add('ptr-anim')
    pill.style.transform = 'translate(-50%,-70px)'
    pill.style.opacity = '0'
  }
  const flash = (cls, icon, label, ms) => {
    setState(cls, icon, label)
    show(o.threshold, true)
    clearTimeout(hideTimer)
    return new Promise((r) => (hideTimer = setTimeout(() => { hide(); r() }, ms)))
  }

  // ผลลัพธ์: มี notify = เก็บเม็ดยาขึ้นไปแล้วแจ้งที่ toast ของแอป (ด้านล่างจอ) · ไม่มี = โชว์ในเม็ดยาแป๊บหนึ่ง
  const done = (cls, kind, label, ms) => {
    if (o.notify) {
      hide()
      try { o.notify(label, kind) } catch (e) { console.warn('pull to refresh notify:', e) }
      return ptrSleep(300)
    }
    return flash(cls, kind === 'ok' ? 'ok' : 'warn', label, ms)
  }

  const run = async () => {
    busy = true
    setState('ptr-busy', null, L.busy)
    show(o.threshold, true)
    const t0 = Date.now()
    try {
      const res = await Promise.race([
        Promise.resolve().then(() => o.onRefresh()),
        ptrSleep(20000).then(() => { throw new Error('timeout') }),
      ])
      const wait = 550 - (Date.now() - t0)
      if (wait > 0) await ptrSleep(wait)
      if (res && typeof res === 'object' && res.warn) await done('ptr-warn', 'warn', res.warn, 2600)
      else await done('ptr-ok', 'ok', typeof res === 'string' ? res : L.done, 1100)
    } catch (e) {
      console.warn('pull to refresh:', e)
      await done('ptr-warn', 'fail', L.fail, 2200)
    } finally {
      busy = false
    }
  }

  const onStart = (e) => {
    st = null
    if (busy || e.touches.length !== 1 || !enabled() || !atTop() || pageLocked()) return
    if (ptrIsEditable(document.activeElement)) return
    if (blockedTarget(e.target) || !o.canStart(e)) return
    const t = e.touches[0]
    st = { x: t.clientX, y: t.clientY, dist: 0, pulling: false }
  }
  const onMove = (e) => {
    if (!st) return
    if (e.touches.length !== 1) return cancel()
    const t = e.touches[0]
    const dx = t.clientX - st.x
    const dy = t.clientY - st.y
    if (!st.pulling) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) return cancel() // ปัดแนวนอน
      if (dy < -4 || !atTop()) return cancel() // เลื่อนขึ้นตามปกติ
      if (e.defaultPrevented) return cancel() // องค์ประกอบข้างในจัดการการลากเองแล้ว
      // iOS: ถ้าปล่อย touchmove แรก ๆ ผ่านไป เบราว์เซอร์จะเริ่มเด้งหน้าเองแล้วยกเลิกไม่ได้อีก — กันไว้ตั้งแต่แรก
      if (dy > 0 && Math.abs(dy) >= Math.abs(dx) && e.cancelable) e.preventDefault()
      if (dy < 8) return
      st.pulling = true
      st.y = t.clientY // เริ่มนับจากตรงนี้ กันตัวบอกกระโดด
      clearTimeout(hideTimer)
      setState(null, 'arrow', L.pull)
    }
    const d = Math.max(0, t.clientY - st.y)
    st.dist = Math.min(o.max, d * 0.55)
    if (e.cancelable) e.preventDefault() // กันหน้าเด้ง/รีเฟรชของเบราว์เซอร์ซ้อน
    const armed = st.dist >= o.threshold
    if (armed !== pill.classList.contains('ptr-armed')) setState(armed ? 'ptr-armed' : null, 'arrow', armed ? L.release : L.pull)
    show(st.dist, false)
  }
  const onEnd = () => {
    if (!st) return
    const s = st
    st = null
    if (!s.pulling) return
    if (s.dist >= o.threshold) run()
    else hide()
  }
  const cancel = () => {
    if (st && st.pulling) hide()
    st = null
  }
  const onInput = (e) => { if (e.isTrusted) ptrLastInput = Date.now() }

  document.addEventListener('touchstart', onStart, { passive: true })
  document.addEventListener('touchmove', onMove, { passive: false })
  document.addEventListener('touchend', onEnd, { passive: true })
  document.addEventListener('touchcancel', cancel, { passive: true })
  document.addEventListener('input', onInput, true)

  return () => {
    document.removeEventListener('touchstart', onStart)
    document.removeEventListener('touchmove', onMove)
    document.removeEventListener('touchend', onEnd)
    document.removeEventListener('touchcancel', cancel)
    document.removeEventListener('input', onInput, true)
    mq.removeEventListener?.('change', syncRoot)
    document.documentElement.classList.remove('ptr-on')
    pill.remove()
  }
}

// เว็บ static ที่ติดเลขเวอร์ชันไว้ท้ายสคริปต์ (app.js?v=...): ดึงหน้าเดียวกันสด ๆ มาเทียบเลข — ต่างกัน = deploy ใหม่แล้ว
async function checkNewScript(name) {
  const base = (src) => src.split('?')[0].split('/').pop()
  const cur = [...document.scripts].map((s) => s.getAttribute('src') || '').find((src) => base(src) === name)
  if (!cur || !cur.includes('?')) return false
  const res = await fetch(location.pathname + '?ptr=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' })
  if (!res.ok) return false
  const html = await res.text()
  const m = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((x) => x[1]).find((src) => base(src) === name)
  return !!(m && m !== cur)
}

window.initPullToRefresh = initPullToRefresh
window.ptrCheckNewScript = checkNewScript
window.ptrReloadSafely = reloadSafely
})()
