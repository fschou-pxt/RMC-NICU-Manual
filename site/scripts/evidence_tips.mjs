// Evidence tooltips (src/evidence-tips/<chapter>/<section>.json): what a writer needs, and a check in seconds, no build.
// Run from site/:
//   node scripts/evidence_tips.mjs brief <chapter>/<section>   the check's statements, quotes and the page's text blocks
//   node scripts/evidence_tips.mjs check [<chapter>/<section> ...]   default: every section; exit 1 on errors
import fs from "node:fs";
import path from "node:path";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkMdx from "remark-mdx";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { remarkMarkAndUnravel } from "../node_modules/@mdx-js/mdx/lib/plugin/remark-mark-and-unravel.js"; // the first step of the site's own MDX build
import remarkManual from "../src/plugins/remark-manual.mjs";
import GithubSlugger from "github-slugger";
import { toString } from "mdast-util-to-string";
import { loadAll, placeBadges, textBlocks, plainText } from "../src/plugins/remark-evidence.mjs";

const [cmd, ...want] = process.argv.slice(2);
const all = loadAll().map((ev) => ({ ...ev, key: `${ev.anchor_dir}/${ev.slug}` }));
function sectionNodes(ev) {
  const src = fs.readFileSync(`src/content/docs/${ev.page}.mdx`, "utf8").replace(/^---\n[\s\S]*?\n---\n/, "");
  const proc = unified().use(remarkParse).use(remarkMdx).use(remarkGfm).use(remarkMath);
  const tree = proc.parse(src);
  remarkMarkAndUnravel()(tree);
  remarkManual()(tree, { path: `${ev.page}.mdx` });
  const slugger = new GithubSlugger();
  const heads = tree.children.filter((n) => n.type === "heading").map((node) => ({ node, id: node.data?.hProperties?.id || slugger.slug(toString(node)) }));
  const at = heads.findIndex((h) => h.id === (ev.tips?.section || ev.hash));
  if (at < 0) return null;
  const next = heads.slice(at + 1).find((h) => h.node.depth <= heads[at].node.depth);
  return tree.children.slice(tree.children.indexOf(heads[at].node), next ? tree.children.indexOf(next.node) : undefined);
}
const nums = (s) => (String(s).replace(/(\d),(?=\d{3})/g, "$1").match(/\d+(?:\.\d+)?/g) || []).map(Number);

if (cmd === "brief") {
  for (const k of want) {
    const ev = all.find((e) => e.key === k);
    if (!ev) { console.log(`no approved check ${k}`); continue; }
    console.log(`\n######## ${k} | ${ev.section}\nPOPULATION: ${ev.scope.population}\n\n== PAGE TEXT (## = heading for "under"; - = one block for "at") ==`);
    for (const n of sectionNodes(ev)) {
      if (n.type === "heading") console.log(`${"#".repeat(n.depth)} ${plainText(n)}`);
      else for (const b of textBlocks([n])) console.log(`- ${plainText(b)}`);
    }
    console.log("\n== STATEMENTS ==");
    const show = (c, text) => {
      console.log(`\n[${c.id}] ${c.verdict || "RELATED POINT"}: ${text}`);
      if (c.summary) console.log(`  SUMMARY: ${c.summary}`);
      if (c.note) console.log(`  NOTE: ${c.note}`);
      for (const e of c.evidence || []) console.log(`  QUOTE ${e.ref}: ${e.quote.slice(0, 420)}`);
    };
    ev.claims.forEach((c) => show(c, c.manual_text));
    (ev.omissions || []).forEach((o) => show(o, o.topic));
    console.log("\n== REFERENCES (key | what) ==");
    ev.references.forEach((r) => console.log(`${r.key} | ${(r.authors || "").slice(0, 40)} | ${(r.title || r.citation || "").slice(0, 110)} | ${r.journal || ""} ${r.year || ""}`));
  }
} else if (cmd === "check") {
  let bad = 0, done = 0, missing = [];
  const list = want.length ? want : all.map((e) => e.key);
  for (const k of list) {
    const ev = all.find((e) => e.key === k);
    if (!ev) { console.log(`ERROR ${k}: no approved check`); bad++; continue; }
    if (!ev.tips) { missing.push(k); continue; }
    done++;
    const err = (m) => { console.log(`ERROR ${k}: ${m}`); bad++; }, warn = (m) => console.log(`look  ${k}: ${m}`);
    placeBadges(ev, sectionNodes(ev), err);
    const items = [...ev.tips.tips.map((t) => [t, ev.claims.find((c) => c.id === t.claim), t.claim]), ...(ev.tips.related || []).map((t) => [t, (ev.omissions || []).find((o) => o.id === t.id), t.id])];
    for (const c of ev.claims) if (!ev.tips.tips.some((t) => t.claim === c.id)) err(`${c.id} has no tip`);
    for (const o of ev.omissions || []) if (!(ev.tips.related || []).some((t) => t.id === o.id && t.title)) err(`${o.id} has no related tip with a title`);
    for (const [t, c, id] of items) {
      if (!c) { err(`${id} is not in the evidence check`); continue; }
      for (const r of t.refs || []) if (!ev.references.some((x) => x.key === r)) err(`${id}: no reference ${r}`);
      if (!t.refs?.length && c.verdict !== "insufficient") err(`${id}: no refs`);
      const words = t.tip.split(/\s+/).length;
      if (words > 65) err(`${id}: ${words} words (65 at most)`);
      if (/current evidence suggests|—|\bnotably\b|\bunderscore|\bhighlights?\b|\bcrucial|\brobust\b|\[[A-Z]\w+\d{4}/i.test(t.tip)) err(`${id}: wording (AI-style phrase, em dash or raw reference key)`);
      // every number in a tip must come from this statement's own material
      const src = new Set(nums([c.manual_text, c.topic, c.summary, c.note, ...(c.evidence || []).map((e) => e.quote), ...ev.references.map((r) => `${r.year} ${r.key}`)].join(" ")));
      const odd = nums(t.tip).filter((n) => !src.has(n));
      if (odd.length) warn(`${id}: number(s) not in the statement's evidence: ${odd.join(", ")}`);
    }
  }
  console.log(`${done} sections checked, ${bad} errors${missing.length ? `; no tips file yet: ${missing.length}${want.length ? " (" + missing.join(", ") + ")" : ""}` : ""}`);
  process.exitCode = bad ? 1 : 0;
}
