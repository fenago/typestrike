// Every character is drawn in code as SVG, so it stays sharp and weighs almost nothing.
export interface Palette { sky: [string, string, string]; hills: [string, string, string]; lamp: string; glow: string; star: number; paper: string; ink: string; soft: string; dim: string }
// The land brightens from deep night to dawn as the worlds go by.
export const PALETTES: Record<number, Palette> = {
  1: { sky: ['#0d1b1e', '#17343a', '#3d5a4c'], hills: ['#1d3d40', '#142c30', '#0b1a1d'], lamp: '#ffc857', glow: '#ff9f45', star: 1, paper: '#12262a', ink: '#f6efdd', soft: '#a9bdb4', dim: '#050b0d' },
  2: { sky: ['#14211a', '#28442f', '#7a7a3f'], hills: ['#2f5138', '#1f3a29', '#122318'], lamp: '#ffd36b', glow: '#f2a03d', star: 0.8, paper: '#1a2f22', ink: '#f7f0da', soft: '#b3c2a4', dim: '#080f0a' },
  3: { sky: ['#101f33', '#234766', '#6f97a3'], hills: ['#2d5875', '#1c3d57', '#0f2438'], lamp: '#ffe08a', glow: '#ffb35c', star: 0.7, paper: '#162d44', ink: '#f3f1e4', soft: '#a9c0cd', dim: '#070f1a' },
  4: { sky: ['#2a1a2e', '#6b3a4f', '#e08a5b'], hills: ['#6a3a50', '#47273d', '#271629'], lamp: '#ffd98a', glow: '#ff8f5c', star: 0.5, paper: '#381f36', ink: '#fbeede', soft: '#d3b1ad', dim: '#120a14' },
  5: { sky: ['#15181a', '#33403d', '#77806a'], hills: ['#3d4c48', '#29342f', '#161c1b'], lamp: '#fff0a3', glow: '#f7d154', star: 0.1, paper: '#232b2a', ink: '#f4f3e6', soft: '#b1bbb2', dim: '#060808' },
  6: { sky: ['#5f8fa8', '#f0b98d', '#ffe9c4'], hills: ['#b98a74', '#8a6a68', '#54495a'], lamp: '#fff3c9', glow: '#ff9e6b', star: 0, paper: '#453b4c', ink: '#fff6e6', soft: '#dcc7bf', dim: '#1b1622' },
};
export const SKINS: Record<string, { name: string; cost: number; pip: string; lamp?: string }> = {
  dusk: { name: 'Lantern gold', cost: 0, pip: '#ffc857' }, moss: { name: 'Moss glow', cost: 60, pip: '#b8d96c', lamp: '#d4ef8b' },
  coral: { name: 'Coral reef', cost: 120, pip: '#ff8c78', lamp: '#ffb3a1' }, frost: { name: 'First frost', cost: 200, pip: '#a8e0ea', lamp: '#cff3f7' },
  plum: { name: 'Night plum', cost: 300, pip: '#d79be0', lamp: '#efc4f3' }, comet: { name: 'Comet', cost: 500, pip: '#fff7df', lamp: '#fffdf2' },
};

export type Mood = 'calm' | 'happy' | 'worried' | 'proud' | 'asleep';
let uid = 0;
export function pipSvg(mood: Mood = 'calm', color = '#ffc857', size = 160): string {
  const id = `pip${uid++}`;
  const eye = { calm: '<circle cx="66" cy="84" r="5.5"/><circle cx="94" cy="84" r="5.5"/>', happy: '<path d="M58 86q8-11 16 0M86 86q8-11 16 0" fill="none" stroke-width="5" stroke-linecap="round"/>', worried: '<circle cx="66" cy="87" r="6.5"/><circle cx="94" cy="87" r="6.5"/><path d="M56 74l14-5M104 74l-14-5" fill="none" stroke-width="4" stroke-linecap="round"/>', proud: '<path d="M58 84h16M86 84h16" fill="none" stroke-width="5" stroke-linecap="round"/>', asleep: '<path d="M58 84q8 7 16 0M86 84q8 7 16 0" fill="none" stroke-width="4" stroke-linecap="round"/>' }[mood];
  const mouth = { calm: 'M72 100q8 6 16 0', happy: 'M68 98q12 16 24 0z', worried: 'M72 104q8-7 16 0', proud: 'M70 98q12 11 22-2', asleep: 'M76 101h8' }[mood];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="${size}" height="${size}" aria-hidden="true">
<defs><radialGradient id="${id}" cx=".5" cy=".55" r=".6"><stop offset="0" stop-color="#fffbe9"/><stop offset=".55" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity=".82"/></radialGradient></defs>
<path d="M80 12q0-9 9-9t9 9" fill="none" stroke="#3a2c2a" stroke-width="5" stroke-linecap="round"/><path d="M80 12v14" stroke="#3a2c2a" stroke-width="5"/>
<path d="M54 36q26-20 52 0l6 10H48z" fill="#4a3532"/><path d="M46 46h68q14 40-6 80H52q-20-40-6-80z" fill="url(#${id})"/>
<path d="M62 46q-9 40 3 80M98 46q9 40-3 80" fill="none" stroke="#4a3532" stroke-opacity=".28" stroke-width="3"/><path d="M50 126h60l-7 12H57z" fill="#4a3532"/>
<path d="M44 84q-15 2-20 15M116 84q15 2 20 15" fill="none" stroke="#4a3532" stroke-width="5" stroke-linecap="round"/><path d="M68 138v11M92 138v11" stroke="#4a3532" stroke-width="5" stroke-linecap="round"/>
<ellipse cx="57" cy="96" rx="6" ry="4" fill="#ff7a59" opacity=".45"/><ellipse cx="103" cy="96" rx="6" ry="4" fill="#ff7a59" opacity=".45"/>
<g fill="#2b1d1c" stroke="#2b1d1c">${eye}<path d="${mouth}" ${mood === 'happy' ? '' : 'fill="none"'} stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
}

const BODY: Record<string, (a: string, b: string, c: string) => string> = {
  moth: (a, b, c) => `<path d="M60 58Q20 14 12 50q-4 26 44 22zM60 58q40-44 48-8 4 26-44 22z" fill="${a}"/><path d="M58 70q-34 8-28 28 16 10 30-20zM62 70q34 8 28 28-16 10-30-20z" fill="${b}"/><circle cx="32" cy="50" r="7" fill="${c}"/><circle cx="88" cy="50" r="7" fill="${c}"/><ellipse cx="60" cy="68" rx="9" ry="24" fill="#3a2c2a"/><path d="M56 46q-6-14-16-16M64 46q6-14 16-16" stroke="#3a2c2a" stroke-width="3" fill="none"/><circle cx="57" cy="54" r="2.4" fill="#fff"/><circle cx="63" cy="54" r="2.4" fill="#fff"/>`,
  fish: (a, b, c) => `<path d="M84 60q24-24 28-18-6 18 0 36-4 6-28-18z" fill="${b}"/><path d="M10 62q30-40 78-2-46 42-78 2z" fill="${a}"/><path d="M42 40q10-20 26-10l-4 14zM46 82q10 16 22 6l-6-12z" fill="${b}"/><path d="M52 48q8 14 0 28M66 50q7 11 0 22" stroke="${c}" stroke-width="4" fill="none"/><circle cx="30" cy="58" r="6" fill="#fff"/><circle cx="29" cy="58" r="3" fill="#2b1d1c"/>`,
  owl: (a, b, c) => `<path d="M28 40l6-22 16 12h20l16-12 6 22q8 60-32 66-40-6-32-66z" fill="${a}"/><path d="M42 66q18-10 36 0 4 32-18 36-22-4-18-36z" fill="${b}"/><circle cx="46" cy="50" r="13" fill="${c}"/><circle cx="74" cy="50" r="13" fill="${c}"/><circle cx="47" cy="51" r="5" fill="#2b1d1c"/><circle cx="73" cy="51" r="5" fill="#2b1d1c"/><path d="M56 60h8l-4 8z" fill="#e8893b"/>`,
  fox: (a, b, c) => `<path d="M80 84q34-6 30-40 14 40-22 62z" fill="${b}"/><path d="M26 44l2-28 20 18h16l20-18 2 28q0 26-30 40-30-14-30-40z" fill="${a}"/><path d="M36 82q20-10 40 0l6 26H30z" fill="${a}"/><path d="M56 84q-20-10-26-28 16 2 26 16 10-14 26-16-6 18-26 28z" fill="${c}"/><circle cx="43" cy="54" r="4" fill="#2b1d1c"/><circle cx="69" cy="54" r="4" fill="#2b1d1c"/><circle cx="56" cy="78" r="4" fill="#2b1d1c"/>`,
  snail: (a, b, c) => `<path d="M10 98q0-12 14-12h20q-8-34 24-38 36 2 34 40l10 10z" fill="${b}"/><circle cx="68" cy="62" r="32" fill="${a}"/><path d="M68 62m0-20a20 20 0 1 1-20 20 14 14 0 0 1 28 0 8 8 0 0 1-15 2" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/><path d="M20 88l-6-26M28 86l2-26" stroke="${b}" stroke-width="5" stroke-linecap="round"/><circle cx="14" cy="60" r="5" fill="#fff"/><circle cx="30" cy="58" r="5" fill="#fff"/><circle cx="13" cy="60" r="2.4" fill="#2b1d1c"/><circle cx="29" cy="58" r="2.4" fill="#2b1d1c"/>`,
  whale: (a, b, c) => `<path d="M94 58q4-24 20-26-2 16-10 24 10 4 12 16-18 0-22-14z" fill="${b}"/><path d="M8 64q2-34 44-34 40 2 50 32-10 38-54 38Q8 98 8 64z" fill="${a}"/><path d="M10 74q36 14 74 6-12 20-38 20-30-2-36-26z" fill="${c}"/><path d="M46 26q-2-12-12-12M46 26q2-14 14-12" stroke="${c}" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="30" cy="60" r="4" fill="#2b1d1c"/>`,
};
export function creatureSvg(body: string, hue: number, size = 96): string {
  const f = BODY[body] ?? BODY.moth;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true">${f(`hsl(${hue} 58% 62%)`, `hsl(${(hue + 24) % 360} 48% 46%)`, `hsl(${(hue + 40) % 360} 85% 82%)`)}</svg>`;
}

/** Bosses share one silhouette language: big, soft, dimmed shapes with one tell-tale feature. */
export function bossSvg(world: number, friendly = false, size = 340): string {
  const p = PALETTES[world]; const body = friendly ? p.glow : p.hills[0], edge = friendly ? p.lamp : p.dim;
  const top = [
    '<path d="M110 84Q100 20 140 34q30-40 56 2 40-10 26 50z"/>',
    '<path d="M100 90Q60 40 96 30q20 30 38 30-6-50 26-52 24 4 14 52 30-6 44-34 30 16-14 66z"/>',
    '<path d="M70 110Q100 20 170 40q50-34 66 30-26-14-40 10 40 0 44 40z"/>',
    '<path d="M100 90l0-46 24 18 10-40 26 34 26-34 10 40 24-18v46z"/>',
    '<path d="M84 100Q50 60 100 56 100 10 150 30q46-30 66 20 50 0 22 50z"/>',
    '<path d="M92 88V24h100l36 36v40z"/><path d="M192 24v36h36z" fill-opacity=".5"/>',
  ][world - 1];
  const eyes = friendly ? '<path d="M116 150q14-18 28 0M176 150q14-18 28 0" fill="none" stroke="#2b1d1c" stroke-width="7" stroke-linecap="round"/><path d="M136 186q24 26 48 0z" fill="#2b1d1c"/>'
    : `<ellipse cx="130" cy="150" rx="17" ry="20" fill="${p.lamp}"/><ellipse cx="190" cy="150" rx="17" ry="20" fill="${p.lamp}"/><ellipse cx="126" cy="154" rx="7" ry="10" fill="#17100f"/><ellipse cx="186" cy="154" rx="7" ry="10" fill="#17100f"/><path d="M108 126l38 10M212 126l-38 10" stroke="${edge}" stroke-width="9" stroke-linecap="round"/><path d="M134 200q26-16 52 0" fill="none" stroke="${edge}" stroke-width="8" stroke-linecap="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" width="${size}" height="${size}" aria-hidden="true"><g fill="${body}" stroke="${edge}" stroke-width="6" stroke-linejoin="round">${top}<path d="M62 178q0-104 98-104t98 104q14 60 26 112-24-14-40 4-20-20-42 0-20-18-42 0-20-18-42 0-20-20-42-2-14-18-40-4 12-54 26-110z"/><path d="M66 196q-40 8-44 48 24-6 40-24zM254 196q40 8 44 48-24-6-40-24z"/></g>${eyes}</svg>`;
}
export const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
