import { describe, expect, it } from 'vite-plus/test';
import { adminIds } from '../admin';

const env = (values: Record<string, string>) => ({
  get: (key: string): string | undefined => values[key],
});

describe('adminIds', () => {
  it('reads every ID in ADMINS', () => {
    expect(adminIds(env({ ADMINS: 'alice, bob,carol' }))).toEqual([
      'alice',
      'bob',
      'carol',
    ]);
  });

  it('has no admins when nothing is set', () => {
    expect(adminIds(env({}))).toEqual([]);
    expect(adminIds(env({ ADMINS: ' , ' }))).toEqual([]);
  });
});
