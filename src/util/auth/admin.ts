interface Env {
  get: (key: string) => string | undefined;
}

/**
 * The account IDs in ADMINS, separated by commas. In production it's a secret,
 * so copy the current IDs from the admin page before changing it.
 */
export function adminIds(env: Env) {
  return (env.get('ADMINS')?.split(',') ?? [])
    .map((id) => id.trim())
    .filter(Boolean);
}
