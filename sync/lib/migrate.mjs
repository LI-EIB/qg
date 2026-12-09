// Mise à jour ponctuelle du contenu du QG, déposée avec qg-app.zip (9 déc 2026).
// Le robot l'applique une seule fois avec sa propre clé, puis supprime sync/migrate/.
// Rien de personnel n'est écrit dans le journal (le dépôt est public).
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { seal, sealJSON, unsealJSON } from "./crypto.mjs";

const OL = /oliver/i;
// Retire tout ce qui parle encore d'Oliver Twist, en gardant le reste du texte.
function scrubString(t) {
  if (!OL.test(t)) return t;
  let r = t
    .replace(/<(li|tr)\b[^>]*>(?:(?!<\/\1>)[\s\S])*?oliver(?:(?!<\/\1>)[\s\S])*?<\/\1>/gi, "")
    .replace(/<h([1-6])\b[^>]*>[^<]*oliver[^<]*<\/h\1>[\s\S]*?(?=<h[1-6]\b|$)/gi, "")
    .replace(/\s*[·•|]\s*[^·•|<>"]*oliver[^·•|<>"]*/gi, "")
    .replace(/[^.!?<>\n]*oliver[^.!?<>\n]*[.!?]?/gi, "")
    .replace(/<p>\s*<\/p>/g, "");
  return r.replace(/ {2,}/g, " ").trim();
}
function deepHide(o) {
  if (typeof o === "string") return scrubString(o);
  if (Array.isArray(o)) return o.filter((x) => !((typeof x === "string" || (Array.isArray(x) && x.every((y) => typeof y === "string"))) && OL.test(JSON.stringify(x)))).map(deepHide);
  if (o && typeof o === "object") { for (const k of Object.keys(o)) o[k] = deepHide(o[k]); return o; }
  return o;
}
function where(o, p = "", out = []) {
  if (typeof o === "string") { if (OL.test(o)) out.push(p); return out; }
  if (Array.isArray(o)) { o.forEach((x, i) => where(x, `${p}[${i}]`, out)); return out; }
  if (o && typeof o === "object") for (const k of Object.keys(o)) where(o[k], p ? `${p}.${k}` : k, out);
  return out;
}

export async function run({ keys, ROOT, SITE_SRC, log }) {
  const MIG = path.join(ROOT, "sync", "migrate");
  if (!fs.existsSync(path.join(MIG, "kit.pdf"))) return;
  const file = path.join(SITE_SRC, "data", "base.enc");
  let base = await unsealJSON(keys.data, fs.readFileSync(file));
  const has = (x) => /oliver/i.test(JSON.stringify(x));
  const log2 = () => {};
// ---------- Oliver Twist ----------
// missions : objets {date,subj,title,where,xp,go,boss?,ready?} ou tableaux
const MFIX = {
  "2026-11-28": { title: "Refaire les questions ratées + réciter les 2 chaînes", where: "Fiche Techno", dropGo: "fiche:anglais" },
  "2026-11-29": { title: "Gothic : relire les key terms et les archetypes. Techno : 10 min de relecture", where: "Fiche Anglais, parties 1 et 2" },
  "2026-11-30": { title: "Gothic : conventions et motifs, avec un exemple dans chaque histoire" },
  "2026-12-06": { title: "PEEL The Tell-Tale Heart (n°8). SVT : 2.4 et 2.5 + QCM n°3", where: "Fiche Anglais · fiche SVT, parties 5 et 6" },
};
const clean = (s) => String(s).replace(/\s*·\s*Oliver Twist\s*:[^·]*/g, "").replace(/\.\s*Anglais\s*:\s*avancer Oliver Twist/g, "").trim();
base.MISSIONS = (base.MISSIONS || []).map((m) => {
  const o = Array.isArray(m) ? { date: m[0], subj: m[1], title: m[2], where: m[3], xp: m[4], ...(m[5] || {}), go: m[6] || [] } : { ...m };
  const f = MFIX[o.date];
  if (f && has(o)) { if (f.title) o.title = f.title; if (f.where) o.where = f.where; if (f.dropGo) o.go = (o.go || []).filter((g) => g !== f.dropGo); }
  o.title = clean(o.title); o.where = clean(o.where);
  if (o.boss === "oliver") delete o.boss; if (o.ready === "oliver") delete o.ready;
  if (Array.isArray(m)) { const fl = {}; if (o.boss) fl.boss = o.boss; if (o.ready) fl.ready = o.ready; return [o.date, o.subj, o.title, o.where, o.xp, Object.keys(fl).length ? fl : null, o.go]; }
  return o;
});
base.BOSSES = (base.BOSSES || []).filter((b) => b.id !== "oliver");
base.DEVOIRS = (base.DEVOIRS || []).filter((d) => !/oliver/i.test(d.text || ""));
if (base.CARDS && base.CARDS.anglais) base.CARDS.anglais = base.CARDS.anglais.filter((c) => !/oliver/i.test(c.join(" ")));
if (base.FX && base.FX.anglais && base.FX.anglais.paper) base.FX.anglais.paper = base.FX.anglais.paper.filter((p) => !/oliver/i.test(p));
if (base.CDT) for (const k of ["cdt", "taf"]) if (Array.isArray(base.CDT[k])) base.CDT[k] = base.CDT[k].filter((e) => !/oliver twist/i.test((e.x || "") + " " + (e.t || "")));
const F = base.FICHES && base.FICHES.anglais;
if (F) {
  for (const k of Object.keys(F)) {
    if (typeof F[k] === "string") F[k] = F[k].replace(/\n?<h3>Oliver Twist[^<]*<\/h3>\s*<p>[\s\S]*?<\/p>/g, "");
    if (Array.isArray(F[k])) F[k] = F[k].filter((x) => typeof x !== "string" || !/oliver/i.test(x));
  }
}
const EXA = base.EX && base.EX.anglais;
if (EXA) {
  const i = EXA.findIndex((e) => /oliver/i.test(e.t || ""));
  if (i >= 0) EXA[i] = {
    t: "PEEL n°2 · Suspense in The Red Room",
    q: "<p>How does H. G. Wells create suspense in ‘The Red Room’? Write one PEEL paragraph about the candles going out (lesson 19, 4 Dec).</p>",
    a: "Point : the gradual victory of darkness over light builds suspense. Evidence : “The flames vanished as if the wick had been suddenly nipped between a finger and thumb”. Explain : simile, an invisible hand, ambiguity (ghost or draught?); the candles symbolise reason, so each flame that vanishes shows his rationality disappearing; long sentences joined by commas give no time to breathe. Link : fear itself is stronger than any ghost.",
  };
}

// ---------- kit + quiz Gothic ----------
base.DOCS = base.DOCS || {};
base.DOCS["a-kit"] = { n: "Gothic Literature : PEEL Essay Survival Kit", f: "x.pdf", e: "pdf", s: "anglais", d: "7 déc", k: "cours", o: "Gothic_Literature_PEEL_Essay_Kit.pdf", fk: "a-kit" };
base.DOCS["a-quiz"] = { n: "Quiz « The Red Room Trials » (flashcards, QCM, PEEL)", f: "x.html", e: "html", s: "anglais", d: "7 déc", k: "exos", o: "Gothic_Quiz_Lehna.html", fk: "a-quiz" };
const gb = (base.BOSSES || []).find((b) => b.id === "gothic");
if (gb) gb.go = ["doc:a-kit", "doc:a-quiz", ...(gb.go || []).filter((g) => !/^doc:a-(kit|quiz)$/.test(g))];
// missions des 9 et 10 déc
const setM = (date, o) => {
  const i = base.MISSIONS.findIndex((m) => (Array.isArray(m) ? m[0] : m.date) === date); if (i < 0) return;
  const m = base.MISSIONS[i];
  if (Array.isArray(m)) base.MISSIONS[i] = [date, o.subj, o.title, o.where, o.xp, m[5], o.go];
  else base.MISSIONS[i] = { ...m, ...o };
};
setM("2026-12-09", { subj: "anglais", title: "Veille du DS : rédiger l'essai The Tell-Tale Heart en 37 min, sans notes, à partir de ton plan corrigé. Puis un tour de « The Red Room Trials »", where: "Ton plan corrigé : une vraie thèse (le « comment » + tes 3 parties), une convention gothique nommée par partie, « Poe uses » au présent. Survival Kit : partie 7 (PEEL), partie 8 (thèse), modèle B et checklist. Demain matin : 10 min de flashcards (6 citations + ta thèse)", xp: 40, go: ["doc:a-kit", "doc:a-quiz", "cartes:anglais", "ex:anglais:8"] });
setM("2026-12-10", { subj: "hsi", title: "Après le DS : finir de recopier la leçon Histoire-SI « Industrial Revolution (part 1) » et mettre des écouteurs filaires dans le sac (NGRT vendredi). SVT : calculs (n°4)", where: "PDF de la leçon 05 dans le cahier de textes · fiche SVT, partie 7", xp: 10, go: ["cdt:hsi", "ex:svt:3", "fiche:svt"] });


  for (const L of Object.values(base.EX || {})) if (Array.isArray(L)) L.forEach((e, i) => { if (e && OL.test(String(e.t || ""))) L[i] = { t: "Thèse en 3 minutes · The Red Room", q: "<p>Écris une thèse (une phrase, 3 idées) pour : How does Wells create fear in ‘The Red Room’?</p>", a: "Exemple : Wells uses ominous warnings, a sinister setting and the gradual victory of darkness over light to show that the real ghost is fear itself." }; });
  base = deepHide(base);
  const left = (JSON.stringify(base).match(/oliver/gi) || []).length;
  if (left) { log(`Mise à jour du contenu annulée : ${left} mention(s) restante(s) dans ${where(base).slice(0, 8).join(", ")}`); return; }
  base.HIDE = ["Oliver Twist"];
  fs.mkdirSync(path.join(SITE_SRC, "data", "files"), { recursive: true });
  fs.writeFileSync(file, await sealJSON(keys.data, base));
  fs.writeFileSync(path.join(SITE_SRC, "data", "files", "a-kit.enc"), await seal(keys.data, fs.readFileSync(path.join(MIG, "kit.pdf"))));
  fs.writeFileSync(path.join(SITE_SRC, "data", "files", "a-quiz.enc"), await seal(keys.data, fs.readFileSync(path.join(MIG, "quiz.html"))));
  fs.rmSync(MIG, { recursive: true, force: true });
  log("Contenu du QG mis à jour (un livre retiré, 2 documents ajoutés, 2 missions)");
  if (process.env.CI) {
    try {
      execSync('git config user.name "qg-robot" && git config user.email "qg-robot@users.noreply.github.com" && git add -A site/data sync && git commit -q -m "Mise à jour du contenu du QG" && git push -q', { cwd: ROOT, stdio: "ignore" });
      log("Mise à jour du contenu enregistrée dans le dépôt");
    } catch (e) { log("⚠ enregistrement de la mise à jour impossible, nouvel essai au prochain passage"); }
  }
}
