// oxlint-disable typescript/no-unsafe-assignment typescript/no-unsafe-member-access
// will be fixed when auth.js supports qwik v2 natively
import { QwikAuth$ } from '@auth/qwik';
import { DrizzleAdapter } from '@auth/drizzle-adapter';
import Discord, { DiscordProfile } from '@auth/qwik/providers/discord';
import { getDB } from '~/util/db';
import { registrationOnly } from '~/util/auth/account';
import { adminIds } from '~/util/auth/admin';
import { checkDiscordSignIn } from '~/util/auth/recovery';

import {
  users,
  accounts,
  sessions,
  verificationTokens,
  savedPresets,
  presets,
} from '../../drizzle/schema';
import { eq } from 'drizzle-orm';

// This is a temporary secret, in case the env variable is not set
const tempsecret = Math.random().toString(36).slice(2);

export const { onRequest, useSession, useSignIn, useSignOut } = QwikAuth$(
  (event) => {
    const secretFromEnvPlatform = event?.platform?.env?.AUTH_SECRET;
    const secretFromEnvProcess = process.env.AUTH_SECRET;
    if (!secretFromEnvPlatform && !secretFromEnvProcess)
      console.error('AUTH_SECRET is not set, using a temporary secret');
    const secret = secretFromEnvPlatform || secretFromEnvProcess || tempsecret;
    const db = getDB();
    const admins = adminIds(event.env.get('ADMINS'));

    return {
      providers: [
        Discord({
          // Discord now sends the RFC 9207 `iss` param on the authorization
          // response; without this, Auth.js expects its "https://authjs.dev" fallback
          issuer: 'https://discord.com',
          profile(profile: DiscordProfile) {
            if (profile.avatar === null) {
              const defaultAvatarNumber =
                profile.discriminator === '0'
                  ? Number(BigInt(profile.id) >> BigInt(22)) % 6
                  : parseInt(profile.discriminator) % 5;
              profile.image_url = `https://cdn.discordapp.com/embed/avatars/${defaultAvatarNumber}.png`;
            } else {
              const format = profile.avatar.startsWith('a_') ? 'gif' : 'png';
              profile.image_url = `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.${format}`;
            }
            return {
              id: profile.id,
              name: profile.global_name ?? profile.username,
              username: profile.username,
              email: profile.email,
              image: profile.image_url,
            };
          },
        }),
      ],
      adapter: registrationOnly(
        DrizzleAdapter(db, {
          usersTable: users,
          accountsTable: accounts,
          sessionsTable: sessions,
          verificationTokensTable: verificationTokens,
          authenticatorsTable: undefined,
        })
      ),
      trustHost: true,
      secret,
      callbacks: {
        async signIn({ account, profile }) {
          if (
            account?.provider !== 'discord' ||
            !profile ||
            typeof profile.id !== 'string' ||
            profile.id !== account.providerAccountId
          )
            return false;
          return checkDiscordSignIn(
            db,
            {
              id: profile.id,
              email: profile.email,
              verified: profile.verified === true,
            },
            admins
          );
        },
        async session({ session }) {
          const { id, name, email, image, privatePresets, plugins } =
            session.user;

          // fetch saved presets for this user
          const savedFromDB = await db
            .select({
              preset: presets,
            })
            .from(savedPresets)
            .where(eq(savedPresets.userId, session.user.id))
            .innerJoin(presets, eq(presets.id, savedPresets.presetId))
            .all();
          const saved = savedFromDB.map(({ preset }) => preset);

          return {
            expires: session.expires,
            user: {
              id,
              name,
              email,
              image,
              privatePresets,
              plugins,
              savedPresets: saved,
            },
          };
        },
      },
      events: {
        async signIn({ user, account, profile }) {
          if (account?.provider !== 'discord' || !user.id || !profile) return;
          // Sync display fields only after Auth.js has resolved the Discord ID.
          await db
            .update(users)
            .set({
              username:
                typeof profile.username === 'string'
                  ? profile.username
                  : undefined,
              image:
                typeof profile.image_url === 'string'
                  ? profile.image_url
                  : undefined,
            })
            .where(eq(users.id, user.id));
        },
      },
    };
  }
);
