import {
  component$,
  noSerialize,
  useContext,
  useSignal,
  useStore,
  useVisibleTask$,
  type Signal,
} from '@qwik.dev/core';
import type { NoSerialize } from '@qwik.dev/core';

import { inlineTranslate } from 'qwik-speak';

import ChevronLeft from 'lucide-icons-qwik/icons/ChevronLeft';
import ChevronRight from 'lucide-icons-qwik/icons/ChevronRight';
import Copy from 'lucide-icons-qwik/icons/Copy';
import Dices from 'lucide-icons-qwik/icons/Dices';
import Download from 'lucide-icons-qwik/icons/Download';
import Eraser from 'lucide-icons-qwik/icons/Eraser';
import Eye from 'lucide-icons-qwik/icons/Eye';
import Plus from 'lucide-icons-qwik/icons/Plus';
import Presentation from 'lucide-icons-qwik/icons/Presentation';
import Settings from 'lucide-icons-qwik/icons/Settings';
import Terminal from 'lucide-icons-qwik/icons/Terminal';
import Trash from 'lucide-icons-qwik/icons/Trash';

import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { openItemsContext } from '~/routes/layout';
import { defaultDescription, generateHead } from '~/root';
import Output from '~/components/Elements/Output';
import PatternPicker from '~/components/banner/PatternPicker';
import { ButtonContainer, SelectMenu } from '@luminescent/ui-qwik';

import colors from '~/util/banner/colors';
import {
  generateBannerCommand,
  generateRandomBanner,
  type BannerCommandTarget,
} from '~/util/banner/commands';
import patterns from '~/util/banner/patterns';
import swapItems from '~/util/banner/swapItems';

const createImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

export default component$(() => {
  const t = inlineTranslate();

  const preview = useSignal<HTMLCanvasElement>() as Signal<HTMLCanvasElement>;
  const textureCanvas =
    useSignal<HTMLCanvasElement>() as Signal<HTMLCanvasElement>;

  const openPopup = useSignal(-1);
  const commandTarget = useSignal<BannerCommandTarget>('banner');
  const openItems = useContext(openItemsContext);
  const bannerTexture = useSignal<NoSerialize<THREE.CanvasTexture>>();

  const bannerStore: {
    color: keyof typeof colors;
    patterns: {
      color: keyof typeof colors;
      pattern: (typeof patterns)[number];
    }[];
  } = useStore({
    color: 'blue',
    patterns: [],
  });

  // oxlint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(async () => {
    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.TextureLoader().load('');

    // get width of element
    const width = preview.value.clientWidth;
    const height = width * 1.2;

    // Camera
    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    camera.position.x = 4;
    camera.position.y = 1;
    camera.position.z = -7;

    // Renderer
    const renderer = new THREE.WebGLRenderer({
      canvas: preview.value,
      antialias: true,
    });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(width, height);
    renderer.render(scene, camera);

    // Camera Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, -5);
    controls.update();

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.6);
    directionalLight.position.set(5, 10, 7);
    scene.add(directionalLight);
    const hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.4);
    scene.add(hemisphereLight);

    // OBJ Loader for banner obj
    const loader = new OBJLoader();
    const stand = await loader.loadAsync('/banner/banner_stand.obj');
    stand.position.y = -2;
    stand.position.z = -5;
    const mainObj = await loader.loadAsync('/banner/banner_main.obj');
    const main = new THREE.Group();
    main.add(mainObj);
    mainObj.position.x = -0.1;
    mainObj.position.y = -3.9;
    main.position.x = 0.09;
    main.position.y = 1.9;
    main.position.z = -5;
    const objects = { stand, main };

    // Texture Loader for banner obj
    bannerTexture.value = noSerialize(
      new THREE.CanvasTexture(textureCanvas.value)
    );
    if (!bannerTexture.value) return;
    bannerTexture.value.colorSpace = THREE.SRGBColorSpace;
    bannerTexture.value.minFilter = THREE.NearestFilter;
    bannerTexture.value.magFilter = THREE.NearestFilter;

    const baseTexture = new THREE.TextureLoader().load(
      '/banner/banner_base.png'
    );
    baseTexture.colorSpace = THREE.SRGBColorSpace;
    baseTexture.minFilter = THREE.NearestFilter;
    baseTexture.magFilter = THREE.NearestFilter;

    const texture = bannerTexture.value;
    if (!texture) return;

    // Add objects to scene
    Object.entries(objects).forEach(([name, object]) => {
      object.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          const material = child.material as THREE.MeshStandardMaterial;
          if (name === 'stand') material.map = baseTexture;
          else material.map = texture;
        }
      });
      scene.add(object);
    });

    // Animation Loop
    const animate = () => {
      // sway forward and backward on z for main
      objects.main.rotation.z = Math.sin(Date.now() * 0.001) * 0.05;
      main.rotation.z = 0.05 + objects.main.rotation.z;

      renderer.render(scene, camera);
      requestAnimationFrame(animate);
    };
    animate();
  });

  // oxlint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(async ({ track }) => {
    track(() => bannerStore.color);
    track(() => bannerStore.patterns);

    for (let i = 0; i < bannerStore.patterns.length; i++) {
      const pattern = bannerStore.patterns[i];
      const canvas = document.getElementById(
        `canvas-preview-${i}`
      ) as HTMLCanvasElement;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const baseImg = await createImage(
        `/banner/patterns/previews/${pattern.pattern}.png`
      );
      canvas.width = baseImg.width;
      canvas.height = baseImg.height;
      ctx.drawImage(baseImg, 0, 0);
      ctx.fillStyle = `#${colors[pattern.color].toString(16).padStart(6, '0')}`;
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(baseImg, 0, 0);

      const texture = document.getElementById(
        `canvas-texture-${i}`
      ) as HTMLCanvasElement;
      const ctxTexture = texture.getContext('2d');
      if (!ctxTexture) return;

      const baseImgTexture = await createImage(
        `/banner/patterns/textures/${pattern.pattern}.png`
      );
      texture.width = baseImgTexture.width;
      texture.height = baseImgTexture.height;
      ctxTexture.drawImage(baseImgTexture, 0, 0);
      ctxTexture.fillStyle = `#${colors[pattern.color].toString(16).padStart(6, '0')}`;
      ctxTexture.globalCompositeOperation = 'multiply';
      ctxTexture.fillRect(0, 0, texture.width, texture.height);
      ctxTexture.globalCompositeOperation = 'destination-in';
      ctxTexture.drawImage(baseImgTexture, 0, 0);
    }

    const canvas = textureCanvas.value;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const baseImg = await createImage('/banner/patterns/textures/base.png');
    canvas.width = baseImg.width;
    canvas.height = baseImg.height;
    ctx.drawImage(baseImg, 0, 0);

    ctx.fillStyle = `#${colors[bannerStore.color].toString(16).padStart(6, '0')}`;
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(baseImg, 0, 0);
    ctx.globalCompositeOperation = 'source-over';

    for (let i = 0; i < bannerStore.patterns.length; i++) {
      const patternImg = document.getElementById(
        `canvas-texture-${i}`
      ) as HTMLCanvasElement;
      ctx.drawImage(patternImg, 0, 0);
    }
    if (bannerTexture.value) bannerTexture.value.needsUpdate = true;
  });

  return (
    <section class="page-container">
      <h1 class="page-title">
        <Presentation size={32} />
        {t('nav.resources.banner.title@@Banner Generator')}
      </h1>
      <p class="page-intro">
        {t(
          'nav.resources.banner.description@@Easily generate banner designs for Minecraft.'
        )}
      </p>

      <div class="grid gap-2 sm:grid-cols-2">
        <ButtonContainer class="overflow-scroll sm:hidden">
          <button
            onClick$={() => {
              openItems.value = openItems.value.includes('options')
                ? openItems.value.filter((item) => item !== 'options')
                : ['options'];
            }}
            class={{
              'lum-grad-bg-blue!': openItems.value.includes('options'),
            }}
          >
            <Settings />
            {t('banner.options.title@@Options')}
          </button>
          <button
            onClick$={() => {
              openItems.value = openItems.value.includes('command')
                ? openItems.value.filter((item) => item !== 'command')
                : ['command'];
            }}
            class={{
              'lum-grad-bg-blue!': openItems.value.includes('command'),
            }}
          >
            <Terminal />
            {t('banner.command.title@@Command')}
          </button>
          <button
            onClick$={() => {
              openItems.value = openItems.value.includes('preview')
                ? openItems.value.filter((item) => item !== 'preview')
                : ['preview'];
            }}
            class={{
              'lum-grad-bg-blue!': openItems.value.includes('preview'),
            }}
          >
            <Eye />
            {t('banner.preview@@Preview')}
          </button>
        </ButtonContainer>

        <div class="flex flex-col gap-2" id="inputcolumn">
          <div class="hidden items-center gap-2 p-2 font-semibold sm:flex">
            <Settings />
            {t('banner.options.title@@Options')}
          </div>
          <div
            class={{
              'flex flex-col gap-2 transition-all duration-200 sm:pointer-events-auto sm:max-h-full sm:opacity-100': true,
              'pointer-events-none max-h-0 opacity-0':
                !openItems.value.includes('options'),
              'max-h-auto pointer-events-auto opacity-100':
                openItems.value.includes('options'),
            }}
          >
            <h6 class="flex items-center gap-3">
              {t('banner.options.baseColor.title@@Base Color')}
              <span class="text-lum-text-secondary text-sm font-normal">
                {t(
                  'banner.options.baseColor.description@@This is the base color of the banner to start with.'
                )}
              </span>
            </h6>
            {/* The min width fits at most 8 of the 16 colors per row; 8.5 leaves room for rounding. */}
            <ButtonContainer
              id="banner-colors"
              class="*:hover:lum-bg flex-wrap *:min-w-[calc((100%-7*var(--spacing))/8.5)] *:flex-none! *:justify-center *:p-2"
            >
              {Object.entries(colors).map(([colorName, color]) => {
                return (
                  <button
                    key={colorName}
                    class={{
                      'lum-grad-bg': bannerStore.color === colorName,
                    }}
                    style={{
                      '--bg-color': `#${color.toString(16).padStart(6, '0')}`,
                    }}
                    onClick$={() => {
                      bannerStore.color = colorName as keyof typeof colors;
                    }}
                  >
                    <img
                      width={40}
                      height={40}
                      class="h-10 w-10"
                      src={`/banner/dyes/${colorName}_dye.png`}
                      alt={colorName}
                      style={{
                        imageRendering: 'pixelated',
                      }}
                    />
                  </button>
                );
              })}
            </ButtonContainer>
            <h6 class="flex flex-wrap items-center gap-2" id="banner-patterns">
              {t('banner.options.patterns@@Patterns')}
              <button
                type="button"
                class="lum-btn lum-grad-bg-green-700 hover:lum-bg-green-600 p-2"
                title={t('banner.options.addPattern@@Add pattern')}
                onClick$={() => {
                  const color = Object.keys(colors)[
                    Math.floor(Math.random() * Object.keys(colors).length)
                  ] as keyof typeof colors;
                  const pattern =
                    patterns[Math.floor(Math.random() * patterns.length)];
                  bannerStore.patterns = [
                    ...bannerStore.patterns,
                    { color, pattern },
                  ];
                }}
              >
                <Plus size={20} />
              </button>
              <button
                type="button"
                class="lum-btn lum-btn-p-1 text-sm"
                title={t('banner.options.randomize@@Randomize banner')}
                onClick$={() => {
                  const next = generateRandomBanner();
                  bannerStore.color = next.color;
                  bannerStore.patterns = next.patterns;
                  openPopup.value = -1;
                }}
              >
                <Dices size={16} />
                {t('banner.options.randomize@@Randomize')}
              </button>
              <button
                type="button"
                class="lum-btn lum-btn-p-1 text-sm"
                disabled={bannerStore.patterns.length === 0}
                title={t('banner.options.clear@@Clear patterns')}
                onClick$={() => {
                  bannerStore.patterns = [];
                  openPopup.value = -1;
                }}
              >
                <Eraser size={16} />
                {t('banner.options.clear@@Clear')}
              </button>
            </h6>

            <div class="flex flex-wrap gap-2 pt-2">
              {bannerStore.patterns.map((pattern, i) => (
                <div
                  key={`${i}/${bannerStore.patterns.length}`}
                  class="relative flex gap-1"
                  id={`pattern-${i + 1}`}
                >
                  <div class="rounded-lum flex flex-col">
                    <button
                      class="lum-btn rounded-b-none border-b-transparent p-1"
                      onClick$={() =>
                        (bannerStore.patterns = swapItems(
                          bannerStore.patterns,
                          i,
                          i - 1
                        ))
                      }
                    >
                      <ChevronLeft size={20} />
                    </button>
                    <button
                      class="lum-btn rounded-none border-y-transparent p-1"
                      onClick$={() =>
                        (bannerStore.patterns = swapItems(
                          bannerStore.patterns,
                          i,
                          i + 1
                        ))
                      }
                    >
                      <ChevronRight size={20} />
                    </button>
                    <button
                      class="lum-btn rounded-none border-y-transparent p-1"
                      onClick$={() => {
                        const newPatterns = bannerStore.patterns.slice(0);
                        newPatterns.push({ ...pattern });
                        bannerStore.patterns = newPatterns;
                      }}
                    >
                      <Copy size={20} />
                    </button>
                    <button
                      class="lum-btn lum-grad-bg-red-700 hover:lum-bg-red-600 rounded-t-none border-t-transparent p-1"
                      disabled={bannerStore.patterns.length <= 0}
                      onClick$={() => {
                        const newPatterns = bannerStore.patterns.slice(0);
                        newPatterns.splice(i, 1);
                        bannerStore.patterns = newPatterns;
                      }}
                    >
                      <Trash size={20} />
                    </button>
                  </div>
                  <button
                    class="lum-btn lum-grad-bg-lum-card-bg w-17.5 p-0"
                    onMouseUp$={() => {
                      if (openPopup.value == i) return (openPopup.value = -1);
                      else openPopup.value = i;
                      const abortController = new AbortController();
                      document.addEventListener(
                        'click',
                        (e) => {
                          if (
                            e.target instanceof HTMLElement &&
                            !e.target.closest(`#pattern-${i + 1}`) &&
                            !e.target.closest(`#pattern-${i + 1}-popup`)
                          ) {
                            openPopup.value = -1;
                            abortController.abort();
                          }
                        },
                        { signal: abortController.signal }
                      );
                    }}
                  >
                    <canvas
                      id={`canvas-preview-${i}`}
                      style={{
                        imageRendering: 'pixelated',
                      }}
                      class="rounded-lum w-full"
                    />
                    <canvas
                      id={`canvas-texture-${i}`}
                      style={{
                        imageRendering: 'pixelated',
                      }}
                      class="rounded-lum hidden w-full"
                    />
                  </button>
                  <div
                    id={`pattern-${i + 1}-popup`}
                    stoppropagation:mousedown
                    class={{
                      'absolute top-full left-0 z-1000 mt-2 flex flex-col gap-2 motion-safe:transition-all': true,
                      'pointer-events-none scale-95 opacity-0':
                        openPopup.value != i,
                    }}
                  >
                    <PatternPicker
                      onColor$={(color) => {
                        const newPatterns = bannerStore.patterns.slice(0);
                        newPatterns[i] = { ...newPatterns[i], color };
                        bannerStore.patterns = newPatterns;
                      }}
                      onPattern$={(pattern) => {
                        const newPatterns = bannerStore.patterns.slice(0);
                        newPatterns[i] = { ...newPatterns[i], pattern };
                        bannerStore.patterns = newPatterns;
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <Output
            class="font-mc"
            value={generateBannerCommand(
              bannerStore.color,
              bannerStore.patterns,
              commandTarget.value
            )}
          >
            <SelectMenu
              q:slot="label"
              id="command-target"
              class="lum-btn-p-1 text-sm"
              btnProps={{ class: 'lum-btn-p-1' }}
              value={commandTarget.value}
              onChange$={(e, el) => {
                commandTarget.value = el.value as BannerCommandTarget;
              }}
              values={[
                { name: t('banner.command.banner@@Banner'), value: 'banner' },
                { name: t('banner.command.shield@@Shield'), value: 'shield' },
              ]}
            />
          </Output>
        </div>
        <div
          class="sm:border-l-lum-border/10 flex flex-col gap-2 sm:border-l sm:pl-2"
          id="outputcolumn"
        >
          <div class="hidden items-center justify-between gap-2 p-2 font-semibold sm:flex">
            <span class="flex items-center gap-2">
              <Eye />
              {t('banner.preview@@Preview')}
            </span>
            <button
              type="button"
              class="lum-btn lum-btn-p-1 text-sm font-normal"
              onClick$={() => {
                const canvas = textureCanvas.value;
                if (!canvas || !canvas.width || !canvas.height) return;
                const anchor = document.createElement('a');
                anchor.href = canvas.toDataURL('image/png');
                anchor.download = `${bannerStore.color}-banner.png`;
                anchor.click();
              }}
            >
              <Download size={16} />
              {t('banner.downloadTexture@@Download Texture')}
            </button>
          </div>
          <canvas
            ref={preview}
            id="preview"
            class={{
              'lum-card lum-grad-bg-lum-card-bg flex-col gap-2 p-0 transition-all duration-200 sm:pointer-events-auto sm:max-h-full sm:opacity-100': true,
              'pointer-events-none max-h-0 opacity-0':
                !openItems.value.includes('preview'),
              'max-h-auto pointer-events-auto opacity-100':
                openItems.value.includes('preview'),
            }}
          />
          <canvas
            ref={textureCanvas}
            id="texture"
            class="hidden"
            style={{
              imageRendering: 'pixelated',
            }}
          />
        </div>
      </div>
    </section>
  );
});

export const head = generateHead({
  title: 'Banner Generator - Birdflop',
  description:
    'Easily generate banner designs for Minecraft. ' + defaultDescription,
});
