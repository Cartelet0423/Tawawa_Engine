class OrbitPanZoomCam {
  constructor(camera, dom) {
    this.cam = camera; this.dom = dom;
    this.baseTarget = new THREE.Vector3(0, 0.0, 0.04);
    this.target = this.baseTarget.clone();
    this.radius = 0.72; this.theta = 0.52; this.phi = 1.42;
    this.navMode = 'touch';
    this.pointers = new Map();
    this.prevMid = null; this.prevDist = null;
    this.dragBtn = -1; this.lastTap = 0; this.sizeScale = 1.0;
    this.touchDragging = false;
    this.onTouchStart = null; this.onTouchMove = null; this.onTouchEnd = null;

    dom.addEventListener('contextmenu', e => e.preventDefault());
    dom.addEventListener('pointerdown', e => {
      dom.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) {
        this.dragBtn = e.button;
        if (this.navMode === 'touch' && this.dragBtn <= 0 && !e.shiftKey && this.onTouchStart) {
          this.touchDragging = !!this.onTouchStart(e);
          return;
        }
        const now = performance.now();
        if (now - this.lastTap < 300 && e.pointerType === 'touch') this.fit();
        this.lastTap = now;
      } else if (this.pointers.size === 2) {
        if (this.touchDragging) {
          this.touchDragging = false;
          if (this.onTouchEnd) this.onTouchEnd();
        }
        const pts = [...this.pointers.values()];
        this.prevMid = { x: 0.5*(pts[0].x+pts[1].x), y: 0.5*(pts[0].y+pts[1].y) };
        this.prevDist = Math.hypot(pts[1].x-pts[0].x, pts[1].y-pts[0].y);
      }
    });
    const endPtr = e => {
      this.pointers.delete(e.pointerId);
      if (this.touchDragging && this.pointers.size === 0) {
        this.touchDragging = false;
        if (this.onTouchEnd) this.onTouchEnd();
      }
      if (this.pointers.size < 2) { this.prevMid = null; this.prevDist = null; }
      if (this.pointers.size === 0) this.dragBtn = -1;
    };
    dom.addEventListener('pointerup', endPtr);
    dom.addEventListener('pointercancel', endPtr);
    dom.addEventListener('dblclick', () => { if (this.navMode !== 'touch') this.fit(); });

    dom.addEventListener('pointermove', e => {
      if (!this.pointers.has(e.pointerId)) return;
      const prev = this.pointers.get(e.pointerId);
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) {
        if (this.touchDragging && this.onTouchMove) {
          this.onTouchMove(e);
          return;
        }
        const isPan = this.navMode === 'pan' || this.dragBtn === 1 || this.dragBtn === 2 || e.shiftKey;
        if (isPan) { this.panPixels(dx, dy); }
        else {
          this.theta -= dx * 0.0075;
          this.phi = Math.max(0.18, Math.min(Math.PI - 0.18, this.phi - dy * 0.0075));
        }
        this.update();
      } else if (this.pointers.size === 2) {
        const pts = [...this.pointers.values()];
        const mid = { x: 0.5*(pts[0].x+pts[1].x), y: 0.5*(pts[0].y+pts[1].y) };
        const dist = Math.hypot(pts[1].x-pts[0].x, pts[1].y-pts[0].y);
        if (this.prevMid) this.panPixels(mid.x - this.prevMid.x, mid.y - this.prevMid.y);
        if (this.prevDist && dist > 10) this.zoomBy(this.prevDist / dist);
        this.prevMid = mid; this.prevDist = dist;
        this.update();
      }
    });

    dom.addEventListener('wheel', e => {
      e.preventDefault();
      this.zoomBy(Math.exp(e.deltaY * 0.0012));
      this.update();
    }, { passive: false });
  }

  panPixels(dx, dy) {
    const h = Math.max(1, this.dom.clientHeight);
    const vFov = this.cam.fov * Math.PI / 180;
    const worldPerPx = (2 * this.radius * Math.tan(vFov * 0.5)) / h;
    const ct = Math.cos(this.theta), st = Math.sin(this.theta);
    const cp = Math.cos(this.phi), sp = Math.sin(this.phi);
    const rx = ct, rz = -st;
    const ux = -cp * st, uy = sp, uz = -cp * ct;
    this.target.x = clamp(this.target.x - dx * worldPerPx * rx + dy * worldPerPx * ux, -0.45, 0.45);
    this.target.y = clamp(this.target.y + dy * worldPerPx * uy, -0.45, 0.45);
    this.target.z = clamp(this.target.z - dx * worldPerPx * rz + dy * worldPerPx * uz, -0.45, 0.45);
  }

  zoomBy(factor) { this.radius = clamp(this.radius * factor, 0.20, 2.6); }

  fit() {
    this.target.copy(this.baseTarget);
    const W = 0.44, H = 0.42, D = 0.25 + 0.07 * Math.cbrt(this.sizeScale);
    const projW = Math.abs(Math.cos(this.theta)) * W + Math.abs(Math.sin(this.theta)) * D;
    const projH = Math.abs(Math.sin(this.phi)) * H + Math.abs(Math.cos(this.phi)) * D;
    const vFov = this.cam.fov * Math.PI / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov * 0.5) * Math.max(0.25, this.cam.aspect));
    const distW = (projW * 0.5) / Math.tan(hFov * 0.5);
    const distH = (projH * 0.5) / Math.tan(vFov * 0.5);
    this.radius = clamp(Math.max(distW, distH) * 1.18 + D * 0.35, 0.38, 2.5);
    this.update();
  }

  setPreset(name) {
    if (name === '34') { this.theta = 0.52; this.phi = 1.42; }
    else if (name === 'side') { this.theta = Math.PI * 0.5; this.phi = Math.PI * 0.5; }
    else if (name === 'front') { this.theta = 0.0; this.phi = Math.PI * 0.5; }
    this.fit();
  }

  update() {
    const sp = Math.sin(this.phi);
    this.cam.position.set(
      this.target.x + this.radius * sp * Math.sin(this.theta),
      this.target.y + this.radius * Math.cos(this.phi),
      this.target.z + this.radius * sp * Math.cos(this.theta)
    );
    this.cam.lookAt(this.target);
  }
}

