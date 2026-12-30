import {
  $,
  component$,
  useContext,
  useSignal,
  useVisibleTask$,
} from '@qwik.dev/core';
import { Label } from '@luminescent/ui-qwik';
import User from 'lucide-icons-qwik/icons/User';
import AlertCircle from 'lucide-icons-qwik/icons/AlertCircle';
import CheckCircle2 from 'lucide-icons-qwik/icons/CheckCircle2';
import Clock from 'lucide-icons-qwik/icons/Clock';
import { Notification, NotificationContext } from '~/util/Notification';
import { trackServerListAction } from '~/util/googleAds';
import { voteForServer } from '~/util/serverlist/actions';
import { VOTE_COOLDOWN_MS } from '~/util/serverlist/constants';
import BallotBoxIcon from './BallotBoxIcon';
import Turnstile from './Turnstile';

interface VoteSectionProps {
  serverId: number;
  slug: string;
  sitekey: string;
  monthlyVotes: number;
  /** Nobody has set up in-game rewards for this listing. */
  unclaimed?: boolean;
}

function countdownParts(ms: number) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  return {
    h: Math.floor(totalSeconds / 3600),
    m: Math.floor((totalSeconds % 3600) / 60),
    s: totalSeconds % 60,
  };
}

// Short form for notifications: "23h 4m", "4m 10s" or "10s".
function formatCountdown(ms: number): string {
  const { h, m, s } = countdownParts(ms);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

// "at 5:36 PM" today, otherwise "tomorrow at 5:36 PM".
function formatAvailableAt(at: number): string {
  const date = new Date(at);
  const time = date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  return date.toDateString() === new Date().toDateString()
    ? `at ${time}`
    : `tomorrow at ${time}`;
}

// Where the last username that voted is remembered, on this device only.
const USERNAME_KEY = 'voteUsername';

const pad = (n: number) => String(n).padStart(2, '0');

export default component$<VoteSectionProps>(
  ({ serverId, slug, sitekey, monthlyVotes, unclaimed }) => {
    const notifications = useContext(NotificationContext);
    const username = useSignal('');
    const token = useSignal('');
    // Bumped after each attempt so the Turnstile widget issues a new token.
    const captchaReset = useSignal(0);
    const voting = useSignal(false);
    const votes = useSignal(monthlyVotes);
    const voted = useSignal(false);
    // False when the vote was refused because of an earlier one.
    const votedNow = useSignal(false);
    // Unix ms when the user can vote again (0 = not on cooldown)
    const nextVoteAt = useSignal(0);
    // Milliseconds left on the cooldown, ticked client-side.
    const remaining = useSignal(0);

    // oxlint-disable-next-line qwik/no-use-visible-task
    useVisibleTask$(({ track, cleanup }) => {
      track(() => nextVoteAt.value);
      if (nextVoteAt.value <= 0) {
        remaining.value = 0;
        return;
      }
      const tick = () => {
        const left = nextVoteAt.value - Date.now();
        if (left <= 0) {
          remaining.value = 0;
          nextVoteAt.value = 0;
          voted.value = false;
        } else {
          remaining.value = left;
        }
      };
      tick();
      const id = setInterval(tick, 1000);
      cleanup(() => clearInterval(id));
    });

    // oxlint-disable-next-line qwik/no-use-visible-task
    useVisibleTask$(() => {
      try {
        username.value ||= localStorage.getItem(USERNAME_KEY) ?? '';
      } catch {
        // Storage can be blocked; the field just starts empty.
      }
    });

    const vote = $(async () => {
      if (!username.value.trim()) {
        notifications.push(
          new Notification()
            .setTitle('Enter your username')
            .setDescription('We need your Minecraft username to vote.')
            .setBgColor('lum-grad-bg-red/50')
            .toJSON()
        );
        return;
      }
      if (sitekey && !token.value) {
        notifications.push(
          new Notification()
            .setTitle('Complete the CAPTCHA')
            .setDescription('Please complete the verification first.')
            .setBgColor('lum-grad-bg-red/50')
            .toJSON()
        );
        return;
      }

      voting.value = true;
      try {
        const result = await voteForServer(
          serverId,
          username.value,
          token.value
        );
        if (result.success) {
          voted.value = true;
          votedNow.value = true;
          try {
            localStorage.setItem(USERNAME_KEY, username.value.trim());
          } catch {
            // Storage can be blocked; the vote still counts.
          }
          nextVoteAt.value = Date.now() + VOTE_COOLDOWN_MS;
          if (typeof result.monthlyVotes === 'number')
            votes.value = result.monthlyVotes;
          notifications.push(
            new Notification()
              .setTitle('Thanks for voting!')
              .setDescription(
                result.delivered
                  ? 'Your vote was counted and sent to the server for rewards.'
                  : result.queued
                    ? "Your vote was counted. The server didn't take your reward yet, so we'll keep trying for a day."
                    : 'Your vote was counted.'
              )
              .setBgColor('lum-grad-bg-green/50')
              .toJSON()
          );
          trackServerListAction('Server Vote', slug);
        } else {
          let description = result.error ?? 'Please try again.';
          if (result.nextVoteAt) {
            voted.value = true;
            votedNow.value = false;
            nextVoteAt.value = result.nextVoteAt;
            const wait = result.nextVoteAt - Date.now();
            if (wait > 0) {
              description += ` Come back in ${formatCountdown(wait)}.`;
            }
          }
          notifications.push(
            new Notification()
              .setTitle('Could not vote')
              .setDescription(description)
              .setBgColor('lum-grad-bg-red/50')
              .setPersist(true)
              .toJSON()
          );
        }
      } finally {
        voting.value = false;
        // Turnstile tokens are single-use: the server has consumed this one
        // whatever the outcome, so a retry needs a fresh challenge.
        if (sitekey) captchaReset.value++;
      }
    });

    const left = countdownParts(remaining.value);

    return (
      <div class="lum-card gap-3">
        <div class="flex items-center justify-between">
          <h2 class="serverlist-panel-heading">
            <BallotBoxIcon size={20} />
            Vote
          </h2>
          <span class="text-lum-text-secondary text-sm">
            <span class="text-lum-accent text-lg font-extrabold">
              {votes.value.toLocaleString()}
            </span>{' '}
            votes this month
          </span>
        </div>

        {voted.value ? (
          <div
            class={{
              'serverlist-vote-done': true,
              'lum-bg-green/20': votedNow.value,
              'lum-bg-red/20': !votedNow.value,
            }}
          >
            <p class="flex items-center gap-2 font-semibold">
              {votedNow.value ? (
                <CheckCircle2 size={18} class="shrink-0 text-green-400" />
              ) : (
                <AlertCircle size={18} class="shrink-0 text-red-400" />
              )}
              {votedNow.value ? 'Thanks for voting!' : "You've already voted"}
            </p>
            {remaining.value > 0 && (
              <>
                <div class="flex flex-col gap-1">
                  <span class="serverlist-stat-label text-xs">
                    <Clock size={12} />
                    Vote again in
                  </span>
                  <span class="serverlist-vote-countdown">
                    {left.h}
                    <span class="serverlist-vote-unit">h</span>
                    {pad(left.m)}
                    <span class="serverlist-vote-unit">m</span>
                    {pad(left.s)}
                    <span class="serverlist-vote-unit">s</span>
                  </span>
                </div>
                {votedNow.value && (
                  <div class="serverlist-vote-progress">
                    <div
                      class="h-full bg-green-400 transition-[width] duration-1000 ease-linear"
                      style={{
                        width: `${(1 - remaining.value / VOTE_COOLDOWN_MS) * 100}%`,
                      }}
                    />
                  </div>
                )}
                <p class="text-lum-text-secondary text-xs">
                  You can vote again {formatAvailableAt(nextVoteAt.value)}.
                </p>
              </>
            )}
          </div>
        ) : (
          <>
            <Label for="mc-username" label="Minecraft username">
              <User size={16} q:slot="before-label" />
              <input
                id="mc-username"
                class="lum-input"
                value={username.value}
                onInput$={(e, el) => (username.value = el.value)}
                placeholder="Notch"
                maxLength={17}
              />
            </Label>
            <Turnstile
              sitekey={sitekey}
              token={token}
              resetKey={captchaReset}
            />
            <button
              class="lum-btn lum-bg-blue hover:lum-bg-blue/80 self-start"
              disabled={voting.value}
              onClick$={vote}
            >
              {voting.value ? 'Voting...' : 'Vote now'}
            </button>
            {unclaimed && (
              <p class="text-lum-text-secondary text-xs">
                Votes count toward the ranking, but give no in-game rewards
                until the owner claims this listing.
              </p>
            )}
          </>
        )}
      </div>
    );
  }
);
