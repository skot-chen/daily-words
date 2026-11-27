// Validates every words/*.json file and builds the website into _site/.
// Usage: node scripts/build.mjs        (exit code 1 = a word file has an error)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const wordsDir = path.join(root, "words");
const outDir = path.join(root, "_site");
const SITE_FILES = ["index.html", "app.js", "style.css", "sw.js", "manifest.webmanifest"];
const SITE_DIRS = ["icons"];

const FILE_NAME = /^(\d{4}-\d{2}-\d{2})(-\d+)?\.json$/;
const REQUIRED = ["en", "zh"];
const OPTIONAL = ["phonetic", "pos", "sentence", "sentence_zh", "roots", "hook", "mnemonic", "no_roots"];
// From this date on, every word needs 🧩 roots/hook, or "no_roots" with the reason (older files are left as they are).
const ROOTS_REQUIRED_FROM = "2026-11-18";
const ALLOWED = new Set([...REQUIRED, ...OPTIONAL, "family"]);

const errors = [];
const warnings = [];
const seen = new Map();
const days = [];
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const files = fs.readdirSync(wordsDir).filter((f) => f.endsWith(".json") && !f.startsWith("_")).sort();
for (const f of files) {
  const m = FILE_NAME.exec(f);
  if (!m) { errors.push(`${f}: file name must be YYYY-MM-DD.json (or YYYY-MM-DD-2.json for a 2nd set that day)`); continue; }
  let d;
  try { d = JSON.parse(fs.readFileSync(path.join(wordsDir, f), "utf8").replace(/^﻿/, "")); }
  catch (e) { errors.push(`${f}: invalid JSON – ${e.message}`); continue; }
  if (d.date !== m[1]) errors.push(`${f}: "date" must be "${m[1]}" (same as the file name)`);
  if (d.title != null && typeof d.title !== "string") errors.push(`${f}: "title" must be a string`);
  if (!Array.isArray(d.words) || d.words.length === 0) { errors.push(`${f}: "words" must be a non-empty array`); continue; }

  const words = [];
  d.words.forEach((w, i) => {
    const at = `${f} words[${i}]`;
    if (!w || typeof w !== "object") { errors.push(`${at}: must be an object`); return; }
    for (const k of REQUIRED) if (typeof w[k] !== "string" || !w[k].trim()) errors.push(`${at}: "${k}" is required`);
    for (const k of OPTIONAL) if (w[k] != null && typeof w[k] !== "string") errors.push(`${at}: "${k}" must be a string`);
    if (w.family != null && (!Array.isArray(w.family) || w.family.length > 5 || w.family.some((x) => typeof x !== "string" || !x.trim())))
      errors.push(`${at}: "family" must be a list of up to 5 strings, e.g. ["novel 新奇的", "renovate 翻新"]`);
    for (const k of Object.keys(w)) if (!ALLOWED.has(k)) warnings.push(`${at}: unknown field "${k}" is ignored`);
    if (typeof w.en !== "string" || !w.en.trim()) return;
    if (m[1] >= ROOTS_REQUIRED_FROM && !w.roots && !w.hook && !w.no_roots)
      errors.push(`${at} "${w.en}": 🧩 roots missing – add "roots" (+ "hook", "family"), or "no_roots": "reason" if it has no real root (see AGENTS.md)`);
    if (w.sentence && !new RegExp("\\b" + escRe(w.en.trim()), "i").test(w.sentence))
      warnings.push(`${at}: sentence does not contain "${w.en}" – fill-in-the-blank will not work for it`);
    const key = w.en.trim().toLowerCase();
    if (seen.has(key)) warnings.push(`${at}: "${w.en}" is already in ${seen.get(key)} (progress is shared)`);
    else seen.set(key, f);
    const clean = {};
    for (const k of ALLOWED) if (k !== "no_roots" && typeof w[k] === "string" && w[k].trim()) clean[k] = w[k].trim();
    if (Array.isArray(w.family) && w.family.length) clean.family = w.family.filter((x) => typeof x === "string").map((x) => x.trim());
    words.push(clean);
  });
  days.push({ id: f.replace(/\.json$/, ""), date: m[1], title: (d.title || "").trim(), words });
}
if (!days.length && !errors.length) errors.push("words/: no word files found");

// notes/notes.json = the user's own notes, written by the website's "Sync to GitHub" (not by AIs).
// A broken notes file only gives a warning, so it can never stop new words from going live.
let notes = {};
const notesFile = path.join(root, "notes", "notes.json");
if (fs.existsSync(notesFile)) {
  try {
    const n = JSON.parse(fs.readFileSync(notesFile, "utf8").replace(/^﻿/, "")).notes || {};
    for (const [k, v] of Object.entries(n)) {
      if (!v || typeof v !== "object") continue;
      const clean = {};
      for (const f of ["s", "n", "c", "q", "t"]) if (typeof v[f] === "string" && v[f].trim()) clean[f] = v[f].trim();
      if (clean.s || clean.n || clean.c || clean.q) notes[k.trim().toLowerCase()] = clean;
    }
  } catch (e) { warnings.push(`notes/notes.json: invalid JSON, notes skipped – ${e.message}`); }
}

// inbox/inbox.json = words the learner jotted on the site (📥 随手记), waiting for the next AI word update.
let inbox = [];
const inboxFile = path.join(root, "inbox", "inbox.json");
if (fs.existsSync(inboxFile)) {
  try {
    const items = JSON.parse(fs.readFileSync(inboxFile, "utf8").replace(/^\uFEFF/, "")).items || [];
    inbox = items.filter((x) => x && typeof x.en === "string" && x.en.trim() && typeof x.id === "string")
      .filter((x) => !seen.has(x.en.trim().toLowerCase()))
      .map((x) => ({ id: x.id, en: x.en.trim(), note: typeof x.note === "string" ? x.note.trim() : "", t: typeof x.t === "string" ? x.t : "" }));
  } catch (e) { warnings.push(`inbox/inbox.json: invalid JSON, inbox skipped – ${e.message}`); }
}

// answers/answers.json = AI answers to the learner's ❓ questions: { version: 1, answers: { word: [ { q, a, date } ] } }.
let answers = {};
const answersFile = path.join(root, "answers", "answers.json");
if (fs.existsSync(answersFile)) {
  let a = null;
  try { a = JSON.parse(fs.readFileSync(answersFile, "utf8").replace(/^\uFEFF/, "")); }
  catch (e) { errors.push(`answers/answers.json: invalid JSON – ${e.message}`); }
  if (a) {
    for (const [k, list] of Object.entries(a.answers || {})) {
      if (!Array.isArray(list)) { errors.push(`answers/answers.json: "${k}" must be a list of { q, a, date }`); continue; }
      const clean = [];
      list.forEach((x, i) => {
        if (!x || typeof x.a !== "string" || !x.a.trim()) { errors.push(`answers/answers.json: "${k}"[${i}] needs "a" (the answer)`); return; }
        const c = { a: x.a.trim() };
        for (const f of ["q", "date", "by"]) if (typeof x[f] === "string" && x[f].trim()) c[f] = x[f].trim();
        clean.push(c);
      });
      if (clean.length) answers[k.trim().toLowerCase()] = clean;
    }
  }
}

for (const w of warnings) console.log("WARNING " + w);
if (errors.length) {
  for (const e of errors) console.error("ERROR   " + e);
  console.error(`\n${errors.length} error(s). Fix the word file(s) above. The website was NOT updated.`);
  process.exit(1);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir);
for (const f of SITE_FILES) fs.copyFileSync(path.join(root, f), path.join(outDir, f));
for (const d of SITE_DIRS) fs.cpSync(path.join(root, d), path.join(outDir, d), { recursive: true });
// Cache-busting: index.html links style.css / app.js with ?v=<content hash>, so browsers load new versions at once.
let html = fs.readFileSync(path.join(outDir, "index.html"), "utf8");
for (const f of ["style.css", "app.js"]) {
  const v = crypto.createHash("sha1").update(fs.readFileSync(path.join(root, f))).digest("hex").slice(0, 8);
  html = html.replace(new RegExp('(href|src)="' + f.replace(".", "\.") + '"'), '$1="' + f + "?v=" + v + '"');
}
fs.writeFileSync(path.join(outDir, "index.html"), html);
fs.writeFileSync(path.join(outDir, "data.json"), JSON.stringify({ built: new Date().toISOString(), days, notes, answers, inbox }));
fs.writeFileSync(path.join(outDir, ".nojekyll"), "");
const total = days.reduce((n, d) => n + d.words.length, 0);
console.log(`OK: ${days.length} set(s), ${total} words, ${Object.keys(notes).length} note(s), ${Object.keys(answers).length} answered word(s), ${inbox.length} inbox word(s) waiting, ${warnings.length} warning(s) -> _site/`);
