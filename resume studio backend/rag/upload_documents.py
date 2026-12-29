# from langchain_community.retrievers import PineconeHybridSearchRetriever
# from pinecone import Pinecone
# from dotenv import load_dotenv
# import time
# from langchain_ollama import OllamaEmbeddings
# from rag.chunks import chunks
# from langchain_google_genai import GoogleGenerativeAIEmbeddings
# from pinecone_text.sparse import BM25Encoder

# load_dotenv()

# pc = Pinecone()
# index = pc.Index("resume-demo")

# bm25_encoder = BM25Encoder().default()
# chunks_text = [chunk.page_content for chunk in chunks]
# bm25_encoder.fit(chunks_text)
# bm25_encoder.dump('bm25_values.json')
# bm25_encoder = BM25Encoder().load('bm25_values.json')

# # embedding = GoogleGenerativeAIEmbeddings(model="gemini-embedding-001")

# embedding = OllamaEmbeddings(
#     model="mxbai-embed-large"
# )

# vector_store = PineconeHybridSearchRetriever(
#     embeddings=embedding,
#     sparse_encoder=bm25_encoder,
#     index=index,
#     # top_k=10,
# )

# # delay time so that you can be under the limit of api call per miniute.
# print("stated rag pipeline...")
# for i in range(0, len(chunks_text), 40):
#     vector_store.add_texts(texts=chunks_text[i:i+20])
#     print(i)
#     time.sleep(30)

# print('rag pipeline execuated...!!!')





import os
import pickle
from rag.retriever import load_retrievers
from langchain_community.vectorstores import FAISS
from langchain_community.retrievers import BM25Retriever
from langchain_ollama import OllamaEmbeddings
import hashlib
from pathlib import Path

FAISS_INDEX_PATH = "faiss_resume_index"
BM25_INDEX_PATH = "bm25_resume.pkl"


def upload_documents(data,FAISS_INDEX_PATH = "faiss_resume_index", BM25_INDEX_PATH = "bm25_resume.pkl"):

    # print("Documents received:", len(documents))
    documents = data['documents']
    file_hash = data['file_hash']

    if not documents:
        print("No documents to upload, alreay in vector store..")
        return f'Resume already into the vector database ....'
    if file_hash:
        for document in documents:
            document.metadata["source_hash"] = file_hash                                                                                                             
    embedding = OllamaEmbeddings(model="qwen3-embedding:0.6b")

    # FAISS: Load existing or create new
    if os.path.exists(FAISS_INDEX_PATH):

        vector_store = FAISS.load_local(
            FAISS_INDEX_PATH,
            embedding,
            allow_dangerous_deserialization=True
        )

        vector_store.add_documents(documents)

    else:

        vector_store = FAISS.from_documents(
            documents,
            embedding
        )

    vector_store.save_local(FAISS_INDEX_PATH)

    # BM25: Load existing documents or start fresh
    if os.path.exists(BM25_INDEX_PATH):

        with open(BM25_INDEX_PATH, "rb") as file:
            old_retriever = pickle.load(file)

        all_documents = old_retriever.docs + documents

    else:
        all_documents = documents

    bm25_retriever = BM25Retriever.from_documents(
        all_documents,
        k=15
    )

    with open(BM25_INDEX_PATH, "wb") as file:
        pickle.dump(bm25_retriever, file)

    print("Documents uploaded successfully in vector store!")
    load_retrievers()
    return f'Uploaded the documents into the vector store ....'




