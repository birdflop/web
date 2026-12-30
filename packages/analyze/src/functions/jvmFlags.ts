import type { Field } from '../types.js';

/** The JVM uses binary units, or bytes when a suffix is omitted. A repeated
 * heap flag replaces the preceding value. Unresolved placeholders are unknown. */
function heapGiB(args: string[], option: '-Xms' | '-Xmx') {
  for (let i = args.length - 1; i >= 0; i--) {
    const arg = args[i];
    if (!arg.startsWith(option)) continue;
    const match = /^(\d+)([kmg]?)$/i.exec(arg.slice(option.length));
    if (!match) return;
    const value = Number(match[1]);
    if (!Number.isSafeInteger(value) || value <= 0) return;
    switch (match[2].toLowerCase()) {
      case 'g':
        return value;
      case 'm':
        return value / 1024;
      case 'k':
        return value / 1024 ** 2;
      default:
        return value / 1024 ** 3;
    }
  }
}

export function analyzeJvmFlags(
  flags: string,
  jvm_version: string,
  playerCount: number
): Field[] {
  const fields: Field[] = [];

  const args = flags.trim().split(/\s+/);
  const max = heapGiB(args, '-Xmx');
  if (args.includes('-XX:+UseZGC')) {
    if (max !== undefined && max < 10)
      fields.push({
        name: '❌ Low Memory',
        value: 'ZGC is only good with a lot of memory.',
        buttons: [
          {
            text: 'Learn More',
            url: 'https://developers.redhat.com/articles/2021/11/02/how-choose-best-java-garbage-collector#z_garbage_collector__zgc_',
          },
        ],
      });
  } else if (args.includes('-Daikars.new.flags=true')) {
    if (!args.includes('-XX:+PerfDisableSharedMem'))
      fields.push({
        name: '❌ Outdated Flags',
        value: 'Add `-XX:+PerfDisableSharedMem` to flags.',
      });
    if (!args.includes('-XX:G1MixedGCCountTarget=4'))
      fields.push({
        name: '❌ Outdated Flags',
        value: 'Add `-XX:G1MixedGCCountTarget=4` to flags.',
      });
    if (!args.includes('-XX:+UseG1GC') && jvm_version.startsWith('1.8.'))
      fields.push({
        name: "❌ Aikar's Flags",
        value: "You must use G1GC when using Aikar's flags.",
      });
    if (max !== undefined) {
      if (max < 5.4)
        fields.push({
          name: '❌ Low Memory',
          value:
            'Allocate at least 6-10GB of ram to your server if you can afford it.',
        });
      if (playerCount / max > 6 && max < 10)
        fields.push({
          name: '❌ Low Memory',
          value: 'You should be using more RAM with this many players.',
        });
      const min = heapGiB(args, '-Xms');
      if (min !== undefined && min !== max)
        fields.push({
          name: "❌ Aikar's Flags",
          value:
            "Your Xmx and Xms values should be equal when using Aikar's flags.",
        });
    }
  } else if (args.includes('-Dusing.aikars.flags=mcflags.emc.gs')) {
    fields.push({
      name: '❌ Outdated Flags',
      value: 'Your flags are outdated.',
      buttons: [
        {
          text: "Update Aikar's Flags",
          url: 'https://docs.papermc.io/paper/aikars-flags',
        },
      ],
    });
  } else {
    fields.push({
      name: "❌ Aikar's Flags",
      value:
        "Aikar's Flags add some optimizations to the java garbage collector.",
      buttons: [
        {
          text: "Use Aikar's Flags",
          url: 'https://docs.papermc.io/paper/aikars-flags',
        },
      ],
    });
  }

  return fields;
}
