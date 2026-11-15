// Evidence notes: approved evidence checks (evidence/<chapter>/<section>.json, from the three-agent
// pipeline in evidence/PIPELINE.md) shown at the end of the section they cover. Labeled as AI-generated;
// the manual's own text is never changed. On the page: one line per note (verdict, the manual's statement,
// citations, and a ✋ Let's discuss count on each); the reviewed notes, all statements and references sit under Details.
import fs from "node:fs";
import path from "node:path";
import { visit } from "unist-util-visit";
import { toString } from "mdast-util-to-string";
import GithubSlugger from "github-slugger";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfm } from "micromark-extension-gfm";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { toHast } from "mdast-util-to-hast";
import { raw } from "hast-util-raw";
import { toHtml } from "hast-util-to-html";
import remarkManual from "./remark-manual.mjs";

const EVIDENCE = path.resolve("..", "evidence");
export const VERDICT = {
  concordant: ["Supported", "ok"],
  partly_concordant: ["Partly supported", "partly"],
  discordant: ["Evidence differs", "differs"],
  insufficient: ["Limited evidence", "limited"],
  practice_varies: ["Practice varies", "varies"],
};

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// the manual's text as stored by the pipeline (the page's Markdown) -> readable plain text (Evidence checks page)
export const manualText = (s) => s.replace(/&ge;/g, "≥").replace(/&le;/g, "≤").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ")
  .replace(/<[^>]+>/g, "").replace(/^#{1,6}\s+/gm, "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/(^|\n)\s*[-*]\s+/g, " · ")
  .replace(/\s*\*\s+/g, " · ").replace(/^ · /, "").replace(/:\s*·\s*/g, ": ").replace(/(\w)~([^~\s]+)~/g, "$1$2").replace(/\s+/g, " ").trim();

// the manual's text -> HTML as on the page: bold, lists, tables, section links; headings become bold lines
const manual = remarkManual();
// some statements were stored with their line breaks removed ("… #### Heading - item - item"): put headings
// and list items back on their own lines. A heading is its first marked phrase, or the words up to a colon or " - ".
const HEAD = String.raw`(#{2,6})\s+(<u>.*?<\/u>:?|\*\*[^*]+\*\*:?|\*[^*]+\*:?|(?:(?! - )[^:#]){1,80}?:|(?:(?! - )[^:#])+?(?= - ))`;
function unflatten(s) {
  if (s.includes("\n")) return s;
  return s.replace(new RegExp("^" + HEAD), "$1 $2\n\n").replace(new RegExp("\\s+" + HEAD, "g"), "\n\n$1 $2\n\n")
    .replace(/(?<=[:\w).%>*])\s+-\s+(?=[A-Z*<\d])(?!\d[\d,.]*\s*(?:g|kg|ml|mL|%|hours?|days?|weeks?|wk|mm)\b)/g, "\n- ")
    .replace(/\n[ \t]+/g, "\n");
}
function manualHtml(s, page) {
  const md = unflatten(s).replace(/(\w)~([^~\s]+)~/g, "$1<sub>$2</sub>").replace(/\bFiO2\b/g, "FiO<sub>2</sub>").replace(/\bSpO2\b/g, "SpO<sub>2</sub>");
  const tree = fromMarkdown(md, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
  manual(tree, { path: `${page}.mdx` });
  const hast = raw(toHast(tree, { allowDangerousHtml: true }));
  visit(hast, "element", (node) => {
    if (/^h[1-6]$/.test(node.tagName)) { node.tagName = "p"; node.properties = { className: ["ev-h"] }; }
  });
  const kids = hast.children.filter((c) => !(c.type === "text" && !c.value.trim()));
  // one paragraph: keep it inline
  const one = kids.length === 1 && kids[0].type === "element" && kids[0].tagName === "p" && !kids[0].properties?.className;
  return { html: toHtml(one ? kids[0].children : hast), block: !one };
}

// every approved note, with its id ("<chapter>-<slug>", the Let's discuss key), page and heading id;
// also read by the Evidence checks page
export function loadAll() {
  const out = [];
  if (!fs.existsSync(EVIDENCE)) return out;
  for (const dir of fs.readdirSync(EVIDENCE, { withFileTypes: true })) {
    if (!dir.isDirectory() || dir.name.startsWith("_") || dir.name === "agents") continue;
    for (const f of fs.readdirSync(path.join(EVIDENCE, dir.name)).filter((x) => x.endsWith(".json"))) {
      const ev = JSON.parse(fs.readFileSync(path.join(EVIDENCE, dir.name, f), "utf8"));
      const [file, hash] = ev.anchor.split("#");
      // no scope block: an old-rule check, off the site until the redo replaces it
      if (ev.review?.verdict === "APPROVED" && ev.scope) out.push({ ...ev, id: `${dir.name}-${f.replace(/\.json$/, "")}`, page: file.replace(/\.html$/, ""), hash });
    }
  }
  return out;
}
const load = (page) => loadAll().filter((ev) => ev.page === page);

function render(ev) {
  const mt = (t) => manualHtml(t, ev.page);
  const refs = ev.references, order = [];
  const num = (key) => { if (!order.includes(key)) order.push(key); return order.indexOf(key) + 1; };
  // keys like Sweet2026, CPS2026ROP, BunnellPM; a bracket becomes reference numbers only when every key in it
  // is in this note's reference list
  const known = new Set(refs.map((r) => r.key));
  const KEY = /\[([A-Za-z][\w-]*(?:[;,]\s*[A-Za-z][\w-]*)*)\]/g;
  const keysOf = (m) => m.split(/[;,]\s*/);
  const link = (n) => `<a href="#ev-${ev.id}-r${n}" onclick="this.closest('.evidence').querySelector('details').open=true">${n}</a>`;
  // "[Sweet2026; Dargaville2021]" -> superscript reference numbers
  const cite = (text) => esc(text).replace(KEY, (m, keys) => keysOf(keys).every((k) => known.has(k)) ? "<sup class=\"ev-cite\">" + keysOf(keys).map((k) => link(num(k))).join(",") + "</sup>" : m);
  // all references a note cites, as one superscript: 1–4,7
  const citeAll = (text) => {
    const ns = [...new Set([...text.matchAll(KEY)].flatMap((m) => keysOf(m[1]).every((k) => known.has(k)) ? keysOf(m[1]).map(num) : []))].sort((a, b) => a - b);
    const runs = [];
    for (const n of ns) { const r = runs[runs.length - 1]; if (r && n === r[1] + 1) r[1] = n; else runs.push([n, n]); }
    return ns.length ? `<sup class="ev-cite">${runs.map(([a, b]) => b > a + 1 ? `${link(a)}–${link(b)}` : b > a ? `${link(a)},${link(b)}` : link(a)).join(",")}</sup>` : "";
  };
  const claims = ev.claims, omissions = ev.omissions || [];
  const counts = {};
  for (const c of claims) counts[c.verdict] = (counts[c.verdict] || 0) + 1;
  const summary = Object.entries(counts).map(([v, n]) => `${n} ${VERDICT[v][0].toLowerCase()}`).join(" · ");
  const checked = new Date(ev.checked + "T12:00:00").toLocaleDateString("en-US", { month: "short", year: "numeric" });
  const notes = [
    ...claims.filter((c) => c.note).map((c) => ({ id: c.id, label: VERDICT[c.verdict][0], tone: VERDICT[c.verdict][1], line: mt(c.manual_text), note: c.note })),
    ...omissions.map((o) => ({ id: o.id, label: "Related point", tone: "related", line: { html: esc(o.topic || ""), block: false }, note: o.note })),
  ];
  // "Let's discuss": a ✋ on each item, counted per item; the header shows the section's total (read-only)
  const discuss = (n) => `<button type="button" class="ev-discuss" data-discuss="${esc(ev.id)}" data-item="${esc(n.id)}" aria-pressed="false" title="Let's discuss this item" aria-label="Let's discuss: ${esc(n.label)}" hidden><span aria-hidden="true">✋</span><span class="ev-n"></span></button>`;
  const total = `<span class="ev-total" data-total="${esc(ev.id)}" hidden></span>`;
  const lines = notes.map((n) => `<li class="ev-line ev-${n.tone}" id="ev-${esc(ev.id)}-${esc(n.id)}"><span class="ev-chip ev-${n.tone}">${esc(n.label)}</span> ${n.line.block ? `<div class="ev-what ev-md">${n.line.html}</div>` : `<span class="ev-what">${n.line.html}</span>`}${citeAll(n.note)}${discuss(n)}</li>`).join("\n");
  // Details: the reviewed notes in full, every statement, and the references
  const full = notes.map((n) => `<div class="ev-note ev-${n.tone}">${n.line.block ? `<p class="ev-label">${esc(n.label)}:</p><div class="ev-md">${n.line.html}</div>` : `<p class="ev-label">${esc(n.label)}: <span>${n.line.html}</span></p>`}<p>${cite(n.note)}</p></div>`).join("\n");
  const rows = claims.map((c) => { const m = mt(c.manual_text), chip = `<span class="ev-chip ev-${VERDICT[c.verdict][1]}">${VERDICT[c.verdict][0]}</span>`;
    return `<li>${m.block ? `<div class="ev-manual ev-md">${m.html}</div><p>${chip}</p>` : `<p class="ev-manual">${m.html} ${chip}</p>`}<p>${cite(c.summary)}</p></li>`; }).join("\n");
  for (const r of refs) num(r.key); // uncited references go last
  const refHtml = order.map((key, i) => {
    const r = refs.find((x) => x.key === key) || { key };
    const where = [r.journal, [r.year, r.volume && `;${r.volume}${r.issue ? `(${r.issue})` : ""}`, r.pages && `:${r.pages}`].filter(Boolean).join("")].filter(Boolean).join(". ");
    const doi = r.doi ? ` <a href="https://doi.org/${esc(r.doi)}" target="_blank" rel="noopener">doi:${esc(r.doi)}</a>` : r.url ? ` <a href="${esc(r.url)}" target="_blank" rel="noopener">link</a>` : "";
    const who = (r.citation || [r.authors, r.title].filter(Boolean).join(". ")).replace(/\.+$/, ""); // "et al." keeps one period
    return `<li id="ev-${ev.id}-r${i + 1}">${esc(who)}${where ? ". " + esc(where) : ""}.${doi}</li>`;
  }).join("\n");
  return `<section class="evidence not-content" aria-label="Evidence check">
<div class="ev-head"><span class="ev-badge">Evidence check</span>${total}</div>
<p class="ev-meta">AI-generated · independently AI-reviewed · checked ${esc(checked)} · <a href="evidence-checks.html">All evidence checks</a></p>
${lines ? `<ul class="ev-lines">${lines}</ul>` : ""}
<details class="ev-more"><summary>Details: all ${claims.length} statements (${esc(summary)}) and ${refs.length} references</summary>
${full}
<p class="ev-refs-title">All ${claims.length} statements</p>
<ol class="ev-claims">${rows}</ol>
<p class="ev-refs-title">References</p>
<ol class="ev-refs">${refHtml}</ol>
<p class="ev-fine">Produced by separate AI research, comparison, and review steps, each checked against the retrieved sources (${ev.review.rounds} review rounds, ${ev.review.quotes_checked} quotes verified). It does not change the unit protocol above. Each ✋ (Let's discuss) adds to a count for that item, which the protocol leads review on the <a href="evidence-checks.html">Evidence checks</a> page.</p>
<button type="button" class="ev-close" onclick="const d=this.closest('details');d.open=false;d.scrollIntoView({block:'nearest'})">Hide details</button>
</details>
</section>`;
}

export default function remarkEvidence() {
  return (tree, file) => {
    const page = path.basename(file.path || "", ".mdx");
    const checks = load(page);
    if (!checks.length) return;
    const slugger = new GithubSlugger();
    const heads = [];
    visit(tree, "heading", (node, index, parent) => {
      if (parent !== tree) return;
      const id = node.data?.hProperties?.id || slugger.slug(toString(node));
      heads.push({ node, id, depth: node.depth });
    });
    // insert from the end so earlier positions stay valid
    const inserts = [];
    for (const ev of checks) {
      const at = heads.findIndex((h) => h.id === ev.hash);
      if (at < 0) continue;
      const next = heads.slice(at + 1).find((h) => h.depth <= heads[at].depth);
      const pos = next ? tree.children.indexOf(next.node) : tree.children.length;
      inserts.push([pos, { type: "html", value: render(ev) }]);
    }
    inserts.sort((a, b) => b[0] - a[0]).forEach(([pos, node]) => tree.children.splice(pos, 0, node));
  };
}
