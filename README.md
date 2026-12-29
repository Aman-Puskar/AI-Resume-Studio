# AI Resume Studio

A full-stack, role-based **Resume Intelligence Platform** powered by Generative AI. Upload resumes, search candidates conversationally using a hybrid RAG (FAISS + BM25 + Pinecone) + Text-to-SQL router, match resumes against Job Descriptions, and manage workspace access with instant token revocation.

---

## 🖼️ Screenshots

![Dashboard](screenshots/dashboard.png)
![Resume Search](screenshots/resume-search.png)
![JD Match](screenshots/jd-search.png)
![Session Revoked](screenshots/session-revoked.png)

---

## ✨ Features

### 🤖 AI & Search Pipelines
- **Hybrid Query Router:** Dynamically routes queries to `General`, `SQL`, `RAG`, or `rag_and_sql` using a reasoning model with structured output.
- **Text-to-SQL:** Natural language filtering across `candidates`, `experience`, `skills`, and `education` tables.
- **Hybrid RAG Retrieval:** Combines **FAISS** dense vector search with **BM25** keyword search, reranks chunks, and deduplicates by `source_hash`.
- **Multi-Model Orchestration:** Different models per stage (lightweight models for general/RAG, reasoning model for routing, Gemini 2.5 Flash for structured scoring) for optimal latency and cost.

### 🎯 JD-to-Resume Matching
- Paste a Job Description to retrieve, rerank, and score candidates.
- Returns match percentage, **Matched** (green) and **Not Matched** (red) skill chips, and downloadable PDFs.
- **Async Parallel Scoring:** Uses `asyncio.gather` + `Semaphore(3)` to cut scoring latency from **47s → ~8–9s**.
- **Structured Outputs:** Enforced via Pydantic for reliable scoring and keyword extraction.

### 📄 Resume Management & Chat UI
- **Dual-Write Pipeline:** Stores raw PDF bytes in MySQL and indexed embeddings via content `source_hash`.
- **Interactive Chat UI:** Result cards with hover filename preview and direct PDF download.
- **Voice Output (TTS):** Browser text-to-speech reads answers aloud.
- **Live Analytics Dashboard:** Tracks total resumes, today's AI searches (Resume Search vs. JD Match), and an upload-vs-search activity graph.

### 🔐 Security & Access Control
- **API-Level RBAC:** Admin, Manager, and User permissions enforced on every endpoint.
- **Redis Token Versioning:** Stateless JWT auth backed by Redis version checks.
- **Instant Revocation:** Password changes, role updates, or user deletion immediately invalidate active tokens with specific frontend reason modals (e.g., *"Your role was updated"*, *"Your account was removed"*).
- **Secure File Streaming:** RBAC-protected PDF download endpoint.

---

## 🧠 Architecture Overview

```text
Frontend (React + Vite)
        │  JWT Auth
        ▼
FastAPI Backend ──► Redis (Token Version & Revocation Reason)
        │
        ├──► Router (General / SQL / RAG / Hybrid)
        │        ├──► MySQL (Candidates, Skills, Experience, Education)
        │        └──► Hybrid Retriever (FAISS + BM25 + Pinecone Embeddings)
        │
        └──► JD Match Pipeline (Async + Semaphore + Gemini 2.5 Flash)
