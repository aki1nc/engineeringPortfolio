# V8 change log: Medieval village pass

- NPCs no longer collide with the player, so the player can pass through them without being pushed or trapped.
- The NPC currently speaking pauses on their spot for the full speech-bubble duration, then resumes their route.
- Reworked walker routes to stay within the shared village path corridors. This includes the approach to the Hall of Records gate, so villagers cannot cut through the fence.
- Removed the park's duplicate painted pathway. The library garden now uses the same connected stone-road network as the rest of the village.
- Added four fruit/blossom trees and nine loose flower beds to the library garden.
- Animated the fountain with two pixel-water arcs, falling droplets, and small basin splashes. Koi continue to swim in the pond and the duck drifts on the water.
- Reduced the stable footprint and rebuilt its open front, timber bays, roof, hay bundles, and feeding trough. Both horses now have full bodies, legs, forward-facing heads, ear/tail motion, breathing, and a small chewing animation while eating hay.
- Reworked the workshop frontage as a timber-and-stone medieval windmill cottage. Its four broad lattice sails rotate slowly.
- Rebuilt the Library and Guild Hall exterior silhouettes with medieval stonework, gables, buttresses, slate roofs, towers, and stained-glass windows.
- Replaced the altar's smooth oval ring with stepped, orthogonal flagstones and rectangular chips to keep its outline pixelated.
- Added six small village houses along the outer road lanes to make the spaces between destinations feel inhabited.

## Verification

- `node --check script.js` passes.
- A mocked canvas render initializes at 1366 x 900 and completes a frame with 32,523 drawing operations.
- Automated behavior checks confirm all five walker routes remain on road corridors, the player can pass through NPCs, a speaking NPC pauses, and the NPC resumes after the speech bubble expires.
