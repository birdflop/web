interface Env {
  get: (key: string) => string | undefined;
}

/**
 * Both settings list admins. ADMINS is a secret, so its value can't be read
 * back to append to; new admins go in EXTRA_ADMINS instead.
 */
const SETTINGS = ['ADMINS', 'EXTRA_ADMINS'] as const;

/** Every configured admin ID, with the setting it comes from. */
export function adminEntries(env: Env) {
  return SETTINGS.flatMap((setting) =>
    (env.get(setting)?.split(',') ?? [])
      .map((id) => id.trim())
      .filter(Boolean)
      .map((id) => ({ id, setting }))
  );
}

export function adminIds(env: Env) {
  return adminEntries(env).map(({ id }) => id);
}
