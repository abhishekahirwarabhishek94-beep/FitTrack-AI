import * as THREE from 'three';
import { ArenaTextureSet } from './textures';

export interface AthleteRig {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  reactorCore: THREE.Mesh;
  shadowDisc: THREE.Mesh;
}

export interface SharedArenaMaterials {
  carbonArmor: THREE.MeshStandardMaterial;
  chromeTrim: THREE.MeshStandardMaterial;
  matteBoot: THREE.MeshStandardMaterial;
  emeraldGlow: THREE.MeshStandardMaterial;
  visorGlow: THREE.MeshStandardMaterial;
  hazardBeam: THREE.MeshStandardMaterial;
  stanchionMetal: THREE.MeshStandardMaterial;
  archFrame: THREE.MeshStandardMaterial;
  archLamp: THREE.MeshStandardMaterial;
  orbCrystal: THREE.MeshStandardMaterial;
  orbRing: THREE.MeshStandardMaterial;
  shadowMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createSharedMaterials(textures: ArenaTextureSet): SharedArenaMaterials {
  const carbonArmor = new THREE.MeshStandardMaterial({
    color: 0x1a2421,
    map: textures.brushedMetal,
    roughness: 0.44,
    metalness: 0.55,
  });

  const chromeTrim = new THREE.MeshStandardMaterial({
    color: 0xb7d1c6,
    roughness: 0.22,
    metalness: 0.88,
  });

  const matteBoot = new THREE.MeshStandardMaterial({
    color: 0x101715,
    roughness: 0.82,
    metalness: 0.12,
  });

  const emeraldGlow = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 1.5,
    roughness: 0.25,
    metalness: 0.2,
  });

  const visorGlow = new THREE.MeshStandardMaterial({
    color: 0x6ee7b7,
    emissive: 0x34d399,
    emissiveIntensity: 1.35,
    roughness: 0.15,
    metalness: 0.35,
  });

  const hazardBeam = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xef4444,
    emissiveIntensity: 1.75,
    roughness: 0.2,
    metalness: 0.25,
  });

  const stanchionMetal = new THREE.MeshStandardMaterial({
    color: 0x24302c,
    map: textures.brushedMetal,
    roughness: 0.42,
    metalness: 0.72,
  });

  const archFrame = new THREE.MeshStandardMaterial({
    color: 0x151e1b,
    roughness: 0.55,
    metalness: 0.65,
  });

  const archLamp = new THREE.MeshStandardMaterial({
    color: 0xd1fae5,
    emissive: 0x34d399,
    emissiveIntensity: 1.15,
    roughness: 0.3,
    metalness: 0.1,
  });

  const orbCrystal = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.4,
    roughness: 0.18,
    metalness: 0.45,
  });

  const orbRing = new THREE.MeshStandardMaterial({
    color: 0xd1fae5,
    roughness: 0.22,
    metalness: 0.9,
  });

  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });

  return {
    carbonArmor,
    chromeTrim,
    matteBoot,
    emeraldGlow,
    visorGlow,
    hazardBeam,
    stanchionMetal,
    archFrame,
    archLamp,
    orbCrystal,
    orbRing,
    shadowMat,
    dispose: () => {
      carbonArmor.dispose();
      chromeTrim.dispose();
      matteBoot.dispose();
      emeraldGlow.dispose();
      visorGlow.dispose();
      hazardBeam.dispose();
      stanchionMetal.dispose();
      archFrame.dispose();
      archLamp.dispose();
      orbCrystal.dispose();
      orbRing.dispose();
      shadowMat.dispose();
    },
  };
}

/**
 * Composite 10-part cyber-athletic runner with articulated limbs and bottom-center pivot (y = 0).
 */
export function createAthleteModel(mats: SharedArenaMaterials): AthleteRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Contact shadow disc grounded at y = 0.02
  const shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.45), mats.shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  // Torso core
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.64, 0.32), mats.carbonArmor);
  torso.position.set(0, 1.16, 0);
  torso.castShadow = true;
  body.add(torso);

  // Metallic shoulder harness & collar trim
  const harness = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 0.38), mats.chromeTrim);
  harness.position.set(0, 1.42, 0);
  harness.castShadow = true;
  body.add(harness);

  // Dorsal emerald core / thruster spine (visible from chase camera!)
  const reactorCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.34, 8), mats.emeraldGlow);
  reactorCore.position.set(0, 1.18, 0.19);
  reactorCore.rotation.x = Math.PI / 14;
  body.add(reactorCore);

  // Twin shoulder aero fins
  const finGeo = new THREE.BoxGeometry(0.06, 0.24, 0.24);
  const leftFin = new THREE.Mesh(finGeo, mats.chromeTrim);
  leftFin.position.set(-0.32, 1.54, 0.08);
  leftFin.rotation.z = 0.22;
  body.add(leftFin);

  const rightFin = new THREE.Mesh(finGeo, mats.chromeTrim);
  rightFin.position.set(0.32, 1.54, 0.08);
  rightFin.rotation.z = -0.22;
  body.add(rightFin);

  // Swept athletic helmet + glowing wraparound visor
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), mats.carbonArmor);
  head.scale.set(0.95, 1.05, 1.1);
  head.position.set(0, 1.72, -0.02);
  head.castShadow = true;
  body.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.18), mats.visorGlow);
  visor.position.set(0, 1.73, -0.15);
  body.add(visor);

  // Pelvis belt
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.28), mats.matteBoot);
  belt.position.set(0, 0.78, 0);
  body.add(belt);

  // Articulated legs (pivoted at hip y = 0.74)
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.16, 0.74, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.26, 6, 10), mats.carbonArmor);
    thigh.position.set(0, -0.2, 0);
    thigh.castShadow = true;
    hip.add(thigh);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.16), mats.chromeTrim);
    shin.position.set(0, -0.48, 0.02);
    shin.castShadow = true;
    hip.add(shin);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.32), mats.matteBoot);
    shoe.position.set(0, -0.68, -0.05);
    hip.add(shoe);

    const soleStrip = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.035, 0.33), mats.emeraldGlow);
    soleStrip.position.set(0, -0.72, -0.05);
    hip.add(soleStrip);

    return hip;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  body.add(leftLeg, rightLeg);

  // Articulated arms (pivoted at shoulder y = 1.42)
  const buildArm = (side: -1 | 1): THREE.Group => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.4, 1.4, 0);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.26, 6, 10), mats.carbonArmor);
    upper.position.set(0, -0.18, 0);
    upper.castShadow = true;
    shoulder.add(upper);

    const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.14), mats.chromeTrim);
    gauntlet.position.set(0, -0.42, -0.05);
    shoulder.add(gauntlet);

    return shoulder;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  body.add(leftArm, rightArm);

  return {
    root,
    body,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    reactorCore,
    shadowDisc,
  };
}

/**
 * Composite 6-part obstacle gate:
 * - 'low': jumpable laser hurdle (height ~1.05m)
 * - 'full': tall full-lane energy barrier (height ~2.35m, must switch lanes)
 */
export function createBarrierModel(
  variant: 'low' | 'full',
  mats: SharedArenaMaterials
): THREE.Group {
  const group = new THREE.Group();
  const isLow = variant === 'low';
  const height = isLow ? 1.05 : 2.35;
  const width = 1.9;

  // Ground shadow
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.1), mats.shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  group.add(shadow);

  // Twin base anchor plates
  const baseGeo = new THREE.BoxGeometry(0.36, 0.12, 0.54);
  const baseL = new THREE.Mesh(baseGeo, mats.matteBoot);
  baseL.position.set(-width / 2, 0.06, 0);
  const baseR = new THREE.Mesh(baseGeo, mats.matteBoot);
  baseR.position.set(width / 2, 0.06, 0);
  group.add(baseL, baseR);

  // Twin vertical stanchion pillars
  const pillarGeo = new THREE.BoxGeometry(0.22, height, 0.26);
  const pillarL = new THREE.Mesh(pillarGeo, mats.stanchionMetal);
  pillarL.position.set(-width / 2, height / 2, 0);
  pillarL.castShadow = true;
  const pillarR = new THREE.Mesh(pillarGeo, mats.stanchionMetal);
  pillarR.position.set(width / 2, height / 2, 0);
  pillarR.castShadow = true;
  group.add(pillarL, pillarR);

  // Top metallic cap crossbeam
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.34, 0.16, 0.3), mats.chromeTrim);
  topCap.position.set(0, height + 0.04, 0);
  topCap.castShadow = true;
  group.add(topCap);

  // Glowing horizontal laser beams
  const beamGeo = new THREE.CylinderGeometry(0.065, 0.065, width - 0.12, 8);
  beamGeo.rotateZ(Math.PI / 2);

  const beam1 = new THREE.Mesh(beamGeo, mats.hazardBeam);
  beam1.position.set(0, isLow ? 0.62 : 0.72, 0);
  group.add(beam1);

  if (!isLow) {
    const beam2 = new THREE.Mesh(beamGeo, mats.hazardBeam);
    beam2.position.set(0, 1.38, 0);
    const beam3 = new THREE.Mesh(beamGeo, mats.hazardBeam);
    beam3.position.set(0, 1.98, 0);
    group.add(beam2, beam3);
  }

  return group;
}

/**
 * Composite 4-part floating emerald energy core collectible.
 */
export function createEnergyOrbModel(mats: SharedArenaMaterials): {
  root: THREE.Group;
  crystal: THREE.Mesh;
  ring: THREE.Mesh;
} {
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), mats.shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), mats.orbCrystal);
  crystal.position.y = 1.05;
  root.add(crystal);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 8, 20), mats.orbRing);
  ring.position.y = 1.05;
  root.add(ring);

  return { root, crystal, ring };
}

/**
 * Composite architectural stadium archway framing the running corridor.
 */
export function createStadiumArchModel(mats: SharedArenaMaterials): THREE.Group {
  const group = new THREE.Group();
  const halfSpan = 4.9;
  const archHeight = 6.2;

  const legGeo = new THREE.BoxGeometry(0.45, archHeight, 0.55);
  const legL = new THREE.Mesh(legGeo, mats.archFrame);
  legL.position.set(-halfSpan, archHeight / 2, 0);
  legL.rotation.z = -0.06;
  const legR = new THREE.Mesh(legGeo, mats.archFrame);
  legR.position.set(halfSpan, archHeight / 2, 0);
  legR.rotation.z = 0.06;
  group.add(legL, legR);

  const spanBar = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 0.5, 0.42, 0.55), mats.archFrame);
  spanBar.position.set(0, archHeight, 0);
  group.add(spanBar);

  // Overhead emerald stadium light strip
  const lightStrip = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 1.45, 0.1, 0.18), mats.archLamp);
  lightStrip.position.set(0, archHeight - 0.22, 0);
  group.add(lightStrip);

  // Side accent strips
  const sideLampGeo = new THREE.BoxGeometry(0.08, 2.2, 0.14);
  const lampL = new THREE.Mesh(sideLampGeo, mats.emeraldGlow);
  lampL.position.set(-halfSpan + 0.28, 2.1, 0);
  const lampR = new THREE.Mesh(sideLampGeo, mats.emeraldGlow);
  lampR.position.set(halfSpan - 0.28, 2.1, 0);
  group.add(lampL, lampR);

  return group;
}
