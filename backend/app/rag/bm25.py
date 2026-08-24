from __future__ import annotations

import math
import re
from dataclasses import dataclass

TOKEN_RE = re.compile(r"[A-Za-z_][A-Za-z0-9_]*|\d+")

STOPWORDS = {
    "the", "a", "an", "and", "or", "but", "if", "then", "else", "when", "at", "by",
    "for", "with", "about", "into", "to", "from", "in", "on", "of", "is", "are",
    "was", "were", "be", "been", "being", "it", "its", "this", "that", "these",
    "those", "as", "not", "no", "do", "does", "did", "can", "could", "will",
    "would", "should", "shall", "may", "might", "must", "have", "has", "had",
}


def _split_identifier(tok: str) -> list[str]:
    parts = re.split(r"[_\-\s]+", tok)
    out: list[str] = []
    for p in parts:
        if not p:
            continue
        subs = re.findall(r"[A-Z]+(?![a-z])|[A-Z][a-z0-9]*|[a-z0-9]+", p)
        if subs:
            out.extend(subs)
        else:
            out.append(p)
    return out


def tokenize(text: str) -> list[str]:
    raw = TOKEN_RE.findall(text)
    tokens: list[str] = []
    for tok in raw:
        low = tok.lower()
        if low in STOPWORDS:
            continue
        subs = _split_identifier(tok)
        for s in subs:
            sl = s.lower()
            if len(sl) > 1 and sl not in STOPWORDS:
                tokens.append(sl)
        tokens.append(low)
    return tokens


@dataclass
class BM25Index:
    doc_ids: list[str]
    docs_tokens: list[list[str]]
    doc_lens: list[int]
    df: dict[str, int]
    idf: dict[str, float]
    avgdl: float
    k1: float = 1.5
    b: float = 0.75

    @classmethod
    def build(cls, ids: list[str], texts: list[str]) -> "BM25Index":
        docs = [tokenize(t) for t in texts]
        df: dict[str, int] = {}
        for d in docs:
            for term in set(d):
                df[term] = df.get(term, 0) + 1
        n = len(docs)
        avgdl = (sum(len(d) for d in docs) / n) if n else 0.0
        k1, b = 1.5, 0.75
        idf = {
            term: math.log(1 + (n - freq + 0.5) / (freq + 0.5))
            for term, freq in df.items()
        }
        return cls(ids, docs, [len(d) for d in docs], df, idf, avgdl, k1, b)

    def search(self, query: str, k: int = 10) -> list[tuple[str, float]]:
        q = tokenize(query)
        if not q or not self.doc_ids:
            return []
        scores = [0.0] * len(self.doc_ids)
        tf_maps: list[dict[str, int]] = []
        for d in self.docs_tokens:
            tf: dict[str, int] = {}
            for t in d:
                tf[t] = tf.get(t, 0) + 1
            tf_maps.append(tf)
        for term in q:
            idf = self.idf.get(term)
            if idf is None:
                continue
            for i, tf in enumerate(tf_maps):
                f = tf.get(term, 0)
                if not f:
                    continue
                denom = f + self.k1 * (1 - self.b + self.b * self.doc_lens[i] / max(self.avgdl, 1e-6))
                scores[i] += idf * (f * (self.k1 + 1)) / denom
        ranked = sorted(zip(self.doc_ids, scores), key=lambda x: x[1], reverse=True)
        return [(i, s) for i, s in ranked[:k] if s > 0]

    def to_state(self) -> dict:
        return {"doc_ids": self.doc_ids, "docs": self.docs_tokens}

    @classmethod
    def from_state(cls, state: dict) -> "BM25Index":
        idx = cls.build(state["doc_ids"], [" ".join(t) for t in state["docs"]])
        idx.docs_tokens = state["docs"]
        idx.doc_lens = [len(d) for d in state["docs"]]
        n = len(state["docs"])
        idx.avgdl = (sum(idx.doc_lens) / n) if n else 0.0
        return idx
