import { describe, expect, it } from 'vite-plus/test';
import { adminIds } from '../admin';

const env = (values: Record<string, string>) => ({
  get: (key: string): string | undefined => values[key],
});

describe('adminIds', () => {
  it('adds EXTRA_ADMINS to ADMINS', () => {
    expect(
      adminIds(env({ ADMINS: 'alice, bob', EXTRA_ADMINS: 'carol' }))
    ).toEqual(['alice', 'bob', 'carol']);
  });

  it('works with either setting alone', () => {
    expect(adminIds(env({ ADMINS: 'alice' }))).toEqual(['alice']);
    expect(adminIds(env({ EXTRA_ADMINS: 'carol' }))).toEqual(['carol']);
  });

  it('has no admins when nothing is set', () => {
    expect(adminIds(env({}))).toEqual([]);
    expect(adminIds(env({ ADMINS: ' , ', EXTRA_ADMINS: '' }))).toEqual([]);
  });
});
