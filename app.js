// Daily Words – flashcards, dictation, listening and printable sheets with spaced review.
// Word data comes from data.json, which scripts/build.mjs builds from words/*.json.
(function () {
  "use strict";

  // ---------- helpers ----------
  function el(tag, attrs) {
    var e = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === false || v == null) return;
      if (k === "class") e.className = v;
      else if (k.indexOf("on") === 0) e.addEventListener(k.slice(2), v);
      else if (k === "value") e.value = v;
      else if (k === "checked") e.checked = !!v;
      else e.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) add(e, arguments[i]);
    return e;
  }
  function add(e, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(e, x); }); return; }
    e.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem("dw." + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem("dw." + k, JSON.stringify(v)); } catch (e) {} }
  };
  function norm(s) { return String(s).trim().toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, " "); }
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function ymd(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function today() { return ymd(new Date()); }
  function addDays(s, n) { var p = s.split("-").map(Number); return ymd(new Date(p[0], p[1] - 1, p[2] + n)); }
  function key(w) { return w.en.trim().toLowerCase(); }

  // Split the example sentence around the word so it can be blanked or bolded.
  function splitSentence(w) {
    if (!w.sentence) return null;
    var m = new RegExp("\\b" + escRe(w.en) + "\\w*", "i").exec(w.sentence);
    if (!m) return null;
    return [w.sentence.slice(0, m.index), m[0], w.sentence.slice(m.index + m[0].length)];
  }
  function blank(w) { return "_".repeat(Math.max(6, w.en.length + 2)); }
  function hintText(w) {
    return w.en.split("").map(function (c, i) { return c === " " ? "  " : (i === 0 || w.en[i - 1] === " " ? c : "_"); }).join(" ");
  }

  // ---------- speech ----------
  var canSpeak = "speechSynthesis" in window;
  // Phones (iPhone especially) also list joke / robot voices (Bubbles, Grandpa, Rocko …) as English voices,
  // so pick by quality instead of taking the first en-GB one. The learner can choose a voice in the footer.
  var voicePref = store.get("voice", "");   // voiceURI, "" = automatic
  var voiceRate = store.get("voiceRate", 0.85);
  var ODD_VOICE = /Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Ralph|Kathy|Eddy|Flo\b|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Novelty/i;
  function englishVoices() { return canSpeak ? speechSynthesis.getVoices().filter(function (v) { return /^en[-_]/i.test(v.lang); }) : []; }
  function voiceScore(v) {
    var s = 0;
    if (ODD_VOICE.test(v.name)) s -= 100;
    if (/en[-_]GB/i.test(v.lang)) s += 30; else if (/en[-_]US/i.test(v.lang)) s += 15;
    if (/Natural|Neural|Premium|Enhanced|Online/i.test(v.name)) s += 25;
    if (/Google UK English|Daniel|Kate|Serena|Arthur|Martha|Oliver|Stephanie|Sonia|Libby|Ryan|Hazel|George|Susan|Samantha|Karen|Moira/i.test(v.name)) s += 20;
    if (/compact/i.test(v.name)) s -= 10;
    return s;
  }
  function bestVoice() {
    var list = englishVoices();
    var chosen = voicePref && list.find(function (v) { return v.voiceURI === voicePref; });
    if (chosen) return chosen;
    return list.slice().sort(function (x, y) { return voiceScore(y) - voiceScore(x); })[0] || null;
  }
  function speak(text) {
    if (!canSpeak) return;
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    var v = bestVoice();
    if (v) u.voice = v;
    u.lang = v ? v.lang : "en-GB";
    u.rate = voiceRate;
    speechSynthesis.speak(u);
  }
  function renderVoiceBox() {
    if (!canSpeak) return null;
    var sel = el("select", { "aria-label": "Voice 声音", onchange: function () { voicePref = sel.value; store.set("voice", voicePref); speak("Hello, this is your daily word."); } });
    function fill() {
      sel.textContent = "";
      var list = englishVoices().slice().sort(function (x, y) { return voiceScore(y) - voiceScore(x); });
      var auto = list[0];
      sel.append(el("option", { value: "" }, "自动 Auto（推荐）" + (auto ? "：" + auto.name : "")));
      list.forEach(function (v) {
        sel.append(el("option", { value: v.voiceURI }, (ODD_VOICE.test(v.name) ? "🤪 " : "") + v.name + " · " + v.lang));
      });
      sel.value = list.some(function (v) { return v.voiceURI === voicePref; }) ? voicePref : "";
    }
    fill();
    speechSynthesis.addEventListener("voiceschanged", fill);
    return el("details", { class: "progress-box" },
      el("summary", null, "🔊 发音 Voice"),
      el("p", null, "声音来自手机 / 电脑自带的朗读引擎，所以不同设备听起来不一样。选一个你觉得最自然的。" +
        "（iPhone 可以在「设置 → 辅助功能 → 朗读内容 → 声音 → 英语」下载「增强 / 高级」声音，听起来更自然。）"),
      el("label", { class: "mf" }, "声音 Voice", sel),
      el("div", { class: "tools seg4" }, [[0.7, "🐢 慢"], [0.85, "正常"], [1, "快一点"]].map(function (r) {
        return el("button", { class: "btn", type: "button", "aria-pressed": String(voiceRate === r[0]), onclick: function (e) {
          voiceRate = r[0]; store.set("voiceRate", voiceRate);
          e.target.parentNode.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b === e.target)); });
          speak("Hello, this is your daily word.");
        } }, r[1]);
      }).concat(el("button", { class: "btn", type: "button", onclick: function () { speak("Hello, this is your daily word."); } }, "▶ 试听"))));
  }
  if (canSpeak) speechSynthesis.getVoices();

  // ---------- spaced review (Leitner boxes) ----------
  // box 0 = wrong (review again today); box n = next review after INTERVALS[n] days.
  var INTERVALS = [0, 1, 2, 4, 7, 15, 30];
  var MAX_BOX = INTERVALS.length - 1;
  var srs = store.get("srs", {});
  // info = { mode: "write"|"listen"|"cards", answer: what was typed }
  function grade(w, result, info) {
    var k = key(w), cur = srs[k] || { box: 0 }, box, due, t = today();
    if (result === "good") { box = Math.min(MAX_BOX, (cur.box || 0) + 1); due = addDays(t, INTERVALS[box]); }
    else if (result === "unsure") { box = Math.max(1, cur.box || 0); due = addDays(t, 1); }
    else { box = 0; due = t; }
    srs[k] = { box: box, due: due, last: t, first: cur.first || t, ts: Date.now() };
    store.set("srs", srs);
    logEvent(k, result, info || {});
    progressChanged();
  }
  function isDue(w) { var s = srs[key(w)]; return !!s && s.due <= today(); }

  // ---------- practice history (for summaries) ----------
  // log[date] = { m: {write: n, listen: n, cards: n},
  //               w: { word: {o: spelled right, x: spelled wrong, c: knew (cards), f: forgot, u: unsure, a: [wrong spellings]} } }
  // myLog = this device's own history (synced as is); log = this device + other devices added together (for summaries).
  var myLog = store.get("log", {});
  var otherLogs = store.get("otherLogs", {});
  var log = {};
  function mergeLogInto(t, s) {
    Object.keys(s || {}).forEach(function (d) {
      var sd = s[d], td = t[d] || (t[d] = { m: {}, w: {} });
      Object.keys(sd.m || {}).forEach(function (m) { td.m[m] = (td.m[m] || 0) + sd.m[m]; });
      Object.keys(sd.w || {}).forEach(function (k) {
        var se = sd.w[k], te = td.w[k] || (td.w[k] = {});
        Object.keys(se).forEach(function (f) { if (f === "a") te.a = (te.a || []).concat(se.a).slice(-5); else te[f] = (te[f] || 0) + se[f]; });
      });
    });
  }
  function rebuildLog() { log = {}; mergeLogInto(log, myLog); Object.keys(otherLogs).forEach(function (id) { mergeLogInto(log, otherLogs[id]); }); }
  rebuildLog();
  function logEvent(k, result, info) {
    var t = today(), m = info.mode || "write";
    var day = myLog[t] || (myLog[t] = { m: {}, w: {} });
    day.m[m] = (day.m[m] || 0) + 1;
    var e = day.w[k] || (day.w[k] = {});
    var f = m === "cards" ? (result === "good" ? "c" : result === "unsure" ? "u" : "f") : (result === "good" ? "o" : "x");
    e[f] = (e[f] || 0) + 1;
    if (f === "x" && info.answer != null) { e.a = (e.a || []).concat(norm(info.answer)).slice(-5); }
    var cutoff = addDays(t, -400);
    Object.keys(myLog).forEach(function (d) { if (d < cutoff) delete myLog[d]; });
    store.set("log", myLog);
    rebuildLog();
  }

  // ---------- favourites ----------
  var fav = store.get("fav", {});
  var favDel = store.get("favDel", {}); // key -> when it was un-favourited (so other devices remove it too)
  function isFav(w) { return !!fav[key(w)]; }
  function toggleFav(w) {
    var k = key(w);
    if (isFav(w)) { delete fav[k]; favDel[k] = Date.now(); } else { fav[k] = Date.now(); delete favDel[k]; }
    store.set("fav", fav); store.set("favDel", favDel);
    progressChanged();
  }
  function favBtn(w, compact) {
    function label() { return isFav(w) ? (compact ? "⭐" : "⭐ Saved 已收藏") : (compact ? "☆" : "☆ Save 收藏"); }
    var b = el("button", { class: "btn" + (compact ? " icon" : "") + " fav", type: "button", title: "Favourite 收藏",
      "aria-pressed": String(isFav(w)), onclick: function () {
        toggleFav(w);
        b.textContent = label(); b.setAttribute("aria-pressed", String(isFav(w)));
        refreshHeader();
        var i = document.getElementById("answer"); if (i && !i.readOnly) i.focus();
      } }, label());
    return b;
  }

  // ---------- 📝 my notes: own sentence + note + 一句话串记; optionally synced to GitHub (notes/notes.json) ----------
  // Local: dw.notes = { key: { s, n, c, sync, t, synced } }. Repo: notes/notes.json = { version: 1, notes: { key: { s, n, c, t } } }.
  var notes = store.get("notes", {});
  var remoteNotes = {}; // from data.json (built from notes/notes.json), refreshed by a sync
  var noteOpen = null;  // key of the word whose note editor is open
  var gh = { token: store.get("ghToken", ""), busy: false, msg: "" };
  var REPO = (function () {
    var h = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i), p = location.pathname.split("/")[1];
    return h && p ? h[1] + "/" + p : "skot-chen/daily-words";
  })();
  var NOTES_PATH = "notes/notes.json";
  function hasText(n) { return !!(n && (n.s || n.n || n.c || n.q)); }

  // ❓ questions for AI: the learner writes n.q in a note; an AI answers in answers/answers.json (see AGENTS.md),
  // which the build puts into data.json as "answers": { word: [ { q, a, date } ] }.
  var answers = {};
  function answersFor(k) { return Array.isArray(answers[k]) ? answers[k] : []; }
  function isAnswered(k, q) { return answersFor(k).some(function (x) { return norm(x.q || "") === norm(q); }); }
  function openQuestions() {
    return noteKeys().map(function (k) { var n = noteByKey(k); return { k: k, q: n && n.q, n: n }; })
      .filter(function (x) { return x.q && !isAnswered(x.k, x.q); });
  }
  function noteByKey(k) {
    var l = notes[k], r = remoteNotes[k];
    if (l && r) return (r.t || "") > (l.t || "") ? r : l; // newer one wins (edited on another device)
    return l || r || null;
  }
  function noteOf(w) { var n = noteByKey(key(w)); return hasText(n) ? n : null; }
  function noteKeys() { var o = {}; Object.keys(notes).concat(Object.keys(remoteNotes)).forEach(function (k) { o[k] = 1; }); return Object.keys(o); }
  function chainsFor(w) { // 一句话串记 written on OTHER words that also use this word
    var re = new RegExp("\\b" + escRe(w.en.trim()) + "\\b", "i"), me = key(w), out = [];
    noteKeys().forEach(function (k) { var n = noteByKey(k); if (k !== me && n && n.c && re.test(n.c)) out.push({ k: k, c: n.c }); });
    return out;
  }
  function boldWords(text) { // bold every word of the word list inside a sentence
    return String(text).split(/([A-Za-z][A-Za-z'-]*)/).map(function (p, i) {
      return i % 2 && byKeyAll[p.toLowerCase()] ? el("b", null, p) : p;
    });
  }
  function noteStatus(k) {
    var l = notes[k];
    if (!l || (remoteNotes[k] && (remoteNotes[k].t || "") > (l.t || ""))) return "☁ 来自 GitHub";
    if (!l.sync) return "📱 只在本机 This device";
    return l.synced === l.t ? "☁ 已同步 Synced" : "⏳ 待同步 Not synced yet";
  }
  function noteBox(w) {
    var n = noteOf(w), others = chainsFor(w), ans = answersFor(key(w));
    if (!n && !others.length && !ans.length) return null;
    return el("div", { class: "note" },
      el("div", { class: "note-h" }, "📝 我的笔记 My notes", n ? el("small", { "data-note": key(w) }, noteStatus(key(w))) : null),
      n && n.s ? el("div", null, el("span", { class: "k" }, "✍ 造句 "), boldWords(n.s)) : null,
      n && n.n ? el("div", null, el("span", { class: "k" }, "💬 备注 "), n.n) : null,
      n && n.c ? el("div", null, el("span", { class: "k" }, "🔗 串记 "), boldWords(n.c)) : null,
      n && n.q ? el("div", null, el("span", { class: "k" }, "❓ 疑问 "), n.q,
        el("small", { class: "q-st" }, isAnswered(key(w), n.q) ? " ✓ AI 已解答" : " ⏳ 等 AI 解答")) : null,
      ans.map(function (x) {
        return el("div", { class: "ai-ans" }, el("div", { class: "k" }, "🤖 AI 解答" + (x.q ? "：" + x.q : "")), boldWords(x.a || ""));
      }),
      others.map(function (o) { return el("div", { class: "muted" }, el("span", { class: "k" }, "🔗 也在串记里 (" + o.k + ") "), boldWords(o.c)); }));
  }
  function noteBtn(w) {
    return el("button", { class: "btn", type: "button", "aria-pressed": String(noteOpen === key(w)),
      onclick: function () { noteOpen = noteOpen === key(w) ? null : key(w); render(); } },
      noteOf(w) ? "📝 改笔记 Edit note" : "📝 写笔记 Add note");
  }
  function noteEditor(w) {
    if (noteOpen !== key(w)) return null;
    var k = key(w), n = noteByKey(k) || {}, l = notes[k];
    function area(cls, val, ph) { var t = el("textarea", { class: cls, rows: 2, placeholder: ph }); t.value = val || ""; return t; }
    var s = area("n-s", n.s, "✍ 用 " + w.en + " 造一个自己的句子 Your own sentence…");
    var nt = area("n-n", n.n, "💬 备注：用法、搭配、易混词… Note: usage, collocations…");
    var c = area("n-c", n.c, "🔗 一句话串记：把几个单词串成一句话，例如 I estimate the crop will cope with the harm.");
    var q = area("n-q", n.q, "❓ 有疑问？写下来，之后让 AI 帮你查。例如：chief 和 achieve 有什么关系？");
    var sync = el("input", { type: "checkbox", checked: l ? !!l.sync : true });
    function close() { noteOpen = null; render(); }
    return el("div", { class: "note-edit" },
      el("div", { class: "note-h" }, "📝 我的笔记 My notes — " + w.en),
      s, nt, c, q,
      el("label", { class: "check" }, sync, "☁ 同步到 GitHub（手机、电脑都能看到）Sync to GitHub"),
      gh.token ? null : el("p", { class: "muted" }, "还没连接 GitHub：先保存在本机，到页面最下面「☁ 同步」粘贴钥匙后会自动上传。"),
      el("div", { class: "tools" },
        el("button", { class: "btn primary", type: "button", onclick: function () {
          saveNote(w, { s: s.value.trim(), n: nt.value.trim(), c: c.value.trim(), q: q.value.trim(), sync: sync.checked }); close(); syncNotes();
        } }, "💾 保存 Save"),
        el("button", { class: "btn", type: "button", onclick: close }, "✕ 取消 Cancel"),
        hasText(n) ? el("button", { class: "btn", type: "button", onclick: function () {
          if (!confirm("删除这个词的笔记？Delete this note?")) return;
          saveNote(w, { s: "", n: "", c: "", q: "", sync: !!(remoteNotes[k] || (l && (l.sync || l.synced))) }); close(); syncNotes();
        } }, "🗑 删除 Delete") : null));
  }
  function saveNote(w, v) {
    var k = key(w), old = notes[k] || {};
    var n = { s: v.s, n: v.n, c: v.c, q: v.q || "", sync: v.sync, t: new Date().toISOString(), synced: old.synced || null };
    if (!hasText(n) && !n.synced && !remoteNotes[k]) delete notes[k]; // nothing anywhere to remove
    else notes[k] = n;
    store.set("notes", notes);
  }
  function pendingKeys() {
    return Object.keys(notes).filter(function (k) { var n = notes[k]; return n.sync ? n.synced !== n.t : !!n.synced; });
  }

  // GitHub Contents API, with the user's own fine-grained token (only stored in this browser).
  function b64e(s) { return btoa(unescape(encodeURIComponent(s))); }
  function b64d(s) { return decodeURIComponent(escape(atob(s.replace(/\s/g, "")))); }
  function ghFetch(path, method, body) {
    return fetch("https://api.github.com/repos/" + REPO + path, { method: method || "GET", cache: "no-store",
      headers: { Authorization: "Bearer " + gh.token, Accept: "application/vnd.github+json" },
      body: body ? JSON.stringify(body) : undefined });
  }
  function ghError(e) {
    var s = e && e.status;
    if (s === 401) return "✗ 钥匙无效或已过期 Token invalid or expired.";
    if (s === 403 || s === 404) return "✗ 钥匙没有写入 " + REPO + " 的权限（要选 Contents: Read and write）。";
    return "✗ 同步失败（网络？）稍后会再试。Sync failed, will retry. " + (s || "");
  }
  function setSyncMsg(m) { gh.msg = m; var x = document.getElementById("sync-msg"); if (x) x.textContent = m; }
  function syncNotes(manual, retry) {
    if (!gh.token || gh.busy) return Promise.resolve();
    var todo = pendingKeys();
    gh.busy = true; setSyncMsg("⏳ 正在同步… Syncing…");
    var sha = null, file = { version: 1, notes: {} }, changed = 0;
    return ghFetch("/contents/" + NOTES_PATH + "?ref=main").then(function (r) {
      if (r.status === 404) return null;
      if (!r.ok) throw r;
      return r.json();
    }).then(function (j) {
      if (j) { sha = j.sha; var f = JSON.parse(b64d(j.content)); if (f && f.notes) file = f; }
      todo.forEach(function (k) {
        var n = notes[k], r = file.notes[k];
        if (r && (r.t || "") > (n.t || "")) return; // the repo has a newer edit from another device
        if (n.sync && hasText(n)) { file.notes[k] = { s: n.s, n: n.n, c: n.c, q: n.q || "", t: n.t }; changed++; }
        else if (r) { delete file.notes[k]; changed++; }
      });
      if (!changed) return null;
      return ghFetch("/contents/" + NOTES_PATH, "PUT", { message: "Update my notes (" + changed + ")", branch: "main",
        content: b64e(JSON.stringify(file, null, 2) + "\n"), sha: sha || undefined }).then(function (r) { if (!r.ok) throw r; });
    }).then(function () {
      todo.forEach(function (k) { var n = notes[k]; n.synced = n.sync ? n.t : null; if (!hasText(n)) delete notes[k]; });
      store.set("notes", notes);
      remoteNotes = file.notes;
      gh.busy = false;
      setSyncMsg("✓ 已同步 Synced " + new Date().toTimeString().slice(0, 5) + (changed ? "（上传了 " + changed + " 条，网站约 1 分钟后更新）" : ""));
      document.querySelectorAll("[data-note]").forEach(function (x) { x.textContent = noteStatus(x.getAttribute("data-note")); });
      if (manual || (!quiz && !noteOpen)) render();
    }).catch(function (e) {
      gh.busy = false;
      if (e && (e.status === 409 || e.status === 422) && !retry) return syncNotes(manual, true); // someone pushed meanwhile
      setSyncMsg(ghError(e));
    });
  }
  window.addEventListener("online", function () { if (pendingKeys().length) syncNotes(); });


  // ---------- ☁ learning records sync (progress, favourites, history) ----------
  // Private repo <REPO>-data, one file per device: progress/<deviceId>.json = { srs, fav, favDel, log (this device only) }.
  // Every device reads the other devices' files: srs and favourites → newest change wins; history → added together.
  var DATA_REPO = REPO + "-data";
  var deviceId = store.get("deviceId", "") || (function () { var id = Math.random().toString(36).slice(2, 10); store.set("deviceId", id); return id; })();
  var others = store.get("others", {}); // deviceId -> { sha, name, updated }
  var prog = { busy: false, msg: "", timer: null };
  function deviceName() {
    var u = navigator.userAgent;
    return /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Mac/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows" : "Browser";
  }
  function ghApi(repo, path, method, body) {
    return fetch("https://api.github.com/repos/" + repo + path, { method: method || "GET", cache: "no-store",
      headers: { Authorization: "Bearer " + gh.token, Accept: "application/vnd.github+json" },
      body: body ? JSON.stringify(body) : undefined });
  }
  function msOf(v) { return typeof v === "number" ? v : (Date.parse(v) || 0); }
  function srsTs(e) { return (e && (e.ts || Date.parse(e.last || ""))) || 0; }
  function mergeRemote(d) {
    var changed = false;
    Object.keys(d.srs || {}).forEach(function (k) {
      if (srsTs(d.srs[k]) > srsTs(srs[k])) { srs[k] = d.srs[k]; changed = true; }
    });
    var rf = d.fav || {}, rd = d.favDel || {};
    Object.keys(rf).forEach(function (k) {
      if (msOf(rf[k]) > Math.max(msOf(fav[k] || 0), favDel[k] || 0)) { fav[k] = rf[k]; delete favDel[k]; changed = true; }
    });
    Object.keys(rd).forEach(function (k) {
      if (rd[k] > Math.max(msOf(fav[k] || 0), favDel[k] || 0)) { if (fav[k]) changed = true; delete fav[k]; favDel[k] = rd[k]; }
    });
    return changed;
  }
  function hashStr(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return String(h); }
  function devicesText() {
    var ids = Object.keys(others);
    return "这台设备 This device：" + deviceName() + (ids.length ? "　· 其他设备 Other devices：" + ids.map(function (id) {
      var o = others[id]; return o.name + "（" + String(o.updated).slice(5, 10) + " 更新）"; }).join("、") : "　· 还没有其他设备同步过");
  }
  function setProgMsg(m) { prog.msg = m; var x = document.getElementById("prog-msg"); if (x) x.textContent = m; }
  function progError(e) {
    var s = e && e.status;
    if (s === 401) return "✗ 钥匙无效或已过期 Token invalid or expired.";
    if (s === 403 || s === 404) return "✗ 学习记录没同步：钥匙还没有 " + DATA_REPO + " 的权限。到 GitHub 钥匙设置里把这个仓库也勾上（Contents: Read and write）。";
    return "✗ 学习记录同步失败（网络？）稍后会再试。" + (s || "");
  }
  function progressChanged() {
    if (!gh.token) return;
    clearTimeout(prog.timer);
    prog.timer = setTimeout(function () { prog.timer = null; syncProgress(); }, 15000);
  }
  function syncProgress(manual, retry) {
    if (!gh.token || prog.busy) return Promise.resolve();
    clearTimeout(prog.timer); prog.timer = null;
    prog.busy = true; setProgMsg("⏳ 正在同步学习记录… Syncing records…");
    var mySha = null, changed = false;
    return ghApi(DATA_REPO, "/contents/progress").then(function (r) {
      if (r.status === 404) {
        // 404 = folder not created yet, OR no access to the repo: tell them apart
        return ghApi(DATA_REPO, "").then(function (r2) { if (!r2.ok) throw r2; return []; });
      }
      if (!r.ok) throw r;
      return r.json();
    }).then(function (list) {
      var seen = {}, jobs = [];
      (Array.isArray(list) ? list : []).forEach(function (f) {
        if (!/\.json$/.test(f.name)) return;
        var id = f.name.replace(/\.json$/, "");
        if (id === deviceId) { mySha = f.sha; return; }
        seen[id] = 1;
        if (others[id] && others[id].sha === f.sha && otherLogs[id]) return; // unchanged since last time
        jobs.push(ghApi(DATA_REPO, "/contents/" + f.path).then(function (r) { if (!r.ok) throw r; return r.json(); }).then(function (j) {
          var d = JSON.parse(b64d(j.content));
          mergeRemote(d);
          otherLogs[id] = d.log || {};
          others[id] = { sha: f.sha, name: d.name || "?", updated: d.updated || "" };
          changed = true;
        }));
      });
      Object.keys(others).forEach(function (id) { if (!seen[id]) { delete others[id]; delete otherLogs[id]; changed = true; } });
      return Promise.all(jobs);
    }).then(function () {
      if (changed) {
        store.set("srs", srs); store.set("fav", fav); store.set("favDel", favDel);
        store.set("otherLogs", otherLogs); store.set("others", others); rebuildLog();
      }
      var h = hashStr(JSON.stringify([srs, fav, favDel, myLog]));
      if (mySha && h === store.get("lastUp", "")) return null; // nothing new on this device
      var body = { version: 1, device: deviceId, name: deviceName(), updated: new Date().toISOString(), srs: srs, fav: fav, favDel: favDel, log: myLog };
      return ghApi(DATA_REPO, "/contents/progress/" + deviceId + ".json", "PUT", { message: "Records from " + deviceName(),
        content: b64e(JSON.stringify(body)), sha: mySha || undefined }).then(function (r) { if (!r.ok) throw r; store.set("lastUp", h); });
    }).then(function () {
      prog.busy = false;
      setProgMsg("✓ 学习记录已同步 Records synced " + new Date().toTimeString().slice(0, 5) + " · 共 " + (Object.keys(others).length + 1) + " 台设备");
      var dv = document.getElementById("devices"); if (dv) dv.textContent = devicesText();
      if (changed) { refreshHeader(); if (manual || !quiz) render(); }
    }).catch(function (e) {
      prog.busy = false;
      if (e && (e.status === 409 || e.status === 422) && !retry) return syncProgress(manual, true);
      setProgMsg(progError(e));
    });
  }
  document.addEventListener("visibilitychange", function () {
    if (!gh.token) return;
    if (document.visibilityState === "hidden" && prog.timer) syncProgress();      // leaving: upload now
    else if (document.visibilityState === "visible") syncProgress();              // back: fetch other devices' records
  });

  // The sync settings are behind a password. Only a slow PBKDF2 hash of it is in this (public) code.
  // This keeps other people using the same device out of the settings; notes still sync in the background.
  var SYNC_PW_HASH = "a1e4e90188eb7503fc72b3bbe3bf79cc9539fde5f646e709731e724b25110555";
  var syncUnlocked = (function () { try { return sessionStorage.getItem("dw.syncUnlocked") === "1"; } catch (e) { return false; } })();
  function checkSyncPw(pw) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]).then(function (k) {
      return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode("daily-words-sync"), iterations: 150000 }, k, 256);
    }).then(function (bits) {
      return Array.from(new Uint8Array(bits)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("") === SYNC_PW_HASH;
    });
  }
  function renderSyncBox() {
    if (!syncUnlocked) {
      var pwIn = el("input", { type: "password", class: "token", autocomplete: "off", placeholder: "密码 Password", "aria-label": "Password 密码" });
      var msg = el("p", { class: "muted" });
      function tryUnlock() {
        msg.textContent = "⏳ 检查中… Checking…";
        checkSyncPw(pwIn.value).then(function (ok) {
          if (!ok) { msg.textContent = "✗ 密码不对 Wrong password"; pwIn.value = ""; pwIn.focus(); return; }
          syncUnlocked = true;
          try { sessionStorage.setItem("dw.syncUnlocked", "1"); } catch (e) {}
          renderFooter(); var d = footer.querySelector("details"); if (d) d.open = true;
        });
      }
      return el("details", { class: "progress-box" },
        el("summary", null, "☁ 同步 Sync 🔒" + (pendingKeys().length ? "（⏳ " + pendingKeys().length + " 条待同步）" : "")),
        el("p", null, "输入密码才能打开同步设置。Enter the password to open the sync settings."),
        el("form", { class: "tools", onsubmit: function (e) { e.preventDefault(); tryUnlock(); } }, pwIn,
          el("button", { class: "btn primary", type: "submit" }, "🔓 解锁 Unlock")),
        msg);
    }
    var tokenIn = el("input", { type: "password", class: "token", autocomplete: "off", placeholder: "github_pat_…",
      "aria-label": "GitHub token 钥匙" });
    var local = Object.keys(notes).filter(function (k) { return hasText(notes[k]); }).length;
    return el("details", { class: "progress-box" },
      el("summary", null, "☁ 同步 Sync（学习记录 + 笔记）" + (pendingKeys().length ? "（⏳ " + pendingKeys().length + " 条待同步）" : "")),
      el("p", null, "勾选「同步到 GitHub」的笔记会保存到仓库 " + REPO + " 的 " + NOTES_PATH + "，换手机或电脑打开网站也能看到。" +
        "没勾选的只存在这个浏览器里。现在本机有 " + local + " 条笔记。"),
      el("p", null, "📊 学习记录（进度、复习时间、收藏、错词、总结）会自动保存到你的私有仓库 " + DATA_REPO + "（只有你能看到）。" +
        "每台设备都要连接钥匙，记录会合在一起：手机练的，电脑上也能看到。"),
      el("p", { id: "devices" }, devicesText()),
      gh.token ? [
        el("p", null, "✓ 已连接 GitHub。Connected."),
        el("div", { class: "tools" },
          el("button", { class: "btn primary", type: "button", onclick: function () { syncNotes(true); syncProgress(true); syncInbox().then(function () { if (!quiz) render(); }); } }, "🔄 现在同步 Sync now"),
          el("button", { class: "btn", type: "button", onclick: function () {
            if (!confirm("在这个浏览器里删掉钥匙？笔记不会被删除。Forget the token on this device?")) return;
            gh.token = ""; store.set("ghToken", ""); setSyncMsg(""); renderFooter(); render();
          } }, "🔑 删掉钥匙 Forget token"))
      ] : [
        el("p", null, "第一次使用（每台设备做一次）：① 打开 ",
          el("a", { href: "https://github.com/settings/personal-access-tokens/new", target: "_blank", rel: "noopener" }, "GitHub → 新建钥匙 (fine-grained token)"),
          "；② Repository access 选 Only select repositories → 勾上 " + REPO + " 和 " + DATA_REPO + " 两个；③ Permissions → Contents 选 Read and write；④ 生成后复制，粘贴到下面，点「连接」。" +
          "钥匙只保存在这个浏览器里，不会上传。"),
        el("div", { class: "tools" }, tokenIn,
          el("button", { class: "btn primary", type: "button", onclick: function () {
            var t = tokenIn.value.trim(); if (!t) return;
            gh.token = t; setSyncMsg("⏳ 检查钥匙… Checking…");
            ghFetch("").then(function (r) { if (!r.ok) throw r; return r.json(); }).then(function (j) {
              if (!j.permissions || !j.permissions.push) throw { status: 403 };
              store.set("ghToken", t); renderFooter(); syncNotes(true); syncProgress(true);
            }).catch(function (e) { gh.token = ""; setSyncMsg(ghError(e)); });
          } }, "🔗 连接 Connect"))
      ],
      el("p", { class: "muted", id: "sync-msg" }, gh.msg),
      el("p", { class: "muted", id: "prog-msg" }, prog.msg),
      el("button", { class: "btn", type: "button", onclick: function () {
        syncUnlocked = false; try { sessionStorage.removeItem("dw.syncUnlocked"); } catch (e) {} renderFooter();
      } }, "🔒 锁上 Lock"));
  }

  // ---------- state ----------
  var days = [], allWords = [];
  var app = document.getElementById("app");
  var statsEl = document.getElementById("stats");
  var footer = document.getElementById("footer");
  var mode = store.get("mode", "write");
  var MODE_HELP = {
    write: "✍️ 默写：看中文，打出英文单词，按回车检查。不会可以点「提示」或「例句」。",
    listen: "🎧 听写：听发音，打出英文单词。可以点「播放」再听一次。",
    cards: "🃏 认词（翻卡片）：① 看英文，自己想中文意思 → ② 点「看意思」对答案 → ③ 选「不认识 / 模糊 / 认识」，自动到下一个词。",
    print: "🖨 打印：打印成 A4 纸，用笔默写，答案折到背面。",
    stats: "📊 总结：看今天 / 本周 / 本月练得怎么样，哪些词常错、错在哪里，以及下一步建议。"
  };
  var opts = { shuffle: store.get("shuffle", true), withSentence: store.get("withSentence", false), limit: store.get("limit", 0) };
  var selected = null; // "review" | "fav" | "all" | day id
  var quiz = null;
  var searchEl = document.getElementById("search");
  var searchQ = "";
  var wordSet = {}; // word key -> the set (day) it first appeared in
  var byKeyAll = {}; // word key -> word

  // ---------- ❌ mistakes list (filters) ----------
  var mf = Object.assign({ range: "7", set: "any", type: "any", min: 1, open: false }, store.get("mistakeFilter", {}));
  var MF_RANGES = { today: "今天 Today", "7": "最近 7 天 Last 7 days", "30": "最近 30 天 Last 30 days", all: "全部时间 All time" };
  function mfRange() {
    var t = today();
    if (mf.range === "today") return [t, t];
    if (mf.range === "7") return [addDays(t, -6), t];
    if (mf.range === "30") return [addDays(t, -29), t];
    var first = Object.keys(log).sort()[0] || t;
    return [first < t ? first : t, t];
  }
  // types of mistakes a word had in the period: spelling patterns + "forgot" (cards 不认识 / couldn't recall)
  function mistakeTypes(w, e) {
    var types = {};
    (e.a || []).forEach(function (ans) { types[classify(ans, w.en)] = 1; });
    if (e.f) types.forgot = 1;
    return types;
  }
  function mistakeEntries(ignoreType) {
    var A = aggregate(mfRange());
    return Object.keys(A.words).map(function (k) {
      var e = A.words[k], w = byKeyAll[k];
      return w && { w: w, e: e, miss: e.x + e.f, types: mistakeTypes(w, e) };
    }).filter(function (m) {
      if (!m || m.miss < mf.min) return false;
      if (mf.set !== "any" && (!wordSet[key(m.w)] || wordSet[key(m.w)].id !== mf.set)) return false;
      if (mf.open && !(srs[key(m.w)] && srs[key(m.w)].box === 0)) return false;
      if (!ignoreType && mf.type !== "any" && !m.types[mf.type]) return false;
      return true;
    }).sort(function (a, b) { return b.miss - a.miss; });
  }
  function mistakeWords() { return mistakeEntries().map(function (m) { return m.w; }); }
  function setMf(k, v) { mf[k] = v; store.set("mistakeFilter", mf); quiz = null; refreshHeader(); render(); }
  function renderMistakeFilters() {
    var all = mistakeEntries(true), typeCount = {};
    all.forEach(function (m) { Object.keys(m.types).forEach(function (t) { typeCount[t] = (typeCount[t] || 0) + 1; }); });
    function sel(label, k, options, toVal) {
      var s = el("select", { onchange: function (e) { setMf(k, toVal ? toVal(e.target.value) : e.target.value); } },
        options.map(function (o) { return el("option", { value: o[0] }, o[1]); }));
      s.value = String(mf[k]);
      return el("label", { class: "mf" }, el("span", null, label), s);
    }
    var n = mistakeWords().length;
    return el("section", { class: "card mf-card noprint" },
      el("div", { class: "mf-head" }, el("b", null, "❌ 错词本 My mistakes"), el("span", { class: "muted" }, "符合条件 " + n + " 个词")),
      el("div", { class: "mf-grid" },
        sel("📅 时间 When", "range", Object.keys(MF_RANGES).map(function (k) { return [k, MF_RANGES[k]]; })),
        sel("📚 哪一组 Set", "set", [["any", "全部组 All sets"]].concat(days.map(function (d) { return [d.id, d.date + (d.title ? " · " + d.title : "")]; }))),
        sel("🔍 错误类型 Type", "type", [["any", "全部类型 All types (" + all.length + ")"]].concat(
          Object.keys(PATTERNS).filter(function (t) { return typeCount[t]; })
            .map(function (t) { return [t, PATTERNS[t][0] + " " + PATTERNS[t][1] + " (" + typeCount[t] + ")"]; }))),
        sel("🔁 错了几次 Times wrong", "min", [["1", "1 次以上 1+"], ["2", "2 次以上 2+"], ["3", "3 次以上 3+"]], Number)),
      el("label", { class: "check" }, el("input", { type: "checkbox", checked: mf.open, onchange: function (e) { setMf("open", e.target.checked); } }),
        "只练还没改对的（最近一次还是错的）Only words I still get wrong"),
      mf.type !== "any" && PATTERNS[mf.type] ? el("p", { class: "muted" }, "💡 " + PATTERNS[mf.type][2]) : null);
  }


  // ---------- 📥 word inbox (随手记): jot a word now, the next AI word update adds it properly ----------
  // Private repo <REPO>-data, file inbox/inbox.json = { version: 1, items: [ { id, en, note, t } ] } (never in the public site).
  // Local dw.inbox = { id: { id, en, note, t, del } }: items not uploaded yet, and deletions not uploaded yet.
  // dw.inboxSeen = last copy read from the private repo. Anyone can ADD; only after the password can you SEE the list.
  var INBOX_PATH = "inbox/inbox.json";
  var inboxLocal = store.get("inbox", {});
  var remoteInbox = store.get("inboxSeen", []);
  var inboxBusy = false;
  function inWordList(en) { return !!byKeyAll[String(en).trim().toLowerCase()]; }
  function inboxItems() {
    var out = [], seen = {};
    remoteInbox.forEach(function (x) { if (x && x.id && !seen[x.id] && !(inboxLocal[x.id] && inboxLocal[x.id].del)) { seen[x.id] = 1; out.push(x); } });
    Object.keys(inboxLocal).forEach(function (id) { var x = inboxLocal[id]; if (!x.del && !seen[id]) { seen[id] = 1; out.push(x); } });
    return out.filter(function (x) { return !inWordList(x.en); }).sort(function (a, b) { return a.t < b.t ? -1 : 1; });
  }
  function inboxPending() { return Object.keys(inboxLocal).length; }
  function addToInbox(en, note) {
    en = String(en || "").trim(); note = String(note || "").trim();
    if (!en) return false;
    if (inWordList(en)) { alert("「" + en + "」已经在单词表里了，可以直接搜索。 Already in the word list."); return false; }
    if (inboxItems().some(function (x) { return norm(x.en) === norm(en); })) { alert("「" + en + "」已经在随手记里了。 Already in the inbox."); return false; }
    var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    inboxLocal[id] = { id: id, en: en, note: note, t: new Date().toISOString() };
    store.set("inbox", inboxLocal);
    syncInbox();
    return true;
  }
  function removeFromInbox(id) {
    if (inboxLocal[id] && !remoteInbox.some(function (x) { return x.id === id; })) delete inboxLocal[id]; // never uploaded
    else inboxLocal[id] = { id: id, del: true };
    store.set("inbox", inboxLocal);
    syncInbox();
  }
  function syncInbox(retry) {
    if (!gh.token || inboxBusy) return Promise.resolve();
    inboxBusy = true;
    var sha = null, file = { version: 1, items: [] }, changed = 0, todo = Object.keys(inboxLocal);
    return ghApi(DATA_REPO, "/contents/" + INBOX_PATH + "?ref=main").then(function (r) {
      if (r.status === 404) return null;
      if (!r.ok) throw r;
      return r.json();
    }).then(function (j) {
      if (j) { sha = j.sha; var f = JSON.parse(b64d(j.content)); if (f && Array.isArray(f.items)) file = f; }
      todo.forEach(function (id) {
        var x = inboxLocal[id], i = file.items.findIndex(function (y) { return y.id === id; });
        if (x.del) { if (i >= 0) { file.items.splice(i, 1); changed++; } }
        else if (i < 0) { file.items.push({ id: x.id, en: x.en, note: x.note || "", t: x.t }); changed++; }
      });
      var before = file.items.length; // words that are in the word list now are done: tidy them away
      file.items = file.items.filter(function (y) { return !inWordList(y.en); });
      changed += before - file.items.length;
      if (!changed) return null;
      return ghApi(DATA_REPO, "/contents/" + INBOX_PATH, "PUT", { message: "Update word inbox (" + file.items.length + " waiting)", branch: "main",
        content: b64e(JSON.stringify(file, null, 2) + "\n"), sha: sha || undefined }).then(function (r) { if (!r.ok) throw r; });
    }).then(function () {
      todo.forEach(function (id) { delete inboxLocal[id]; });
      store.set("inbox", inboxLocal);
      remoteInbox = file.items;
      store.set("inboxSeen", remoteInbox);
      inboxBusy = false;
      var box = document.getElementById("inbox-st"); if (box) box.textContent = inboxStatus();
    }).catch(function (e) {
      inboxBusy = false;
      if (e && (e.status === 409 || e.status === 422) && !retry) return syncInbox(true);
    });
  }
  function inboxStatus() {
    if (!gh.token) return "📱 只存在这台设备（连接「☁ 同步」后，手机、电脑会合在一起）";
    return inboxPending() ? "⏳ 待同步 Not synced yet" : "☁ 已同步 Synced";
  }
  function inboxAiText(items) {
    return ["请按这个仓库 AGENTS.md 的步骤，把下面「随手记」里的单词整理成单词组加到网站（如果你能读私有仓库 skot-chen/daily-words-data，整理后把它们从 inbox/inbox.json 删掉）：",
      "https://github.com/" + REPO, "", "随手记的单词："].concat(items.map(function (x) {
        return "- " + x.en + (x.note ? "（" + x.note + "）" : "");
      })).join("\n");
  }
  // A pasted Markdown table (even squashed into one line) is shown as a real table.
  function mdTable(text) {
    if (!/\|\s*:?-{3,}:?\s*\|/.test(text)) return null;
    var rows = (/\n/.test(text) ? text.split(/\n+/) : text.split(/\|\s+\|/)).map(function (r) {
      return r.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(function (c) { return c.trim(); });
    }).filter(function (cells) { return cells.some(function (c) { return c; }) && !cells.every(function (c) { return /^:?-{3,}:?$/.test(c); }); });
    if (rows.length < 2) return null;
    return el("div", { class: "md-table" }, el("table", null,
      el("thead", null, el("tr", null, rows[0].map(function (c) { return el("th", null, c); }))),
      el("tbody", null, rows.slice(1).map(function (r) { return el("tr", null, r.map(function (c) { return el("td", null, c); })); }))));
  }
  function inboxItemView(x) {
    var long = x.en.length > 40 || /\n/.test(x.en);
    var table = long ? mdTable(x.en) : null;
    return el("li", { class: "inbox-item" },
      el("div", { class: "inbox-main" },
        table ? [el("div", { class: "muted" }, "📋 一段笔记 Note"), table]
          : long ? el("div", { class: "inbox-long" }, x.en)
          : el("b", { class: "inbox-word" }, x.en),
        x.note ? el("div", { class: "muted" }, "💬 " + x.note) : null,
        el("small", { class: "muted" }, "记于 " + String(x.t || "").slice(5, 10))),
      el("button", { class: "btn icon", type: "button", title: "删除 Remove", "aria-label": "删除 Remove",
        onclick: function () { if (confirm("从随手记删除这一条？ Remove it?")) { removeFromInbox(x.id); render(); } } }, "✕"));
  }
  function renderInbox() {
    var items = inboxItems();
    var en = el("textarea", { class: "inbox-en", rows: 1, placeholder: "想学的单词 Word（也可以粘贴一段笔记）",
      autocapitalize: "off", spellcheck: "false" });
    var note = el("input", { type: "text", class: "inbox-note", placeholder: "备注（可不写）Note，例如：老写成 unlegal", autocomplete: "off" });
    var msg = el("p", { class: "muted inbox-msg" });
    var form = el("form", { class: "inbox-form", onsubmit: function (e) {
      e.preventDefault();
      if (!addToInbox(en.value, note.value)) return;
      if (syncUnlocked) return render();
      en.value = ""; note.value = "";
      msg.textContent = "✓ 已记下 Saved。下次 AI 更新单词时会一起加进去。";
    } }, en, note, el("button", { class: "btn primary", type: "submit" }, "➕ 记下 Save"));

    var body;
    if (!syncUnlocked) {
      // locked: anyone can add, nobody sees the list
      var pw = el("input", { type: "password", class: "token", placeholder: "密码 Password", autocomplete: "off" });
      var pwMsg = el("span", { class: "muted" });
      body = el("form", { class: "tools inbox-unlock", onsubmit: function (e) {
        e.preventDefault(); pwMsg.textContent = "⏳";
        checkSyncPw(pw.value).then(function (ok) {
          if (!ok) { pwMsg.textContent = "✗ 密码不对"; pw.value = ""; return; }
          syncUnlocked = true; try { sessionStorage.setItem("dw.syncUnlocked", "1"); } catch (er) {}
          renderFooter(); render();
        });
      } }, el("span", { class: "muted" }, "🔒 已记的词只有输入密码才能看"), pw,
        el("button", { class: "btn", type: "submit" }, "🔓 查看 View"), pwMsg);
    } else {
      var copy = el("button", { class: "btn", type: "button", onclick: function () {
        var text = inboxAiText(items);
        var done = function () { copy.textContent = "✓ 已复制 Copied"; setTimeout(function () { copy.textContent = "📋 现在就交给 AI Copy for AI"; }, 2000); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { prompt("Copy 复制:", text); });
        else prompt("Copy 复制:", text);
      } }, "📋 现在就交给 AI Copy for AI");
      body = [
        el("div", { class: "inbox-count" }, items.length ? "等 AI 整理的词：" + items.length + " 个 Waiting: " + items.length : "现在没有等整理的词 Nothing waiting"),
        items.length ? el("ul", { class: "list inbox-list" }, items.map(inboxItemView)) : null,
        el("div", { class: "tools" }, items.length ? copy : null,
          el("button", { class: "btn", type: "button", onclick: function () {
            syncUnlocked = false; try { sessionStorage.removeItem("dw.syncUnlocked"); } catch (er) {} renderFooter(); render();
          } }, "🔒 锁上 Lock")),
        el("p", { class: "muted", id: "inbox-st" }, inboxStatus())];
    }
    return el("section", { class: "card inbox noprint" },
      el("h3", { class: "setup-h" }, "📥 随手记 · 想学的新词"),
      el("p", { class: "muted" }, "看到不会的词就记在这里。下次让 AI 更新单词时，AI 会自动把它们整理进新的一组（音标、例句、词根），整理好就从这里消失。"),
      form, msg, body);
  }

  // ---------- search ----------
  function clearSearch() { searchQ = ""; searchEl.value = ""; }
  function findWords(q) {
    q = norm(q);
    if (!q) return { hits: [], close: [] };
    var latin = /^[a-z' -]+$/.test(q);
    var scored = [];
    allWords.forEach(function (w) {
      var en = norm(w.en), s = 0;
      if (en === q) s = 100;
      else if (en.indexOf(q) === 0) s = 80;
      else if (en.indexOf(q) > 0) s = 60;
      else if (w.zh.indexOf(q) >= 0) s = 70;
      else if (q.length >= 4 && (w.family || []).some(function (f) { return norm(f).indexOf(q) >= 0; })) s = 30;
      else if (q.length >= 2 && noteOf(w) && [noteOf(w).s, noteOf(w).n, noteOf(w).c].join(" ").toLowerCase().indexOf(q) >= 0) s = 20;
      if (s) scored.push({ w: w, s: s });
    });
    scored.sort(function (a, b) { return b.s - a.s || a.w.en.length - b.w.en.length; });
    var hits = scored.map(function (x) { return x.w; });
    // Misspelled English: suggest close words ("did you mean")
    var close = [];
    if (latin && q.length >= 3) {
      close = allWords.filter(function (w) { return hits.indexOf(w) < 0; })
        .map(function (w) { return { w: w, d: lev(q, norm(w.en)) }; })
        .filter(function (x) { return x.d <= Math.max(1, Math.round(x.w.en.length / 4)); })
        .sort(function (a, b) { return a.d - b.d; }).slice(0, 5).map(function (x) { return x.w; });
    }
    return { hits: hits, close: close };
  }
  function statusOf(w) {
    var s = srs[key(w)];
    if (!s) return "没学过 New";
    if (s.box >= 5) return "已掌握 Mastered";
    return s.due <= today() ? "今天要复习 Due today" : "复习中 Learning";
  }
  function resultCard(w) {
    var d = wordSet[key(w)];
    return el("div", { class: "result" },
      el("div", { class: "result-top" }, el("b", { class: "rw" }, w.en), " ",
        w.phonetic ? el("span", { class: "phon" }, w.phonetic) : null, speakBtn(w), favBtn(w, true)),
      el("div", null, w.pos ? el("span", { class: "pos" }, w.pos) : null, w.zh),
      el("div", { class: "muted" }, (d ? d.date + (d.title ? " · " + d.title : "") + "  ·  " : "") + statusOf(w)),
      sentenceBox(w, true),
      rootsBox(w),
      noteBox(w),
      noteEditor(w),
      noteOpen === key(w) ? null : el("div", { class: "tools" }, noteBtn(w)));
  }
  function renderSearch() {
    var r = findWords(searchQ), list = r.hits.length ? r.hits : r.close;
    add(app, el("section", { class: "card" },
      el("div", { class: "muted" }, r.hits.length ? "找到 " + r.hits.length + " 个词 Found " + r.hits.length
        : r.close.length ? "没有完全一样的，你是不是要找：Did you mean:" : "没有找到 No words found"),
      list.slice(0, 30).map(resultCard),
      !r.hits.length && /^[a-z][a-z' -]*$/i.test(searchQ.trim()) ? el("div", { class: "tools" },
        el("button", { class: "btn primary", type: "button", onclick: function () {
          var w = searchQ.trim(); if (addToInbox(w, "")) { clearSearch(); render(); }
        } }, "📥 把「" + searchQ.trim() + "」加到随手记 Add to inbox")) : null,
      list.length ? el("div", { class: "tools" },
        el("button", { class: "btn primary", type: "button", onclick: function () {
          var words = list.slice(0, 30); clearSearch(); setMode("write", words); } }, "✍️ 默写这些词 Practise these (" + Math.min(list.length, 30) + ")"),
        el("button", { class: "btn", type: "button", onclick: function () { clearSearch(); render(); } }, "✕ 关闭搜索 Close")) : null));
  }

  function wordsOf(sel) {
    if (sel === "review") return allWords.filter(isDue);
    if (sel === "fav") return allWords.filter(isFav);
    if (sel === "mistakes") return mistakeWords();
    if (sel === "all") return allWords.slice();
    var d = days.find(function (x) { return x.id === sel; });
    return d ? d.words.slice() : [];
  }

  function refreshHeader() {
    var due = allWords.filter(isDue).length;
    var learned = allWords.filter(function (w) { return srs[key(w)]; }).length;
    var mastered = allWords.filter(function (w) { var s = srs[key(w)]; return s && s.box >= 5; }).length;
    statsEl.textContent = "Learned 已学 " + learned + " / " + allWords.length +
      "  ·  Due today 今日待复习 " + due + "  ·  Mastered 已掌握 " + mastered;
  }

  // ---------- start page: ① how (tabs) → ② which words → ③ how many → Start ----------
  var MODE_NAME = { write: "✍️ 默写", listen: "🎧 听写", cards: "🃏 认词", print: "🖨 打印" };
  var MODE_VERB = { write: "默写", listen: "听写", cards: "认词" };
  function scopeList() {
    var list = [
      { v: "review", label: "📅 今日复习", sub: "Today's review", n: allWords.filter(isDue).length },
      { v: "mistakes", label: "❌ 错词本", sub: "My mistakes", n: mistakeWords().length },
      { v: "fav", label: "⭐ 我的收藏", sub: "Favourites", n: allWords.filter(isFav).length }
    ];
    days.forEach(function (d) { list.push({ v: d.id, label: "📚 " + (d.title || d.date), sub: d.date, n: d.words.length }); });
    list.push({ v: "all", label: "🗂 全部单词", sub: "All words", n: allWords.length });
    return list;
  }
  function scopeName(v) { var s = scopeList().find(function (x) { return x.v === v; }); return s ? s.label : ""; }
  function pickScope(v) { selected = v; store.set("selected", v); quiz = null; render(); }
  function renderSetup() {
    var total = wordsOf(selected).length;
    // ③ only offers counts smaller than the range: a 1-word set shows no 10/20/30 buttons.
    // The saved choice (opts.limit) is kept for bigger ranges; here it just counts as "all" when it is too big.
    var counts = [10, 20, 30].filter(function (k) { return k < total; });
    var lim = opts.limit && opts.limit < total ? opts.limit : 0;
    var n = mode === "print" || !lim ? total : lim;
    add(app, el("section", { class: "card setup noprint" },
      el("h3", { class: "setup-h" }, "② 选单词范围 Which words"),
      el("div", { class: "scopes" }, scopeList().map(function (s) {
        return el("button", { class: "scope" + (s.n ? "" : " zero"), type: "button", "aria-pressed": String(s.v === selected),
          onclick: function () { pickScope(s.v); } },
          el("span", { class: "s-l" }, s.label), el("small", null, el("b", { class: "s-n" }, s.n + " 个"), " · " + s.sub));
      }))));
    if (selected === "mistakes") add(app, renderMistakeFilters());
    if (mode === "print") return;
    add(app, el("section", { class: "card setup noprint" },
      el("h3", { class: "setup-h" }, "③ 这次练几个 How many"),
      !total ? null : counts.length ? el("div", { class: "tools seg4", style: "grid-template-columns: repeat(" + (counts.length + 1) + ", 1fr)" },
        [0].concat(counts).map(function (k) {
          return el("button", { class: "btn", type: "button", "aria-pressed": String(lim === k),
            onclick: function () { opts.limit = k; store.set("limit", k); render(); } }, k ? k + " 个" : "全部 " + total + " 个");
        }))
        : el("p", { class: "muted" }, "这个范围一共 " + total + " 个词，全部练习。All " + total + " word" + (total > 1 ? "s" : "") + "."),
      total > 1 ? el("label", { class: "check" }, el("input", { type: "checkbox", checked: opts.shuffle, onchange: function (e) {
        opts.shuffle = e.target.checked; store.set("shuffle", opts.shuffle); } }), "打乱顺序 Shuffle") : null,
      total ? el("button", { class: "btn primary big start", type: "button", id: "start", onclick: function () { startQuiz(); } },
          "▶ 开始" + (MODE_VERB[mode] || "") + " Start（" + n + " 个词）")
        : el("p", { class: "muted" }, selected === "review" ? "🎉 今天没有要复习的词，选别的范围吧。Nothing due today."
          : selected === "fav" ? "还没有收藏。练习时点「☆ 收藏」，单词就会出现在这里。"
          : selected === "mistakes" ? "没有符合条件的错词，换个时间或类型试试。" : "这里还没有单词。")));
    add(app, renderInbox());
  }

  // ---------- quiz flow ----------
  function startQuiz(list) {
    var words = list || wordsOf(selected);
    var custom = list ? "自选 Custom" : null;
    if (!list) { if (opts.shuffle) words = shuffle(words); if (opts.limit) words = words.slice(0, opts.limit); }
    // pos = the word being worked on; back = how many finished words we are looking back at;
    // done[i] = result of finished word i ({answer, ok} or {rating}).
    quiz = { words: list && opts.shuffle ? shuffle(words) : words, pos: 0, right: 0, wrong: [], done: [], back: 0,
             revealed: false, checked: false, ok: false, hint: false, sentence: false, answer: "", custom: custom };
    render();
    autoSpeak();
  }
  function current() { return quiz.words[quiz.pos]; }
  function autoSpeak() {
    if (!quiz || quiz.pos >= quiz.words.length) return;
    var q = quiz, pos = quiz.pos;
    if (mode === "cards" || mode === "listen") setTimeout(function () {
      if (quiz === q && quiz.pos === pos && quiz.back === 0) speak(current().en); // still on the same word
    }, 250);
  }
  function next() {
    noteOpen = null;
    quiz.pos++;
    quiz.revealed = quiz.checked = quiz.hint = quiz.sentence = quiz.roots = false;
    quiz.answer = "";
    render();
    autoSpeak();
  }
  function rate(result) {
    var w = current(), k = key(w);
    // keep the progress from before this rating, so the rating can be changed later when looking back
    var prev = srs[k] ? JSON.parse(JSON.stringify(srs[k])) : null;
    grade(w, result, { mode: "cards" });
    quiz.done[quiz.pos] = { rating: result, prev: prev, day: today() };
    if (result === "good") quiz.right++; else quiz.wrong.push(w);
    refreshHeader();
    next();
  }
  function check(value) {
    var w = current();
    quiz.answer = value;
    quiz.checked = true;
    quiz.ok = norm(value) === norm(w.en);
    quiz.done[quiz.pos] = { answer: value, ok: quiz.ok };
    grade(w, quiz.ok ? "good" : "bad", { mode: mode, answer: value });
    if (quiz.ok) quiz.right++; else quiz.wrong.push(w);
    refreshHeader();
    render();
    speak(w.en);
  }

  // ---------- going back to finished words ----------
  function canGoBack() { return quiz.pos - quiz.back > 0; }
  function goBack() {
    noteOpen = null;
    if (!canGoBack()) return;
    var i = document.getElementById("answer");
    if (quiz.back === 0 && i && !quiz.checked) quiz.answer = i.value; // keep what was typed
    quiz.back++;
    render();
  }
  function goForward() { noteOpen = null; if (quiz.back > 0) { quiz.back--; render(); } }
  function prevBtn() {
    return canGoBack() ? el("button", { class: "btn", type: "button", onclick: goBack }, "← Previous 上一个") : null;
  }
  var RATING = { bad: "😕 Forgot 不认识", unsure: "🤔 Not sure 模糊", good: "😀 Knew it 认识" };

  // undo one practice record (used when a Cards rating is changed)
  function unlogEvent(k, result, day) {
    var d = myLog[day]; if (!d) return;
    var f = result === "good" ? "c" : result === "unsure" ? "u" : "f";
    if (d.m.cards) d.m.cards--;
    var e = d.w[k]; if (!e) return;
    if (e[f]) e[f]--;
    if (!e[f]) delete e[f];
    if (!Object.keys(e).length) delete d.w[k];
    store.set("log", myLog);
    rebuildLog();
  }
  function changeRating(idx, result) {
    var r = quiz.done[idx], w = quiz.words[idx], k = key(w);
    if (!r || r.rating === result) return;
    if (r.prev) srs[k] = r.prev; else delete srs[k];
    unlogEvent(k, r.rating, r.day);
    if (r.rating === "good") quiz.right--; else { var i = quiz.wrong.indexOf(w); if (i >= 0) quiz.wrong.splice(i, 1); }
    grade(w, result, { mode: "cards" });
    if (result === "good") quiz.right++; else quiz.wrong.push(w);
    r.rating = result; r.day = today();
    refreshHeader();
    render();
  }

  function renderPast() {
    var idx = quiz.pos - quiz.back;
    var w = quiz.words[idx], r = quiz.done[idx] || {};
    var total = quiz.words.length;
    add(app, el("section", { class: "card" },
      el("div", { class: "progress" }, el("span", null, (idx + 1) + " / " + total + "  ·  Looking back 回看"),
        el("span", null, "✓ " + quiz.right + "   ✗ " + quiz.wrong.length)),
      el("div", { class: "meter" }, el("i", { style: "width:" + (idx / total * 100) + "%" })),
      el("div", { class: "word" }, w.en, speakBtn(w)),
      w.phonetic ? el("div", { class: "phon" }, w.phonetic) : null,
      el("div", { class: "meaning" }, w.pos ? el("span", { class: "pos" }, w.pos) : null, w.zh),
      noteEditor(w),
      noteBox(w),
      sentenceBox(w, true),
      rootsBox(w),
      r.rating ? [el("p", { class: "rate-q" }, "你选了（可以改）You chose — tap to change:"),
        el("div", { class: "rate" }, ["bad", "unsure", "good"].map(function (k) {
          return el("button", { class: "btn " + { bad: "bad", unsure: "mid", good: "good" }[k] + (r.rating === k ? " chosen" : ""), type: "button",
            "aria-pressed": String(r.rating === k), onclick: function () { changeRating(idx, k); } },
            RATING[k].split(" ")[0] + " " + RATING[k].split(" ").slice(-1)[0], r.rating === k ? el("kbd", null, "✓ 已选 Chosen") : null);
        }))]
        : "answer" in r ? el("div", { class: "feedback " + (r.ok ? "ok" : "no") },
            (r.ok ? "✓ Correct 正确 — you wrote 你写的: " : "✗ You wrote 你写的: "), el("b", null, r.answer)) : null,
      el("div", { class: "tools" }, prevBtn(), favBtn(w), noteBtn(w),
        el("button", { class: "btn primary", type: "button", id: "forward", onclick: goForward },
          quiz.back > 1 ? "Next 下一个 →" : "Back to where I was 回到当前 →")),
      el("p", { class: "muted" }, "← → keys also work. 也可以用键盘左右方向键。")));
    setTimeout(function () { var b = document.getElementById("forward"); if (b && !noteOpen) b.focus(); }, 0);
  }

  // ---------- views ----------
  function progressBar() {
    var total = quiz.words.length;
    return [
      el("div", { class: "progress" }, el("span", null, "第 " + (quiz.pos + 1) + " 个 / 共 " + total + " 个"),
        el("span", null, "✓ " + quiz.right + "   ✗ " + quiz.wrong.length)),
      el("div", { class: "meter" }, el("i", { style: "width:" + (quiz.pos / total * 100) + "%" }))
    ];
  }
  function speakBtn(w) {
    return canSpeak ? el("button", { class: "btn icon", type: "button", title: "Listen 发音", "aria-label": "Listen 发音",
      onclick: function () { speak(w.en); } }, "🔊") : null;
  }
  function sentenceBox(w, showWord) {
    var parts = splitSentence(w);
    if (!w.sentence) return null;
    return el("div", { class: "sentence" },
      el("div", null, parts ? [parts[0], showWord ? el("b", null, parts[1]) : blank(w), parts[2]] : (showWord ? w.sentence : null)),
      w.sentence_zh ? el("div", { class: "zh" }, w.sentence_zh) : null);
  }

  // 🧩 word roots: real breakdown, real cognate hook, word family; mnemonic is marked as not real etymology
  function rootsBox(w) {
    if (!w.roots && !w.hook && !w.family && !w.mnemonic) return null;
    return el("div", { class: "roots" },
      el("div", { class: "roots-h" }, "🧩 词根拆解 Word roots"),
      w.roots ? el("div", null, w.roots) : null,
      w.hook ? el("div", null, el("span", { class: "k" }, "🔗 熟词 "), w.hook) : null,
      w.family && w.family.length ? el("div", null, el("span", { class: "k" }, "🌲 同族 "), w.family.join(" · ")) : null,
      w.mnemonic ? el("div", { class: "mn" }, el("span", { class: "k" }, "💭 联想 "), w.mnemonic,
        el("small", null, "（帮助记忆的联想，不是真词源）")) : null);
  }

  function renderCards() {
    var w = current();
    var body = [progressBar(),
      el("div", { class: "word" }, w.en, speakBtn(w)),
      w.phonetic ? el("div", { class: "phon" }, w.phonetic) : null];
    if (!quiz.revealed) {
      body.push(el("p", { class: "muted" }, "Do you know this word? Think first, then check. 先想一想意思，再看答案。"),
        el("div", { class: "tools" }, el("button", { class: "btn primary big", type: "button", id: "reveal",
          onclick: function () { quiz.revealed = true; render(); } }, "Show meaning 看意思", el("small", null, "Space"))));
    } else {
      // Rating buttons come right after the meaning so they are on screen; choosing one goes to the next word.
      body.push(el("div", { class: "meaning" }, w.pos ? el("span", { class: "pos" }, w.pos) : null, w.zh),
        el("p", { class: "rate-q" }, "刚才你想对了吗？选一个，就会到下一个词 →"),
        el("div", { class: "rate" },
          el("button", { class: "btn bad", type: "button", onclick: function () { rate("bad"); } }, "😕 不认识", el("kbd", null, "Forgot → 下一个")),
          el("button", { class: "btn mid", type: "button", onclick: function () { rate("unsure"); } }, "🤔 模糊", el("kbd", null, "Not sure → 下一个")),
          el("button", { class: "btn good", type: "button", onclick: function () { rate("good"); } }, "😀 认识", el("kbd", null, "Knew it → 下一个"))),
        noteEditor(w),
        noteBox(w),
        sentenceBox(w, true),
        rootsBox(w));
    }
    body.push(el("div", { class: "tools" }, prevBtn(), favBtn(w), quiz.revealed ? noteBtn(w) : null));
    add(app, el("section", { class: "card" }, body));
  }

  function renderWrite() {
    var w = current();
    var listen = mode === "listen";
    var parts = splitSentence(w);
    var showPrompt = !listen || quiz.checked;

    var input = el("input", { type: "text", id: "answer", autocomplete: "off", autocapitalize: "off", autocorrect: "off",
      spellcheck: "false", placeholder: "输入英文 Type…", value: quiz.answer,
      readonly: quiz.checked, class: quiz.checked ? (quiz.ok ? "ok" : "no") : "" });
    var form = el("form", { onsubmit: function (e) {
        e.preventDefault();
        if (quiz.checked) return next();
        if (!input.value.trim()) return;
        check(input.value);
      } }, input,
      el("button", { class: "btn primary", type: "submit" }, quiz.checked ? "Next 下一个 →" : "Check 检查"));

    function toggle(name) { return function () { quiz[name] = !quiz[name]; quiz.answer = input.value; render(); }; }

    add(app, el("section", { class: "card" },
      progressBar(),
      listen ? el("div", { class: "tools" },
        el("button", { class: "btn primary big", type: "button", onclick: function () { speak(w.en); input.focus(); } }, "🔊 Play 播放"),
        canSpeak ? null : el("p", { class: "muted" }, "This browser cannot speak. 这个浏览器不能朗读，请用 Write 模式。")) : null,
      showPrompt ? el("div", { class: "prompt" }, w.zh, w.pos ? el("span", { class: "pos" }, w.pos) : null) : null,
      quiz.checked ? null : el("div", { class: "tools" },
        el("button", { class: "btn", type: "button", "aria-pressed": String(quiz.hint), onclick: toggle("hint") }, "💡 Hint 提示"),
        parts ? el("button", { class: "btn", type: "button", "aria-pressed": String(quiz.sentence), onclick: toggle("sentence") }, "📝 Sentence 例句") : null,
        w.roots || w.hook ? el("button", { class: "btn", type: "button", "aria-pressed": String(!!quiz.roots), onclick: toggle("roots") }, "🧩 Roots 词根") : null),
      quiz.hint && !quiz.checked ? el("div", { class: "hint" }, hintText(w),
        el("div", { class: "muted" }, w.en.replace(/ /g, "").length + " letters 个字母")) : null,
      (quiz.sentence && parts) || quiz.checked ? sentenceBox(w, quiz.checked) : null,
      quiz.roots && !quiz.checked ? rootsBox(w) : null,
      form,
      quiz.checked ? el("div", { class: "feedback " + (quiz.ok ? "ok" : "no") },
        quiz.ok ? "✓ Correct! 正确！ " : "✗ Answer 答案: ",
        el("span", { class: "ans" }, w.en), " ", w.phonetic ? el("span", { class: "phon" }, w.phonetic) : null, speakBtn(w)) : null,
      quiz.checked ? rootsBox(w) : null,
      quiz.checked ? [noteEditor(w), noteBox(w)] : null,
      el("div", { class: "tools" }, prevBtn(), favBtn(w), quiz.checked ? noteBtn(w) : null),
      el("p",{ class: "muted" }, quiz.checked ? "Press Enter for the next word. 按回车到下一个。" : "Press Enter to check. 按回车检查。")));
    setTimeout(function () { var i = document.getElementById("answer"); if (i && !noteOpen) i.focus(); }, 0);
  }

  function renderResult() {
    var wrong = quiz.words.length ? quiz.wrong : [];
    var total = quiz.words.length;
    var wasCards = mode === "cards";
    add(app, el("section", { class: "card" },
      el("div", { class: "muted" }, "Finished! 完成了！"),
      el("div", { class: "score" }, quiz.right + " / " + total),
      wrong.length === 0 ? el("p", null, "🎉 All correct! 全部正确！") : null,
      el("div", { class: "tools" },
        prevBtn(),
        wrong.length ? el("button", { class: "btn primary", type: "button", onclick: function () { startQuiz(wrong.slice()); } }, "↻ Only these 只练这些") : null,
        wasCards ? el("button", { class: wrong.length ? "btn" : "btn primary", type: "button",
          onclick: function () { setMode("write", quiz.words.slice()); } }, "✍ Now write them 现在默写") : null,
        el("button", { class: "btn", type: "button", onclick: function () { var c = quiz.custom; startQuiz(quiz.words.slice()); quiz.custom = c; render(); } }, "Start again 全部重来"),
        el("button", { class: "btn", type: "button", onclick: function () { statsPeriod = "day"; setMode("stats"); } }, "📊 Today's summary 今日总结")),
      wrong.length ? [el("p", null, "Practise these again 这些词再练一次:"),
        el("ul", { class: "list" }, wrong.map(function (w) { return el("li", null, el("b", null, w.en), " — " + w.zh, favBtn(w, true), rootsBox(w), noteBox(w)); }))] : null,
      el("p", { class: "muted" }, "Your progress is saved. Words come back in Today's review: 1, 2, 4, 7, 15, 30 days later. " +
        "进度已保存，单词会在 1、2、4、7、15、30 天后回到「今日复习」。")));
  }

  function renderPrint() {
    var words = wordsOf(selected);
    var withS = opts.withSentence;
    var d = days.find(function (x) { return x.id === selected; });
    var title = selected === "review" ? "Today's review 今日复习" : selected === "fav" ? "Favourites 我的收藏" : selected === "mistakes" ? "My mistakes 错词本" : selected === "all" ? "All words 全部单词" : (d.title || "Dictation");
    add(app, el("section", { class: "card" },
      el("div", { class: "noprint tools" },
        el("button", { class: "btn primary", type: "button", onclick: function () { window.print(); } }, "🖨 Print 打印"),
        el("label", { class: "check" }, el("input", { type: "checkbox", checked: withS, onchange: function (e) {
          opts.withSentence = e.target.checked; store.set("withSentence", opts.withSentence); render(); } }), "Sentence version 句子填空版")),
      el("p", { class: "noprint muted" }, "Fold the answer column back along the dashed line. 沿虚线把答案折到背面再默写。"),
      el("div", { class: "sheet-head" }, el("strong", null, title),
        el("span", { class: "muted" }, (d ? d.date : today()) + "   Score 分数: ____ / " + words.length)),
      el("table", { class: "sheet" },
        el("thead", null, el("tr", null, el("th", null, "#"), el("th", null, withS ? "Sentence 句子" : "Chinese 中文"),
          withS ? null : el("th", null, "Write 默写"), el("th", { class: "fold" }, "✂ Answer 答案"))),
        el("tbody", null, words.map(function (w, i) {
          var parts = splitSentence(w);
          return el("tr", null, el("td", { class: "n" }, i + 1),
            withS && parts ? el("td", { class: "s" }, parts[0], blank(w), parts[2], el("span", { class: "muted" }, "  (" + w.zh + ")"))
              : el("td", null, w.pos ? el("span", { class: "pos" }, w.pos) : null, w.zh),
            withS ? null : el("td", { class: "write" }),
            el("td", { class: "fold" }, w.en, w.phonetic ? el("span", { class: "phon" }, w.phonetic) : null));
        })))));
  }

  function renderFooter() {
    footer.textContent = "";
    var fileInput = el("input", { type: "file", accept: ".json,application/json", style: "display:none", onchange: function (e) {
      var f = e.target.files[0]; if (!f) return;
      f.text().then(function (t) {
        var data = JSON.parse(t);
        if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("bad file");
        if (!confirm("Replace progress on this device with the file? 用这个文件替换本设备的进度？")) return;
        if (data.srs) { srs = data.srs || {}; fav = data.fav || {}; myLog = data.log || {}; } else { srs = data; } // old files = srs only
        if (data.notes) { notes = data.notes; store.set("notes", notes); }
        store.set("srs", srs); store.set("fav", fav); store.set("log", myLog); rebuildLog(); progressChanged(); quiz = null; refreshHeader(); renderFooter(); render();
      }).catch(function () { alert("This is not a progress file. 不是进度文件。"); });
    } });
    add(footer, renderSyncBox());
    add(footer, renderVoiceBox());
    // version = when the site was last published (to check a phone is on the newest one)
    var b = builtAt ? new Date(builtAt) : null;
    if (b && !isNaN(b)) add(footer, el("p", { class: "muted version" }, "版本 Version：" + ymd(b) + " " + b.toTimeString().slice(0, 5) +
      "（最后一次更新网站的时间 last update）"));
    add(footer, el("details", { class: "progress-box" },
      el("summary", null, "⚙ Progress 学习进度"),
      el("p", null, gh.token ? "进度会通过「☁ 同步」自动和你的其他设备合在一起。也可以导出一份备份。Progress syncs with your other devices."
        : "进度现在只保存在这个浏览器里。在上面「☁ 同步」连接 GitHub 钥匙后，手机和电脑的记录会合在一起。也可以导出 / 导入。"),
      el("div", { class: "tools" },
        el("button", { class: "btn", type: "button", onclick: function () {
          var a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify({ version: 3, srs: srs, fav: fav, log: myLog, notes: notes })], { type: "application/json" })),
            download: "daily-words-progress-" + today() + ".json" });
          document.body.append(a); a.click(); a.remove();
        } }, "⬇ Export 导出"),
        el("button", { class: "btn", type: "button", onclick: function () { fileInput.click(); } }, "⬆ Import 导入"),
        el("button", { class: "btn", type: "button", onclick: function () {
          if (!confirm("Delete all progress, favourites and history on this device? (Notes are kept.) 删除本设备的全部进度、收藏和记录？（笔记会保留）")) return;
          srs = {}; fav = {}; myLog = {}; store.set("srs", srs); store.set("fav", fav); store.set("log", myLog); rebuildLog(); quiz = null; refreshHeader(); render();
        } }, "Reset 清空"), fileInput)));
  }

  function render() {
    renderView();
    if (noteOpen) setTimeout(function () { var t = document.querySelector(".note-edit textarea"); if (t && document.activeElement.tagName !== "TEXTAREA") t.focus(); }, 0);
  }
  function renderView() {
    app.textContent = "";
    document.querySelectorAll(".tabs button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.mode === mode)); });
    document.getElementById("mode-help").textContent = MODE_HELP[mode] || "";
    if (searchQ.trim()) return renderSearch();
    if (mode === "stats") return renderStats();
    if (mode === "print") { renderSetup(); return wordsOf(selected).length ? renderPrint() : null; }
    if (!quiz || !quiz.words.length) { quiz = null; return renderSetup(); }
    add(app, el("div", { class: "run-bar noprint" },
      el("span", null, (MODE_NAME[mode] || "") + " · " + (quiz.custom || scopeName(selected)) + " · " + quiz.words.length + " 个词"),
      el("button", { class: "btn", type: "button", onclick: function () { quiz = null; render(); } }, "↺ 换范围 Change")));
    if (quiz.back > 0) return renderPast();
    if (quiz.pos >= quiz.words.length) return renderResult();
    if (mode === "cards") renderCards(); else renderWrite();
  }

  function setMode(m, list) {
    noteOpen = null; mode = m; store.set("mode", m); quiz = null; clearSearch();
    if (list && m !== "print") startQuiz(list); else render();
  }

  // ---------- keyboard (cards) ----------
  document.addEventListener("keydown", function (e) {
    if (!quiz || mode === "print" || mode === "stats") return;
    if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === "ArrowLeft" && canGoBack()) { e.preventDefault(); goBack(); return; }
    if (quiz.back > 0) {
      if (e.key === "ArrowRight") { e.preventDefault(); goForward(); }
      return; // Enter/Space go to the focused "next" button
    }
    if (mode !== "cards" || quiz.pos >= quiz.words.length) return;
    if (!quiz.revealed && (e.key === " " || e.key === "Enter")) { e.preventDefault(); quiz.revealed = true; render(); }
    else if (quiz.revealed && (e.key === "1" || e.key === "2" || e.key === "3")) {
      e.preventDefault(); rate(e.key === "1" ? "bad" : e.key === "2" ? "unsure" : "good");
    }
  });

  // ---------- summaries (day / week / month) ----------
  var statsPeriod = store.get("statsPeriod", "day");
  var PERIODS = { day: "今天 Day", week: "本周 Week", month: "本月 Month" };
  var UNIT = { day: "天", week: "周", month: "月" };

  // offset 0 = this day/week/month, -1 = the one before. Weeks start on Monday.
  function periodRange(p, offset) {
    var t = today(), n = t.split("-").map(Number);
    if (p === "day") { var d = addDays(t, offset); return [d, d]; }
    if (p === "week") {
      var dow = (new Date(n[0], n[1] - 1, n[2]).getDay() + 6) % 7;
      var start = addDays(t, -dow + 7 * offset);
      return [start, addDays(start, 6)];
    }
    return [ymd(new Date(n[0], n[1] - 1 + offset, 1)), ymd(new Date(n[0], n[1] + offset, 0))];
  }
  function datesIn(r) { var out = [], d = r[0]; while (d <= r[1]) { out.push(d); d = addDays(d, 1); } return out; }
  function aggregate(r) {
    var res = { words: {}, o: 0, x: 0, c: 0, f: 0, u: 0, active: [], modes: {}, perDay: {} };
    datesIn(r).forEach(function (d) {
      var day = log[d]; if (!day) return;
      res.active.push(d);
      var pd = res.perDay[d] = { o: 0, x: 0, n: 0 };
      Object.keys(day.m || {}).forEach(function (m) { res.modes[m] = (res.modes[m] || 0) + day.m[m]; pd.n += day.m[m]; });
      Object.keys(day.w || {}).forEach(function (k) {
        var e = day.w[k], t = res.words[k] || (res.words[k] = { o: 0, x: 0, c: 0, f: 0, u: 0, a: [] });
        ["o", "x", "c", "f", "u"].forEach(function (f) { t[f] += e[f] || 0; res[f] += e[f] || 0; });
        pd.o += e.o || 0; pd.x += e.x || 0;
        if (e.a) t.a = t.a.concat(e.a);
      });
    });
    return res;
  }
  function pct(a, b) { return b ? Math.round(a / b * 100) : null; }
  function streak() {
    var n = 0, d = today();
    if (!log[d]) d = addDays(d, -1);
    while (log[d]) { n++; d = addDays(d, -1); }
    return n;
  }

  // ----- spelling error patterns -----
  function lev(a, b) {
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  function isSubseq(s, t) { var i = 0; for (var j = 0; j < t.length && i < s.length; j++) if (s[i] === t[j]) i++; return i === s.length; }
  function isVowel(ch) { return "aeiou".indexOf(ch) >= 0; }
  function classify(ans, correct) {
    var a = norm(ans), c = norm(correct), i;
    if (!a || lev(a, c) > Math.max(2, Math.floor(c.length / 2))) return "forgot";
    if (a.length === c.length - 1 && isSubseq(a, c)) {
      for (i = 0; i < c.length && a[i] === c[i]; i++);
      return c[i] === c[i - 1] || c[i] === c[i + 1] ? "double" : "missing";
    }
    if (a.length === c.length + 1 && isSubseq(c, a)) {
      for (i = 0; i < a.length && a[i] === c[i]; i++);
      return a[i] === a[i - 1] || a[i] === a[i + 1] ? "double" : "extra";
    }
    if (a.length === c.length) {
      var diff = [];
      for (i = 0; i < a.length; i++) if (a[i] !== c[i]) diff.push(i);
      if (diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === c[diff[1]] && a[diff[1]] === c[diff[0]]) return "swap";
      if (diff.every(function (k) { return isVowel(a[k]) && isVowel(c[k]); })) return "vowel";
    }
    var pre = 0;
    while (pre < a.length && pre < c.length && a[pre] === c[pre]) pre++;
    if (pre >= 3 && pre >= c.length - 4) return "ending";
    if (a.replace(/[aeiou]/g, "") === c.replace(/[aeiou]/g, "")) return "vowel";
    return "letter";
  }
  var PATTERNS = {
    double: ["双写字母", "Double letters", "按音节读出来再写，注意哪里双写：ef-fi-cien-cy、ac-com-mo-date。"],
    missing: ["漏写字母", "Missing letter", "写完对着音标慢慢读一遍，每个音都要有字母。不发音的字母要单独记。"],
    extra: ["多写字母", "Extra letter", "找出多写的那个字母，用笔圈出来，再正确地写 3 遍。"],
    swap: ["字母顺序颠倒", "Swapped letters", "写得太快了。放慢速度，按音节一节一节写：in-flu-ence。"],
    vowel: ["元音写错", "Wrong vowel", "弱读音 /ə/ 可能是 a、e、i、o、u，光听分不出来，要看着单词记住那个元音。"],
    ending: ["词尾写错", "Wrong ending", "易错词尾单独记：-ence/-ance、-ent/-ant、-ible/-able、-tion/-sion、-ly。"],
    letter: ["个别字母写错", "Wrong letter", "对比你写的和正确的，圈出不一样的字母，再写 3 遍。"],
    forgot: ["完全没想起来", "Couldn't recall", "这些词还没记住：回到「🃏 认词」重新学一遍，收藏后每天练。"]
  };

  function kpi(value, label, sub) {
    return el("div", { class: "kpi" }, el("div", { class: "v" }, value), el("div", { class: "l" }, label),
      sub ? el("div", { class: "d " + sub.cls }, sub.text) : null);
  }

  function renderStats() {
    var p = statsPeriod, r = periodRange(p, 0), A = aggregate(r), B = aggregate(periodRange(p, -1));
    var spelled = A.o + A.x, acc = pct(A.o, spelled), accPrev = pct(B.o, B.o + B.x);
    var attempts = spelled + A.c + A.f + A.u;
    var byKey = {};
    allWords.forEach(function (w) { byKey[key(w)] = w; });
    var newWords = Object.keys(srs).filter(function (k) { var f = srs[k].first; return byKey[k] && f && f >= r[0] && f <= r[1]; }).length;

    // most missed words + error types
    var pat = {}, patTotal = 0;
    var missed = Object.keys(A.words).map(function (k) {
      var e = A.words[k];
      return { w: byKey[k], e: e, miss: e.x + e.f, total: e.o + e.x + e.c + e.f + e.u };
    }).filter(function (m) { return m.w && m.miss > 0; })
      .sort(function (a, b) { return b.miss - a.miss || a.total - b.total; });
    missed.forEach(function (m) {
      m.spell = {};
      m.e.a.forEach(function (ans) {
        var t = classify(ans, m.w.en);
        pat[t] = (pat[t] || 0) + 1; patTotal++;
        m.spell[ans] = t;
      });
    });
    var patKeys = Object.keys(pat).sort(function (a, b) { return pat[b] - pat[a]; });

    // suggestions
    var tips = [], due = allWords.filter(isDue).length, unit = UNIT[p];
    if (!attempts) tips.push(p === "day" ? "今天还没有练习。先做「📅 今日复习」，再学新词，10 分钟就够。"
      : "这个" + unit + "还没有练习记录。每天练 10 分钟，比一次练 1 小时更容易记住。");
    if (due > 30) tips.push("现在有 " + due + " 个词等着复习。先做完复习再学新词，不然会越积越多。");
    if (spelled >= 10 && acc < 60) tips.push("默写正确率 " + acc + "%，有点低。新词放慢一点，每天 10–15 个，多用「💡 提示」和「📝 例句」。");
    else if (spelled >= 10 && acc >= 90) tips.push("默写正确率 " + acc + "%，很棒 👍 可以多加一些新词，或者多用「🎧 听写」提高难度。");
    if (acc != null && accPrev != null && spelled >= 5) {
      if (acc - accPrev >= 5) tips.push("正确率比上一" + unit + "提高了 " + (acc - accPrev) + "% 👏 继续保持。");
      else if (accPrev - acc >= 10) tips.push("正确率比上一" + unit + "下降了 " + (accPrev - acc) + "%。可能新词太多了，先巩固旧词。");
    }
    if (patKeys.length && pat[patKeys[0]] >= 2) tips.push("最常见的错误是「" + PATTERNS[patKeys[0]][0] + "」：" + PATTERNS[patKeys[0]][2]);
    var hard = missed.filter(function (m) { return m.miss >= 3; }).map(function (m) { return m.w.en; });
    if (hard.length) tips.push("这些词错了 3 次以上：" + hard.slice(0, 8).join("、") + "。建议收藏 ⭐，再用每个词造一个和自己生活有关的句子。");
    if (A.modes.write && !A.modes.listen) tips.push("还没用过「🎧 听写」。听写能同时练听力和拼写，试试看。");
    if (p === "week" && A.active.length && A.active.length < 4) tips.push("这周练了 " + A.active.length + " 天。少量多次更好记，争取每周 5 天以上。");
    if (p === "month" && A.active.length && A.active.length < 15) tips.push("这个月练了 " + A.active.length + " 天。争取每月 20 天以上，每次不用很久。");
    var favN = allWords.filter(isFav).length;
    if (favN) tips.push("你收藏了 " + favN + " 个词。在上面的下拉菜单选「⭐ 我的收藏」，可以专门练这些词。");

    var delta = acc != null && accPrev != null
      ? { cls: acc >= accPrev ? "up" : "down", text: (acc >= accPrev ? "▲ " : "▼ ") + Math.abs(acc - accPrev) + "% vs 上一" + unit }
      : null;

    var strip = p === "day" ? null : el("div", { class: "strip" }, datesIn(r).map(function (d) {
      var pd = A.perDay[d], a = pd ? pct(pd.o, pd.o + pd.x) : null;
      var cls = !pd ? "none" : a == null ? "mid" : a >= 85 ? "high" : a >= 60 ? "mid" : "low";
      return el("div", { class: "cell " + cls + (d === today() ? " today" : ""),
        title: d + (pd ? "：练习 " + pd.n + " 次" + (a != null ? "，正确率 " + a + "%" : "") : "：没有练习") }, Number(d.slice(8)));
    }));

    function copyText() {
      var lines = ["Daily Words 学习总结 · " + PERIODS[p] + " · " + (r[0] === r[1] ? r[0] : r[0] + " ~ " + r[1]),
        "练习天数 " + A.active.length + "/" + datesIn(r).length + "，练习次数 " + attempts + "，默写正确率 " +
          (acc == null ? "—" : acc + "%") + (accPrev != null ? "（上一" + unit + " " + accPrev + "%）" : "") + "，新学单词 " + newWords,
        "常错单词："];
      missed.slice(0, 15).forEach(function (m) {
        var sp = Object.keys(m.spell);
        lines.push("- " + m.w.en + "（" + m.w.zh + "）错 " + m.miss + "/" + m.total + (sp.length ? "，写成 " + sp.join(", ") : ""));
      });
      if (patKeys.length) lines.push("错误类型：" + patKeys.map(function (k) { return PATTERNS[k][0] + " " + pat[k]; }).join("，"));
      lines.push("", "请帮我分析我的拼写弱点，找出规律，并给我下一" + unit + "的复习计划和记忆方法。");
      return lines.join("\n");
    }
    var copyBtn = el("button", { class: "btn", type: "button", onclick: function () {
      var text = copyText();
      var done = function () { copyBtn.textContent = "✓ Copied 已复制"; setTimeout(function () { copyBtn.textContent = "📋 Copy for AI 复制给 AI 分析"; }, 2000); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { prompt("Copy 复制:", text); });
      else prompt("Copy 复制:", text);
    } }, "📋 Copy for AI 复制给 AI 分析");

    add(app, el("section", { class: "card" },
      el("div", { class: "tools seg" }, Object.keys(PERIODS).map(function (k) {
        return el("button", { class: "btn", type: "button", "aria-pressed": String(k === p),
          onclick: function () { statsPeriod = k; store.set("statsPeriod", k); render(); } }, PERIODS[k]);
      })),
      el("div", { class: "muted" }, r[0] === r[1] ? r[0] : r[0] + " ~ " + r[1]),
      el("div", { class: "kpis" },
        kpi(acc == null ? "—" : acc + "%", "默写正确率 Spelling", delta),
        kpi(attempts, "练习次数 Practice"),
        kpi(newWords, "新学单词 New words"),
        p === "day" ? kpi(streak() + " 天", "连续打卡 Streak") : kpi(A.active.length + " / " + datesIn(r).length, "练习天数 Days")),
      strip,

      el("h3", null, "💡 建议 Suggestions"),
      el("ul", { class: "list tips" }, tips.map(function (t) { return el("li", null, t); })),

      el("h3", null, "❌ 常错单词 Most missed"),
      missed.length === 0 ? el("p", { class: "muted" }, attempts ? "没有错词 🎉 No mistakes." : "还没有记录。No records yet.")
        : [el("ul", { class: "list missed" }, missed.slice(0, 15).map(function (m) {
            var sp = Object.keys(m.spell);
            return el("li", null, favBtn(m.w, true), " ", el("b", null, m.w.en), " — " + m.w.zh, " ",
              el("span", { class: "muted" }, "错 " + m.miss + " / " + m.total),
              sp.length ? el("div", { class: "spell" }, "你写成 You wrote: ", sp.map(function (s) {
                return el("span", { class: "tag" }, s, el("small", null, PATTERNS[m.spell[s]][0]));
              })) : null,
              rootsBox(m.w));
          })),
          el("div", { class: "tools" },
            el("button", { class: "btn primary", type: "button", onclick: function () {
              setMode("write", missed.slice(0, 30).map(function (m) { return m.w; })); } }, "✍️ Practise these 练这些错词"),
            el("button", { class: "btn", type: "button", onclick: function () {
              missed.forEach(function (m) { if (!isFav(m.w)) toggleFav(m.w); }); refreshHeader(); render(); } }, "⭐ Save all 全部收藏"))],

      patTotal ? [el("h3", null, "🔍 错误类型 Error types"),
        el("div", { class: "pats" }, patKeys.map(function (k) {
          return el("div", { class: "pat" },
            el("div", { class: "pat-head" }, el("b", null, PATTERNS[k][0]), el("span", { class: "muted" }, " " + PATTERNS[k][1]),
              el("span", { class: "pat-n" }, pat[k] + " 次")),
            el("div", { class: "pbar" }, el("i", { style: "width:" + Math.round(pat[k] / pat[patKeys[0]] * 100) + "%" })),
            el("div", { class: "muted" }, PATTERNS[k][2]));
        }))] : null,

      el("div", { class: "tools" }, copyBtn),
      el("p", { class: "muted" }, "Copy the summary and paste it into any AI chat for a deeper analysis. 复制后粘贴给任何 AI，可以得到更详细的分析。")));
    add(app, renderQuestions());
  }

  // ❓ all open questions in one place + a text to paste into any AI (it answers into the repo, see AGENTS.md)
  function renderQuestions() {
    var open = openQuestions();
    var answered = [];
    noteKeys().concat(Object.keys(answers)).forEach(function (k) {
      answersFor(k).forEach(function (x) { if (answered.every(function (y) { return y.x !== x; })) answered.push({ k: k, x: x }); });
    });
    answered.sort(function (a, b) { return String(b.x.date || "") < String(a.x.date || "") ? -1 : 1; });
    function wordLabel(k) { var w = byKeyAll[k]; return w ? w.en + "（" + w.zh + "）" : k; }
    function aiText() {
      return ["请按这个仓库 AGENTS.md 里「Answering the learner's questions」的步骤，解答我背单词时记下的疑问，并把答案提交到仓库：",
        "https://github.com/" + REPO, "", "我的疑问："]
        .concat(open.map(function (o) { return "- " + wordLabel(o.k) + "：" + o.q; })).join("\n");
    }
    var btn = el("button", { class: "btn primary", type: "button", onclick: function () {
      var text = aiText();
      var done = function () { btn.textContent = "✓ 已复制 Copied"; setTimeout(function () { btn.textContent = "📋 复制给 AI 解答 Copy for AI"; }, 2000); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { prompt("Copy 复制:", text); });
      else prompt("Copy 复制:", text);
    } }, "📋 复制给 AI 解答 Copy for AI");
    return el("section", { class: "card questions" },
      el("h3", { class: "setup-h" }, "❓ 我的疑问 Questions for AI（" + open.length + " 个待解答）"),
      el("p", { class: "muted" }, "练习时点「📝 写笔记」，在「❓ 疑问」里写下想不通的地方（比如两个词有没有关系）。" +
        "攒几个以后，点下面的按钮复制，粘贴给任何 AI（Claude、ChatGPT…）。AI 会查真实词源，把答案写进仓库，" +
        "约 1 分钟后答案就出现在这个词的笔记里（🤖 AI 解答）。"),
      open.length ? el("ul", { class: "list" }, open.map(function (o) {
        return el("li", null, el("b", null, wordLabel(o.k)), "：" + o.q,
          o.n && notes[o.k] && !notes[o.k].sync ? el("small", { class: "muted" }, "（只在本机，没同步 — 复制的文字里已经包含）") : null);
      })) : el("p", { class: "muted" }, "现在没有待解答的疑问。"),
      open.length ? el("div", { class: "tools" }, btn) : null,
      answered.length ? [el("h4", null, "🤖 已解答 Answered（" + answered.length + "）"),
        el("ul", { class: "list" }, answered.slice(0, 20).map(function (o) {
          return el("li", null, el("b", null, wordLabel(o.k)), o.x.q ? "：" + o.x.q : "",
            el("div", { class: "ai-ans" }, boldWords(o.x.a || "")));
        }))] : null);
  }

  // ---------- start ----------
  var builtAt = null;
  function init(data) {
    builtAt = data.built || null;
    days = (data.days || []).slice().sort(function (a, b) { return a.id < b.id ? 1 : -1; }); // newest first
    var seen = {};
    days.forEach(function (d) { d.words.forEach(function (w) { var k = key(w); if (!seen[k]) { seen[k] = 1; allWords.push(w); } }); });
    days.slice().reverse().forEach(function (d) { d.words.forEach(function (w) { if (!wordSet[key(w)]) wordSet[key(w)] = d; }); });
    allWords.forEach(function (w) { byKeyAll[key(w)] = w; });
    remoteNotes = data.notes || {};
    answers = data.answers || {};
    // Newest set if it has unlearned words, else today's review if anything is due, else newest set.
    var newest = days[0];
    var newestHasNew = newest && newest.words.some(function (w) { return !srs[key(w)]; });
    selected = newestHasNew ? newest.id : (allWords.some(isDue) ? "review" : (newest ? newest.id : "all"));
    refreshHeader();
    searchEl.addEventListener("input", function () { searchQ = searchEl.value; render(); });
    searchEl.addEventListener("keydown", function (e) { if (e.key === "Escape") { clearSearch(); render(); } });
    document.querySelectorAll(".tabs button").forEach(function (b) {
      b.addEventListener("click", function () { setMode(b.dataset.mode); });
    });
    renderFooter();
    render();
    syncNotes(); // upload notes saved offline, and fetch notes written on other devices
    syncProgress(); // learning records: upload this device's, merge the other devices'
    syncInbox();    // word inbox: upload words jotted offline
  }

  // Phone app: lets the site be added to the home screen and open without internet (sw.js).
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(function () {});

  // ---------- 🆕 new version check ----------
  // build.mjs puts ?v=<hash> on app.js / style.css. If the live page has other hashes, this tab is an old version:
  // show a bar with an Update button (old versions may lack features, e.g. syncing learning records).
  function versionsIn(html) { return (html.match(/(?:app\.js|style\.css)\?v=[a-f0-9]+/g) || []).sort().join(" "); }
  var myVersion = versionsIn(document.documentElement.innerHTML);
  var updateShown = false;
  function checkUpdate() {
    if (!myVersion || updateShown || !navigator.onLine) return;
    fetch("./?update-check=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (html) {
      var live = versionsIn(html);
      if (!live || live === myVersion || updateShown) return;
      updateShown = true;
      if (prog.timer) syncProgress(); // save this device's records first
      document.body.append(el("div", { class: "update-bar noprint", role: "alert" },
        el("span", null, "🆕 有新版本 New version — 点「更新」用最新功能。"),
        el("button", { class: "btn primary", type: "button", onclick: function () { location.reload(); } }, "🔄 更新 Update")));
    }).catch(function () {});
  }
  setTimeout(checkUpdate, 3000);
  setInterval(checkUpdate, 10 * 60 * 1000);
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") checkUpdate(); });

  fetch("data.json", { cache: "no-cache" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(init)
    .catch(function () {
      app.textContent = "";
      add(app, el("section", { class: "card empty" }, el("p", null, "Could not load the words. 单词加载失败，请刷新页面。")));
    });
})();
