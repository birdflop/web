import { component$, Slot, useContext } from '@qwik.dev/core';
import { Link } from '@qwik.dev/router';
import { Anchor } from '@luminescent/ui-qwik';
import Accordion from '~/components/Elements/Accordion';
import { discordLink } from '~/components/Elements/Nav';
import { eu, lastQuarter, us } from '~/components/plans/rates';
import { RamTable } from '~/components/plans/RamTable';
import { openItemsContext } from '~/routes/layout';
import { REFUND_DAYS } from '~/util/plans';

const Question = component$<{ id: string; title: string }>(({ id, title }) => {
  const openItems = useContext(openItemsContext);
  const sectionName = `faq-${id}`;
  const open = openItems.value.includes(sectionName);

  return (
    <div class="home-faq-item">
      <Accordion
        sectionName={sectionName}
        class="home-faq-question"
        aria-expanded={open}
        aria-controls={sectionName}
      >
        <span class="pr-3 text-left">{title}</span>
      </Accordion>
      <div
        id={sectionName}
        inert={!open}
        class={{
          'home-faq-answer': true,
          'grid-rows-[1fr]': open,
          'grid-rows-[0fr]': !open,
        }}
      >
        <div>
          <div>
            <Slot />
          </div>
        </div>
      </div>
    </div>
  );
});

export default component$(() => (
  <section class="home-section">
    <Anchor id="faq">
      <h3 id="faq" class="home-heading-anchored">
        Common questions
      </h3>
    </Anchor>
    <div class="flex w-full max-w-4xl flex-col gap-1">
      <Question id="cost" title="How much does a Minecraft server cost?">
        <p>
          $2 per GB of RAM a month in Germany and $3 in the US, so 4 GB is $8 or
          $12. After the {lastQuarter} reimbursement, clients paid about{' '}
          <strong>{eu.perGB} per GB in Germany</strong> and{' '}
          <strong>{us.perGB} in the US</strong>.
        </p>
      </Question>
      <Question id="ram" title="How much RAM do I need?">
        <RamTable />
      </Question>
      <Question id="renewal" title="Does the price go up at renewal?">
        <p>
          No. You pay month to month at the same price, with no long-term
          commitment.
        </p>
      </Question>
      <Question id="software" title="What can I run?">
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
      <Question id="refund" title="Can I get a refund?">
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
