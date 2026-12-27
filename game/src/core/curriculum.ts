// The learning path. Letters are introduced so that real words are typeable within minutes,
// then the focus moves from letters -> roads (key pairs) -> chunks -> sentences -> flow -> real work.

export type Mode = 'path' | 'strike' | 'rhythm' | 'race' | 'boss';

export interface Lesson {
  id: string;
  world: number;
  title: string;
  mode: Mode;
  /** Keys introduced by this lesson. */
  adds: string;
  /** Chunks to emphasise (world 3 and up). */
  chunks?: string[];
  /** Which generated passage bank feeds this lesson; falls back to word practice. */
  bank?: string;
  tip: string;
}

export interface World {
  id: number;
  name: string;
  skill: string;
  mindset: string;
  /** WPM a player should roughly own before the next world. Guides targets; never blocks on its own. */
  wpmGoal: number;
  lessons: Lesson[];
}

type Row = [title: string, mode: Mode, adds: string, tip: string, extra?: { chunks?: string[]; bank?: string }];

function world(id: number, name: string, skill: string, mindset: string, wpmGoal: number, rows: Row[]): World {
  return {
    id, name, skill, mindset, wpmGoal,
    lessons: rows.map(([title, mode, adds, tip, extra], i) => ({
      id: `${id}-${i + 1}`, world: id, title, mode, adds, tip, ...extra,
    })),
  };
}

export const WORLDS: World[] = [
  world(1, 'Spark', 'Home keys and first real words', 'I can do this without looking.', 12, [
    ['First light', 'path', 'fj', 'Feel the bumps on F and J. Your pointer fingers live there.'],
    ['Middle ground', 'path', 'dk', 'Middle fingers rest on D and K. Let them do their own work.'],
    ['Real words', 'path', 'als', 'Left pinky takes A. Ring fingers take S and L. You can spell words now.'],
    ['Falling stars', 'strike', 'e', 'E sits above D. Reach with your middle finger, then come home.'],
    ['Reach in', 'path', 'gh', 'Pointer fingers slide inward to G and H. Everyone else stays put.'],
    ['Lantern row', 'rhythm', 'i', 'I sits above K. Aim for an even beat, not a fast one.'],
    ['The Dimmer', 'boss', '', 'Slow is smooth. Only clean words hurt the Dimmer.'],
  ]),
  world(2, 'Roads', 'The rest of the alphabet', 'Accuracy first. Speed follows.', 20, [
    ['Up and over', 'path', 'ru', 'Pointer fingers reach up to R and U.'],
    ['The big two', 'path', 'to', 'T is a stretch for the left pointer. O belongs to your right ring finger.'],
    ['Below decks', 'strike', 'n', 'N is down and in from J. Curl the finger, keep the wrist still.'],
    ['Low road', 'path', 'cm', 'C is a middle finger. M is a pointer finger.'],
    ['Wide road', 'rhythm', 'wy', 'W uses your left ring finger. Y is a long reach for the right pointer.'],
    ['Twin valleys', 'path', 'vb', 'Both V and B belong to your left pointer finger.'],
    ['Pinky pass', 'race', 'pq', 'Small fingers, small moves. Keep the rest of your hand quiet.'],
    ['Last lamps', 'strike', 'xz', 'Rare letters. A few clean hits beat many rushed ones.'],
    ['The Tangle', 'boss', '', 'It is made of roads you find hard. Take them one at a time.'],
  ]),
  world(3, 'Rivers', 'Common pairs and chunks', 'I type words, not letters.', 30, [
    ['The river TH', 'path', '', 'Roll T into H. Press the second key before the first is fully up.', { chunks: ['th', 'the', 'he'] }],
    ['ER and RE', 'path', '', 'Same two fingers, both directions.', { chunks: ['er', 're', 'er'] }],
    ['IN and ING', 'rhythm', '', 'Think of ING as one movement.', { chunks: ['in', 'ing'] }],
    ['AN and AND', 'strike', '', 'AND is a single gesture. Let it flow.', { chunks: ['an', 'and', 'nd'] }],
    ['ON and TION', 'path', '', 'TION crosses both hands. Keep it even.', { chunks: ['on', 'tion', 'io'] }],
    ['ES, EST, ST', 'race', '', 'All left hand. Stay loose.', { chunks: ['es', 'est', 'st'] }],
    ['OU and OUR', 'path', '', 'Right hand rolls outward, then in.', { chunks: ['ou', 'our', 'ough'] }],
    ['Double drops', 'rhythm', '', 'Doubles need one relaxed bounce, not two pushes.', { chunks: ['ll', 'ss', 'ee', 'tt', 'oo', 'ff'] }],
    ['The Undertow', 'boss', '', 'It speeds up when you hesitate. Read one word ahead.'],
  ]),
  world(4, 'Cities', 'Sentences, capitals and punctuation', 'I have stopped thinking about keys.', 38, [
    ['Full stops', 'path', '.,', 'Ring finger for the period, middle finger for the comma.', { bank: 'w4-stops' }],
    ['Capital gates', 'path', 'SHIFT', 'Hold Shift with the opposite hand.', { bank: 'w4-capitals' }],
    ['Questions', 'path', '?!', 'Shift with one hand, strike with the other.', { bank: 'w4-questions' }],
    ['Night market', 'race', "'", 'The apostrophe is a small step for your right pinky.', { bank: 'w4-contractions' }],
    ['Voices', 'path', '"', 'Quotes come in pairs. Shift both times.', { bank: 'w4-dialogue' }],
    ['Joined up', 'rhythm', '-', 'Hyphens live on the top row, right pinky.', { bank: 'w4-hyphens' }],
    ['Long letters', 'path', '', 'Whole paragraphs. Keep your eyes a word ahead.', { bank: 'w4-paragraphs' }],
    ['The Hush', 'boss', '', 'It feeds on silence. Keep the sentence moving.', { bank: 'w4-boss' }],
  ]),
  world(5, 'Storm', 'Rhythm, bursts and recovery', 'I stay calm under pressure.', 50, [
    ['Steady rain', 'rhythm', '', 'Even beats beat fast beats. Lock to the pulse.', { bank: 'w5-steady' }],
    ['Lightning', 'race', '', 'Short bursts. Breathe out and let go.', { bank: 'w5-burst' }],
    ['Aftershock', 'path', '', 'After a slip, the next word matters more than the last.', { bank: 'w5-recover' }],
    ['Crosswind', 'strike', '', 'Hands alternate. Let them talk to each other.'],
    ['Long haul', 'path', '', 'Settle in. Relax your shoulders before your fingers.', { bank: 'w5-endure' }],
    ['Eye of the storm', 'rhythm', '', 'Quiet hands, quiet mind.', { bank: 'w5-steady' }],
    ['Full gale', 'race', '', 'Beat your own ghost.', { bank: 'w5-burst' }],
    ['The Tempest', 'boss', '', 'Three phases, each a little faster. You have done all of this before.', { bank: 'w5-boss' }],
  ]),
  world(6, 'Open world', 'Numbers, code, email and your own text', 'This is how I work.', 60, [
    ['Counting house', 'path', '1234567890', 'Reach up from home, one finger per column.', { bank: 'w6-numbers' }],
    ['Addresses', 'path', '@/:', 'The marks that run the internet.', { bank: 'w6-addresses' }],
    ['Inbox', 'path', '', 'Real email, real tone.', { bank: 'w6-email' }],
    ['Workshop', 'path', '()=;', 'Brackets come in pairs. Your right hand does most of the work.', { bank: 'w6-code' }],
    ['Ledger', 'race', '$%', 'Money and percentages. Accuracy counts here.', { bank: 'w6-ledger' }],
    ['Minutes', 'path', '', 'Type what people said, as they said it.', { bank: 'w6-notes' }],
    ['Field guide', 'path', '', 'Dense, useful prose.', { bank: 'w6-facts' }],
    ['The Blank Page', 'boss', '', 'The last one is made of everything.', { bank: 'w6-boss' }],
  ]),
];

export const LESSONS: Lesson[] = WORLDS.flatMap((w) => w.lessons);
export const lessonById = (id: string) => LESSONS.find((l) => l.id === id);
export const lessonIndex = (id: string) => LESSONS.findIndex((l) => l.id === id);

/** Lowercase letters known by the time a lesson is played (including the ones it adds). */
export function lettersAt(id: string): string {
  const seen = new Set<string>();
  for (const l of LESSONS) {
    for (const c of l.adds) if (l.adds !== 'SHIFT' && c >= 'a' && c <= 'z') seen.add(c);
    if (l.id === id) break;
  }
  return [...seen].join('');
}

// ---- Keyboard geometry -------------------------------------------------------

export type Finger = 'LP' | 'LR' | 'LM' | 'LI' | 'RI' | 'RM' | 'RR' | 'RP';
export const FINGER_NAMES: Record<Finger, string> = {
  LP: 'left pinky', LR: 'left ring finger', LM: 'left middle finger', LI: 'left pointer',
  RI: 'right pointer', RM: 'right middle finger', RR: 'right ring finger', RP: 'right pinky',
};

export interface KeyInfo { key: string; x: number; y: number; finger: Finger }
const ROWS: [string, number][] = [['1234567890-=', 0], ['qwertyuiop', 0.5], ["asdfghjkl;'", 0.75], ['zxcvbnm,./', 1.25]];
const COLS: Finger[] = ['LP', 'LR', 'LM', 'LI', 'LI', 'RI', 'RI', 'RM', 'RR', 'RP', 'RP', 'RP'];

export const KEYS: Record<string, KeyInfo> = {};
ROWS.forEach(([row, off], y) => [...row].forEach((key, i) => { KEYS[key] = { key, x: i + off, y, finger: COLS[i] }; }));
KEYS[' '] = { key: ' ', x: 5, y: 4, finger: 'RI' };

const SHIFTED: Record<string, string> = {
  '!': '1', '@': '2', '#': '3', $: '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0',
  _: '-', '+': '=', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/',
};
/** Physical key for a character, and whether Shift is needed (US layout). */
export function physical(ch: string): { key: string; shift: boolean } {
  if (ch >= 'A' && ch <= 'Z') return { key: ch.toLowerCase(), shift: true };
  if (SHIFTED[ch]) return { key: SHIFTED[ch], shift: true };
  return { key: ch, shift: false };
}
