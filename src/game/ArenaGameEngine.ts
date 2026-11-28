import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ArenaAudio } from './audio';
import {
  AthleteRig,
  createAthleteModel,
  createBarrierModel,
  createEnergyOrbModel,
  createSharedMaterials,
  createStadiumArchModel,
  SharedArenaMaterials,
} from './models';
import { ArenaTextureSet, createArenaTextures } from './textures';

export type ArenaPhase = 'title' | 'playing' | 'paused' | 'gameover';

export interface ArenaHudSnapshot {
  phase: ArenaPhase;
  score: number;
  distanceMeters: number;
  orbsCollected: number;
  combo: number;
  maxCombo: number;
  shields: number;
  speedKmh: number;
  durationSeconds: number;
  muted: boolean;
}

interface ActiveObstacle {
  mesh: THREE.Group;
  lane: number; // -1, 0, 1
  variant: 'low' | 'full';
  z: number;
  hit: boolean;
}

interface ActiveOrb {
  root: THREE.Group;
  crystal: THREE.Mesh;
  ring: THREE.Mesh;
  lane: number;
  z: number;
  collected: boolean;
  phaseOffset: number;
}

interface ParticleState {
  active: boolean;
  life: number;
  maxLife: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  scale: number;
}

const LANE_X = [-2.4, 0, 2.4] as const;
const TRACK_WIDTH = 8.4;
const TRACK_LENGTH = 150;
const ARCH_SPACING = 18;
const ARCH_COUNT = 9;
const PARTICLE_POOL_SIZE = 48;

function detectSoftwareWebGL(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '')
      : String(gl.getParameter(gl.RENDERER) ?? '');
    return /SwiftShader|llvmpipe|Software|ANGLE.*Direct3D11.*WARP|Microsoft Basic Render/i.test(
      rendererStr
    );
  } catch {
    return true;
  }
}

function afterDraw(fn: () => void): number {
  return requestAnimationFrame(() => requestAnimationFrame(fn));
}

export class ArenaGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: ArenaHudSnapshot) => void;
  private onRunFinished: (summary: ArenaHudSnapshot) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget;

  private textures: ArenaTextureSet;
  private mats: SharedArenaMaterials;
  private audio = new ArenaAudio();

  private athlete: AthleteRig;
  private trackMesh: THREE.Mesh;
  private arches: THREE.Group[] = [];
  private obstacles: ActiveObstacle[] = [];
  private orbs: ActiveOrb[] = [];

  // Pooled burst particles
  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleState[] = [];
  private scratchDummy = new THREE.Object3D();
  private scratchCamPos = new THREE.Vector3();
  private scratchLookTarget = new THREE.Vector3();
  private scratchColor = new THREE.Color();

  // Simulation state
  private phase: ArenaPhase = 'title';
  private running = true;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private runDuration = 0;
  private lastHudEmit = 0;

  // Player kinematics
  private targetLane = 0; // -1, 0, 1
  private currentX = 0;
  private playerY = 0;
  private velocityY = 0;
  private isGrounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private invulnerableTimer = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;

  // Score & pacing
  private speed = 19; // units/sec
  private distance = 0;
  private score = 0;
  private orbsCollected = 0;
  private combo = 0;
  private maxCombo = 0;
  private shields = 3;
  private spawnCooldown = 0.6;
  private orbSpawnCooldown = 0.45;
  private lastObstacleLane = 0;

  // Touch swipe tracking
  private touchStartX: number | null = null;
  private touchStartY: number | null = null;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: ArenaHudSnapshot) => void,
    onRunFinished: (summary: ArenaHudSnapshot) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onRunFinished = onRunFinished;

    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene, sky horizon & depth fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070d0b);
    this.scene.fog = new THREE.FogExp2(0x070d0b, 0.0155);

    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.1, 180);
    this.camera.position.set(0, 4.4, 8.6);

    // Procedural studio IBL via RoomEnvironment on EVERY device (prevents flat/dead metals)
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = this.pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();

    // Cohesive 3-point stadium lighting
    const hemi = new THREE.HemisphereLight(0xa5e6d2, 0x15231e, 0.92);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
    keyLight.position.set(8, 16, 10);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 42;
      keyLight.shadow.camera.left = -9;
      keyLight.shadow.camera.right = 9;
      keyLight.shadow.camera.top = 12;
      keyLight.shadow.camera.bottom = -12;
      keyLight.shadow.bias = -0.0005;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x34d399, 0.85);
    rimLight.position.set(-7, 6, -14);
    this.scene.add(rimLight);

    // Procedural PBR textures & shared materials
    this.textures = createArenaTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.mats = createSharedMaterials(this.textures);

    // Build running track & dark arena surround floor
    const surroundFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 180),
      new THREE.MeshStandardMaterial({ color: 0x060a09, roughness: 0.95, metalness: 0.05 })
    );
    surroundFloor.rotation.x = -Math.PI / 2;
    surroundFloor.position.set(0, -0.06, -55);
    this.scene.add(surroundFloor);

    const trackGeo = new THREE.PlaneGeometry(TRACK_WIDTH, TRACK_LENGTH);
    const trackMat = new THREE.MeshStandardMaterial({
      map: this.textures.trackAlbedo,
      roughnessMap: this.textures.trackRoughness,
      roughness: 0.85,
      metalness: 0.14,
    });
    this.trackMesh = new THREE.Mesh(trackGeo, trackMat);
    this.trackMesh.rotation.x = -Math.PI / 2;
    this.trackMesh.position.set(0, 0, -56);
    this.trackMesh.receiveShadow = !this.isSoftwareGl;
    this.scene.add(this.trackMesh);

    // Side concrete curbs framing the running track
    const curbGeo = new THREE.BoxGeometry(0.42, 0.24, TRACK_LENGTH);
    const curbL = new THREE.Mesh(curbGeo, this.mats.archFrame);
    curbL.position.set(-TRACK_WIDTH / 2 - 0.21, 0.1, -56);
    const curbR = new THREE.Mesh(curbGeo, this.mats.archFrame);
    curbR.position.set(TRACK_WIDTH / 2 + 0.21, 0.1, -56);
    this.scene.add(curbL, curbR);

    // Trackside stadium floodlight arches
    for (let i = 0; i < ARCH_COUNT; i++) {
      const arch = createStadiumArchModel(this.mats);
      arch.position.set(0, 0, 12 - i * ARCH_SPACING);
      this.arches.push(arch);
      this.scene.add(arch);
    }

    // Hero Athlete
    this.athlete = createAthleteModel(this.mats);
    this.athlete.root.position.set(0, 0, 0);
    this.scene.add(this.athlete.root);

    // Pre-allocated pooled burst particles
    const pGeo = new THREE.OctahedronGeometry(0.11, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_POOL_SIZE);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        life: 0,
        maxLife: 0.45,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        scale: 0,
      });
      this.scratchDummy.position.set(0, -100, 0);
      this.scratchDummy.scale.setScalar(0.001);
      this.scratchDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.scratchDummy.matrix);
      this.particleMesh.setColorAt(i, this.scratchColor.setHex(0x34d399));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Event bindings
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('blur', this.handleWindowBlur);
    this.renderer.domElement.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    this.renderer.domElement.addEventListener('touchend', this.handleTouchEnd, { passive: true });

    this.emitHud(true);
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  public startRun(): void {
    this.audio.unlock();
    this.audio.playStart();
    this.clearDynamicEntities();

    this.phase = 'playing';
    this.targetLane = 0;
    this.currentX = 0;
    this.playerY = 0;
    this.velocityY = 0;
    this.isGrounded = true;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.invulnerableTimer = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;

    this.speed = 19.5;
    this.distance = 0;
    this.score = 0;
    this.orbsCollected = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.shields = 3;
    this.runDuration = 0;
    this.spawnCooldown = 0.7;
    this.orbSpawnCooldown = 0.35;

    this.athlete.root.position.set(0, 0, 0);
    this.athlete.body.visible = true;
    this.emitHud(true);
  }

  public pause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.emitHud(true);
    }
  }

  public resume(): void {
    if (this.phase === 'paused') {
      this.audio.unlock();
      this.phase = 'playing';
      this.lastTimestamp = performance.now();
      this.emitHud(true);
    }
  }

  public togglePause(): void {
    if (this.phase === 'playing') this.pause();
    else if (this.phase === 'paused') this.resume();
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.emitHud(true);
    return muted;
  }

  public shiftLane(delta: -1 | 1): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    const next = Math.max(-1, Math.min(1, this.targetLane + delta));
    if (next !== this.targetLane) {
      this.targetLane = next;
      this.audio.playLaneShift();
    }
  }

  public triggerJump(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.jumpBufferTimer = 0.12;
  }

  public getPhase(): ArenaPhase {
    return this.phase;
  }

  private scheduleNextFrame(): void {
    if (!this.running) return;
    if (this.isSoftwareGl) {
      this.rafId = afterDraw(this.tick);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (!this.running) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.update(dt, now);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private update(dt: number, now: number): void {
    if (this.phase === 'paused') {
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateParticles(dt * 0.35);
      this.updateCamera(dt);
      return;
    }

    this.elapsedTime += dt;

    if (this.phase === 'title' || this.phase === 'gameover') {
      // Subtle ambient track scroll & hero idle warm-up bounce
      const idleSpeed = this.phase === 'title' ? 8.5 : 3.5;
      this.textures.trackAlbedo.offset.y -= (idleSpeed * dt) / 10.7;
      this.textures.trackRoughness.offset.y = this.textures.trackAlbedo.offset.y;
      this.scrollArches(idleSpeed, dt);

      const stride = this.elapsedTime * 7.5;
      this.athlete.body.position.y = Math.abs(Math.sin(stride)) * 0.08;
      this.athlete.body.rotation.set(0.06, 0, 0);
      this.athlete.leftLeg.rotation.x = Math.sin(stride) * 0.55;
      this.athlete.rightLeg.rotation.x = -Math.sin(stride) * 0.55;
      this.athlete.leftArm.rotation.x = -Math.sin(stride) * 0.45;
      this.athlete.rightArm.rotation.x = Math.sin(stride) * 0.45;
      this.athlete.root.position.set(0, 0, 0);

      this.updateParticles(dt);
      this.updateCamera(dt);
      return;
    }

    // Playing state simulation
    this.runDuration += dt;
    this.speed = Math.min(37, 19.5 + this.runDuration * 0.34);
    const frameDist = this.speed * dt;
    this.distance += frameDist;
    this.score += frameDist * (1.2 + Math.min(this.combo, 10) * 0.15);

    // Scroll track surface & stadium arches
    this.textures.trackAlbedo.offset.y -= frameDist / 10.7;
    this.textures.trackRoughness.offset.y = this.textures.trackAlbedo.offset.y;
    this.scrollArches(this.speed, dt);

    // Horizontal lane interpolation with crisp lean
    const targetX = LANE_X[this.targetLane + 1];
    const prevX = this.currentX;
    this.currentX = THREE.MathUtils.lerp(this.currentX, targetX, 1 - Math.exp(-15 * dt));
    const lateralVel = (this.currentX - prevX) / dt;

    // Jump physics with coyote time + input buffering
    if (this.isGrounded) {
      this.coyoteTimer = 0.09;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      if (this.coyoteTimer > 0) {
        this.velocityY = 12.8;
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.audio.playJump();
        this.spawnBurst(this.currentX, 0.25, 0, 0x34d399, 8);
      }
    }

    if (!this.isGrounded || this.playerY > 0) {
      this.velocityY -= 34 * dt;
      this.playerY += this.velocityY * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.velocityY = 0;
        this.isGrounded = true;
      }
    }

    // Update athlete transforms & procedural stride animation
    this.athlete.root.position.set(this.currentX, 0, 0);
    this.athlete.body.position.y = this.playerY;
    this.athlete.body.rotation.z = THREE.MathUtils.clamp(-lateralVel * 0.032, -0.28, 0.28);

    // Scale shadow inversely with jump height
    const shadowScale = Math.max(0.45, 1 - this.playerY * 0.18);
    this.athlete.shadowDisc.scale.setScalar(shadowScale);

    if (this.isGrounded) {
      const strideRate = this.elapsedTime * (this.speed * 0.62);
      this.athlete.body.position.y = Math.abs(Math.sin(strideRate)) * 0.11;
      this.athlete.body.rotation.x = 0.14;
      this.athlete.leftLeg.rotation.x = Math.sin(strideRate) * 0.85;
      this.athlete.rightLeg.rotation.x = -Math.sin(strideRate) * 0.85;
      this.athlete.leftArm.rotation.x = -Math.sin(strideRate) * 0.72;
      this.athlete.rightArm.rotation.x = Math.sin(strideRate) * 0.72;
    } else {
      // Athletic airborne tuck pose
      this.athlete.body.rotation.x = 0.22;
      this.athlete.leftLeg.rotation.x = -0.55;
      this.athlete.rightLeg.rotation.x = 0.45;
      this.athlete.leftArm.rotation.x = -0.8;
      this.athlete.rightArm.rotation.x = -0.6;
    }

    // Invulnerability flicker feedback after collision
    if (this.invulnerableTimer > 0) {
      this.invulnerableTimer = Math.max(0, this.invulnerableTimer - dt);
      this.athlete.body.visible = Math.floor(this.invulnerableTimer * 18) % 2 === 0;
    } else {
      this.athlete.body.visible = true;
    }

    // Spawn obstacles & emerald energy orbs
    this.spawnCooldown -= dt;
    if (this.spawnCooldown <= 0) {
      this.spawnObstacleWave();
      const pacing = Math.max(0.56, 1.24 - this.runDuration * 0.011);
      this.spawnCooldown = pacing + Math.random() * 0.28;
    }

    this.orbSpawnCooldown -= dt;
    if (this.orbSpawnCooldown <= 0) {
      this.spawnOrbLine();
      this.orbSpawnCooldown = 1.15 + Math.random() * 0.55;
    }

    this.updateObstacles(frameDist);
    this.updateOrbs(frameDist, dt);
    this.updateParticles(dt);
    this.updateCamera(dt);

    if (now - this.lastHudEmit > 85) {
      this.emitHud(false);
      this.lastHudEmit = now;
    }
  }

  private scrollArches(speed: number, dt: number): void {
    const step = speed * dt;
    const minZ = 12 - ARCH_COUNT * ARCH_SPACING;
    for (const arch of this.arches) {
      arch.position.z += step;
      if (arch.position.z > 14) {
        arch.position.z = minZ + (arch.position.z - 14);
      }
    }
  }

  private spawnObstacleWave(): void {
    // Always guarantee at least 1 clear lane so patterns are fair and skill-based
    const lanes: number[] = [-1, 0, 1];
    const openLane = lanes[Math.floor(Math.random() * lanes.length)];
    const doubleChance = Math.min(0.55, 0.22 + this.runDuration * 0.008);
    const spawnTwo = Math.random() < doubleChance;

    const blockedLanes = lanes.filter((l) => l !== openLane);
    const chosenLanes = spawnTwo
      ? blockedLanes
      : [blockedLanes[Math.floor(Math.random() * blockedLanes.length)]];

    // Prevent repetitive identical single-lane spawns
    if (chosenLanes.length === 1 && chosenLanes[0] === this.lastObstacleLane && Math.random() < 0.5) {
      chosenLanes[0] = openLane;
    }
    this.lastObstacleLane = chosenLanes[0];

    for (const lane of chosenLanes) {
      const variant: 'low' | 'full' = Math.random() < 0.52 ? 'low' : 'full';
      const mesh = createBarrierModel(variant, this.mats);
      const z = -98;
      mesh.position.set(LANE_X[lane + 1], 0, z);
      this.scene.add(mesh);
      this.obstacles.push({ mesh, lane, variant, z, hit: false });
    }
  }

  private spawnOrbLine(): void {
    const lane = [-1, 0, 1][Math.floor(Math.random() * 3)];
    const count = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const orb = createEnergyOrbModel(this.mats);
      const z = -88 - i * 4.2;
      orb.root.position.set(LANE_X[lane + 1], 0, z);
      this.scene.add(orb.root);
      this.orbs.push({
        ...orb,
        lane,
        z,
        collected: false,
        phaseOffset: i * 0.7 + Math.random() * 2,
      });
    }
  }

  private updateObstacles(frameDist: number): void {
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.z += frameDist;
      obs.mesh.position.z = obs.z;

      // Forgiving hitbox collision check
      if (!obs.hit && this.invulnerableTimer <= 0 && Math.abs(obs.z) < 0.85) {
        const dx = Math.abs(this.currentX - LANE_X[obs.lane + 1]);
        if (dx < 0.88) {
          const clearedByJump = obs.variant === 'low' && this.playerY > 0.92;
          if (!clearedByJump) {
            obs.hit = true;
            this.handleObstacleImpact(obs);
          }
        }
      }

      if (obs.z > 12) {
        this.scene.remove(obs.mesh);
        this.obstacles.splice(i, 1);
      }
    }
  }

  private updateOrbs(frameDist: number, dt: number): void {
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      orb.z += frameDist;
      orb.root.position.z = orb.z;

      orb.crystal.rotation.y += dt * 2.8;
      orb.ring.rotation.x += dt * 2.1;
      orb.ring.rotation.y -= dt * 1.9;
      const bobY = 1.05 + Math.sin(this.elapsedTime * 4.5 + orb.phaseOffset) * 0.14;
      orb.crystal.position.y = bobY;
      orb.ring.position.y = bobY;

      if (!orb.collected && Math.abs(orb.z) < 1.05) {
        const dx = Math.abs(this.currentX - LANE_X[orb.lane + 1]);
        if (dx < 1.05 && this.playerY < 2.2) {
          orb.collected = true;
          this.orbsCollected += 1;
          this.combo += 1;
          if (this.combo > this.maxCombo) this.maxCombo = this.combo;
          this.score += 50 + Math.min(this.combo, 15) * 15;
          this.audio.playOrbPickup(this.combo);
          this.spawnBurst(orb.root.position.x, bobY, orb.z, 0x34d399, 12);
          this.scene.remove(orb.root);
          this.orbs.splice(i, 1);
          this.emitHud(true);
          continue;
        }
      }

      if (orb.z > 10) {
        this.scene.remove(orb.root);
        this.orbs.splice(i, 1);
      }
    }
  }

  private handleObstacleImpact(obs: ActiveObstacle): void {
    this.shields -= 1;
    this.combo = 0;
    this.hitstopTimer = 0.048;
    this.shakeIntensity = 0.42;
    this.invulnerableTimer = 1.35;
    this.audio.playHit();
    this.spawnBurst(this.currentX, 1.0, obs.z, 0xf97316, 18);

    if (this.shields <= 0) {
      this.shields = 0;
      this.phase = 'gameover';
      this.athlete.body.visible = true;
      const finalSnap = this.buildHudSnapshot();
      this.onHudUpdate(finalSnap);
      this.onRunFinished(finalSnap);
    } else {
      this.emitHud(true);
    }
  }

  private spawnBurst(x: number, y: number, z: number, hexColor: number, count: number): void {
    let spawned = 0;
    this.scratchColor.setHex(hexColor);
    for (let i = 0; i < PARTICLE_POOL_SIZE && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.life = 0;
        p.maxLife = 0.32 + Math.random() * 0.25;
        p.pos.set(x, y, z);
        const angle = Math.random() * Math.PI * 2;
        const speed = 2.5 + Math.random() * 4.5;
        p.vel.set(Math.cos(angle) * speed, 1.5 + Math.random() * 4.2, Math.sin(angle) * speed);
        p.scale = 0.7 + Math.random() * 0.7;
        this.particleMesh.setColorAt(i, this.scratchColor);
        spawned += 1;
      }
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.scratchDummy.position.set(0, -100, 0);
        this.scratchDummy.scale.setScalar(0.001);
        this.scratchDummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.scratchDummy.matrix);
        continue;
      }
      p.vel.y -= 11 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const t = 1 - p.life / p.maxLife;
      this.scratchDummy.position.copy(p.pos);
      this.scratchDummy.rotation.set(p.life * 6, p.life * 8, 0);
      this.scratchDummy.scale.setScalar(Math.max(0.01, p.scale * t));
      this.scratchDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.scratchDummy.matrix);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'title') {
      const orbitAngle = Math.sin(this.elapsedTime * 0.38) * 0.55;
      this.scratchCamPos.set(Math.sin(orbitAngle) * 5.8, 3.1 + Math.sin(this.elapsedTime * 0.6) * 0.25, Math.cos(orbitAngle) * 6.2);
      this.camera.position.lerp(this.scratchCamPos, 1 - Math.exp(-3.5 * dt));
      this.scratchLookTarget.set(0, 1.25, -4);
      this.camera.lookAt(this.scratchLookTarget);
      return;
    }

    // Dynamic chase camera with subtle lateral follow & decaying shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.001) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.9);
    }

    this.scratchCamPos.set(this.currentX * 0.52 + shakeX, 3.85 + this.playerY * 0.28 + shakeY, 7.6);
    this.camera.position.lerp(this.scratchCamPos, 1 - Math.exp(-9 * dt));
    this.scratchLookTarget.set(this.currentX * 0.35, 1.35 + this.playerY * 0.2, -14);
    this.camera.lookAt(this.scratchLookTarget);
  }

  private clearDynamicEntities(): void {
    for (const obs of this.obstacles) {
      this.scene.remove(obs.mesh);
    }
    this.obstacles = [];
    for (const orb of this.orbs) {
      this.scene.remove(orb.root);
    }
    this.orbs = [];
  }

  private buildHudSnapshot(): ArenaHudSnapshot {
    return {
      phase: this.phase,
      score: Math.round(this.score),
      distanceMeters: Math.round(this.distance),
      orbsCollected: this.orbsCollected,
      combo: this.combo,
      maxCombo: this.maxCombo,
      shields: this.shields,
      speedKmh: Math.round(this.speed * 1.45),
      durationSeconds: Math.round(this.runDuration),
      muted: this.audio.isMuted(),
    };
  }

  private emitHud(force: boolean): void {
    if (force) {
      this.lastHudEmit = performance.now();
    }
    this.onHudUpdate(this.buildHudSnapshot());
  }

  private handleResize = (): void => {
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleWindowBlur = (): void => {
    if (this.phase === 'playing') {
      this.pause();
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;

    if (this.phase === 'title' || this.phase === 'gameover') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.startRun();
      }
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      this.togglePause();
      return;
    }

    if (this.phase !== 'playing') return;

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      e.preventDefault();
      this.shiftLane(-1);
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      e.preventDefault();
      this.shiftLane(1);
    } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      this.triggerJump();
    }
  };

  private handleTouchStart = (e: TouchEvent): void => {
    if (e.touches.length !== 1) return;
    this.touchStartX = e.touches[0].clientX;
    this.touchStartY = e.touches[0].clientY;
  };

  private handleTouchEnd = (e: TouchEvent): void => {
    if (this.touchStartX === null || this.touchStartY === null || e.changedTouches.length === 0) {
      return;
    }
    const dx = e.changedTouches[0].clientX - this.touchStartX;
    const dy = e.changedTouches[0].clientY - this.touchStartY;
    this.touchStartX = null;
    this.touchStartY = null;

    if (this.phase !== 'playing') return;
    if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy)) {
      this.shiftLane(dx > 0 ? 1 : -1);
    } else if (dy < -28 || (Math.abs(dx) < 18 && Math.abs(dy) < 18)) {
      this.triggerJump();
    }
  };

  public dispose(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.renderer.domElement.removeEventListener('touchstart', this.handleTouchStart);
    this.renderer.domElement.removeEventListener('touchend', this.handleTouchEnd);

    this.clearDynamicEntities();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
      }
    });

    this.mats.dispose();
    this.textures.dispose();
    this.envRenderTarget.dispose();
    this.pmremGenerator.dispose();
    this.audio.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
