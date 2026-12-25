import { TURKISH, type ShoutLine } from '../app/i18n.ts';

/**
 * The words of a shout, for screen readers and for anybody who selects or translates the page.
 * When the stage has lettered the shout in tiles, these words stay in the page but out of sight.
 */
export function Shout({ line, meaning, lettered }: { line: ShoutLine; meaning: string; lettered: boolean }) {
  return (
    <p className={lettered ? `shout ${line} unseen` : `shout ${line}`} role="status">
      <strong lang="tr">{TURKISH.shouts[line]}</strong> <small>{meaning}</small>
    </p>
  );
}
