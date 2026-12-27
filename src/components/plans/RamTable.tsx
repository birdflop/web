import { component$ } from '@qwik.dev/core';
import { money, playerBuckets, plans, suggestRam } from '~/util/plans';

const perGB = (plan: keyof typeof plans, gb: number) =>
  money(plans[plan].$PerGB * gb);

/** RAM by player count, from the same table the /plans helper uses. */
export const RamTable = component$(() => (
  <div class="overflow-x-auto">
    <table class="price-table">
      <thead>
        <tr>
          <th>Players online</th>
          <th>Vanilla or plugins</th>
          <th>Modpack</th>
        </tr>
      </thead>
      <tbody>
        {playerBuckets.map(({ label, max }) => {
          const vanilla = suggestRam(max, 'vanilla');
          const modded = suggestRam(max, 'modded');
          return (
            <tr key={label}>
              <td>{label}</td>
              {[vanilla, modded].map((gb, i) => (
                <td key={i}>
                  <strong>{gb} GB</strong>, {perGB('EU Premium', gb)} in Germany
                  or {perGB('US Premium', gb)} in the US
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
));
