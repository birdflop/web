import { component$ } from '@qwik.dev/core';
import { historicPrices } from '~/components/home/historicPrices';
import { money, monthlyPrice, plans, type Plan } from '~/util/plans';

const eu = plans['EU Premium'];
// US Premium covers the small sizes and US Premium+ the large ones.
const usPlans: Plan[] = [plans['US Premium'], plans['US Premium+']];
const usPlanFor = (gb: number) => usPlans.find((p) => gb in p.ramAndId);

export const lastQuarter = historicPrices.labels.at(-1);

const Price = component$<{ plan?: Plan; gb: number }>(({ plan, gb }) => {
  if (!plan || !(gb in plan.ramAndId)) return <>-</>;
  const { billed, afterRebate } = monthlyPrice(plan, gb);
  return (
    <>
      <strong>{money(billed)}</strong> (~{money(afterRebate)})
    </>
  );
});

/** Every plan size with its monthly price, as text a crawler can read. */
export const PriceTable = component$(() => {
  const sizes = Object.keys(eu.ramAndId)
    .map(Number)
    .sort((a, b) => a - b);
  return (
    <div class="overflow-x-auto">
      <table class="price-table">
        <thead>
          <tr>
            <th>RAM</th>
            <th>Germany</th>
            <th>US East</th>
          </tr>
        </thead>
        <tbody>
          {sizes.map((gb) => (
            <tr key={gb}>
              <td>{gb} GB</td>
              <td>
                <Price plan={eu} gb={gb} />
              </td>
              <td>
                <Price plan={usPlanFor(gb)} gb={gb} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p class="text-lum-text-secondary text-sm">
        US dollars per month. The price in brackets is what the plan cost after
        the {lastQuarter} reimbursement, which is paid as account credit and
        changes each quarter.
      </p>
    </div>
  );
});
