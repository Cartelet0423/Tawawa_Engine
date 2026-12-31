function rotateScreenXY(x, y) {
  const ang = (screen.orientation && typeof screen.orientation.angle === 'number')
    ? screen.orientation.angle : (typeof window.orientation === 'number' ? window.orientation : 0);
  if (ang === 90)  return [y, -x];
  if (ang === 270 || ang === -90) return [-y, x];
  if (ang === 180) return [-x, -y];
  return [x, y];
}

function feedAccelSample(src, gxRaw, gyRaw, gzRaw, lxRaw, lyRaw, lzRaw) {
  const [gx, gy] = rotateScreenXY(gxRaw, gyRaw);
  const gz = gzRaw;
  const alpha = 0.84;
  if (state.sCount === 0) {
    state.sGrav[0] = -gx; state.sGrav[1] = -gy; state.sGrav[2] = -gz;
  } else {
    state.sGrav[0] = alpha * state.sGrav[0] + (1 - alpha) * (-gx);
    state.sGrav[1] = alpha * state.sGrav[1] + (1 - alpha) * (-gy);
    state.sGrav[2] = alpha * state.sGrav[2] + (1 - alpha) * (-gz);
  }
  state.sCount++;
  state.sensorSource = src;

  let lx, ly, lz;
  if (lxRaw !== null && lyRaw !== null) {
    const [rx, ry] = rotateScreenXY(lxRaw, lyRaw);
    lx = -rx; ly = -ry; lz = -(lzRaw || 0);
  } else {
    lx = -(gx + state.sGrav[0]);
    ly = -(gy + state.sGrav[1]);
    lz = -(gz + state.sGrav[2]);
  }
  const s = state.sensorSens;
  state.sLin[0] = 0.50 * state.sLin[0] + 0.50 * clamp(lx * s, -34, 34);
  state.sLin[1] = 0.50 * state.sLin[1] + 0.50 * clamp(ly * s, -34, 34);
  state.sLin[2] = 0.50 * state.sLin[2] + 0.50 * clamp(lz * s, -34, 34);
}

function onDeviceMotion(e) {
  if (!state.sensorOn) return;
  const ag = e.accelerationIncludingGravity;
  const al = e.acceleration;
  const hasG = ag && (ag.x !== null || ag.y !== null || ag.z !== null);
  const hasL = al && (al.x !== null || al.y !== null || al.z !== null);
  if (!hasG && !hasL) return;
  feedAccelSample(
    'DeviceMotion',
    hasG ? (ag.x || 0) : 0,
    hasG ? (ag.y || 0) : 9.81,
    hasG ? (ag.z || 0) : 0,
    hasL ? (al.x || 0) : null,
    hasL ? (al.y || 0) : null,
    hasL ? (al.z || 0) : null
  );
}

// Fallback: DeviceOrientation (gravity from beta/gamma + angular-flick impulse)
function onDeviceOrientation(e) {
  if (!state.sensorOn || state.sensorSource === 'DeviceMotion' || state.sensorSource === 'Accelerometer') return;
  if (e.beta === null && e.gamma === null) return;
  const b = (e.beta || 0) * Math.PI / 180;
  const g = (e.gamma || 0) * Math.PI / 180;
  const gxRaw = 9.81 * Math.sin(g) * Math.cos(b);
  const gyRaw = 9.81 * Math.sin(b);
  const gzRaw = 9.81 * Math.cos(g) * Math.cos(b);
  const now = performance.now();
  let lx = 0, ly = 0, lz = 0;
  if (state.prevOri) {
    const dt = Math.max(0.012, (now - state.prevOri.t) / 1000);
    lx = clamp((gxRaw - state.prevOri.gx) / dt * 0.45, -24, 24);
    ly = clamp((gyRaw - state.prevOri.gy) / dt * 0.45, -24, 24);
    lz = clamp((gzRaw - state.prevOri.gz) / dt * 0.45, -24, 24);
  }
  state.prevOri = { t: now, gx: gxRaw, gy: gyRaw, gz: gzRaw };
  feedAccelSample('Orientation', gxRaw, gyRaw, gzRaw, lx, ly, lz);
}

function stopSensor(messageKey) {
  state.sensorOn = false;
  if (state.watchTimer) { clearTimeout(state.watchTimer); state.watchTimer = null; }
  window.removeEventListener('devicemotion', onDeviceMotion);
  window.removeEventListener('deviceorientation', onDeviceOrientation);
  try { if (state.genAccel) state.genAccel.stop(); } catch (_) {}
  try { if (state.genLin) state.genLin.stop(); } catch (_) {}
  state.genAccel = null; state.genLin = null;
  state.sLin = [0, 0, 0]; state.sensorSource = ''; state.prevOri = null;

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
  state.sCount = 0;
  state.sensorSource = '';
  state.sLin = [0, 0, 0];
  state.prevOri = null;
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
          lin.addEventListener('reading', () => { linLast = [lin.x || 0, lin.y || 0, lin.z || 0]; });
          lin.start();
          state.genLin = lin;
        } catch (_) {}
      }
      acc.addEventListener('reading', () => {
        if (!state.sensorOn) return;
        feedAccelSample(
          'Accelerometer',
          acc.x || 0, acc.y || 0, acc.z || 0,
          linLast ? linLast[0] : null,
          linLast ? linLast[1] : null,
          linLast ? linLast[2] : null
        );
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

