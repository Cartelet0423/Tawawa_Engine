# Source architecture

This extraction preserves the original classic JavaScript execution order. The build concatenates the listed files into the original inline script. It does not convert the project to ES modules or change simulation equations. Global state and cross-component dependencies therefore remain.

| File | Responsibility |
| --- | --- |
| `assets/model-data.js` | Original `META`: encoded coarse and render meshes, patch topology, weights, rest lengths, gland data and subdivision maps. |
| `src/shared/math.js` | Base64 decoders and clamp. |
| `src/physics/state.js` | Rest coordinates `V0_REST`, pose-dependent reference `V0`, positions `X`, velocities `V`, topology and rib parameters. |
| `src/physics/patch.js` | `initPatch`, caches and two patch instances. |
| `src/physics/solver.js` | Rib/arm projection, rod and fixture transforms, parameter caching, local self-intersection correction, `stepPatchV14_4`: gravity, gland/duct dynamics, ligaments, skin forces, damping, garment support and volume/contact projection. |
| `src/physics/contact.js` | Bilateral contact broad phase, vertex/triangle projection, gland-node repulsion and rigid-contact re-projection. |
| `src/rig/shoulder.js` | Hybrid DQS/LBS, clavicle/arm transforms, attachment movement, render vertices, Taubin geometry smoothing, non-dynamic vertex-normal smoothing and collision capsules. |
| `src/render/camera.js` | Orbit, pan, zoom and pointer dispatch. |
| `src/render/scene.js` | Renderer, scene, camera, lights, materials and contact shaders. |
| `src/render/body.js` | Body/cap geometry and subdivision data. |
| `src/render/subdivision.js` | Coarse-to-fine vertex mapping and incremental normal updates. |
| `src/render/anatomy.js` | Internal anatomy, contact plane and interaction marker visualization. |
| `src/render/bra.js` | Surface-bound garment geometry and shoulder anchor / cup functions used by physics. |
| `src/render/pasties.js` | Surface-bound tape visualization. |
| `src/input/sensors.js` | DeviceMotion, DeviceOrientation and Generic Sensor API; source arbitration, 4 Hz two-pole shake low-pass, 1 Hz gravity estimate and stale-input decay. |
| `src/input/shake-pad.js` | Pointer events and continuous acceleration easing. |
| `src/input/animation.js` | Effective acceleration and torso animation presets. |
| `src/app/state.js` | Application controls and runtime state. |
| `src/app/i18n.js` | Japanese/English strings, browser language detection, saved preference and dynamic message localization. |
| `src/app/ui.js` | DOM bindings, view modes, interaction and arm pose controls. |
| `src/app/main.js` | Frame loop, 12 physics substeps per rendered frame, display and HUD. |
| `src/app-shell.html`, `src/style.css` | HTML shell and styles. |

The build order is authoritative in `scripts/source-order.json`. Some functions refer to later global definitions (e.g., the solver calls `BRA` at runtime); loading files arbitrarily is not supported. The nominal substep is `1/720 s`; the current loop executes 12 substeps per rendered frame rather than a wall-clock fixed-step accumulator, so effective simulation speed can vary with the rendering rate. Physics uses meters and seconds in the existing implementation.

## Revision (5) physics notes

Surface gravity is now applied directly as `0.78 * wIn * _gravScale * g` to skin-node velocities and `_gravScale * g` to gland-node velocities. The previous explicit hydrostatic redistribution is removed; global volume projection remains. These are implementation-specific approximations, not an exact continuum pressure solution. For volume multiplier `s`, skin rest lengths scale with `cbrt(s)`; above unit size the gland length scale is `s^0.25`. Bilateral soft-contact onset is 1.2 mm and hard clearance is 0.3 mm. These changes are imported verbatim from the supplied source.

## Model sizes

- Coarse body: 1,300 vertices, 2,458 triangles.
- Render body: 7,272 vertices, 14,088 triangles (excluding caps and additional visual objects).
- Each breast patch: 123 dynamic skin vertices, 436 edges, 401 bending hinges, 6 gland nodes and 15 duct edges.

The tests execute the original solver with garment support disabled and rest-pose collision capsules, for eight conditions, including 3.2× volume supine and walk-force cases and static rod contact. They do not verify WebGL, sensor permissions, changing shoulder poses, garment rendering, or medical validity.

## Build and maintenance

`python3 scripts/build.py` produces `index.html` with byte-preserving concatenation. No minification, transpilation, CDN changes or runtime module fetches are introduced. The application remains a single HTML file plus the existing external Three.js dependency. Do not manually edit `index.html`; edit its inputs and rebuild. The physics, rig and rendering blocks are preserved from the supplied v14.36 revision (5); the release-only integration restores bilingual UI, attribution and the previous sensor filter. The solver is not a guaranteed continuous non-penetration method.

UI strings are centralized in `src/app/i18n.js`. Static elements use `data-i18n`; dynamic messages use `setUIMessage(element, key, params)` to retain their current meaning when the locale changes. Language changes do not recreate the simulation or reset control values.
