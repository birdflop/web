import { Signal } from '@qwik.dev/core';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { NotificationType } from './Notification';
import { FlopbirdStore } from '~/routes/layout';

function targetElement(id?: string) {
  const oldEl = document.querySelector('.bird-target');
  if (oldEl)
    oldEl.classList.remove('outline-3', 'outline-lum-accent', 'bird-target');

  if (!id) return;
  const el = document.getElementById(id);
  if (!el) return;

  el.classList.add(
    'outline-3',
    'outline-lum-accent',
    'bird-target',
    'rounded-lum'
  );
  const rect = el.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top,
  };
}

export default async function birdThreeJS(
  birdRef: Signal<HTMLCanvasElement | undefined>,
  anchorElementRef: Signal<HTMLDivElement | undefined>,
  notifications: NotificationType[],
  birdStore: FlopbirdStore
) {
  // check if birdRef is defined
  if (!birdRef.value)
    return console.warn('birdRef is undefined in birdThreeJS');

  // Scene
  const scene = new THREE.Scene();
  scene.background = new THREE.TextureLoader().load('');

  // get width of window
  let width = window.innerWidth;
  let height = window.innerHeight;
  let aspect = width / height;
  const viewSize = 3.5;

  // Camera
  const camera = new THREE.OrthographicCamera(
    -viewSize * aspect,
    viewSize * aspect, // left, right
    viewSize,
    -viewSize, // top, bottom
    0.1,
    1000 // near, far
  );
  camera.position.z = 6;

  // Renderer
  const renderer = new THREE.WebGLRenderer({
    canvas: birdRef.value,
    antialias: true,
  });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(width, height);
  renderer.render(scene, camera);

  // Lights
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
  scene.add(ambientLight);
  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.6);
  directionalLight.position.set(5, 10, 7);
  scene.add(directionalLight);
  const hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.4);
  scene.add(hemisphereLight);

  // GLTF Loader for parrot model
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync('/birdflop-bird.glb');
  const bird = gltf.scene;
  bird.scale.set(0.5, 0.5, 0.5);
  bird.rotation.y = 2.5; // temp until bird moves around
  bird.rotation.x = 0;

  // Texture Loader for parrot obj
  const parrotTexture = new THREE.TextureLoader().load('/birdflop-bird.png');
  if (!parrotTexture) return;
  parrotTexture.colorSpace = THREE.SRGBColorSpace;
  parrotTexture.minFilter = THREE.NearestFilter;
  parrotTexture.magFilter = THREE.NearestFilter;

  // Apply texture to bird model
  bird.traverse((child: THREE.Object3D) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh<
        THREE.BufferGeometry,
        THREE.MeshStandardMaterial
      >;
      mesh.material.map = parrotTexture;
      mesh.material.map.flipY = false; // glTF textures usually have flipY = false
    }
  });

  // Bird bones
  const body = bird.getObjectByName('body');
  const wingL = bird.getObjectByName('left_wing');
  const wingR = bird.getObjectByName('right_wing');
  const tail = bird.getObjectByName('tail');
  const legL = bird.getObjectByName('left_leg');
  const legR = bird.getObjectByName('right_leg');
  const head = bird.getObjectByName('head');
  if (!body || !wingL || !wingR || !tail || !legL || !legR || !head)
    return console.warn('One or more bones not found! Not rendering bird.');

  // Initial bone rotations
  head.rotation.x += 0.15;
  body.rotation.x = THREE.MathUtils.degToRad(-28);
  wingL.rotation.x = -0.25;
  wingR.rotation.x = -0.25;
  tail.rotation.x = -0.35;

  // Position bird near bottom-right corner
  const margin = 0.25;
  bird.position.set(
    camera.right - margin, // near right edge
    camera.bottom + margin, // near bottom edge (negative number + positive margin = near bottom)
    0
  );

  // Handle window resize
  function onWindowResize() {
    width = window.innerWidth;
    height = window.innerHeight;
    aspect = width / height;

    camera.left = -viewSize * aspect;
    camera.right = viewSize * aspect;
    camera.top = viewSize;
    camera.bottom = -viewSize;

    camera.updateProjectionMatrix();

    renderer.setSize(width, height);
  }
  window.addEventListener('resize', onWindowResize);

  // Add bird to scene
  scene.add(bird);

  // Animation state
  let emote: 'waving' | undefined;
  let flying = false;

  // Track mouse position
  const mouse = { x: 0, y: 0 };
  window.addEventListener('mousemove', (e) => {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
  });

  // Head look at mouse
  const headWorldPos = new THREE.Vector3();
  const targetLocal = new THREE.Vector3();
  function updateHeadLook(time: number) {
    if (!head || !bird) return;

    // Head position in world space
    head.getWorldPosition(headWorldPos);

    const mouseWorld = new THREE.Vector3(
      mouse.x * camera.right,
      mouse.y * camera.top,
      0
    );

    // Direction to mouse in world space
    targetLocal.copy(mouseWorld).sub(headWorldPos);

    // Convert direction into BODY local space
    bird.worldToLocal(targetLocal);

    // Compute angles relative to body forward
    const yaw = Math.atan2(targetLocal.x, targetLocal.z);
    const pitch = Math.atan2(
      targetLocal.y,
      Math.sqrt(targetLocal.x * targetLocal.x + targetLocal.z * targetLocal.z)
    );

    // Clamp like Minecraft
    const clampedYaw = -THREE.MathUtils.clamp(yaw, -0.6, 0.6);
    const clampedPitch = THREE.MathUtils.clamp(pitch, -0.4, 0.4);

    // Idle motion
    const idle = Math.sin(time * 0.002) * 0.05;

    // Smooth interpolation
    head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, clampedYaw, 0.12);
    head.rotation.x = THREE.MathUtils.lerp(
      head.rotation.x,
      clampedPitch + idle,
      0.12
    );

    // Kill roll
    head.rotation.z = 0;
  }

  // Convert world position to screen position
  function worldToScreen(pos: THREE.Vector3, camera: THREE.OrthographicCamera) {
    const vector = pos.clone().project(camera);

    return {
      x: (vector.x * 0.5 + 0.5) * window.innerWidth,
      y: (-vector.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  function screenToWorld(
    x: number,
    y: number,
    camera: THREE.OrthographicCamera
  ) {
    const width = window.innerWidth;
    const height = window.innerHeight;

    // Normalized device coordinates (NDC) from -1 to 1
    const ndcX = (x / width) * 2 - 1;
    const ndcY = -(y / height) * 2 + 1;

    // Map NDC to world coordinates using camera frustum size
    const worldX = ndcX * camera.right; // since right = positive max X
    const worldY = ndcY * camera.top; // since top = positive max Y

    return new THREE.Vector3(worldX, worldY, 0);
  }

  // Anchor speech bubble to head. Until this first runs, the notifications
  // keep their default bottom-right position from the layout.
  const anchorProps = ['left', 'top', 'right', 'bottom', 'margin-left'];
  function updateAnchorElement() {
    const el = anchorElementRef.value;
    if (!head || !el) return;
    head.getWorldPosition(headWorldPos);

    const screen = worldToScreen(headWorldPos, camera);
    const isMobile = window.matchMedia('(max-width: 768px)').matches;
    // Fixed positions measure from the viewport without its scrollbar.
    const { clientWidth, clientHeight } = document.documentElement;
    const headX = isMobile ? clientWidth - 10 : screen.x; // fixed position on mobile

    // Pin the bubble's bottom-right corner to the head so it grows up and to
    // the left. Its width then depends only on `right`, which comes from the
    // head, not from a measurement, so it can't oscillate between frames.
    // margin-left keeps it 16px off the left edge; clamping the anchor between
    // the narrowest toast's min-width and the far edges keeps it on screen
    // even when the bird is past an edge (e.g. after the window shrinks).
    const edge = 16;
    const toast = el.firstElementChild;
    const minToastWidth = toast
      ? parseFloat(getComputedStyle(toast).minWidth) || 0
      : 0;
    const x = Math.min(
      Math.max(headX, minToastWidth + edge),
      clientWidth - edge
    );
    el.style.left = 'auto';
    el.style.top = 'auto';
    el.style.marginLeft = `${edge}px`;
    el.style.right = `${clientWidth - x}px`;
    // Height follows the width just set, not `bottom`, so this is stable too.
    const y = Math.min(
      Math.max(screen.y, el.offsetHeight + edge),
      clientHeight - edge
    );
    el.style.bottom = `${clientHeight - y}px`;
  }

  // Flopbird turned off: the canvas is gone, so give the notifications their
  // default placement back and let the animation loop stop.
  function releaseAnchorElement() {
    const el = anchorElementRef.value;
    if (el) for (const prop of anchorProps) el.style.removeProperty(prop);
  }

  let targetPos: THREE.Vector3 | undefined;

  function wrapAngle(angle: number) {
    if (angle > Math.PI) return angle - 2 * Math.PI;
    if (angle < -Math.PI) return angle + 2 * Math.PI;
    return angle;
  }

  function smoothRotate(current: number, target: number, factor: number) {
    let delta = target - current;
    delta = wrapAngle(delta);
    return current + delta * factor;
  }

  function updateRotationTowards(
    bird: THREE.Object3D,
    targetAngle: number,
    deltaTime: number,
    speed = 6
  ) {
    bird.rotation.y = smoothRotate(
      bird.rotation.y,
      targetAngle,
      Math.min(1, speed * deltaTime)
    );
  }

  function getCameraRotation(birdPos: THREE.Vector3, camera: THREE.Camera) {
    const cameraPos = new THREE.Vector3();
    camera.getWorldPosition(cameraPos);
    const vectorToCamera = new THREE.Vector3().subVectors(cameraPos, birdPos);
    return Math.atan2(vectorToCamera.x, vectorToCamera.z);
  }

  function updateWaving(time: number) {
    const wing = bird.rotation.y < Math.PI ? wingR : wingL;
    const otherWing = bird.rotation.y < Math.PI ? wingL : wingR;
    if (!wing || !otherWing || !body) return;
    wing.rotation.x = -Math.sin(time / 60) * 0.4;
    wing.rotation.z = bird.rotation.y < Math.PI ? 2.5 : -2.5;
    body.rotation.x = THREE.MathUtils.lerp(
      body.rotation.x,
      THREE.MathUtils.degToRad(-20),
      0.05
    );
    otherWing.rotation.z = Math.sin(time / 500) * 0.05;
  }

  function updateIdle(time: number) {
    if (!legL || !legR || !body || !wingL || !wingR || !tail) return;
    legL.rotation.x = THREE.MathUtils.lerp(legL.rotation.x, 0.45, 0.05);
    legR.rotation.x = THREE.MathUtils.lerp(legR.rotation.x, 0.45, 0.05);
    body.rotation.x = THREE.MathUtils.lerp(
      body.rotation.x,
      THREE.MathUtils.degToRad(-28),
      0.05
    );
    wingL.rotation.z = Math.sin(time / 500) * 0.05;
    wingR.rotation.z = -Math.sin(time / 500) * 0.05;
    tail.rotation.x = -Math.sin(time / 500) * 0.05;
  }

  function updateFlying(time: number) {
    if (!legL || !legR || !body || !wingL || !wingR || !tail) return;
    legL.rotation.x = THREE.MathUtils.lerp(legL.rotation.x, 0, 0.05);
    legR.rotation.x = THREE.MathUtils.lerp(legR.rotation.x, 0, 0.05);
    body.rotation.x = THREE.MathUtils.lerp(
      body.rotation.x,
      THREE.MathUtils.degToRad(-36),
      0.05
    );
    bird.position.y += Math.sin(time / 25) * 0.003;
    wingL.rotation.z = Math.sin(time / 25) * 0.5 - 0.5;
    wingR.rotation.z = -Math.sin(time / 25) * 0.5 + 0.5;
  }

  // Animation Loop
  const moveSpeed = 2; // world units per second
  const idleRotation = 2.5;
  let lastTime = 0;
  const defaultTargetPos = new THREE.Vector3(
    camera.right - margin,
    camera.bottom + margin,
    0
  );
  const animate = (time: number) => {
    if (!birdRef.value?.isConnected) return releaseAnchorElement();

    const deltaTime = (time - lastTime) / 1000; // seconds
    lastTime = time;

    updateHeadLook(time);
    updateAnchorElement();

    emote = notifications.length > 0 ? 'waving' : undefined;

    const pos = targetElement(birdStore.ref);
    if (pos) targetPos = screenToWorld(pos.x, pos.y, camera);
    else targetPos = defaultTargetPos;

    if (targetPos) {
      const direction = new THREE.Vector3().subVectors(
        targetPos,
        bird.position
      );
      const distance = direction.length();

      // Calculate blended rotation
      const targetRotation = Math.atan2(direction.x, direction.z) + Math.PI;
      const cameraRotation = getCameraRotation(bird.position, camera);
      const blendFactor = 0.25;
      const desiredRotation = THREE.MathUtils.lerp(
        targetRotation,
        cameraRotation,
        blendFactor
      );

      updateRotationTowards(bird, desiredRotation, deltaTime);

      if (distance > 0.1) {
        direction.normalize();
        bird.position.addScaledVector(direction, moveSpeed * deltaTime);
        flying = true;
      } else {
        flying = false;
        updateRotationTowards(bird, idleRotation, deltaTime);
      }
    }

    if (emote === 'waving') updateWaving(time);
    else updateIdle(time);

    if (flying) updateFlying(time);

    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);
}
