"""Small BM25-style search over memo passages."""
import math
import re
from typing import Iterable

TOKEN_RE = re.compile(r"[\w'-]+", re.UNICODE)
STOP_WORDS = {
    "a", "an", "and", "are", "as", "at", "be", "but", "by", "for", "from", "how", "i", "in", "into",
    "is", "it", "me", "my", "of", "on", "or", "our", "please", "that", "the", "their", "this", "to",
    "use", "we", "what", "when", "where", "which", "who", "why", "with", "you", "your",
}
PASSAGE_CHARS = 1100
OVERLAP_CHARS = 180


def _tokens(text: str) -> list[str]:
    return [token.casefold() for token in TOKEN_RE.findall(text) if len(token) > 1 and token.casefold() not in STOP_WORDS]


def _passages(memos: Iterable[dict]) -> list[dict]:
    passages = []
    for memo in memos:
        content = str(memo.get("content", "")).strip()
        if not content:
            continue
        start = 0
        while start < len(content):
            end = min(start + PASSAGE_CHARS, len(content))
            if end < len(content):
                boundary = max(content.rfind("\n", start + PASSAGE_CHARS // 2, end), content.rfind(". ", start + PASSAGE_CHARS // 2, end))
                if boundary > start:
                    end = boundary + (2 if content[boundary:boundary + 2] == ". " else 1)
            passage = content[start:end].strip()
            if passage:
                passages.append({"memo": memo, "content": passage, "terms": _tokens(passage)})
            if end >= len(content):
                break
            start = max(start + 1, end - OVERLAP_CHARS)
    return passages


def search_memos(memos: Iterable[dict], query: str, limit: int = 3) -> list[dict]:
    """Return the most relevant memo passages, ranked by BM25 and exact phrase overlap."""
    query_terms = _tokens(query)
    if not query_terms:
        return []
    passages = _passages(memos)
    if not passages:
        return []

    document_count = len(passages)
    average_length = sum(len(item["terms"]) for item in passages) / document_count or 1
    document_frequency = {
        term: sum(1 for item in passages if term in set(item["terms"]))
        for term in set(query_terms)
    }
    query_phrase = " ".join(query_terms)
    scored = []
    for item in passages:
        terms = item["terms"]
        frequencies = {}
        for term in terms:
            frequencies[term] = frequencies.get(term, 0) + 1
        length = len(terms)
        score = 0.0
        for term in set(query_terms):
            frequency = frequencies.get(term, 0)
            if not frequency:
                continue
            idf = math.log(1 + (document_count - document_frequency[term] + 0.5) / (document_frequency[term] + 0.5))
            score += idf * (frequency * 2.2) / (frequency + 1.2 * (0.25 + 0.75 * length / average_length))
        normalized_passage = " ".join(terms)
        if query_phrase and query_phrase in normalized_passage:
            score += 1.5
        if score > 0:
            memo = item["memo"]
            scored.append((score, {
                "memo_id": str(memo.get("id", "")),
                "created": memo.get("created"),
                "content": item["content"],
                "score": round(score, 4),
            }))
    scored.sort(key=lambda result: result[0], reverse=True)
    return [result for _, result in scored[:limit]]
