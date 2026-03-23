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

const db = new Database(dbPath, { readonly: true, fileMustExist: true });

const ERROR_TYPE_CASE = `
  CASE
    WHEN error_content LIKE '%카메라%' OR error_content LIKE '%Camera%' OR error_content LIKE '%AutoFocus%' THEN '카메라'
    WHEN error_content LIKE '%프린터%' OR error_content LIKE '%Printer%' OR error_content LIKE '%RIBBON%' OR error_content LIKE '%printer%' THEN '프린터'
    WHEN error_content LIKE '%카드리더기%' OR error_content LIKE '%지폐인식기%' OR error_content LIKE '%카드%' THEN '카드/결제'
    WHEN error_content LIKE '%이미지 서버%' OR error_content LIKE '%Image%Server%' THEN '이미지 서버'
    WHEN error_content LIKE '%Connected%' OR error_content LIKE '%Reconnected%' THEN '접속 로그'
    WHEN error_content LIKE '%NullReference%' OR error_content LIKE '%Win32%' OR error_content LIKE '%UriFormat%' OR error_content LIKE '%Exception%' THEN '시스템 오류'
    WHEN error_content LIKE '%네트워크%' OR error_content LIKE '%Network%' THEN '네트워크'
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
        CASE
          WHEN error_content LIKE '%카메라%' OR error_content LIKE '%Camera%' THEN '카메라'
          WHEN error_content LIKE '%프린터%' OR error_content LIKE '%Printer%' OR error_content LIKE '%RIBBON%' THEN '프린터'
          WHEN error_content LIKE '%카드리더기%' OR error_content LIKE '%카드%' THEN '카드/결제'
          WHEN error_content LIKE '%Connected%' OR error_content LIKE '%Reconnected%' THEN '접속 로그'
          WHEN error_content LIKE '%Exception%' THEN '시스템 오류'
          ELSE '기타'
        END as type,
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
