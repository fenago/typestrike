# TypeStrike

A free browser game that teaches touch typing. The keyboard is a dark country called Lumen: keys are cities, key pairs are roads, and practice lights them up.

The game lives in `game/`. The first version is kept in `web/` and `rust-game/` for reference and is no longer built.

## Run it

Needs Node 22 or newer.

```bash
cd game
npm install
npm run dev      # http://localhost:5199
npm test
npm run build    # output in game/dist
```

## How it works

- **Six worlds**, from F and J to punctuation, numbers and code. Lessons play as a path run, falling words, rhythm, a ghost race or a boss.
- **Players**: each person on a shared computer has a name and separate progress, with a "For grown-ups" table comparing everyone. Names stay in the browser.
- **Hands and eyes**: holding F and J opens every round, and short reminders during play bring fingers home and eyes up.
- **Speed that follows the player.** Each round aims at a words-per-minute target set from recent rounds. It rises after good rounds and eases off when accuracy drops. Players can pick a steady, brisk or blaze pace for more or less XP.
- **Practice where it is needed.** Every key pair is timed. Weak pairs come back in later words, and pairs dim when they have not been practised.
- **Rewards.** XP, streaks with freezes, quests, badges, chests with shown odds, creatures and lantern skins. Nothing is sold. League rivals are simulated and labelled as such; challenge links race real people.
- **Everything is stored in the browser** in IndexedDB. There is no server or account.

## Gemma 4 in the browser

Gemma is optional. The player chooses E2B (2.4 GB) or E4B (3.4 GB); it downloads once from Hugging Face, is kept in IndexedDB, and runs on the player's own GPU through LiteRT-LM. It needs WebGPU. Without it the game uses built-in coaching and prewritten text.

It coaches after a round, studies a player's habits (thinking mode), picks the next activity (tool calling), writes stories, trades letters, and turns photos and speech into levels. It runs only between rounds, never while someone is typing.

The `-gpu.litertlm` model files are required: the older `-web` files have no image or audio input.

## Content

Most lesson text, boss lines and creature notes were written ahead of time by a larger Gemma 4 model and are committed in `game/src/content/pack.json`. To write them again, set `GEMINI_API_KEY` and run `npm run content` in `game/`. The key is only used by that script and is never part of the site.

## License

MIT
