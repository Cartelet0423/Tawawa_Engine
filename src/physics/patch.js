function initPatch(p) {
  const inner = new Int32Array(p.inner);
  const nIn = inner.length;
  const inner3 = new Int32Array(nIn);
  for (let i = 0; i < nIn; i++) inner3[i] = inner[i] * 3;
  const g2l = new Int32Array(nVerts).fill(-1);
  for (let i = 0; i < nIn; i++) g2l[inner[i]] = i;
  const F_patch = new Int32Array(p.F_patch.flat());
  const edges = new Int32Array(p.edges.flat());
  const hinges = new Int32Array(p.hinges.flat());
  const lobes0 = new Float64Array(p.lobes0.flat());
  let meanArea0 = 0;
  for (let i = 0; i < nIn; i++) meanArea0 += p.area_in[i];
  meanArea0 /= Math.max(1, nIn);

  // Precomputed flat index arrays for hot loops
  const nFP = (F_patch.length / 3) | 0;
  const fA3 = new Int32Array(nFP), fB3 = new Int32Array(nFP), fC3 = new Int32Array(nFP);
  const fLa = new Int32Array(nFP), fLb = new Int32Array(nFP), fLc = new Int32Array(nFP);
  for (let k = 0; k < nFP; k++) {
    const a = F_patch[k * 3], b = F_patch[k * 3 + 1], c = F_patch[k * 3 + 2];
    fA3[k] = a * 3; fB3[k] = b * 3; fC3[k] = c * 3;
    fLa[k] = g2l[a]; fLb[k] = g2l[b]; fLc[k] = g2l[c];
  }
  const nE = edges.length >> 1;
  const eU3 = new Int32Array(nE), eV3 = new Int32Array(nE);
  const eLu = new Int32Array(nE), eLv = new Int32Array(nE);
  const inEList = [];
  for (let k = 0; k < nE; k++) {
    const u = edges[k * 2], v = edges[k * 2 + 1];
    eU3[k] = u * 3; eV3[k] = v * 3;
    const lu = g2l[u], lv = g2l[v];
    eLu[k] = lu; eLv[k] = lv;
    if (lu >= 0 && lv >= 0) inEList.push(u * 3, v * 3, lu, lv);
  }
  const nInE = inEList.length >> 2;
  const inEU3 = new Int32Array(nInE), inEV3 = new Int32Array(nInE);
  const inELu = new Int32Array(nInE), inELv = new Int32Array(nInE);
  for (let k = 0; k < nInE; k++) {
    inEU3[k] = inEList[k * 4]; inEV3[k] = inEList[k * 4 + 1];
    inELu[k] = inEList[k * 4 + 2]; inELv[k] = inEList[k * 4 + 3];
  }

  const nH = hinges.length >> 2;
  const hU3 = new Int32Array(nH), hV3 = new Int32Array(nH), hO03 = new Int32Array(nH), hO13 = new Int32Array(nH);
  const hLu = new Int32Array(nH), hLv = new Int32Array(nH), hLo0 = new Int32Array(nH), hLo1 = new Int32Array(nH);
  const dot0 = new Float64Array(nH);
  const dot0Cap = new Float64Array(nH);
  const minDotArr = new Float64Array(nH);
  const imfBendMul = new Float64Array(nH);
  for (let hi = 0; hi < hinges.length; hi += 4) {
    const idx = hi >> 2;
    const hu = hinges[hi], hv = hinges[hi + 1], ho0 = hinges[hi + 2], ho1 = hinges[hi + 3];
    const u3 = hu * 3, v3 = hv * 3, o03 = ho0 * 3, o13 = ho1 * 3;
    hU3[idx] = u3; hV3[idx] = v3; hO03[idx] = o03; hO13[idx] = o13;
    hLu[idx] = g2l[hu]; hLv[idx] = g2l[hv]; hLo0[idx] = g2l[ho0]; hLo1[idx] = g2l[ho1];
    const ex = V0[v3] - V0[u3], ey = V0[v3 + 1] - V0[u3 + 1], ez = V0[v3 + 2] - V0[u3 + 2];
    const a0x = V0[o03] - V0[u3], a0y = V0[o03 + 1] - V0[u3 + 1], a0z = V0[o03 + 2] - V0[u3 + 2];
    const a1x = V0[o13] - V0[u3], a1y = V0[o13 + 1] - V0[u3 + 1], a1z = V0[o13 + 2] - V0[u3 + 2];
    const c0x = ey * a0z - ez * a0y, c0y = ez * a0x - ex * a0z, c0z = ex * a0y - ey * a0x;
    const c1x = a1y * ez - a1z * ey, c1y = a1z * ex - a1x * ez, c1z = a1x * ey - a1y * ex;
    const l0 = Math.sqrt(c0x * c0x + c0y * c0y + c0z * c0z) || 1e-12;
    const l1 = Math.sqrt(c1x * c1x + c1y * c1y + c1z * c1z) || 1e-12;
    const d0h = clamp((c0x * c1x + c0y * c1y + c0z * c1z) / (l0 * l1), -1, 1);
    dot0[idx] = d0h;
    dot0Cap[idx] = Math.min(0.88, d0h);
    const isImf = 0.5 * (V0[u3 + 1] + V0[v3 + 1]) < -0.018;
    imfBendMul[idx] = isImf ? 0.10 : 1.0;
    if (isImf) {
      minDotArr[idx] = -0.86;
    } else {
      const restAng = Math.acos(d0h);
      const maxAng = Math.min(2.18, Math.max(0.908, restAng + 0.454));
      minDotArr[idx] = Math.cos(maxAng);
    }
  }
  const wIn = new Float64Array(p.w_in);
  const wIn15 = new Float64Array(nIn);
  const kCollar = new Float64Array(p.k_collar);
  const wNipple = new Float64Array(p.w_nipple);
  const nippleIdxList = [], collarIdxList = [];
  const ribClear = new Float64Array(nIn);
  const imfV = new Uint8Array(nIn);
  for (let i = 0; i < nIn; i++) {
    wIn15[i] = wIn[i] * Math.sqrt(wIn[i]);
    if (wNipple[i] > 1e-4) nippleIdxList.push(i);
    if (kCollar[i] > 1e-4) collarIdxList.push(i);
    const vi = inner3[i];
    const x = V0[vi], y = V0[vi + 1], z = V0[vi + 2];
    imfV[i] = (y < -0.022) ? 1 : 0;
    const Rx = Math.max(0.05, RIB_P[0] + RIB_P[1] * y);
    const Rz = Math.max(0.04, RIB_P[2] + RIB_P[3] * y);
    const Zc = RIB_P[4] + RIB_P[5] * y;
    const ux = x / Rx, uz = (z - Zc) / Rz, r = Math.sqrt(ux * ux + uz * uz) || 1e-12;
    const gx = ux / (Rx * r), gz = uz / (Rz * r);
    const gy = -(ux * ux * RIB_P[1] / Rx + uz * uz * RIB_P[3] / Rz + uz * RIB_P[5] / Rz) / r;
    const d0 = (r - 1.0) / (Math.sqrt(gx * gx + gy * gy + gz * gz) || 1e-12);
    ribClear[i] = Math.min(0.002, d0 - 0.0005);
  }
  return {
    side: p.side, apexIdx: p.apex_idx, inner, inner3, nIn, g2l, F_patch,
    nFP, fA3, fB3, fC3, fLa, fLb, fLc,
    nE, eU3, eV3, eLu, eLv, nInE, inEU3, inEV3, inELu, inELv,
    nH, hU3, hV3, hO03, hO13, hLu, hLv, hLo0, hLo1,
    nippleIdx: new Int32Array(nippleIdxList),
    collarIdx: new Int32Array(collarIdxList),
    wIn, wIn15, kCollar,
    wEdge: new Float64Array(p.w_edge),
    edges, L0: new Float64Array(p.L0), hinges, dot0, dot0Cap, minDotArr, imfBendMul, ribClear, imfV,
    vol0: p.vol0, massSkin: new Float64Array(p.mass_skin), meanArea0,
    G_base0: new Float64Array(p.G_base),
    G_base: new Float64Array(p.G_base),
    lobes0Rest: new Float64Array(lobes0),
    lobes0, lp: new Float64Array(lobes0), lvel: new Float64Array(6 * 3),
    lobeMass: new Float64Array(p.lobe_mass), lobeRadius: new Float64Array(p.lobe_radius),
    ductEdges: new Int32Array(p.duct_edges.flat()), L0_ducts: new Float64Array(p.L0_ducts),
    nl1: new Int32Array(p.nl1), nl2: new Int32Array(p.nl2),
    L0_c1: new Float64Array(p.L0_c1), L0_c2: new Float64Array(p.L0_c2),
    cutOrder: new Float64Array(p.cut_order),
    wNipple, L0_nipple: new Float64Array(p.L0_nipple),
    H0_in: new Float64Array(p.H0_in), lastVol: p.vol0,
    bufGrav: new Float64Array(nIn * 3), bufAreaN: new Float64Array(nIn * 3),
    bufFI: new Float64Array(nIn * 3),
    bufKDiag: new Float64Array(nIn), bufFL: new Float64Array(6 * 3), bufKL: new Float64Array(6),
    bufMEff: new Float64Array(nIn), bufXPrev: new Float64Array(nIn * 3),
    bufDvAcc: new Float64Array(nIn * 3), bufDXf: new Float64Array(nIn * 3), bufGradV: new Float64Array(nIn * 3),
    // Per-parameter cached arrays (recomputed only when cooperStretch/cooperCut/sizeScale changes)
    _pStretch: -1, _pCut: -1, _pSize: -1,
    _cAlive: new Float64Array(nIn), _cL1_0: new Float64Array(nIn), _cL1Rest: new Float64Array(nIn),
    _cL2Rest: new Float64Array(nIn), _cLmax: new Float64Array(nIn), _cGelF: new Float64Array(nIn),
    _cCurvMem: new Float64Array(nIn), _cH0eff: new Float64Array(nIn),
    _cInvMGrav: new Float64Array(nIn), _cMEffConst: new Float64Array(nIn),
    _cLrEdge: new Float64Array(nE),
    _sLin: 1, _sGland: 1, _sGland3: 1, _sNipDuct: 1, _hydroScale: 1, _gravScale: 1,
    _volTarget: p.vol0, _stFactor: 1, _sLin15: 1, _gammaPos: 0, _gammaConc: 0,
    _toeStrain: 0.34, _maxPocket: 0.05
  };
}

const patchL = initPatch(META.patchL);
const patchR = initPatch(META.patchR);

