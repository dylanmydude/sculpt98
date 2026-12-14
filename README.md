# Ribbon Sculpture

A local procedural sculpture studio with 16 geometry families, ordered modifiers, 11 optical materials and independent surface finishes. Vanilla JavaScript, native ES modules, custom geometry and `MeshPhysicalMaterial`. The interface uses a locally bundled 98.css stylesheet; there is no UI framework or external runtime asset.

## Advanced surfaces (M7)

Open [Sculpture studies](demo/studio.html) to compare 15 animated examples. Choose **Geometry family** in the editor to start from any of three presets each for liquid forms, inflated geometry, shells, gyroids and origami. **Mesh quality** sets the numeric resolution used by the editor and exports. Preview costs less during edits. Use **Edit source** for individual liquid positions and radii.

**Oxidised copper** generates seeded colour and metallic-roughness maps. **Holographic** uses a view-dependent grating shader distinct from thin film. Each includes three recipes and works with the six independent finishes. [Profile 1.4](schemas/configuration-v1.4.schema.json) activates on these geometry or material selections. Earlier documents retain their version on import.

- Field changes can alter connectivity. Liquid and gyroid shape tracks are unavailable. Their transforms and compatible modifiers can animate. Only the existing verified grids support vertex morphs.
- Gyroids, shells and open origami reject Inflate. Transmissive glass requires a closed orientable surface. Extreme parameters and modifier stacks can intersect.
- Code exports share the renderer. PNG captures one frame. GLB/glTF bakes evaluated surfaces, UVs and patina. It requires explicit acceptance of losses such as holographic diffraction, procedural animation, studio lighting and postprocessing. Chart and tangent seams can remain visible.

See the local [library reference](docs/milestones/m7-reference.md), [compatibility matrices](docs/milestones/m7-compatibility.md) and [verification record](docs/milestones/m7.md).

## Install and run

Requires **Node.js 22+** and npm. The only runtime dependency is **Three.js 0.187.0**, pinned because the film shader extension uses that version's shader chunks.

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
  appearance/          Material/finish/environment registries and owned GPU resources
  geometry/            Geometry families, modifiers and deterministic lattice noise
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
schemas/               Published JSON Schemas (1.0 legacy, 1.1 geometry, 1.2 appearance, 1.3 animation, 1.4 advanced surfaces)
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

M0 and M1 are approved and complete. **M2 is approved and complete.** **M3 is approved and complete.** M3 introduced six basic shapes, five procedural families and six ordered modifiers. **M4 is approved and complete:** physical materials, independent finishes, lighting, backgrounds and diagnostic modes. M5 code, mesh and current-view PNG exports are approved and complete. M6 authored animation is approved and complete. M7 is approved and complete. Video remains planned. Three.js remains the sole editor runtime dependency. See the local [M2 review package](docs/milestones/m2.md).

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

Supply the Three.js import map used in `demo/index.html`. All runtime assets are local. The demo reconstructs configurations without the editor. Select a motion study to preview an authored clip.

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

## Materials, finishes and lighting (M4 — approved and complete)

The library adds **polished chrome, aluminium, gold, anodised titanium, glass (clear/frosted/amber), ceramic, rubber, pearlescent and emissive**, with 20 physical presets. Oil slick, Soft pearl and Neutral silver retain their original appearance. Material selection preserves the independent finish and lighting; **Brushed aluminium recipe** explicitly changes both material and finish as one undoable action.

- **Surface finish:** polished, brushed, hammered, scratched, sandblasted or ribbed. Context-sensitive intensity, scale, orientation and seed controls generate deterministic 256px normal/roughness maps on the geometry's existing UVs.
- **Studio & glow:** legacy coloured studio, neutral softbox, hard rim, warm gallery or dark product studio. Environment intensity, rotation, light powers and exposure are independent.
- **Background & mode:** solid colour, gradient, environment or **Transparent (bloom-free)**; lit, clay, wireframe and normals. Diagnostic modes retain the underlying material, and returning to an opaque lit view restores saved bloom settings.
- Appearance edits work with custom presets, autosave, JSON and undo/redo. Material, finish and lighting randomisation use independent frozen seed streams in the new profile. Geometry is not regenerated for appearance edits.

The [v1.2 JSON Schema](schemas/configuration-v1.2.schema.json) adds these domains; 1.0/1.1 documents retain their profiles until an explicit appearance edit. The shared runtime reconstructs all five profiles without editor dependencies.

Open **[/demo/gallery.html](demo/gallery.html)** for fixed-camera material, finish, lighting, background and mode comparisons, or **[/demo/](demo/)** for interactive reconstruction of 43 appearance examples alongside the existing geometry examples. Both pages ship in the static build.

Glass is raster transmission, not a ray tracer: no caustics, nested-solid guarantee or refraction of an unknown web-page backdrop. Transmissive glass is rejected on the zero-thickness Möbius strip. UV seams/poles and fractional directional repeats can be visible; finishes do not displace silhouettes. Full-scene GLB fidelity remains unsupported; M4 contains test-only material/map feasibility fixtures, not export adapters.

Verification adds `/tests/appearance.html` and `/tests/appearance-lifecycle.html` to all earlier suites, plus `node tests/measure-appearance.mjs`. The local [M4 review package](docs/milestones/m4.md) links the complete reference, compatibility matrix, screenshots, timings and export findings. M4 is approved and complete; M5 is covered below.


## Code, mesh and current-view image exports (M5 — approved and complete)

Choose **File → Export sculpture…** for Three.js, React Three Fiber, interactive HTML, single-file HTML, web component, GLB/glTF and current-view PNG output. Code exports include the shared runtime, pinned local dependencies, licences and examples. The preview is labelled when it requires package files; **Copy self-contained HTML** and **Save HTML** provide complete inline documents. React remains export consumer tooling only.

Mesh exports default to strict fidelity checks. Explicit approximations require acknowledging every loss; geometry-only output is labelled. PNG export uses a separate renderer, selectable dimensions/framing and an image preview; transparent output retains reflections through the documented bloom-free path. **Save three views** and versioned JSON commands remain available.

Use `npm ci` with development dependencies to build export bundles. esbuild prepares the ignored `assets/export-runtime.json` during development startup, checks and build. The production build contains that local asset; no editor server or CDN is needed to export. Consumer React projects include a lockfile and a prebuilt offline example. Single-file HTML is verified over static HTTP; direct file opening is not certified.

See the local [export guide](docs/exports.md) and [M5 acceptance package](docs/milestones/m5.md). Browser verification adds `/tests/exports.html`, `/tests/export-image.html` and `/tests/export-ui.html`; `node tests/export-server.mjs` supplies the isolated local fixture origin at port 3024.

## Authored animation and morphs (M6 — approved and complete)

Expand **Animation** under the viewport. Select a preset and **Apply**, or use **Keys** to edit individual tracks. Scrubbing pauses playback. Frame numbers use a 30 fps reference grid. A drag pauses the clip, rotates it and commits one edit. Enable **Autoplay** to start on load where reduced motion permits. The playhead stays local to the current session.

**Morph** stores a shape while you adjust the base. Parameter morphs keep the same family and topology. Vertex morphs require matching, unmodified sphere, torus or ring grids. An explicit animation edit requires at least [profile 1.3](schemas/configuration-v1.3.schema.json). Earlier documents keep their profiles on load.

Visit `/demo/animation.html` for ten studies or `/demo/` for the standalone configuration reader. Code packages share the evaluator. GLB/glTF can carry transform and verified weight tracks. The fidelity report identifies unsupported curves. PNG uses the chosen clip time. Video remains outside this milestone.

Run `npm run check` and `npm run build`. For browser fixtures, run the development server on 3017 and `node tests/export-server.mjs` on 3024, then open `/tests/animation.html` on the development origin. See the local [animation guide](docs/animation.md), [export matrix](docs/exports.md#authored-animation-compatibility) and [acceptance evidence](docs/milestones/m6.md).
