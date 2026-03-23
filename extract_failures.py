import json
import re
import sqlite3
import os
import hashlib


def init_db(db_path='slack_failures.db'):
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS failures (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date TEXT,
            time TEXT,
            shop_name TEXT,
            booth_name TEXT,
            device_name TEXT,
            device_info TEXT,
            error_content TEXT,
            raw_json TEXT,
            UNIQUE(date, time, shop_name, booth_name, device_name, error_content)
        )
    ''')
    # 기존 테이블에 raw_json 컬럼이 없으면 추가 (마이그레이션)
    try:
        cursor.execute("ALTER TABLE failures ADD COLUMN raw_json TEXT")
    except sqlite3.OperationalError:
        pass  # 이미 존재
    # 장애 조치 관련 컬럼 마이그레이션
    for col_sql in [
        "ALTER TABLE failures ADD COLUMN status TEXT DEFAULT '신규'",
        "ALTER TABLE failures ADD COLUMN notes TEXT DEFAULT ''",
        "ALTER TABLE failures ADD COLUMN assigned_to TEXT DEFAULT ''",
        "ALTER TABLE failures ADD COLUMN updated_at TEXT DEFAULT ''",
    ]:
        try:
            cursor.execute(col_sql)
        except sqlite3.OperationalError:
            pass  # 이미 존재
    # 조치 이력 테이블
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS action_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            failure_id INTEGER NOT NULL,
            action_type TEXT NOT NULL,
            actor TEXT NOT NULL,
            old_value TEXT DEFAULT '',
            new_value TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (failure_id) REFERENCES failures(id)
        )
    ''')
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_action_logs_failure ON action_logs(failure_id)')
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS scraped_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            content_hash TEXT UNIQUE,
            sender TEXT,
            timestamp TEXT,
            content_preview TEXT
        )
    ''')
    conn.commit()
    return conn


def message_hash(sender: str, timestamp: str, content: str) -> str:
    """slack_scraper.py의 make_hash와 동일한 기준 유지"""
    sender = sender or "Unknown"
    content = content.strip()
    return hashlib.md5(f"{sender}|{timestamp}|{content}".encode("utf-8")).hexdigest()


def load_known_hashes(db_path='slack_failures.db') -> set:
    if not os.path.exists(db_path):
        return set()
    conn = sqlite3.connect(db_path)
    cur = conn.cursor()
    try:
        cur.execute("SELECT content_hash FROM scraped_messages")
        hashes = {row[0] for row in cur.fetchall()}
    except sqlite3.OperationalError:
        hashes = set()
    conn.close()
    return hashes


def get(pattern, text, flags=re.I) -> str:
    """단일 패턴 추출 헬퍼"""
    m = re.search(pattern, text, flags)
    return m.group(1).strip() if m else ""


def is_stack_trace_only(content: str) -> bool:
    """Slack이 분할한 스택트레이스 연속 메시지인지 확인 (저장 불필요)"""
    lines = [l.strip() for l in content.splitlines() if l.strip()]
    if not lines:
        return True
    # 대부분의 라인이 스택트레이스 패턴이면 True
    trace_pattern = re.compile(r"^\s*(at |System\.|Unity|Microsoft\.|Mono\.)")
    trace_lines = sum(1 for l in lines if trace_pattern.match(l))
    return len(lines) > 0 and trace_lines / len(lines) > 0.6


def extract_metadata(content: str, msg_timestamp: str) -> dict:
    # ── 날짜/시간 분리 ────────────────────────────────────────────────
    ts = msg_timestamp.strip()

    # 1) "2026-03-23 14:30:00" — data-ts 기반 (가장 정확)
    dt_match = re.match(r"(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)", ts)
    if dt_match:
        date_str = dt_match.group(1)
        time_str = dt_match.group(2)
    else:
        # 2) 메시지 본문 안의 날짜+시간 (예: "Connected : 2026-03-23 13:47:25")
        body_dt = re.search(r"(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)", content)
        if body_dt:
            date_str = body_dt.group(1)
            time_str = body_dt.group(2)
        else:
            # 3) 본문에 날짜만 있는 경우
            d = re.search(r"(\d{4}-\d{2}-\d{2})", content)
            date_str = d.group(1) if d else "날짜미확인"
            time_str = ts

    # ── 매장명 ────────────────────────────────────────────────────────
    shop = (
        get(r"Shop Name\s*[:：]\s*(.+)", content)
        or get(r"Shop\s+Name\s*[:：]\s*(.+)", content)
    )

    # ── 부스명 ────────────────────────────────────────────────────────
    booth = (
        get(r"Booth Name\s*[:：]\s*(.+)", content)
        or get(r"Booth\s*[:：]\s*(.+)", content)
    )

    # ── 기기명 (User Name 우선, Machine Name 차선) ─────────────────────
    device_name = (
        get(r"User Name\s*[:：]\s*(.+)", content)
        or get(r"Machine Name\s*[:：]\s*(.+)", content)
        or get(r"Unique Key\s*[:：]\s*(.{8,20})", content)   # 앞 일부만
    )
    if not device_name:
        device_name = "확인불가"

    # ── 시스템 정보 ───────────────────────────────────────────────────
    os_info  = get(r"Operating System\s*[:：]\s*(.+)", content)
    cpu_info = get(r"CPU Type\s*[:：]\s*(.+)", content)
    gpu_info = (
        get(r"Device Name\s*[:：]\s*(NVIDIA[^\n]+)", content)
        or get(r"Device Name\s*[:：]\s*(AMD[^\n]+)", content)
        or get(r"Device Name\s*[:：]\s*(.+)", content)        # 어떤 GPU든 수집
    )
    ram_info = get(r"System Memory\s*[:：]\s*(.+)", content)
    device_info = f"{os_info or 'N/A'} / {cpu_info or 'N/A'} / {gpu_info or 'N/A'} / {ram_info or 'N/A'}"

    # ── 오류 내용 ─────────────────────────────────────────────────────
    # 1) Latest Exception 이후 텍스트
    err = get(r"Latest Exception\s*\n([\s\S]+?)(?:\n\n|\Z)", content)

    # 2) 오류가 발생했습니다 포함 라인
    if not err:
        err = get(r"(.{0,50}오류가 발생했습니다[^\n]*(?:\n.+){0,3})", content, re.S)

    # 3) Connected / Reconnected 접속 로그
    if not err:
        err = get(r"((?:Re)?[Cc]onnected\s*:\s*[\d\- :]+[^\n]*)", content)

    # 4) 그 외 마지막 줄 (내용이 있으면)
    if not err:
        lines = [l.strip() for l in content.splitlines() if l.strip()]
        err = lines[-1] if lines else "상세 사유 기록없음"

    err = re.sub(r"\s+", " ", err).strip()
    if not err:
        err = "상세 사유 기록없음"

    return {
        "Date":   date_str,
        "Time":   time_str,
        "Shop":   shop   or "N/A",
        "Booth":  booth  or "N/A",
        "Device": device_name,
        "Info":   device_info,
        "Error":  err,
    }


def main():
    if not os.path.exists('messages.json'):
        print("Error: messages.json 파일이 없습니다.")
        return

    with open('messages.json', 'r', encoding='utf-8') as f:
        data = json.load(f)

    conn = init_db()
    cursor = conn.cursor()

    added_failures = 0
    added_raw = 0
    skipped_raw = 0

    for msg in data:
        if not msg.get('content'):
            continue

        sender    = msg.get('sender', '') or 'Unknown'
        timestamp = msg.get('timestamp', '')
        content   = msg['content']
        h = message_hash(sender, timestamp, content)

        # raw 메시지 지문 저장
        cursor.execute(
            "INSERT OR IGNORE INTO scraped_messages (content_hash, sender, timestamp, content_preview) VALUES (?, ?, ?, ?)",
            (h, sender, timestamp, content[:100])
        )
        if cursor.rowcount > 0:
            added_raw += 1
        else:
            skipped_raw += 1

        # 스택트레이스 연속 메시지 건너뜀
        if is_stack_trace_only(content):
            continue

        # 장애 데이터 파싱 및 저장
        meta = extract_metadata(content, timestamp)
        raw_json = json.dumps({"sender": sender, "timestamp": timestamp, "content": content}, ensure_ascii=False)
        cursor.execute('''
            INSERT OR IGNORE INTO failures
            (date, time, shop_name, booth_name, device_name, device_info, error_content, raw_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ''', (meta["Date"], meta["Time"], meta["Shop"], meta["Booth"],
              meta["Device"], meta["Info"], meta["Error"], raw_json))
        if cursor.rowcount > 0:
            added_failures += 1

    conn.commit()

    cursor.execute("SELECT COUNT(*) FROM failures")
    total_failures = cursor.fetchone()[0]
    cursor.execute("SELECT COUNT(*) FROM scraped_messages")
    total_raw = cursor.fetchone()[0]

    print(f"\n{'='*55}")
    print(f"[raw 메시지]  신규: {added_raw}건 | 중복: {skipped_raw}건 | DB 누적: {total_raw}건")
    print(f"[장애 데이터] 신규: {added_failures}건 | DB 누적: {total_failures}건")
    print(f"{'='*55}")

    if skipped_raw > 0:
        pct = skipped_raw / (added_raw + skipped_raw) * 100
        print(f"ℹ️  이번 수집의 {pct:.0f}%는 이미 DB에 있던 데이터입니다.")

    print(f"\n[최근 추가된 장애 5건]")
    cursor.execute(
        "SELECT date, time, shop_name, booth_name, error_content FROM failures ORDER BY id DESC LIMIT 5"
    )
    for row in cursor.fetchall():
        print(f"  {row[0]} {row[1]} | {row[2]} ({row[3]}) | {row[4][:50]}")

    conn.close()


if __name__ == "__main__":
    main()
