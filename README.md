# Tinsel Tower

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

## Run
```bash
npm install   # once, installs ws
npm start     # http://localhost:8115
```
The server prints a `http://<your-ip>:8115` address. Phones on the same Wi-Fi open it, pick a character, and log in
with the same **room name and password** (the first person to use a room name sets its password; it is stored
only as a salted scrypt hash in memory). Game traffic goes phone-to-phone over WebRTC DataChannels; if a link
can't open, the server relays it. Practice solo works without the server.

Controls: phone thumbstick (left), drag to look (right), big Jump button, ⟲ back to checkpoint.
Desktop: WASD/arrows, Space (hold for higher), drag or double-click to lock the mouse, wheel zoom, R checkpoint, Esc menu.

## Dev
- `npm test`: checks every jump in the generated route is reachable with the jump physics.
- `?solo&lvl=N`: dev only, skip menus and start practice at level N's checkpoint (0-7); normal play always starts on the ground. `?q=low|medium|high|ultra` forces quality.
- In the browser console, `const { runBot } = await import('/src/bot.js'); runBot(__game)` drives the real
  player controller across all 170 jumps.
