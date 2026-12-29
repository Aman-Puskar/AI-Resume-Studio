
# Resume Studio

A full-stack, role-based **Resume Intelligence Platform** powered by Generative AI. Upload resumes, search candidates conversationally using hybrid RAG (FAISS + BM25 + Pinecone) and Text-to-SQL routing, match resumes against Job Descriptions, and manage workspace access with instant token revocation.

---

## 🖼️ Screenshots

| Dashboard | Resume Search |
|---|---|
| ![Dashboard](screenshots/dashboard.png) | ![Resume Search](screenshots/resume-search.png) |

| JD Matching | Session Revocation |
|---|---|
| ![JD Match](screenshots/jd-search.png) | ![Session Revoked](screenshots/session-revoked.png) |

---

## ✨ Features

### 🤖 AI & Search Pipelines

- **Hybrid Query Router:** Dynamically routes queries to `General`, `SQL`, `RAG`, or `rag_and_sql` using a reasoning model with structured output.
- **Text-to-SQL:** Natural language filtering across `candidates`, `experience`, `skills`, and `education` tables.
- **Hybrid RAG Retrieval:** Combines FAISS dense vector search with BM25 keyword search, reranks retrieved chunks, and deduplicates results using `source_hash`.
- **Multi-Model Orchestration:** Uses different models for different stages, including lightweight models for general queries and RAG, a reasoning model for query routing, and Gemini 2.5 Flash for structured scoring.

### 🎯 JD-to-Resume Matching

- Paste a Job Description to retrieve, rerank, and score relevant candidates.
- Returns match percentages, **Matched** (green) and **Not Matched** (red) skill indicators, and downloadable PDF resumes.
- **Async Parallel Scoring:** Uses `asyncio.gather()` and `Semaphore(3)` to reduce scoring latency from **47 seconds to approximately 8–9 seconds**.
- **Structured Outputs:** Uses Pydantic for reliable scoring and keyword extraction.

### 📄 Resume Management & Chat UI

- **Dual-Write Pipeline:** Stores original PDF bytes in MySQL and indexed embeddings in the vector retrieval pipeline using content-based `source_hash`.
- **Interactive Chat UI:** Displays candidate result cards with filename previews and direct PDF downloads.
- **Voice Output (TTS):** Uses browser text-to-speech to read AI-generated answers aloud.
- **Live Analytics Dashboard:** Tracks total resumes, today's AI searches (Resume Search vs. JD Match), and weekly upload-versus-search activity.

### 🔐 Security & Access Control

- **API-Level RBAC:** Admin, Manager, and User permissions enforced at the API level.
- **JWT Authentication:** Secures application access using JSON Web Tokens.
- **Redis Token Versioning:** Maintains token-version checks using Redis with MySQL fallback.
- **Instant Token Revocation:** Password changes, role updates, or user deletion immediately invalidate existing tokens.
- **Revocation Reason Handling:** Displays specific frontend messages, such as `Your role was updated` or `Your account was removed`.
- **Secure File Streaming:** Provides an RBAC-protected PDF download endpoint.

---

## 🧠 Architecture Overview

```text
                  Frontend (React + Vite)
                           |
                       JWT Auth
                           |
                           v
                    FastAPI Backend
                           |
                 Redis (Token Versioning
                   & Revocation Reason)
                           |
             +-------------+-------------+
             |                           |
             v                           v
       Query Router                 JD Match Pipeline
             |                      (Async + Semaphore)
     +-------+-------+                       |
     |       |       |                       v
     v       v       v                 Gemini 2.5 Flash
  General   SQL     RAG
                     |
              Hybrid Retrieval
                     |
          +----------+----------+
          |          |          |
          v          v          v
        FAISS       BM25     Pinecone
          |
          v
    Reranking & Retrieval
          |
          v
       MySQL Database
  (Candidates, Skills,
   Experience, Education)
```

**Note:** MySQL is the source of truth for structured candidate records and original resume PDFs, while the retrieval pipeline handles semantic and keyword-based search.

---

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, Tailwind CSS, Lucide Icons |
| Backend | Python, FastAPI, SQLAlchemy, Pydantic |
| AI / GenAI | LangChain, Gemini 2.5 Flash, Groq |
| Retrieval | FAISS, BM25, Pinecone, Reranking |
| Databases | MySQL, Redis |
| Authentication | JWT, Redis Token Versioning, Role-Based Access Control |
| Concurrency | AsyncIO, Semaphore |

---

## 🚀 Getting Started

### Prerequisites

- Python 3.10+
- Node.js and npm
- MySQL Server
- Redis
- Git

You will also need API credentials for the AI models and vector database integrations.

### 1. Clone the Repository

```bash
git clone https://github.com/Aman-Puskar/<AI-Resume-Studio.git

cd <AI-Resume-Studio>
```

### 2. Backend Setup

Navigate to the backend directory:

```bash
cd "resume studio backend"
```

Create a virtual environment:

```bash
python -m venv myenv
```

**Windows:**

```bash
myenv\Scripts\activate
```

**Linux / macOS:**

```bash
source myenv/bin/activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

### 3. Environment Configuration

Create a `.env` file inside the `resume studio backend/` directory.

```env
# MySQL Configuration
DB_USER=your_mysql_user
DB_PASSWORD=your_mysql_password
DB_HOST=localhost
DB_PORT=3306
DB_NAME=resumedb

# Redis Configuration
REDIS_HOST=localhost
REDIS_PORT=6379

# JWT Authentication
SECRET_KEY=your_jwt_secret
ALGORITHM=HS256
EXP_TIME=60

# AI Model Configuration
GEMINI_API_KEY=your_gemini_key
PINECONE_API_KEY=your_pinecone_key
```

Add any additional environment variables required by your Groq, embedding, and reranking integrations.

**Important:** Never commit your `.env` file, API keys, database credentials, or JWT secrets to GitHub.

### 4. Start Redis

Run Redis using Docker:

```bash
docker run -d \
  --name redis \
  --restart unless-stopped \
  -p 6379:6379 \
  redis
```

### 5. Start the Backend

```bash
uvicorn main:app --reload
```

Backend URL:

```text
http://127.0.0.1:8000
```

FastAPI Swagger Documentation:

```text
http://127.0.0.1:8000/docs
```

### 6. Frontend Setup

Open another terminal and navigate to the frontend directory:

```bash
cd "resume studio frontend"
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open the local URL provided by Vite in your browser.

---

## 🔒 Security Flow — Instant Token Revocation

Resume Studio implements Redis-backed token versioning to invalidate previously issued JWTs immediately when account permissions or credentials change.

### How It Works

1. **Login:** The user logs in and receives a JWT containing their role and `token_version`.
2. **Request Validation:** Every protected API request validates the JWT and checks the user's current token version using Redis, with MySQL fallback on cache miss.
3. **Account Modification:** When an administrator changes a password, updates a role, or deletes a user, the token version is incremented.
4. **Token Invalidation:** Previously issued tokens no longer match the current token version.
5. **Frontend Notification:** The next API request returns an unauthorized response with the relevant revocation reason, which the frontend displays to the user.

This ensures that account changes take effect without waiting for the original JWT expiration time.

---

## 📈 Performance Optimization

The JD matching pipeline initially processed candidate scoring sequentially, resulting in approximately **47 seconds** of processing time.

The pipeline was optimized using:

- Asynchronous execution with `asyncio.gather()`.
- Concurrency control using `asyncio.Semaphore(3)`.
- Gemini 2.5 Flash for structured candidate scoring.
- Pydantic structured outputs for consistent responses.

**Results:**

| Metric | Before | After |
|---|---:|---:|
| JD Matching Latency | 47 seconds | ~8–9 seconds |
| Processing | Sequential | Concurrent |
| Concurrency Control | None | Semaphore (3) |

*Performance figures are based on observed project execution results.*

---

## 🔮 Future Improvements

- Automated RAG evaluation using Ragas and DeepEval.
- Advanced retrieval optimization and evaluation.
- Improved monitoring and performance analytics.
- Enhanced failure recovery for database and vector indexing operations.

---

## 👨‍💻 Author

**Aman Puskar**

AI & Automation Engineering | Generative AI | RAG | NLP

- [GitHub](https://github.com/Aman-Puskar)
- [Live AI Resume Assistant](https://aman-ai-assistant.vercel.app/)
- [LeetCode](https://leetcode.com/aman_puskar12)

---

**Resume Studio — Making Resume Screening Smarter with Generative AI.**
