# The Forgotten Workshop

An interactive pixel-art engineering portfolio for Aniket Patil. The overworld uses a scrolling, top-down three-quarter camera and a larger dark-fantasy village. It is built with vanilla HTML, CSS, and JavaScript. No React or build step is required.

## Run it

Open this folder in VS Code and use Live Server, or run:

```bash
python3 -m http.server 5500
```

Then visit `http://localhost:5500`.

## Overworld controls

- `W A S D` or arrow keys: walk
- `E`: enter a main building, inspect the altar, or pick up a small workshop item
- `Q`: drop a held workshop item
- `ESC`: close a field note, open the pause menu, or return to the game
- On mobile, use the on-screen directional pad

## What is in this version

- Larger 50 by 42 tile village with a zoomed-in camera that follows the player
- Pixel-art tuxedo character with glasses, front/back/side facing, arm sway, idle bob, and walking motion
- Randomized grass and tree sway, moving layered fog, and a dark vignette
- Stable-style Workshop exterior with two animated horses, outdoor workbench, small electronics, and pickup/drop interactions
- Roman basilica-inspired Guild Hall, larger Library with reading park and wandering NPCs, and fenced Hall of Records
- Solid collision for building footprints, trees, horses, workbench, lanterns, benches, barrels, rocks, bushes, signs, and fence sections
- Four-rune checklist. Undiscovered runes show `???`; discovered runes are saved in local storage
- Shield relic that slides farther out of the altar stone as runes are recovered, plus an on-screen altar direction arrow and restored AP crest
- Pixel fonts (`Press Start 2P` and `Pixelify Sans`) loaded from Google Fonts. An internet connection is needed to fetch them; local monospace fallbacks remain available.

## Add your photos later

Put project images in `assets/images/`. Existing portfolio photo slots use these placeholder names:

- `profile.png`
- `dume.jpg`
- `frc-robot.jpg`
- `fsae.jpg`

The resume file is already included at `assets/resume.pdf`.

## Notes

The four rune fragments unlock when you enter their main buildings. Progress stays in that browser through local storage. Clear the `rune-fragments` local-storage key to reset the quest during development.
