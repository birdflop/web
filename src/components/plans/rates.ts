import { historicPrices } from '~/components/home/historicPrices';
import {
  money,
  monthlyPrice,
  plans,
  reimbursedPct,
  type Plan,
} from '~/util/plans';

/** The quarter the reimbursed prices are based on, e.g. "Q3 2026". */
export const lastQuarter = historicPrices.labels.at(-1);

const rates = (plan: Plan) => ({
  /** Share of the bill paid back last quarter. */
  pct: `${reimbursedPct(plan)}%`,
  /** Per GB a month after last quarter's reimbursement. */
  perGB: money(plan.$PerGBReimbursed),
  /** A size's monthly price after last quarter's reimbursement. */
  net: (gb: number) => money(monthlyPrice(plan, gb).afterRebate),
});

/** Prices for guide text, so they follow the plan data. */
export const eu = rates(plans['EU Premium']);
export const us = rates(plans['US Premium']);
