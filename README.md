<h1 align="center">
  <img src="assets/wordmark.svg" alt="Sculpt98" width="330">
</h1>

<p align="center"><strong>Generate. Sculpt. Animate. Export.</strong></p>

<p align="center"><a href="https://sculpt98.pages.dev/"><strong>Live demo · sculpt98.pages.dev</strong></a></p>

Sculpt98 is a browser-based studio for procedural 3D sculpture. Fold a ribbon, carve a gyroid or build a chain of interlocking rings. Give it a surface, light it, then take the result into a website, a 3D tool or a video. The Windows 98 interface wraps a Three.js renderer. Your studies stay on your device.

![Sculpt98 editor showing the iridescent Aperture ribbon, sculpture library, seed controls and property inspector](assets/readme/studio.jpg)

**Release candidate · 1.0.0-rc.1** &nbsp; · &nbsp; Desktop Chromium tested &nbsp; · &nbsp; Node.js 22+ for development

## Six studies

![Six Sculpt98 renders. Top row shows a holographic liquid form, brushed gold origami and an oxidised copper gyroid. Bottom row shows a pearl shell, titanium torus knot and an inflated holographic form.](assets/readme/gallery.webp)

Five of these studies come from **Sculpture studies** in the library. To recreate the bottom-centre knot, clear the locks, enter seed **265** and press **Replay**. The gallery uses the same dark gradient behind all six pieces.

## Make a sculpture

- **Shape** a single study with one or more mesh parts. Choose from ribbons, torus knots, Möbius strips, helices, interlocking rings, liquid forms, inflated geometry, shells, gyroids, origami, stars, tetrahedra, cubes, spheres, octahedra and tori.
- **Stack modifiers** in any compatible order. Twist, bend, taper, inflate, stretch and distort act on the result of the preceding step.
- **Choose a material** from chrome, aluminium, gold, anodised titanium, glass, ceramic, rubber, pearlescent, emissive, oxidised copper and holographic surfaces. The original Oil slick, Soft pearl and Neutral silver recipes are also available.
- **Finish and light** the surface independently. Try polished, brushed, hammered, scratched, sandblasted or ribbed finishes under five studio environments. Inspect the mesh in clay, wireframe or normal view.
- **Animate** with eight motion presets or keyframes. Animate compatible shape, modifier, material and lighting parameters. Vertex morphs require matching sphere, torus or ring topology and an empty modifier stack.

**Randomise All** creates a complete study in one undo step. Lock geometry, modifiers, material, finish, lighting, background or animation to keep selected settings. Locked animation also holds any sources its tracks require. **Edit → Seeded randomisation** varies selected parameters within your current study.

The seed reproduces an unlocked generation. With locks, replay also needs the held values. Save a custom preset or use **File → Save configuration as** to preserve edits exactly. Autosaves and presets belong to the current browser profile and site origin. Existing Ribbon Sculpture JSON files and local saves remain compatible.

## Take it elsewhere

Use **File → Export sculpture** to review what each format can preserve.

| Output | What travels with it |
| --- | --- |
| Three.js, React Three Fiber, web component | A self-contained code package with the configured runtime, local dependencies, example and optional playback. |
| Interactive HTML | A static package or a single HTML document. Serve over HTTP or HTTPS. Hosts that block inline scripts should use the modular package. |
| JSON | The editable, versioned [configuration](schemas/configuration-v1.4.schema.json), including seeds and authored motion. |
| GLB / glTF | Baked geometry, supported material properties and eligible transform or morph channels. Review the fidelity report and explicitly accept any approximations. |
| PNG | A still of the selected frame, up to 4096 pixels per side within device limits. Transparent output disables bloom. |
| WebM / MP4 | Silent, opaque video using VP9, VP8 or H.264 when the browser supports the selected encoder and settings. |

Code exports use the studio renderer. A model viewer supplies its own lighting and may generate different surface tangents. Procedural shaders, animated deformation and studio effects can look different or be absent in a model export. Glass cannot refract a background added later to a transparent image. Extreme deformations can intersect, so inspect the mesh before using it elsewhere.

Video export requires WebCodecs and a secure context such as localhost or HTTPS. Limits apply together at 1920 × 1080 pixels in either orientation, 60 seconds, 1,800 frames and 48 MiB of encoded data. Actual limits also depend on the device.

## Run locally

From a checkout of this repository, use Node.js 22 or newer with npm. Install the development dependencies too, since the studio prepares its offline export packages at startup.

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:3005/`. The editor needs WebGL 2 for live rendering. The **Help** menu opens the built-in guide. The standalone renderer and motion studies are available at `/demo/` and `/demo/animation.html` on the same server.

### Check, build and preview

```sh
npm run check
npm run build
npm run preview -- --port 3058 --base=/sculpt98/
```

Open `http://127.0.0.1:3058/sculpt98/` to check the production build under a subdirectory. To host it elsewhere, serve the contents of `dist/` as static files. Keep the directory structure and licence notices intact. Serve ES modules with JavaScript MIME types and use HTTPS for browser features that require it. No application server or account is required.

`npm run check` covers imports and assets, schemas, seeded reconstruction, geometry, materials, motion and exports. For browser checks, run the development server and open `/tests/popups.html` for the colour picker or `/tests/random.html` for generation, history and exports. The [test fixtures](tests/) also cover rendering, document recovery and resource disposal.

## Architecture

The editor uses vanilla JavaScript modules, a local copy of 98.css and Three.js r187. The shader extensions depend on this Three.js revision. React and React Three Fiber are dependencies of generated consumer projects only.

| Module | Responsibility |
| --- | --- |
| [Configuration](src/configuration/) and [randomisation](src/random/) | Validate versioned documents, adapt older settings and derive independent seed streams. |
| [Geometry](src/geometry/), [appearance](src/appearance/) and [animation](src/animation/) | Generate meshes and modifiers, define surfaces and lighting, and evaluate motion at a given time. |
| [Runtime](src/runtime/) | Reconstruct, render and dispose of a sculpture without the editor. |
| [Editor](src/editor/) | Manage input, undo transactions, the timeline and local presets. |
| [Exports](src/exports/) and [build scripts](scripts/) | Freeze snapshots, report fidelity, package code, bake assets and encode frames. Mediabunny muxes video. esbuild prepares browser bundles. |

## Browser status

Desktop Chromium is the verified path for this candidate. Reduced motion suppresses autoplay. Firefox, Safari/WebKit, physical mobile devices, native zoom and assistive technology still need release verification. Clipboard access, direct file opening, downloads and video encoding can vary by browser, policy and hardware.

## Licence and credits

Sculpt98 has no project licence yet. The third-party licences below apply to their respective components.

- [Three.js](THREE-LICENSE.txt) and [98.css](src/vendor/LICENSE-98CSS.txt) use the MIT licence.
- The bundled MS Sans Serif [regular](src/vendor/LICENSE-font-regular.txt) and [bold](src/vendor/LICENSE-font-bold.txt) FontStructions by lou use CC BY-SA 3.0.
- [Mediabunny](licenses/mediabunny.txt) uses MPL 2.0. The build includes its licence and the exact source package location.
- [React Three Fiber](licenses/react-three-fiber.txt) uses the MIT licence. Exported code packages include notices for their bundled dependencies.
