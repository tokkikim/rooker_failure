import json
import collections
from datetime import datetime

def analyze_firebase_logs(input_file="firebase_test.json", output_file="firebase_analysis_report.md"):
    try:
        with open(input_file, "r", encoding="utf-8") as f:
            logs = json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        print(f"❌ {input_file} 파일을 찾을 수 없거나 형식이 잘못되었습니다.")
        return

    if not logs:
        print("ℹ️ 분석할 로그 데이터가 없습니다.")
        return

    # 1. 등급(Severity)별 카운트
    severity_counts = collections.Counter(log.get("severity", "DEFAULT") for log in logs)
    
    # 2. 리소스 타입(Resource Type)별 분포
    resource_counts = collections.Counter(log.get("resource", {}).get("type", "unknown") for log in logs)
    
    # 3. 에러(ERROR/CRITICAL) 로그 수집
    error_logs = [log for log in logs if log.get("severity") in ["ERROR", "CRITICAL", "ALERT", "EMERGENCY"]]
    
    # 📝 리포트 생성 (Markdown 형식)
    with open(output_file, "w", encoding="utf-8") as f:
        f.write("# 🔥 Firebase 로그 분석 리포트\n\n")
        f.write(f"- **분석 일시**: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}\n")
        f.write(f"- **총 로그 수**: {len(logs)}건\n\n")

        f.write("## 📊 로그 등급 분포\n")
        for level, count in severity_counts.most_common():
            emoji = "🚨" if level in ["ERROR", "CRITICAL"] else "⚠️" if level == "WARNING" else "ℹ️"
            f.write(f"- {emoji} **{level}**: {count}건\n")

        f.write("\n## 🏗️ 리소스 타입별 분포\n")
        for res, count in resource_counts.most_common():
            f.write(f"- `{res}`: {count}건\n")

        f.write("\n## 🚨 주요 에러 로그 (최신 5건)\n")
        if not error_logs:
            f.write("- ✅ 발견된 에러가 없습니다.\n")
        else:
            for log in error_logs[:5]:
                ts = log.get("timestamp", "시간미상")
                payload = log.get("textPayload") or log.get("jsonPayload", {}).get("message") or "상세내용 없음"
                f.write(f"---\n")
                f.write(f"- **시간**: `{ts}`\n")
                f.write(f"- **내용**: {payload[:300]}{'...' if len(str(payload)) > 300 else ''}\n")

    print(f"✅ 분석 완료! '{output_file}' 파일을 확인해 보세요.")

if __name__ == "__main__":
    analyze_firebase_logs()
