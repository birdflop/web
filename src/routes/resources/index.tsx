import { component$, Slot } from '@qwik.dev/core';
import { Link } from '@qwik.dev/router';
import { Hoverable } from '@luminescent/ui-qwik';

import SiDiscord from 'simple-icons-qwik/icons/SiDiscord';
import SiGithub from 'simple-icons-qwik/icons/SiGithub';
import Binary from 'lucide-icons-qwik/icons/Binary';
import Blocks from 'lucide-icons-qwik/icons/Blocks';
import Bot from 'lucide-icons-qwik/icons/Bot';
import Box from 'lucide-icons-qwik/icons/Box';
import Eye from 'lucide-icons-qwik/icons/Eye';
import Flag from 'lucide-icons-qwik/icons/Flag';
import GalleryHorizontalEnd from 'lucide-icons-qwik/icons/GalleryHorizontalEnd';
import LinkIcon from 'lucide-icons-qwik/icons/Link';
import MemoryStick from 'lucide-icons-qwik/icons/MemoryStick';
import MessageSquare from 'lucide-icons-qwik/icons/MessageSquare';
import Palette from 'lucide-icons-qwik/icons/Palette';
import Presentation from 'lucide-icons-qwik/icons/Presentation';
import Rainbow from 'lucide-icons-qwik/icons/Rainbow';
import Save from 'lucide-icons-qwik/icons/Save';
import Server from 'lucide-icons-qwik/icons/Server';
import Shield from 'lucide-icons-qwik/icons/Shield';
import Smile from 'lucide-icons-qwik/icons/Smile';
import Ticket from 'lucide-icons-qwik/icons/Ticket';
import Download from 'lucide-icons-qwik/icons/Download';
import Wrench from 'lucide-icons-qwik/icons/Wrench';
import Zap from 'lucide-icons-qwik/icons/Zap';
import { inlineTranslate } from 'qwik-speak';
import { defaultDescription, generateHead } from '~/root';

// Full class names so Tailwind can see them.
const cardColors = {
  blue: { hover: 'hover:lum-bg-blue', glow: 'bg-blue/30' },
  cyan: { hover: 'hover:lum-bg-cyan', glow: 'bg-cyan/30' },
  green: { hover: 'hover:lum-bg-green', glow: 'bg-green/30' },
  lime: { hover: 'hover:lum-bg-lime', glow: 'bg-lime/30' },
  orange: { hover: 'hover:lum-bg-orange', glow: 'bg-orange/30' },
  purple: { hover: 'hover:lum-bg-purple', glow: 'bg-purple/30' },
  red: { hover: 'hover:lum-bg-red', glow: 'bg-red/30' },
  violet: { hover: 'hover:lum-bg-violet', glow: 'bg-violet/30' },
  yellow: { hover: 'hover:lum-bg-yellow', glow: 'bg-yellow/30' },
} as const;

const ResourceCard = component$<{
  href: string;
  color: keyof typeof cardColors;
  title: string;
  description: string;
}>(({ href, color, title, description }) => (
  <Link
    class={`resource-card ${cardColors[color].hover}`}
    onMouseMove$={(e, el) => Hoverable.onMouseMove$(e, el)}
    onMouseLeave$={(e, el) => Hoverable.onMouseLeave$(e, el)}
    href={href}
  >
    <div class="card-glow-wrap">
      <div class={`card-glow ${cardColors[color].glow}`} />
    </div>
    <h3 class="section-title">
      <Slot />
      {title}
    </h3>
    <p class="text-lum-text-secondary">{description}</p>
  </Link>
));

export default component$(() => {
  const t = inlineTranslate();

  return (
    <section
      class="page-container"
      style={{
        '--lum-border-radius': '1.2rem',
      }}
    >
      <h1 class="page-title">
        <Box size={32} />
        {t('nav.resources.title@@Resources')}
      </h1>
      <p class="page-intro mb-8">
        {t(
          "nav.resources.description@@Here you can find all of Birdflop's public resources."
        )}
      </p>

      <h2 class="section-title">
        <Palette size={30} />
        {t('nav.resources.gradientTools.title@@Gradient Tools')}
      </h2>
      <p class="section-intro">
        {t(
          'nav.resources.gradientTools.description@@Tools to help you create gradient text in Minecraft.'
        )}
      </p>
      <div class="flex flex-wrap gap-2 *:flex-1">
        <ResourceCard
          href="/resources/rgb"
          color="red"
          title={t('nav.resources.hexGradient.title@@RGBirdflop')}
          description={t(
            'nav.resources.hexGradient.description@@Hex gradient text generator, Powered by Birdflop, a 501(c)(3) nonprofit Minecraft host.'
          )}
        >
          <Palette size={30} />
        </ResourceCard>
        <ResourceCard
          href="/resources/animtab"
          color="blue"
          title={t('nav.resources.animatedTAB.title@@Animated TAB')}
          description={t(
            'nav.resources.animatedTAB.description@@TAB plugin gradient animation creator'
          )}
        >
          <Rainbow size={30} />
        </ResourceCard>
        <ResourceCard
          href="/resources/rgb/presets"
          color="green"
          title={t(
            'nav.resources.hexGradientPresets.title@@RGBirdflop Presets'
          )}
          description={t(
            'nav.resources.hexGradientPresets.description@@Here you can find and save, copy, or directly use presets for use on RGBirdflop.'
          )}
        >
          <Save size={30} />
        </ResourceCard>
      </div>
      <hr />
      <h2 class="section-title">
        <Server size={30} />
        {t('nav.resources.serverTools.title@@Server Tools')}
      </h2>
      <p class="section-intro">
        {t(
          'nav.resources.serverTools.description@@Tools to help configure and setup minecraft servers.'
        )}
      </p>
      <div class="flex flex-wrap gap-2 *:min-w-1/4 *:flex-1">
        <ResourceCard
          href="/resources/analyze"
          color="yellow"
          title={t('nav.resources.analyze.title@@Analyze')}
          description={t(
            'nav.resources.analyze.description@@Analyze a Spark Profile or Paper Timings and get possible optimizations'
          )}
        >
          <Zap size={30} />
        </ResourceCard>
        <ResourceCard
          href="/resources/status"
          color="cyan"
          title={t('nav.resources.status.title@@Server Status Checker')}
          description={t(
            'nav.resources.status.description@@Ping any Java or Bedrock server to view live status, version, players, and 1.16+ RGB hex MOTDs.'
          )}
        >
          <Server size={30} />
        </ResourceCard>
        <ResourceCard
          href="/resources/flags"
          color="orange"
          title={t('nav.resources.flags.title@@Flags Generator')}
          description={t(
            'nav.resources.flags.description@@A simple script generator to start your Minecraft servers with optimal flags'
          )}
        >
          <Flag size={30} />
        </ResourceCard>
        <ResourceCard
          href="/resources/plugins"
          color="violet"
          title={t('nav.resources.plugins.title@@Plugin Updates')}
          description={t(
            'nav.resources.plugins.description@@Keep track of plugin updates without checking every plugin page for updates.'
          )}
        >
          <Blocks size={30} />
        </ResourceCard>
        <ResourceCard
          href="/resources/hardware"
          color="green"
          title={t('nav.resources.hardware.title@@RAM & Hardware Planner')}
          description={t(
            'nav.resources.hardware.description@@Estimate the RAM, CPU and storage your server needs from players, distances and plugins.'
          )}
        >
          <MemoryStick size={30} />
        </ResourceCard>
        <ResourceCard
          href="/resources/motd"
          color="blue"
          title={t('nav.resources.motd.title@@MOTD Designer')}
          description={t(
            'nav.resources.motd.description@@Design your server list MOTD with colors, formatting and a favicon, then export to server.properties.'
          )}
        >
          <MessageSquare size={30} />
        </ResourceCard>
        <ResourceCard
          href="/resources#birdtickets"
          color="purple"
          title="BirdTickets"
          description={t(
            'nav.resources.birdtickets.description@@A free Discord ticket bot for your server, with automatic closing and transcripts.'
          )}
        >
          <Ticket size={30} />
        </ResourceCard>
      </div>
      <hr />
      <h2 class="section-title">
        <Wrench size={30} />
        {t('nav.resources.miscellaneousTools.title@@Miscellaneous Tools')}
      </h2>
      <p class="section-intro">
        {t(
          'nav.resources.miscellaneousTools.description@@Miscellaneous tools to help with random miscellaneous things.'
        )}
      </p>
      <div class="mb-2 flex flex-wrap gap-2 *:flex-1">
        <ResourceCard
          href="/resources/banner"
          color="purple"
          title={t('nav.resources.banner.title@@Banner Generator')}
          description={t(
            'nav.resources.banner.description@@Easily generate banner designs for Minecraft.'
          )}
        >
          <Presentation size={30} />
        </ResourceCard>
        <ResourceCard
          href="/resources/animtexture"
          color="cyan"
          title={t('nav.resources.animatedTextures.title@@Animated Textures')}
          description={t(
            'nav.resources.animatedTextures.description@@Easily merge textures for resource pack animations'
          )}
        >
          <GalleryHorizontalEnd size={30} />
        </ResourceCard>
        <ResourceCard
          href="/resources/animpreview"
          color="lime"
          title={t(
            'nav.resources.tabAnimationPreview.title@@TAB Animation Preview'
          )}
          description={t(
            'nav.resources.tabAnimationPreview.description@@Preview TAB Animations without the need to put them in-game'
          )}
        >
          <Eye size={30} />
        </ResourceCard>
      </div>
      <hr />

      <h2 id="botflop" class="section-title scroll-mt-20">
        <Bot size={30} />
        Botflop
      </h2>
      <p class="text-lum-text-secondary">
        A Discord bot that watches chat to chime in and provide suggestions.
        Botflop responds to timings reports by viewing the server's
        configuration and suggesting potential optimizations. These
        optimizations will be unique to each timings report and each server.
        Botflop also uploads all text files to a paste bin for easier
        readability. No more having to download a config.yml, message.txt, or
        latest.log.
      </p>
      <div class="mt-2 flex gap-2">
        <a
          class="lum-btn lum-bg-blue/50 hover:lum-bg-blue fill-current"
          href="https://discord.com/oauth2/authorize?client_id=787929894616825867&permissions=0&scope=bot"
        >
          <SiDiscord size={20} />
          Invite
        </a>
        <a
          class="lum-btn lum-bg-transparent fill-current"
          href="https://github.com/birdflop/botflop"
        >
          <SiGithub size={20} />
          Learn More
        </a>
      </div>

      <hr />

      <h2
        id="birdmoji"
        class="mb-2 flex scroll-mt-20 items-center gap-2 text-2xl font-bold"
      >
        <Smile size={30} />
        Birdmoji
      </h2>
      <p class="text-lum-text-secondary">
        An addon for DiscordSRV and DiscordSRV Ascension that brings your
        Discord server's custom emojis into Minecraft chat as sprites. Birdmoji
        builds a resource pack from your emojis and keeps it up to date as they
        change.
      </p>
      <ul class="text-lum-text-secondary my-6 ml-6 list-disc space-y-2">
        <li>Emojis sent from Discord show up as sprites in Minecraft chat.</li>
        <li>
          Players can type :emoji: in Minecraft chat, with tab completion, and
          it shows up as the real emoji on Discord.
        </li>
        <li>Animated emojis stay animated.</li>
        <li>
          The resource pack is hosted by the plugin and sent to players
          automatically, alongside your server's own resource pack.
        </li>
        <li>Requires Paper 1.21.9+ and DiscordSRV or DiscordSRV Ascension.</li>
      </ul>
      <div class="mt-2 flex gap-2">
        <a
          class="lum-btn lum-bg-orange/50 hover:lum-bg-orange"
          href="https://github.com/birdflop/birdmoji/releases/latest"
        >
          <Download size={20} />
          Download
        </a>
        <a
          class="lum-btn lum-bg-transparent fill-current"
          href="https://github.com/birdflop/birdmoji"
        >
          <SiGithub size={20} />
          Learn More
        </a>
      </div>

      <hr />

      <h2 class="section-title">
        <Binary size={30} />
        Binflop
      </h2>
      <p class="text-lum-text-secondary">
        Birdflop's spinoff of the original hastebin.com. Binflop improves upon
        Hastebin through the following methods:
      </p>
      <ul class="text-lum-text-secondary my-6 ml-6 list-disc space-y-2">
        <li>
          Ctrl + A, Ctrl + C no longer copies button text nor line numbers.
        </li>
        <li>
          Line numbering is correct across all browsers, all zoom settings, and
          all uploaded files.
        </li>
        <li>Colors are more vibrant and visible.</li>
        <li>Functions box no longer conceals part of the first line.</li>
        <li>Added a "Hide IPs" button to hide all public IPs.</li>
        <li>
          Links retain their content permanently, unless you choose to delete it
          after 7 days.
        </li>
        <li>Expanded REST API.</li>
      </ul>
      <div class="mt-2 flex gap-2">
        <a
          class="lum-btn lum-bg-lime/50 hover:lum-bg-lime"
          href="https://bin.birdflop.com/"
        >
          <LinkIcon size={20} />
          Visit
        </a>
      </div>

      <hr />

      <h2 id="birdtickets" class="section-title scroll-mt-20">
        <Ticket size={30} />
        BirdTickets
      </h2>
      <p class="text-lum-text-secondary">
        A Discord ticket bot which provides premium features without a premium
        cost.
      </p>
      <ul class="text-lum-text-secondary my-6 ml-6 list-disc space-y-2">
        <li>Create tickets through commands or buttons.</li>
        <li>Close tickets through commands or buttons.</li>
        <li>Automatically close tickets if the creator leaves your server.</li>
        <li>Automatically close tickets if the creator is inactive.</li>
        <li>Automatically send a transcript to the creator upon closure.</li>
        <li>
          Automatically send a transcript to a specified channel upon closure.
        </li>
        <li>Beautiful HTML transcripts.</li>
        <li>And more...</li>
      </ul>
      <div class="mt-2 flex gap-2">
        <a
          class="lum-btn lum-bg-cyan/70 hover:lum-bg-cyan fill-current"
          href="https://discord.com/oauth2/authorize?client_id=1586612315208294412&permissions=2251800082246736&scope=bot+applications.commands"
        >
          <SiDiscord size={20} />
          Invite
        </a>
        <a
          class="lum-btn lum-bg-transparent fill-current"
          href="/resources/birdtickets/privacy"
        >
          <Shield size={20} />
          Privacy Policy
        </a>
      </div>

      <hr />
    </section>
  );
});

export const head = generateHead({
  title: 'Resources - Free Minecraft Resources by Birdflop',
  description: 'Public resources developed by Birdflop. ' + defaultDescription,
});
