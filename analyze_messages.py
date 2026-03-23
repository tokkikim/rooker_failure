import json
import collections
import re

def analyze_messages(file_path="messages.json"):
    try:
        with open(file_path, "r", encoding="utf-8") as f:
            messages = json.load(f)
    except FileNotFoundError:
        print(f"Error: {file_path} not found. Please run the scraper first.")
        return

    if not messages:
        print("No messages found to analyze.")
        return

    print(f"--- Analysis Summary for {len(messages)} messages ---")
    
    # 1. Message Count per Sender
    sender_counts = collections.Counter(m.get("sender") for m in messages)
    print("\n[Messages per Sender]")
    for sender, count in sender_counts.most_common():
        print(f"{sender}: {count}")

    # 2. Keyword Analysis (Unigrams)
    all_text = " ".join(m.get("content", "") for m in messages).lower()
    # Remove special characters and split into words
    words = re.findall(r"\w+", all_text)
    
    # Define some common stop words to ignore
    stop_words = {"the", "a", "an", "is", "are", "of", "to", "and", "in", "that", "this", "it", "with", "as", "for", "on", "was", "for", "at", "by", "if", "or", "from", "be"}
    
    filtered_words = [w for w in words if w not in stop_words and len(w) > 1]
    word_counts = collections.Counter(filtered_words)
    
    print("\n[Top 10 Keywords]")
    for word, count in word_counts.most_common(10):
        print(f"{word}: {count}")

    # 3. Message Length Statistics
    lengths = [len(m.get("content", "")) for m in messages]
    avg_length = sum(lengths) / len(lengths)
    print(f"\n[Message Length Statistics]")
    print(f"Average character count: {avg_length:.2f}")
    print(f"Longest message: {max(lengths)}")

if __name__ == "__main__":
    analyze_messages()
