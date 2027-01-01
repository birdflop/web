/**
 * Everyone listed in ADMINS or EXTRA_ADMINS. ADMINS is a secret, so its value
 * can't be read back to append to; new admins go in EXTRA_ADMINS instead.
 */
export function adminIds(env: { get: (key: string) => string | undefined }) {
  return [env.get('ADMINS'), env.get('EXTRA_ADMINS')]
    .flatMap((value) => value?.split(',') ?? [])
    .map((id) => id.trim())
    .filter(Boolean);
}
