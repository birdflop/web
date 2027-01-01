import { component$, useContext, useSignal, $ } from '@qwik.dev/core';
import { routeLoader$, useNavigate } from '@qwik.dev/router';
import { Label, NumberInput, SelectMenu } from '@luminescent/ui-qwik';

import Server from 'lucide-icons-qwik/icons/Server';
import Globe from 'lucide-icons-qwik/icons/Globe';
import Search from 'lucide-icons-qwik/icons/Search';
import HardDrive from 'lucide-icons-qwik/icons/HardDrive';
import Box from 'lucide-icons-qwik/icons/Box';
import Copy from 'lucide-icons-qwik/icons/Copy';
import Download from 'lucide-icons-qwik/icons/Download';
import Share2 from 'lucide-icons-qwik/icons/Share2';

import { inlineTranslate } from 'qwik-speak';
import { defaultDescription, generateHead } from '~/root';
import { parseServerAddress } from '~/util/serverlist/address';
import { fetchStatus, type ServerStatus } from '~/util/serverlist/status';
import { Notification, NotificationContext } from '~/util/Notification';
import MotdText from '~/components/Elements/MotdText';
import { MotdPreviewCard } from '~/components/Elements/MotdPreviewCard';

export const useStatusChecker = routeLoader$(async ({ url }) => {
  const sp = url.searchParams;
  const editionParam = sp.get('edition');
  const edition: 'java' | 'bedrock' =
    editionParam === 'bedrock' ? 'bedrock' : 'java';
  const portNum = parseInt(sp.get('port')?.trim() || '', 10);
  const explicitPort =
    Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535
      ? portNum
      : null;
  const { host, port } = parseServerAddress(
    sp.get('host')?.trim() || '',
    explicitPort
  );

  if (!host) {
    return {
      searched: false,
      host: '',
      edition: 'java' as const,
      port: null,
      status: null as ServerStatus | null,
    };
  }

  const status = await fetchStatus(edition, host, port);

  return {
    searched: true,
    host,
    edition,
    port,
    status,
  };
});

export default component$(() => {
  const t = inlineTranslate();
  const copyFailedTitle = t('nav.copyFailed@@Failed to copy to clipboard!');
  const copiedRawMotdTitle = t('status.copiedRawMotd@@Copied raw MOTD!');
  const copiedCleanMotdTitle = t('status.copiedCleanMotd@@Copied clean MOTD!');
  const copiedShareLinkTitle = t('status.copiedShareLink@@Copied status link!');
  const data = useStatusChecker().value;
  const nav = useNavigate();
  const notifications = useContext(NotificationContext);

  const hostSignal = useSignal(data.host || '');
  const editionSignal = useSignal<'java' | 'bedrock'>(data.edition || 'java');
  const portSignal = useSignal<number | undefined>(data.port ?? undefined);

  const copyToClipboard = $(async (value: string, label: string) => {
    const notification = new Notification();
    try {
      await navigator.clipboard.writeText(value);
      notifications.push(
        notification.setTitle(label).setBgColor('lum-grad-bg-green/50').toJSON()
      );
    } catch (err) {
      notifications.push(
        notification
          .setTitle(copyFailedTitle)
          .setDescription(err instanceof Error ? err.message : String(err))
          .setBgColor('lum-grad-bg-red/50')
          .setPersist(true)
          .toJSON()
      );
    }
  });

  const handleSearch = $(async () => {
    const { host, port } = parseServerAddress(
      hostSignal.value,
      portSignal.value ?? null
    );
    if (!host) return;
    hostSignal.value = host;
    portSignal.value = port ?? undefined;
    const url = new URL(window.location.href);
    url.searchParams.set('host', host);
    url.searchParams.set('edition', editionSignal.value);
    if (port) {
      url.searchParams.set('port', String(port));
    } else {
      url.searchParams.delete('port');
    }
    await nav(url.pathname + url.search);
  });

  return (
    <section class="page-container">
      <h1 class="page-title">
        <Server size={32} />
        {t('status.title@@Server Status Checker')}
      </h1>
      <p class="page-intro mb-6">
        {t(
          'status.description@@Ping any Java or Bedrock Minecraft server for live player counts, version info, latency, and exact 1.16+ RGB hex MOTDs.'
        )}
      </p>

      {/* Inputs */}
      <form
        preventdefault:submit
        onSubmit$={handleSearch}
        class="my-4 flex flex-col gap-4"
      >
        <div class="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start">
          <div class="flex flex-col gap-1 sm:min-w-60 sm:flex-1">
            <Label for="host" label={t('status.host.label@@Server Address')}>
              <Globe size={16} q:slot="before-label" />
              <input
                id="host"
                class="lum-input w-full font-mono"
                placeholder={
                  editionSignal.value === 'java'
                    ? 'play.lemoncloud.net'
                    : 'geo.hivebedrock.network'
                }
                value={hostSignal.value}
                onInput$={(e, el) => {
                  hostSignal.value = el.value;
                }}
              />
            </Label>
            <p class="text-lum-text-secondary text-sm">
              {t(
                'status.host.description@@The domain or IP address of the Minecraft server.'
              )}
            </p>
          </div>

          <div class="flex flex-col gap-1 sm:w-44">
            <Label for="edition" label={t('status.edition.label@@Edition')}>
              <Box size={16} q:slot="before-label" />
              <SelectMenu
                id="edition"
                class="w-full"
                onChange$={(e, el) => {
                  editionSignal.value = el.value as 'java' | 'bedrock';
                }}
                values={[
                  {
                    name: t('status.edition.java@@Java Edition'),
                    value: 'java',
                  },
                  {
                    name: t('status.edition.bedrock@@Bedrock Edition'),
                    value: 'bedrock',
                  },
                ]}
                value={editionSignal.value}
              />
            </Label>
            <p class="text-lum-text-secondary text-sm">
              {t('status.edition.description@@Java or Bedrock')}
            </p>
          </div>

          <div class="flex flex-col gap-1 sm:w-44">
            <Label for="port" label={t('status.port.label@@Port')}>
              <HardDrive size={16} q:slot="before-label" />
              <NumberInput
                input
                id="port"
                min={1}
                max={65535}
                class="w-full font-mono"
                placeholder={editionSignal.value === 'java' ? '25565' : '19132'}
                value={portSignal.value}
                onInput$={(e, el) => {
                  const n = parseInt(el.value, 10);
                  portSignal.value =
                    Number.isInteger(n) && n >= 1 && n <= 65535 ? n : undefined;
                }}
              />
            </Label>
            <p class="text-lum-text-secondary text-sm">
              {t('status.port.description@@Optional port')}
            </p>
          </div>
          <button
            type="submit"
            id="check-status"
            class="lum-btn lum-bg-blue hover:lum-bg-blue flex items-center justify-center gap-2 px-6 py-2 sm:mt-7"
          >
            <Search size={18} />
            {t('status.submit@@Check Status')}
          </button>
        </div>
      </form>

      {/* Results Section */}
      {data.searched && (
        <div class="my-6 flex flex-col gap-6">
          {data.status?.online ? (
            <div class="border-lum-border/10 flex flex-col gap-4 border-t pt-6">
              {/* MOTD Preview Card */}
              <MotdPreviewCard
                icon={data.status.icon || undefined}
                label={data.host}
                version={data.status.version}
                playersOnline={data.status.players.online}
                playersMax={data.status.players.max}
                class="rounded-lum-1 overflow-hidden"
              >
                {data.status.motd && <MotdText text={data.status.motd.raw} />}
              </MotdPreviewCard>

              <div class="flex flex-wrap gap-2">
                {data.status.motd?.raw && (
                  <button
                    type="button"
                    class="lum-btn lum-btn-p-1 text-sm"
                    onClick$={() =>
                      copyToClipboard(
                        data.status?.motd?.raw ?? '',
                        copiedRawMotdTitle
                      )
                    }
                  >
                    <Copy size={16} />
                    {t('status.copyRawMotd@@Copy Raw MOTD')}
                  </button>
                )}
                {data.status.motd?.clean && (
                  <button
                    type="button"
                    class="lum-btn lum-btn-p-1 text-sm"
                    onClick$={() =>
                      copyToClipboard(
                        data.status?.motd?.clean ?? '',
                        copiedCleanMotdTitle
                      )
                    }
                  >
                    <Copy size={16} />
                    {t('status.copyCleanMotd@@Copy Clean MOTD')}
                  </button>
                )}
                {data.status.icon && (
                  <a
                    class="lum-btn lum-btn-p-1 text-sm"
                    href={data.status.icon}
                    download={`${data.host}-icon.png`}
                  >
                    <Download size={16} />
                    {t('status.downloadFavicon@@Download Favicon')}
                  </a>
                )}
                <button
                  type="button"
                  class="lum-btn lum-btn-p-1 text-sm"
                  onClick$={() =>
                    copyToClipboard(window.location.href, copiedShareLinkTitle)
                  }
                >
                  <Share2 size={16} />
                  {t('status.shareLink@@Copy Share Link')}
                </button>
              </div>
            </div>
          ) : (
            <div class="border-lum-border/10 border-t pt-6 text-center">
              <p class="text-lg font-bold text-red-400">
                {t('status.offline.title@@Could not connect to server')}
              </p>
              <p class="text-lum-text-secondary mt-1 text-sm">
                {t('status.offline.prefix@@Unable to establish ping to')}{' '}
                <span class="font-mono">{data.host}</span>
                {t(
                  'status.offline.suffix@@. Please check the address and port.'
                )}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
});

export const head = generateHead({
  title: 'Minecraft Server Status Checker - Birdflop',
  description:
    'Ping any Java or Bedrock Minecraft server to view live online status, player counts, latency, and exact 1.16+ RGB hex MOTDs. Developed by Birdflop. ' +
    defaultDescription,
});
