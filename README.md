# Living fishtank

[Visit the aquarium](https://fijolekprojects.github.io/advent-of-slop-01-living-fishtank/) · [Advent of AI Slop, Day 1](https://advent-of-slop.quesma.com/)

Choose **Draw a fish** and sketch with a mouse, pen or finger. Set the head direction to match your drawing, give it an optional name and choose **Release fish**. Only your strokes enter the tank. **My fish** lets you hide, release or delete saved drawings. The collection stays in this browser on this device. Clearing site data removes it.

Choose **Feed shark** to watch the whale shark rise to the surface, draw in krill in three gulps and swim away. The button becomes available again when it rejoins its route. You can still feed the other fish during the sequence.

Click or tap the water to drop food. With the aquarium focused, press Enter or Space to feed in the center. Your drawings turn toward the food and take bites. Nearby fish break formation and follow the sinking food. When the whale shark passes close enough, it tilts toward the meal.

## How it was made

GPT-6 in Codex generated the Blender scene and built the TypeScript and Three.js simulation. The exact token count was unavailable. Blender Cycles rendered the water, rocks and gallery railing. The visitors are articulated 3D figures. They track the shark, react to feeding, take photos and walk past the glass. The browser animates the animals in 3D with traveling body waves, banking turns, flexible fins, depth haze and moving light. Each drawing becomes a transparent texture on a flexible mesh. Its tail beats faster as the fish accelerates. Six schools of fish steer toward their neighbors, avoid larger swimmers and compete for food.

The shark’s jaw and gills move with each gulp. The krill particles accelerate toward the moving mouth, while bubbles rise and ripples spread across the surface.

## Sources

- The exhibit label uses [Churaumi’s measurements of Jinta](https://www.churaumi.okinawa/sp/en/faq/) and [NOAA’s guide to fish](https://www.fisheries.noaa.gov/national/outreach-and-education/fun-facts-about-fascinating-fish).

- Churaumi’s [whale shark guide](https://churaumi.okinawa/sp/en/fishbook/00000510/) and [feeding diagram](https://churaumi.okinawa/ba/userfiles/files/topics/202502_zinbezamenoesanotabekata.pdf) informed the vertical feeding pose and filtering cycle. The timing is an artistic interpretation.
- [Okinawa Churaumi Aquarium’s Kuroshio Sea](https://churaumi.okinawa/sp/en/area/the-kuroshio/kuroshio/) inspired the gallery and tank. The scene is an artistic interpretation.
- [Mint whale shark](https://mint.gg/free-3d-models/whale-shark) (CC0), adapted with custom markings, eyes and gills.
- [Tevy manta ray](https://tevy.dev/models/manta-ray) (CC0), adapted with baked materials and flexible wings.
- [Mint sardine](https://mint.gg/free-3d-models/sardine-fish) (CC0), simplified for instanced rendering.
- [Advent of AI Slop template](https://github.com/QuesmaOrg/advent-of-slop-template) provides the badge and publishing workflow.

## Development

Use the Node version in `.nvmrc` and pnpm. Run `pnpm install`, then `pnpm dev`. Run `pnpm build` to typecheck and bundle the site. Pushes to `main` deploy through GitHub Actions. A WebGL 2 browser is required.
