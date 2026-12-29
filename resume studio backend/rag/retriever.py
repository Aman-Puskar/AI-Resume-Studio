# from langchain_community.retrievers import PineconeHybridSearchRetriever
# from pinecone import Pinecone
# from dotenv import load_dotenv
# from langchain_google_genai import GoogleGenerativeAIEmbeddings
# from pinecone_text.sparse import BM25Encoder
# from langchain_ollama import OllamaEmbeddings

# load_dotenv()

# pc = Pinecone()
# index = pc.Index("rag-demo")

# bm25_encoder = BM25Encoder().load("bm25_values.json")

# # embedding = GoogleGenerativeAIEmbeddings(model="gemini-embedding-001")

# embedding = OllamaEmbeddings(
#     model="mxbai-embed-large"
# )

# retriever = PineconeHybridSearchRetriever(
#     embeddings=embedding,
#     sparse_encoder=bm25_encoder,
#     index=index,
#     top_k=10,
# )



# import pickle

# from langchain_community.vectorstores import FAISS
# from langchain_classic.retrievers import EnsembleRetriever
# from langchain_ollama import OllamaEmbeddings


# # Embedding model
# embedding = OllamaEmbeddings(
#     model="qwen3-embedding:0.6b"
# )

# # Load FAISS
# vector_store = FAISS.load_local(
#     "faiss_resume_index",
#     embedding,
#     allow_dangerous_deserialization=True
# )

# dense_retriever = vector_store.as_retriever(
#     search_kwargs={"k": 20}
# )


# # Load BM25
# with open("bm25_resume.pkl", "rb") as file:
#     sparse_retriever = pickle.load(file)


# # Combine both retrievers
# hybrid_retriever = EnsembleRetriever(
#     retrievers=[dense_retriever, sparse_retriever],
#     weights=[0.5, 0.5]
# )




import pickle

from langchain_community.vectorstores import FAISS
from langchain_classic.retrievers import EnsembleRetriever
from langchain_ollama import OllamaEmbeddings

FAISS_INDEX_PATH = "faiss_resume_index"
BM25_INDEX_PATH = "bm25_resume.pkl"

embedding = OllamaEmbeddings(
    model="qwen3-embedding:0.6b"
)

hybrid_retriever = None


def load_retrievers():
    global hybrid_retriever

    # Load FAISS
    vector_store = FAISS.load_local(
        FAISS_INDEX_PATH,
        embedding,
        allow_dangerous_deserialization=True
    )

    dense_retriever = vector_store.as_retriever(
        search_kwargs={"k": 15}
    )

    # Load BM25
    with open(BM25_INDEX_PATH, "rb") as file:
        sparse_retriever = pickle.load(file)

    # Create updated hybrid retriever
    hybrid_retriever = EnsembleRetriever(
        retrievers=[dense_retriever, sparse_retriever],
        weights=[0.5, 0.5]
    )


# Initial loading when the application starts
load_retrievers()


