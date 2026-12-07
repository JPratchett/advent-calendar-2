# Advent Calendar game — short design (2026-12-02)

**What:** a children's advent calendar game made of plain HTML files, opened by
double-clicking (no server, nothing to install).

**Pages**
- `index.html` — main page with big links to the game and the setup page.
- `advent.html` — the game: a drawn Christmas tree with all 24 doors on it (seven
  rows: 1, 2, 3, 3, 4, 5, 6). Click a door → it swings open showing a word or picture.
  Click again → it closes. Any door can be opened at any time (no date lock).
  Every visit to the game starts with all doors closed; "Close all doors" also resets them. Hover/tap an opened
  door → the revealed item grows ~1.6× out of the doorway.
- `setup.html` — the same tree; click a door to edit it: its number (duplicate
  warning), Word or Picture, the word text or an uploaded picture. Shuffle
  numbers, Reset to defaults, link to the game. Changes save automatically.

**Added 2026-12-02 (round 2)**
- Double doors that swing apart (never cover a neighbour); pop-out only on a
  fresh hover after opening (mouse) or a second tap (touch).
- Door shapes: square, circle, triangle, arch — chosen per door in setup,
  mixed by default. Words/pictures sit in the part of the shape they fit in.
- Game page: Full screen button, Sound on/off; opening plays a synthesised
  bell arpeggio + sleigh-bell shimmer (Web Audio, no sound files).

**Added 2026-12-02 (round 3)**
- Setup page: Save to file / Load from file (JSON with words, pictures,
  numbers and shapes); bad files are refused with a message.
- Opening sound is generated fresh each time (key, notes, pattern, speed, tone,
  jingle all random, always on a happy pentatonic scale).
- Door colours: red, gold, blue, purple, silver — never green (clashes with tree).

**Version 2 (2026-12-07, separate site advent-calendar-2)**
- Doors start blank (shapes and numbers as before).
- Setup: click a door and type the word straight into the doorway (shrinks to
  fit while typing, best layout on Enter/leaving); drag a picture onto a door
  (or onto the side-panel picture box) to use it.
- Own storage names (adventCalendar2.*) and offline cache, so it can't clash
  with version 1 on the same github.io address.

**Rules**
- Pictures are shrunk to ~400 px on upload so all 24 fit in browser storage, and
  shown scaled to fit the door with no cropping (`object-fit: contain`).
- Words shrink until the whole word fits; words wrap only at spaces, never cut.
- Data lives in this browser's localStorage only (user's call, for now).
- Defaults: 24 Christmas words and shuffled numbers so it works straight away.

**Approaches considered:** separate pages (chosen — children don't stumble into
setup); one page with hidden setup (too easy to wander into); a server (more
than needed while data stays in one browser).
