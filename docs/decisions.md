# Decisions made while building

Spoiler-free. Each line is a choice made without asking, and what it costs if it was wrong. Entries are given by number.

## The page

| Decision | If it's wrong |
|---|---|
| Pasting a progress link into an open tab works too | A few extra lines of code |
| The chapter control runs to Chapter 5, although nothing new opens there | Nothing |
| An entry turns grey once its last chapter is over, or, where no guide says exactly when it goes, once the chapter it opened in is over. It still works | A few grey ones may still be there |
| A failed save is kept and tried again, so two tabs can't wipe each other's ticks | Nothing |
| The progress link leaves the address bar only once it is saved | With storage blocked, an untick can come back on reload |
| "Opens by Chapter 3" marks a careful guess, because no guide states the chapter | A few entries may open earlier than you look |
| "Unconfirmed" covers guides that disagree and facts that rest on one guide | Nothing |
| A character shows only when it has to be Jason, Lucia or both | Someone may wonder whether either works |
| "Check Stuck?" is said once at the top, and on parts where something can be lost for good (also 3, 5, 37, 38, 55 and 56) | Someone who skips the top line may turn up without an item |
| One Stuck?, Done it? or Spoiler button opens every part of that entry you have reached | Being stuck on part 1 also shows the steps for later parts |
| Opening someone else's progress link adds their ticks and skips, with no undo for the lot | You untick them by hand |
| The tags that say how much there is to do are estimates, as most guides give no times. Up to about 15 minutes in one go is a Short job, even if the game calls it a mission | A few feel longer or shorter |
| The tags are off at first, and leaving out a type only works while they show | One more tap |
| Which types to list and whether tags show stay on one device. A progress link does not carry them | You set them again |
| A skipped entry stays as one line in its place, and its tick is kept but not counted | The list stays a little longer |

## The map

| Decision | If it's wrong |
|---|---|
| The map is Open GTA 6 Map's night map, a fan redraw traced from Rockstar's printed map and shared under CC BY 4.0. Rockstar's own picture is not licensed for this, so it is not here | Rockstar could still object to a traced map, and the pictures in `site/map` would have to go |
| Night rather than day, because the dots stand out on it and country roads show | Change the pictures and the sea colour in `style.css` |
| The map holds its own copy of the pictures, about 10 MB, and loads only the ones in sight | They don't follow later fixes to that map |
| **Map** on an entry shows only that entry | You open the whole map to see what is near it |
| Positions come from open fan data (gtadb.org, and GTAVIMap through gta6help.com), and 70 of the 120 parts were looked up twice. Nobody has checked them in the game | A named place may be about 60 m off, and a few are further out |
| A circle takes the dot's place where the words are kept vague on purpose, or where the position is only a rough one. Where the words are vague, its middle is not the spot | You search a slightly bigger area |
| Zoomed out, dots are small and hold no number, so that the map shows | One zoom before you see which is which |
| 1.2 can happen anywhere and 52.2 has no fixed place, so neither has a dot. 26 has none because its place alone gave it away | You find 26 from Stuck? |
| 11.2 is a wide circle round the town, because no open source has the exact spot. The game marks it anyway | Nothing |
| The 19 places of 4.1 all have a dot | The city looks busier until 4.1 is ticked |
| 34.1, 36.1, 49.1 and 56.1 were reworded, because their words did not match where they are | Nothing |
| The page doesn't link to the sites its positions come from, because they show spoilers | Someone has to search for them |

## The game clock

| Decision | If it's wrong |
|---|---|
| A game minute takes 6 real seconds. Four guide sites agree, but only one says it timed it, and only roughly | Countdowns drift. One number in `site/lib/hours.js` fixes it |
| "At night", "In daylight", "In the morning" and "Afternoon or evening" count as 9pm to 5am, 7am to 7pm, 6am to noon and noon to 9pm. That is a rough reading of the words, so those entries only say "probably" and "roughly" | You turn up a little early or late |
| Countdowns are in real minutes, not game ones | Someone reads them as game minutes. The box to set the clock says so |
| Time left is rounded down, and time to wait is rounded up | You arrive a minute early |
| "After 9pm" has no known end, so after midnight it says "May still be open" | You check for yourself |
| The clock stops after three hours of running. Pauses don't count | You set it again |
| The clock is saved apart from the ticks, on one device. A progress link does not carry it | You set it again on the other device |
| 56 says its hours are in Stuck? and has no countdown | You open Stuck? to plan it |

## The clues

| Decision | If it's wrong |
|---|---|
| **Done it?** is a small spoiler: who it's for or what you do, names included. A player found the first clues, which gave nothing away, too vague to use | Pressing it tells you more than some people want. The hint above the list says so |
| It never says how things go: no twist, ending, death, betrayal, choice or reward. For a sight, it names what you first see | Someone is spoiled by one press |
| Every part has one, of 60 characters at most, and packing refuses a part without | A thin entry gets a plain line |
| Each was checked by a helper who hadn't written it, and matched to its entry out of all 120 parts by another who saw only the line | Someone who played it may still not recognise it |

## The list

| Decision | If it's wrong |
|---|---|
| Five other things that can be lost for good were first left out, because they are not clearly side missions or encounters. They are now included as 64 to 68 | Nothing |
| Stuck? holds only a needed action, an item or an exact spot. That still covers 65 of 68 entries | The button stands out less |
| Where a landmark gives the event away, the page shows the street or area and Stuck? has the landmark | Some spots take longer to find |
| Time windows stay visible. 48.3, 52.1 and 57.2 say "At night" and 56 says "At certain hours, listed in Stuck?" | Those entries are easier to guess |
| Conditions use one set of neutral phrases | Lines get a little longer |
| 29.1 has one condition in Stuck? only, because it gave too much away | You may have to come back |
| Where guides give two places, both are shown | Nothing |
| A spoiler says what the thing is, not how it ends | Less detail for anyone who wanted the ending |
| 58.2 has a visible warning, because doing it early in Chapter 3 has blocked the story for some players | Nothing |
| The page doesn't mention one site's claim that walking away can stop an encounter appearing | Someone might lose an encounter |
| 26 says where, who and what to bring in Stuck? only, because every milder wording was still guessed | You open Stuck? to find it |
| 28's parts run in the order they must be done | Nothing |
| 39 is unconfirmed, because it rests on one guide | Nothing |
| The second fact check covered the entries that can be lost for good and those with a disputed place, not the whole list. 34 was marked as one that can be lost later on, so it missed that check | A place or time may be off, most likely on an entry marked Unconfirmed |
| Guessing tests stopped once no strong giveaway was left | A sharp reader may guess the kind of thing for about 15 entries |

## The tools and the build

| Decision | If it's wrong |
|---|---|
| The leak check ignores punctuation at the ends of a title, and apostrophe styles | A few false alarms |
| The leak check runs even before there is a list | Nothing |
| No separate worktree, because the repository was made for this | Nothing |
| Commits credit the model that wrote them | Nothing |
| Helpers read web pages in the background, never in a browser you can see | Nothing |
| Plain copies of the list were deleted after the last fixes, not before | Nothing |

## Small issues left alone

- A damaged hidden file isn't named in the error. Git shows which file changed.
- A hand-broken `entries.json` can be quoted in an error. It holds visible facts only.
- An `entries.json` that is valid but not a list leaves the page on "Loading the list…". Packing can't write one.
- The leak check can miss a title written with HTML entities or code escapes.
- Packing refuses a new last part whose description matches an earlier part of the same entry. Reword it.
- Packing can miss a swap of two reworded parts or two entry numbers. The README says never to do that.
- `package.json` allows newer minor versions of the two development tools. The lockfile pins them.
- Three-digit numbers may wrap in some fonts. The list stops at 68.
- At 200% text on a small phone, the header word breaks and the text column is narrow.
- "Try again" takes keyboard focus before Spoiler, although it is drawn below it.
- The Stuck? text has no heading when both buttons are open.
- A request that never answers stays on "Loading…". Closing and opening the button asks again.
- Closed buttons don't change when pressed.
- A screen reader stays silent when the same message comes twice.
- A part with nothing but "Unconfirmed" would not say "Any time" first. There is none today.
- Tidiness only: a repeated margin rule in `style.css`, a pattern rebuilt on each call in `progress.js`, and two awkward names in the tests.
- No tests for a missing title, for a part marked stuck without steps, or for pasting a link while the list is loading. The test for ignored links could pass too early.
