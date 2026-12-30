/** Depending on the report format, switches can be booleans or strings.
 * A missing value means the rule cannot make a recommendation. */
export function matchesBoolean(value: unknown, expected: boolean) {
  return value === expected || value === String(expected);
}
