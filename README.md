# Advent Calendar 2

Version 2 of the advent calendar: doors start blank, and on the setup page you
type a word straight into a doorway or drag a picture onto a door.
(Version 1 is at https://jpratchett.github.io/advent-calendar/.)

A children's advent calendar game: a Christmas tree with 24 doors. Click a door
to open it and see a word or picture behind it.

- `index.html` — start page
- `advent.html` — the game (all doors start closed; sound, full screen)
- `setup.html` — for grown-ups: door numbers, shapes, words or pictures,
  and **Save to file / Load from file** to move a setup between devices

Everything runs in the browser. Setups are stored only in the browser that made
them (nothing is uploaded anywhere).

## Play it / install it

https://jpratchett.github.io/advent-calendar-2/

On a tablet or PC, open the link in Chrome or Edge and choose **Install app**
(or **Add to Home screen** on Android). Once installed it works offline.
When files change, bump `VERSION` in `sw.js` so installed copies refresh.
