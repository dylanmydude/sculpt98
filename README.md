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
npm run check                 # recursive syntax/import/assets, configuration, runtime and legacy tests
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
  app.js               Minimal editor entry
  configuration/       Versioned schema, strict validation and legacy adapters
  runtime/             Sculpture, renderer lifecycle and legacy motion adapter
  editor/              Immutable document state, controls and frame scheduling
  variations.js        Original control polygons and default views
  geometry.js          Three custom ribbon variations
  studio.js            Material, film shader and lighting
  settings.js          All control bounds, defaults and presets
  rotation.js          Drag, scroll, tilt and reduced-motion logic
  captures.js          Local capture / static-download handling
  style.css            Playground layout
  vendor/              Local 98.css stylesheet, fonts and notices
assets/captures/       Three fallback views and comparison PNG
scripts/               Local server, module checks and static exporter
demo/                  Independent configuration-driven runtime demonstration
schemas/               Published JSON Schema (v1 legacy profile)
tests/                 Legacy/config/runtime checks and browser regression page
docs/                  Local guides and specifications (Git-ignored)
THREE-LICENSE.txt      Preserved Three.js MIT notice
AGENTS.md              Local development rules (Git-ignored)
```

## Further reading

The `docs/` directory and AI instruction/configuration files are intentionally excluded from Git and retained in the local development workspace. The documentation links below require that local copy; they are not included in a fresh clone.

For a walkthrough of the controls and captures, see [Using the playground](docs/using-the-playground.md). For source ownership and validation steps, see the [Development guide](docs/development.md). The [documentation index](docs/README.md) also links to the detailed implementation notes.

## Sculpture studio milestones

The [specification index](docs/specification/README.md) describes the approved expansion into multiple geometry families, independent modifiers/materials/finishes, animation, local document management and code/asset/media exports. Start with the [baseline assessment](docs/specification/baseline.md), [technical architecture](docs/specification/architecture.md), [configuration contract](docs/specification/configuration.md) and [roadmap with approval decisions](docs/specification/roadmap.md).

M0 is approved. **M1 is approved and complete.** M2 has not started. The current application remains the ribbon playground; additional geometry, materials, persistence and export adapters are later milestones. No new dependencies were added in M1. See the local [M1 review package](docs/milestones/m1.md).

## Configuration and reusable runtime (M1)

Open `/demo/` on either local server for the standalone demonstration. It reads [`demo/sculpture.json`](demo/sculpture.json), validates the complete document, and constructs the same geometry, film shader, lighting and camera without editor imports. Optional **Inspect 360°** uses the shared legacy motion controller. The demo is included in `dist/`.

The [published JSON Schema](schemas/configuration-v1.schema.json) describes the executable v1 legacy profile. `src/configuration/schema.js` also enforces cross-field camera, film and quaternion rules. Unknown versions/features fail explicitly. Runtime version `1.0.0` identifies this local contract; it is separate from the application package version and is not an npm release.

```js
import {parseConfiguration} from './src/configuration/schema.js';
import {createRenderSession} from './src/runtime/renderer.js';

const configuration = parseConfiguration(jsonText);
const session = createRenderSession({canvas, configuration});
session.resize(800, 600, devicePixelRatio);
session.draw({time: 0});
// Host owns scheduling and reduced-motion policy.
// session.update(nextCompleteConfiguration);
// session.dispose();
```

Supply the Three.js import map used in `demo/index.html`. All runtime assets are local. This is a reusable-runtime proof, not the M5 code-export packager. No JSON import UI, persistence or authored animation is included yet.

For GPU/browser checks, run the development server and open `/tests/browser.html`. Its visible JSON report covers fixed-view legacy parity, all controls/presets, capture recovery, scheduling, reduced-motion events and disposal. Tests are excluded from the production build. The test intercepts download anchors and never writes fallback images; the normal development editor's capture action does overwrite those files.
