# Living fishtank

[Visit the aquarium](https://fijolekprojects.github.io/advent-of-slop-01-living-fishtank/) · [Advent of AI Slop, Day 1](https://advent-of-slop.quesma.com/)

Click or tap the water to drop food. With the aquarium focused, press Enter or Space to feed in the center. Nearby fish break formation and follow the sinking food. When the whale shark passes close enough, it tilts toward the meal.

## How it was made

GPT-6 in Codex generated the Blender scene and built the TypeScript and Three.js simulation. The exact token count was unavailable. Blender Cycles rendered the water, rocks and gallery railing. The visitors are articulated 3D figures. They track the shark, react to feeding, take photos and walk past the glass. The browser animates the animals in 3D with traveling body waves, banking turns, flexible fins, depth haze and moving light. Six schools of fish steer toward their neighbors, avoid larger swimmers and compete for food.

## Sources

- [Okinawa Churaumi Aquarium’s Kuroshio Sea](https://churaumi.okinawa/sp/en/area/the-kuroshio/kuroshio/) inspired the gallery and tank. The scene is an artistic interpretation.
- [Mint whale shark](https://mint.gg/free-3d-models/whale-shark) (CC0), adapted with custom markings, eyes and gills.
- [Tevy manta ray](https://tevy.dev/models/manta-ray) (CC0), adapted with baked materials and flexible wings.
- [Mint sardine](https://mint.gg/free-3d-models/sardine-fish) (CC0), simplified for instanced rendering.
- [Advent of AI Slop template](https://github.com/QuesmaOrg/advent-of-slop-template) provides the badge and publishing workflow.

## Development

Use the Node version in `.nvmrc` and pnpm. Run `pnpm install`, then `pnpm dev`. Run `pnpm build` to typecheck and bundle the site. Pushes to `main` deploy through GitHub Actions. A WebGL 2 browser is required.
