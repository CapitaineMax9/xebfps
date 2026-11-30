// Modèles low-poly des véhicules. Avant = -Z (comme la caméra à yaw=0).
import * as THREE from 'three';
import { VEHICLES } from '/shared/vehicles.js';

const mat = (color, rough = 0.6, metal = 0.3, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true;
  return me;
}
function cyl(r, len, m, seg = 12) {
  const me = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m);
  me.castShadow = true; return me;
}
function wheel(r, width, x, y, z) {
  const m = mat(0x1a1a1e, 0.85, 0.1);
  const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, width, 14), m);
  w.rotation.z = Math.PI / 2; w.position.set(x, y, z); w.castShadow = true;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.4, r * 0.4, width + 0.04, 8), mat(0x888c92, 0.5, 0.7));
  hub.rotation.z = Math.PI / 2; w.add(hub);
  return w;
}

function buildBuggy(def) {
  const g = new THREE.Group();
  const body = mat(def.color, 0.5, 0.35);
  g.add(box(2.0, 0.5, 3.6, body, 0, 0.6, 0));
  g.add(box(1.7, 0.6, 1.6, mat(0x222428, 0.5, 0.4), 0, 1.05, 0.2)); // habitacle
  // arceaux
  const bar = mat(0xcfd3d8, 0.4, 0.8);
  g.add(box(0.1, 0.9, 0.1, bar, -0.8, 1.4, 0.4)); g.add(box(0.1, 0.9, 0.1, bar, 0.8, 1.4, 0.4));
  g.add(box(1.7, 0.1, 0.1, bar, 0, 1.85, 0.4));
  g.add(box(1.4, 0.18, 0.5, mat(0x161616, 0.4), 0, 0.5, -1.95)); // pare-chocs avant renforcé
  const wy = 0.5, r = 0.55;
  g.add(wheel(r, 0.4, -1.05, wy, 1.2)); g.add(wheel(r, 0.4, 1.05, wy, 1.2));
  g.add(wheel(r, 0.4, -1.05, wy, -1.2)); g.add(wheel(r, 0.4, 1.05, wy, -1.2));
  return g;
}

function buildQuad(def) {
  const g = new THREE.Group();
  g.add(box(1.0, 0.4, 1.9, mat(def.color, 0.5, 0.4), 0, 0.62, 0));
  g.add(box(0.5, 0.35, 0.6, mat(0x15161a, 0.6), 0, 0.95, 0.1)); // selle
  const hb = mat(0x303338, 0.5, 0.6);
  g.add(box(0.9, 0.08, 0.08, hb, 0, 1.15, -0.55)); // guidon
  const r = 0.5;
  g.add(wheel(r, 0.42, -0.62, 0.48, 0.75)); g.add(wheel(r, 0.42, 0.62, 0.48, 0.75));
  g.add(wheel(r, 0.42, -0.62, 0.48, -0.7)); g.add(wheel(r, 0.42, 0.62, 0.48, -0.7));
  return g;
}

function buildTank(def) {
  const g = new THREE.Group();
  const hull = mat(def.color, 0.65, 0.3);
  g.add(box(3.0, 1.0, 4.8, hull, 0, 0.9, 0));
  // chenilles
  const track = mat(0x16181a, 0.9, 0.1);
  g.add(box(0.7, 0.9, 5.0, track, -1.55, 0.55, 0)); g.add(box(0.7, 0.9, 5.0, track, 1.55, 0.55, 0));
  // tourelle
  const tur = new THREE.Group(); tur.position.set(0, 1.6, 0.2); g.add(tur);
  tur.add(box(2.0, 0.8, 2.2, mat(def.color, 0.6, 0.35)));
  // canon pointé vers l'avant (-Z)
  const barrel = cyl(0.16, 2.6, mat(0x2a2d31, 0.5, 0.6));
  barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.1, -1.7); tur.add(barrel);
  g.userData.turret = tur;
  return g;
}

function buildLicorne(def) {
  const g = new THREE.Group();
  const body = mat(def.color, 0.4, 0.2, { emissive: 0x3a0a2e, emissiveIntensity: 0.3 });
  g.add(box(1.4, 1.1, 2.8, body, 0, 1.0, 0));
  // tête + cou vers l'avant
  g.add(box(0.8, 0.9, 0.9, body, 0, 1.6, -1.5));
  // corne dorée
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.9, 10), mat(0xffd23a, 0.3, 0.9, { emissive: 0xffb000, emissiveIntensity: 0.5 }));
  horn.position.set(0, 2.2, -1.8); horn.rotation.x = -0.5; horn.castShadow = true; g.add(horn);
  // crinière / queue arc-en-ciel
  const rainbow = [0xff4d4d, 0xffa64d, 0xffe14d, 0x5dd45d, 0x4db8ff, 0xb84dff];
  rainbow.forEach((c, i) => {
    g.add(box(0.22, 0.5, 0.22, mat(c, 0.5, 0, { emissive: c, emissiveIntensity: 0.4 }), -0.55 + i * 0.22, 1.9, 1.5));
  });
  // réacteurs (flammes)
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.0, 10), new THREE.MeshBasicMaterial({ color: 0x8be9ff, transparent: true, opacity: 0.8 }));
  flame.rotation.x = Math.PI / 2; flame.position.set(0, 0.7, 1.8); flame.userData.noAO = true; g.add(flame);
  g.userData.flame = flame;
  const r = 0.5;
  g.add(wheel(r, 0.4, -0.75, 0.48, 1.0)); g.add(wheel(r, 0.4, 0.75, 0.48, 1.0));
  g.add(wheel(r, 0.4, -0.75, 0.48, -1.0)); g.add(wheel(r, 0.4, 0.75, 0.48, -1.0));
  return g;
}

export function buildVehicle(type) {
  const def = VEHICLES[type] || VEHICLES.buggy;
  let g;
  if (type === 'quad') g = buildQuad(def);
  else if (type === 'tank') g = buildTank(def);
  else if (type === 'licorne') g = buildLicorne(def);
  else g = buildBuggy(def);
  g.userData.vehType = type;
  return g;
}
