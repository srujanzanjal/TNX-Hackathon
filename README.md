# SiteSage — Website-to-RAG Chatbot

SiteSage turns any website, PDF, or YouTube video into a chat experience using Retrieval-Augmented Generation (RAG). It includes:

- FastAPI backend for crawl/ingest, embeddings, retrieval, and answer generation
- Next.js web app for ingest + chat UI
- Chrome/Brave extension for an in-page sidebar chat

## Features

- Verified Answers (RAG) and Assisted Reasoning modes
- Per-message confidence badges (RAG=100%, Reasoning=60–80%)
- Website, PDF, and YouTube ingestion
- Multilingual ingestion: detect language, translate to English at ingest, store original language+text, embed in English
- Source transparency: timestamps (YouTube), page numbers (PDF), translated-from badges
- Dark theme, polished UI (web + extension)

## Architecture

- Embeddings: SentenceTransformers `all-MiniLM-L6-v2` with pgvector in Supabase
- LLM: Groq (configured via `GROQ_API_KEY` from environment)
- Storage/Retrieval: Supabase/Postgres + RPC for vector search
- Backend: FastAPI
- Frontend: Next.js + Tailwind
- Extension: Manifest V3 content script + service worker

## Repository Structure

```
backend/
  main.py            # FastAPI endpoints (ingest, chat)
  rag.py             # Retrieval + answer orchestration
  embeddings.py      # SentenceTransformers model + encode
  llm.py             # Groq client (reads GROQ_API_KEY) + answer prompts
  translator.py      # LLM translation to English (ingestion-time)
  store.py           # Insert chunks + metadata into Supabase
  retriever.py       # Query pgvector via Supabase RPC
  pdf_ingest.py      # Extract text per page
  youtube_ingest.py  # Fetch transcript, segment metadata
  crawler.py         # Website crawler + clean + site id
  site_checker.py    # Check existing site ingestion
  supabase_client.py # Supabase client (update secrets!)
  requirements.txt
web_frontend/
  app/               # Next.js app routes & UI
  lib/config.ts      # BACKEND_URL config
  ...
ext_frontend/
  content.js         # Sidebar injector
  background.js      # Network proxy bridge
  popup.html/js      # Popup UI to ingest/open
  manifest.json
```

## Prerequisites

- Python 3.10+
- Node.js 18+
- Supabase project with pgvector + RPC function `match_documents`
- Groq API key

## Backend Setup

1) Create virtual environment and install deps

```bash
cd backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

2) Configure environment

Create `backend/.env` (or export in your shell):

```bash
GROQ_API_KEY=your_groq_api_key
```

Notes:
- `.env` is ignored by Git (see [.gitignore](.gitignore)).
- `llm.py` loads `GROQ_API_KEY` automatically via `python-dotenv`.

3) Configure Supabase

Edit [backend/supabase_client.py](backend/supabase_client.py) and provide your project URL/key. For production, switch to environment variables.

4) Start the API

```bash
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

## Database Schema

`documents` table should include language-aware fields:

- `content` (text) — English text used for embeddings/retrieval
- `embedding` (vector) — pgvector embedding
- `source_url` (text)
- `site_id` (text)
- `source_type` (text: `website|pdf|youtube`)
- `timestamp` (optional, for YouTube)
- `page_number` (optional, for PDF)
- `language` (text, default `'en'`)
- `content_original` (text, nullable) — original non-English text when translated

Migration snippet:

```sql
ALTER TABLE documents 
ADD COLUMN IF NOT EXISTS language TEXT DEFAULT 'en',
ADD COLUMN IF NOT EXISTS content_original TEXT;
```

Vector match RPC (example) should accept `query_embedding`, `match_count`, `filter_site_id` and return rows with the above fields.

## Web Frontend Setup

```bash
cd web_frontend
npm install
# Optionally, configure backend
# export BACKEND_URL="http://127.0.0.1:8000"
npm run dev
```

- The web app proxies to the backend via [web_frontend/lib/config.ts](web_frontend/lib/config.ts).
- Ingest from the UI (website, YouTube, or PDF), then chat.
- Confidence and translated-from badges appear with answers/sources.

## Extension Setup (Chrome/Brave)

- Open `chrome://extensions` (or `brave://extensions`)
- Enable Developer Mode
- Load unpacked → select the [ext_frontend](ext_frontend) folder
- Use the popup to ingest the current site and open the sidebar

The extension calls the backend directly (default `http://127.0.0.1:8000`). Adjust in code if needed.

## API Reference (Backend)

Base URL: `http://127.0.0.1:8000`

- POST `/ingest`
  - Body: `{ "url": string }`
  - Response: `{ status, chunks_indexed, pages_crawled, site_id, url, cached }`

- POST `/ingest/pdf`
  - Form-data: `file` (PDF) or `url` (PDF URL), optional `site_id`
  - Response: `{ status, chunks_indexed, pages_processed, site_id, source_url }`

- POST `/ingest/youtube`
  - Body: `{ "video_url": string, "site_id"?: string }`
  - Response: `{ status, chunks_indexed, segments_processed, site_id, video_id, source_url }`

- POST `/chat`
  - Body: `{ question: string, site_id: string, mode?: 'rag'|'general', source_types?: string[] }`
  - Response: `{ answer: string, sources: Array<{ url, type?, timestamp?, page_number?, language? }>, mode }`

## RAG Modes & Confidence

- Mode `rag` (Verified Answers): strictly uses retrieved context; refuses when not found; confidence 100%
- Mode `general` (Assisted Reasoning): prefers context but can use general knowledge; confidence randomized 60–80%

## Multilingual Ingestion

- Language detection via `langdetect` during ingestion
- Non-English sources translated to English with [backend/translator.py](backend/translator.py)
- English text embedded; original text + language stored
- Frontends render a “Translated from XX” badge when applicable

## Quick Try (cURL)

```bash
# Ingest a website
curl -X POST http://127.0.0.1:8000/ingest \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://example.com"}'

# Ask a question (RAG)
curl -X POST http://127.0.0.1:8000/chat \
  -H 'Content-Type: application/json' \
  -d '{"question":"What is this website?","site_id":"example.com","mode":"rag"}'
```

## Environment Variables

- `GROQ_API_KEY` — required by [backend/llm.py](backend/llm.py)
- Optionally move Supabase URL/Key to env and consume in [backend/supabase_client.py](backend/supabase_client.py)
- Frontend can read `BACKEND_URL` (see [web_frontend/lib/config.ts](web_frontend/lib/config.ts))

## Troubleshooting

- Backend rejects chat without `site_id` in RAG mode → always pass `site_id`
- 500 errors on ingest → check Supabase credentials and database schema
- No confidence badge in extension → ensure it’s updated; badges render next to mode
- Translation badge missing → ensure `language` column exists and backend was restarted after changes

## Security Notes

- Do NOT commit real API keys. `.env` is excluded by [root .gitignore](.gitignore)
- Replace hardcoded Supabase credentials in [backend/supabase_client.py](backend/supabase_client.py) for production

---

Made with ❤️ for rapid RAG prototyping.
