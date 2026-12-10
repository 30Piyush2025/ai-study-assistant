"""Document extraction, scanned-PDF OCR detection, cleaning, and LangChain chunking."""

import io
import logging
import re
from typing import Any, Dict, List, Tuple

import pymupdf as fitz  # PyMuPDF
from PIL import Image
from pypdf import PdfReader
import pytesseract
from langchain_text_splitters import RecursiveCharacterTextSplitter

logger = logging.getLogger(__name__)


def clean_extracted_text(raw_text: str) -> str:
    """Normalize whitespace and remove noisy artifacts while preserving formulas and headings."""
    text = (raw_text or "").replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def extract_pdf_with_ocr(
    pdf_bytes: bytes,
    max_ocr_pages: int = 25,
    ocr_dpi: int = 180,
) -> Dict[str, Any]:
    """
    Extract text from PDF bytes using PyMuPDF (with PyPDF fallback).
    Automatically detects image-based/scanned pages and runs Tesseract OCR.
    Preserves page references for every page.
    """
    pages_data: List[Dict[str, Any]] = []
    ocr_pages: List[int] = []

    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        page_count = len(doc)
        for idx in range(page_count):
            page = doc.load_page(idx)
            page_num = idx + 1
            text = clean_extracted_text(page.get_text("text") or "")

            # Detect image-based / scanned page (very little selectable text + images or non-blank rendering)
            images = page.get_images(full=True)
            needs_ocr = len(text) < 45 and (len(images) > 0 or len(text) == 0)
            used_ocr_here = False

            if needs_ocr and len(ocr_pages) < max_ocr_pages:
                try:
                    pix = page.get_pixmap(dpi=ocr_dpi)
                    img = Image.open(io.BytesIO(pix.tobytes("png")))
                    ocr_text = clean_extracted_text(pytesseract.image_to_string(img))
                    if len(ocr_text) > len(text):
                        text = ocr_text
                        used_ocr_here = True
                        ocr_pages.append(page_num)
                except Exception as ocr_exc:
                    logger.warning("OCR failed on page %d: %s", page_num, ocr_exc)

            pages_data.append({
                "page_number": page_num,
                "text": text,
                "ocr_used": used_ocr_here,
            })
        doc.close()
    except Exception as exc:
        logger.warning("PyMuPDF failed, trying PyPDF fallback: %s", exc)
        reader = PdfReader(io.BytesIO(pdf_bytes))
        page_count = len(reader.pages)
        for idx, p in enumerate(reader.pages):
            text = clean_extracted_text(p.extract_text() or "")
            pages_data.append({
                "page_number": idx + 1,
                "text": text,
                "ocr_used": False,
            })

    combined_parts = []
    for p in pages_data:
        if p["text"]:
            combined_parts.append(f"[Page {p['page_number']}]\n{p['text']}")

    full_text = "\n\n".join(combined_parts).strip()
    word_count = len(full_text.split())

    return {
        "full_text": full_text,
        "pages": pages_data,
        "page_count": len(pages_data),
        "word_count": word_count,
        "ocr_used": len(ocr_pages) > 0,
        "ocr_pages": ocr_pages,
        "source_type": "scanned_pdf" if len(ocr_pages) > 0 else "pdf",
    }


def chunk_document_pages(
    pages: List[Dict[str, Any]],
    chunk_size: int = 900,
    chunk_overlap: int = 160,
) -> List[Dict[str, Any]]:
    """Split extracted pages into overlapping chunks while preserving page numbers and timestamps."""
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        separators=["\n\n", "\n", ". ", " ", ""],
    )
    chunks: List[Dict[str, Any]] = []
    idx = 0
    for page in pages:
        text = clean_extracted_text(page.get("text", ""))
        if not text:
            continue
        split_texts = splitter.split_text(text)
        for st in split_texts:
            if not st.strip():
                continue
            chunks.append({
                "chunk_index": idx,
                "content": st.strip(),
                "page_number": page.get("page_number"),
                "timestamp_str": page.get("timestamp_str"),
                "topic_label": page.get("topic_label", ""),
            })
            idx += 1
    return chunks


def chunk_plain_text(text: str, chunk_size: int = 900, chunk_overlap: int = 160) -> List[Dict[str, Any]]:
    cleaned = clean_extracted_text(text)
    if not cleaned:
        return []
    return chunk_document_pages(
        [{"page_number": 1, "text": cleaned}],
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
    )
