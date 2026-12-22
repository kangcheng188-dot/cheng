# Singapore in a Box

An interactive voxel diorama of Singapore on a floating island.

**To view it:** open [`../singapore-in-a-box.html`](../singapore-in-a-box.html) in a desktop browser with WebGL 2.
It is a single self-contained file: it works offline and makes no network requests.

## Controls

| Action | Mouse / keyboard | Touch |
| --- | --- | --- |
| Orbit | drag | one finger |
| Zoom | scroll | pinch |
| Pan | right-drag | two fingers |
| Landmark name | click a building or its label | tap |
| Atmosphere | `1` `2` `3` `4` | panel |
| Guided tour | `T` (`Esc` ends it) | panel |
| Auto-rotate / labels / statistics | `R` `L` `S` | panel |
| Fireworks / sound | `F` `M` | panel |
| Hide the interface | `H` (again to restore) | panel (double-tap to restore) |

Optional URL parameters: `?env=golden|night|storm`, `rotate`, `stats`, `nolabels`, `nolens`,
`ui=0`, `skip` (no opening animation), `hq` (never lower the render resolution).

## Building

The HTML file is generated from `src/` with Three.js (MIT) bundled in by esbuild.

```sh
npm ci
npm run build   # writes ../singapore-in-a-box.html
```

All geometry and textures are generated in code. There are no model, image, audio or font files.
