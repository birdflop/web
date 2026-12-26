import { describe, expect, it } from 'vite-plus/test';
import { getScriptDownloadInfo } from '../downloadScript';
import { flagsDefaults, generateResult } from '../generateResult';

describe('getScriptDownloadInfo', () => {
  it('returns start.sh with LF line endings for Linux', () => {
    const script = generateResult({
      ...flagsDefaults,
      operatingSystem: 'linux',
      autoRestart: true,
    }).script!;
    const info = getScriptDownloadInfo('linux', script);
    expect(info).not.toBeNull();
    expect(info!.filename).toBe('start.sh');
    expect(info!.mime).toBe('text/plain');
    expect(info!.content).not.toContain('\r\n');
    expect(info!.content.endsWith('\n')).toBe(true);
  });

  it('returns start.bat with CRLF line endings for Windows', () => {
    const script = generateResult({
      ...flagsDefaults,
      operatingSystem: 'windows',
      autoRestart: true,
    }).script!;
    const info = getScriptDownloadInfo('windows', script);
    expect(info).not.toBeNull();
    expect(info!.filename).toBe('start.bat');
    expect(info!.content).toContain('\r\n');
    expect(info!.content.endsWith('\r\n')).toBe(true);
    // No bare LF without CR
    expect(info!.content.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('returns start.command with LF line endings for macOS', () => {
    const script = generateResult({
      ...flagsDefaults,
      operatingSystem: 'macos',
    }).script!;
    const info = getScriptDownloadInfo('macos', script);
    expect(info).not.toBeNull();
    expect(info!.filename).toBe('start.command');
    expect(info!.content.endsWith('\n')).toBe(true);
  });

  it('returns null for command-only environments or blank scripts', () => {
    expect(
      getScriptDownloadInfo('pterodactyl', 'java -jar server.jar')
    ).toBeNull();
    expect(getScriptDownloadInfo('command', 'java -jar server.jar')).toBeNull();
    expect(getScriptDownloadInfo('linux', '   ')).toBeNull();
  });
});
