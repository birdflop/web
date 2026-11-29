// Hosting plans and the pricing facts shown on the home page and /plans.
// Keep this the single source: the home page copy reads its numbers from here.

export const plans = {
  'EU Premium': {
    id: 'eu-premium',
    groupId: 9,
    $PerGB: 2,
    $PerGBReimbursed: 1.48,
    ramAndId: {
      4: 8,
      6: 9,
      8: 10,
      12: 11,
      16: 12,
      20: 13,
    },
    location: 'Falkenstein, Germany',
    features: [
      'Falkenstein, Germany',
      'Ryzen 9 5950X or Better',
      '6 Logical Cores',
      'Unmetered* NVMe Storage',
    ],
    outOfStock: false,
  },
  'US Premium': {
    id: 'us-premium',
    groupId: 7,
    $PerGB: 3,
    $PerGBReimbursed: 1.99,
    ramAndId: {
      4: 1,
      6: 2,
      8: 3,
    },
    location: 'US East (NYC / Ashburn VA)',
    features: [
      'US East (NYC / Ashburn VA)',
      'Ryzen 9 3900XT or Better',
      '4 Logical Cores',
      'Up to 80 GB NVMe Storage',
      'Free upgrade to US Premium+ after 6 months',
    ],
    outOfStock: false,
  },
  'US Premium+': {
    id: 'us-premium',
    groupId: 7,
    $PerGB: 3,
    $PerGBReimbursed: 1.99,
    ramAndId: {
      12: 4,
      16: 5,
      20: 6,
    },
    location: 'US East (NYC / Ashburn VA)',
    features: [
      'US East (NYC / Ashburn VA)',
      'Ryzen 9 7950X or Better',
      '6 Logical Cores',
      'Unmetered* NVMe Storage',
    ],
    outOfStock: false,
  },
};

export type PlanName = keyof typeof plans;
export type Plan = (typeof plans)[PlanName];

export const planNames = Object.keys(plans) as PlanName[];

/** Refund window for new orders, in days. */
export const REFUND_DAYS = 3;

/** Public Trustpilot profile. Update the score and count when they change. */
export const trustpilot = {
  score: 4.5,
  count: 36,
  url: 'https://www.trustpilot.com/review/birdflop.com',
};

export const BILLING_ORIGIN = 'https://client.birdflop.com';

export function ramOptions(plan: Plan): number[] {
  return Object.keys(plan.ramAndId)
    .map(Number)
    .sort((a, b) => a - b);
}

/** Share of the bill paid back to clients last quarter, e.g. 26 for EU. */
export function reimbursedPct(plan: Plan): number {
  return Math.round((1 - plan.$PerGBReimbursed / plan.$PerGB) * 1000) / 10;
}

/** What a plan size is billed per month, and roughly what it cost after last quarter's reimbursement. */
export function monthlyPrice(plan: Plan, gb: number) {
  return { billed: gb * plan.$PerGB, afterRebate: gb * plan.$PerGBReimbursed };
}

export function money(n: number): string {
  return `$${n.toFixed(2)}`;
}

/** Cheapest monthly bill for a plan (its smallest size). */
export function fromPrice(plan: Plan): number {
  return ramOptions(plan)[0] * plan.$PerGB;
}

/** Cheapest monthly cost after last quarter's reimbursement (smallest size). */
export function fromPriceAfterRebate(plan: Plan): number {
  return ramOptions(plan)[0] * plan.$PerGBReimbursed;
}

/**
 * Blesta link for one plan size. The Quick Order plugin (birdflop/blesta,
 * plugins/quick_order) empties that order form's cart, adds this plan and
 * opens the review step, so buyers skip the "press Continue" step and can't
 * end up with the same server in the cart twice.
 */
export function checkoutUrl(
  plan: Plan,
  gb: number,
  name: string,
  description: string
): string {
  const pricingId = plan.ramAndId[gb as keyof typeof plan.ramAndId];
  const query = new URLSearchParams({
    group_id: String(plan.groupId),
    pricing_id: String(pricingId),
    server_name: name,
    server_description: description,
  });
  return `${BILLING_ORIGIN}/plugin/quick_order/main/index/${plan.id}/?${query}`;
}

export type Workload = 'vanilla' | 'modded';

/** Player-count buckets for the RAM helper on /plans. */
export const playerBuckets = [
  { label: 'Up to 5', max: 5 },
  { label: '5–10', max: 10 },
  { label: '10–30', max: 30 },
  { label: '30–60', max: 60 },
  { label: '60+', max: Infinity },
];

/**
 * Suggested RAM for a server, one entry per player bucket. Leans generous so
 * people don't outgrow the plan in the first week: 4 GB only for up to 5
 * players on vanilla or plugins, and modpacks start at 8 GB.
 */
export function suggestRam(players: number, workload: Workload): number {
  const table = workload === 'modded' ? [8, 12, 16, 20, 20] : [4, 6, 8, 12, 16];
  const index = playerBuckets.findIndex((b) => players <= b.max);
  return table[index === -1 ? table.length - 1 : index];
}

/** The plan size to preselect for a suggestion: the smallest size at or above it, else the largest. */
export function closestSize(plan: Plan, gb: number): number {
  const sizes = ramOptions(plan);
  return sizes.find((s) => s >= gb) ?? sizes[sizes.length - 1];
}
