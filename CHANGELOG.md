# Changelog

## 2027-01-01 — v14.36 source refresh

- Import the supplied `openoppai_v14_36_optimized (4).html` implementation, including local self-collision correction, anti-fold and sliver-triangle handling, rod interaction, world-fixed contact fixtures, tissue firmness and updated rendering.
- Preserve the supplied physics, shoulder rig, collider geometry and animation presets; no collision solver from the intermediate experimental ChatGPT builds is merged.
- Extend Japanese/English UI to new controls and retain the previously released time-based sensor filter.
- Refresh documentation, license notices, deterministic Pages build and headless smoke tests.

The smoke tests check finite states, positive patch volumes and bounded displacement; they do not certify absence of penetration or real-time performance in browsers.
