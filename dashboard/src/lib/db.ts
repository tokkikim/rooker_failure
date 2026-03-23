import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const dbPath = path.resolve(process.cwd(), '../slack_failures.db');
const ERROR_TYPES_PATH = path.resolve(process.cwd(), '../error_types.json');

export const DB_EXISTS = fs.existsSync(dbPath);

// ── 오류 유형 분류 CASE 식 ────────────────────────────────────────────────────

const DEFAULT_ERROR_TYPES = [
  { name: '카메라',     patterns: ['카메라', 'Camera', 'AutoFocus'] },
  { name: '프린터',     patterns: ['프린터', 'Printer', 'printer', 'RIBBON'] },
  { name: '카드/결제',  patterns: ['카드리더기', '지폐인식기'] },
  { name: '이미지 서버',patterns: ['이미지 서버', 'Image%Server'] },
  { name: '시스템 오류',patterns: ['NullReference', 'Win32', 'UriFormat', 'Exception'] },
  { name: '네트워크',   patterns: ['네트워크', 'Network'] },
  { name: '접속 로그',  patterns: ['Connected', 'Reconnected'] },
];

function buildCaseExpr(types: { name: string; patterns: string[] }[]): string {
  const escape = (s: string) => s.replace(/'/g, "''");
  const cases = types.map(t => {
    const conds = t.patterns.map(p => `error_content LIKE '%${escape(p)}%'`).join(' OR ');
    return `WHEN ${conds} THEN '${escape(t.name)}'`;
  });
  return `CASE\n    ${cases.join('\n    ')}\n    ELSE '기타'\n  END`;
}

let _caseExprCache: string | null = null;
let _cacheTimestamp = 0;

function getErrorTypeCaseExpr(): string {
  const now = Date.now();
  if (_caseExprCache && now - _cacheTimestamp < 30_000) return _caseExprCache;
  try {
    const config = JSON.parse(fs.readFileSync(ERROR_TYPES_PATH, 'utf-8'));
    _caseExprCache = buildCaseExpr(config.types ?? DEFAULT_ERROR_TYPES);
  } catch {
    _caseExprCache = buildCaseExpr(DEFAULT_ERROR_TYPES);
  }
  _cacheTimestamp = now;
  return _caseExprCache;
}

export interface Failure {
  id: number;
  date: string;
  time: string;
  shop_name: string;
  booth_name: string;
  device_name: string;
  device_info: string;
  error_content: string;
  raw_json?: string;
  status: string;
  notes: string;
  assigned_to: string;
  updated_at: string;
}

export interface ShopStat {
  shop_name: string;
  count: number;
  booths: string;
}

export interface ErrorTypeStat {
  type: string;
  count: number;
}

export interface HourlyStat {
  hour: number;
  label: string;
  count: number;
}

export interface DailyTrend {
  date: string;
  count: number;
}

export interface DeviceStat {
  device_name: string;
  count: number;
}

export interface RecurringFailure {
  shop_name: string;
  booth_name: string;
  error_type: string;
  occurrence_count: number;
  last_date: string;
  first_date: string;
}

export interface StatusCount {
  status: string;
  count: number;
}

export interface ActionLog {
  id: number;
  failure_id: number;
  action_type: string;
  actor: string;
  old_value: string;
  new_value: string;
  created_at: string;
  // joined fields from getRecentActions
  shop_name?: string;
  booth_name?: string;
  error_content?: string;
}

// 읽기 전용 연결 (기존 모든 쿼리용)
const db: Database.Database | null = DB_EXISTS
  ? new Database(dbPath, { readonly: true, fileMustExist: true })
  : null;

// 쓰기 연결 (상태/메모/액션 로그용)
let dbWrite: Database.Database | null = null;
function getWriteDb(): Database.Database | null {
  if (!DB_EXISTS) return null;
  if (!dbWrite) {
    dbWrite = new Database(dbPath, { fileMustExist: true });
    dbWrite.pragma('journal_mode = WAL');
    dbWrite.exec(`
      CREATE TABLE IF NOT EXISTS interventions (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        date        TEXT NOT NULL,
        title       TEXT NOT NULL,
        scope       TEXT NOT NULL DEFAULT 'global',
        scope_value TEXT NOT NULL DEFAULT '',
        created_at  TEXT NOT NULL
      );
    `);
  }
  return dbWrite;
}

export interface Intervention {
  id: number;
  date: string;
  title: string;
  scope: string;
  scope_value: string;
  created_at: string;
}

export function getInterventions(): Intervention[] {
  if (!db) return [];
  try {
    return db.prepare(
      'SELECT * FROM interventions ORDER BY date DESC'
    ).all() as Intervention[];
  } catch { return []; }
}

export function addIntervention(
  date: string, title: string, scope: string, scope_value: string
): void {
  getWriteDb()?.prepare(
    'INSERT INTO interventions (date, title, scope, scope_value, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(date, title, scope, scope_value, new Date().toISOString());
}

export function deleteIntervention(id: number): void {
  getWriteDb()?.prepare('DELETE FROM interventions WHERE id = ?').run(id);
}

export function getDailyTrendFiltered(
  scope: string,
  scopeValue: string,
  days: number = 90
): DailyTrend[] {
  if (!db) return [];
  const start = new Date();
  start.setDate(start.getDate() - days);
  const startStr = start.toISOString().split('T')[0];
  const base = `date >= ? AND date != '날짜미확인' AND date IS NOT NULL AND date != ''`;
  try {
    if (scope === 'shop') {
      return db.prepare(
        `SELECT date, COUNT(*) as count FROM failures WHERE ${base} AND shop_name = ? GROUP BY date ORDER BY date ASC`
      ).all(startStr, scopeValue) as DailyTrend[];
    }
    if (scope === 'error_type') {
      return db.prepare(
        `SELECT date, COUNT(*) as count FROM failures WHERE ${base} AND (${getErrorTypeCaseExpr()}) = ? GROUP BY date ORDER BY date ASC`
      ).all(startStr, scopeValue) as DailyTrend[];
    }
    return db.prepare(
      `SELECT date, COUNT(*) as count FROM failures WHERE ${base} GROUP BY date ORDER BY date ASC`
    ).all(startStr) as DailyTrend[];
  } catch { return []; }
}

// ERROR_TYPE_CASE는 getErrorTypeCaseExpr()로 교체됨

export const PAGE_SIZE = 50;

export function getFailuresCountRecent(days: number = 30): number {
  if (!db) return 0;
  try {
    const start = new Date();
    start.setDate(start.getDate() - days);
    const startStr = start.toISOString().split('T')[0];
    return (db.prepare(
      `SELECT COUNT(*) as cnt FROM failures WHERE date >= ? AND date != '날짜미확인' AND date IS NOT NULL AND date != ''`
    ).get(startStr) as { cnt: number }).cnt;
  } catch { return 0; }
}

export function getFailuresCount(): number {
  if (!db) return 0;
  try {
    return (db.prepare('SELECT COUNT(*) as cnt FROM failures').get() as { cnt: number }).cnt;
  } catch { return 0; }
}

export function getFailures(page = 1): Failure[] {
  if (!db) return [];
  const offset = (Math.max(1, page) - 1) * PAGE_SIZE;
  try {
    return db.prepare(`
      SELECT * FROM failures
      ORDER BY
        CASE WHEN date = '날짜미확인' OR date IS NULL OR date = '' THEN 1 ELSE 0 END ASC,
        date DESC,
        time DESC
      LIMIT ? OFFSET ?
    `).all(PAGE_SIZE, offset) as Failure[];
  } catch (e) {
    return [];
  }
}

export function getFailuresByShop(shopName: string): Failure[] {
  if (!db) return [];
  try {
    return db.prepare(`
      SELECT * FROM failures
      WHERE shop_name = ?
      ORDER BY
        CASE WHEN date = '날짜미확인' OR date IS NULL OR date = '' THEN 1 ELSE 0 END ASC,
        date DESC,
        time DESC
    `).all(shopName) as Failure[];
  } catch (e) {
    return [];
  }
}

export function getFailuresByDate(date: string): Failure[] {
  if (!db) return [];
  try {
    return db.prepare(`
      SELECT * FROM failures
      WHERE date = ?
      ORDER BY time DESC
    `).all(date) as Failure[];
  } catch (e) {
    return [];
  }
}

export function getFailuresByType(errorType: string): Failure[] {
  if (!db) return [];
  try {
    return db.prepare(`
      SELECT * FROM failures
      WHERE (${getErrorTypeCaseExpr()}) = ?
      ORDER BY
        CASE WHEN date = '날짜미확인' OR date IS NULL OR date = '' THEN 1 ELSE 0 END ASC,
        date DESC,
        time DESC
    `).all(errorType) as Failure[];
  } catch (e) {
    return [];
  }
}

export function getFailureById(id: number): Failure | undefined {
  if (!db) return undefined;
  try {
    return db.prepare('SELECT * FROM failures WHERE id = ?').get(id) as Failure | undefined;
  } catch (e) {
    return undefined;
  }
}

export function getShopStats(): ShopStat[] {
  if (!db) return [];
  try {
    return db.prepare(`
      SELECT shop_name, COUNT(*) as count, GROUP_CONCAT(DISTINCT booth_name) as booths
      FROM failures GROUP BY shop_name ORDER BY count DESC
    `).all() as ShopStat[];
  } catch (e) {
    return [];
  }
}

export function getStats() {
  if (!db) return { total: 0, uniqueShops: 0, latestError: '' };
  try {
    const result = db.prepare(`
      SELECT COUNT(*) as total, COUNT(DISTINCT shop_name) as uniqueShops,
             MAX(date || ' ' || time) as latest
      FROM failures
    `).get() as { total: number; uniqueShops: number; latest: string };
    return { total: result.total, uniqueShops: result.uniqueShops, latestError: result.latest };
  } catch (e) {
    return { total: 0, uniqueShops: 0, latestError: '' };
  }
}

export function getStatusCounts(): StatusCount[] {
  if (!db) return [];
  try {
    return db.prepare(`
      SELECT COALESCE(status, '신규') as status, COUNT(*) as count
      FROM failures
      GROUP BY status
      ORDER BY CASE status
        WHEN '신규' THEN 1
        WHEN '확인중' THEN 2
        WHEN '조치완료' THEN 3
        WHEN '종료' THEN 4
        ELSE 5
      END
    `).all() as StatusCount[];
  } catch (e) {
    return [];
  }
}

export function getErrorTypeStats(): ErrorTypeStat[] {
  if (!db) return [];
  try {
    return db.prepare(`
      SELECT
        ${getErrorTypeCaseExpr()} as type,
        COUNT(*) as count
      FROM failures
      GROUP BY type
      ORDER BY count DESC
    `).all() as ErrorTypeStat[];
  } catch (e) {
    return [];
  }
}

function parseHour(time: string): number {
  const t = time.trim();
  if (/^\d{2}:\d{2}:\d{2}/.test(t)) return parseInt(t.substring(0, 2));
  if (/^\d{1,2}:\d{2}/.test(t)) return parseInt(t.split(':')[0]);
  if (t.startsWith('오전')) {
    const h = parseInt(t.substring(2).trim().split(':')[0]);
    return h === 12 ? 0 : h;
  }
  if (t.startsWith('오후')) {
    const h = parseInt(t.substring(2).trim().split(':')[0]);
    return h === 12 ? 12 : h + 12;
  }
  return -1;
}

export function getHourlyStats(): HourlyStat[] {
  if (!db) return [];
  try {
    const rows = db.prepare('SELECT time FROM failures').all() as { time: string }[];
    const counts: Record<number, number> = {};
    for (const { time } of rows) {
      const h = parseHour(time);
      if (h >= 0 && h < 24) counts[h] = (counts[h] || 0) + 1;
    }
    return Array.from({ length: 24 }, (_, h) => ({
      hour: h,
      label: `${String(h).padStart(2, '0')}시`,
      count: counts[h] || 0,
    }));
  } catch (e) {
    return [];
  }
}

export function getDailyTrend(): DailyTrend[] {
  if (!db) return [];
  try {
    return db.prepare(`
      SELECT date, COUNT(*) as count
      FROM failures
      WHERE date != '날짜미확인' AND date IS NOT NULL AND date != ''
      GROUP BY date
      ORDER BY date ASC
    `).all() as DailyTrend[];
  } catch (e) {
    return [];
  }
}

export function getDeviceStats(): DeviceStat[] {
  if (!db) return [];
  try {
    return db.prepare(`
      SELECT device_name, COUNT(*) as count
      FROM failures
      WHERE device_name != '확인불가' AND device_name != 'N/A'
      GROUP BY device_name
      ORDER BY count DESC
      LIMIT 15
    `).all() as DeviceStat[];
  } catch (e) {
    return [];
  }
}

export function getShopDetail(shopName: string) {
  if (!db) return { stat: null, errorTypes: [], booths: [] };
  try {
    const stat = db.prepare(`
      SELECT shop_name, COUNT(*) as total,
             COUNT(DISTINCT booth_name) as boothCount,
             COUNT(DISTINCT device_name) as deviceCount,
             MAX(date) as lastDate
      FROM failures WHERE shop_name = ?
    `).get(shopName) as { shop_name: string; total: number; boothCount: number; deviceCount: number; lastDate: string };

    const errorTypes = db.prepare(`
      SELECT
        ${getErrorTypeCaseExpr()} as type,
        COUNT(*) as count
      FROM failures WHERE shop_name = ?
      GROUP BY type ORDER BY count DESC
    `).all(shopName) as ErrorTypeStat[];

    const booths = db.prepare(`
      SELECT booth_name, COUNT(*) as count
      FROM failures WHERE shop_name = ?
      GROUP BY booth_name ORDER BY count DESC
    `).all(shopName) as { booth_name: string; count: number }[];

    return { stat, errorTypes, booths };
  } catch (e) {
    return { stat: null, errorTypes: [], booths: [] };
  }
}

export function getRecurringFailures(): RecurringFailure[] {
  if (!db) return [];
  try {
    return db.prepare(`
      SELECT
        shop_name,
        booth_name,
        ${getErrorTypeCaseExpr()} as error_type,
        COUNT(*) as occurrence_count,
        MAX(date) as last_date,
        MIN(date) as first_date
      FROM failures
      GROUP BY shop_name, booth_name, error_type
      HAVING occurrence_count >= 3
      ORDER BY occurrence_count DESC
      LIMIT 30
    `).all() as RecurringFailure[];
  } catch (e) {
    return [];
  }
}

export function getFailureCountByPeriod(
  startDate: string,
  endDate: string,
  groupBy: 'shop_name' | 'booth_name' | 'error_type'
): { dimension: string; count: number }[] {
  if (!db) return [];
  try {
    const groupExpr = groupBy === 'error_type' ? getErrorTypeCaseExpr() : groupBy;
    return db.prepare(`
      SELECT ${groupExpr} as dimension, COUNT(*) as count
      FROM failures
      WHERE date BETWEEN ? AND ?
        AND date != '날짜미확인' AND date IS NOT NULL AND date != ''
      GROUP BY dimension
      ORDER BY count DESC
    `).all(startDate, endDate) as { dimension: string; count: number }[];
  } catch (e) {
    return [];
  }
}

// ── 쓰기 함수들 ──────────────────────────────────────────────────────────────

export function updateFailureStatus(id: number, status: string): void {
  getWriteDb()?.prepare(
    'UPDATE failures SET status = ?, updated_at = ? WHERE id = ?'
  ).run(status, new Date().toISOString(), id);
}

export function updateFailureNotes(id: number, notes: string): void {
  getWriteDb()?.prepare(
    'UPDATE failures SET notes = ?, updated_at = ? WHERE id = ?'
  ).run(notes, new Date().toISOString(), id);
}

export function updateFailureAssignee(id: number, assigned_to: string): void {
  getWriteDb()?.prepare(
    'UPDATE failures SET assigned_to = ?, updated_at = ? WHERE id = ?'
  ).run(assigned_to, new Date().toISOString(), id);
}

export function addActionLog(
  failureId: number,
  actionType: string,
  actor: string,
  oldValue: string,
  newValue: string
): void {
  try {
    getWriteDb()?.prepare(`
      INSERT INTO action_logs (failure_id, action_type, actor, old_value, new_value, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(failureId, actionType, actor, oldValue, newValue, new Date().toISOString());
  } catch (e) {
    // action_logs 테이블 미존재 시 무시 (마이그레이션 전 환경)
  }
}

export function getActionLogs(failureId: number): ActionLog[] {
  if (!db) return [];
  try {
    return db.prepare(
      'SELECT * FROM action_logs WHERE failure_id = ? ORDER BY created_at DESC'
    ).all(failureId) as ActionLog[];
  } catch (e) {
    return [];
  }
}

export function getRecentActions(limit: number = 15): ActionLog[] {
  if (!db) return [];
  try {
    return db.prepare(`
      SELECT al.*, f.shop_name, f.booth_name, f.error_content
      FROM action_logs al
      JOIN failures f ON f.id = al.failure_id
      ORDER BY al.created_at DESC
      LIMIT ?
    `).all(limit) as ActionLog[];
  } catch (e) {
    return [];
  }
}
