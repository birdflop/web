import { component$, type JSXOutput } from '@qwik.dev/core';

// A small, safe subset of Markdown. It builds elements rather than HTML, so a
// description can't inject anything.

const INLINE = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g;

function inline(text: string): JSXOutput[] {
  return text.split(INLINE).map((part, i) => {
    if (part.startsWith('`') && part.length > 2)
      return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.startsWith('**') && part.length > 4)
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
    if (link && /^(https?:\/\/|\/(?!\/))/.test(link[2]))
      return (
        <a key={i} href={link[2]} rel="noopener noreferrer nofollow">
          {link[1]}
        </a>
      );
    return <span key={i}>{part}</span>;
  });
}

const BULLET = /^[-*] /;
const NUMBER = /^\d+\. /;

function render(source: string): JSXOutput[] {
  const lines = source.replace(/\r/g, '').split('\n');
  const blocks: JSXOutput[] = [];
  let i = 0;
  const takeWhile = (test: (line: string) => boolean) => {
    const taken: string[] = [];
    while (i < lines.length && test(lines[i])) taken.push(lines[i++]);
    return taken;
  };

  while (i < lines.length) {
    const line = lines[i];
    const key = i;
    if (!line.trim()) {
      i++;
    } else if (line.startsWith('```')) {
      i++;
      const code = takeWhile((l) => !l.startsWith('```')).join('\n');
      i++;
      blocks.push(
        <pre key={key}>
          <code>{code}</code>
        </pre>
      );
    } else if (/^#{1,2} /.test(line)) {
      blocks.push(<h2 key={key}>{inline(line.replace(/^#+ /, ''))}</h2>);
      i++;
    } else if (/^#{3,6} /.test(line)) {
      blocks.push(<h3 key={key}>{inline(line.replace(/^#+ /, ''))}</h3>);
      i++;
    } else if (BULLET.test(line)) {
      blocks.push(
        <ul key={key}>
          {takeWhile((l) => BULLET.test(l)).map((l, n) => (
            <li key={n}>{inline(l.replace(BULLET, ''))}</li>
          ))}
        </ul>
      );
    } else if (NUMBER.test(line)) {
      blocks.push(
        <ol key={key}>
          {takeWhile((l) => NUMBER.test(l)).map((l, n) => (
            <li key={n}>{inline(l.replace(NUMBER, ''))}</li>
          ))}
        </ol>
      );
    } else {
      // The first line is always taken, so this can't loop forever.
      i++;
      const rest = takeWhile(
        (l) => !!l.trim() && !/^(#{1,6} |```|[-*] |\d+\. )/.test(l)
      );
      blocks.push(<p key={key}>{inline([line, ...rest].join(' '))}</p>);
    }
  }
  return blocks;
}

export default component$<{ source: string }>(({ source }) => (
  <div class="plugin-markdown">{render(source)}</div>
));

/** One line of Markdown, for changelog entries. */
export const InlineMarkdown = component$<{ source: string }>(({ source }) => (
  <>{inline(source)}</>
));
