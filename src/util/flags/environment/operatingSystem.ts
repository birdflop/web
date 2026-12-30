import type { EnvironmentOptions } from '~/util/flags/types/environment/EnvironmentOptions';
import type { OperatingSystemOption } from '~/util/flags/types/environment/OperatingSystemOption';
import type { AvailableConfig } from '~/util/flags/config';
import type { FlagProps, Generate } from '~/util/flags/types/generate/Generate';

export type AvailableOperatingSystem =
  | 'linux'
  | 'windows'
  | 'macos'
  | 'pterodactyl'
  | 'command';

const sharedConfig: AvailableConfig[] = [
  'fileName',
  'flags',
  'extraFlags',
  'memory',
];

const sharedScriptConfig: AvailableConfig[] = [
  'gui',
  'autoRestart',
  'variables',
];

function getHeap({ memory = 0, calcOverhead }: FlagProps, isContainer = false) {
  const mib = memory * 1024;
  const limit = Math.round(mib * (isContainer ? 0.85 : 1));
  const heap = calcOverhead
    ? Math.ceil(((11 * limit) / 12 - 1200) / 100) * 100
    : limit;
  return Math.max(512, heap);
}

// Pterodactyl substitutes the panel's memory limit at startup. Mirror getHeap
// with integer arithmetic (round to the nearest MiB, then ceil to 100 MiB).
function getPanelHeap(calcOverhead = false) {
  const limit = '(({{SERVER_MEMORY}}*85+50)/100)';
  const heap = calcOverhead ? `((11*${limit}+1199)/1200*100-1200)` : limit;
  return `$((${heap}<512?512:${heap}))`;
}

interface JavaConfig {
  fileName?: string;
  memory: number | string;
  existingFlags?: string[];
  gui?: boolean;
}

function getJava(config: JavaConfig): string {
  const base = [
    'java',
    `-Xms${config.memory}M`,
    `-Xmx${config.memory}M`,
    ...(config.existingFlags ?? []),
    '-jar',
    config.fileName ?? 'server.jar',
  ];

  // GUI variable is supported
  if ('gui' in config && config.gui) {
    base.push('--nogui');
  }

  return base.join(' ');
}

interface GenerateNixResult {
  script: string[];
  flags: string[];
}

type NixScript = Generate<AvailableConfig | 'existingFlags', GenerateNixResult>; // todo: dedupe

const nixScript: NixScript = (config) => {
  const base = ['#!/usr/bin/env bash', ''];

  let fileName = config.fileName;
  let memory: number | string = getHeap(config);

  if (config.variables) {
    base.push(
      `fileName="${fileName}"`,
      `memory=${memory}`,
      '',
      'declare -i memory',
      ''
    );

    fileName = '"$fileName"';
    memory = '${memory}';
  }

  const java = getJava({
    ...config,
    fileName,
    memory,
  });

  if (config.autoRestart) {
    base.push(
      'while true; do',
      java, // todo: tab
      '',
      'echo Restarting in 5 seconds...',
      'echo Press CTRL + C to cancel.',
      'sleep 5',
      'done'
    );
  } else {
    base.push(java);
  }

  return {
    script: base,
    flags: config.existingFlags ?? [],
  };
};

export const operatingSystem: EnvironmentOptions<OperatingSystemOption> = {
  linux: {
    file: {
      name: 'Bash Script',
      mime: 'text/plain',
      extension: '.sh',
    },
    config: [...sharedConfig, ...sharedScriptConfig],
    generate: (config) => {
      const nix = nixScript(config);

      return {
        script: nix.script.join('\n'),
        flags: nix.flags,
      };
    },
  },
  windows: {
    file: {
      name: 'Batch Script',
      mime: 'text/plain',
      extension: '.bat',
    },
    config: [...sharedConfig, ...sharedScriptConfig],
    generate: (config) => {
      const base = [];

      let fileName = config.fileName;
      let memory: number | string = getHeap(config);

      if (config.variables) {
        base.push(`set fileName="${fileName}"`, `set /A memory=${memory}`, '');

        fileName = '%fileName%';
        memory = '%memory%';
      }

      const java = getJava({
        ...config,
        fileName,
        memory,
      });

      if (config.autoRestart) {
        base.push(
          ':start',
          java,
          '',
          'echo Restarting in 5 seconds...',
          'echo Press CTRL + C to cancel.',
          'timeout 5',
          'goto :start'
        );
      } else {
        base.push(java);
      }

      return {
        script: base.join('\n'),
        flags: config.existingFlags ?? [],
      };
    },
  },
  macos: {
    file: {
      name: 'Command Script',
      mime: 'text/plain',
      extension: '.command',
    },
    config: [...sharedConfig, ...sharedScriptConfig],
    generate: (config) => {
      const nix = nixScript(config);

      // First line of *nix files should contain shebang
      nix.script.splice(1, 0, 'cd "`dirname $0`"');

      return {
        script: nix.script.join('\n'),
        flags: nix.flags,
      };
    },
  },
  pterodactyl: {
    file: false,
    config: [...sharedConfig, 'variables'],
    generate: (config) => {
      const base = [];

      let fileName = config.fileName;
      let memory: number | string = getHeap(config, true);

      if (config.variables) {
        fileName = '{{SERVER_JARFILE}}';
        memory = getPanelHeap(config.calcOverhead);
      }

      const flags = [
        ...(config.existingFlags ?? []),
        '-Dterminal.jline=false',
        '-Dterminal.ansi=true',
      ];

      const java = getJava({
        ...config,
        existingFlags: flags,
        fileName,
        memory,
      });

      base.push(java);

      return {
        script: base.join('\n'),
        flags,
      };
    },
  },
  command: {
    file: false,
    config: [...sharedConfig, 'gui'],
    generate: (config) => {
      const base = [];

      const java = getJava({
        ...config,
        memory: getHeap(config),
      });

      base.push(java);

      return {
        script: base.join('\n'),
        flags: config.existingFlags ?? [],
      };
    },
  },
};

export const defaultOperatingSystem: AvailableOperatingSystem = 'linux';
