import { LeaderboardEntry } from '@/types/analytics';

export type LeaderboardExportRow = LeaderboardEntry & { rank: number };

const CSV_HEADERS = [
  'rank',
  'username',
  'score',
  'stars',
  'followers',
  'repos',
  'contributions',
  'addedAt',
] as const;

/** Quote a CSV field when it contains a comma, quote, or line break (RFC 4180). */
export function escapeCsvField(value: string | number): string {
  const text = String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function toLeaderboardExportRows(entries: LeaderboardEntry[]): LeaderboardExportRow[] {
  return entries.map((entry, index) => ({
    rank: index + 1,
    ...entry,
  }));
}

export function leaderboardToCsv(entries: LeaderboardEntry[]): string {
  const rows = toLeaderboardExportRows(entries);
  const header = CSV_HEADERS.join(',');
  const body = rows.map((row) =>
    CSV_HEADERS.map((key) => escapeCsvField(row[key])).join(',')
  );
  return [header, ...body].join('\r\n');
}

export function leaderboardToJson(entries: LeaderboardEntry[]): string {
  return JSON.stringify(toLeaderboardExportRows(entries), null, 2);
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function leaderboardExportFilename(extension: 'csv' | 'json'): string {
  const stamp = new Date().toISOString().slice(0, 10);
  return `gitcompare-leaderboard-${stamp}.${extension}`;
}
