// Gemma 4 running in the player's browser. It never touches the keystroke loop: it works between
// rounds, and code checks everything it writes before the player sees it as a level.
import type { ContentPart, Conversation, Engine, ToolWithImplementation } from '@litert-lm/core';
import type { ModelChoice } from '../core/store.ts';
import { modelCache } from './cache.ts';

// The -gpu files include image and audio input. Pinned to one commit, so every player gets the same checked file.
export const MODELS: Record<ModelChoice, { name: string; bytes: number; sha256: string; url: string; blurb: string }> = {
  E2B: { name: 'Gemma 4 E2B', bytes: 2386877044, sha256: '3128b3d7ac7f261fce24d69fb25f1c6138be9abda54f54d6693c759564121396', url: 'https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/c6a1202a829ddd234650c1adaebfa7215c935c8b/gemma-4-E2B-it-gpu.litertlm', blurb: 'Quick replies. Right for most laptops.' },
  E4B: { name: 'Gemma 4 E4B', bytes: 3357796980, sha256: '06ae3ca30bb4d7f98b4a34444cf67d31ce822d71af91de7ad5b3f808d4508e2a', url: 'https://huggingface.co/litert-community/gemma-4-E4B-it-litert-lm/resolve/b36a48015f01c40eb6f973fc4dd3b7e67d1f734e/gemma-4-E4B-it-gpu.litertlm', blurb: 'Richer stories and sharper coaching. Best with 16 GB of memory or more.' },
};
export type Status = { state: 'off' | 'ready'; note?: string } | { state: 'loading'; loaded: number; total: number; source: 'network' | 'cache'; preparing: boolean } | { state: 'error'; note: string };

const PIP = `You are Pip, a small lantern spirit who coaches typing in the land of Lumen. Warm, dry humour, concrete. Suitable for a 9-year-old. Plain ASCII text only: no emoji, markdown, or lists. Never invent numbers; use only the ones given.`;

/** Turns model or photo text into something every keyboard can type. */
export function typeable(s: string): string {
  return s.normalize('NFKD').replace(/[‘’‛′]/g, "'").replace(/[“”″]/g, '"').replace(/[–—−]/g, '-').replace(/…/g, '...').replace(/[*_#`]{1,3}(?=\S)|(?<=\S)[*_`]{1,3}/g, '').replace(/[^\x20-\x7e\n]/g, '').replace(/\s+/g, ' ').trim();
}

class Companion {
  status: Status = { state: 'off' };
  private engine: Engine | null = null; private queue: Promise<unknown> = Promise.resolve();
  private abort: AbortController | null = null; private subs = new Set<() => void>();
  choice: ModelChoice = 'E2B'; busy = 0;
  onChange(f: () => void) { this.subs.add(f); return () => this.subs.delete(f); }
  private set(s: Status) { this.status = s; this.subs.forEach((f) => f()); }
  get ready() { return this.status.state === 'ready'; }
  get supported() { return 'gpu' in navigator; }
  async downloaded(): Promise<ModelChoice[]> { const urls = (await modelCache.list().catch(() => [])).map((m) => m.url); return (Object.keys(MODELS) as ModelChoice[]).filter((k) => urls.includes(MODELS[k].url)); }

  async load(choice: ModelChoice) {
    if (this.status.state === 'loading' || (this.ready && this.choice === choice)) return;
    if (!this.supported) { this.set({ state: 'error', note: 'This browser has no WebGPU, which Gemma needs. Try a current Chrome, Edge or Safari. The rest of the game works without it.' }); return; }
    await this.unload(); this.choice = choice; const m = MODELS[choice]; this.abort = new AbortController();
    this.set({ state: 'loading', loaded: 0, total: m.bytes, source: 'network', preparing: false });
    let saved = false;
    try {
      saved = (await this.downloaded()).includes(choice);
      if (!saved) { const est = await navigator.storage?.estimate?.(); if (est?.quota && est.quota - (est.usage ?? 0) < m.bytes * 1.05) throw new Error(`Not enough free space for ${m.name}. It needs ${(m.bytes / 1e9).toFixed(1)} GB.`); }
      const { Engine, Backend } = await import('@litert-lm/core'); let last = 0;
      this.engine = await Engine.create({
        model: { url: m.url, size: m.bytes, sha256: m.sha256, cacheKey: m.url }, modelCache, signal: this.abort.signal, maxNumTokens: 4096, visionBackend: Backend.GPU, audioBackend: Backend.GPU,
        onModelLoadProgress: (p) => { const now = performance.now(); const end = p.loadedBytes >= (p.totalBytes ?? m.bytes); if (now - last < 200 && !end) return; last = now; this.set({ state: 'loading', loaded: p.loadedBytes, total: p.totalBytes ?? m.bytes, source: p.source, preparing: end }); },
      });
      this.set({ state: 'ready' });
    } catch (e) {
      this.engine = null; if (this.abort.signal.aborted) this.set({ state: 'off' });
      else if (saved && /magic number|sha-?256|hash|corrupt/i.test(String(e))) { await modelCache.delete(m.url); this.set({ state: 'error', note: 'The saved copy of Gemma was damaged, so it was removed. Download it again to wake Pip.' }); }
      else { console.error('Gemma could not start', e); this.set({ state: 'error', note: e instanceof Error ? e.message.slice(0, 240) : 'Gemma could not start.' }); }
    }
  }
  cancelLoad() { this.abort?.abort(); }
  async unload() { const e = this.engine; this.engine = null; if (e) { await this.queue.catch(() => {}); await e.close(); } this.set({ state: 'off' }); }
  async forget(choice: ModelChoice) { if (this.choice === choice) await this.unload(); await modelCache.delete(MODELS[choice].url); this.set(this.status); }

  /** One request at a time: the GPU is shared with the game. */
  private run<T>(job: (e: Engine) => Promise<T>): Promise<T> {
    const p = this.queue.catch(() => {}).then(async () => { if (!this.engine) throw new Error('Pip is asleep.'); this.busy++; this.subs.forEach((f) => f()); try { return await job(this.engine); } finally { this.busy--; this.subs.forEach((f) => f()); } });
    this.queue = p; return p;
  }
  private static textOf = (m: { content?: unknown }) => (typeof m.content === 'string' ? m.content : Array.isArray(m.content) ? m.content.filter((c) => c.type === 'text').map((c) => c.text).join('') : '');

  private once(system: string, content: string | ContentPart[], o: { max?: number; think?: number; tools?: ToolWithImplementation[]; heat?: number } = {}): Promise<string> {
    return this.run(async (e) => {
      const { SamplerType } = await import('@litert-lm/core');
      const c = await e.createConversation({ preface: { messages: [{ role: 'system', content: system }] }, tools: o.tools, sessionConfig: { maxOutputTokens: (o.max ?? 200) + (o.think ?? 0), samplerParams: { type: SamplerType.TOP_P, temperature: o.heat ?? 0.8, p: 0.95, k: 64 } }, thinkingConfig: { enableThinking: !!o.think, thinkingTokenBudget: o.think ?? 0 } } as never);
      try { return Companion.textOf(await c.sendMessage({ role: 'user', content } as never)).trim(); } finally { await c.close(); }
    });
  }

  coach = async (facts: string) => typeable(await this.once(`${PIP}\nReply with one or two short sentences, under 200 characters. Mention one specific thing from the facts and one physical suggestion. No greeting.`, facts, { max: 90 })).slice(0, 280);
  /** Thinking mode: a slower, deeper read of the player's whole history. */
  study = async (facts: string) => typeable(await this.once(`${PIP}\nStudy the typing data carefully. Then write to the player: what pattern explains most of their slow or missed keys, why it happens physically, and one drill for this week. 4 to 6 sentences.`, facts, { max: 320, think: 700, heat: 0.6 }));
  story = async (topic: string) => {
    const out = await this.once(`${PIP}\nYou write short adventures for typing practice. One sentence per line, 5 lines, no titles, simple punctuation. A clear beginning, a problem, and a funny ending.`, `Write an adventure about: ${topic || 'a surprise in the lantern market'}`, { max: 300 });
    return out.split('\n').map((l) => typeable(l.replace(/^\s*[\d.)-]+\s*/, ''))).filter(Boolean);
  };
  photo = async (image: Blob) => typeable(await this.once('You read photos for a typing game. If the photo contains readable text, copy that text exactly, up to 80 words. If it does not, describe the scene in three vivid plain sentences. Output only the text.', [{ type: 'image', data: image }, { type: 'text', text: 'Turn this photo into typing practice.' }], { max: 260, heat: 0.3 }));
  voice = async (wav: Blob) => typeable(await this.once('You transcribe speech. Output only the words spoken, with normal punctuation.', [{ type: 'audio', data: wav }, { type: 'text', text: 'Transcribe this recording.' }], { max: 260, heat: 0.1 }));
  /** Tool calling: Gemma chooses, the game's own functions decide what is allowed. */
  master = async (facts: string, wish: string, tools: ToolWithImplementation[]) => typeable(await this.once(`${PIP}\nYou are also the game master. Look at the facts and the player's wish, call exactly one tool to set up the best next activity, then explain your choice in one short sentence.`, `${facts}\nThe player says: ${wish || 'Surprise me.'}`, { max: 200, tools, heat: 0.5 }));

  async chat(persona: string, level: string): Promise<{ say: (text: string) => Promise<string>; close: () => void }> {
    const system = `You are ${persona}, in the lantern land of Lumen. You are chatting by letter with a player who is practising typing. Reply in one or two short sentences, then ask one easy, specific question that makes them want to write a full sentence back. Suitable for a 9-year-old. ${level} Plain ASCII, no emoji, no markdown. Never ask for personal details such as full name, address, school, phone or passwords.`;
    const c: Conversation = await this.run((e) => e.createConversation({ preface: { messages: [{ role: 'system', content: system }] }, sessionConfig: { maxOutputTokens: 110 }, thinkingConfig: { enableThinking: false } } as never));
    return { say: async (t) => typeable(await this.run(async () => Companion.textOf(await c.sendMessage(t)))), close: () => { void this.run(async () => { await c.close(); }).catch(() => {}); } };
  }
}
export const companion = new Companion();

/** Records the microphone and returns 16 kHz mono WAV, the format Gemma hears best. */
export async function record(maxSeconds = 25): Promise<{ stop: () => Promise<Blob> }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const rec = new MediaRecorder(stream); const parts: Blob[] = [];
  rec.ondataavailable = (e) => parts.push(e.data); const ended = new Promise<void>((r) => { rec.onstop = () => r(); }); rec.start();
  const timer = setTimeout(() => rec.state === 'recording' && rec.stop(), maxSeconds * 1000);
  return { stop: async () => { clearTimeout(timer); if (rec.state === 'recording') rec.stop(); await ended; stream.getTracks().forEach((t) => t.stop()); return toWav(new Blob(parts)); } };
}
async function toWav(b: Blob): Promise<Blob> {
  const ctx = new AudioContext(); const src = await ctx.decodeAudioData(await b.arrayBuffer()); await ctx.close();
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(src.duration * 16000)), 16000); const n = off.createBufferSource(); n.buffer = src; n.connect(off.destination); n.start();
  const pcm = (await off.startRendering()).getChannelData(0); const v = new DataView(new ArrayBuffer(44 + pcm.length * 2)); const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  pcm.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true)); return new Blob([v], { type: 'audio/wav' });
}
/** Any picture the browser can open becomes a modest JPEG. */
export async function toJpeg(file: Blob, max = 1024): Promise<Blob> {
  const bmp = await createImageBitmap(file); const k = Math.min(1, max / Math.max(bmp.width, bmp.height)); const c = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k)); c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height); return c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
}
