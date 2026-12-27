// Builds the letter-limited word list shipped with the game from an MIT-licensed frequency list.
import { readFileSync, writeFileSync } from 'node:fs';
const raw = readFileSync('node_modules/most-common-words-by-language/build/resources/english.txt', 'utf8').split(/\s+/);
const dict = new Set(readFileSync('/usr/share/dict/words', 'utf8').split('\n').filter((w) => /^[a-z]+$/.test(w)));
const shortOk = new Set('a i as at an am be by do go he hi if in is it me my no of oh on or so to up us we ad'.split(' '));
const block = /sex|porn|fuck|shit|nude|naked|bitch|cunt|dick|cock|tit|slut|rape|gay|lesbian|escort|viagra|casino|kill|drug|nazi|penis|vagina|anal|orgasm|erotic|suicid|xxx|breast|bondage|adult|gambl|murder|cialis|fetish|hell$|dead$|death|weapon|bomb|negro|jew|incest|virgin|whore|babe|thong|bra$|panties|condom|abortion/;
const drop = new Set('ass deaf blind jake dale jade dee dana hans karl gale fatal rat rats fat ugly stupid dumb idiot hate blood war gun guns beer wine drunk smoke las aka des lee dell jeff les los san van von der den mae ave est inc ltd aug sept nov dec feb jan apr mar jul jun oct mon tue wed thu fri usa sas ala que sur lat pac rom ram ste dis dem sen rep eng tex nat soc mag cum pee poo ho hoe nip damn crap slave sexy wee ann ben dan jim joe ken kim lou max ray ron sam ted tim tom bob bill jack john mary mike paul steve david james ed al ian lisa sara ali'.split(' '));
const inflect = (w: string) => dict.has(w) || dict.has(w.replace(/s$/, '')) || dict.has(w.replace(/es$/, '')) || dict.has(w.replace(/ed$/, '')) || dict.has(w.replace(/d$/, '')) || dict.has(w.replace(/ing$/, '')) || dict.has(w.replace(/ing$/, 'e')) || dict.has(w.replace(/ies$/, 'y'));
const seen = new Set<string>();
const words = raw.map((w) => w.toLowerCase()).filter((w) => {
  if (seen.has(w) || !/^[a-z]+$/.test(w) || w.length > 11 || block.test(w) || drop.has(w)) return false;
  if (w.length < 3 ? !shortOk.has(w) : !inflect(w)) return false;
  if (w.length >= 3 && !/[aeiouy]/.test(w)) return false;
  seen.add(w); return true;
});
writeFileSync('src/content/words.json', JSON.stringify(words));
const count = (s: string) => words.filter((w) => [...w].every((c) => s.includes(c)));
console.log(words.length, 'words'); for (const s of ['fjdkals', 'fjdkalse', 'fjdkalsegh', 'fjdkalseghi']) console.log(s, count(s).length, count(s).slice(0, 60).join(' '));
