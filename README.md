# Christmas Up

A Christmas party climber for up to 4 phones. Race up a magical tower of floating presents, gingerbread
houses, toys, candy canes, ice, sleighs, cocoa clouds and giant baubles to the golden star, under an aurora sky.

Everything (models, textures, sky, music) is procedural; there are no asset files.

## Levels
1. Gingerbread Village · 2. Toymaker's Workshop (bouncy drums, toy trains, spinning tops) · 3. Candy Cane Forest ·
4. Frostglass Falls (slippery ice, bobbing floes) · 5. Reindeer Skyway (flying sleighs, chairlifts, swinging bells) ·
6. Cocoa Cloud Bakery · 7. Ornament Nebula (spinning wreaths) · 8. Starlight Summit (a giant fir, spiral to the star)

## Minigames
- **The Great Climb**: all 8 levels, first to the star wins.
- **Short Climb**: everyone starts on the ground; first to reach the top checkpoint of a chosen level wins.
- Checkpoints on/off (off = fall and you lose your progress).

## Play: host + phones
Like the Santa Claude quiz, the game has two modes and needs no game server (it is plain static hosting):

- **Host on the big screen**: open the page on a TV or laptop, tap *Host on the big screen*, pick a **game password**.
  The screen shows a QR code (and the address) for https://5panners.github.io/christmas-up/ , the players who have
  joined, and the minigame settings. The host doesn't play: once started, it becomes a spectator view with a
  directed camera that cuts between chase, orbit, hero, head-to-head and whole-tower shots and jumps to highlights
  (a tumble, a new level, a finish), plus live cards for every climber: height, level, best height, speed, falls, metres to go.
- **Join on my phone**: scan the QR code, tap *Join on my phone*, type a name, pick a character and enter the same
  password (up to 4 players).
- **Practice solo** works on its own.

Networking is WebRTC via PeerJS: the host registers a peer id derived from the password, phones connect to it (a
reliable channel for events and an unordered one for the 20 Hz movement stream) and the host relays movement between
phones, keeps the authoritative finish order and the start clock.

## Run locally
```bash
npm start     # http://localhost:8115, just a static file server
```
Open it on one device as host. For other devices to join, they open the published page (the QR code), or pass
`?join=<url>` to the host page to make the QR point at another address.

Controls: phone thumbstick (left), drag to look (right), big Jump button, ⟲ back to checkpoint.
Desktop: WASD/arrows, Space (hold for higher), drag or double-click to lock the mouse, wheel zoom, R checkpoint, Esc menu.

## Dev
- `npm test`: checks every jump in the generated route is reachable with the jump physics.
- `?solo&lvl=N`: dev only, skip menus and start practice at level N's checkpoint (0-7); normal play always starts on the ground. `?q=low|medium|high|ultra` forces quality.
- In the browser console, `const { runBot } = await import('/src/bot.js'); runBot(__game)` drives the real
  player controller across all 170 jumps.
