# Changelog

## 2027-01-02 — v14.36 revision (12)

- Import the supplied two-line rod-contact bitmask correction: assign rod contact bit 32 and use 40 (32 | 8) for combined rod/rib contact.
- Extend regression checks for repeated rod contact and mixed contact masks; retain all other application source modules unchanged.

## 2027-01-02 — v14.36 revision (11)

- Import the supplied oscillation-damping adjustment: stronger mass-dependent reduction of global and relative velocity damping, and mass-scaled high-frequency velocity Laplacian weights.
- Revise skin tensile strain stiffening to a two-stage quadratic response and increase size-dependent toe strain and stretch limit.
- Blend volume-projection weights with size, use local rest-area thresholds for sliver rescue, cap self-contact thickness, and scale anti-fold velocity absorption by correction distance.
- Track contact categories by bitmask in the updated contact paths and gate late stabilization on actual self-contact, rigid contact or folds. Retain the supplied rod increment path unchanged.
- Preserve release localization, sensor filtering and rendering; align smoke-test damping with the frame loop and check the contact-mask damping branch.

## 2027-01-02 — v14.36 revision (10)

- Import the supplied self-intersection regression fixes: separate pinned-rim and interior edge/face piercing correction; enable targeted interior Laplacian unfolding without rigid obstacles.
- Limit large pointer spring displacements and classify active touch as a contact condition.
- Limit glass re-projection to 6 mm per application; add anti-fold, sliver rescue and strain limiting after bilateral contact.
- Clamp body-frame angular velocity and angular acceleration components to ±14 rad/s and ±120 rad/s².
- Retain the release UI, sensor filter, assets and other source modules; add targeted headless regression checks.

## 2027-01-02 — v14.36 revision (9)

- Import the supplied adjustable adipose density control (300–2000 kg/m³, default 920; presets 500, 920, 1500).
- Preserve the supplied density-dependent mass cache, gravity/hydrostatic terms and damping scaling without independent physics changes.
- Add Japanese/English labels, update documentation and extend headless tests to density endpoints and a mid-run change. Retain all existing release-only integrations.

## 2027-01-02 — v14.36 revision (8)

- Import the supplied `openoppai_v14_36_optimized (15).html` physics, visualization and motion updates.
- Add adjustable gland concentration (dispersed, standard, tip-focused), with updated gland rest positions, mass, radii and ligament/duct rest lengths.
- Normalize fat and gland masses using nominal tissue densities of 920 and 1040 kg/m³; integrate gravity, hydrostatic and non-inertial forces together with elastic forces.
- Update the thresholded diagonal-stiffness integrator and local self-collision correction; restrict targeted Laplacian unfolding to external rigid-contact cases.
- Derive animation forces from a shared six-degree-of-freedom torso trajectory, including translational, Euler, centrifugal and Coriolis terms; use a camera-aligned 3D shake pad.
- Localize the new controls, retain the existing sensor filter and asset attribution, and extend the headless checks to gland-distribution endpoints and mass normalization.
- Preserve the supplied model data, rig, bilateral contact implementation, garment rendering and material parameters without independent physics changes.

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
