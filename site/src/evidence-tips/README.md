# Evidence tooltips

One file per approved evidence check: `src/evidence-tips/<chapter>/<section>.json`, same name as `evidence/<chapter>/<section>.json`.
The site puts a badge (Supported ✓, Partly supported, Evidence differs, Practice varies, Limited evidence) beside the manual's own
text. Hovering or tapping it shows the tip and its sources. The verdict comes from the evidence check and is never changed here.
Model to copy: `respiratory/high-frequency-jet-ventilator.json`.

    node scripts/evidence_tips.mjs brief <chapter>/<section>    # what you write from
    node scripts/evidence_tips.mjs check <chapter>/<section>    # must end with 0 errors

## File

```json
{ "names": { "KEY": "short source name" },
  "tips": [ { "claim": "c1", "at": "words from the page", "tip": "…", "refs": ["KEY"] } ],
  "related": [ { "id": "o1", "title": "short plain title", "tip": "…", "refs": ["KEY"] } ] }
```

- Every statement (`c…`) gets one tip. Use two only when a statement spans separate rows or bullets and each needs its own reason.
- `at`: words copied from ONE block of the page text in the brief, found in no other block of the section. The badge goes at the end
  of that block. Pick the block the reason is about, not always the first. For a list with a lead-in, use the lead-in when the
  tip covers the whole list.
  A table cell whose whole text equals `at` is chosen over longer blocks that contain it ("UAC").
- `in` (optional, with `at`): the start of a heading; looks for `at` under that heading alone, when the same words appear elsewhere.
- `after` (optional, with `at`): the badge goes right after these words instead; for two statements in one paragraph.
- `under` (instead of `at`): the start of a heading; the badge gets its own line below it. Use for a statement that covers a whole
  subsection, a flowchart or an image.
- `step` (with `under`): for a flowchart or image. The box's own words, shortened to under about 8 words ("Furosemide 2 mg/kg PO"). The badges
  then form a list below the chart, one line per box, each starting with its step. Always use it when a chart has more than one badge.
- `related`: every related point (`o…`). `title` says the point in plain words, under about 15 words.
- `section` (top of the file, rare): the id of a wider heading, when statements sit before the check's own anchor.
- `names`: a short name for a source with no author, or a body readers know ("AAP 2022", "Cochrane 2015", "Bunnell user manual").
  Other sources show as first author and year by themselves.
- `refs`: the 1 to 5 sources the tip rests on.

## Voice

Write as a neonatologist explaining it to a colleague at the bedside. Short sentences, everyday unit words, 15 to 45 words
(65 at most).

- Start with the reason for the badge. For "Partly supported" and "Evidence differs", say what fits in a few words, then exactly
  what differs, with the numbers. The reader sees the manual's text beside the badge, so do not repeat it.
- "Practice varies": say who does what. "Limited evidence": say what was looked for and not found ("The search found no …"), and
  any nearest source. "Supported": who says the same; add one useful detail if there is one.
- Name the source in the sentence ("AAP says", "a 2019 trial", "Cochrane"), not "studies suggest" or "current evidence suggests".
- No em dashes, no semicolon chains, no "notably", "highlights", "underscores", "robust", "crucial", "comprehensive". No judgement
  words about size or quality (small, only, just, strong, modest).
- Do not tell the reader what to do. Report what the source does or says.
- Put units on numbers when they could be misread.

## Accuracy

- Use only the brief: the statement's summary, note and quotes. Never add facts from memory. Every number must be there.
- Keep the limits: population, gestational age, "in one trial", "one unit guideline", "review" versus "trial". An absence is
  "the search found no …", never "there is no …".
- Do not soften or harden the verdict. If the brief itself looks wrong or contradicts itself, write the tip to what the quotes
  support and report it.

## Review (a different agent than the writer)

Read each section's whole brief and compare each tip with that statement's own summary, note and quotes:

1. Every fact, number, unit, population, gestational age and source attribution is in that statement's material, and the refs named are
   the ones that say it.
2. It explains this verdict: a reader who sees "Partly supported" or "Evidence differs" beside the manual's text learns exactly what
   differs, in the right direction.
3. Nothing softened, hardened or missing that would change what a clinician concludes ("one trial", "abstract only", exceptions).
   An absence is "the search found no…".
4. The badge sits by the text the reason is about. A tip covering a whole list is on the lead-in or heading if there is one. In a
   flowchart with more than one badge, every tip has `step`, and the tip does not repeat the step name.
5. Voice as above.

Fix each problem in the tips file with the least change and re-read the fix against the quotes. Leave good tips alone. End with
`check` at 0 errors. Report every factual correction, and any verdict or quote in the evidence check itself that looks wrong.
