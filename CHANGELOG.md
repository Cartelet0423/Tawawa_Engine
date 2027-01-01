# Changelog

## 2027-01-01 — v14.36 revision (7)

- Import the supplied gravity update: signed tetrahedral volume-weighted adipose gravity and volume-averaged hydrostatic pressure, with the mean pressure contribution subtracted from surface forces.
- Retain direct gland gravity, the existing volume projection, shoulder-strap fix, contact solver, UI and sensor filtering.

## 2027-01-01 — v14.36 shoulder strap update

- Import the supplied shoulder-strap rendering correction: anchor the front strap to the live cup apex, reduce skin offset from 3.8 mm to 2.4 mm, and relax the front span against sampled skin tangent planes. Smooth the front-span normals.
- Preserve all simulation equations, contact geometry, shoulder rig, UI and sensor filtering from revision (5).

## 2027-01-01 — v14.36 revision (5)

- Import the supplied `openoppai_v14_36_optimized (5).html` without changing its simulation equations.
- Restore tighter skin rest-length scaling, size-dependent surface curvature/bending response and small-volume limits; revise gland scaling, ligament damping and compressive skin stiffness.
- Replace the previous hydrostatic redistribution with weighted nodal gravity and the existing global volume projection.
- Narrow bilateral skin-contact onset from 8 mm to 1.2 mm and gland padding from 10 mm to 2 mm (before size scaling); tighten the broad-phase margin and contact clearance.
- Retain the existing release UI, sensor filtering, mesh attribution and build structure. No changes to arm rig, rod handling or rendering.


## 2027-01-01 — v14.36 source refresh

- Import the supplied `openoppai_v14_36_optimized (4).html` implementation, including local self-collision correction, anti-fold and sliver-triangle handling, rod interaction, world-fixed contact fixtures, tissue firmness and updated rendering.
- Preserve the supplied physics, shoulder rig, collider geometry and animation presets; no collision solver from the intermediate experimental ChatGPT builds is merged.
- Extend Japanese/English UI to new controls and retain the previously released time-based sensor filter.
- Refresh documentation, license notices, deterministic Pages build and headless smoke tests.

The smoke tests check finite states, positive patch volumes and bounded displacement; they do not certify absence of penetration or real-time performance in browsers.
