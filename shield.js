/* ==========================================================================
   shield.js · درع الإنجاز — the completion shield
   Shared by grade-4.html … grade-11.html. Load it with one line:

       <script>window.MARWA_SHIELD_CFG={grade:"4",ar:"الصف الرابع الابتدائي",en:"Grade 4"};</script>
       <script src="shield.js"></script>

   A page calls MarwaShield.record({name, score, total}) when the student
   finishes the exam, and MarwaShield.mount(appElement, "home" | "result")
   after it draws a screen. The shield keeps its own storage key
   (marwa_ict_shield_v1_<grade>), so the pages' own progress keys never change.
   If this file is missing, every call is a no-op and the page works as before.
   ========================================================================== */
(function () {
  "use strict";

  var WA = "201006740560";
  var KEY = "marwa_ict_shield_v1_";
  var SENT = "marwa_ict_shield_sent_v1_";
  var PEND = "marwa_ict_shield_pending_v1_";
  var CSS_ID = "sh-style";
  var CFG = window.MARWA_SHIELD_CFG || null;
  var uid = 0;

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function num(n) {
    var v = Math.round(Number(n) * 10) / 10;
    return isFinite(v) ? String(v) : "0";
  }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function today() {
    var d = new Date();
    return pad2(d.getDate()) + "/" + pad2(d.getMonth() + 1) + "/" + d.getFullYear();
  }
  function read(g) {
    try {
      var raw = window.localStorage.getItem(KEY + g);
      if (!raw) return null;
      var r = JSON.parse(raw);
      if (!r || typeof r.score !== "number" || typeof r.total !== "number") return null;
      return r;
    } catch (e) { return null; }
  }
  function write(g, rec) {
    try { window.localStorage.setItem(KEY + g, JSON.stringify(rec)); } catch (e) { }
  }
  /* the shield was already sent to Firebase from this phone */
  function sentRec(g) {
    try {
      var raw = window.localStorage.getItem(SENT + g);
      if (!raw) return null;
      var r = JSON.parse(raw);
      return (r && typeof r.score === "number") ? r : null;
    } catch (e) { return null; }
  }
  function markSent(g, rec) {
    try {
      window.localStorage.setItem(SENT + g, JSON.stringify({
        name: rec.name || "", score: rec.score, total: rec.total, date: rec.date, ts: Date.now()
      }));
    } catch (e) { }
  }
  function sameAsSent(rec) {
    var s = sentRec(CFG && CFG.grade);
    return !!(s && s.score === rec.score && s.total === rec.total && s.date === rec.date);
  }

  /* ---------- styles (injected once) ---------- */
  var CSS = [
    '.sh-mount{margin:14px 0}',
    '.sh-card{background:#fff;border:1px solid rgba(15,23,42,.08);border-radius:20px;padding:14px;',
    '  box-shadow:0 1px 2px rgba(15,23,42,.05),0 14px 28px -24px rgba(15,23,42,.9);color:#0f172a;',
    '  font-family:system-ui,-apple-system,"Segoe UI",Tahoma,"Noto Naskh Arabic",Arial,sans-serif;text-align:center}',
    '.sh-card p{margin:0}',
    '.sh-kick{font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#0f766e;margin:0 0 2px}',
    '.sh-kick .ar{display:block;font-size:.95em;letter-spacing:0;opacity:.8;margin-top:1px}',
    '.sh-title{font-size:17px;font-weight:800;margin:0 0 10px;line-height:1.3}',
    '.sh-badge{position:relative;border-radius:16px;padding:14px 12px 12px;overflow:hidden;',
    '  background:radial-gradient(120% 90% at 50% 0%,#17324f 0%,#0f172a 55%,#0b1220 100%);',
    '  border:1.5px solid #d6a13a;box-shadow:inset 0 0 0 1px rgba(253,230,138,.35),0 12px 24px -18px #0b1220}',
    '.sh-badge::after{content:"";position:absolute;inset:0;pointer-events:none;opacity:.5;',
    '  background-image:radial-gradient(rgba(255,255,255,.10) 1px,transparent 1px);background-size:16px 16px}',
    '.sh-emblem{display:block;width:118px;height:auto;margin:0 auto 4px;position:relative;z-index:1}',
    '.sh-name{position:relative;z-index:1;color:#fff;font-size:18px;font-weight:800;line-height:1.35;',
    '  margin:2px 0 0;overflow-wrap:anywhere}',
    '.sh-grade{position:relative;z-index:1;color:#99f6e4;font-size:12px;font-weight:800;margin:3px 0 0}',
    '.sh-score{position:relative;z-index:1;color:#fde68a;font-size:15px;font-weight:800;margin:8px 0 0;letter-spacing:.02em;unicode-bidi:isolate}',
    '.sh-score b{font-size:26px;line-height:1;vertical-align:-3px}',
    '.sh-score span{font-size:13px;opacity:.85;margin-right:4px}',
    '.sh-date{position:relative;z-index:1;color:#cbd5e1;font-size:11.5px;font-weight:700;margin:6px 0 0;letter-spacing:.04em;unicode-bidi:isolate}',
    '.sh-lock{opacity:.55;filter:grayscale(.35)}',
    '.sh-btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:50px;margin:12px 0 0;',
    '  border-radius:14px;background:#0d9488;color:#fff;font-weight:800;font-size:15px;text-decoration:none;border:0;',
    '  -webkit-tap-highlight-color:transparent}',
    '.sh-btn:active{transform:scale(.99)}',
    '.sh-btn svg{width:19px;height:19px;flex:0 0 auto}',
    '.sh-note{font-size:11.5px;color:#64748b;line-height:1.65;margin:9px 0 0;font-weight:600}',
    '.sh-lockrow{display:flex;align-items:center;gap:12px;text-align:right;margin:2px 0 0}',
    '.sh-lockart{flex:0 0 72px;width:72px}',
    '.sh-lockart .sh-emblem{width:72px;margin:0}',
    '.sh-locktext{min-width:0;flex:1 1 auto}',
    '.sh-lockt{font-size:15px;font-weight:800;margin:2px 0 0;color:#0f172a;line-height:1.35}',
    '.sh-lockd{font-size:12px;color:#64748b;font-weight:600;line-height:1.7;margin:4px 0 0}',
    '.sh-reg{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:50px;margin:8px 0 0;',
    '  border-radius:14px;background:#fff;color:#0f766e;font-family:inherit;font-weight:800;font-size:14.5px;',
    '  border:1.5px solid #0d9488;-webkit-tap-highlight-color:transparent;cursor:pointer}',
    '.sh-reg:active{transform:scale(.99)}',
    '.sh-reg[disabled]{opacity:.72;cursor:default}',
    '.sh-reg.sent{background:#ecfdf5;color:#0f766e;border-color:#a7f3d0;opacity:1}',
    '.sh-regnote{font-size:11.5px;line-height:1.7;font-weight:700;margin:8px 0 0;color:#64748b}',
    '.sh-regnote[hidden]{display:none}',
    '.sh-regnote.ok{color:#0f766e}',
    '.sh-regnote.warn{color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:8px 10px;font-size:12.5px}',
    '.sh-ask{display:none;gap:8px;margin:8px 0 0}',
    '.sh-ask[data-open]{display:flex}',
    '.sh-ask input{flex:1 1 auto;min-width:0;min-height:46px;border:1.5px solid #0d9488;border-radius:12px;',
    '  padding:0 12px;font-family:inherit;font-size:14px;font-weight:700;color:#0f172a;background:#fff}',
    '.sh-ask input:focus{outline:2px solid #99f6e4;outline-offset:1px}',
    '.sh-ask button{flex:0 0 auto;min-height:46px;padding:0 14px;border:0;border-radius:12px;background:#0d9488;',
    '  color:#fff;font-family:inherit;font-weight:800;font-size:14px;cursor:pointer}',
    '.sh-ask button:active{transform:scale(.99)}'
  ].join("\n");

  function inject() {
    if (document.getElementById(CSS_ID)) return;
    var s = document.createElement("style");
    s.id = CSS_ID;
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  /* ---------- the shield drawing ---------- */
  function emblem(locked) {
    var g = "shg" + (++uid);
    var face = locked ? "#5b6b80" : "url(#" + g + "f)";
    var rim = locked ? "#94a3b8" : "url(#" + g + "r)";
    return '<svg class="sh-emblem" viewBox="0 0 200 220" role="img" aria-label="درع الإنجاز · Achievement shield">' +
      '<defs>' +
      '<linearGradient id="' + g + 'f" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#2dd4bf"/><stop offset=".5" stop-color="#0d9488"/><stop offset="1" stop-color="#0b5f57"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + g + 'r" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#fde68a"/><stop offset=".55" stop-color="#f0b429"/><stop offset="1" stop-color="#b45309"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + g + 'b" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#fde68a"/><stop offset="1" stop-color="#d97706"/>' +
      '</linearGradient>' +
      '<radialGradient id="' + g + 's" cx=".32" cy=".18" r=".85">' +
      '<stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>' +
      '</radialGradient>' +
      '</defs>' +
      /* outer rim */
      '<path d="M100 4 192 38v82c0 51-39 90-92 112C47 210 8 171 8 120V38z" fill="' + rim + '"/>' +
      /* face */
      '<path d="M100 17 180 46v72c0 44-34 78-80 98-46-20-80-54-80-98V46z" fill="' + face + '"/>' +
      '<path d="M100 17 180 46v72c0 44-34 78-80 98-46-20-80-54-80-98V46z" fill="url(#' + g + 's)"/>' +
      /* inner dashed ring */
      '<path d="M100 32 166 57v60c0 36-28 64-66 81-38-17-66-45-66-81V57z" fill="none" ' +
      'stroke="#fff" stroke-opacity=".5" stroke-width="2" stroke-dasharray="5 6" stroke-linecap="round"/>' +
      /* star */
      '<path d="M100 47l6.9 14 15.4 2.3-11.1 10.9 2.6 15.3L100 82.3l-13.8 7.2 2.6-15.3-11.1-10.9L93.1 61z" ' +
      'fill="' + (locked ? "#cbd5e1" : "url(#" + g + "b)") + '" stroke="#b45309" stroke-width="1.2" stroke-linejoin="round"/>' +
      /* ICT */
      '<text x="100" y="122" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,Tahoma,Arial" ' +
      'font-size="30" font-weight="800" letter-spacing="1.5" fill="#ffffff" fill-opacity="' + (locked ? ".85" : "1") + '">ICT</text>' +
      /* ribbon */
      '<path d="M52 138h96l-9 26H61z" fill="' + (locked ? "#94a3b8" : "#0b1220") + '" fill-opacity=".35"/>' +
      '<text x="100" y="156" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,Tahoma,Arial" ' +
      'font-size="13" font-weight="800" letter-spacing="1" fill="' + (locked ? "#e2e8f0" : "#fde68a") + '">' +
      esc(CFG && CFG.en ? String(CFG.en).toUpperCase() : "ICT") + '</text>' +
      '</svg>';
  }

  var WA_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">' +
    '<path d="M12.04 2C6.6 2 2.2 6.4 2.2 11.84c0 1.74.46 3.44 1.32 4.94L2 22l5.36-1.4a9.84 9.84 0 0 0 4.68 1.2h.01c5.43 0 9.84-4.4 9.84-9.84S17.47 2 12.04 2zm0 18a8.2 8.2 0 0 1-4.18-1.14l-.3-.18-3.18.83.85-3.1-.2-.32a8.17 8.17 0 0 1-1.25-4.35c0-4.52 3.68-8.2 8.2-8.2 4.53 0 8.2 3.68 8.2 8.2 0 4.53-3.67 8.2-8.2 8.2zm4.5-6.14c-.25-.13-1.46-.72-1.69-.8-.23-.09-.4-.13-.56.12-.17.25-.65.8-.8.96-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.24-.74-.66-1.24-1.47-1.38-1.72-.14-.25-.02-.39.11-.51.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.09-.17.04-.31-.02-.44-.06-.12-.56-1.34-.77-1.84-.2-.48-.41-.42-.56-.42h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.23.9 2.42 1.02 2.59.13.17 1.77 2.7 4.29 3.79.6.26 1.07.41 1.43.53.6.19 1.15.16 1.58.1.48-.07 1.48-.6 1.69-1.19.21-.58.21-1.08.15-1.19-.06-.11-.23-.18-.48-.31z"/></svg>';

  /* ---------- the card ---------- */
  function waHref(rec) {
    var name = (rec.name || "").trim() || "طالب · Student";
    var gradeLine = ((CFG && CFG.ar) || "") + (CFG && CFG.en ? " · " + CFG.en : "");
    var msg = [
      "السلام عليكم مهندسة مروة علي 🌸",
      "أنا خلّصت امتحان الصف ومعايا الدرع 🛡️",
      "",
      "الاسم: " + name,
      "الصف: " + gradeLine,
      "الدرجة: " + num(rec.score) + " من " + num(rec.total),
      "التاريخ: " + rec.date
    ].join("\n");
    return "https://wa.me/" + WA + "?text=" + encodeURIComponent(msg);
  }

  /* the button that puts the shield on the top-students board */
  function regButton(rec) {
    if (sameAsSent(rec)) {
      return '<button class="sh-reg sent" type="button" disabled>اتسجل ✓ اسمك في لوحة الأوائل</button>';
    }
    return '<button class="sh-reg" type="button" data-sh-reg="1">سجّل درعك في لوحة الأوائل</button>';
  }

  function regNote(btn, msg, kind) {
    var card = btn && btn.closest ? btn.closest(".sh-card") : null;
    var el = card ? card.querySelector("[data-sh-note]") : null;
    if (!el) return;
    el.hidden = !msg;
    el.className = "sh-regnote" + (kind ? " " + kind : "");
    el.textContent = msg || "";
  }

  /* a write that never comes back must not leave the button spinning */
  function withTimeout(p, ms) {
    return new Promise(function (resolve) {
      var done = false;
      var t = setTimeout(function () {
        if (done) return;
        done = true;
        resolve({ ok: false, reason: "timeout" });
      }, ms);
      Promise.resolve(p).then(function (r) {
        if (done) return;
        done = true;
        clearTimeout(t);
        resolve(r || { ok: false, reason: "empty" });
      }, function () {
        if (done) return;
        done = true;
        clearTimeout(t);
        resolve({ ok: false, reason: "error" });
      });
    });
  }

  /* the shield stays on the phone until Firebase confirms it, so a tap that
     fails (no network, weak signal, app closed) can be finished later */
  function setPending(g, payload) {
    try { window.localStorage.setItem(PEND + g, JSON.stringify(payload)); } catch (e) { }
  }
  function pendingRec(g) {
    try {
      var raw = window.localStorage.getItem(PEND + g);
      if (!raw) return null;
      var r = JSON.parse(raw);
      return (r && r.name) ? r : null;
    } catch (e) { return null; }
  }
  function clearPending(g) {
    try { window.localStorage.removeItem(PEND + g); } catch (e) { }
  }

  function payloadFor(rec) {
    return {
      name: String(rec.name || "").replace(/\s+/g, " ").trim().slice(0, 40),
      grade: (CFG && CFG.en && CFG.ar) ? (CFG.en + " · " + CFG.ar) : ((CFG && (CFG.ar || CFG.en)) || ""),
      score: rec.score,
      total: rec.total,
      date: rec.date
    };
  }

  function sendShield(payload) {
    var F = window.MarwaFire;
    if (!F || typeof F.submitShield !== "function") {
      return Promise.resolve({ ok: false, reason: "unavailable" });
    }
    return withTimeout(F.submitShield(payload), 15000);
  }

  /* the name is what the board shows; without it nothing can be sent */
  function askName(btn) {
    var card = btn && btn.closest ? btn.closest(".sh-card") : null;
    var box = card ? card.querySelector("[data-sh-ask]") : null;
    var input = box ? box.querySelector("input") : null;
    if (!box || !input) return;
    box.setAttribute("data-open", "1");
    regNote(btn, "اكتب اسمك اللي تحب يظهر على لوحة الأوائل، وبعدها دوس «سجّل الاسم».", "warn");
    try { input.focus(); } catch (e) { }
  }

  function register(btn, typedName) {
    if (!CFG || !btn) return;
    var rec = read(CFG.grade);
    if (!rec) return;
    if (sameAsSent(rec)) { btn.disabled = true; btn.className = "sh-reg sent"; btn.textContent = "اتسجل ✓ اسمك في لوحة الأوائل"; return; }

    /* a student who never wrote a name still gets a shield card; without a
       name there is nothing to put on the board, so ask for it here */
    var name = String(typedName || rec.name || "").replace(/\s+/g, " ").trim();
    if (name.length < 2) { askName(btn); return; }
    if (name !== rec.name) {
      rec.name = name.slice(0, 40);
      write(CFG.grade, rec);
      /* the card must show the name the board will show */
      var cardEl = btn.closest ? btn.closest(".sh-card") : null;
      var nameEl = cardEl ? cardEl.querySelector(".sh-name") : null;
      if (nameEl) nameEl.textContent = rec.name;
      var waEl = cardEl ? cardEl.querySelector(".sh-btn") : null;
      if (waEl) waEl.href = waHref(rec);
    }

    var label = "سجّل درعك في لوحة الأوائل";
    btn.disabled = true;
    btn.textContent = "بيتبعت...";
    regNote(btn, "", "");

    var payload = payloadFor(rec);
    sendShield(payload).then(function (res) {
      if (res && res.ok) {
        markSent(CFG.grade, rec);
        clearPending(CFG.grade);
        btn.className = "sh-reg sent";
        btn.textContent = "اتسجل ✓ اسمك في لوحة الأوائل";
        var card = btn.closest ? btn.closest(".sh-card") : null;
        var box = card ? card.querySelector("[data-sh-ask]") : null;
        if (box) box.removeAttribute("data-open");
        regNote(btn, "تم ✓ درعك اتسجل، واسمك ظهر في لوحة الأوائل في الصفحة الرئيسية.", "ok");
        return;
      }
      btn.disabled = false;
      btn.textContent = label;
      if (res && res.reason === "invalid") { askName(btn); return; }
      setPending(CFG.grade, payload);
      if (!navigator.onLine) {
        regNote(btn, "مفيش نت دلوقتي، فاسمك لسه ما وصلش. الدرع محفوظ على الموبايل، وأول ما تفتح الصفحة والنت شغال هيتبعت لوحده. وتقدر كمان تبعته على واتساب من الزرار اللي فوق.", "warn");
      } else {
        regNote(btn, "الإرسال ما كمّلش. الدرع محفوظ على الموبايل، دوس الزرار تاني أو افتح الصفحة والنت شغال وهيتسجل لوحده. ولو فضل مش شغال ابعته على واتساب من الزرار اللي فوق.", "warn");
      }
    });
  }

  /* quietly finish a shield that was kept on the phone */
  function retryPending() {
    if (!CFG) return;
    var p = pendingRec(CFG.grade);
    if (!p) return;
    if (!navigator.onLine) return;
    sendShield(p).then(function (res) {
      if (!res || !res.ok) return;
      clearPending(CFG.grade);
      var rec = read(CFG.grade);
      if (rec && rec.name === p.name) { markSent(CFG.grade, rec); }
      var btn = document.querySelector(".sh-mount [data-sh-reg]");
      if (btn) {
        btn.className = "sh-reg sent";
        btn.disabled = true;
        btn.textContent = "اتسجل ✓ اسمك في لوحة الأوائل";
        regNote(btn, "تم ✓ درعك اتسجل، واسمك ظهر في لوحة الأوائل في الصفحة الرئيسية.", "ok");
      }
    });
  }

  function earnedHtml(rec) {
    var name = (rec.name || "").trim() || "طالب · Student";
    var gradeAr = (CFG && CFG.ar) || "";
    var gradeEn = (CFG && CFG.en) || "";
    var gradeLine = gradeAr + (gradeEn ? " · " + gradeEn : "");
    var href = waHref(rec);
    return '<div class="sh-card">' +
      '<p class="sh-kick"><span class="en">Achievement shield</span><span class="ar">درع الإنجاز</span></p>' +
      '<h2 class="sh-title">درعك جاهز · Your shield is ready</h2>' +
      '<div class="sh-badge">' +
      emblem(false) +
      '<p class="sh-name">' + esc(name) + '</p>' +
      '<p class="sh-grade">' + esc(gradeLine) + '</p>' +
      '<p class="sh-score" dir="ltr"><b>' + num(rec.score) + '</b><span> / ' + num(rec.total) + '</span></p>' +
      '<p class="sh-date" dir="ltr">' + esc(rec.date) + '</p>' +
      '</div>' +
      '<a class="sh-btn" href="' + href + '" target="_blank" rel="noopener">' + WA_ICON +
      '<span>ابعت الدرع لمهندسة مروة علي</span></a>' +
      regButton(rec) +
      '<div class="sh-ask" data-sh-ask>' +
      '<input type="text" maxlength="40" placeholder="اكتب اسمك · Your name" value="' + esc(rec.name || "") + '" data-sh-name>' +
      '<button type="button" data-sh-namego="1">سجّل الاسم</button>' +
      '</div>' +
      '<p class="sh-regnote" data-sh-note hidden></p>' +
      '<p class="sh-note">الدرع محفوظ على الموبايل ده، وتقدر تبعته تاني من الشاشة الرئيسية في أي وقت. الدرجة هي اللي التطبيق بيصححها لوحده.</p>' +
      '</div>';
  }

  function lockedHtml() {
    var gradeAr = (CFG && CFG.ar) || "";
    var gradeEn = (CFG && CFG.en) || "";
    return '<div class="sh-card">' +
      '<div class="sh-lockrow">' +
      '<span class="sh-lockart sh-lock" aria-hidden="true">' + emblem(true) + '</span>' +
      '<div class="sh-locktext">' +
      '<p class="sh-kick"><span class="en">Achievement shield</span><span class="ar">درع الإنجاز</span></p>' +
      '<p class="sh-lockt">درعك مستنيك · Your shield is waiting</p>' +
      '<p class="sh-lockd">خلّص امتحان ' + esc(gradeAr || gradeEn) + ' مرة واحدة، والدرع بيظهر هنا باسمك ودرجتك، وتقدر تبعته لمهندسة مروة علي.</p>' +
      '</div></div>' +
      '</div>';
  }

  var api = {
    config: function (c) { CFG = c || CFG; inject(); return api; },

    /* called once, when the student finishes the paper */
    record: function (o) {
      if (!CFG) return null;
      inject();
      var sc = Number(o && o.score), tt = Number(o && o.total);
      if (!isFinite(sc) || !isFinite(tt) || tt <= 0) return read(CFG.grade);
      var name = String((o && o.name) || "").replace(/\s+/g, " ").trim().slice(0, 40);
      var old = read(CFG.grade);
      if (!old || sc > old.score) {
        var rec = { name: name, score: sc, total: tt, date: today(), ts: Date.now() };
        write(CFG.grade, rec);
        return rec;
      }
      if (sc === old.score && name && name !== old.name) {
        old.name = name;
        write(CFG.grade, old);
      }
      return old;
    },

    /* the student typed their name after the shield was saved: keep it in step */
    rename: function (name) {
      if (!CFG) return;
      var n = String(name || "").replace(/\s+/g, " ").trim().slice(0, 40);
      if (!n) return;
      var rec = read(CFG.grade);
      if (!rec || rec.name === n) return;
      rec.name = n;
      write(CFG.grade, rec);
      try {
        var card = document.querySelector(".sh-mount .sh-name");
        if (card) card.textContent = n;
        var btn = document.querySelector(".sh-mount .sh-btn");
        if (btn) btn.href = waHref(rec);
      } catch (e) { }
    },

    cardHtml: function (mode) {
      if (!CFG) return "";
      inject();
      var rec = read(CFG.grade);
      if (rec) {
        /* the student has a shield: load the writer now so the tap is instant */
        try { if (window.MarwaFire && MarwaFire.warm) MarwaFire.warm(); } catch (e) { }
        return earnedHtml(rec);
      }
      if (mode === "result") return "";
      return lockedHtml();
    },

    /* put the card inside a screen the page has just drawn */
    mount: function (app, mode) {
      if (!CFG || !app) return;
      try {
        if (app.querySelector(".sh-mount")) return;
        var html = api.cardHtml(mode);
        if (!html) return;
        var wraps = app.querySelectorAll(".wrap");
        var wrap = wraps.length ? wraps[wraps.length - 1] : app;
        var box = document.createElement("div");
        box.className = "sh-mount";
        box.innerHTML = html;
        var first = wrap.querySelector(".card");
        if (mode === "home" && first && first.parentNode === wrap) {
          wrap.insertBefore(box, first.nextSibling);
        } else {
          wrap.insertBefore(box, wrap.firstChild);
        }
        setTimeout(function () { try { retryPending(); } catch (e) { } }, 900);
      } catch (e) { }
    }
  };

  /* one listener for every shield card on the page */
  document.addEventListener("click", function (ev) {
    var el = ev.target;
    if (!el || !el.closest) return;
    var go = el.closest("[data-sh-namego]");
    if (go) {
      ev.preventDefault();
      var box = go.closest("[data-sh-ask]");
      var input = box ? box.querySelector("input") : null;
      var card = go.closest(".sh-card");
      var rbtn = card ? card.querySelector("[data-sh-reg]") : null;
      if (rbtn) register(rbtn, input ? input.value : "");
      return;
    }
    var t = el.closest("[data-sh-reg]");
    if (!t) return;
    ev.preventDefault();
    register(t);
  });

  /* Enter in the name box saves the name and sends */
  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Enter") return;
    var el = ev.target;
    if (!el || !el.closest || !el.closest("[data-sh-ask]")) return;
    ev.preventDefault();
    var card = el.closest(".sh-card");
    var rbtn = card ? card.querySelector("[data-sh-reg]") : null;
    if (rbtn) register(rbtn, el.value);
  });

  /* back online: finish a shield that was kept on the phone */
  window.addEventListener("online", function () { try { retryPending(); } catch (e) { } });

  if (CFG) inject();
  window.MarwaShield = api;
})();
