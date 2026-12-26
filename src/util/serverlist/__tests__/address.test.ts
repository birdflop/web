import { describe, expect, it } from 'vite-plus/test';
import { parseServerAddress } from '../address';

describe('parseServerAddress', () => {
  it('extracts host and port from standard host:port inputs', () => {
    expect(parseServerAddress('play.example.com:25566')).toEqual({
      host: 'play.example.com',
      port: 25566,
    });
    expect(parseServerAddress('  127.0.0.1:19132  ')).toEqual({
      host: '127.0.0.1',
      port: 19132,
    });
  });

  it('strips URL schemes and trailing paths', () => {
    expect(parseServerAddress('minecraft://play.example.com:25570/')).toEqual({
      host: 'play.example.com',
      port: 25570,
    });
    expect(parseServerAddress('https://play.example.com/status')).toEqual({
      host: 'play.example.com',
      port: null,
    });
  });

  it('handles bracketed and bare IPv6 addresses', () => {
    expect(parseServerAddress('[::1]:25565')).toEqual({
      host: '::1',
      port: 25565,
    });
    expect(parseServerAddress('[2001:db8::1]')).toEqual({
      host: '2001:db8::1',
      port: null,
    });
    expect(parseServerAddress('2001:db8::1')).toEqual({
      host: '2001:db8::1',
      port: null,
    });
  });

  it('prefers an explicit valid port and ignores out-of-range inline ports', () => {
    expect(parseServerAddress('play.example.com:25566', 25577)).toEqual({
      host: 'play.example.com',
      port: 25577,
    });
    expect(parseServerAddress('play.example.com:99999')).toEqual({
      host: 'play.example.com:99999',
      port: null,
    });
    expect(parseServerAddress('   ')).toEqual({
      host: '',
      port: null,
    });
  });
});
