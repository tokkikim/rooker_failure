import asyncio
import json
import os
import argparse
import hashlib
from datetime import datetime, timezone
from playwright.async_api import async_playwright
from extract_failures import load_known_hashes


JS_GET_SCROLL_HEIGHT = """
    () => {
        const candidates = [
            '.c-virtual_list__scroll_container',
            '.c-scrollbar__child',
            '.p-message_pane',
            '[data-qa="message_pane"]',
            '.p-workspace__primary_view_body',
        ];
        for (const sel of candidates) {
            const el = document.querySelector(sel);
            if (el && el.scrollHeight > el.clientHeight + 50) {
                return el.scrollHeight;
            }
        }
        let best = 0;
        for (const el of document.querySelectorAll('*')) {
            const s = window.getComputedStyle(el);
            if ((s.overflowY === 'auto' || s.overflowY === 'scroll') &&
                el.scrollHeight > el.clientHeight + 100 &&
                el.scrollHeight > best) {
                best = el.scrollHeight;
            }
        }
        return best;
    }
"""

# 메시지 요소 → 스크롤 컨테이너를 직접 찾아 WheelEvent 주입
JS_SCROLL_UP = """
    () => {
        // 1) 알려진 선택자로 컨테이너 탐색
        const known = [
            '.c-virtual_list__scroll_container',
            '.c-scrollbar__child',
            '[data-qa="message_pane"]',
            '.p-message_pane',
        ];
        let container = null;
        for (const sel of known) {
            const el = document.querySelector(sel);
            if (el && el.scrollHeight > el.clientHeight + 100) {
                container = el;
                break;
            }
        }

        // 2) 메시지 요소에서 DOM 트리를 올라가며 스크롤 컨테이너 탐색
        if (!container) {
            const msg = document.querySelector(
                '.c-message_kit__message, [data-qa="message_container"]'
            );
            let el = msg ? msg.parentElement : null;
            while (el && el !== document.body) {
                const s = window.getComputedStyle(el);
                if ((s.overflowY === 'auto' || s.overflowY === 'scroll') &&
                    el.scrollHeight > el.clientHeight + 100) {
                    container = el;
                    break;
                }
                el = el.parentElement;
            }
        }

        if (!container) return { ok: false, reason: 'no_container' };

        const before = container.scrollTop;

        // 3) WheelEvent를 컨테이너에 직접 주입 (여러 번)
        for (let i = 0; i < 10; i++) {
            container.dispatchEvent(new WheelEvent('wheel', {
                deltaY: -2000,
                deltaMode: 0,
                bubbles: true,
                cancelable: true,
                composed: true,
            }));
        }

        // 4) scrollTop 도 직접 당김 (일부 버전 대응)
        container.scrollTop = Math.max(0, container.scrollTop - 8000);

        return {
            ok: true,
            before,
            after: container.scrollTop,
            scrollHeight: container.scrollHeight,
            tag: container.tagName,
            cls: container.className.slice(0, 60),
        };
    }
"""


async def scrape_slack(
    channel_url,
    storage_path="slack_auth.json",
    output_path="messages.json",
    db_path="slack_failures.db",
    max_iterations=300,
    load_wait=2.5,
    headless=None,  # None = 자동 결정
):
    session_exists = os.path.exists(storage_path)

    # 세션 없으면 반드시 헤드풀, 있으면 인자 우선 → 기본 헤드리스
    use_headless = headless if headless is not None else session_exists

    async with async_playwright() as p:
        launch_args = dict(
            headless=use_headless,
            args=[
                "--disable-blink-features=AutomationControlled",
                "--disable-infobars",
                "--no-sandbox",
            ],
        )

        # 시스템 Chrome 우선 → 없으면 Edge → 없으면 번들 Chromium
        browser = None
        for channel in ("chrome", "msedge", None):
            try:
                if channel:
                    browser = await p.chromium.launch(channel=channel, **launch_args)
                    print(f"브라우저: 시스템 {channel}")
                else:
                    browser = await p.chromium.launch(**launch_args)
                    print("브라우저: Playwright 번들 Chromium (구버전 경고 가능)")
                break
            except Exception:
                continue

        if browser is None:
            print("❌ 사용 가능한 브라우저를 찾을 수 없습니다.")
            return
        print(f"브라우저 모드: {'헤드리스' if use_headless else '헤드풀'}")

        COMMON_CONTEXT = dict(
            user_agent=(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/131.0.0.0 Safari/537.36"
            ),
            viewport={"width": 1280, "height": 800},
            locale="ko-KR",
            extra_http_headers={"Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8"},
        )

        # ── 세션 로드 / 로그인 ────────────────────────────────────────────
        if session_exists:
            context = await browser.new_context(
                storage_state=storage_path,
                **COMMON_CONTEXT,
            )
            print(f"저장된 세션 로드: {storage_path}")
        else:
            context = await browser.new_context(**COMMON_CONTEXT)
            print("세션 없음. Slack 로그인 창을 열겠습니다...")
            page = await context.new_page()
            await page.goto("https://app.slack.com/client/")
            print("브라우저에서 Slack에 로그인해 주세요.")
            try:
                await page.wait_for_selector(".p-client_container", timeout=300000)
                await context.storage_state(path=storage_path)
                print(f"세션 저장 완료: {storage_path}")
            except Exception as e:
                print(f"로그인 실패: {e}")
                await browser.close()
                return

        # ── 채널 진입 ─────────────────────────────────────────────────────
        page = await context.new_page()

        # 자동화 감지 우회
        await page.add_init_script("""
            Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
            Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3] });
            window.chrome = { runtime: {} };
        """)

        print(f"채널 접속 중: {channel_url}")
        await page.goto(channel_url, wait_until="domcontentloaded")

        print("메시지 로딩 대기 중...")
        try:
            await page.wait_for_selector(
                ".c-message_kit__message, [data-qa='message_container']",
                timeout=60000,
            )
            await asyncio.sleep(3)  # 초기 렌더링 안정화
        except Exception as e:
            # 현재 URL 확인 — 로그인 페이지로 리디렉션됐는지 체크
            current_url = page.url
            page_text = await page.inner_text("body") if await page.query_selector("body") else ""
            if "지원되지 않습니다" in page_text or "unsupported" in page_text.lower():
                print("❌ Slack이 브라우저를 차단했습니다. --no-headless 옵션으로 재시도하세요.")
            elif "sign" in current_url.lower() or "signin" in current_url.lower():
                print("❌ 세션 만료. slack_auth.json 삭제 후 재실행하세요.")
                print(f"   현재 URL: {current_url}")
            else:
                print(f"메시지 로드 실패: {e}")
                print(f"   현재 URL: {current_url}")
            await browser.close()
            return

        # ── 뷰포트 중앙 (메시지 영역) 에 마우스 위치 ──────────────────────
        viewport = page.viewport_size or {"width": 1280, "height": 800}
        cx = viewport["width"] // 2
        cy = viewport["height"] // 2
        await page.mouse.move(cx, cy)

        # 메시지 영역 클릭으로 포커스 확보
        await page.mouse.click(cx, cy)
        await asyncio.sleep(0.5)

        # ── DB에서 이미 수집된 메시지 해시 로드 ─────────────────────────
        known_hashes = load_known_hashes(db_path)
        print(f"DB에 기존 메시지 {len(known_hashes)}건 확인됨 — 중복 시 조기 종료 활성화\n")

        # ── 메시지 수집 함수 ─────────────────────────────────────────────
        all_messages: dict[str, dict] = {}

        def make_hash(sender: str, timestamp: str, content: str) -> str:
            """해시 계산 단일 기준 (extract_failures.py와 동일해야 함)"""
            return hashlib.md5(f"{sender}|{timestamp}|{content}".encode("utf-8")).hexdigest()

        async def get_timestamp_for_msg(msg) -> str:
            """메시지의 정확한 날짜+시간을 추출. 3단계 시도."""
            # 1) data-ts 속성 (가장 정확) — 여러 선택자 시도
            for sel in ["a[data-ts]", "[data-ts]", "a.c-timestamp"]:
                el = await msg.query_selector(sel)
                if el:
                    data_ts = await el.get_attribute("data-ts")
                    if data_ts:
                        try:
                            dt = datetime.fromtimestamp(float(data_ts), tz=timezone.utc).astimezone()
                            return dt.strftime("%Y-%m-%d %H:%M:%S")
                        except Exception:
                            pass

            # 2) aria-label (예: "March 23rd, 2026 at 10:03 AM")
            time_elem = await msg.query_selector(
                ".c-timestamp__label, [data-qa='message_timestamp']"
            )
            if time_elem:
                aria = await time_elem.get_attribute("aria-label") or ""
                inner = await time_elem.inner_text() or ""
                return aria or inner

            return ""

        async def collect_visible_messages() -> tuple[int, int, int]:
            """수집 + DB 비교를 한 번의 DOM 읽기로 처리.
            반환: (신규 추가 수, DB에 이미 있는 수, 유효 메시지 총 수)
            """
            # 날짜 구분선에서 현재 날짜 추적 (data-ts 폴백용)
            dividers = await page.query_selector_all(
                ".c-message_list__day_divider, [data-qa='day-divider']"
            )
            last_date = ""
            divider_texts = []
            for d in dividers:
                txt = (await d.inner_text()).strip()
                # "March 23rd" / "2026년 3월 23일" / "Yesterday" 등
                divider_texts.append(txt)

            elements = await page.query_selector_all(
                ".c-message_kit__message, [data-qa='message_container']"
            )
            new_count = 0
            known_count = 0
            visible_total = 0
            for msg in elements:
                try:
                    sender_elem = await msg.query_selector(
                        ".c-message__sender_button, [data-qa='message_sender_name']"
                    )
                    sender = await sender_elem.inner_text() if sender_elem else "Unknown"

                    timestamp = await get_timestamp_for_msg(msg)

                    content_elem = await msg.query_selector(
                        ".p-rich_text_section, [data-qa='message_text']"
                    )
                    content = (await content_elem.inner_text() if content_elem else "").strip()

                    if not content:
                        continue

                    visible_total += 1
                    key = make_hash(sender, timestamp, content)

                    if key in known_hashes:
                        known_count += 1

                    if key not in all_messages:
                        all_messages[key] = {
                            "sender": sender,
                            "timestamp": timestamp,
                            "content": content,
                        }
                        new_count += 1
                except Exception:
                    continue
            return new_count, known_count, visible_total

        # ── 초기 수집 ────────────────────────────────────────────────────
        initial, _, _ = await collect_visible_messages()
        # 타임스탬프 형식 샘플 출력 (디버깅용)
        sample_ts = [v["timestamp"] for v in list(all_messages.values())[:3]]
        print(f"초기 메시지 수집: {initial}개 | 타임스탬프 샘플: {sample_ts}\n")

        # ── 핵심 루프 ────────────────────────────────────────────────────
        print(f"스크롤로 과거 메시지 수집 시작 (최대 {max_iterations}회)...")

        no_new_streak = 0
        already_known_streak = 0
        prev_height = await page.evaluate(JS_GET_SCROLL_HEIGHT)

        for i in range(max_iterations):
            # 1) JS로 스크롤 컨테이너 직접 탐색 + WheelEvent 주입
            scroll_result = await page.evaluate(JS_SCROLL_UP)

            if i == 0:
                # 첫 번째 반복에서 컨테이너 정보 출력 (디버깅)
                if scroll_result.get("ok"):
                    print(f"  스크롤 컨테이너: {scroll_result.get('cls', '')[:50]}")
                else:
                    print(f"  ⚠️ 스크롤 컨테이너 미발견: {scroll_result.get('reason')} — 마우스 휠 폴백")

            # 2) JS 실패 시 마우스 휠 폴백
            if not scroll_result.get("ok"):
                for _ in range(8):
                    await page.mouse.wheel(0, -3000)
                    await asyncio.sleep(0.1)

            # 3) Slack 비동기 로딩 대기
            await asyncio.sleep(load_wait)

            try:
                await page.wait_for_selector(
                    "[data-qa='loading_more'], .c-message_list__day_divider--loading",
                    state="hidden",
                    timeout=5000,
                )
            except Exception:
                pass

            # 3) 수집 + DB 비교 (단일 DOM 읽기)
            new_count, known_count, visible_total = await collect_visible_messages()
            cur_height = await page.evaluate(JS_GET_SCROLL_HEIGHT)

            known_pct = (known_count / visible_total * 100) if visible_total > 0 else 0

            print(
                f"[{i+1:>3}/{max_iterations}] "
                f"scrollHeight: {prev_height:>6} → {cur_height:>6} | "
                f"신규: {new_count:>3}개 | 누적: {len(all_messages):>4}개 | "
                f"DB중복: {known_count}/{visible_total} ({known_pct:.0f}%)"
            )

            # ── 종료 판단 1: DB에 이미 있는 메시지가 화면 대부분 → 조기 종료 ──
            if visible_total > 0 and known_pct >= 80:
                already_known_streak += 1
                if already_known_streak >= 3:
                    print(f"✅ DB에 이미 있는 메시지 {known_pct:.0f}% — 3회 연속 감지, 조기 종료")
                    break
            else:
                already_known_streak = 0

            # ── 종료 판단 2: 스크롤해도 새 메시지 없음 → 최상단 도달 ──────
            height_grew = cur_height > prev_height
            if new_count == 0 and not height_grew:
                no_new_streak += 1
                if no_new_streak >= 3:
                    print("✅ 3회 연속 변화 없음 — 채널 최상단 도달")
                    break
            else:
                no_new_streak = 0

            prev_height = cur_height

        else:
            print(f"⚠️  최대 반복({max_iterations}회) 도달. --max-iterations 값을 늘려보세요.")

        # ── JSON 저장 ─────────────────────────────────────────────────────
        scraped_data = list(all_messages.values())
        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(scraped_data, f, ensure_ascii=False, indent=2)

        print(f"\n총 {len(scraped_data)}개 메시지 → {output_path} 저장 완료")
        await browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Slack 메시지 스크래퍼")
    parser.add_argument("--url", required=True, help="Slack 채널 URL")
    parser.add_argument("--storage", default="slack_auth.json", help="인증 세션 파일 경로")
    parser.add_argument("--output", default="messages.json", help="출력 JSON 파일 경로")
    parser.add_argument("--db", default="slack_failures.db", help="DB 파일 경로 (기본: slack_failures.db)")
    parser.add_argument("--max-iterations", type=int, default=100, help="최대 반복 횟수 (기본: 100)")
    parser.add_argument("--load-wait", type=float, default=2.5, help="로딩 대기 시간 초 (기본: 2.5)")
    parser.add_argument("--headless", action="store_true", default=None, help="헤드리스 모드 강제 활성화")
    parser.add_argument("--no-headless", dest="headless", action="store_false", help="헤드풀 모드 강제 활성화")

    args = parser.parse_args()
    asyncio.run(scrape_slack(
        args.url, args.storage, args.output,
        args.db, args.max_iterations, args.load_wait,
        headless=args.headless,
    ))
