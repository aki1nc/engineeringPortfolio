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

## What is in this version (V9)

- Expanded 84 by 70 tile village with a close-follow camera that reveals only the nearby district
- Pixel-art tuxedo character with glasses, front/back/side facing, arm sway, idle bob, and walking motion
- Randomized grass and tree sway, layered fog rendered both behind and in front of actors, charcoal night lighting, and pixelated lantern glow pools
- Separate maker's work shed and horse stable, two idling horses, a tool-covered outdoor workbench, scattered stones, small electronics, and pickup/drop interactions
- Medieval windmill cottage workshop, Gothic stone Library and Guild Hall with stained glass, integrated reading garden, and Capitol-inspired Hall of Records courtyard
- Collision aligned with building footprints, stable walls, trees, horses, workbench, lanterns, fountain, pond banks, benches, rocks, bushes, signs, and the Hall of Records fence. NPCs are non-blocking so the player can walk through them.
- Four-rune journal embedded in the player HUD. Undiscovered runes show `???`; the V7 save key starts a fresh quest and then saves discoveries in local storage
- Shield relic that slides farther out of the altar stone as runes are recovered, plus a restored AP crest; the journal changes its task to `RETURN TO THE ALTAR` when all runes are found
- Pixel fonts (`Press Start 2P` and `Pixelify Sans`) loaded from Google Fonts. An internet connection is needed to fetch them; local monospace fallbacks remain available.

## V9 world details

- Villagers use the shared road network, pause when you speak to them, and resume walking when their speech bubble closes.
- The Library garden sits directly beside the village road network. It has fruit and blossom trees, loose flower beds, a looping pixel fountain, a koi pond, and a drifting duck.
- The compact stable has two full-body horses that face the camera, breathe, chew, and eat from a hay trough.
- The Workshop windmill turns slowly. The Library and Guild Hall use medieval stone architecture, slate roofs, buttresses, towers, and stained glass.
- The altar uses stepped stone pixels instead of a smooth circular border.

See `V8-CHANGELOG.md` for the full list of changes and verification notes.

## V9 exterior art pass

- Rebuilt the Workshop as a cozy half-timbered medieval windmill cottage with steep tiled roofing and an integrated rotating windmill tower.
- Rebuilt the Library with medieval stone architecture, cross-gables, dormers, buttresses, and tall stained-glass windows.
- Rebuilt the Guild Hall as a Gothic order keep with towers, turrets, buttresses, rose glass, and colored stained-glass lancets.
- Rebuilt the Hall of Records with a Capitol-inspired dome, columned rotunda, central portico, pediment, symmetrical wings, and balustrades.
- Changed the fountain to a sculpted stone guardian with six broad stepped water arcs, droplets, splash crowns, and basin ripples.
- Refined the stable horses with full bodies, legs, raised heads, ears, muzzles, and animated feeding poses behind the stable half-door.
- Made the altar surround more circular while retaining a stepped pixel outline.
- Removed the visible eye from the side-facing glasses sprite. Front and back views remain as before.
- Refined NPC route clearances around the Guild Hall and Hall of Records. NPCs can enter and leave their assigned buildings through animated doors without walking through structures.
- Kept path pebbles while excluding bushes from roads and the Workshop sandbox.

See `V9-CHANGELOG.md` for the detailed changes and verification notes.

## Add your photos later

Put project images in `assets/images/`. Existing portfolio photo slots use these placeholder names:

- `profile.png`
- `dume.jpg`
- `frc-robot.jpg`
- `fsae.jpg`

The resume file is already included at `assets/resume.pdf`.

## Notes

The four rune fragments unlock when you enter their main buildings. This build uses a new `rune-fragments-v7` local-storage key, so old test progress from earlier versions will not pre-unlock the quest. Clear that key to reset the quest during development.


## V7 visual pass

- No separate top bar or footer; the player status, controls, rune journal, and current task sit over the world viewport.
- New rune-save namespace so old test data does not unlock the quest.
- Distinct exterior silhouettes for the hobbit-like maker shed, Gothic guild order hall, glass-fronted large library, and Capitol-inspired Hall of Records.
- Small stable with two larger forward-facing horse sprites, adjacent windmill, detailed workbench, and sandbox test tray.
- Integrated library garden with open connected paths, central fountain, koi pond, duck, and both seated and roaming villagers.
- Main building footprints block movement; interact at each exterior threshold with E to enter.


## V7 interaction and HUD corrections

- The old `rune-fragments` save key is ignored; the new `rune-fragments-v7` key begins at 0/4 and records fresh discoveries.
- Removed the separate top bar and integrated the scene label, rune count, checklist, controls, and current task into the in-world player HUD.
- Removed the completion arrow; the quest panel changes to `NEW TASK: RETURN TO THE ALTAR` after all four fragments are found.
- Restored the garden promenade as a connected stone path that bends around the pond rather than crossing the water.


## Version 10 update

See `V10-CHANGELOG.md` for the latest pixel-art, building, windmill, fountain, and door refinements.
