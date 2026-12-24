# Desk Timers

Two working Pomodoro timers in 3D, in one HTML file: a Flow Timer with a dial, and a ZONE cube you roll to set the time.

**[Open it](https://danielbusnz.github.io/desk-timers/)**

- Drag a timer to turn it, or switch to Move to slide it across the desk. Drag the background to look around.
- Turn the dial to set the minutes, press it to start or pause.
- Flick the cube or use the arrow keys to roll it: the side facing up sets 5, 10, 25 or 60 minutes.
- Short tips show how on the first visit. The Tips button, or `?tips` after the address, shows them again.
- X-ray and Apart show the inside. The internals are illustrative.

Shadows and ambient occlusion are ray-marched in the fragment shader against signed distance fields of the timers, so there are no shadow maps. Rendering uses three.js. The page makes no network requests; it only remembers in your browser that you have seen the tips.

## Build

    npm install
    npm run build     # writes index.html

## Credits

Built with Claude Code. The timers are modelled from photos of the [Flow Timer](https://shop.minimaldesksetups.com/products/flow-timer) and the [ZONE Productivity Timer](https://newthingslab.com/products/zone-productivity-timer). This is an unofficial project, not affiliated with either maker. The studio layout is inspired by [Deadweight](https://deadweight.arielnathan.com/revolver). [three.js](https://threejs.org) is MIT licensed; the display labels use Poppins (SIL Open Font License).
