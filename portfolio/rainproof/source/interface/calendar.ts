/** Writes days as a calendar file (RFC 5545), which every calendar program can open. */

export type Entry = { day: string; title: string; about: string };

const plain = (words: string): string =>
  words.replace(/[\\;,]/g, (sign) => `\\${sign}`).replace(/\r\n|\r|\n/g, "\\n");

/** A line may have at most 75 bytes, so a longer one goes on in the next, after a space. */
function folded(line: string): string {
  const parts: string[] = [];
  let part = "";
  let size = 0;
  for (const letter of line) {
    const bytes = new TextEncoder().encode(letter).length;
    if (size + bytes > 75) {
      parts.push(part);
      part = " ";
      size = 1;
    }
    part += letter;
    size += bytes;
  }
  return [...parts, part].join("\r\n");
}

/** `name` keeps the entries of two plans apart, and `now` says when the file was made. An entry
 * keeps its name when the file is made again, so a calendar can replace the old one. */
export function calendarFile(entries: Entry[], title: string, name: string, now: Date): string {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  const seen = new Map<string, number>();
  const lines = entries.flatMap(({ day, title, about }) => {
    const date = day.replaceAll("-", "");
    const n = (seen.get(date) ?? 0) + 1;
    seen.set(date, n);
    return [
      "BEGIN:VEVENT",
      `UID:${name}-${date}-${n}@rainproof.invalid`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${date}`,
      `SUMMARY:${plain(title)}`,
      ...(about ? [`DESCRIPTION:${plain(about)}`] : []),
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    ];
  });
  const all = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Rainproof//Rainproof//EN",
    `X-WR-CALNAME:${plain(title)}`,
    ...lines,
    "END:VCALENDAR",
    "",
  ];
  return all.map(folded).join("\r\n");
}

/** Hands a file to the user. It never leaves this computer. */
export function download(name: string, kind: string, content: string): void {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([content], { type: kind }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
