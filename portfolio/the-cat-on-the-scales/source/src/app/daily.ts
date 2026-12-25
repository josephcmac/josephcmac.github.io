/** The bazaar's day turns at midnight in Istanbul, wherever the player is. */
export const bazaarDay = (now = new Date()): string =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(now); // 2026-12-25

/** FNV-1a: turns any text into a 32-bit seed. */
export function seedFrom(text: string): number {
  let h = 0x811c9dc5;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193);
  return h >>> 0;
}

export const seedOfTheDay = (): number => seedFrom(`${bazaarDay()}/usta`);

export interface Duel { piece: string; seed: number; firstOfTheDay: boolean; price: number }

/** Everything a friend needs sits after the #, which browsers never send to the server. */
export const duelLink = (d: Duel): string =>
  `${location.origin}${location.pathname}#duel=${[d.piece, d.seed.toString(36), +d.firstOfTheDay, d.price].join('.')}`;

/** Anyone can edit a link, so check every field before using it. */
export function readDuel(hash: string, pieces: readonly string[]): Duel | null {
  const [, piece = '', seed = '', first, price] = /^#duel=([a-z]+)\.([0-9a-z]{1,7})\.([01])\.(\d{1,6})$/.exec(hash) ?? [];
  return pieces.includes(piece)
    ? { piece, seed: parseInt(seed, 36) >>> 0, firstOfTheDay: first === '1', price: Number(price) }
    : null;
}
