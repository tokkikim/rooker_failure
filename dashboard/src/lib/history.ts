import fs from 'fs';
import path from 'path';

const HISTORY_PATH = path.resolve(process.cwd(), '../scrape_history.json');

export interface HistoryEntry {
  id: string;
  startedAt: string;
  finishedAt: string;
  channelName: string;
  channelUrl: string;
  status: 'success' | 'error' | 'cancelled';
  durationSec: number;
  rawNew: number;
  failureNew: number;
  totalFailures: number;
  errorMessage: string | null;
}

export function readHistory(): HistoryEntry[] {
  if (!fs.existsSync(HISTORY_PATH)) return [];
  try {
    return JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf-8'));
  } catch {
    return [];
  }
}

export function appendHistory(entry: HistoryEntry) {
  const history = readHistory();
  history.unshift(entry);
  if (history.length > 100) history.splice(100);
  fs.writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2), 'utf-8');
}
