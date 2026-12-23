import { component$, Slot } from '@qwik.dev/core';
import { Link } from '@qwik.dev/router';
import { Anchor } from '@luminescent/ui-qwik';
import ChevronDown from 'lucide-icons-qwik/icons/ChevronDown';
import { discordLink } from '~/components/Elements/Nav';
import { eu, lastQuarter, us } from '~/components/plans/rates';
import { RamTable } from '~/components/plans/RamTable';
import { REFUND_DAYS } from '~/util/plans';

const Question = component$<{ title: string }>(({ title }) => (
  <details class="home-faq-item">
    <summary>
      {title}
      <ChevronDown class="home-faq-chevron" />
    </summary>
    <div class="home-faq-answer">
      <Slot />
    </div>
  </details>
));

export default component$(() => (
  <section class="home-section">
    <Anchor id="faq">
      <h3 id="faq" class="home-heading-anchored">
        Common questions
      </h3>
    </Anchor>
    <div class="flex w-full max-w-4xl flex-col gap-2">
      <Question title="How much does a Minecraft server cost?">
        <p>
          $2 per GB of RAM a month in Germany and $3 in the US, so 4 GB is $8 or
          $12. After the {lastQuarter} reimbursement, clients paid about{' '}
          <strong>{eu.perGB} per GB in Germany</strong> and{' '}
          <strong>{us.perGB} in the US</strong>. Reimbursements are account
          credit, and the rate can change each quarter.
        </p>
      </Question>
      <Question title="How much RAM do I need?">
        <RamTable />
      </Question>
      <Question title="Does the price go up at renewal?">
        <p>
          No. You pay month to month at the same price, with no long-term
          commitment.
        </p>
      </Question>
      <Question title="What can I run?">
        <p>
          Vanilla, Paper, Purpur, Spigot, Fabric, Forge and NeoForge, or{' '}
          <Link
            href="/docs/guides/hosting/modded_minecraft_hosting/"
            class="text-link"
          >
            a modpack
          </Link>{' '}
          from CurseForge, Modrinth, FTB, Technic, ATLauncher or VoidsWrath. You
          have full access to the server's files.
        </p>
      </Question>
      <Question title="Can I get a refund?">
        <p>
          Yes. Our satisfaction guarantee covers the first {REFUND_DAYS} days,
          for any reason. Open a ticket on our{' '}
          <a href={discordLink} class="text-link">
            Discord
          </a>{' '}
          and the money goes back to how you paid.
        </p>
      </Question>
    </div>
  </section>
));
