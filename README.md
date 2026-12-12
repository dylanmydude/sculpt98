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
npm run check                 # recursive syntax/import/assets, configuration, history/storage/randomisation, runtime and legacy tests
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
  editor/              Document history, local storage, presets, controls and scheduling
  random/              Versioned PRNG/hash and scoped legacy randomisation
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
tests/                 Legacy/config/runtime/document tests and browser verification pages
docs/                  Local guides and specifications (Git-ignored)
THREE-LICENSE.txt      Preserved Three.js MIT notice
AGENTS.md              Local development rules (Git-ignored)
```

## Further reading

The `docs/` directory and AI instruction/configuration files are intentionally excluded from Git and retained in the local development workspace. The documentation links below require that local copy; they are not included in a fresh clone.

For a walkthrough of the controls and captures, see [Using the playground](docs/using-the-playground.md). For source ownership and validation steps, see the [Development guide](docs/development.md). The [documentation index](docs/README.md) also links to the detailed implementation notes.

## Sculpture studio milestones

The [specification index](docs/specification/README.md) describes the approved expansion into multiple geometry families, independent modifiers/materials/finishes, animation, local document management and code/asset/media exports. Start with the [baseline assessment](docs/specification/baseline.md), [technical architecture](docs/specification/architecture.md), [configuration contract](docs/specification/configuration.md) and [roadmap with approval decisions](docs/specification/roadmap.md).

M0 and M1 are approved and complete. **M2 is approved and complete.** **M3 is approved and complete.** The library now includes six basic shapes and five procedural families, with six ordered modifiers. Materials, complex geometry and code/asset/media export adapters remain later milestones. No dependencies were added. See the local [M2 review package](docs/milestones/m2.md).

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

Supply the Three.js import map used in `demo/index.html`. All runtime assets are local. This is a reusable-runtime proof, not the M5 code-export packager. M2 adds editor JSON import/export and local persistence; authored animation remains a later milestone.

For GPU/browser checks, run the development server and open `/tests/browser.html`. Its visible JSON report covers fixed-view legacy parity, all controls/presets, capture recovery, scheduling, reduced-motion events and disposal. Tests are excluded from the production build. The test intercepts download anchors and never writes fallback images; the normal development editor's capture action does overwrite those files.

## Documents, presets and history (M2)

- **File → Open configuration / Save configuration as:** validated versioned JSON, preserving all supported sculpture fields. Invalid files leave active work untouched.
- **File → Custom presets:** save current, name/rename, load, duplicate and confirm deletion. Up to 100 full-document presets.
- **Edit → Undo / Redo:** Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y outside text fields. A slider gesture is one entry; Escape cancels it. Numeric inputs commit on Enter or blur. History is bounded to 100 entries or 10 MiB.
- **Edit → Seeded randomisation:** editable uint32 seeds, geometry/modifiers/appearance/complete scopes, deterministic Mulberry32-v1/FNV-1a streams. Complete combines geometry, modifiers and appearance while retaining view/motion settings. Geometry randomisation stays within the selected family.
- Valid committed work saves automatically in this browser origin. The footer reports pending/saved/failed/conflicted state. **File → Local storage** offers explicit reload/keep-local, retry and original-data recovery. JSON downloads provide portable backups.
- **File → Factory reset:** confirmation before clearing this application's local library and history. Other origin storage is retained.

Local storage is not a backup or collaborative service; another tab's changes pause autosave for explicit resolution. Preset deletion and factory reset are not document-undoable. Text inputs keep native text-edit undo. Playback phase, OS motion preference, layout and history are not persisted.

For M2 browser checks, open `/tests/documents.html` on the development server. Fixtures cover document transactions, presets, JSON files, quota/recovery/conflicts and responsive dialogs without replacing the user's saved library. See the local [document contract](docs/specification/configuration.md#m2-implemented-document-services) and [M2 evidence](docs/milestones/m2.md).

## Geometry library and modifiers (M3)

Choose **Basic Shapes** (star, tetrahedron, cube, sphere, octahedron, torus) or **Procedural Sculptures** (ribbons, torus knots, Möbius strips, helices, interlocking rings) from the library. Every new family has three built-in presets and bounded context-sensitive parameters/resolution. Aperture, Petal and Orbit retain all original shape presets and controls.

Open **Modifiers** to add up to eight ordered twist, bend, taper, inflate, stretch or seeded-distortion entries. Enable, reorder, reset or remove each entry. Sliders use the existing transaction/history system; all geometry and modifiers persist in JSON and custom presets. Incompatible Möbius inflation is explicitly rejected. Extreme combinations may intersect; this is an artistic studio, not a manufacturing validator.

The [v1.1 JSON Schema](schemas/configuration-v1.1.schema.json) adds these capabilities. Existing v1.0 documents remain valid and retain their original profile. Selecting a new family or adding a modifier explicitly promotes a copy; undo can restore v1.0. No dependency was added and the original ribbon geometry, shader, lighting and rotation engines remain unchanged.

The standalone `/demo/` offers 33 complete M3 configurations in addition to the legacy example. It reconstructs named mesh parts and ordered modifiers without editor imports. The [local M3 review package](docs/milestones/m3.md) contains the full [parameter and compatibility reference](docs/milestones/m3-reference.md), screenshots, acceptance evidence and limitations.

Verification: `npm run check`, `npm run build`, `/tests/browser.html`, `/tests/documents.html` and `/tests/geometry.html` on the development server. `/tests/gallery.html` displays all new presets and three modifier combinations. `node tests/measure-geometry.mjs` records base and modifier timings separately. GLB fixtures verify geometry only using a neutral test material; full appearance export remains a later milestone.
