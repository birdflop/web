import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vite-plus/test';
import { flagsDefaults, generateResult } from '../generateResult';

describe('variable startup scripts', () => {
  it.each([true, false])(
    'keeps the configured heap with overhead %s',
    (calcOverhead) => {
      const config = { ...flagsDefaults, calcOverhead, variables: true };
      const memory = calcOverhead ? 6400 : 8192;

      for (const operatingSystem of ['linux', 'macos'] as const) {
        const { script } = generateResult({ ...config, operatingSystem });
        expect(script).toContain(`memory=${memory}\n`);
        expect(script).toContain('-Xms${memory}M -Xmx${memory}M');
      }
      const { script } = generateResult({
        ...config,
        operatingSystem: 'windows',
      });
      expect(script).toContain(`set /A memory=${memory}\n`);
      expect(script).toContain('-Xms%memory%M -Xmx%memory%M');
    }
  );

  it.skipIf(process.platform === 'win32').each([true, false])(
    'uses the panel memory limit with overhead %s',
    (calcOverhead) => {
      const config = {
        ...flagsDefaults,
        operatingSystem: 'pterodactyl' as const,
        calcOverhead,
      };
      for (const memory of [1, 2.5, 8, 16, 32]) {
        const { script } = generateResult({
          ...config,
          memory,
          variables: true,
        });
        expect(script).toContain('{{SERVER_MEMORY}}');
        const command = script!
          .replaceAll('{{SERVER_MEMORY}}', String(memory * 1024))
          .replace('{{SERVER_JARFILE}}', config.fileName);
        const expanded = execFileSync(
          'sh',
          ['-c', `java() { echo java "$@"; }\n${command}`],
          { encoding: 'utf8' }
        );
        expect(expanded.trim()).toBe(
          generateResult({ ...config, memory }).script
        );
      }
    }
  );
});
