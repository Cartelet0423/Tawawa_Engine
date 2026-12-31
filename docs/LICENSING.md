# Licensing and asset provenance — pre-publication checklist

This is a preparation package, not a final license grant. The owner must approve the software license and confirm the original mesh attribution before making the repository public.

## Software

The newly separated source files retain the supplied implementation. A possible choice for the code is MIT; if the owner intends Creative Commons licensing instead, confirm the exact variant and scope first. No root `LICENSE` is installed automatically because the owner has not unambiguously specified the code license or copyright holder.

## Mesh and model data

The supplied HTML includes no explicit source attribution for `META`. Two meshes were available during development; their GLB metadata reports the following:

| Candidate | Attribution and source | Reported license |
| --- | --- | --- |
| `basemash_female_facetypec.glb` | HyeonE, [basemash_female_facetypeC](https://sketchfab.com/3d-models/basemash-female-facetypec-1d2ccc938e2445098d4077130d7ef8d3) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `female-base-mesh-base_female.glb` | Innerscene Corp, [innerscene.com](https://innerscene.com/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

These are candidates only, not established sources of the current embedded geometry. Confirm which original mesh (or combination of meshes) was used, any additional assets, and the actual modifications. Record the verified attribution and license in a public `NOTICE.md` or equivalent before release. Do not apply a code license to third-party mesh data. The generated HTML contains both code and data; both sets of notices must cover that distribution as well.

## Dependencies

- Three.js r128, loaded from [cdnjs](https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js). Upstream project: [mrdoob/three.js](https://github.com/mrdoob/three.js), MIT license. The library is referenced remotely, not copied into this package.

## Before public release

1. Confirm the copyright holder and exact source-code license; add the approved license text at the repository root.
2. Confirm the mesh source and any other third-party material; add actual credit, license links and change descriptions. Include the applicable notices in the HTML distribution (via the source shell, then rebuild).
3. Remove or update the pending-release notes in both READMEs and this document.
4. Check the demo on desktop and mobile over HTTPS, including motion permissions and WebGL rendering.
