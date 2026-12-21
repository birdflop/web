import type { Adapter } from '@auth/qwik/adapters';

// Auth.js can also try to link an unfamiliar OAuth identity to an existing
// browser session. Only registration can create a new link outside recovery.
export function registrationOnly(adapter: Adapter): Adapter {
  let registrationId: string | undefined;
  return {
    ...adapter,
    async createUser(data) {
      const user = await adapter.createUser!(data);
      registrationId = user.id;
      return user;
    },
    async linkAccount(account) {
      if (
        !registrationId ||
        account.userId !== registrationId ||
        account.provider !== 'discord'
      ) {
        throw new Error('Sign out before changing Discord accounts.');
      }
      registrationId = undefined;
      await adapter.linkAccount!(account);
    },
  };
}
