import { describe, expect, it } from 'vite-plus/test';
import { analyzeJvmFlags } from '../src/functions/jvmFlags.js';

const aikar = [
  '-Daikars.new.flags=true',
  '-XX:+PerfDisableSharedMem',
  '-XX:G1MixedGCCountTarget=4',
].join(' ');

function memoryAdvice(flags: string, players = 0) {
  return analyzeJvmFlags(`${aikar} ${flags}`, '21', players);
}

describe('JVM heap settings', () => {
  it.each(['8G', '8192m', '8388608K', '8589934592'])(
    'treats %s as an 8 GiB heap',
    (size) => {
      expect(memoryAdvice(`-Xms8g -Xmx${size}`)).toEqual([]);
      const busy = memoryAdvice(`-Xms8192M -Xmx${size}`, 49);
      expect(busy.map((f) => f.name)).toEqual(['❌ Low Memory']);
      expect(busy[0].value).toContain('many players');
    }
  );

  it('uses the last heap option and only matches complete tokens', () => {
    expect(memoryAdvice('-Xmx2G\t-Xmx8192m  -Xms8G')).toEqual([]);
    expect(memoryAdvice('-Dexample=-Xmx2G', 20)).toEqual([]);
    expect(analyzeJvmFlags('-XX:+UseZGC -Xmx2G -Xmx12G', '21', 0)).toEqual([]);
    expect(analyzeJvmFlags('-XX:+UseZGC -Xmx12G -Xmx2G', '21', 0)).toHaveLength(
      1
    );
    const partial = analyzeJvmFlags(`${aikar}0`, '21', 0);
    expect(partial).toHaveLength(1);
    expect(partial[0].value).toContain('-XX:G1MixedGCCountTarget=4');
  });

  it('does not diagnose a heap from a placeholder or zero size', () => {
    for (const flag of ['-Xmx0', '-Xmx{RAM}M', '-Xmx4gb', '-Xmx12?', '-Xmx']) {
      expect(memoryAdvice(`-Xms8G ${flag}`, 100)).toEqual([]);
    }
  });

  it('keeps existing recommendations for genuinely different or small heaps', () => {
    expect(memoryAdvice('-Xms1G -Xmx8G')[0].value).toContain('Xmx and Xms');
    expect(memoryAdvice('-Xms4096M -Xmx4G').map((f) => f.name)).toEqual([
      '❌ Low Memory',
    ]);
    expect(memoryAdvice('-Xms8G -Xmx8G', 48)).toHaveLength(0);
  });
});
