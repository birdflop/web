// Chart.js setup shared by the server page's charts. Browser only: call it
// from useVisibleTask$, since it reads the active theme from the DOM.

export async function loadChartTheme(root: HTMLElement) {
  const { Chart, registerables } = await import('chart.js');
  Chart.register(...registerables);

  // Resolve a theme color to a plain `rgb(r, g, b)` chart.js and rgba()
  // math can use. The lum tokens are nested var() references to Tailwind's
  // oklch palette, and color-string serialization for modern color spaces
  // varies by browser (Chrome keeps `oklch(...)` even through a canvas
  // fillStyle round-trip) — so never parse strings: resolve through a probe
  // element inside the panel (inherits the active theme), paint one pixel,
  // and read the actual sRGB bytes back.
  const probe = document.createElement('span');
  root.appendChild(probe);
  const cvs = document.createElement('canvas');
  cvs.width = 1;
  cvs.height = 1;
  const norm = cvs.getContext('2d', { willReadFrequently: true });
  const resolveColor = (cssValue: string, fallback: string): string => {
    if (!norm) return fallback;
    probe.style.color = cssValue;
    const computed = getComputedStyle(probe).color;
    if (!computed) return fallback;
    norm.clearRect(0, 0, 1, 1);
    try {
      norm.fillStyle = computed;
    } catch {
      return fallback;
    }
    norm.fillRect(0, 0, 1, 1);
    const d = norm.getImageData(0, 0, 1, 1).data;
    if (d[3] === 0) return fallback;
    return `rgb(${d[0]}, ${d[1]}, ${d[2]})`;
  };
  const withAlpha = (color: string, alpha: number): string => {
    const hex = color.match(/^#([0-9a-f]{6})/i)?.[1];
    if (hex) {
      const n = parseInt(hex, 16);
      return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
    }
    const nums = color.match(/[\d.]+/g);
    if (!nums || nums.length < 3) return color;
    return `rgba(${nums[0]}, ${nums[1]}, ${nums[2]}, ${alpha})`;
  };

  const accent = resolveColor('var(--color-lum-accent)', '#3b82f6');
  const text = resolveColor('var(--color-lum-text-secondary)', '#9ca3af');
  probe.remove();

  // Ticks wear the secondary ink at full strength — alpha-composited text
  // on a dark card muddies into the background and becomes unreadable.
  const tick = text;
  const grid = withAlpha(text, 0.14);
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.font.size = 11;

  const tooltipStyle = {
    displayColors: false,
    backgroundColor: 'rgba(10, 12, 20, 0.92)',
    titleColor: '#fff',
    bodyColor: withAlpha('#ffffff', 0.85),
    padding: 8,
    cornerRadius: 6,
    titleFont: { size: 11 },
    bodyFont: { size: 11 },
  } as const;

  // Quiet servers flatline at 0-2 players; give the y axis a small floor so
  // the line sits low in a scaled chart instead of being glued to the axis.
  const yScale = (dataMax: number) =>
    ({
      beginAtZero: true,
      suggestedMax: Math.max(4, Math.ceil(dataMax * 1.25)),
      ticks: { color: tick, precision: 0, maxTicksLimit: 3, padding: 4 },
      grid: { color: grid, drawTicks: false },
      border: { display: false },
    }) as const;
  const xScale = (maxTicks: number) =>
    ({
      ticks: {
        color: tick,
        maxTicksLimit: maxTicks,
        maxRotation: 0,
        autoSkipPadding: 12,
      },
      grid: { display: false },
      border: { display: false },
    }) as const;

  return { Chart, accent, withAlpha, tooltipStyle, xScale, yScale };
}
