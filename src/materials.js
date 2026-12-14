// materials.js — one material per substance, shared by everything made of it (that is what lets the Builder merge).
import * as THREE from 'three';

export function makeMaterials(T) {
  const S = (o) => new THREE.MeshStandardMaterial(o);
  const m = {
    // ---- the tower
    wall: S({ color: 0xe3b771, map: T.wall, bumpMap: T.wallBump, bumpScale: 0.012, roughness: 0.92 }),            // golden concrete
    trim: S({ color: 0xf7ead0, map: T.wall, bumpMap: T.wallBump, bumpScale: 0.008, roughness: 0.86 }),           // cream plaster: mouldings, columns
    panel: S({ color: 0xc59358, map: T.wall, roughness: 0.9 }),                                                  // the sunken panels
    stone: S({ color: 0xdcd8cf, map: T.granite, bumpMap: T.wallBump, bumpScale: 0.02, roughness: 0.78 }),        // granite
    deck: S({ color: 0xd6cfc0, map: T.concrete, roughness: 0.9 }),
    dome: S({ color: 0x8b7e6c, map: T.domeTex, bumpMap: T.wallBump, bumpScale: 0.02, roughness: 0.7 }),
    rib: S({ color: 0xefe0c0, roughness: 0.8 }),
    gold: S({ color: 0xd9a642, metalness: 0.95, roughness: 0.26 }),
    iron: S({ color: 0x2b2e31, metalness: 0.7, roughness: 0.5 }),
    joinery: S({ color: 0x2c5a52, roughness: 0.58 }),                                                            // the green-painted window frames
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0b1418, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.5, envMapIntensity: 1.6, side: THREE.DoubleSide }),
    roomDark: S({ color: 0x17130f, roughness: 1 }),
    roomLit: S({ color: 0x17130f, roughness: 1, emissive: 0xffb45c, emissiveIntensity: 0 }),
    dark: S({ color: 0x070707, roughness: 1, side: THREE.DoubleSide }),
    lampGlass: S({ color: 0xfff1cf, emissive: 0xffc070, emissiveIntensity: 0.4, roughness: 0.3 }),
    glazeB: S({ color: 0x2a5aa8, roughness: 0.28, metalness: 0.1 }),                                              // glazed plaster ornaments
    glazeR: S({ color: 0xb0362a, roughness: 0.3 }),
    // ---- the site
    grass: S({ map: T.grass, roughness: 1 }),
    paving: S({ color: 0xe0d6c0, map: T.paving, roughness: 0.88 }),
    stoneDark: S({ color: 0x8f8b82, map: T.granite, roughness: 0.85 }),
    brick: S({ map: T.brick, bumpMap: T.wallBump, bumpScale: 0.01, roughness: 0.92 }),
    tile: S({ map: T.tiles, roughness: 0.8 }),
    ridge: S({ color: 0x3f4449, roughness: 0.75 }),
    wood: S({ map: T.wood, roughness: 0.72 }),
    trunk: S({ color: 0x6a5642, map: T.wall, bumpMap: T.wallBump, bumpScale: 0.03, roughness: 0.95 }),
    leaf: S({ color: 0x3d6b25, roughness: 0.85, bumpMap: T.leafBump, bumpScale: 0.08 }),
    leaf2: S({ color: 0x5c8c33, roughness: 0.85, bumpMap: T.leafBump, bumpScale: 0.08 }),
    leaf3: S({ color: 0x2c5520, roughness: 0.85, bumpMap: T.leafBump, bumpScale: 0.08 }),
    farLeaf: S({ color: 0x3d5f36, roughness: 1 }),
    bamboo: S({ color: 0x7aa545, roughness: 0.5 }),
    bambooNode: S({ color: 0x6d8f3f, roughness: 0.6 }),
    blade: S({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide }),
    water: new THREE.MeshPhysicalMaterial({ color: 0x16302a, roughness: 0.06, metalness: 0, normalMap: T.waterN, normalScale: new THREE.Vector2(0.25, 0.25), transparent: true, opacity: 0.94, envMapIntensity: 1.3 }),
    pad: S({ color: 0xffffff, roughness: 0.6, side: THREE.DoubleSide }),
    lotus: S({ color: 0xf08fa6, roughness: 0.5, side: THREE.DoubleSide }),
    stamen: S({ color: 0xe8c23a, roughness: 0.6 }),
    rock: S({ color: 0x8a877e, map: T.granite, roughness: 0.9 }),
  };
  // what the section plane cuts, and which of those show their inside once cut
  m.solid = ['wall', 'trim', 'panel', 'stone', 'deck', 'dome', 'rib', 'iron', 'joinery', 'glass', 'roomLit', 'roomDark', 'dark', 'lampGlass', 'glazeB', 'glazeR', 'gold'].map((k) => m[k]);
  m.hollow = ['wall', 'trim', 'panel', 'stone', 'deck', 'dome', 'rib', 'iron', 'joinery'].map((k) => m[k]);
  return m;
}
