export function adminIds(value?: string) {
  return (
    value
      ?.split(',')
      .map((id) => id.trim())
      .filter(Boolean) ?? []
  );
}
