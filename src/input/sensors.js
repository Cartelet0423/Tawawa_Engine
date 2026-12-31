function rotateScreenXY(x, y) {
  const ang = (screen.orientation && typeof screen.orientation.angle === 'number')
    ? screen.orientation.angle : (typeof window.orientation === 'number' ? window.orientation : 0);
  if (ang === 90)  return [y, -x];
  if (ang === 270 || ang === -90) return [-y, x];
  if (ang === 180) return [-x, -y];
  return [x, y];
}

// Two identical continuous-time poles; their combined -3 dB frequency is 4 Hz.
// Exact zero-order-hold update makes the time constants independent of sample rate.
const SENSOR_SHAKE_CUTOFF_HZ = 4;
const SENSOR_SHAKE_OMEGA = 2 * Math.PI * SENSOR_SHAKE_CUTOFF_HZ / Math.sqrt(Math.SQRT2 - 1);
const SENSOR_GRAVITY_OMEGA = 2 * Math.PI * 1.0;
const SENSOR_STALE_MS = 250;
const sensorFilter = { last: null, decayLast: null, stage: [0, 0, 0] };

function resetSensorFilter() {
  sensorFilter.last = null;
  sensorFilter.decayLast = null;
  sensorFilter.stage.fill(0);
  state.sCount = 0;
  state.sLin.fill(0);
  state.sGravityValid = false;
  state.prevOri = null;
  state.sensorSource = '';
}

function filterShake(target, dt) {
  const q = SENSOR_SHAKE_OMEGA * dt;
  const e = Math.exp(-q);
  const a = -Math.expm1(-q);
  for (let i = 0; i < 3; i++) {
    const old = sensorFilter.stage[i];
    // Exact response of two cascaded first-order filters to a held input.
    state.sLin[i] = e * state.sLin[i] + q * e * old + (a - q * e) * target[i];
    sensorFilter.stage[i] = e * old + a * target[i];
  }
}

function acceptsSensorSource(src, now) {
  // Do not interleave DeviceMotion and Generic Sensor readings. Orientation is fallback only.
  return !state.sensorSource || state.sensorSource === src ||
    (state.sensorSource === 'Orientation' && src !== 'Orientation') ||
    sensorFilter.last === null || now - sensorFilter.last > SENSOR_STALE_MS;
}

function feedAccelSample(src, gxRaw, gyRaw, gzRaw, lxRaw, lyRaw, lzRaw, now = performance.now()) {
  const hasG = [gxRaw, gyRaw, gzRaw].every(Number.isFinite);
  const hasL = [lxRaw, lyRaw, lzRaw].every(Number.isFinite);
  if ((!hasG && !hasL) || !Number.isFinite(now) || !acceptsSensorSource(src, now)) return;
  const restart = sensorFilter.last === null || state.sensorSource !== src || now - sensorFilter.last > SENSOR_STALE_MS;
  if (restart) {
    sensorFilter.stage.fill(0);
    state.sLin.fill(0);
    state.sGravityValid = false;
    state.sCount = 0;
  }
  const dt = restart ? 1 / 60 : Math.max(0, (now - sensorFilter.last) / 1000);
  sensorFilter.last = now;
  sensorFilter.decayLast = null;
  state.sensorSource = src;
  state.sCount++;

  let gx = 0, gy = 0, gz = 0, lx = 0, ly = 0, lz = 0;
  if (hasG) { [gx, gy] = rotateScreenXY(gxRaw, gyRaw); gz = gzRaw; }
  if (hasL) { [lx, ly] = rotateScreenXY(lxRaw, lyRaw); lz = lzRaw; }
  if (hasG) {
    // Motion APIs report gravity-inclusive acceleration; subtract measured linear acceleration
    // before estimating tilt. Orientation already supplies gravity alone.
    const removeLinear = hasL && src !== 'Orientation';
    const grav = [-(gx - (removeLinear ? lx : 0)), -(gy - (removeLinear ? ly : 0)), -(gz - (removeLinear ? lz : 0))];
    if (Math.hypot(...grav) > 0.1) {
      const alpha = state.sGravityValid ? -Math.expm1(-SENSOR_GRAVITY_OMEGA * dt) : 1;
      for (let i = 0; i < 3; i++) state.sGrav[i] += alpha * (grav[i] - state.sGrav[i]);
      state.sGravityValid = true;
    }
  }
  if (!hasL && hasG && state.sGravityValid) {
    // Fallback: remove the slow gravity estimate from total acceleration.
    lx = gx + state.sGrav[0]; ly = gy + state.sGrav[1]; lz = gz + state.sGrav[2];
  }
  const s = state.sensorSens;
  filterShake([lx, ly, lz].map(v => clamp(-v * s, -34, 34)), dt);
}

function decayStaleSensorInput(now) {
  if (!state.sensorOn || sensorFilter.last === null || now - sensorFilter.last <= SENSOR_STALE_MS) return;
  const from = sensorFilter.decayLast ?? sensorFilter.last + SENSOR_STALE_MS;
  filterShake([0, 0, 0], Math.max(0, (now - from) / 1000));
  sensorFilter.decayLast = now;
}

function onDeviceMotion(e) {
  if (!state.sensorOn) return;
  const ag = e.accelerationIncludingGravity;
  const al = e.acceleration;
  feedAccelSample('DeviceMotion', ag?.x ?? null, ag?.y ?? null, ag?.z ?? null,
    al?.x ?? null, al?.y ?? null, al?.z ?? null);
}

// Fallback: DeviceOrientation (gravity from beta/gamma + angular-flick impulse)
function onDeviceOrientation(e) {
  const now = performance.now();
  if (!state.sensorOn || !acceptsSensorSource('Orientation', now)) return;
  if (!Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return;
  const b = e.beta * Math.PI / 180;
  const g = e.gamma * Math.PI / 180;
  const gxRaw = 9.81 * Math.sin(g) * Math.cos(b);
  const gyRaw = 9.81 * Math.sin(b);
  const gzRaw = 9.81 * Math.cos(g) * Math.cos(b);
  let lx = 0, ly = 0, lz = 0;
  if (state.sensorSource === 'Orientation' && state.prevOri && now - state.prevOri.t <= SENSOR_STALE_MS) {
    const dt = Math.max(0.012, (now - state.prevOri.t) / 1000);
    lx = clamp((gxRaw - state.prevOri.gx) / dt * 0.45, -24, 24);
    ly = clamp((gyRaw - state.prevOri.gy) / dt * 0.45, -24, 24);
    lz = clamp((gzRaw - state.prevOri.gz) / dt * 0.45, -24, 24);
  }
  state.prevOri = { t: now, gx: gxRaw, gy: gyRaw, gz: gzRaw };
  feedAccelSample('Orientation', gxRaw, gyRaw, gzRaw, lx, ly, lz, now);
}

function stopSensor(messageKey) {
  state.sensorOn = false;
  if (state.watchTimer) { clearTimeout(state.watchTimer); state.watchTimer = null; }
  window.removeEventListener('devicemotion', onDeviceMotion);
  window.removeEventListener('deviceorientation', onDeviceOrientation);
  try { if (state.genAccel) state.genAccel.stop(); } catch (_) {}
  try { if (state.genLin) state.genLin.stop(); } catch (_) {}
  state.genAccel = null; state.genLin = null;
  resetSensorFilter();

  const btnS = document.getElementById('btn-sensor');
  const btnTop = document.getElementById('btn-sensor-top');
  const dotEl = document.getElementById('hud-dot');
  const statusEl = document.getElementById('sensor-status');
  setUIMessage(btnS, 'sensor.off');
  btnS.classList.remove('sensor-on');
  btnTop.classList.remove('sensor-on');
  dotEl.classList.remove('sensor', 'warn');
  statusEl.className = 'sensor-stat';
  setUIMessage(statusEl, messageKey || 'sensor.stopped');
}

async function toggleSensor() {
  if (state.sensorOn) { stopSensor('sensor.stopped'); return; }

  const statusEl = document.getElementById('sensor-status');
  const btnS = document.getElementById('btn-sensor');
  const btnTop = document.getElementById('btn-sensor-top');
  const dotEl = document.getElementById('hud-dot');

  // Check secure context upfront (Android Chrome blocks sensors on content:// or http://!)
  const proto = location.protocol;
  const isLocalBad = (proto === 'content:' || proto === 'file:' || !window.isSecureContext);

  // iOS 13+ permission request
  try {
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      const perm = await DeviceMotionEvent.requestPermission();
      if (perm !== 'granted') {
        statusEl.className = 'sensor-stat err';
        setUIMessage(statusEl, 'sensor.denied');
        return;
      }
    }
  } catch (err) {
    statusEl.className = 'sensor-stat err';
    setUIMessage(statusEl, 'sensor.permissionError', { error: err.message });
    return;
  }

  state.sensorOn = true;
  resetSensorFilter();
  setUIMessage(btnS, 'sensor.connecting');
  btnS.classList.add('sensor-on');
  btnTop.classList.add('sensor-on');
  dotEl.classList.add('sensor');
  statusEl.className = 'sensor-stat';
  setUIMessage(statusEl, 'sensor.trying', { proto, secure: window.isSecureContext });

  // 1) W3C DeviceMotion + DeviceOrientation
  window.addEventListener('devicemotion', onDeviceMotion);
  window.addEventListener('deviceorientation', onDeviceOrientation);

  // 2) Generic Sensor API (Chrome Android native!)
  let genErr = '';
  if (typeof Accelerometer !== 'undefined') {
    try {
      const acc = new Accelerometer({ frequency: 60 });
      let linLast = null;
      if (typeof LinearAccelerationSensor !== 'undefined') {
        try {
          const lin = new LinearAccelerationSensor({ frequency: 60 });
          lin.addEventListener('reading', () => { linLast = { xyz: [lin.x, lin.y, lin.z], time: performance.now() }; });
          lin.start();
          state.genLin = lin;
        } catch (_) {}
      }
      acc.addEventListener('reading', () => {
        if (!state.sensorOn) return;
        const now = performance.now();
        const xyz = linLast && now - linLast.time <= 100 ? linLast.xyz : [null, null, null];
        feedAccelSample('Accelerometer', acc.x, acc.y, acc.z, ...xyz, now);
      });
      acc.addEventListener('error', ev => { genErr = ev.error ? ev.error.name : 'Error'; });
      acc.start();
      state.genAccel = acc;
    } catch (e) {
      genErr = e.name || e.message;
    }
  }

  // 3) Watchdog after 1.3s: report exact Android block reason if 0 readings arrived!
  state.watchTimer = setTimeout(async () => {
    if (!state.sensorOn || state.sCount > 0) return;
    let permState = '';
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const p = await navigator.permissions.query({ name: 'accelerometer' });
        permState = p.state;
      }
    } catch (_) {}
    dotEl.classList.remove('sensor');
    dotEl.classList.add('warn');
    setUIMessage(btnS, 'sensor.noReadings');
    statusEl.className = 'sensor-stat err';
    if (isLocalBad) {
      setUIMessage(statusEl, 'sensor.localBlocked', { proto, secure: window.isSecureContext });
    } else if (permState === 'denied' || genErr === 'NotAllowedError') {
      setUIMessage(statusEl, 'sensor.browserBlocked');
    } else {
      setUIMessage(statusEl, 'sensor.noResponse', { proto, permission: permState || 'unknown', error: genErr });
    }
  }, 1300);
}

