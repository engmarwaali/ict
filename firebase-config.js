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
    apiKey: "AIzaSyDFEMZ2peI-n2kTIacOpRtiMXUgxsse3nM",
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
  /* a review picture is either a path in the repo ("reviews/1.jpg") or an
     inline data URL written by admin.html; both must reach the wall intact */
  function imgField(v) {
    var s = String(v === null || v === undefined ? "" : v);
    if (/^data:image\//i.test(s)) return s.slice(0, 900000);
    return str(s, 300);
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
  /* dd/mm/yyyy, the date the shield card shows (same as shield.js) */
  function todayDMY() {
    function p2(n) { return (n < 10 ? "0" : "") + n; }
    var d = new Date();
    return p2(d.getDate()) + "/" + p2(d.getMonth() + 1) + "/" + d.getFullYear();
  }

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
                img: imgField(v.img),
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

  /* ---------- the admin page: auth + moderation (v8) ----------
     Nothing here runs unless admin.html asks for it, so the home page and the
     grade pages behave exactly as before. */
  var ALLOWED_EMAIL = "eng.marwaali@gmail.com";
  var authSt = { mod: null, auth: null, user: null, booting: null, started: false };
  var authFns = [];

  function bootAuth() {
    if (authSt.started) return Promise.resolve(true);
    if (authSt.booting) return authSt.booting;
    authSt.booting = new Promise(function (resolve) {
      var settled = false;
      function done(ok, reason) {
        if (settled) return;
        settled = true;
        if (!ok) authSt.reason = reason || "auth";
        resolve(ok);
      }
      setTimeout(function () { done(false, "auth-timeout"); }, BOOT_TIMEOUT);
      var appP, authP;
      try {
        appP = import(BASE + "firebase-app.js");
        authP = import(BASE + "firebase-auth.js");
      } catch (e) { done(false, "import-blocked"); return; }
      Promise.all([appP, authP]).then(function (mods) {
        var appMod = mods[0], authMod = mods[1];
        var app;
        try {
          app = (appMod.getApps && appMod.getApps().length) ? appMod.getApp() : appMod.initializeApp(CONFIG);
          authSt.auth = authMod.getAuth(app);
          authSt.mod = authMod;
        } catch (e) { done(false, "auth-init"); return; }
        try {
          authMod.getRedirectResult(authSt.auth).then(function (res) {
            if (res && res.user) log("redirect sign-in complete");
          }, function (err) {
            /* coming back from Google failed: keep the reason so the page can
               say what went wrong instead of sitting on a dead door */
            authSt.reason = authError(err);
            log("redirect result failed", err && err.code);
            for (var i = 0; i < authFns.length; i++) {
              try { authFns[i](whoami()); } catch (e) { }
            }
          });
          authMod.onAuthStateChanged(authSt.auth, function (u) {
            authSt.user = u || null;
            authSt.started = true;
            for (var i = 0; i < authFns.length; i++) {
              try { authFns[i](whoami()); } catch (e) { }
            }
          }, function (err) {
            log("auth state failed", err && err.code);
          });
          done(true);
        } catch (e) { done(false, "auth-state"); }
      }, function () { done(false, "sdk-blocked"); });
    }).then(function (ok) {
      if (!ok) authSt.booting = null;
      return ok;
    });
    return authSt.booting;
  }

  function isTouchish() {
    try {
      if (navigator.maxTouchPoints && navigator.maxTouchPoints > 0) return true;
      if ("ontouchstart" in window) return true;
      if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) return true;
    } catch (e) { }
    return false;
  }

  function whoami() {
    var u = authSt.user;
    var email = u && u.email ? String(u.email).toLowerCase() : "";
    return {
      signedIn: !!u,
      email: email,
      name: (u && (u.displayName || u.email)) || "",
      allowed: !!email && email === ALLOWED_EMAIL,
      reason: authSt.reason || ""
    };
  }

  function authError(err) {
    var code = (err && err.code) || "";
    if (/operation-not-allowed|admin-restricted-operation|configuration-not-found/.test(code)) return "provider-off";
    if (/popup-closed-by-user|cancelled-popup-request/.test(code)) return "cancelled";
    if (/popup-blocked/.test(code)) return "popup-blocked";
    if (/unauthorized-domain/.test(code)) return "domain";
    if (/network-request-failed/.test(code)) return "network";
    return code || "auth";
  }

  /* admin reads and writes; every call needs a signed-in Marwa */
  function adminReady() {
    return bootAuth().then(function (ok) {
      if (!ok) return { ok: false, reason: whoami().reason || "auth" };
      if (!whoami().allowed) return { ok: false, reason: "not-allowed" };
      return boot().then(function (dbok) {
        if (!dbok || !st.db || !st.lib) return { ok: false, reason: st.reason || "unavailable" };
        return { ok: true };
      });
    });
  }

  function adminWatch(col, approvedValue, fn) {
    adminReady().then(function (r) {
      if (!r.ok) { try { fn([], r.reason); } catch (e) { } return; }
      try {
        var q = st.lib.query(st.lib.collection(st.db, col), st.lib.where("approved", "==", approvedValue));
        st.lib.onSnapshot(q, function (snap) {
          var out = [];
          snap.forEach(function (d) {
            var v = d.data() || {};
            out.push({
              id: d.id,
              name: str(v.name, 60),
              role: v.role === "parent" ? "parent" : "student",
              grade: str(v.grade, 80),
              text: str(v.text, 900),
              img: imgField(v.img),
              score: num(v.score),
              total: num(v.total),
              date: str(v.date, 20),
              createdAt: millis(v.createdAt)
            });
          });
          out.sort(newestFirst);
          try { fn(out.slice(0, MAX_ITEMS), ""); } catch (e) { }
        }, function (err) {
          log("admin read failed", col, err && err.code);
          try { fn([], (err && err.code) || "read"); } catch (e) { }
        });
      } catch (e) { try { fn([], "query"); } catch (e2) { } }
    });
  }

  function adminWrite(fn) {
    return adminReady().then(function (r) {
      if (!r.ok) return { ok: false, reason: r.reason };
      try {
        return Promise.resolve(fn(st.lib, st.db)).then(function () { return { ok: true }; }, function (err) {
          log("admin write failed", err && err.code);
          return { ok: false, reason: (err && err.code) || "write" };
        });
      } catch (e) { return { ok: false, reason: "write" }; }
    }, function () { return { ok: false, reason: "unavailable" }; });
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


    /* ---------- the games access code ----------
       settings/access is one document: { code: "MARWA2027" }.
       Read is open to everyone (the games need it before anyone signs in),
       write is her account only (see the rules file). If anything fails the
       caller gets null and the games use their built-in fallback code. */
    getAccessCode: function () {
      var url = "https://firestore.googleapis.com/v1/projects/" + CONFIG.projectId +
                "/databases/(default)/documents/settings/access?key=" + CONFIG.apiKey;
      return fetch(url, { cache: "no-store" }).then(function (r) {
        if (!r.ok) return null;
        return r.json();
      }).then(function (j) {
        var f = j && j.fields;
        if (!f || !f.code) return null;
        var v = f.code.stringValue;
        if (v === undefined && f.code.integerValue !== undefined) v = f.code.integerValue;
        v = String(v === undefined || v === null ? "" : v).replace(/\s+/g, "");
        return v ? v.toUpperCase() : null;
      }, function () { return null; });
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

  api.admin = {
    allowedEmail: ALLOWED_EMAIL,

    /* save the games access code from admin.html */
    setAccessCode: function (code) {
      var v = String(code === undefined || code === null ? "" : code).replace(/\s+/g, "");
      if (v.length < 4) return Promise.resolve({ ok: false, reason: "invalid" });
      return adminWrite(function (lib, db) {
        return lib.setDoc(lib.doc(db, "settings", "access"), {
          code: v.toUpperCase(),
          updatedAt: lib.serverTimestamp()
        }, { merge: true });
      });
    },

    /* what is stored right now (admin page fills the field with it) */
    getAccessCodeAdmin: function () {
      return adminReady().then(function (r) {
        if (!r.ok) return { ok: false, reason: r.reason };
        return st.lib.getDoc(st.lib.doc(st.db, "settings", "access")).then(function (snap) {
          var d = (snap && snap.exists && snap.exists()) ? snap.data() : null;
          return { ok: true, code: d && d.code ? String(d.code) : "" };
        }, function () { return { ok: false, reason: "read" }; });
      });
    },

    /* fn({signedIn, email, name, allowed, reason}) now and on every change */
    onAuth: function (fn) {
      if (typeof fn === "function") authFns.push(fn);
      bootAuth().then(function () {
        if (typeof fn === "function") { try { fn(whoami()); } catch (e) { } }
      });
      return api;
    },

    signIn: function () {
      return bootAuth().then(function (ok) {
        if (!ok) return { ok: false, reason: whoami().reason || "auth" };
        var m = authSt.mod, a = authSt.auth;
        var provider = new m.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        /* Phones and tablets block or instantly close the popup, which comes
           back as a cancel. On any touch device go straight to the redirect,
           which is the flow Google recommends there anyway. */
        if (isTouchish()) {
          return m.signInWithRedirect(a, provider).then(function () {
            return { ok: true, redirected: true };
          }, function (err) {
            return { ok: false, reason: authError(err) };
          });
        }
        return m.signInWithPopup(a, provider).then(function () {
          return { ok: true };
        }, function (err) {
          var reason = authError(err);
          if (reason === "popup-blocked") {
            return m.signInWithRedirect(a, provider).then(function () { return { ok: true, redirected: true }; },
              function (e2) { return { ok: false, reason: authError(e2) }; });
          }
          /* the window was closed before it finished: say so, never silence */
          if (reason === "cancelled") return { ok: false, reason: "closed" };
          return { ok: false, reason: reason };
        });
      }, function () { return { ok: false, reason: "auth" }; });
    },

    signOut: function () {
      if (!authSt.auth || !authSt.mod) return Promise.resolve({ ok: true });
      return authSt.mod.signOut(authSt.auth).then(function () { return { ok: true }; },
        function () { return { ok: false, reason: "signout" }; });
    },

    me: whoami,

    /* fn(list, reason) for reviews waiting for approval */
    pendingReviews: function (fn) { adminWatch(COL_REVIEWS, false, fn); return api; },

    /* fn(list, reason) for the shields that are already on the board */
    liveShields: function (fn) { adminWatch(COL_SHIELDS, true, fn); return api; },

    approveReview: function (id) {
      if (!id) return Promise.resolve({ ok: false, reason: "id" });
      return adminWrite(function (lib, db) {
        return lib.updateDoc(lib.doc(db, COL_REVIEWS, id), { approved: true });
      });
    },

    deleteReview: function (id) {
      if (!id) return Promise.resolve({ ok: false, reason: "id" });
      return adminWrite(function (lib, db) {
        return lib.deleteDoc(lib.doc(db, COL_REVIEWS, id));
      });
    },

    deleteShield: function (id) {
      if (!id) return Promise.resolve({ ok: false, reason: "id" });
      return adminWrite(function (lib, db) {
        return lib.deleteDoc(lib.doc(db, COL_SHIELDS, id));
      });
    },

    /* a shield she adds by hand, for a student who sent it on WhatsApp:
       name, grade, score, total, date -> approved:true (on the board at once),
       the same document a student's own "سجّل درعك" writes */
    addShield: function (data) {
      var d = data || {};
      var score = Number(d.score), total = Number(d.total);
      var payload = {
        name: str(d.name, 40),
        grade: str(d.grade, 60),
        score: isFinite(score) ? Math.round(score * 10) / 10 : 0,
        total: isFinite(total) ? Math.round(total * 10) / 10 : 0,
        date: str(d.date, 20) || todayDMY(),
        /* shields are live the moment they are written: the board reads
           approved == true, so a hand-added shield needs no moderation */
        approved: true
      };
      if (payload.name.length < 2 || !(payload.total > 0)) {
        return Promise.resolve({ ok: false, reason: "invalid" });
      }
      if (payload.score < 0) return Promise.resolve({ ok: false, reason: "invalid" });
      return adminWrite(function (lib, db) {
        payload.createdAt = lib.serverTimestamp();
        return lib.addDoc(lib.collection(db, COL_SHIELDS), payload);
      });
    },

    /* a review she writes herself, picture optional. The rules only let a
       review be created unapproved, the same shape a student's own review
       takes, so it is created that way and then published in the same
       signed-in session. If the publish is refused the review is still saved:
       it waits in her approval list, she taps Approve there, and the caller
       gets reason "pending" instead of a failure. */
    addReview: function (data) {
      var d = data || {};
      var payload = {
        name: str(d.name, 40),
        role: d.role === "parent" ? "parent" : "student",
        grade: str(d.grade, 60),
        text: str(d.text, 900),
        img: imgField(d.img),
        approved: false
      };
      if (payload.name.length < 2 || (payload.text.length < 4 && !payload.img)) {
        return Promise.resolve({ ok: false, reason: "invalid" });
      }
      var newId = "";
      return adminWrite(function (lib, db) {
        payload.createdAt = lib.serverTimestamp();
        return lib.addDoc(lib.collection(db, COL_REVIEWS), payload).then(function (ref) {
          newId = (ref && ref.id) || "";
        });
      }).then(function (res) {
        /* the create itself was refused: nothing was saved */
        if (!res || !res.ok) return res;
        if (!newId) return { ok: false, reason: "pending" };
        return adminWrite(function (lib, db) {
          return lib.updateDoc(lib.doc(db, COL_REVIEWS, newId), { approved: true });
        }).then(function (up) {
          if (up && up.ok) return { ok: true, id: newId };
          return { ok: false, reason: "pending", id: newId };
        }, function () {
          return { ok: false, reason: "pending", id: newId };
        });
      });
    }
  };

  /* index.html asks for live data straight away; grade pages warm it in the
     background so the shield button is instant when a student taps it */
  if (document.currentScript && document.currentScript.getAttribute("data-warm") === "1") {
    boot();
  }
})();
