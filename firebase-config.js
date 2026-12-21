/* ==========================================================================
   firebase-config.js · ربط الموقع بفايربيز — Firebase for Eng Marwa Ali's ICT site
   --------------------------------------------------------------------------
   AR: الملف ده هو الحاجة الوحيدة اللي بتعرف إعدادات فايربيز. الصفحات بتقرا منه
       وبتكتب منه، ولو فايربيز مش موجود أو الشبكة واقفة، كل حاجة بترجع للوضع
       القديم (البيانات اللي في reviews.js) والموقع بيكمل شغال عادي.
   EN: This is the only file that knows the Firebase settings. Pages read and
       write through it. If Firebase is unreachable, blocked, or not set up
       yet, everything falls back to the arrays in reviews.js and the site
       keeps working exactly as before. Nothing here ever throws to the page.

   Used by index.html (the wall, the top-students board, the review form) and
   by shield.js (the "سجّل درعك" button). Load it with a plain script tag:

       <script src="firebase-config.js"></script>

   Collections: reviews and shields. Nothing else in the project is touched.
   ========================================================================== */
(function () {
  "use strict";

  /* ---------- the project (public by design; safe to sit in the page) ---------- */
  var CONFIG = {
    apiKey: "AIzaSyDFEMZ2peI-n2kTIacOpRtMXUgxsse3nM",
    authDomain: "teacher-app-16f49.firebaseapp.com",
    databaseURL: "https://teacher-app-16f49-default-rtdb.firebaseio.com",
    projectId: "teacher-app-16f49",
    storageBucket: "teacher-app-16f49.firebasestorage.app",
    messagingSenderId: "688185063107",
    appId: "1:688185063107:web:177f5ffea18f207fa5d476",
    measurementId: "G-0HG3DM4M3F"
  };

  var SDK_VERSION = "12.4.0";
  var BASE = "https://www.gstatic.com/firebasejs/" + SDK_VERSION + "/";
  var COL_REVIEWS = "reviews";
  var COL_SHIELDS = "shields";

  var BOOT_TIMEOUT = 12000;   /* give up on a slow network after this */
  var MAX_ITEMS = 60;         /* newest N shown; the rest stay in the console */

  var DEBUG = !!window.MARWA_FIRE_DEBUG;
  function log() {
    if (!DEBUG) return;
    try { console.log.apply(console, ["[firebase]"].concat([].slice.call(arguments))); } catch (e) { }
  }

  /* ---------- state ---------- */
  var st = {
    ready: false,      /* db open + first read came back */
    failed: false,     /* no SDK / no network / no database / rules said no */
    reason: "",
    db: null,
    lib: null,
    booting: null
  };
  var statusFns = [];
  var reviewFns = [];
  var shieldFns = [];
  var started = { reviews: false, shields: false };
  var watchdog = null;

  function status() {
    return { ready: st.ready, failed: st.failed, reason: st.reason };
  }
  function announce() {
    var s = status();
    for (var i = 0; i < statusFns.length; i++) {
      try { statusFns[i](s); } catch (e) { }
    }
  }
  function fail(reason) {
    if (st.ready) return;               /* late errors never undo a live read */
    st.failed = true;
    st.reason = reason || "unavailable";
    if (watchdog) { clearTimeout(watchdog); watchdog = null; }
    log("falling back:", st.reason);
    announce();
  }
  function succeed() {
    if (watchdog) { clearTimeout(watchdog); watchdog = null; }
    st.failed = false;
    st.reason = "";
    st.ready = true;
    log("live");
    announce();
  }

  /* ---------- small helpers ---------- */
  function str(v, max) {
    var s = String(v === null || v === undefined ? "" : v).replace(/\s+/g, " ").trim();
    return s.slice(0, max);
  }
  function millis(ts) {
    try {
      if (!ts) return 0;
      if (typeof ts.toMillis === "function") return ts.toMillis();
      if (typeof ts.seconds === "number") return ts.seconds * 1000;
      if (ts instanceof Date) return ts.getTime();
      var n = Number(ts);
      return isFinite(n) ? n : 0;
    } catch (e) { return 0; }
  }
  function newestFirst(a, b) { return (b.createdAt || 0) - (a.createdAt || 0); }

  /* ---------- boot: load the SDK, open Firestore, subscribe ---------- */
  function boot() {
    if (st.ready) return Promise.resolve(true);
    if (st.booting) return st.booting;

    st.booting = new Promise(function (resolve) {
      var settled = false;
      function done(ok) {
        if (settled) return;
        settled = true;
        resolve(ok);
      }
      /* a slow or blocked network must never leave a button spinning */
      setTimeout(function () { if (!st.ready) done(false); }, BOOT_TIMEOUT);

      if (!window.Promise || typeof Promise.all !== "function" || !window.fetch) {
        /* very old browser: leave the site on the reviews.js fallback */
        fail("no-dynamic-import");
        done(false);
        return;
      }

      var appP, fsP;
      try {
        appP = import(BASE + "firebase-app.js");
        fsP = import(BASE + "firebase-firestore.js");
      } catch (e) {
        fail("import-blocked");
        done(false);
        return;
      }

      Promise.all([appP, fsP]).then(function (mods) {
        var appMod = mods[0], fsMod = mods[1];
        var app;
        try {
          app = (appMod.getApps && appMod.getApps().length)
            ? appMod.getApp()
            : appMod.initializeApp(CONFIG);
        } catch (e) {
          fail("init");
          done(false);
          return;
        }

        var db;
        try {
          db = fsMod.getFirestore(app);
        } catch (e) {
          fail("firestore-init");
          done(false);
          return;
        }

        st.db = db;
        st.lib = fsMod;
        log("sdk", SDK_VERSION, "ready");

        /* reviews: approved only, newest first, sorted here so no composite
           index is needed in the console */
        try {
          var rq = fsMod.query(
            fsMod.collection(db, COL_REVIEWS),
            fsMod.where("approved", "==", true)
          );
          fsMod.onSnapshot(rq, function (snap) {
            var out = [];
            snap.forEach(function (doc) {
              var v = doc.data() || {};
              if (!v.text && !v.img) return;
              out.push({
                name: str(v.name, 60),
                role: v.role === "parent" ? "parent" : "student",
                grade: str(v.grade, 80),
                text: str(v.text, 900),
                img: str(v.img, 300),
                createdAt: millis(v.createdAt)
              });
            });
            out.sort(newestFirst);
            out = out.slice(0, MAX_ITEMS);
            started.reviews = true;
            succeed();
            for (var i = 0; i < reviewFns.length; i++) {
              try { reviewFns[i](out); } catch (e) { }
            }
          }, function (err) {
            log("reviews read failed", err && err.code);
            fail("reviews-read");
          });
        } catch (e) {
          fail("reviews-query");
        }

        /* shields: approved only, newest first */
        try {
          var sq = fsMod.query(
            fsMod.collection(db, COL_SHIELDS),
            fsMod.where("approved", "==", true)
          );
          fsMod.onSnapshot(sq, function (snap) {
            var out = [];
            snap.forEach(function (doc) {
              var v = doc.data() || {};
              var name = str(v.name, 60);
              if (!name) return;
              out.push({
                name: name,
                grade: str(v.grade, 80),
                score: num(v.score) + " / " + num(v.total),
                date: str(v.date, 20),
                createdAt: millis(v.createdAt)
              });
            });
            out.sort(newestFirst);
            out = out.slice(0, MAX_ITEMS);
            started.shields = true;
            succeed();
            for (var i = 0; i < shieldFns.length; i++) {
              try { shieldFns[i](out); } catch (e) { }
            }
          }, function (err) {
            log("shields read failed", err && err.code);
            fail("shields-read");
          });
        } catch (e) {
          fail("shields-query");
        }

        done(true);
      }).catch(function (err) {
        log("sdk load failed", err && err.message);
        fail("sdk");
        done(false);
      });
    }).then(function (ok) {
      if (!ok) st.booting = null;   /* let a later tap try once more */
      return ok;
    });

    /* the watchdog announces the fallback even if nothing else does */
    if (!watchdog) {
      watchdog = setTimeout(function () {
        if (!st.ready) fail("timeout");
      }, BOOT_TIMEOUT);
    }
    return st.booting;
  }

  function num(v) {
    var n = Number(v);
    if (!isFinite(n)) return "0";
    return String(Math.round(n * 10) / 10);
  }

  /* ---------- writes ---------- */
  function write(col, payload) {
    return boot().then(function (ok) {
      /* a write needs the SDK open, not the first read: the read can still be
         in flight when a student taps the button */
      if (!ok || !st.db || !st.lib) {
        return { ok: false, reason: st.reason || "unavailable" };
      }
      return st.lib.addDoc(st.lib.collection(st.db, col), payload).then(function (ref) {
        log("wrote", col, ref && ref.id);
        return { ok: true, id: (ref && ref.id) || "" };
      }, function (err) {
        log("write failed", err && err.code);
        return { ok: false, reason: (err && err.code) || "write" };
      });
    }, function () {
      return { ok: false, reason: st.reason || "unavailable" };
    });
  }

  /* ---------- public API ---------- */
  var api = {
    config: CONFIG,
    status: status,

    /* fn({ready, failed, reason}) now and on every change */
    onStatus: function (fn) {
      if (typeof fn !== "function") return api;
      statusFns.push(fn);
      try { fn(status()); } catch (e) { }
      return api;
    },

    /* fn(list) every time the approved reviews change */
    onReviews: function (fn) {
      if (typeof fn === "function") reviewFns.push(fn);
      return api;
    },

    /* fn(list) every time the approved shields change */
    onShields: function (fn) {
      if (typeof fn === "function") shieldFns.push(fn);
      return api;
    },

    /* start loading before the student needs it */
    warm: function () { boot(); return api; },

    /* a review: name, role ("student"|"parent"), grade, text -> approved:false */
    submitReview: function (data) {
      var d = data || {};
      var payload = {
        name: str(d.name, 40),
        role: d.role === "parent" ? "parent" : "student",
        grade: str(d.grade, 60),
        text: str(d.text, 600),
        approved: false
      };
      if (payload.name.length < 2 || payload.text.length < 4) {
        return Promise.resolve({ ok: false, reason: "invalid" });
      }
      return boot().then(function (ok) {
        if (!ok || !st.lib || !st.db) return { ok: false, reason: st.reason || "unavailable" };
        payload.createdAt = st.lib.serverTimestamp();
        return write(COL_REVIEWS, payload);
      });
    },

    /* a shield: name, grade, score, total, date -> approved:true (live at once) */
    submitShield: function (data) {
      var d = data || {};
      var score = Number(d.score), total = Number(d.total);
      var payload = {
        name: str(d.name, 40),
        grade: str(d.grade, 60),
        score: isFinite(score) ? Math.round(score * 10) / 10 : 0,
        total: isFinite(total) ? Math.round(total * 10) / 10 : 0,
        date: str(d.date, 20),
        /* shields go live the moment the student registers: the board reads
           approved == true, so there is no moderation step for shields.
           Reviews below stay moderated (approved: false). */
        approved: true
      };
      if (payload.name.length < 2 || !(payload.total > 0)) {
        return Promise.resolve({ ok: false, reason: "invalid" });
      }
      return boot().then(function (ok) {
        if (!ok || !st.lib || !st.db) return { ok: false, reason: st.reason || "unavailable" };
        payload.createdAt = st.lib.serverTimestamp();
        return write(COL_SHIELDS, payload);
      });
    }
  };

  window.MarwaFire = api;

  /* index.html asks for live data straight away; grade pages warm it in the
     background so the shield button is instant when a student taps it */
  if (document.currentScript && document.currentScript.getAttribute("data-warm") === "1") {
    boot();
  }
})();
