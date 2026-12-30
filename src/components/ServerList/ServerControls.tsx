import {
  $,
  component$,
  Fragment,
  type QRL,
  useContext,
  useSignal,
  useStore,
} from '@qwik.dev/core';
import { Link, useNavigate } from '@qwik.dev/router';
import Flag from 'lucide-icons-qwik/icons/Flag';
import LogOut from 'lucide-icons-qwik/icons/LogOut';
import Pencil from 'lucide-icons-qwik/icons/Pencil';
import Star from 'lucide-icons-qwik/icons/Star';
import Trash2 from 'lucide-icons-qwik/icons/Trash2';
import X from 'lucide-icons-qwik/icons/X';
import CheckCircle from 'lucide-icons-qwik/icons/CheckCircle';
import { Dropdown, Label } from '@luminescent/ui-qwik';
import { useSession } from '~/routes/plugin@auth';
import { Notification, NotificationContext } from '~/util/Notification';
import {
  deleteServer,
  reportServer,
  setServerSponsored,
  setServerVerified,
} from '~/util/serverlist/actions';
import { isOwnerRole, type ServerRole } from '~/util/serverlist/constants';
import { removeServerManager } from '~/util/serverlist/managers';

// Plain values rather than the listing: objects from a loader are fetched again
// after a page load, and a handler that has to wait for one runs twice.
interface ServerControlsProps {
  serverId: number;
  slug: string;
  /** What the viewer may do with the listing; null for everyone else. */
  role: ServerRole | null;
  /** Shows the controls for the badge and sponsorship below. */
  isAdmin?: boolean;
  verified?: boolean;
  featured?: boolean;
  featuredUntil?: Date | null;
  /** Runs once it was deleted or left, instead of going to the server list. */
  onRemoved$?: QRL<() => void>;
}

const SPONSORSHIPS = [
  { days: 7, label: 'Sponsor for 7 days' },
  { days: 30, label: 'Sponsor for 30 days' },
  { days: 90, label: 'Sponsor for 90 days' },
  { days: null, label: 'Sponsor with no end date' },
];

export default component$<ServerControlsProps>(
  ({
    serverId,
    slug,
    role,
    isAdmin,
    verified = false,
    featured = false,
    featuredUntil,
    onRemoved$,
  }) => {
    const canDelete = isOwnerRole(role);
    const notifications = useContext(NotificationContext);
    const session = useSession();
    const nav = useNavigate();
    const modalRef = useSignal<HTMLDialogElement>();
    const reason = useSignal('');
    const removing = useSignal(false);
    const confirming = useSignal(false);
    const isVerified = useSignal(verified);
    const sponsorship = useStore({
      active: featured,
      until: featuredUntil?.getTime() ?? null,
    });

    const submitReport = $(async () => {
      if (!reason.value.trim()) return;
      const result = await reportServer(serverId, reason.value, '');
      modalRef.value?.close();
      reason.value = '';
      notifications.push(
        new Notification()
          .setTitle(result.success ? 'Report submitted' : 'Could not report')
          .setDescription(
            result.success
              ? 'Thanks, our moderators will review it.'
              : (result.error ?? 'Try again later.')
          )
          .setBgColor(
            result.success ? 'lum-grad-bg-green/50' : 'lum-grad-bg-red/50'
          )
          .toJSON()
      );
    });

    const confirmRemoval = $(async () => {
      removing.value = true;
      const result = canDelete
        ? await deleteServer(serverId)
        : await removeServerManager(serverId, session.value?.user?.id ?? '');
      if (result.success) {
        if (onRemoved$) await onRemoved$();
        else await nav('/serverlist');
      } else {
        removing.value = false;
        notifications.push(
          new Notification()
            .setTitle(canDelete ? 'Could not delete' : 'Could not leave')
            .setDescription(result.error)
            .setBgColor('lum-grad-bg-red/50')
            .toJSON()
        );
      }
    });

    /** 0 days ends it, null leaves out the end date. */
    const setSponsorship = $(async (days: number | null) => {
      const result = await setServerSponsored(serverId, days);
      if (result.success) {
        sponsorship.active = days !== 0;
        sponsorship.until = result.featuredUntil?.getTime() ?? null;
      }
      notifications.push(
        new Notification()
          .setTitle(result.success ? 'Sponsorship updated' : 'Error')
          .setDescription(
            !result.success
              ? result.error
              : days === 0
                ? 'This listing is no longer sponsored.'
                : 'While it is online, this listing is pinned to the top.'
          )
          .setBgColor(
            result.success ? 'lum-grad-bg-green/50' : 'lum-grad-bg-red/50'
          )
          .toJSON()
      );
    });

    const toggleVerified = $(async () => {
      const next = !isVerified.value;
      const res = await setServerVerified(serverId, next);
      if (res.success) {
        isVerified.value = next;
        notifications.push(
          new Notification()
            .setTitle(next ? 'Server Verified' : 'Server Unverified')
            .setDescription(
              next
                ? 'Server is now marked as Birdflop Verified.'
                : 'Birdflop Verified badge removed.'
            )
            .setBgColor('lum-grad-bg-green/50')
            .toJSON()
        );
      } else {
        notifications.push(
          new Notification()
            .setTitle('Error')
            .setDescription(
              res.error ?? 'Failed to update verification status.'
            )
            .setBgColor('lum-grad-bg-red/50')
            .toJSON()
        );
      }
    });

    return (
      <div class="flex flex-col gap-2">
        <div class="flex flex-wrap gap-2">
          {role && (
            <>
              <Link
                href={`/serverlist/${slug}/edit`}
                class="serverlist-action-btn lum-bg-lum-input-bg/40"
              >
                <Pencil size={14} />
                Edit
              </Link>
              {confirming.value ? (
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-lum-text-secondary text-sm">
                    {canDelete
                      ? 'Delete this listing?'
                      : 'Stop managing this listing?'}
                  </span>
                  <button
                    class="serverlist-action-btn lum-bg-red/40 hover:lum-bg-red/60"
                    disabled={removing.value}
                    onClick$={confirmRemoval}
                  >
                    {canDelete ? <Trash2 size={14} /> : <LogOut size={14} />}
                    {!removing.value
                      ? 'Confirm'
                      : canDelete
                        ? 'Deleting…'
                        : 'Leaving…'}
                  </button>
                  <button
                    class="serverlist-action-btn lum-bg-transparent hover:lum-bg-lum-input-bg/40"
                    onClick$={() => (confirming.value = false)}
                  >
                    <X size={14} />
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  class="serverlist-action-btn lum-bg-red/30 hover:lum-bg-red/50"
                  onClick$={() => (confirming.value = true)}
                >
                  {canDelete ? <Trash2 size={14} /> : <LogOut size={14} />}
                  {canDelete ? 'Delete' : 'Leave'}
                </button>
              )}
            </>
          )}
          {isAdmin && (
            <Dropdown
              align="right"
              class="lum-btn-p-1 lum-bg-yellow-500/20 hover:lum-bg-yellow-500/40 text-xs text-yellow-400 sm:text-sm"
            >
              <Fragment q:slot="dropdown">
                <Star size={14} />
                {!sponsorship.active
                  ? 'Sponsor'
                  : sponsorship.until === null
                    ? 'Sponsored'
                    : `Sponsored until ${new Date(
                        sponsorship.until
                      ).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}`}
              </Fragment>
              {SPONSORSHIPS.map(({ days, label }) => (
                <button
                  key={label}
                  class="lum-btn rounded-lum-1 lum-bg-transparent text-sm whitespace-nowrap"
                  onClick$={() => setSponsorship(days)}
                >
                  {label}
                </button>
              ))}
              {sponsorship.active && (
                <button
                  class="lum-btn rounded-lum-1 lum-bg-transparent hover:lum-bg-red text-sm whitespace-nowrap"
                  onClick$={() => setSponsorship(0)}
                >
                  End sponsorship
                </button>
              )}
            </Dropdown>
          )}
          {isAdmin && (
            <button
              class={{
                'serverlist-action-btn': true,
                'lum-bg-sky-500/20 hover:lum-bg-sky-500/40 text-sky-400':
                  !isVerified.value,
                'lum-bg-gray-500/20 hover:lum-bg-gray-500/40 text-gray-400':
                  isVerified.value,
              }}
              onClick$={toggleVerified}
            >
              <CheckCircle size={14} />
              {isVerified.value ? 'Unverify (Birdflop)' : 'Verify (Birdflop)'}
            </button>
          )}
          {!role && (
            <button
              class="serverlist-action-btn lum-bg-transparent hover:lum-bg-lum-input-bg/40 text-lum-text-secondary"
              onClick$={() => modalRef.value?.showModal()}
            >
              <Flag size={14} />
              Report
            </button>
          )}
        </div>

        {!role && (
          <dialog
            ref={modalRef}
            class="text-lum-text lum-card lum-grad-bg-lum-card-bg/50 open:animate-in open:fade-in open:slide-in-from-top-8 animate-out fade-out slide-in-from-top-8 m-auto hidden w-full max-w-md overflow-visible drop-shadow-2xl backdrop-blur-xl duration-300 backdrop:bg-black/50 backdrop:backdrop-blur-sm open:flex open:flex-col open:duration-300"
            onClick$={(e) => {
              if (e.target === modalRef.value) {
                modalRef.value?.close();
              }
            }}
          >
            <div class="flex flex-col gap-4">
              <div class="border-lum-border/10 flex items-center justify-between border-b pb-3">
                <h3 class="flex items-center gap-2 text-xl font-bold">
                  <Flag size={20} />
                  Report Server
                </h3>
                <button
                  class="lum-btn lum-bg-transparent hover:lum-bg-lum-input-bg/40 rounded-lum-1 p-1"
                  onClick$={() => modalRef.value?.close()}
                >
                  <X size={18} />
                </button>
              </div>

              <Label
                for="report-reason"
                label="Reason for reporting this server"
                class="text-lum-text-secondary text-sm"
              >
                <input
                  id="report-reason"
                  class="lum-input w-full"
                  placeholder="Reason (e.g. offensive content, fake listing)"
                  maxLength={100}
                  value={reason.value}
                  onInput$={(e, el) => (reason.value = el.value)}
                />
              </Label>

              <div class="border-lum-border/10 flex justify-end gap-2 border-t pt-3">
                <button
                  class="serverlist-action-btn lum-bg-transparent hover:lum-bg-lum-input-bg/40"
                  onClick$={() => modalRef.value?.close()}
                >
                  Cancel
                </button>
                <button
                  class="serverlist-action-btn lum-bg-red/40 hover:lum-bg-red/60"
                  onClick$={submitReport}
                >
                  <Flag size={14} />
                  Submit report
                </button>
              </div>
            </div>
          </dialog>
        )}
      </div>
    );
  }
);
