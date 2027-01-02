# Source architecture

This extraction preserves the original classic JavaScript execution order. The build concatenates the listed files into the original inline script. It does not convert the project to ES modules or change simulation equations. Global state and cross-component dependencies therefore remain.

| File | Responsibility |
| --- | --- |
| `assets/model-data.js` | Original `META`: encoded coarse and render meshes, patch topology, weights, rest lengths, gland data and subdivision maps. |
| `src/shared/math.js` | Base64 decoders and clamp. |
| `src/physics/state.js` | Rest coordinates `V0_REST`, pose-dependent reference `V0`, positions `X`, velocities `V`, topology and rib parameters. |
| `src/physics/patch.js` | `initPatch`, adipose density, gland distribution and rest-length updates, caches and two patch instances. |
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
| `src/input/shake-pad.js` | Pointer events, camera-aligned 3D shake and continuous acceleration easing. |
| `src/input/animation.js` | Six-DOF torso trajectories, numerical time derivatives, coordinate transforms and per-node non-inertial forces. |
| `src/app/state.js` | Application controls and runtime state. |
| `src/app/i18n.js` | Japanese/English strings, browser language detection, saved preference and dynamic message localization. |
| `src/app/ui.js` | DOM bindings, view modes, interaction and arm pose controls. |
| `src/app/main.js` | Frame loop, 12 physics substeps per rendered frame, display and HUD. |
| `src/app-shell.html`, `src/style.css` | HTML shell and styles. |

The build order is authoritative in `scripts/source-order.json`. Some functions refer to later global definitions (e.g., the solver calls `BRA` at runtime); loading files arbitrarily is not supported. The nominal substep is `1/720 s`; the current loop executes 12 substeps per rendered frame rather than a wall-clock fixed-step accumulator, so effective simulation speed can vary with the rendering rate. Physics uses meters and seconds in the existing implementation.

## Revision (8) physics notes

The supplied source adds `applyPatchGlandFocus`, which interpolates gland rest positions, mass weights and radii at concentration values 0, 0.5 and 1, and recomputes duct and ligament rest lengths. `syncPatchParams` normalizes adipose and gland mass using nominal densities of 920 and 1040 kg/m³. For volume multiplier `s`, the gland volume is 0.30 times the nominal baseline breast volume times `s` below 1, and `s^0.55` above 1. Adipose volume is the remaining nominal volume, subject to a 15% minimum. The gland-focus mass redistribution changes the spatial weights, not the target total mass.

`patchStepGravity` accumulates signed tetrahedral volume-weighted gravity and volume-averaged hydrostatic forces into `bufGrav`, plus gland gravity into `bufFLGrav`. These forces are evaluated together with elastic forces in the velocity update, rather than pre-incrementing velocity. `applyExactFrameInertia` adds translational, Euler, centrifugal and Coriolis acceleration terms in the torso frame. The animation driver estimates derivatives of the shared six-DOF torso trajectory by centered finite differences. Acceleration clipping, animation transitions, fixed physics timestep and sensor approximations mean this is not a claim of exact world-space equivalence for every motion. The shake pad now uses camera-right and camera-up vectors in three dimensions.

The updated diagonal-stiffness integration uses a threshold of `h²k > 0.22m` for its effective-mass correction. The local edge/face piercing correction chooses the inward-piercing endpoint, and targeted Laplacian unfolding is enabled for external rigid contacts. The existing bilateral contact solver and global volume projection are retained. This is a discrete approximation, not volumetric FEM or a guaranteed continuous non-penetration solver.

## Revision (9) physics notes

The adipose density control accepts 300–2000 kg/m³ (default 920). `applyPatchFatDensity` updates both patches and invalidates the density-dependent parameter cache without resetting the effective volume target. `syncPatchParams` computes the adipose mass from the selected density times adipose volume; gland density remains 1040 kg/m³. `patchStepGravity` uses the selected density for its gravity and hydrostatic terms. The frame-loop damping scale now uses `sizeScale * (fatDensity / RHO_FAT)`. The density presets are 500, 920 and 1500 kg/m³. This imports the supplied model without independently changing its physical assumptions.

## Revision (10) physics notes

For pinned chest-wall rim triangles, the piercing correction retains the inward-endpoint-to-outward-side rule. For fully dynamic interior triangles, it selects the endpoint with the smaller absolute signed distance and moves it toward the opposite side, with an opposing weighted triangle correction. Interior intersections now participate in targeted 1-ring Laplacian unfolding even without external obstacles; rim-involving pairs are excluded from that smoothing unless `allowLaplacian` is enabled. Active pointer touch is included in the rigid-contact condition, and large touch-spring displacements are saturated with the supplied tanh expression (cap parameter `0.065 * p._sLin`).

Glass re-projection in the affected late contact stages is limited to 6 mm per application. Bilateral contact now also runs anti-fold, sliver rescue and edge strain correction before another fixture/rib projection. The torso kinematics clamp individual angular velocity and acceleration components to ±14 rad/s and ±120 rad/s². These are the supplied discrete stabilization changes, not a continuous non-penetration guarantee.

## Revision (11) physics notes

The frame-loop damping uses `m = sizeScale * fatDensity / RHO_FAT` and `D = max(0.34, m^-0.76)` for `m > 1` (otherwise 1). The relative-velocity decay coefficient is `11.2 * firmDamp * (0.18 + 0.82 * D)`. The high-frequency velocity-Laplacian coefficient is `0.062 * max(0.28, effMScale^-0.78)` for `effMScale > 1`, otherwise 0.062, with the existing edge-weight stability cap retained. These are empirical damping adjustments, not a proof of constant modal damping ratios.

Skin tension beyond the toe region now uses `24 * ex^2 + 120 * max(0, ex-0.24)^2`, with corresponding stiffness and damping changes. The toe threshold and maximum stretch ratio increase with size. For size multipliers above 1, the volume projection weights blend from `wIn15` toward `0.40 + 0.60*wIn`, reaching the latter at 2.2×. The sliver threshold uses local rest scale, anti-fold velocity absorption scales with correction distance, and the self-contact base distance is capped at 6.8 mm.

The updated contact paths use bit flags for side fixtures, front glass, arm, rib and self-contact (1, 2, 4, 8, 16), and the final velocity damping branch counts distinct set bits instead of counting repeated projection passes. Revision (12) completes the bitmask conversion: rod contact sets bit 32, and a rod hit followed by rib projection sets bits 32 | 8 (40). Repeated rod projections therefore do not create additional contact categories or alias the self-contact bit (16). Late stabilization is gated by self-contact, rigid contact or folds, rather than by any positional correction alone. These changes do not establish continuous non-penetration or experimentally validate damping.

## Model sizes

- Coarse body: 1,300 vertices, 2,458 triangles.
- Render body: 7,272 vertices, 14,088 triangles (excluding caps and additional visual objects).
- Each breast patch: 123 dynamic skin vertices, 436 edges, 401 bending hinges, 6 gland nodes and 15 duct edges.

The tests execute the original solver with garment support disabled and rest-pose collision capsules, for thirteen conditions, including 3.2× volume supine and torso-driven walking, static rod contact and both gland-focus endpoints, both adipose-density endpoints and a mid-run density change. They also check that the cached tissue masses sum to the specified target masses. Targeted regression checks cover edge/face piercing direction for interior and pinned-rim faces angular kinematics clipping, and the final contact-mask damping branch. They do not verify WebGL, sensor permissions, changing shoulder poses, garment rendering, or medical validity.

## Build and maintenance

`python3 scripts/build.py` produces `index.html` with byte-preserving concatenation. No minification, transpilation, CDN changes or runtime module fetches are introduced. The application remains a single HTML file plus the existing external Three.js dependency. Do not manually edit `index.html`; edit its inputs and rebuild. The physics, rig and rendering blocks retain the supplied v14.36 updates through revision (11); the release-only integration restores bilingual UI, attribution and the previous sensor filter. The solver is not a guaranteed continuous non-penetration method.

UI strings are centralized in `src/app/i18n.js`. Static elements use `data-i18n`; dynamic messages use `setUIMessage(element, key, params)` to retain their current meaning when the locale changes. Language changes do not recreate the simulation or reset control values.
