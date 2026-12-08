// Writes N new website guides with Gemini (free tier) into proxy/content/guides-NN.mjs.
// Runs daily from .github/workflows/guides.yml (part of AppGrowth automation).
//   GEMINI_API_KEY=... node scripts/auto-guides.mjs [--count 2] [--dry-run]
// Rules: durable advice only, no invented fees/dates/salaries/guarantees, the ONLY link is the Play Store CTA.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const COUNT = Number(args[args.indexOf('--count') + 1]) || 2;
const DRY = args.includes('--dry-run');
const KEY = process.env.GEMINI_API_KEY;
const MODELS = [process.env.GEMINI_MODEL, process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash'].filter(Boolean).map((m) => m.replace(/^models\//, ''));
if (!KEY || !MODELS.length) { console.error('GEMINI_API_KEY / GEMINI_MODEL not set'); process.exit(1); }

const DIR = path.resolve('proxy/content'); // run from the repo root
const files = fs.readdirSync(DIR).filter((f) => /^guides-\d+\.mjs$/.test(f)).sort();
const existing = [];
for (const f of files) existing.push(...(await import(pathToFileURL(path.join(DIR, f)).href)).default(() => '#'));
const used = new Set(existing.map((g) => g[0]));
const next = String(Math.max(0, ...files.map((f) => Number(f.match(/\d+/)[0]))) + 1).padStart(2, '0');
const lang = Number(next) % 2 ? 'Roman Urdu (Urdu written in English letters, simple everyday words)' : 'simple English';

const prompt = `You write help guides for job seekers in Pakistan for the website of the free Android app "PakJobs Daily" (govt + private job alerts, last-date reminders, mock tests, past papers, CV maker).
Write ${COUNT} NEW guides in ${lang}. Each 450-700 words, practical, accurate and durable.
Topics must NOT repeat these existing guides (slug: title):
${existing.map((g) => `- ${g[0]}: ${g[1]}`).join('\n')}
Good new topics: a specific department/organisation's recruitment, a city or district job search guide, a test subject preparation guide, a document/process explainer, interview or CV skills.
STRICT RULES:
- No invented facts: never state fees, salaries, exact dates, age limits or seat counts as numbers. Say "check the official advert".
- No promises (no "guaranteed", "100%", "sure selection"). Never claim the app is official or government-run.
- No links or URLs at all (the site adds the app link itself). No markdown.
- HTML body only, using <p>, <h2>, <h3>, <ul>, <ol>, <li>, <strong>. Start with a <p>, include 3-5 <h2> sections and a short "Stay safe" section about fake job ads and paying money.
Return JSON: {"guides":[{"slug":"lowercase-words-with-dashes","title":"max 80 chars","description":"one sentence, max 170 chars","html":"..."}]}`;

async function gemini() {
  let last;
  for (const model of MODELS) {
    for (let a = 0; a < 3; a++) {
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.8 } }),
          signal: AbortSignal.timeout(240000),
        });
        const d = await r.json();
        if (!r.ok) { last = new Error(`Gemini ${r.status}: ${d?.error?.message}`); if (r.status < 500) throw last; }
        else return JSON.parse(d.candidates[0].content.parts.map((p) => p.text).join('').replace(/^```(json)?|```$/g, ''));
      } catch (e) { last = e; if (/Gemini 4\d\d/.test(e.message)) throw e; }
      await new Promise((r) => setTimeout(r, (a + 1) * 30000));
    }
  }
  throw last;
}

const BAD = [/https?:\/\//i, /www\./i, /\bRs\.?\s*\d/i, /\brupees?\s*\d/i, /100\s*%/, /\bofficial app\b/i, /<script|<iframe|<a\b|onerror|onclick/i, /`|\$\{/];
const ok = [];
for (const g of (await gemini()).guides || []) {
  const slug = String(g.slug || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
  const problems = [];
  if (!slug || used.has(slug)) problems.push('duplicate/empty slug');
  if (!g.title || g.title.length > 90) problems.push('title');
  if (!g.description || g.description.length > 200) problems.push('description');
  const words = String(g.html || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  if (words < 300) problems.push(`too short (${words} words)`);
  for (const re of BAD) if (re.test(`${g.title} ${g.description} ${g.html}`)) problems.push(`banned: ${re}`);
  if (problems.length) { console.warn(`skip "${slug}": ${problems.join(', ')}`); continue; }
  used.add(slug);
  ok.push({ slug, title: g.title.trim(), description: g.description.trim(), html: g.html.trim() });
}
if (!ok.length) { console.error('no valid guide this run'); process.exit(1); }

const esc = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const cta = (slug) => `\n<p><a href="\${utm('guide_${slug.slice(0, 40)}')}">Download PakJobs Daily for free job alerts and last-date reminders.</a></p>\n`;
const body = `// Batch ${next} of guides (auto, ${new Date().toISOString().slice(0, 10)}, Gemini via scripts/auto-guides.mjs). Durable advice only.
export default (utm) => [
${ok.map((g) => `  ['${esc(g.slug)}', '${esc(g.title)}', '${esc(g.description)}', \`\n${g.html}${cta(g.slug)}\`],`).join('\n')}
];
`;
const out = path.join(DIR, `guides-${next}.mjs`);
if (DRY) { console.log(body); process.exit(0); }
fs.writeFileSync(out, body);
await import(pathToFileURL(out).href); // must load
console.log(`wrote proxy/content/guides-${next}.mjs: ${ok.map((g) => g.slug).join(', ')}`);
