// Writes the game's built-in content with hosted Gemma 4 (31B writes, 26B A4B edits).
// Usage: GEMINI_API_KEY=... npm run content -- [job-prefix]
// Results are cached per job in tools/.content-cache, so reruns only fill gaps.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { LESSONS, WORLDS, lettersAt } from '../src/core/curriculum.ts';

const KEY = process.env.GEMINI_API_KEY;
if (!KEY) throw new Error('Set GEMINI_API_KEY');
const WORDS: string[] = JSON.parse(readFileSync('src/content/words.json', 'utf8'));
const wordSet = new Set(WORDS);
const CACHE = 'tools/.content-cache';
mkdirSync(CACHE, { recursive: true });

async function ask(model: string, prompt: string, temperature = 0.9): Promise<any> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY! },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature, maxOutputTokens: 24000, thinkingConfig: { thinkingLevel: 'minimal' } },
        }),
        signal: AbortSignal.timeout(170_000),
      });
      if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 160).replace(/\s+/g, ' ')}`);
      const data = await res.json();
      const text = (data.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text).join('');
      return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
    } catch (e) {
      const wait = 4000 * 2 ** attempt * (0.7 + Math.random() * 0.6);
      console.error(`  retry ${model} (${(e as Error).message.slice(0, 140)}) in ${Math.round(wait / 1000)}s`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  throw new Error('gave up');
}

const STYLE = `World: Lumen, a keyboard-shaped land where every key is a small city and every pair of keys is a road. Typing lights lanterns. The mascot is Pip, a small lantern spirit.
Tone: warm, dry humour, concrete images, suitable for a 9-year-old and not childish for an adult. No violence, romance, brands, real people or politics. Plain ASCII only. No em dashes, no emoji, no markdown.`;

const clean = (s: unknown) => String(s ?? '').replace(/[‘’]/g, "'").replace(/[“”«»]/g, '"').replace(/[—–]/g, '-').replace(/\s+/g, ' ').trim();

/** Editor pass: returns only lines that read well. */
async function edit(lines: string[], what: string): Promise<string[]> {
  if (!lines.length) return lines;
  const out = await ask('gemma-4-26b-a4b-it', `You are a strict copy editor for a typing game used by children and adults. Below are numbered lines of ${what}. Return JSON {"bad":[numbers]} listing every line that is ungrammatical, nonsensical, a near copy of another line, factually false when it states a fact, or unsuitable for a child. Simple or whimsical lines are fine. Lowercase text without punctuation is intentional.\n\n${lines.map((l, i) => `${i}. ${l}`).join('\n')}`, 0.1);
  const bad = new Set((out.bad ?? []).map(Number));
  return lines.filter((_, i) => !bad.has(i));
}

interface Job { id: string; run: () => Promise<unknown> }
const jobs: Job[] = [];

async function lines(prompt: string, ok: (s: string) => boolean, want: number, what: string): Promise<string[]> {
  const kept = new Set<string>();
  for (let round = 0; round < 3 && kept.size < want; round++) {
    const out = await ask('gemma-4-31b-it', `${prompt}\nReturn JSON {"lines":[...]} with ${Math.ceil(want * 1.6)} lines.${kept.size ? `\nDo not repeat: ${[...kept].slice(0, 12).join(' | ')}` : ''}`);
    const passed = (out.lines ?? []).map(clean).filter((l: string) => l && !kept.has(l) && ok(l));
    const before = kept.size;
    for (const l of await edit([...new Set<string>(passed)], what)) kept.add(l);
    if (kept.size === before) console.error(`  nothing kept for "${what}": ${out.lines?.length ?? 0} written, ${passed.length} passed checks; first: ${clean(out.lines?.[0]).slice(0, 160)}`);
  }
  if (kept.size < 6) throw new Error(`only ${kept.size} usable lines`);
  return [...kept];
}

// 1. Letter-limited lines for worlds 1 and 2
for (const l of LESSONS.filter((x) => x.world <= 2 && lettersAt(x.id).length >= 7)) {
  jobs.push({ id: `line-${l.id}`, run: () => {
    const set = lettersAt(l.id);
    const allowed = WORDS.filter((w) => [...w].every((c) => set.includes(c)));
    const fresh = l.adds.replace(/[^a-z]/g, '');
    return lines(`Write short lines for a typing lesson.\nUse ONLY words from this list, exactly as spelled:\n${allowed.slice(0, 420).join(' ')}\n\nEach line: 3 to 8 words, all lowercase, no punctuation, grammatical and a little vivid or funny.${fresh ? ` Most lines should contain the new letters: ${[...fresh].join(', ')}.` : ''}`,
      (s) => /^[a-z ]+$/.test(s) && s.split(' ').length >= 3 && s.split(' ').length <= 9 && s.split(' ').every((w) => wordSet.has(w)) && [...s.replace(/ /g, '')].every((c) => set.includes(c)),
      l.world === 1 ? 16 : 24, 'very simple sentences made from a limited word list');
  } });
}

// 2. Chunk-rich lines for world 3
for (const l of LESSONS.filter((x) => x.world === 3)) {
  const chunks = l.chunks ?? ['th', 'ing', 'er', 'and', 'tion', 'ou'];
  jobs.push({ id: `line-${l.id}`, run: () => lines(
    `${STYLE}\nWrite lines for a typing lesson on these letter groups: ${chunks.join(', ')}. Each line is one sentence of 8 to 14 common words, all lowercase, no punctuation at all, and packs in at least four words containing the groups. Tell tiny scenes about rivers, boats, weather and lantern towns. Vary subjects, verbs and openings; no two lines may share a noun pair.`,
    (s) => /^[a-z ]+$/.test(s) && s.split(' ').length >= 7 && chunks.reduce((n, c) => n + s.split(c).length - 1, 0) >= 3, 26, 'lowercase one-sentence scenes') });
}

// 3. Sentence banks for worlds 4 to 6. `chars` is what the player has learned by then.
const P4 = "a-zA-Z .,";
const banks: Record<string, [brief: string, chars: string, min: number, max: number, need?: RegExp]> = {
  'w4-stops': ['Two short sentences each, ALL LOWERCASE even at the start, using only periods and commas.', 'a-z .,', 40, 120, /,/],
  'w4-capitals': ['One or two sentences each with several capitalised place names from the invented cities of Lumen.', P4, 50, 130, /[A-Z].*[A-Z].*[A-Z]/],
  'w4-questions': ['Playful questions and answers between travellers. Use ? and !.', `${P4}?!`, 40, 120, /[?!]/],
  'w4-contractions': ["Market chatter full of contractions such as don't, it's, we'll, they're.", `${P4}?!'`, 50, 130, /'.*'/],
  'w4-dialogue': ['Dialogue inside normal novel-style sentences. Mark speech with the signs « and » instead of quotation marks. Pattern: «Mind the wet paint,» said Orla, pointing at the door. Every line must contain « and ». Vary names, verbs and subjects.', `${P4}?!'"`, 50, 140, /".*"/],
  'w4-hyphens': ['Sentences with two hyphenated words each, such as well-worn or half-built.', `${P4}?!'"-`, 50, 130, /-/],
  'w4-paragraphs': ['Paragraphs of three or four sentences, letters home from a traveller in Lumen. Write five sentences each and vary the openings.', `${P4}?!'"-`, 150, 340],
  'w4-boss': ['Defiant, uplifting lines said aloud to break a silence spell.', `${P4}?!'"-`, 50, 130],
  'w5-steady': ['Sentences with an even, walking rhythm made of short common words.', `${P4}?!'-`, 60, 130],
  'w5-burst': ['Very fast, energetic sentences of short common words, 6 to 9 words each.', `${P4}?!'-`, 28, 60],
  'w5-recover': ['Calm sentences about slipping, resetting and carrying on. Never preachy.', `${P4}?!'-`, 60, 140],
  'w5-endure': ['Paragraphs of four or five sentences telling one small adventure in a storm.', `${P4}?!'"-`, 220, 420],
  'w5-boss': ['Tense, brave lines from a crew sailing through a storm of light.', `${P4}?!'"-`, 50, 130],
  'w6-numbers': ['Everyday sentences with several real-looking numbers: times, counts, distances, years, scores.', `${P4}?!'"\\-0-9`, 50, 130, /\d.*\d/],
  'w6-addresses': ['Invented email addresses, web paths and file names inside short sentences. Use only the domains example.com, example.org and lumen.example.', `${P4}?!'"\\-0-9@/:_`, 40, 120, /[@/]/],
  'w6-email': ['Short, complete, natural work or school emails on one line: greeting, two or three sentences, sign-off with an invented first name.', `${P4}?!'"\\-0-9@/:`, 140, 320],
  'w6-code': ['One-line snippets of simple, correct code, mixing Python and JavaScript: variables, function calls, comparisons, small arrow functions. No comments.', `${P4}?!'"\\-0-9@/:()=;_+*<>\\[\\]{}`, 18, 80, /[()=]/],
  'w6-ledger': ['Sentences about budgets and sales with dollar amounts and percentages.', `${P4}?!'"\\-0-9@/:()=;$%`, 50, 130, /[$%]/],
  'w6-notes': ['Meeting notes: who said what, decisions and next steps, using invented first names.', `${P4}?!'"\\-0-9@/:()=;$%`, 80, 200],
  'w6-facts': ['True, well-established, interesting facts about nature, science, music and history that you are certain of. One or two sentences each.', `${P4}?!'"\\-0-9@/:()=;$%`, 90, 220],
  'w6-boss': ['Lines that mix everything: a quote, a number, a hyphen, a bracket. Said by a blank page that is being filled at last.', `${P4}?!'"\\-0-9@/:()=;$%`, 60, 150],
};
for (const [id, [brief, chars, min, max, need]] of Object.entries(banks)) {
  const re = new RegExp(`^[${chars.includes('\\-') ? chars : chars.replace(/-$/, '\\-')}]+$`);
  jobs.push({ id: `bank-${id}`, run: () => lines(
    `${id === 'w6-facts' || id === 'w6-code' ? 'Plain ASCII only. Suitable for all ages. Do not mention Pip, Lumen, keyboards or lanterns.' : STYLE}\nWrite text for a typing lesson. ${brief} Each item is ${min} to ${max} characters long, on one line. Use no characters outside this set: ${chars.replaceAll('\\', '')}`,
    (s) => re.test(s) && s.length >= min * 0.8 && s.length <= max * 1.15 && (!need || need.test(s)) && !/\b(pip pip)\b/i.test(s), max > 200 ? 12 : 22, id === 'w6-code' ? 'one-line code snippets (judge whether the code is valid)' : 'practice text') });
}

// 4. Story beats
for (const w of WORLDS) {
  jobs.push({ id: `story-${w.id}`, run: async () => {
    const boss = w.lessons.at(-1)!;
    const s = await ask('gemma-4-31b-it', `${STYLE}\nWrite the story beats for world ${w.id} of 6, "${w.name}" (skill: ${w.skill}). Lessons in order: ${w.lessons.map((l) => l.title).join('; ')}. The boss is "${boss.title}", a creature made of dimmed light, more grumpy than evil. Beating it turns it into an ally.
Return JSON {"intro": "2 sentences spoken by Pip on arriving", "lit": [exactly ${w.lessons.length} strings, one per lesson, each one sentence under 90 characters describing what lights up in the land when that lesson is done], "bossIntro": "one line spoken by the boss", "taunts": [6 short playful boss lines under 60 characters], "bossDefeat": "one line spoken by the boss as it turns friendly", "outro": "1 or 2 sentences by Pip"}`);
    if (s.lit?.length !== w.lessons.length || s.taunts?.length < 4) throw new Error(`story ${w.id} has the wrong shape`);
    for (const k of ['intro', 'bossIntro', 'bossDefeat', 'outro']) s[k] = clean(s[k]);
    s.lit = s.lit.map(clean); s.taunts = s.taunts.map(clean);
    return s;
  } });
}

// 5. Coaching lines by diagnosis. Code picks the diagnosis; the text only phrases it.
const DIAG: Record<string, string> = {
  slowRoad: 'The road {road} is the slowest one right now ({ms} milliseconds). It uses the {fingers}. Give one physical suggestion.',
  missedKey: 'The player hits {wrong} when they mean {key}. {key} belongs to the {finger}.',
  rushing: 'Accuracy dropped to {accuracy}% while speed went up. Suggest easing off slightly.',
  tooCareful: 'Accuracy is {accuracy}%, so there is room to go faster. Invite them to push.',
  uneven: 'Rhythm is uneven: fast bursts then pauses. Suggest reading a word ahead.',
  faster: 'The player is {gain} WPM faster than their usual pace, now {wpm} WPM.',
  cleaner: 'Accuracy improved to {accuracy}%.',
  roadFixed: 'The road {road} used to be weak and is now lit.',
  comeback: 'The player returned after some days away. Welcome them with no guilt.',
  tired: 'Speed is falling late in the session. Suggest a break and shaking out the hands.',
  overlap: 'The player overlapped {overlap}% of keys, pressing the next before releasing the last. That is what fast typists do.',
  steady: 'A solid, ordinary round: {wpm} WPM at {accuracy}%.',
};
for (const [id, brief] of Object.entries(DIAG)) {
  jobs.push({ id: `coach-${id}`, run: async () => {
    const holes = [...brief.matchAll(/\{\w+\}/g)].map((m) => m[0]);
    const got = await lines(`${STYLE}\nPip gives the player feedback after a typing round. Situation: ${brief}\nWrite variations of what Pip says: one or two sentences, under 140 characters, specific, never gushing, never scolding.${holes.length ? ` Keep these placeholders exactly as written and use at least one: ${[...new Set(holes)].join(' ')}` : ''}`,
      (s) => s.length <= 165 && [...s.matchAll(/\{\w+\}/g)].every((m) => holes.includes(m[0])) && (!holes.length || /\{/.test(s)), 7, 'coaching feedback with {placeholders}');
    return got.slice(0, 10);
  } });
}

// 6. Collectible creatures
jobs.push({ id: 'creatures', run: async () => {
  const out = await ask('gemma-4-31b-it', `${STYLE}\nInvent 30 small collectible lantern creatures of Lumen. Return JSON {"creatures":[{"name":"one or two words","blurb":"one funny, specific sentence under 90 characters","body":"one of: moth, fish, owl, fox, snail, whale","hue": integer 0 to 359}]}. Spread the bodies and hues evenly. Names must be original.`);
  return out.creatures.filter((c: any) => c.name && ['moth', 'fish', 'owl', 'fox', 'snail', 'whale'].includes(c.body)).map((c: any) => ({ ...c, name: clean(c.name), blurb: clean(c.blurb), hue: Number(c.hue) || 0 }));
} });

const prefix = process.argv[2] ?? '';
const todo = jobs.filter((j) => j.id.startsWith(prefix) && !existsSync(`${CACHE}/${j.id}.json`));
console.log(`${todo.length} of ${jobs.length} jobs to run`);
const queue = [...todo];
let failed = 0;
await Promise.all(Array.from({ length: 5 }, async () => {
  for (let j = queue.shift(); j; j = queue.shift()) {
    const t = Date.now();
    try {
      const data = await j.run();
      writeFileSync(`${CACHE}/${j.id}.json`, JSON.stringify(data, null, 1));
      console.log(`ok ${j.id} ${Array.isArray(data) ? data.length : ''} ${Math.round((Date.now() - t) / 1000)}s`);
    } catch (e) { failed++; console.log(`FAILED ${j.id}: ${(e as Error).message}`); }
  }
}));

const pack: any = { lines: {}, banks: {}, story: {}, coach: {}, creatures: [] };
for (const j of jobs) {
  const f = `${CACHE}/${j.id}.json`;
  if (!existsSync(f)) continue;
  const d = JSON.parse(readFileSync(f, 'utf8'));
  const [kind, ...rest] = j.id.split('-'); const id = rest.join('-');
  if (kind === 'line') pack.lines[id] = Number(id[0]) <= 2 ? d.filter((x: string) => x.split(' ').every((w) => wordSet.has(w))) : d; else if (kind === 'bank') pack.banks[id] = d;
  else if (kind === 'story') pack.story[id] = d; else if (kind === 'coach') pack.coach[id] = d; else pack.creatures = d;
}
writeFileSync('src/content/pack.json', JSON.stringify(pack));
console.log(`done, ${failed} failed`);
