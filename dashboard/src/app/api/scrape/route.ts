import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs';
import { appendHistory, type HistoryEntry } from '@/lib/history';

export const dynamic = 'force-dynamic';

const PROJECT_ROOT = path.resolve(process.cwd(), '..');
const CONFIG_PATH = path.join(PROJECT_ROOT, 'scraper_config.json');

// ── 서버 메모리 내 상태 (재시작 전까지 유지) ──────────────────────────
interface ScrapeState {
  running: boolean;
  startedAt: string | null;
  channelUrl: string | null;
  logs: Array<{ type: string; msg: string }>;
  process: ChildProcess | null;
}

const state: ScrapeState = {
  running: false,
  startedAt: null,
  channelUrl: null,
  logs: [],
  process: null,
};

// SSE 구독자 목록 (여러 탭/재연결 지원)
const subscribers = new Set<(line: string) => void>();

function broadcast(type: string, msg: string) {
  const entry = { type, msg: msg.trimEnd() };
  state.logs.push(entry);
  // 로그는 최대 2000줄 유지
  if (state.logs.length > 2000) state.logs.splice(0, state.logs.length - 2000);
  const line = `data: ${JSON.stringify(entry)}\n\n`;
  subscribers.forEach(sub => sub(line));
}

function readConfig() {
  if (!fs.existsSync(CONFIG_PATH)) {
    return { python_cmd: 'python', max_iterations: 100, load_wait: 2.5, headless: true };
  }
  return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
}

// ── GET: 현재 상태 조회 (폴링용) ─────────────────────────────────────
export async function GET() {
  return Response.json({
    running: state.running,
    startedAt: state.startedAt,
    channelUrl: state.channelUrl,
    logs: state.logs,
  });
}

// ── DELETE: 실행 중인 크롤링 강제 종료 ───────────────────────────────
export async function DELETE() {
  if (!state.running || !state.process) {
    return Response.json({ ok: false, message: '실행 중인 크롤링이 없습니다.' });
  }
  try {
    state.process.kill('SIGTERM');
    // Windows에서는 SIGTERM 무시되므로 SIGKILL도 시도
    setTimeout(() => { try { state.process?.kill('SIGKILL'); } catch {} }, 1000);
  } catch {}
  broadcast('error', '⛔ 사용자가 크롤링을 중단했습니다.');
  // 이력 기록 (취소)
  _saveHistory('cancelled', 0, 0, 0, '사용자 중단');
  state.running = false;
  state.process = null;
  return Response.json({ ok: true });
}

// ── 이력 저장 헬퍼 ───────────────────────────────────────────────────
function _saveHistory(
  status: HistoryEntry['status'],
  rawNew: number,
  failureNew: number,
  totalFailures: number,
  errorMessage: string | null = null,
) {
  const config = readConfig();
  const channelUrl = state.channelUrl ?? '';
  const channelName = (config.channels as Array<{ name: string; url: string }>)
    ?.find((c) => c.url === channelUrl)?.name ?? channelUrl;
  const entry: HistoryEntry = {
    id: Date.now().toString(),
    startedAt: state.startedAt ?? new Date().toISOString(),
    finishedAt: new Date().toISOString(),
    channelName,
    channelUrl,
    status,
    durationSec: state.startedAt
      ? Math.round((Date.now() - new Date(state.startedAt).getTime()) / 1000)
      : 0,
    rawNew,
    failureNew,
    totalFailures,
    errorMessage,
  };
  try { appendHistory(entry); } catch {}
}

// ── POST: 크롤링 시작 + SSE 스트림 반환 ──────────────────────────────
export async function POST(req: Request) {
  if (state.running) {
    return Response.json({ error: '이미 크롤링이 진행 중입니다.' }, { status: 409 });
  }

  const { channelUrl, maxIterations, loadWait } = await req.json();
  const config = readConfig();

  // 상태 초기화
  state.running = true;
  state.startedAt = new Date().toISOString();
  state.channelUrl = channelUrl;
  state.logs = [];

  const sessionExists = fs.existsSync(path.join(PROJECT_ROOT, 'slack_auth.json'));
  const useHeadless = config.headless !== false && sessionExists;

  const scraperArgs = [
    path.join(PROJECT_ROOT, 'slack_scraper.py'),
    '--url', channelUrl,
    '--storage', path.join(PROJECT_ROOT, 'slack_auth.json'),
    '--output', path.join(PROJECT_ROOT, 'messages.json'),
    '--db', path.join(PROJECT_ROOT, 'slack_failures.db'),
    '--max-iterations', String(maxIterations ?? config.max_iterations),
    '--load-wait', String(loadWait ?? config.load_wait),
    useHeadless ? '--headless' : '--no-headless',
  ];

  broadcast('info', '🚀 슬랙 크롤링 시작...');
  broadcast('info', `🖥️ 브라우저 모드: ${useHeadless ? '헤드리스 (백그라운드)' : '헤드풀 (창 표시)'}`);

  const scraper = spawn(config.python_cmd, scraperArgs, {
    cwd: PROJECT_ROOT,
    env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
  });
  state.process = scraper;

  scraper.stdout.on('data', (data: Buffer) => {
    data.toString('utf-8').split('\n').filter(Boolean).forEach(line => broadcast('log', line));
  });
  scraper.stderr.on('data', (data: Buffer) => {
    data.toString('utf-8').split('\n').filter(Boolean).forEach(line => broadcast('warn', line));
  });
  scraper.on('error', (err) => {
    broadcast('error', `❌ 실행 오류: ${err.message}`);
    _saveHistory('error', 0, 0, 0, err.message);
    state.running = false;
    state.process = null;
  });

  scraper.on('close', (code: number) => {
    state.process = null;
    if (code !== 0) {
      const errMsg = `스크래퍼 오류 (종료 코드: ${code})`;
      broadcast('error', `❌ ${errMsg}`);
      _saveHistory('error', 0, 0, 0, errMsg);
      state.running = false;
      return;
    }

    broadcast('info', '\n📊 데이터 파싱 중 (extract_failures.py)...');

    const extractor = spawn(config.python_cmd, [
      path.join(PROJECT_ROOT, 'extract_failures.py'),
    ], {
      cwd: PROJECT_ROOT,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    });

    // extract_failures.py 출력에서 통계 파싱
    let rawNew = 0, failureNew = 0, totalFailures = 0;
    const extractLines: string[] = [];

    extractor.stdout.on('data', (data: Buffer) => {
      const lines = data.toString('utf-8').split('\n').filter(Boolean);
      lines.forEach(line => {
        extractLines.push(line);
        broadcast('extract', line);
        // "[raw 메시지]  신규: 45건 | 중복: 130건 | DB 누적: 220건"
        const rawMatch = line.match(/\[raw 메시지\].*신규:\s*(\d+)건.*DB 누적:\s*(\d+)건/);
        if (rawMatch) { rawNew = parseInt(rawMatch[1]); }
        // "[장애 데이터] 신규: 12건 | DB 누적: 175건"
        const failMatch = line.match(/\[장애 데이터\].*신규:\s*(\d+)건.*DB 누적:\s*(\d+)건/);
        if (failMatch) { failureNew = parseInt(failMatch[1]); totalFailures = parseInt(failMatch[2]); }
      });
    });
    extractor.stderr.on('data', (data: Buffer) => {
      data.toString('utf-8').split('\n').filter(Boolean).forEach(line => broadcast('warn', line));
    });
    extractor.on('error', (err) => {
      broadcast('error', `❌ 추출 오류: ${err.message}`);
      _saveHistory('error', 0, 0, 0, err.message);
      state.running = false;
    });
    extractor.on('close', (code2: number) => {
      if (code2 === 0) {
        try {
          const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
          cfg.last_updated = new Date().toISOString();
          fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf-8');
        } catch {}
        _saveHistory('success', rawNew, failureNew, totalFailures);
        broadcast('done', `✅ DB 저장 완료! 신규 ${failureNew}건 추가 (누적 ${totalFailures}건). 페이지를 새로고침하면 최신 데이터가 반영됩니다.`);
      } else {
        const errMsg = `추출 실패 (종료 코드: ${code2})`;
        _saveHistory('error', rawNew, failureNew, totalFailures, errMsg);
        broadcast('error', `❌ ${errMsg}`);
      }
      state.running = false;
    });
  });

  // ── SSE 스트림 (이 요청의 클라이언트에게 실시간 전달) ───────────────
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      // 기존 로그 먼저 전송 (재연결 시 복원)
      for (const entry of state.logs) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(entry)}\n\n`));
      }

      const sub = (line: string) => {
        try { controller.enqueue(encoder.encode(line)); } catch {}
      };
      subscribers.add(sub);

      // 클라이언트 연결 종료 시 구독 해제 (프로세스는 계속 실행)
      req.signal.addEventListener('abort', () => {
        subscribers.delete(sub);
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}
