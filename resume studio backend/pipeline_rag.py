from langchain_core.runnables import RunnableLambda, RunnableParallel

from rag.upload_documents import upload_documents
from rag.chunks import create_chunks
from rag.pdf_loader import load_documents

chain_rag = RunnableLambda(load_documents) | RunnableLambda(create_chunks) | RunnableLambda(upload_documents)


# result = chain_rag.invoke('./test')
# print(result)