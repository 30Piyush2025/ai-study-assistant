"""RAG indexing, hybrid dense + lexical vector retrieval, and grounded Q&A synthesis."""

import json
import math
import re
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import DocumentChunk, UploadedDocument, UserSetting
from app.services.ai_provider import AIProviderService
from app.services.supabase_service import supabase_service

settings = get_settings()
TOKEN_RE = re.compile(r"[a-zA-Z0-9_]+")
STOPWORDS = {
    "the", "a", "an", "is", "are", "was", "were", "be", "been", "being", "have", "has",
    "had", "do", "does", "did", "will", "would", "could", "should", "may", "might", "can",
    "to", "of", "in", "for", "on", "with", "at", "by", "from", "as", "into", "about",
    "that", "this", "these", "those", "it", "its", "and", "or", "but", "if", "not", "what",
    "which", "who", "whom", "when", "where", "why", "how", "explain", "tell", "me",
}


def _tokenize(text: str) -> List[str]:
    return [t for t in TOKEN_RE.findall((text or "").lower()) if len(t) > 1 and t not in STOPWORDS]


def _cosine_dense(a: List[float], b: List[float]) -> float:
    va = np.asarray(a, dtype=np.float32)
    vb = np.asarray(b, dtype=np.float32)
    denom = float(np.linalg.norm(va) * np.linalg.norm(vb))
    if denom <= 1e-8:
        return 0.0
    return float(np.dot(va, vb) / denom)


def index_document_chunks(
    db: Session,
    document: UploadedDocument,
    chunks: List[Dict[str, Any]],
    user_settings: Optional[UserSetting] = None,
) -> int:
    """Persist chunks to SQLite and compute embeddings (Gemini dense vectors when available + persistent JSON index)."""
    db.query(DocumentChunk).filter(DocumentChunk.document_id == document.id).delete()

    ai = AIProviderService(user_settings)
    texts = [c["content"] for c in chunks]
    embeddings = ai.embed_texts(texts) if texts else None

    stored_records = []
    chunk_rows: List[Tuple[DocumentChunk, Optional[List[float]]]] = []
    for idx, ch in enumerate(chunks):
        emb = embeddings[idx] if embeddings and idx < len(embeddings) else None
        row = DocumentChunk(
            user_id=document.user_id,
            document_id=document.id,
            chunk_index=ch["chunk_index"],
            content=ch["content"],
            page_number=ch.get("page_number"),
            timestamp_str=ch.get("timestamp_str"),
            topic_label=ch.get("topic_label", ""),
            embedding=emb,
        )
        db.add(row)
        chunk_rows.append((row, emb))
        stored_records.append({
            "chunk_index": ch["chunk_index"],
            "page_number": ch.get("page_number"),
            "timestamp_str": ch.get("timestamp_str"),
            "has_dense": emb is not None,
        })

    db.commit()

    # Batch sync pgvector embedding_vec column when running on Supabase PostgreSQL
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        updates = [
            {
                "vec": "[" + ",".join(f"{float(v):.7f}" for v in emb) + "]",
                "cid": row.id,
            }
            for row, emb in chunk_rows
            if emb
        ]
        if updates:
            try:
                db.execute(
                    text("UPDATE document_chunks SET embedding_vec = CAST(:vec AS vector) WHERE id = :cid"),
                    updates,
                )
                db.commit()
            except Exception:
                db.rollback()

    index_file = Path(settings.VECTOR_INDEX_DIR) / f"{document.user_id}_doc_{document.id}.json"
    index_file.write_text(json.dumps({"document_id": document.id, "user_id": str(document.user_id), "chunks": stored_records}), encoding="utf-8")
    return len(chunks)


def retrieve_relevant_chunks(
    db: Session,
    user_id: str,
    question: str,
    document_ids: Optional[List[int]] = None,
    top_k: int = 5,
    user_settings: Optional[UserSetting] = None,
) -> List[Dict[str, Any]]:
    """Retrieve top-k chunks scoped to user_id UUID via pgvector RPC or hybrid dense + TF-IDF cosine similarity."""
    q_dense: Optional[List[float]] = None
    ai = AIProviderService(user_settings)

    # Fast path: Supabase pgvector RPC pre-filtered by user_id UUID
    if supabase_service.enabled and ai.gemini_key:
        emb_res = ai.embed_texts([question])
        if emb_res:
            q_dense = emb_res[0]
            rpc_rows = supabase_service.match_document_chunks_rpc(
                query_embedding=q_dense,
                user_uuid=str(user_id),
                doc_ids=document_ids,
                match_count=top_k,
            )
            if rpc_rows:
                return [
                    {
                        "chunk_id": r["chunk_id"],
                        "document_id": r["document_id"],
                        "document_title": r["document_title"],
                        "source_type": r["source_type"],
                        "page_number": r.get("page_number"),
                        "timestamp_str": r.get("timestamp_str"),
                        "content": r["content"],
                        "score": round(float(r.get("similarity", 0.0)), 4),
                    }
                    for r in rpc_rows
                ]
    query = (
        db.query(DocumentChunk, UploadedDocument)
        .join(UploadedDocument, DocumentChunk.document_id == UploadedDocument.id)
        .filter(UploadedDocument.user_id == user_id)
    )
    if document_ids:
        query = query.filter(UploadedDocument.id.in_(document_ids))

    rows = query.all()
    if not rows:
        return []

    q_tokens = _tokenize(question)
    if not q_tokens:
        q_tokens = TOKEN_RE.findall(question.lower())

    # Compute IDF across candidate chunks
    N = len(rows)
    df_counts: Counter = Counter()
    doc_tokens_list: List[List[str]] = []
    for chunk, _doc in rows:
        toks = _tokenize(chunk.content)
        doc_tokens_list.append(toks)
        for unique_t in set(toks):
            df_counts[unique_t] += 1

    q_vec: Dict[str, float] = {}
    q_tf = Counter(q_tokens)
    for t, cnt in q_tf.items():
        idf = math.log((N + 1) / (df_counts.get(t, 0) + 1)) + 1.0
        q_vec[t] = cnt * idf

    # Optional dense embedding for question if chunks have embeddings
    has_any_dense = any(chunk.embedding for chunk, _ in rows)
    if has_any_dense and q_dense is None:
        res = ai.embed_texts([question])
        if res:
            q_dense = res[0]

    scored: List[Tuple[float, DocumentChunk, UploadedDocument]] = []
    q_norm = math.sqrt(sum(v * v for v in q_vec.values())) or 1e-8

    for (chunk, doc), toks in zip(rows, doc_tokens_list):
        tf = Counter(toks)
        dot = 0.0
        d_norm_sq = 0.0
        for t, cnt in tf.items():
            idf = math.log((N + 1) / (df_counts.get(t, 0) + 1)) + 1.0
            w = cnt * idf
            d_norm_sq += w * w
            if t in q_vec:
                dot += w * q_vec[t]
        d_norm = math.sqrt(d_norm_sq) or 1e-8
        lexical_score = dot / (q_norm * d_norm)

        # Phrase bonus for exact multi-word substring matches
        lower_content = chunk.content.lower()
        exact_hits = sum(1 for t in q_tokens if t in lower_content)
        overlap_ratio = exact_hits / max(len(set(q_tokens)), 1)

        dense_score = 0.0
        if q_dense and chunk.embedding:
            dense_score = max(0.0, _cosine_dense(q_dense, chunk.embedding))

        combined = (
            0.55 * dense_score + 0.30 * lexical_score + 0.15 * overlap_ratio
            if q_dense and chunk.embedding
            else 0.70 * lexical_score + 0.30 * overlap_ratio
        )
        scored.append((combined, chunk, doc))

    scored.sort(key=lambda item: item[0], reverse=True)
    results = []
    for score, chunk, doc in scored[:top_k]:
        results.append({
            "chunk_id": chunk.id,
            "document_id": doc.id,
            "document_title": doc.title,
            "source_type": doc.source_type,
            "page_number": chunk.page_number,
            "timestamp_str": chunk.timestamp_str,
            "content": chunk.content,
            "score": round(float(score), 4),
        })
    return results


def build_rag_prompt(
    question: str,
    retrieved: List[Dict[str, Any]],
    history: Optional[List[Dict[str, str]]] = None,
) -> Tuple[str, str]:
    system_instruction = (
        "You are an academic AI Study Assistant answering strictly from the student's uploaded study materials. "
        "Rules:\n"
        "1. Prefer and ground every fact in the provided context chunks.\n"
        "2. NEVER fabricate or extrapolate facts not supported by the context.\n"
        "3. If the context does not contain enough information to answer the question, explicitly state: "
        "'The uploaded material does not contain sufficient information to answer this question.'\n"
        "4. Cite source document titles and page numbers or timestamps inline, e.g. [Source: Title, Page 2]."
    )

    context_blocks = []
    for idx, item in enumerate(retrieved, start=1):
        loc = f"Page {item['page_number']}" if item.get("page_number") else ""
        if item.get("timestamp_str"):
            loc = f"Timestamp {item['timestamp_str']}"
        header = f"[{idx}] Document: {item['document_title']} ({loc or 'Section'})"
        context_blocks.append(f"{header}\n{item['content']}")

    history_text = ""
    if history:
        turns = [f"{h['role'].upper()}: {h['message']}" for h in history[-6:]]
        history_text = "Recent conversation:\n" + "\n".join(turns) + "\n\n"

    prompt = (
        f"{history_text}"
        f"Uploaded Context:\n{chr(10).join(context_blocks)}\n\n"
        f"Student Question: {question}\n\n"
        "Answer clearly, concisely, and accurately with citations:"
    )
    return system_instruction, prompt


def generate_grounded_answer(
    question: str,
    retrieved: List[Dict[str, Any]],
    history: Optional[List[Dict[str, str]]] = None,
    user_settings: Optional[UserSetting] = None,
) -> Dict[str, Any]:
    """Generate a grounded RAG answer or explicitly state insufficient information."""
    if not retrieved or retrieved[0]["score"] < 0.08:
        return {
            "answer": (
                "The uploaded material does not contain sufficient information to answer this question. "
                "Please upload relevant notes, PDFs, or lecture transcripts, or rephrase using terms from your materials."
            ),
            "grounded": False,
            "provider": "rag_guard",
            "sources": [],
        }

    system_instruction, prompt = build_rag_prompt(question, retrieved, history)
    ai = AIProviderService(user_settings)
    llm_answer, provider, err = ai.generate_text(prompt, system_instruction=system_instruction, temperature=0.2)

    relevant_sources = [r for r in retrieved if r["score"] >= 0.08][:4]
    if llm_answer:
        return {
            "answer": llm_answer,
            "grounded": True,
            "provider": provider,
            "provider_note": err,
            "sources": relevant_sources,
        }

    # Extractive fallback when no API key is configured: synthesize directly from matching sentences
    q_tokens = set(_tokenize(question))
    evidence_lines = []
    for src in relevant_sources[:3]:
        sentences = re.split(r"(?<=[.!?])\s+", src["content"])
        best = sorted(
            sentences,
            key=lambda s: len(q_tokens.intersection(_tokenize(s))),
            reverse=True,
        )[:2]
        snippet = " ".join(best).strip() or src["content"][:280]
        loc = f"Timestamp {src['timestamp_str']}" if src.get("timestamp_str") else f"Page {src.get('page_number') or 1}"
        evidence_lines.append(f"- {snippet} *(Source: {src['document_title']}, {loc})*")

    fallback_answer = (
        "Based on your uploaded study materials:\n\n"
        + "\n".join(evidence_lines)
        + "\n\n*(Local extractive RAG mode active — configure a Gemini or Groq API key in Settings for full generative synthesis.)*"
    )
    return {
        "answer": fallback_answer,
        "grounded": True,
        "provider": "local_extractive_rag",
        "provider_note": err,
        "sources": relevant_sources,
    }
