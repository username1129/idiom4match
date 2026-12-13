#!/usr/bin/env python3
"""Build the browser data for the 成语消消乐 game.

Sources:
  * idiom.json                     — words, pinyin, explanations and stories,
                                     originally from mapull/chinese-dictionary
  * data/thuocl_chengyu.txt        — THUOCL idiom document frequencies
  * data/thucnews_frequency.json   — THUCNews four-character type frequencies

Outputs:
  * data.js                        — compact index (word, pinyin, weight) for all
                                     four-character idioms
  * details/detail-XXX.js          — lazily loaded detail chunks

The weight is never zero: idioms present in either frequency source get a
corpus-derived weight, while the long tail keeps a minimum weight of 1 so all
45,776 idioms have a non-zero chance of appearing.

Run from the project root:
    python scripts/build_data.py
"""

from __future__ import annotations

import json
import math
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "idiom.json"
THUOCL = ROOT / "data" / "thuocl_chengyu.txt"
THUCNEWS = ROOT / "data" / "thucnews_frequency.json"
TARGET = ROOT / "data.js"
DETAILS_DIR = ROOT / "details"

CHAR_RE = re.compile(r"^[\u4e00-\u9fff]{4}$")
DETAIL_CHUNK_SIZE = 1000
MAX_WEIGHT = 3_000
WEIGHT_EXPONENT = 10
MIN_WEIGHT = 1


def load_thuocl():
    values = {}
    for line in THUOCL.read_text(encoding="utf-8").splitlines():
        if "\t" not in line:
            continue
        word, count = line.split("\t")[:2]
        word = word.strip()
        try:
            values[word] = max(values.get(word, 0.0), float(count.strip()))
        except ValueError:
            continue
    return values


def load_thucnews():
    data = json.loads(THUCNEWS.read_text(encoding="utf-8"))
    return {str(word): float(count) for word, count in data.items() if count}


def build_frequency_scores(thuocl, thucnews):
    """Return a normalised 0–1 corpus score for idioms in either source."""
    max_thuocl = max(thuocl.values(), default=1)
    max_thucnews = max(thucnews.values(), default=1)
    log_thuocl = math.log1p(max_thuocl)
    log_thucnews = math.log1p(max_thucnews)
    scores = {}

    for word in set(thuocl) | set(thucnews):
        candidates = []
        if word in thuocl:
            candidates.append(math.log1p(thuocl[word]) / log_thuocl)
        if word in thucnews:
            candidates.append(math.log1p(thucnews[word]) / log_thucnews)
        if candidates:
            scores[word] = max(candidates)
    return scores


def weight_for(word, scores):
    if word in scores:
        # The steep curve keeps a broad mid-tier of familiar idioms while
        # letting the most common ones lead the distribution.
        return MIN_WEIGHT + round((MAX_WEIGHT - MIN_WEIGHT) * scores[word] ** WEIGHT_EXPONENT)
    return MIN_WEIGHT


def block(value):
    if not value:
        return None
    if isinstance(value, str):
        text = value.strip()
        return [text, ""] if text else None
    if isinstance(value, dict):
        text = str(value.get("text") or "").strip()
        book = str(value.get("book") or "").strip()
        if not text and not book:
            return None
        return [text, book]
    return None


def string_list(value, limit=8):
    if isinstance(value, str):
        value = [value]
    if not isinstance(value, list):
        return []
    out = []
    for item in value:
        item = str(item).strip()
        if item and item not in out:
            out.append(item)
    return out[:limit]


def detail_for(entry):
    """Compact detail object: short keys keep the lazy-loaded chunks small."""
    detail = {"e": str(entry.get("explanation") or "释义暂缺。").strip()}

    abbr = str(entry.get("abbr") or "").strip()
    if abbr:
        detail["a"] = abbr

    for key, target in (("source", "s"), ("quote", "q"), ("example", "x")):
        value = block(entry.get(key))
        if value:
            detail[target] = value

    story = string_list(entry.get("story"), 12)
    if story:
        detail["t"] = story

    for key, target in (("similar", "m"), ("opposite", "o")):
        values = string_list(entry.get(key))
        if values:
            detail[target] = values

    for key, target in (("usage", "u"), ("notice", "n")):
        value = str(entry.get(key) or "").strip()
        if value:
            detail[target] = value

    spelling = entry.get("spelling")
    if isinstance(spelling, dict):
        spelling = [
            str(spelling.get("right") or "").strip(),
            str(spelling.get("wrong") or "").strip(),
            str(spelling.get("text") or "").strip(),
        ]
        if any(spelling):
            detail["p"] = spelling

    return detail


def main():
    raw = json.loads(SOURCE.read_text(encoding="utf-8"))
    thuocl = load_thuocl()
    thucnews = load_thucnews()
    scores = build_frequency_scores(thuocl, thucnews)

    entries = []
    seen = set()
    for entry in raw:
        word = str(entry.get("word") or "").strip()
        if not CHAR_RE.fullmatch(word) or word in seen:
            continue
        seen.add(word)
        pinyin = str(entry.get("pinyin") or "").strip()
        entries.append(
            {
                "word": word,
                "pinyin": pinyin or "拼音暂缺",
                "weight": weight_for(word, scores),
                "detail": detail_for(entry),
            }
        )

    if len(entries) != 45_776:
        print(f"Warning: expected 45,776 four-character idioms, got {len(entries)}")

    words = [entry["word"] for entry in entries]
    pinyin = [entry["pinyin"] for entry in entries]
    weights = [entry["weight"] for entry in entries]
    known = sum(1 for word in words if word in scores)
    max_weight = max(weights)
    min_weight = min(weights)
    mean_weight = sum(weights) / len(weights)

    payload = {
        "version": 2,
        "count": len(entries),
        "chunkSize": DETAIL_CHUNK_SIZE,
        "minWeight": min_weight,
        "maxWeight": max_weight,
        "knownInCorpus": known,
        "words": words,
        "pinyin": pinyin,
        "weights": weights,
    }

    TARGET.write_text(
        "/* Generated by scripts/build_data.py from idiom.json and the\n"
        "   frequency sources in data/. Do not edit by hand. */\n"
        + "window.IDIOM_DB="
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        + ";\n",
        encoding="utf-8",
    )

    if DETAILS_DIR.exists():
        shutil.rmtree(DETAILS_DIR)
    DETAILS_DIR.mkdir(parents=True, exist_ok=True)

    details = [entry["detail"] for entry in entries]
    chunk_count = math.ceil(len(details) / DETAIL_CHUNK_SIZE)
    for chunk_index in range(chunk_count):
        start = chunk_index * DETAIL_CHUNK_SIZE
        chunk = details[start:start + DETAIL_CHUNK_SIZE]
        body = json.dumps(chunk, ensure_ascii=False, separators=(",", ":"))
        text = (
            "window.IDIOM_DETAIL_CHUNKS=window.IDIOM_DETAIL_CHUNKS||{};"
            f"window.IDIOM_DETAIL_CHUNKS[{chunk_index}]={body};\n"
        )
        (DETAILS_DIR / f"detail-{chunk_index:03d}.js").write_text(text, encoding="utf-8")

    total_detail_bytes = sum(
        path.stat().st_size for path in DETAILS_DIR.glob("detail-*.js")
    )
    print(f"Wrote {TARGET.name}: {TARGET.stat().st_size / 1024 / 1024:.2f} MiB")
    print(f"Wrote {chunk_count} detail chunks: {total_detail_bytes / 1024 / 1024:.2f} MiB")
    print(f"Idioms: {len(entries):,} | in corpus: {known:,} ({known / len(entries) * 100:.1f}%)")
    print(f"Weights: min {min_weight}, mean {mean_weight:.1f}, max {max_weight}")
    print(f"Frequency sources: THUOCL {len(thuocl):,}; THUCNews {len(thucnews):,}; union {len(scores):,}")


if __name__ == "__main__":
    main()
