import { Label } from '@luminescent/ui-qwik';
import { component$, useStore } from '@qwik.dev/core';
import { Link, routeLoader$ } from '@qwik.dev/router';

import ArrowRight from 'lucide-icons-qwik/icons/ArrowRight';
import PencilLine from 'lucide-icons-qwik/icons/PencilLine';
import ShieldCheck from 'lucide-icons-qwik/icons/ShieldCheck';
import { discordLink } from '~/components/Elements/Nav';
import { PriceTable } from '~/components/plans/PriceTable';
import { RamTable } from '~/components/plans/RamTable';
import { generateHead } from '~/root';
import {
  checkoutUrl,
  closestSize,
  fromPrice,
  fromPriceAfterRebate,
  money,
  monthlyPrice,
  planNames,
  plans,
  playerBuckets,
  ramOptions,
  REFUND_DAYS,
  reimbursedPct,
  suggestRam,
  type PlanName,
  type Workload,
} from '~/util/plans';

// Re-exported for older imports.
export { plans };

export const useParams = routeLoader$(({ query }) => {
  return query;
});

export default component$(() => {
  const params = useParams().value;
  const requested = params.get('plan') ?? '';
  const initialPlan: PlanName | '' = planNames.includes(requested as PlanName)
    ? (requested as PlanName)
    : '';
  const plansStore = useStore({
    plan: initialPlan,
    showMiscPlans: false,
    gb: 0,
    players: 0,
    workload: '' as Workload | '',
    name: 'My server',
    desc: '',
  });

  const plan = plansStore.plan ? plans[plansStore.plan] : undefined;
  const suggested =
    plansStore.players && plansStore.workload
      ? suggestRam(plansStore.players, plansStore.workload)
      : 0;
  const suggestedSize = plan && suggested ? closestSize(plan, suggested) : 0;

  return (
    <>
      <section class="plans-page">
        <header class="plans-header">
          <h1 class="plans-title">Order a Minecraft server</h1>
          <p class="text-lum-text-secondary max-w-2xl">
            Pick where it runs and how much RAM it needs.
          </p>
          <ul class="plans-proof">
            <li>
              <ShieldCheck class="plans-proof-icon" />
              {REFUND_DAYS}-day satisfaction guarantee
            </li>
          </ul>
        </header>

        <div class="plans-step">
          <h2 class="plans-step-title">
            <span class="plans-step-n">1</span>
            Where should it run?
            <button
              class="text-link ml-auto text-sm font-normal"
              onClick$={() =>
                (plansStore.showMiscPlans = !plansStore.showMiscPlans)
              }
            >
              {plansStore.showMiscPlans ? 'Hide misc plans' : 'Show misc plans'}
            </button>
          </h2>
          <p class="text-lum-text-secondary">
            This will be the tier and location of your new server. All plans
            come with 3 off-site backups, DDoS protection, dedicated IPs on 8+
            GB plans, an improved Pterodactyl Panel for server management, and a{' '}
            {REFUND_DAYS}-day satisfaction guarantee.
          </p>

          <div class="grid gap-2 md:grid-cols-3">
            {planNames.map((planName) => {
              const p = plans[planName];
              const sizes = ramOptions(p);
              const selected = plansStore.plan == planName;
              return (
                <button
                  class={{
                    'plans-option': true,
                    'opacity-50': p.outOfStock,
                    'plans-option-selected': selected,
                  }}
                  aria-pressed={selected}
                  data-umami-event="Plan Pick Click"
                  data-umami-event-page="plans"
                  data-umami-event-variant={planName}
                  key={planName}
                  onClick$={() => {
                    if (p.outOfStock)
                      return window.open(discordLink, '_blank')?.focus();
                    plansStore.plan = planName;
                    plansStore.gb = 0;
                    setTimeout(() => {
                      document
                        .getElementById('ram')
                        ?.scrollIntoView({ behavior: 'smooth' });
                    }, 100);
                  }}
                >
                  <span class="text-2xl font-bold">{planName}</span>
                  <span class="plans-price">
                    {p.outOfStock ? (
                      'Out of stock'
                    ) : (
                      <>
                        from <strong>${fromPrice(p)}</strong>/mo
                      </>
                    )}
                  </span>
                  {!p.outOfStock && (
                    <span class="plans-net">
                      ~{money(fromPriceAfterRebate(p))} after reimbursement
                    </span>
                  )}
                  <span class="text-lum-text-secondary text-sm">
                    ${p.$PerGB}/GB · {sizes[0]}–{sizes[sizes.length - 1]} GB
                  </span>
                  {/* Spans, not <ul>: lists aren't allowed inside <button>. */}
                  <span class="text-lum-text-secondary mt-1 ml-4 flex flex-1 flex-col">
                    {p.features.map((feature) => (
                      <span key={feature} class="list-item list-disc">
                        {feature}
                      </span>
                    ))}
                  </span>
                </button>
              );
            })}
          </div>

          {plansStore.showMiscPlans && (
            <>
              <h3 class="mt-4 text-xl font-extrabold">Misc Plans</h3>
              <p class="text-lum-text-secondary">
                Here lies dragons! You most likely will not receive support for
                these plans. Only proceed if you know what you're doing!
              </p>

              <div class="mt-2 grid gap-2 md:grid-cols-3">
                <a
                  class="lum-card relative text-left transition duration-300 ease-out hover:duration-75"
                  href="https://client.birdflop.com/order/main/packages/discord/?group_id=12"
                >
                  <span class="mb-2 flex items-center gap-2 text-2xl font-bold">
                    Discord Bot Hosting*
                  </span>
                  <span class="text-lum-text-secondary">$3/mo - 1GB</span>
                  <ul class="text-lum-text-secondary ml-4 flex-1 list-disc">
                    <li>Falkenstein, Germany</li>
                    <li>Ryzen 9 5950X (1 vCore)</li>
                    <li>10GB NVMe Storage</li>
                  </ul>
                </a>
                <a
                  class="lum-card relative text-left transition duration-300 ease-out hover:duration-75"
                  href="https://client.birdflop.com/order/config/index/us-premium/?group_id=8&pricing_id=15"
                >
                  <span class="mb-2 flex items-center gap-2 text-2xl font-bold">
                    US Dev/Hub*
                  </span>
                  <span class="text-lum-text-secondary">$6/mo - 2GB</span>
                  <ul class="text-lum-text-secondary ml-4 flex-1 list-disc">
                    <li>US East (NYC / Ashburn VA)</li>
                    <li>Ryzen 9 3900XT or Better (1 vCore)</li>
                    <li>10GB NVMe Storage</li>
                  </ul>
                </a>
                <a
                  class="lum-card relative text-left transition duration-300 ease-out hover:duration-75"
                  href="https://client.birdflop.com/order/config/index/us-premium/?group_id=8&pricing_id=7"
                >
                  <span class="mb-2 flex items-center gap-2 text-2xl font-bold">
                    US Proxy*
                  </span>
                  <span class="text-lum-text-secondary">$6/mo - 2GB</span>
                  <ul class="text-lum-text-secondary ml-4 flex-1 list-disc">
                    <li>US East (NYC / Ashburn VA)</li>
                    <li>Ryzen 9 3900XT or Better (4 vCores)</li>
                    <li>20GB NVMe Storage</li>
                  </ul>
                </a>
                <a
                  class="lum-card relative text-left transition duration-300 ease-out hover:duration-75"
                  href="https://client.birdflop.com/order/config/index/eu-premium/?group_id=11&pricing_id=16"
                >
                  <span class="mb-2 flex items-center gap-2 text-2xl font-bold">
                    EU Dev/Hub*
                  </span>
                  <span class="text-lum-text-secondary">$4/mo - 2GB</span>
                  <ul class="text-lum-text-secondary ml-4 flex-1 list-disc">
                    <li>Falkenstein, Germany</li>
                    <li>Ryzen 9 5950X (1 vCore)</li>
                    <li>20GB NVMe Storage</li>
                  </ul>
                </a>
                <a
                  class="lum-card relative text-left transition duration-300 ease-out hover:duration-75"
                  href="https://client.birdflop.com/order/config/index/eu-premium/?group_id=11&pricing_id=14"
                >
                  <span class="mb-2 flex items-center gap-2 text-2xl font-bold">
                    EU Proxy*
                  </span>
                  <span class="text-lum-text-secondary">$4/mo - 2GB</span>
                  <ul class="text-lum-text-secondary ml-4 flex-1 list-disc">
                    <li>Falkenstein, Germany</li>
                    <li>Ryzen 9 5950X (4 vCores)</li>
                    <li>Unmetered* NVMe Storage</li>
                  </ul>
                </a>
              </div>
            </>
          )}
        </div>

        {plan && plansStore.plan && (
          <div class="plans-step" id="ram">
            <h2 class="plans-step-title">
              <span class="plans-step-n">2</span>
              How much RAM?
            </h2>

            <div class="plans-helper">
              <span class="plans-helper-label">Not sure? Players at once:</span>
              <div class="plans-chips">
                {playerBuckets.map((b) => (
                  <button
                    key={b.label}
                    class={{
                      'plans-chip': true,
                      'plans-chip-on': plansStore.players === b.max,
                    }}
                    aria-pressed={plansStore.players === b.max}
                    onClick$={() => {
                      plansStore.players = b.max;
                      if (!plansStore.workload) plansStore.workload = 'vanilla';
                    }}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              <span class="plans-helper-label">Running:</span>
              <div class="plans-chips">
                {(
                  [
                    ['vanilla', 'Vanilla or plugins'],
                    ['modded', 'A modpack'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    class={{
                      'plans-chip': true,
                      'plans-chip-on': plansStore.workload === value,
                    }}
                    aria-pressed={plansStore.workload === value}
                    onClick$={() => (plansStore.workload = value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {!!suggested && (
                <p class="plans-helper-result">
                  We'd start with <strong>{suggested} GB</strong>.
                  {suggestedSize !== suggested &&
                    ` ${plansStore.plan} offers ${suggestedSize} GB as the closest size.`}{' '}
                  <button
                    class="text-link"
                    data-umami-event="Plan RAM Suggest Click"
                    data-umami-event-plan={plansStore.plan}
                    data-umami-event-amount={suggestedSize}
                    onClick$={() => {
                      plansStore.gb = suggestedSize;
                      setTimeout(() => {
                        document
                          .getElementById('summary')
                          ?.scrollIntoView({ behavior: 'smooth' });
                      }, 100);
                    }}
                  >
                    Use {suggestedSize} GB
                  </button>
                </p>
              )}
            </div>

            <div class="grid grid-cols-2 gap-2 md:grid-cols-3">
              {ramOptions(plan).map((gb) => {
                const price = monthlyPrice(plan, gb);
                const selected = plansStore.gb === gb;
                return (
                  <button
                    key={`${plansStore.plan}-${gb}`}
                    onClick$={() => {
                      plansStore.gb = gb;
                      setTimeout(() => {
                        document
                          .getElementById('summary')
                          ?.scrollIntoView({ behavior: 'smooth' });
                      }, 100);
                    }}
                    class={{
                      'plans-option': true,
                      'plans-option-selected': selected,
                    }}
                    aria-pressed={selected}
                    data-umami-event="Plan RAM Click"
                    data-umami-event-plan={plansStore.plan}
                    data-umami-event-amount={gb}
                  >
                    <span class="flex items-center gap-2 text-2xl font-bold">
                      {gb} GB
                      {gb === suggestedSize && (
                        <span class="plans-tag">Suggested</span>
                      )}
                    </span>
                    <span class="plans-price">
                      <strong>${price.billed}</strong>/mo
                    </span>
                    <span class="plans-net">
                      ~{money(price.afterRebate)} after reimbursement
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {plan && plansStore.plan && !!plansStore.gb && (
          <div class="plans-step" id="summary">
            <h2 class="plans-step-title">
              <span class="plans-step-n">3</span>
              Name it and check out
            </h2>
            <div class="plans-summary">
              <div class="plans-summary-box">
                <div class="plans-line">
                  <span>
                    {plansStore.plan} · {plansStore.gb} GB
                  </span>
                  <span>${monthlyPrice(plan, plansStore.gb).billed}/mo</span>
                </div>
                <div class="plans-line plans-net">
                  <span>After reimbursement</span>
                  <span>
                    ~{money(monthlyPrice(plan, plansStore.gb).afterRebate)}/mo
                  </span>
                </div>
                <div class="text-lum-text-secondary text-sm">
                  {plan.location}
                </div>
                <div class="text-lum-text-secondary border-lum-border/10 mt-1 border-t pt-2 text-sm">
                  Billed monthly. Reimbursement uses last quarter's{' '}
                  {Math.round(reimbursedPct(plan))}% rate, paid as account
                  credit.
                </div>
              </div>
              <div class="plans-summary-fields">
                <Label for="server_name" label="Server name">
                  <PencilLine size={16} q:slot="before-label" />
                  <input
                    id="server_name"
                    placeholder="A Minecraft Server"
                    class="lum-input"
                    onChange$={(e, el) => (plansStore.name = el.value)}
                  />
                </Label>
                <Label
                  for="server_description"
                  label="Server description (optional)"
                >
                  <PencilLine size={16} q:slot="before-label" />
                  <input
                    id="server_description"
                    placeholder="This is my Minecraft server!"
                    class="lum-input"
                    onChange$={(e, el) => (plansStore.desc = el.value)}
                  />
                </Label>
              </div>
              <div class="plans-summary-cta">
                <a
                  class="lum-btn lum-btn-p-4 lum-grad-bg-blue/80 hover:lum-bg-blue gap-3 text-lg"
                  href={checkoutUrl(
                    plan,
                    plansStore.gb,
                    plansStore.name,
                    plansStore.desc
                  )}
                  data-umami-event="Plan AddToCart Click"
                  data-umami-event-plan={plansStore.plan}
                  data-umami-event-amount={plansStore.gb}
                >
                  Continue to checkout
                  <ArrowRight size={22} />
                </a>
              </div>
            </div>
          </div>
        )}
        <div class="plans-info">
          <h2>Minecraft server hosting prices</h2>
          <PriceTable />

          <h3>How much RAM does a Minecraft server need?</h3>
          <RamTable />

          <h3>Does the price go up at renewal?</h3>
          <p>
            No. Plans are billed monthly at the same price, with no long-term
            commitment. See how that{' '}
            <Link
              href="/docs/guides/hosting/cheap_minecraft_hosting/"
              class="text-link"
            >
              compares with other cheap hosts
            </Link>
            .
          </p>

          <h3>What can I run?</h3>
          <p>
            Vanilla, Paper, Purpur, Spigot, Fabric, Forge and NeoForge, or{' '}
            <Link
              href="/docs/guides/hosting/modded_minecraft_hosting/"
              class="text-link"
            >
              a modpack
            </Link>{' '}
            from CurseForge, Modrinth, FTB, Technic, ATLauncher or VoidsWrath.
            You have full access to the server's files.
          </p>

          <h3>Can I get a refund?</h3>
          <p>
            Yes, within {REFUND_DAYS} days of ordering, for any reason. Open a
            ticket on our{' '}
            <a href={discordLink} class="text-link">
              Discord
            </a>
            .
          </p>
        </div>
        <div class="mb-24" />
      </section>
    </>
  );
});

export const head = generateHead({
  title: 'Minecraft Server Hosting Plans from $2/GB | Birdflop',
  description:
    'Cheap Minecraft server hosting in Germany and US East, from $8/mo for 4 GB, billed monthly. Ryzen 9, NVMe, backups, DDoS protection and one-click modpacks included. 3-day refund.',
});
