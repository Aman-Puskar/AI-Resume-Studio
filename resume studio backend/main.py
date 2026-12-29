from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, File, HTTPException, UploadFile, Query
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import text, select
from sql_operations.schemas import Candidate
from sql_operations.connections import SessionLocal
# Change this import to the module where your combined SQL + RAG pipeline lives.
# The imported object must accept a folder path, e.g. processing_chain.invoke("test").
from ingest_all import final_chain
from fastapi.middleware.cors import CORSMiddleware
from router_main import answer_question
from routes.sql_rag_routes import sql_rag_route, user_routes


app = FastAPI(title="Resume Upload API")


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5174",
    ],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)




app.include_router(sql_rag_route)
app.include_router(user_routes)