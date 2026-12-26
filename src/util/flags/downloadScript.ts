import {
  operatingSystem,
  type AvailableOperatingSystem,
} from './environment/operatingSystem';

export interface ScriptDownloadInfo {
  filename: string;
  content: string;
  mime: string;
  label: string;
}

/**
 * Builds download metadata for environments that produce a runnable script file
 * (Linux .sh, Windows .bat, macOS .command). Returns null for command-only
 * environments (Pterodactyl, raw Command) or empty scripts.
 */
export function getScriptDownloadInfo(
  os: AvailableOperatingSystem,
  script: string
): ScriptDownloadInfo | null {
  const option = operatingSystem[os];
  if (!option || !option.file || !script.trim()) return null;

  const { extension, mime, name } = option.file;
  const lineEnding = extension === '.bat' ? '\r\n' : '\n';
  const normalized = script.replace(/\r?\n/g, lineEnding);
  const content = normalized.endsWith(lineEnding)
    ? normalized
    : normalized + lineEnding;

  return {
    filename: `start${extension}`,
    content,
    mime,
    label: name ?? `start${extension}`,
  };
}

export function downloadStartScript(
  os: AvailableOperatingSystem,
  script: string
): boolean {
  const info = getScriptDownloadInfo(os, script);
  if (!info) return false;

  const blob = new Blob([info.content], {
    type: `${info.mime};charset=utf-8`,
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = info.filename;
  anchor.click();
  URL.revokeObjectURL(url);
  return true;
}
