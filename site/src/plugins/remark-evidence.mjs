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
// short explanations written from an approved check, one per badge (src/evidence-tips/<chapter>/<section>.json).
// A section with this file shows its badges beside the manual's own text; one without it keeps the box below.
const TIPS = path.resolve("src", "evidence-tips");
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
      const tf = path.join(TIPS, dir.name, f);
      const tips = fs.existsSync(tf) ? JSON.parse(fs.readFileSync(tf, "utf8")) : null;
      if (ev.review?.verdict === "APPROVED" && ev.scope) out.push({ ...ev, tips, anchor_dir: dir.name, slug: f.replace(/\.json$/, ""), id: `${dir.name}-${f.replace(/\.json$/, "")}`, page: file.replace(/\.html$/, ""), hash });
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

// ---------- badges beside the text ----------
const plain = (n) => toString(n, { includeHtml: false }).replace(/\s+/g, " ").trim();
const tipId = (ev, i) => `ev-tip-${ev.id}-${i + 1}`;
// the first badge of a claim carries the id that the Evidence checks page links to
function badge(ev, t, i) {
  const c = ev.claims.find((x) => x.id === t.claim);
  const [label, tone] = VERDICT[c.verdict];
  const first = ev.tips.tips.findIndex((x) => x.claim === t.claim) === i;
  return mark(tipId(ev, i), label, tone, first ? `ev-${ev.id}-${c.id}` : "", t.step);
}
const mark = (tip, label, tone, id, step) => `<span class="ev-mark${step ? " ev-stepped" : ""}" data-pagefind-ignore${id ? ` id="${esc(id)}"` : ""}>${step ? `<b>${esc(step)}</b> ` : ""}<button type="button" class="ev-chip ev-${tone}" aria-expanded="false" aria-controls="${esc(tip)}"${tone === "ok" ? ` aria-label="${label} by evidence"` : ""}>${tone === "ok" ? "✓" : label}</button></span>`;
// the pieces of a section a badge can follow: paragraphs (also inside list items) and table cells, Markdown or HTML
const CELL = new Set(["td", "th", "li", "p", "summary"]);
export function textBlocks(nodes) {
  const out = [];
  const walk = (n) => {
    const is = n.type === "paragraph" || n.type === "tableCell" || (/^mdxJsx/.test(n.type) && CELL.has(n.name))
      || (n.type === "mdxJsxFlowElement" && n.children.some((c) => c.type === "text" && c.value.trim())); // a line that is one colored span: MDX drops its paragraph
    const before = out.length;
    (n.children || []).forEach(walk);
    if (is && out.length === before) out.push(n); // the innermost one
  };
  nodes.forEach(walk);
  return out;
}
export const plainText = plain;
// Puts a section's badges into its nodes. Each tip says where: "at" (words found in one block; the badge goes at the
// block's end, or right after the words in "after"; "in" limits the search to one heading) or "under" (a heading; the badge gets its own line below it).
export function placeBadges(ev, nodes, problem = (m) => { throw new Error(m); }) {
  const blocks = textBlocks(nodes).map((n) => [n, plain(n)]);
  const heads = nodes.filter((n) => n.type === "heading").map((n) => [n, plain(n)]);
  ev.tips.tips.forEach((t, i) => {
    const fail = (why) => problem(`${ev.id}, ${t.claim}: ${why}`);
    if (!ev.claims.some((c) => c.id === t.claim)) return fail("no such statement in the evidence check");
    const value = badge(ev, t, i);
    if (t.under) {
      const hits = heads.filter(([, x]) => x.startsWith(t.under));
      if (hits.length !== 1) return fail(`heading "${t.under}" found ${hits.length} times`);
      let k = nodes.indexOf(hits[0][0]) + 1;
      if (t.step) { // a flowchart: one labeled line per box, below the chart
        while (k < nodes.length && nodes[k].type !== "heading" && !nodes[k].data?.evSteps) k++;
        if (nodes[k]?.data?.evSteps) nodes[k].children.push({ type: "html", value });
        else nodes.splice(k, 0, { type: "paragraph", data: { evSteps: true, hProperties: { className: ["ev-steps"] } }, children: [{ type: "html", value }] });
        return;
      }
      if (nodes[k]?.data?.evHere) { nodes[k].children.push({ type: "text", value: " " }, { type: "html", value }); return; }
      nodes.splice(k, 0, { type: "paragraph", data: { evHere: true, hProperties: { className: ["ev-here"] } }, children: [{ type: "html", value }] });
      return;
    }
    let pool = blocks;
    if (t.in) { // only the part of the section under this heading
      const h = heads.filter(([, x]) => x.startsWith(t.in));
      if (h.length !== 1) return fail(`"in" heading "${t.in}" found ${h.length} times`);
      const from = nodes.indexOf(h[0][0]), len = nodes.slice(from + 1).findIndex((n) => n.type === "heading" && n.depth <= h[0][0].depth);
      const inside = new Set(textBlocks(nodes.slice(from + 1, len < 0 ? undefined : from + 1 + len)));
      pool = blocks.filter(([n]) => inside.has(n));
    }
    const exact = pool.filter(([, x]) => x === t.at); // a cell that is exactly these words beats ones that contain them
    const hits = exact.length === 1 ? exact : pool.filter(([, x]) => x.includes(t.at));
    if (hits.length !== 1) return fail(`text "${t.at}" found ${hits.length} times`);
    const block = hits[0][0];
    if (!t.after) { block.children.push({ type: "text", value: " " }, { type: "html", value }); return; }
    const spots = [];
    visit(block, "text", (n, index, parent) => { if (n.value.includes(t.after)) spots.push([n, index, parent]); });
    if (spots.length !== 1 || spots[0][0].value.split(t.after).length !== 2) return fail(`"after" text "${t.after}" found ${spots.length} times in its block (it must sit in one run of plain text)`);
    const [n, index, parent] = spots[0];
    let cut = n.value.indexOf(t.after) + t.after.length;
    while (/[.,;:)?!]/.test(n.value[cut] || "")) cut++; // after the punctuation that closes the words
    parent.children.splice(index, 1, { type: "text", value: n.value.slice(0, cut) + " " }, { type: "html", value }, { type: "text", value: n.value.slice(cut) });
  });
  return nodes;
}
// what is left for the end of the section: the explanations (hidden until a badge is used) and the sources
function renderSources(ev) {
  const byKey = new Map(ev.references.map((r) => [r.key, r]));
  const href = (r) => (r.doi ? `https://doi.org/${r.doi}` : r.url);
  const name = (k) => ev.tips.names?.[k] || `${(byKey.get(k).authors || k).split(/[ ,]/)[0]} ${byKey.get(k).year || ""}`.trim();
  const discuss = (item) => `<button type="button" class="ev-discuss" data-discuss="${esc(ev.id)}" data-item="${esc(item)}" aria-pressed="false" title="Let's discuss this item" hidden><span aria-hidden="true">✋</span> Let's discuss<span class="ev-n"></span></button>`;
  const card = (id, label, tone, t, item) => `<div class="ev-tip" id="${esc(id)}" role="group" aria-label="Evidence: ${label}" hidden><p class="ev-tip-head"><span class="ev-chip ev-${tone}">${label}</span></p><p>${esc(t.tip)}</p>${t.refs.length ? `<p class="ev-tip-refs">${t.refs.map((k) => (href(byKey.get(k)) ? `<a href="${esc(href(byKey.get(k)))}" target="_blank" rel="noopener">${esc(name(k))}</a>` : esc(name(k)))).join(" · ")}</p>` : ""}${discuss(item)}</div>`;
  const points = (ev.omissions || []).map((o) => [o, (ev.tips.related || []).find((r) => r.id === o.id)]).filter(([, t]) => t);
  const tips = [
    ...ev.tips.tips.map((t, i) => card(tipId(ev, i), ...VERDICT[ev.claims.find((c) => c.id === t.claim).verdict], t, t.claim)),
    ...points.map(([o, t]) => card(`ev-tip-${ev.id}-${o.id}`, "Related point", "related", t, o.id)),
  ].join("\n");
  // published evidence on something the section does not mention: one line each, explained the same way
  const related = points.map(([o, t]) => `<li class="ev-line">${mark(`ev-tip-${ev.id}-${o.id}`, "Related point", "related", `ev-${ev.id}-${o.id}`)} <span class="ev-what">${esc(t.title)}</span></li>`).join("");
  const checked = new Date(ev.checked + "T12:00:00").toLocaleDateString("en-US", { month: "short", year: "numeric" });
  const refs = ev.references.map((r) => {
    const where = [r.journal, [r.year, r.volume && `;${r.volume}${r.issue ? `(${r.issue})` : ""}`, r.pages && `:${r.pages}`].filter(Boolean).join("")].filter(Boolean).join(". ");
    const who = (r.citation || [r.authors, r.title].filter(Boolean).join(". ")).replace(/\.\. /g, ". ").replace(/\.+$/, "");
    return `<li>${esc(who)}${where ? ". " + esc(where) : ""}.${href(r) ? ` <a href="${esc(href(r))}" target="_blank" rel="noopener">${r.doi ? "doi:" + esc(r.doi) : "link"}</a>` : ""}</li>`;
  }).join("\n");
  return `<section class="evidence ev-slim not-content" aria-label="Evidence check">
${tips}
${related ? `<ul class="ev-lines">${related}</ul>` : ""}
<details class="ev-more"><summary>Evidence check: ${ev.references.length} sources</summary>
<p class="ev-meta">The badges above are AI-generated and independently AI-reviewed, checked ${esc(checked)}. They do not change the unit protocol. <a href="evidence-checks.html">All evidence checks</a></p>
<ol class="ev-refs">${refs}</ol>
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
    const inserts = [];
    for (const ev of checks) {
      // a tips file can name a wider section than the check's own anchor, when its statements start before it
      const at = heads.findIndex((h) => h.id === (ev.tips?.section || ev.hash));
      if (at < 0) continue;
      const next = heads.slice(at + 1).find((h) => h.depth <= heads[at].depth);
      inserts.push([ev, heads[at].node, next?.node]);
    }
    // positions are looked up as each section is placed: earlier insertions move them, and sections can be nested
    for (const [ev, head, next] of inserts.reverse()) {
      const start = tree.children.indexOf(head), end = next ? tree.children.indexOf(next) : tree.children.length;
      if (!ev.tips) { tree.children.splice(end, 0, { type: "html", value: render(ev) }); continue; }
      const nodes = placeBadges(ev, tree.children.slice(start, end));
      tree.children.splice(start, end - start, ...nodes, { type: "html", value: renderSources(ev) });
    }
  };
}
