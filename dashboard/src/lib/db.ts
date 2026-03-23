import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.resolve(process.cwd(), '../slack_failures.db');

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
const db = new Database(dbPath, { readonly: true, fileMustExist: true });

// 쓰기 연결 (상태/메모/액션 로그용)
let dbWrite: Database.Database | null = null;
function getWriteDb(): Database.Database {
  if (!dbWrite) {
    dbWrite = new Database(dbPath, { fileMustExist: true });
    dbWrite.pragma('journal_mode = WAL');
  }
  return dbWrite;
}

const ERROR_TYPE_CASE = `
  CASE
    WHEN error_content LIKE '%카메라%' OR error_content LIKE '%Camera%' OR error_content LIKE '%AutoFocus%' THEN '카메라'
    WHEN error_content LIKE '%프린터%' OR error_content LIKE '%Printer%' OR error_content LIKE '%printer%' OR error_content LIKE '%RIBBON%' THEN '프린터'
    WHEN error_content LIKE '%카드리더기%' OR error_content LIKE '%지폐인식기%' THEN '카드/결제'
    WHEN error_content LIKE '%이미지 서버%' OR error_content LIKE '%Image%Server%' THEN '이미지 서버'
    WHEN error_content LIKE '%NullReference%' OR error_content LIKE '%Win32%' OR error_content LIKE '%UriFormat%' OR error_content LIKE '%Exception%' THEN '시스템 오류'
    WHEN error_content LIKE '%네트워크%' OR error_content LIKE '%Network%' THEN '네트워크'
    WHEN error_content LIKE '%Connected%' OR error_content LIKE '%Reconnected%' THEN '접속 로그'
    ELSE '기타'
  END
`;

export function getFailures(): Failure[] {
  try {
    return db.prepare(`
      SELECT * FROM failures
      ORDER BY
        CASE WHEN date = '날짜미확인' OR date IS NULL OR date = '' THEN 1 ELSE 0 END ASC,
        date DESC,
        time DESC
    `).all() as Failure[];
  } catch (e) {
    return [];
  }
}

export function getFailuresByShop(shopName: string): Failure[] {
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
  try {
    return db.prepare(`
      SELECT * FROM failures
      WHERE (${ERROR_TYPE_CASE}) = ?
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
  try {
    return db.prepare('SELECT * FROM failures WHERE id = ?').get(id) as Failure | undefined;
  } catch (e) {
    return undefined;
  }
}

export function getShopStats(): ShopStat[] {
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
  try {
    return db.prepare(`
      SELECT
        ${ERROR_TYPE_CASE} as type,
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
        ${ERROR_TYPE_CASE} as type,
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
  try {
    return db.prepare(`
      SELECT
        shop_name,
        booth_name,
        ${ERROR_TYPE_CASE} as error_type,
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
  try {
    const groupExpr = groupBy === 'error_type' ? ERROR_TYPE_CASE : groupBy;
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
  getWriteDb().prepare(
    'UPDATE failures SET status = ?, updated_at = ? WHERE id = ?'
  ).run(status, new Date().toISOString(), id);
}

export function updateFailureNotes(id: number, notes: string): void {
  getWriteDb().prepare(
    'UPDATE failures SET notes = ?, updated_at = ? WHERE id = ?'
  ).run(notes, new Date().toISOString(), id);
}

export function updateFailureAssignee(id: number, assigned_to: string): void {
  getWriteDb().prepare(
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
    getWriteDb().prepare(`
      INSERT INTO action_logs (failure_id, action_type, actor, old_value, new_value, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(failureId, actionType, actor, oldValue, newValue, new Date().toISOString());
  } catch (e) {
    // action_logs 테이블 미존재 시 무시 (마이그레이션 전 환경)
  }
}

export function getActionLogs(failureId: number): ActionLog[] {
  try {
    return db.prepare(
      'SELECT * FROM action_logs WHERE failure_id = ? ORDER BY created_at DESC'
    ).all(failureId) as ActionLog[];
  } catch (e) {
    return [];
  }
}

export function getRecentActions(limit: number = 15): ActionLog[] {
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
