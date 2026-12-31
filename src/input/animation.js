function computeAnimationForces(t) {
  const cX = Math.cos(state.poseRotX), sX = Math.sin(state.poseRotX);
  const cZ = Math.cos(state.poseRotZ), sZ = Math.sin(state.poseRotZ);
  let gBase = [-state.gMag * cX * sZ, -state.gMag * cX * cZ, state.gMag * sX];
  if (state.sensorOn && state.sensorTilt && state.sCount > 3 && state.sGravityValid) {
    const gm = Math.hypot(state.sGrav[0], state.sGrav[1], state.sGrav[2]) || 9.81;
    const sc = 9.81 / gm;
    gBase = [state.sGrav[0]*sc, state.sGrav[1]*sc, state.sGrav[2]*sc];
  }

  let axL = 0, ayL = 0, azL = 0;
  let axR = 0, ayR = 0, azR = 0;
  let vx = 0, vy = 0, vz = 0, rx = 0, ry = 0, rz = 0;

  if (state.anim === 'walk') {
    // Relaxed natural walk (1.15 Hz stride -> clear bounce on every step!)
    const w = 2 * Math.PI * 1.15;
    const s1 = Math.sin(w * t), c1 = Math.cos(w * t);
    const sH = Math.sin(0.5 * w * t);
    ayL = 6.2 * s1 + 1.8 * sH;
    ayR = 6.2 * s1 - 1.8 * sH;
    axL = axR = 2.6 * sH;
    azL = 2.0 * c1; azR = -2.0 * c1;
    vy = -0.010 * s1; vx = -0.006 * sH; ry = 0.05 * sH; rz = 0.03 * sH;
  } else if (state.anim === 'run') {
    // Relaxed jog (1.65 Hz -> clear float & landing bounce!)
    const freq = 1.65, w = 2 * Math.PI * freq;
    const ph = (t * freq) % 1.0;
    const imp = ph < 0.20 ? -18.5 * Math.sin((ph / 0.20) * Math.PI) : 5.2;
    const alt = Math.sin(0.5 * w * t);
    ayL = imp + 3.0 * alt;
    ayR = imp - 3.0 * alt;
    axL = axR = 3.5 * alt;
    azL = 4.0 * alt; azR = -4.0 * alt;
    vy = 0.018 * Math.sin(w * t); rx = 0.05; ry = 0.09 * alt; rz = 0.045 * alt;
  } else if (state.anim === 'jump') {
    // Jump with generous 0.90s dwell after landing so all 3-4 damped bounces play out cleanly!
    const period = 1.60;
    const ph = (t % period) / period;
    let ay = 0, yVis = 0;
    if (ph < 0.08) {
      const u = ph / 0.08;
      ay = -11.0 * Math.sin(u * Math.PI);
      yVis = -0.014 * Math.sin(u * Math.PI);
    } else if (ph < 0.34) {
      const u = (ph - 0.08) / 0.26;
      ay = 9.81; // 0G airtime!
      yVis = 0.058 * 4.0 * u * (1.0 - u);
    } else if (ph < 0.44) {
      const u = (ph - 0.34) / 0.10;
      ay = -24.0 * Math.sin(u * Math.PI); // Crisp landing impact
      yVis = -0.020 * Math.sin(u * Math.PI);
    } else {
      // Free dwell phase (0.90s): pure elastic after-bounce!
      ay = 0; yVis = 0;
    }
    ayL = ayR = ay;
    vy = yVis;
  } else if (state.anim === 'stairs') {
    // Distinct left/right alternating step impacts (1.25s full cycle = 0.625s per step!)
    const period = 1.25;
    const phL = (t % period) / period;
    const phR = ((t + period * 0.5) % period) / period;
    const stepImp = p => p < 0.14 ? -20.0 * Math.sin((p / 0.14) * Math.PI) : 0.0;
    ayL = stepImp(phL) + 0.30 * stepImp(phR);
    ayR = stepImp(phR) + 0.30 * stepImp(phL);
    const s = Math.sin(2 * Math.PI * t / period);
    axL = axR = 3.2 * s;
    azL = 3.0 * s; azR = -3.0 * s;
    vy = -0.012 * Math.abs(Math.cos(Math.PI * t / period));
    rz = 0.055 * s; ry = 0.065 * s; rx = 0.04;
  } else if (state.anim === 'twist') {
    // Deliberate 1.50s torso twist so inertia wave visibly swings through at turnaround!
    const w = 2 * Math.PI / 1.50;
    const s = Math.sin(w * t), c = Math.cos(w * t);
    // Sharpen turnaround slightly with sin + 0.3*sin(3wt)
    const jerk = Math.sin(w * t) - 0.25 * Math.sin(3 * w * t);
    axL = axR = 12.0 * jerk;
    azL = -5.0 * jerk; azR = +5.0 * jerk;
    ayL = 2.8 * c; ayR = -2.8 * c;
    ry = -0.25 * s; vx = -0.018 * s; rz = -0.06 * s;
  } else if (state.anim === 'breath') {
    const w = 2 * Math.PI / 4.2;
    const s = Math.sin(w * t);
    ayL = ayR = 2.2 * s;
    azL = azR = 1.8 * s;
    vy = 0.007 * s; rx = -0.03 * s;
  }

  // Hardware sensor shake
  if (state.sensorOn && state.sCount > 0) {
    axL += state.sLin[0]; axR += state.sLin[0];
    ayL += state.sLin[1]; ayR += state.sLin[1];
    azL += state.sLin[2]; azR += state.sLin[2];
    vx += clamp(-state.sLin[0] * 0.0008, -0.025, 0.025);
    vy += clamp(-state.sLin[1] * 0.0008, -0.025, 0.025);
    vz += clamp(-state.sLin[2] * 0.0008, -0.025, 0.025);
  }

  // Virtual shake pad acceleration & torso shift are integrated continuously inside the 720 Hz substep loop

  return {
    gL: [clamp(gBase[0]+axL, -42, 42), clamp(gBase[1]+ayL, -48, 48), clamp(gBase[2]+azL, -42, 42)],
    gR: [clamp(gBase[0]+axR, -42, 42), clamp(gBase[1]+ayR, -48, 48), clamp(gBase[2]+azR, -42, 42)],
    visPos: [vx, vy, vz],
    visRot: [rx, ry, rz]
  };
}

