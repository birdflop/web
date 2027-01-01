import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clamp, damp, placeBubble, Point, stepTowards } from './flopbird';

export interface FlopbirdOptions {
  canvas: HTMLCanvasElement;
  /** Outline drawn around whatever he is pointing out. */
  ring: HTMLElement;
  /** Holds the speech bubbles, which follow his head. */
  bubbles: () => HTMLElement | undefined;
  /** Id of the element he should sit on, if any. */
  target: () => string | undefined;
}

// The canvas only covers the bird and moves with him. These are its edges in
// world units, measured from his feet, with room for raised wings.
const VIEW = { left: -0.8, right: 0.8, top: 1.2, bottom: -0.4 };
const VIEW_SIZE = VIEW.right - VIEW.left;

// Longest step to simulate at once. The time since the last frame can be
// minutes when the tab was in the background.
const MAX_FRAME = 0.1;
const FACING_CAMERA = Math.PI;

const reducedMotion = '(prefers-reduced-motion: reduce)';

async function loadBird() {
  const [gltf, texture] = await Promise.all([
    new GLTFLoader().loadAsync('/birdflop-bird.glb'),
    new THREE.TextureLoader().loadAsync('/birdflop-bird.png'),
  ]);

  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.flipY = false; // glTF textures usually have flipY = false

  const bird = gltf.scene;
  bird.scale.setScalar(0.5);
  bird.rotation.y = FACING_CAMERA;
  bird.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    (child.material as THREE.MeshStandardMaterial).map = texture;
  });

  const bone = (name: string) => {
    const object = bird.getObjectByName(name);
    if (!object) throw new Error(`Flopbird has no ${name}`);
    return object;
  };
  return {
    bird,
    texture,
    head: bone('head'),
    body: bone('body'),
    tail: bone('tail'),
    wingL: bone('left_wing'),
    wingR: bone('right_wing'),
    legL: bone('left_leg'),
    legR: bone('right_leg'),
  };
}

/** Brings Flopbird to life. Returns a function that removes every trace. */
export default function birdThreeJS(options: FlopbirdOptions) {
  const { canvas, ring } = options;
  const controller = new AbortController();
  const { signal } = controller;
  const motion = window.matchMedia(reducedMotion);

  let frame = 0;
  let model: Awaited<ReturnType<typeof loadBird>> | undefined;
  let renderer: THREE.WebGLRenderer | undefined;
  let placedBubbles: HTMLElement | undefined;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(
    VIEW.left,
    VIEW.right,
    VIEW.top,
    VIEW.bottom,
    0.1,
    100
  );
  camera.position.z = 6;

  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const sun = new THREE.DirectionalLight(0xffffff, 0.6);
  sun.position.set(5, 10, 7);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 0.4));

  /* Everything below is in pixels from the top left of the window */
  let unit = 0; // pixels per world unit
  let width = 0;
  let height = 0;
  let floor = 0; // lowest place for his feet

  function measure() {
    // Fixed positions are measured without the scrollbar.
    ({ clientWidth: width, clientHeight: height } = document.documentElement);
    unit = clamp(height / 7, 90, 160);
    // Phones have a navigation bar at the bottom, which he sits on.
    const bar = document.getElementById('nav-mobile')?.getBoundingClientRect();
    floor = bar?.height ? bar.top : height - 12;
    renderer?.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer?.setSize(unit * VIEW_SIZE, unit * VIEW_SIZE);
  }

  const home = (): Point => ({ x: width - 36, y: floor });
  const keepOnScreen = ({ x, y }: Point): Point => ({
    x: clamp(x, 36, width - 36),
    y: clamp(y, unit * 0.7, floor),
  });

  const mouse: Point = { x: 0, y: 0 };
  window.addEventListener(
    'pointermove',
    (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    },
    { signal, passive: true }
  );
  window.addEventListener('resize', measure, { signal });

  function updateRing(rect: DOMRect | undefined) {
    ring.hidden = !rect;
    if (!rect) return;
    ring.style.transform = `translate(${rect.left - 4}px, ${rect.top - 4}px)`;
    ring.style.width = `${rect.width + 8}px`;
    ring.style.height = `${rect.height + 8}px`;
  }

  /* Until this first runs, and after he is gone, the bubbles keep their
     default bottom-right position from the layout. */
  const bubbleProps = [
    'left',
    'right',
    'bottom',
    'margin-left',
    'margin-right',
    'align-items',
  ];
  function updateBubbles(
    el: HTMLElement | undefined,
    head: Point,
    target?: DOMRect
  ) {
    const first = el?.firstElementChild;
    if (!el || !first) return;
    const place = placeBubble(
      head,
      { halfWidth: unit * 0.25, top: head.y - unit * 0.25 },
      { width, height },
      {
        height: el.offsetHeight,
        minWidth: parseFloat(getComputedStyle(first).minWidth) || 0,
      },
      target
    );
    const other = place.side === 'left' ? 'right' : 'left';
    el.style.bottom = `${place.bottom}px`;
    el.style[place.side] = `${place.offset}px`;
    el.style[other] = 'auto';
    // The margin keeps the far side off the edge of the window.
    el.style.setProperty(`margin-${place.side}`, '0');
    el.style.setProperty(`margin-${other}`, '16px');
    el.style.alignItems = place.side === 'left' ? 'flex-start' : 'flex-end';
    placedBubbles = el;
  }

  const lookAt = new THREE.Vector3();
  function pose(time: number, dt: number, flying: boolean, waving: boolean) {
    const { bird, body, tail, wingL, wingR, legL, legR } = model!;
    const sway = Math.sin(time / 500) * 0.05;
    const ease = (from: number, to: number) => damp(from, to, 3, dt);

    const legs = flying ? 0 : 0.45;
    legL.rotation.x = ease(legL.rotation.x, legs);
    legR.rotation.x = ease(legR.rotation.x, legs);
    const lean = flying ? -36 : waving ? -20 : -28;
    body.rotation.x = ease(body.rotation.x, THREE.MathUtils.degToRad(lean));
    tail.rotation.x = flying ? -0.35 : -sway;

    // Every pose sets both wings in full, so none is left behind by another.
    wingL.rotation.x = wingR.rotation.x = -0.25;
    if (flying) {
      const flap = Math.sin(time / 25) * 0.5 - 0.5;
      wingL.rotation.z = flap;
      wingR.rotation.z = -flap;
    } else {
      wingL.rotation.z = sway;
      wingR.rotation.z = -sway;
      if (waving) {
        const right = bird.rotation.y < FACING_CAMERA;
        const wing = right ? wingR : wingL;
        wing.rotation.x = -Math.sin(time / 60) * 0.4;
        wing.rotation.z = right ? 2.5 : -2.5;
      }
    }
  }

  function look(time: number, dt: number, headAt: Point) {
    const { bird, head } = model!;
    lookAt
      .set((mouse.x - headAt.x) / unit, (headAt.y - mouse.y) / unit, 3)
      .applyQuaternion(bird.quaternion.clone().invert());
    // His beak points down the negative z axis.
    const yaw = Math.atan2(-lookAt.x, -lookAt.z);
    const pitch = Math.atan2(lookAt.y, Math.hypot(lookAt.x, lookAt.z));
    const nod = Math.sin(time / 500) * 0.05;
    head.rotation.y = damp(head.rotation.y, clamp(yaw, -0.6, 0.6), 7.5, dt);
    head.rotation.x = damp(
      head.rotation.x,
      clamp(pitch, -0.4, 0.4) + nod,
      7.5,
      dt
    );
  }

  const headWorld = new THREE.Vector3();
  function headPosition(at: Point): Point {
    model!.head.getWorldPosition(headWorld);
    return { x: at.x + headWorld.x * unit, y: at.y - headWorld.y * unit };
  }

  let position: Point | undefined;
  let perchedOn: string | undefined;
  let lastTime: number | undefined;

  function animate(now: number) {
    frame = requestAnimationFrame(animate);
    const still = motion.matches;
    const dt = Math.min((now - (lastTime ?? now)) / 1000, MAX_FRAME);
    lastTime = now;
    const time = still ? 0 : now;

    /* Where to */
    const id = options.target();
    const rect = id
      ? document.getElementById(id)?.getBoundingClientRect()
      : undefined;
    const target = rect?.width && rect.height ? rect : undefined;
    updateRing(target);
    const goal = target
      ? keepOnScreen({ x: target.left + target.width / 2, y: target.top })
      : home();
    const perch = target ? id : 'home';
    position ??= home();

    /* Get there. Once landed he stays on his perch while the page scrolls. */
    const distance = Math.hypot(goal.x - position.x, goal.y - position.y);
    if (still || (perchedOn === perch && distance < height / 4)) {
      position = goal;
    } else {
      perchedOn = undefined;
      const speed = clamp(distance * 2.5, 200, 1000);
      position = stepTowards(position, goal, speed * dt);
    }
    const flying = position.x !== goal.x || position.y !== goal.y;
    if (!flying) perchedOn = perch;

    /* Face where he's going, or the middle of the page when sitting */
    const towards = flying ? goal.x - position.x : width / 2 - position.x;
    const turn = Math.abs(towards) < 8 ? 0 : flying ? 0.95 : 0.6;
    const { bird } = model!;
    const facing = FACING_CAMERA + Math.sign(towards) * turn;
    bird.rotation.y = still ? facing : damp(bird.rotation.y, facing, 6, dt);

    const bubbles = options.bubbles();
    pose(time, still ? MAX_FRAME : dt, flying, !!bubbles?.childElementCount);
    const head = headPosition(position);
    if (!still) look(time, dt, head);
    updateBubbles(bubbles, head, target);

    const bob = flying ? Math.sin(time / 120) * 4 : 0;
    const left = position.x + VIEW.left * unit;
    const top = position.y - VIEW.top * unit + bob;
    canvas.style.transform = `translate(${left}px, ${top}px)`;
    renderer!.render(scene, camera);
  }

  function dispose() {
    controller.abort();
    cancelAnimationFrame(frame);
    updateRing(undefined);
    for (const prop of bubbleProps) placedBubbles?.style.removeProperty(prop);
    model?.bird.traverse((child) => {
      const mesh = child as Partial<THREE.Mesh>;
      mesh.geometry?.dispose();
      (mesh.material as THREE.Material | undefined)?.dispose();
    });
    model?.texture.dispose();
    renderer?.dispose();
    // Browsers only allow a handful of these at once, so hand it back now.
    renderer?.forceContextLoss();
  }

  loadBird()
    .then((loaded) => {
      if (signal.aborted) return;
      model = loaded;
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
      });
      scene.add(model.bird);
      measure();
      mouse.x = width / 2;
      mouse.y = height / 2;
      frame = requestAnimationFrame(animate);
    })
    .catch((error) => {
      // No WebGL, or the model didn't load: the page works fine without him.
      if (!signal.aborted) console.warn('Flopbird could not load:', error);
    });

  return dispose;
}
