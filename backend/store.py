from supabase_client import supabase


def store_chunks(
    chunks,
    embeddings,
    source_url,
    site_id,
    source_type="website",
    timestamp=None,
    page_number=None,
    language: str = "en",
    content_original: str | None = None,
):
    rows = []
    for chunk, emb in zip(chunks, embeddings):
        row = {
            "content": chunk,  # English (translated) content used for embeddings and retrieval
            "embedding": emb.tolist(),
            "source_url": source_url,
            "site_id": site_id,
            "source_type": source_type,
            "language": language,
        }
        if content_original:
            row["content_original"] = content_original
        if timestamp is not None:
            row["timestamp"] = timestamp
        if page_number is not None:
            row["page_number"] = page_number
        rows.append(row)

    supabase.table("documents").insert(rows).execute()
