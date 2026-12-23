# The Forgotten Workshop

A vanilla HTML, CSS, and JavaScript portfolio with a pixel-inspired exploration screen and a conventional portfolio view.

## Run locally
Open `index.html` in a browser, or use the VS Code Live Server extension.

## Deploy
Push the project to GitHub, then connect the repository to Cloudflare Pages. Use the repository root as the build directory. No build command is needed.

## Add your images
Replace the placeholder files or update the paths in `index.html`:
- `assets/images/profile.png`
- `assets/images/dum-e.jpg`
- `assets/images/frc-robot.jpg`
- `assets/images/fsae.jpg`

The placeholder boxes currently show the exact path for each image.

## Resume
Your supplied resume is copied to `assets/resume.pdf`. Replace it with a newer PDF whenever you update your resume.

## Controls
- WASD / arrow keys: move
- E: interact with a nearby building
- ESC: pause menu, or return to the world from the portfolio overview
- Click the world: nudge the character in that direction (basic touch-friendly fallback)

## Notes
This first version uses a custom canvas scene and CSS pixel-art styling. It does not require React or a build system. Settings persist in the browser. Music is off by default; the volume slider is ready for a future audio track.
