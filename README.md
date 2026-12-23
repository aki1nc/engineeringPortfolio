# The Forgotten Workshop

An interactive, pixel-art engineering portfolio for Aniket Patil.

## Run it

This is a static website. Open the folder in VS Code and use Live Server, or run a local static server:

```bash
python3 -m http.server 5500
```

Then open `http://localhost:5500`.

## Overworld controls

- `W A S D` or arrow keys: walk around the village
- `E`: enter a marked house, inspect a display, or examine the altar
- Click the altar: open its field notes or the restored crest
- `ESC`: close a field note, open the pause menu, or return to the game
- On mobile, use the on-screen directional pad

The overworld now uses a full-screen, scrolling top-down three-quarter camera. The player stays near the center while the village moves around them, like a classic 16-bit adventure game. Pixel grass, stone paths, roof shingles, foliage, lanterns, signs, cottages, and props fill the scene. Tree canopies and grass tufts sway on varied cycles of about 0.7 to 1 second. Several soft fog banks drift across the village.

The player wears a black tuxedo with a white shirt and red tie. The sprite faces left or right as the player moves horizontally. The four main houses remain walkable and keep their current interiors for this pass.

## The four rune houses

- **The Workshop**: Dum-E, FIRST Robotics Team 2854, Formula Slug Racing
- **The Library**: mechanical design, fabrication, simulation, embedded systems, and programming
- **The Guild Hall**: robotics leadership, research data work, and swim instruction
- **Hall of Records**: FIRST awards, milestones, and technical training

Enter each house to collect its rune fragment. When all four fragments are collected, a golden pointer appears and points toward the Old Altar. Click the altar or press `E` nearby to reveal the pixel-art AP crest.

## Pixel styling

The interface uses **Press Start 2P** for labels and headings and **Pixelify Sans** for body text. The fonts load from Google Fonts, so an internet connection is needed for the exact typefaces. CSS fallbacks keep the site readable offline. The portfolio overview also uses a pixel-grid background, stepped panel borders, and gold hover states.

## Add photos later

Place your images in `assets/images/` using these exact names:

- `profile.png`
- `dum-e.jpg`
- `frc-robot.jpg`
- `fsae.jpg`

The site automatically hides each placeholder when its matching image loads. No code edits are needed.

## Edit content

- `index.html`: portfolio overview, buttons, and page structure
- `style.css`: pixel-art theme, layout, fonts, and responsive styles
- `script.js`: overworld renderer, room interiors, movement, collision, animations, field notes, rune quest, and settings

The resume file lives at `assets/resume.pdf`.
