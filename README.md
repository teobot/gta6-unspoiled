# Unspoiled

A spoiler-free checklist for GTA 6. It says where to go and when, and only tells you what's there if you click.

**Open it: https://teobot.github.io/gta6-unspoiled/**

Unofficial fan page. Not affiliated with Rockstar Games or Take-Two Interactive.

## Run it yourself

You need Node 24 or newer.

```powershell
npm install
npm start
```

Then open http://localhost:4173. Press Ctrl+C in the terminal to stop.

Opening `index.html` by double-clicking won't show the list.

## Skipping entries

**Skip** shrinks an entry to one grey line and takes it out of your total. **Undo** brings it back, tick and all.

To see what might not be worth the trip, tick **Show how much there is to do**. Each entry then says Just watch, Quick moment, Short job or Full mission, and you can leave out a whole type. It is off at first because even that is a small hint.

## The map

**Map** on an entry shows only that entry, and **Open the map** shows every entry on your list. Dots hold only the entry's number, and a circle means somewhere inside it. Grey ones are ticked, skipped or may be gone.

The pictures in `site/map` are the night map of [Open GTA 6 Map](https://github.com/fbritoferreira/gta6) by fbritoferreira and contributors, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It is a fan redraw of the game's map, not Rockstar's own picture. `all.webp` is cropped and made smaller, and the squares in `1`, `2` and `3` are only renamed. The road labels sit where that map has its road signs. That project **shows spoilers**.

The positions, rounded and simplified, come from these fan sites, **which show spoilers** too: [gtadb.org](https://github.com/rolux/gtadb.org) and all contributors, and from GTAVIMap through gta6help.com, both under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Your ticks

Ticks and skips belong to the address you use, so stick to one.

When you run it yourself, a phone on the same network can use the computer's network address. `npm start` shows it, and it looks like `http://192.168.1.20:4173`.

**Copy my progress** makes a link that adds your ticks and skips wherever you open it. The link starts with the address you copied it from. When the address changes, put the `#p=…` part after the new one, like this: `http://192.168.1.20:4173/#p=…`

## The game clock

Some entries are only there at certain hours. Press **Set game clock** and type the time the game shows. The clock then runs at the game's speed, and each of those entries says whether it's open now or how many real minutes are left until it opens.

The page can't see the game. When you pause it or open its map, press **Pause** here too. After a sleep, press **Change** and tap the time you woke up. The clock stops after three hours, because by then it's too far out to trust.

It counts 6 real seconds to a game minute. Guides agree on that, but only one says it timed it. If yours runs faster or slower, the number is `SECONDS_PER_MINUTE` in `site/lib/hours.js`.

## Have I done this one?

**Done it?** gives a small spoiler: who it's for or what you do, but never how it goes. Every entry has one, so you can tell whether you've played it without pressing **Spoiler**.

## Staying unspoiled

Never open `site/data/h`, `research` or an unpacked draft. To change the list, ask someone else, or an agent, to edit it and to report by entry number only.

## Changing the list

These steps are for whoever edits the list. The draft is full of spoilers.

1. Unpack the list into a new file outside the project:

   ```powershell
   node tools/draft.mjs unpack ../unspoiled-draft.json
   ```

2. Edit that file. Add new parts at the end of their entry, and give a new entry the next free number. Never renumber entries or reorder parts: that moves saved ticks, and packing catches only some cases. `size` says how much there is to do: `watch`, `moment`, `job` or `mission`. `spots` puts a part on the map: `x` and `y` on the grid in `site/lib/map.js`, and `around` for a circle's radius, or 0 for a dot. Leave it empty if there is no fixed place. `hours` says when it is there: `{ "from": 1260, "to": 240, "toFinish": false }` in minutes after midnight, where one end may be `null`, or `{ "period": "night", "toFinish": false }` with a period from `site/lib/hours.js`. `toFinish` means you can start at any time and the hours are for finishing. `clue` is the text behind **Done it?**: one line of at most 60 characters, which may use the names in its own entry.

3. Pack it, then run the three checks. The page tests need Google Chrome.

   ```powershell
   node tools/draft.mjs pack ../unspoiled-draft.json
   npm test
   npm run test:page
   npm run check:leaks
   ```

4. Delete the draft:

   ```powershell
   Remove-Item ../unspoiled-draft.json
   ```

## Putting it online

Every push to `main` puts the `site` folder online through GitHub Pages (`.github/workflows/publish.yml`). Nothing else in the repository goes on the page.
