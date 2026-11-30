// Véhicules (grandes cartes). Partagé client/serveur : mêmes stats des deux côtés.
// Convention de cap (yaw) identique aux joueurs : avant = (-sin(yaw), -cos(yaw)).

export const VEHICLES = {
  buggy: {
    id: 'buggy', name: 'Buggy', seats: 2, hp: 280,
    maxSpeed: 27, accel: 36, reverse: 13, turn: 2.4, friction: 6,
    half: [1.25, 2.2], height: 1.6, // demi-largeur, demi-longueur, hauteur
    crush: 60, crushSpeed: 7, armor: 0, color: 0xdca63a,
  },
  quad: {
    id: 'quad', name: 'Quad', seats: 1, hp: 150,
    maxSpeed: 31, accel: 42, reverse: 13, turn: 3.0, friction: 6,
    half: [0.8, 1.35], height: 1.3,
    crush: 45, crushSpeed: 8, armor: 0, color: 0x586472,
  },
  tank: {
    id: 'tank', name: 'Tank', seats: 2, hp: 700,
    maxSpeed: 13, accel: 16, reverse: 7, turn: 1.3, friction: 5,
    half: [1.7, 2.7], height: 2.1,
    crush: 130, crushSpeed: 3, armor: 0.55, color: 0x5a6b43,
    cannon: { wid: 'rpg', cd: 2000 }, // canon : obus explosif réutilisant la roquette
  },
  licorne: {
    id: 'licorne', name: 'Licorne-fusée', seats: 3, hp: 240,
    maxSpeed: 42, accel: 54, reverse: 17, turn: 3.1, friction: 5,
    half: [1.0, 1.9], height: 2.2,
    crush: 75, crushSpeed: 6, armor: 0, color: 0xff7ad6, boost: 1.55, // boost de vitesse
  },
};

export const VEHICLE_IDS = Object.keys(VEHICLES);

// Position locale d'un siège (x = droite, z = arrière) selon le type.
export function seatOffset(type, seat) {
  const d = VEHICLES[type];
  if (!d) return [0, 0];
  if (d.seats === 1) return [0, 0.1];
  if (d.seats === 2) return seat === 0 ? [0, -0.5] : [0, 0.9];
  // 3 sièges : conducteur devant, 2 derrière
  return [[0, -0.6], [-0.6, 0.8], [0.6, 0.8]][seat] || [0, 0];
}

export function clampVeh(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
