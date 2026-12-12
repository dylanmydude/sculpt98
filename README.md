# Ribbon Sculpture

An independent Three.js playground for shaping and lighting glossy iridescent ribbons. Vanilla JavaScript, native ES modules, custom closed ribbon meshes and `MeshPhysicalMaterial`. The interface uses a locally bundled 98.css stylesheet; there is no UI framework or external runtime asset.

## Install and run

Requires **Node.js 22+** and npm. The only dependency is **Three.js 0.187.0**, pinned because the film shader extension uses that version's shader chunks.

```sh
npm install
npm run dev                   # http://127.0.0.1:3005
npm run dev -- --port 3010     # optional custom port; PORT=3010 also works
```

## Build, preview and check

```sh
npm run check                 # syntax, local imports/assets, geometry, rotation
npm run build                 # self-contained static export in dist/
npm run preview               # http://127.0.0.1:3006
npm run preview -- --port 3011
git diff --check
```

Serve `dist/` with any static HTTP host, including under a URL subdirectory. It contains the app, fallback images, required Three.js modules and licence; it needs neither npm nor Node at runtime. The development and preview servers bind localhost. The build copies native modules without bundling or minification.

## Explore

Recommended default: **Aperture → Balanced → Oil slick**.

- Variations: **Aperture, Petal, Orbit**.
- Shape presets: **Balanced, Inflated, Hollow, Folded**.
- Material presets: **Oil slick, Soft pearl, Neutral silver**.
- Shape controls: concavity, convexity, edge roundness, thickness, width, twist, fold depth, section bias and loop opening.
- Surface/studio controls: iridescence, IOR, film thickness bounds, saturation, contrast, tint and tint amount, roughness, clearcoat, specular intensity, rim lighting, environment intensity/rotation and bloom strength/threshold.
- Drag to rotate; release holds the angle. Scroll over the viewport to turn the sculpture; the pointer adds a small tilt. The property panel scrolls independently. Scroll/turntable rotation pauses during dragging. Arrow keys rotate the focused canvas.
- Reduced motion disables automatic movement and inertia while retaining direct manipulation. Static preview uses the saved PNGs; rendering sleeps when idle.
- **Save three views** writes PNGs to `assets/captures/` in development. In a static export it downloads the three views and comparison sheet; the browser may ask to allow multiple downloads.

Extreme custom shape settings can make folds intersect. The supplied presets are tested. No texture or geometry was copied from the visual reference image.

## Structure

```text
index.html             Playground shell and import map
src/
  app.js               Rendering, controls and lifecycle
  geometry.js          Three custom ribbon variations
  studio.js            Material, film shader and lighting
  settings.js          All control bounds, defaults and presets
  rotation.js          Drag, scroll, tilt and reduced-motion logic
  captures.js          Local capture / static-download handling
  style.css            Playground layout
  vendor/              Local 98.css stylesheet, fonts and notices
assets/captures/       Three fallback views and comparison PNG
scripts/               Local server, module checks and static exporter
tests/                 Geometry, intersection and rotation checks
docs/                  Local guides and specifications (Git-ignored)
THREE-LICENSE.txt      Preserved Three.js MIT notice
AGENTS.md              Local development rules (Git-ignored)
```

## Further reading

The `docs/` directory and AI instruction/configuration files are intentionally excluded from Git and retained in the local development workspace. The documentation links below require that local copy; they are not included in a fresh clone.

For a walkthrough of the controls and captures, see [Using the playground](docs/using-the-playground.md). For source ownership and validation steps, see the [Development guide](docs/development.md). The [documentation index](docs/README.md) also links to the detailed implementation notes.

## Proposed sculpture studio expansion

The [specification index](docs/specification/README.md) describes a proposed expansion into multiple geometry families, independent modifiers/materials/finishes, animation, local document management and code/asset/media exports. Start with the [baseline assessment](docs/specification/baseline.md), [technical architecture](docs/specification/architecture.md), [configuration contract](docs/specification/configuration.md) and [roadmap with approval decisions](docs/specification/roadmap.md).

This is a specification and planning phase. The current application remains the ribbon playground described above. M1 has not started; the plan is awaiting review.
