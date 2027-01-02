# Tawawa Engine

[**Live demo (GitHub Pages)**](https://cartelet0423.github.io/Tawawa_Engine/)

An anatomically inspired, interactive breast soft-tissue physics simulator for the web.

An independent project inspired by the [OpenOPPAI initiative](https://openoppai.com/). It is not an official OpenOPPAI implementation.

[日本語 README](README.ja.md) · [Source map](docs/ARCHITECTURE.md) · [Asset and license information](docs/LICENSING.md)

## Features

- Real-time, surface-based soft-tissue dynamics with internal gland nodes, duct springs and Cooper's ligament constraints.
- Adjustable tissue volume, adipose density (300–2000 kg/m³, default 920), firmness and gland mass distribution (dispersed to tip-focused), ligament elongation and progressive ligament failure.
- Standing, supine, prone, side-lying and zero-gravity poses; torso-driven motion presets, camera-aligned 3D shake input and device motion input.
- Shoulder and upper-arm articulation using hybrid dual-quaternion / linear blend skinning, coupled to breast attachment positions and arm collision capsules.
- Bilateral breast contact, local self-intersection correction, direct pointer interaction, world-fixed glass plates and a movable rod with adjustable diameter, orientation and friction.
- Adjustable garment support and gathering, with a surface-bound garment visualization; skin, grid, X-ray and wireframe views.

## Run the demo

Open [`index.html`](index.html) in a modern WebGL-capable browser, or serve the repository locally:

```sh
python3 -m http.server 8000
```

Visit `http://localhost:8000/`. The demo loads Three.js r128 from cdnjs; an internet connection is required to load that dependency. Device motion input may require HTTPS or localhost, a supported device and permission. The interface supports Japanese and English. Auto mode follows the browser’s preferred languages (English fallback); choose a language in View → Language to override it. The selection is saved locally when browser storage is available.

Device motion input uses a time-based two-pole low-pass filter (4 Hz combined cutoff) for shake acceleration and a separate 1 Hz gravity estimate.

## Source and build

The source is split by responsibility. The root `index.html` is the generated, single-file application used for GitHub Pages. Edit the source files rather than the generated HTML.

```text
src/
  physics/   # patch initialization, forces, integration, contact
  rig/       # shoulder and upper-arm articulation
  render/    # camera, scene, skin, anatomy and garment rendering
  input/     # sensors, virtual shake pad, animation drivers
  app/       # UI state, controls and frame loop
  shared/    # numerical and data-decoding helpers
  app-shell.html
  style.css
assets/      # embedded mesh and precomputed model data
scripts/     # deterministic HTML build and load order
tests/      # headless physics smoke tests
```

No package installation or bundler is required for the build. Use Python 3 and Node.js 22 (or a compatible Node version for tests):

```sh
python3 scripts/build.py
python3 scripts/build.py --check
node tests/physics.test.cjs
node tests/sensors.test.cjs
node tests/i18n.test.cjs
```

Commit the updated source and rebuilt `index.html` together. See [architecture](docs/ARCHITECTURE.md) for dependencies and initialization order.

## Model and limitations

The solver uses a coarse surface mesh with sparse internal mass nodes and force/position constraints; rendering uses a separate, higher-resolution mesh. It is not a volumetric finite-element solver. The model includes heuristic constitutive forces, approximate contact, global patch-volume projection and numerical damping. It has not been validated against clinical measurements, and does not model local tissue volume conservation or detailed gland deformation. The volume HUD is a nominal reference plus the simulated volume change, not an absolute geometric measurement. This project is a simulation experiment, not a medical device.

## Contributing and licensing

Issues and pull requests are welcome. Describe the behavior being changed, include a reproducible test or comparison where possible, and regenerate `index.html` when changing sources.

### Asset credits

Body mesh adapted from [basemash_female_facetypeC](https://sketchfab.com/3d-models/basemash-female-facetypec-1d2ccc938e2445098d4077130d7ef8d3) by [HyeonE](https://sketchfab.com/shindh0021), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modified and processed for the simulation (cropped torso geometry, simulation/rendering mesh preparation and rigging).

The software is released under the [MIT License](LICENSE). The adapted body mesh and derived mesh data remain under CC BY 4.0. See [licensing details](docs/LICENSING.md).
