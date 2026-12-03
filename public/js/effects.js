// Effets : traçantes, impacts, particules, flash de bouche.
import * as THREE from 'three';

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.tracers = [];
    this.particles = [];
    this.decals = [];
    this.group = new THREE.Group();
    scene.add(this.group);

    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    this.tracerGeo = new THREE.BoxGeometry(0.012, 0.012, 1);
    this.tracerGeo.translate(0, 0, 0.5); // lookAt oriente +Z vers la cible

    this.decalGeo = new THREE.PlaneGeometry(0.09, 0.09);
    const dc = document.createElement('canvas'); dc.width = dc.height = 64;
    const dctx = dc.getContext('2d');
    const g = dctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(10,8,6,1)'); g.addColorStop(0.35, 'rgba(30,25,20,0.9)'); g.addColorStop(1, 'rgba(30,25,20,0)');
    dctx.fillStyle = g; dctx.fillRect(0, 0, 64, 64);
    const dtex = new THREE.CanvasTexture(dc);
    this.decalMat = new THREE.MeshBasicMaterial({ map: dtex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });

    const pc = document.createElement('canvas'); pc.width = pc.height = 32;
    const pctx = pc.getContext('2d');
    const pg = pctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    pg.addColorStop(0, 'rgba(255,255,255,1)'); pg.addColorStop(1, 'rgba(255,255,255,0)');
    pctx.fillStyle = pg; pctx.fillRect(0, 0, 32, 32);
    this.particleTex = new THREE.CanvasTexture(pc);

    // flash de bouche
    const fc = document.createElement('canvas'); fc.width = fc.height = 64;
    const fctx = fc.getContext('2d');
    const fg = fctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    fg.addColorStop(0, 'rgba(255,255,230,1)'); fg.addColorStop(0.3, 'rgba(255,200,90,0.9)'); fg.addColorStop(1, 'rgba(255,120,20,0)');
    fctx.fillStyle = fg; fctx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 6; i++) { fctx.strokeStyle = 'rgba(255,220,140,0.8)'; fctx.lineWidth = 3; fctx.beginPath(); fctx.moveTo(32, 32); const a = i / 6 * Math.PI * 2; fctx.lineTo(32 + Math.cos(a) * 30, 32 + Math.sin(a) * 30); fctx.stroke(); }
    this.flashTex = new THREE.CanvasTexture(fc);
    this.flashMat = new THREE.SpriteMaterial({ map: this.flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });

    this.light = new THREE.PointLight(0xffc070, 0, 8, 2);
    scene.add(this.light);
    this.lightT = 0;

    // pools de matériaux (réutilisés pour éviter le churn GC → saccades)
    this.spriteFree = [];
    this._circFree = [];
    this._ringFree = [];
    // pools d'OBJETS : les Sprite et l'état des particules sont recyclés
    // (une explosion créait ~78 Sprite + ~76 Vector3 + ~76 objets → gros pic GC).
    this._sprFree = [];
    this._pFree = [];
    this._decalFree = [];
  }

  // Décal recyclé (traces de brûlure / impacts) : géométrie et matériau partagés
  _acqDecal() {
    const m = this._decalFree.pop() || new THREE.Mesh(this.decalGeo, this.decalMat);
    m.visible = true; m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
    return m;
  }
  _pushDecal(m) {
    this.group.add(m); this.decals.push(m);
    if (this.decals.length > 120) { const old = this.decals.shift(); this.group.remove(old); if (this._decalFree.length < 160) this._decalFree.push(old); }
  }

  // Sprite recyclé : on réutilise l'objet Three.js (sa géométrie, ses matrices)
  _acqSprite(mat) {
    const s = this._sprFree.pop() || new THREE.Sprite();
    s.material = mat; s.visible = true; s.material.rotation = 0;
    return s;
  }
  _relSprite(s) { s.visible = false; if (this._sprFree.length < 800) this._sprFree.push(s); }

  // Particule recyclée : on garde le Vector3 de vélocité pour éviter d'en réallouer un
  _addParticle(s, vx, vy, vz, life, g, sz, flash) {
    let p = this._pFree.pop();
    if (p) { p.v.set(vx, vy, vz); p.t = 0; p.life = life; p.g = g; p.sz = sz; p.flash = flash; p.s = s; }
    else p = { s, v: new THREE.Vector3(vx, vy, vz), t: 0, life, g, sz, flash };
    this.particles.push(p);
  }
  _relParticle(p) { p.s = null; if (this._pFree.length < 2000) this._pFree.push(p); }

  _acqMat(color, additive) {
    const m = this.spriteFree.pop();
    if (m) { m.color.set(color); m.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending; m.opacity = 1; m.rotation = 0; return m; }
    return new THREE.SpriteMaterial({ map: this.particleTex, color, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  }
  _relMat(m) { if (m && this.spriteFree.length < 400) this.spriteFree.push(m); else if (m) m.dispose(); }

  tracer(from, to, speed = 300, color = null) {
    const d = to.clone().sub(from);
    const len = d.length();
    if (len < 1.5) return;
    const m = new THREE.Mesh(this.tracerGeo, color ? this.colorMat(color) : this.tracerMat);
    m.position.copy(from);
    m.lookAt(to);
    const segLen = Math.min(len, 6);
    m.scale.set(1, 1, segLen);
    this.group.add(m);
    this.tracers.push({ m, from: from.clone(), dir: d.normalize(), len, t: 0, speed, segLen });
  }

  colorMat(color) {
    this.mats = this.mats || new Map();
    if (!this.mats.has(color)) this.mats.set(color, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    return this.mats.get(color);
  }

  // rayon du railgun : faisceau épais qui s'estompe
  beam(from, to, color = 0x40d8ff) {
    const d = to.clone().sub(from);
    const len = d.length();
    const geo = new THREE.CylinderGeometry(0.045, 0.045, len, 6, 1, true);
    geo.rotateX(Math.PI / 2); geo.translate(0, 0, len / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
    const core = new THREE.Mesh(geo, mat);
    core.position.copy(from); core.lookAt(to);
    const glow = core.clone(); glow.material = mat.clone(); glow.scale.set(4, 4, 1); glow.material.opacity = 0.35;
    this.group.add(core, glow);
    this.beams = this.beams || [];
    this.beams.push({ meshes: [core, glow], t: 0, life: 0.6 });
    for (let i = 0; i < 12; i++) this.burst(from.clone().lerp(to, Math.random()), null, color, 2, 0.8, 0.05, 0.6, 0);
  }

  // gerbe de confettis qui sort du canon
  confettiSpray(from, dir, count = 40) {
    const cols = [0xff3fa4, 0xffd23f, 0x22e0ff, 0x7a3cff, 0x3ff0a0, 0xff6a13];
    for (let i = 0; i < count; i++) {
      const mat = this._acqMat(cols[i % cols.length], false);
      const s = this._acqSprite(mat);
      s.position.copy(from);
      const sz = 0.04 + Math.random() * 0.04;
      s.scale.set(sz, sz, sz);
      const sp = 8 + Math.random() * 10;
      const vx = dir.x * sp + (Math.random() - 0.5) * 4, vy = dir.y * sp + (Math.random() - 0.2) * 3, vz = dir.z * sp + (Math.random() - 0.5) * 4;
      this.group.add(s);
      this._addParticle(s, vx, vy, vz, 1.2 + Math.random() * 0.8, 5, sz, false);
    }
  }

  confetti(pos, normal, count = 10) {
    const cols = [0xff3fa4, 0xffd23f, 0x22e0ff, 0x7a3cff, 0x3ff0a0, 0xff6a13];
    for (let i = 0; i < count; i++) this.burst(pos, normal, cols[i % cols.length], 1, 3, 0.07, 1.4, 3);
  }

  explosion(pos) {
    // flash central
    const f = this._acqSprite(this.flashMat);
    f.position.copy(pos); f.scale.set(5, 5, 5);
    this.group.add(f);
    this._addParticle(f, 0, 0, 0, 0.14, 0, 5, true);
    this.burst(pos, null, 0xffcc66, 30, 8, 0.6, 0.7, 0);
    this.burst(pos, new THREE.Vector3(0, 0.6, 0), 0xff6a20, 24, 5, 0.9, 0.9, -1.5);
    this.burst(pos, new THREE.Vector3(0, 1, 0), 0x7a7068, 22, 2.5, 1.3, 2.4, -0.6);
    this.light.position.copy(pos); this.light.intensity = 60; this.light.distance = 18; this.lightT = 0.18;
    const scorch = this._acqDecal();
    scorch.position.copy(pos).setY(Math.max(0.015, pos.y)); scorch.rotation.x = -Math.PI / 2; scorch.scale.set(22, 22, 22);
    this._pushDecal(scorch);
  }

  decal(pos, normal) {
    const m = this._acqDecal();
    m.position.copy(pos).addScaledVector(normal, 0.01);
    m.lookAt(pos.clone().add(normal));
    m.rotateZ(Math.random() * 6.28);
    const s = 0.7 + Math.random() * 0.6;
    m.scale.set(s, s, s);
    this._pushDecal(m);
  }

  burst(pos, normal, color, count = 8, speed = 2.5, size = 0.06, life = 0.5, gravity = 6) {
    const additive = color === 0xffcc66 || color === 0xff6a20;
    for (let i = 0; i < count; i++) {
      const mat = this._acqMat(color, additive);
      const s = this._acqSprite(mat);
      s.position.copy(pos);
      const sz = size * (0.6 + Math.random() * 0.8);
      s.scale.set(sz, sz, sz);
      let vx = (Math.random() - 0.5) * speed, vy = (Math.random() - 0.5) * speed, vz = (Math.random() - 0.5) * speed;
      if (normal) { vx += normal.x * speed * 0.8; vy += normal.y * speed * 0.8; vz += normal.z * speed * 0.8; }
      this.group.add(s);
      this._addParticle(s, vx, vy, vz, life * (0.6 + Math.random() * 0.8), gravity, sz, false);
    }
  }

  impact(pos, normal) {
    this.decal(pos, normal);
    this.burst(pos, normal, 0xbba98a, 6, 1.8, 0.08, 0.6, 5);
    this.burst(pos, normal, 0xffcc66, 3, 4, 0.03, 0.15, 0);
  }

  blood(pos, dir, headshot) {
    this.burst(pos, dir ? dir.clone().multiplyScalar(-0.3) : null, 0x9a0b0b, headshot ? 16 : 8, headshot ? 3 : 2, headshot ? 0.12 : 0.09, 0.5, 8);
  }

  muzzleFlash(worldPos, scale = 1) {
    const s = this._acqSprite(this.flashMat);
    s.position.copy(worldPos);
    const sz = (0.25 + Math.random() * 0.15) * scale;
    s.scale.set(sz, sz, sz);
    s.material.rotation = Math.random() * 6.28;
    this.group.add(s);
    this._addParticle(s, 0, 0, 0, 0.05, 0, sz, true);
    this.light.color.setHex(0xffc070);
    this.light.position.copy(worldPos);
    this.light.intensity = 6 * scale;
    this.lightT = 0.05;
  }

  // Éclat lumineux coloré au lancer d'un sort
  castFlash(worldPos, color = 0x9bd1ff) {
    const s = this._acqSprite(this.flashMat);
    s.position.copy(worldPos);
    const sz = 0.34;
    s.scale.set(sz, sz, sz);
    s.material.rotation = Math.random() * 6.28;
    this.group.add(s);
    this._addParticle(s, 0, 0, 0, 0.09, 0, sz, true);
    this.light.color.setHex(color);
    this.light.position.copy(worldPos);
    this.light.intensity = 12;
    this.light.distance = 11;
    this.lightT = 0.14;
  }

  // Texture de cercle magique (anneaux concentriques + runes) dessinée une fois
  _runeTex() {
    if (this._rtex) return this._rtex;
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d'); x.translate(128, 128);
    x.strokeStyle = '#fff'; x.fillStyle = '#fff';
    x.lineWidth = 3;
    for (const rr of [122, 106, 72]) { x.beginPath(); x.arc(0, 0, rr, 0, Math.PI * 2); x.stroke(); }
    x.lineWidth = 4; // graduations runiques
    for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2; x.beginPath(); x.moveTo(Math.cos(a) * 106, Math.sin(a) * 106); x.lineTo(Math.cos(a) * 122, Math.sin(a) * 122); x.stroke(); }
    x.lineWidth = 3; // glyphes sur l'anneau médian
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; x.save(); x.translate(Math.cos(a) * 89, Math.sin(a) * 89); x.rotate(a); x.strokeRect(-8, -8, 16, 16); x.beginPath(); x.moveTo(-8, 0); x.lineTo(8, 0); x.stroke(); x.restore(); }
    // hexagramme central
    x.lineWidth = 3;
    for (let s = 0; s < 2; s++) { x.beginPath(); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + s * Math.PI / 3 - Math.PI / 2; const px = Math.cos(a) * 58, py = Math.sin(a) * 58; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.closePath(); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    this._rtex = t; return t;
  }

  // Cercle magique runique (style mods Minecraft) : s'étend, tourne et s'estompe
  magicCircle(pos, color = 0x9bd1ff, { r = 1.1, dur = 0.7, up = false, dir = null, spin = 5 } = {}) {
    const mat = this._circFree.pop();
    if (mat) { mat.color.set(color); mat.opacity = 0.95; } // réutilisé du pool
    const m = new THREE.Mesh(this._planeGeo || (this._planeGeo = new THREE.PlaneGeometry(1, 1)),
      mat || new THREE.MeshBasicMaterial({ map: this._runeTex(), color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.copy(pos);
    if (up) m.rotation.x = -Math.PI / 2;
    else if (dir) m.lookAt(pos.clone().add(dir));
    m.scale.setScalar(0.25 * r);
    this.group.add(m);
    this.circles = this.circles || [];
    this.circles.push({ m, t: 0, dur, r, spin, up });
  }

  // Anneau de choc qui s'étend puis s'estompe (AoE, soin, bouclier, impacts)
  ring(pos, color = 0x9bd1ff, maxR = 1, life = 0.4) {
    const geo = this._ringGeo || (this._ringGeo = new THREE.RingGeometry(0.4, 0.5, 28)); // géométrie partagée
    const mat = this._ringFree.pop();
    if (mat) { mat.color.set(color); mat.opacity = 0.85; }
    const m = new THREE.Mesh(geo, mat || new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.copy(pos); m.rotation.x = -Math.PI / 2;
    this.group.add(m);
    this.rings = this.rings || [];
    this.rings.push({ m, t: 0, life, maxR });
  }

  update(dt) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.t += dt;
      const head = Math.min(tr.len, tr.t * tr.speed);
      const tail = Math.max(0, head - tr.segLen);
      tr.m.position.copy(tr.from).addScaledVector(tr.dir, tail);
      tr.m.scale.z = Math.max(0.01, head - tail);
      if (tail >= tr.len - 0.01 || tr.t > 1) { this.group.remove(tr.m); this.tracers.splice(i, 1); }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.t += dt;
      if (p.t >= p.life) { this.group.remove(p.s); if (!p.flash) this._relMat(p.s.material); this._relSprite(p.s); this.particles.splice(i, 1); this._relParticle(p); continue; }
      p.v.y -= p.g * dt;
      if (p.g < 0) p.v.multiplyScalar(1 - dt * 1.5); // fumée : ralentit et monte
      p.s.position.addScaledVector(p.v, dt);
      if (p.g < 0) p.s.scale.setScalar(p.sz * (1 + p.t * 1.5));
      if (!p.flash) p.s.material.opacity = 1 - p.t / p.life;
    }
    if (this.lightT > 0) { this.lightT -= dt; if (this.lightT <= 0) { this.light.intensity = 0; this.light.distance = 8; } }
    if (this.rings) {
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.t += dt;
        const k = r.t / r.life;
        const s = 0.15 + k * r.maxR;
        r.m.scale.set(s, s, s);
        r.m.material.opacity = Math.max(0, 0.85 * (1 - k));
        if (r.t >= r.life) { this.group.remove(r.m); if (this._ringFree.length < 64) this._ringFree.push(r.m.material); else r.m.material.dispose(); this.rings.splice(i, 1); }
      }
    }
    if (this.circles) {
      for (let i = this.circles.length - 1; i >= 0; i--) {
        const c = this.circles[i];
        c.t += dt;
        const k = c.t / c.dur;
        const s = c.r * (0.25 + 0.9 * Math.min(1, k * 1.8));
        c.m.scale.set(s, s, s);
        c.m.material.opacity = Math.max(0, 0.95 * (1 - k * k));
        if (c.up) c.m.rotation.z += c.spin * dt; else c.m.rotateZ(c.spin * dt);
        if (c.t >= c.dur) { this.group.remove(c.m); if (this._circFree.length < 64) this._circFree.push(c.m.material); else c.m.material.dispose(); this.circles.splice(i, 1); }
      }
    }
    if (this.beams) {
      for (let i = this.beams.length - 1; i >= 0; i--) {
        const b = this.beams[i];
        b.t += dt;
        const k = 1 - b.t / b.life;
        b.meshes[0].material.opacity = Math.max(0, k);
        b.meshes[1].material.opacity = Math.max(0, k * 0.35);
        if (b.t >= b.life) { for (const m of b.meshes) { this.group.remove(m); m.geometry.dispose(); m.material.dispose(); } this.beams.splice(i, 1); }
      }
    }
  }

  clear() {
    for (const t of this.tracers) this.group.remove(t.m);
    for (const p of this.particles) { this.group.remove(p.s); if (!p.flash) this._relMat(p.s.material); this._relSprite(p.s); this._relParticle(p); }
    for (const d of this.decals) this.group.remove(d);
    if (this.rings) { for (const r of this.rings) { this.group.remove(r.m); if (this._ringFree.length < 64) this._ringFree.push(r.m.material); else r.m.material.dispose(); } this.rings = []; }
    if (this.circles) { for (const c of this.circles) { this.group.remove(c.m); if (this._circFree.length < 64) this._circFree.push(c.m.material); else c.m.material.dispose(); } this.circles = []; }
    this.tracers = []; this.particles = []; this.decals = [];
  }
}
