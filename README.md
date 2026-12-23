# The Forgotten Workshop

An interactive, Zelda-inspired 2.5D pixel-art engineering portfolio built with vanilla HTML, CSS, and JavaScript. No React, build step, or package install required.

## Run locally

Open `index.html` in a browser, or launch the folder with the VS Code Live Server extension.

## Deploy to Cloudflare Pages

Connect this GitHub repository to Cloudflare Pages.

- Framework preset: **None**
- Build command: leave blank
- Build output directory: `/` (the repository root)

Every push to the connected branch will trigger a new deployment.

## Controls

- **WASD / Arrow keys:** move around the isometric world
- **E:** interact with a nearby building or the altar
- **ESC:** close a popup, open the pause menu, or return from the portfolio overview
- **Touch screens:** use the on-screen directional pad
- **Portfolio:** use the HUD button at any time to skip the exploration game

Building notes close on their own after a few seconds. Hover over a note to keep it open while reading.

## Add your photos later

Replace these placeholders with your own images. Keep the same filenames, or change the matching path in `index.html`.

- `assets/images/profile.png`
- `assets/images/dum-e.jpg`
- `assets/images/frc-robot.jpg`
- `assets/images/fsae.jpg`

The site currently displays pixel-style placeholder panels in their place.

## Resume and contact links

Your resume lives at `assets/resume.pdf`. Replace it with a newer PDF when needed.

The GitHub, LinkedIn, and email links appear in the portfolio overview. Update them in `index.html` if they change.

## Notes

The game scene uses a custom Canvas renderer with an isometric projection, depth-sorted objects, collision checks, responsive resizing, and a pixel-art palette. The canvas is resized after the world screen becomes visible, which prevents the 1 × 1 canvas issue from the first build. Settings are saved in local storage. Music remains off until you add an audio file.
