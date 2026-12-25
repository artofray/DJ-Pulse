import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { floorHeight, step } from './walk';

const MODEL = '/music_machine_vr_studio.glb';
const SCREEN = 'LarryVideoScreen_Display';
const EYE_HEIGHT = 1.65;
const WALK_SPEED = 2; // m/s
const TURN = Math.PI / 4;

/** Everything that never moves becomes one mesh per material: far fewer draw calls for the headset. */
function mergeStatic(root: THREE.Object3D, keep: Set<string>): void {
  root.updateMatrixWorld(true);
  const byMaterial = new Map<THREE.Material, THREE.Mesh[]>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || keep.has(o.name)) return;
    byMaterial.set(o.material, [...(byMaterial.get(o.material) ?? []), o]);
  });
  for (const [material, meshes] of byMaterial) {
    // The model's neon is bright enough to wash out to white; cap it so the colours show.
    if (material instanceof THREE.MeshStandardMaterial) material.emissiveIntensity = Math.min(1, material.emissiveIntensity);
    const merged = mergeGeometries(meshes.map((m) => m.geometry.clone().applyMatrix4(m.matrixWorld)));
    if (!merged) continue;
    meshes.forEach((m) => {
      m.removeFromParent();
      m.geometry.dispose();
    });
    root.add(new THREE.Mesh(merged, material));
  }
}

export interface Studio {
  loaded: Promise<void>;
  enterVr(): Promise<void>;
  /** Show a live stream on the jam bay screen. */
  showOnScreen(stream: MediaStream): void;
  dispose(): void;
}

export function createStudio(container: HTMLElement): Studio {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  container.append(renderer.domElement);
  const canvas = renderer.domElement;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050407');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.25;
  pmrem.dispose();

  // The model has glowing strips but no lights. No shadows: too costly on a headset.
  const light = (color: string, power: number, x: number, y: number, z: number) => {
    const l = new THREE.PointLight(color, power, 0, 2);
    l.position.set(x, y, z);
    scene.add(l);
  };
  light('#ffd9b0', 14, 0, 3.0, 1.5);
  light('#ffd9b0', 10, 0, 3.2, -2.6);
  light('#ff3bd4', 9, -4.6, 3.0, 0.5);
  light('#21d4fd', 9, 4.4, 3.0, -1.2);

  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 40);
  camera.rotation.order = 'YXZ';
  const rig = new THREE.Group(); // where the play space sits in the studio
  rig.position.set(0, 0, 1.5);
  rig.add(camera);
  scene.add(rig);
  camera.position.y = EYE_HEIGHT;

  const video = document.createElement('video');
  video.muted = true; // sound comes from the jam link, never from here
  video.playsInline = true;
  const texture = new THREE.VideoTexture(video);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false; // glTF UVs start at the top

  let ball: THREE.Object3D | undefined;
  let disposed = false;
  const loaded = new GLTFLoader().loadAsync(MODEL).then(({ scene: model }) => {
    if (disposed) return;
    mergeStatic(model, new Set([SCREEN, 'DiscoBall']));
    ball = model.getObjectByName('DiscoBall');
    const screen = model.getObjectByName(SCREEN);
    if (!(screen instanceof THREE.Mesh)) throw new Error(`The studio model has no ${SCREEN}`);
    screen.material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    scene.add(model);
  });

  // Moving: headset sticks, or WASD and drag on a normal screen.
  const keys = new Set<string>();
  const head = new THREE.Vector3();
  const forward = new THREE.Vector3();
  let turnReady = true;

  const walk = (right: number, ahead: number, dt: number) => {
    camera.getWorldPosition(head);
    if (right || ahead) {
      camera.getWorldDirection(forward).setY(0).normalize();
      const d = WALK_SPEED * dt;
      const next = step(head.x, head.z, (forward.x * ahead - forward.z * right) * d, (forward.z * ahead + forward.x * right) * d);
      rig.position.x += next.x - head.x;
      rig.position.z += next.z - head.z;
      head.set(next.x, head.y, next.z);
    }
    rig.position.y = floorHeight(head.x, head.z);
  };

  const snapTurn = (angle: number) => {
    camera.getWorldPosition(head); // turn around the wearer, not the middle of their play space
    rig.position.sub(head).applyAxisAngle(THREE.Object3D.DEFAULT_UP, angle).add(head);
    rig.rotation.y += angle;
  };

  const dead = (v: number) => (Math.abs(v) < 0.2 ? 0 : v);
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const session = renderer.xr.getSession();
    let right = 0;
    let ahead = 0;
    if (session) {
      for (const source of session.inputSources) {
        const axes = source.gamepad?.axes;
        if (!axes || axes.length < 4) continue;
        if (source.handedness === 'left') {
          right = dead(axes[2]);
          ahead = -dead(axes[3]);
        } else if (source.handedness === 'right') {
          if (Math.abs(axes[2]) < 0.3) turnReady = true;
          else if (turnReady && Math.abs(axes[2]) > 0.7) {
            turnReady = false;
            snapTurn(axes[2] > 0 ? -TURN : TURN);
          }
        }
      }
    } else {
      right = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
      ahead = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
    }
    walk(right, ahead, dt);
    if (ball) ball.rotation.y += dt * 0.3;
    renderer.render(scene, camera);
  });

  const events = new AbortController();
  const on = { signal: events.signal };
  window.addEventListener('keydown', (e) => {
    if (!(e.target instanceof HTMLInputElement)) keys.add(e.code);
  }, on);
  window.addEventListener('keyup', (e) => keys.delete(e.code), on);
  window.addEventListener('blur', () => keys.clear(), on);
  canvas.addEventListener('pointerdown', (e) => canvas.setPointerCapture(e.pointerId), on);
  canvas.addEventListener('pointermove', (e) => {
    if (!canvas.hasPointerCapture(e.pointerId) || renderer.xr.isPresenting) return;
    camera.rotation.y += e.movementX * 0.004;
    camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x + e.movementY * 0.004, -1.4, 1.4);
  }, on);
  renderer.xr.addEventListener('sessionend', () => {
    camera.position.set(0, EYE_HEIGHT, 0);
    camera.rotation.set(0, 0, 0);
  });

  const resize = new ResizeObserver(() => {
    if (renderer.xr.isPresenting || !container.clientHeight) return;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(container.clientWidth, container.clientHeight);
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
  });
  resize.observe(container);

  return {
    loaded,
    async enterVr() {
      const session = await navigator.xr!.requestSession('immersive-vr', { requiredFeatures: ['local-floor'] });
      await renderer.xr.setSession(session);
    },
    showOnScreen(stream) {
      video.srcObject = stream;
      void video.play().catch(() => {}); // interrupted when the page closes
    },
    dispose() {
      disposed = true;
      events.abort();
      resize.disconnect();
      void renderer.xr.getSession()?.end();
      renderer.setAnimationLoop(null);
      video.srcObject = null;
      texture.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
