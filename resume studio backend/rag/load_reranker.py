# from sentence_transformers import CrossEncoder

# reranker = CrossEncoder(
#     "cross-encoder/ms-marco-MiniLM-L-6-v2"
# )



# from sentence_transformers import CrossEncoder

# # Added backend="onnx" for massive CPU speedup
# reranker = CrossEncoder(
#     "cross-encoder/ms-marco-MiniLM-L-6-v2",
#     backend="onnx"
# )


from langchain_community.document_compressors import JinaRerank
from dotenv import load_dotenv
import os

load_dotenv()

reranker = JinaRerank(
    jina_api_key=os.getenv("JINA_API_KEY"),
    model="jina-reranker-v3.5",
    top_n=5
)


original_request = reranker.session.request


def request_with_timeout(*args, **kwargs):
    kwargs.setdefault("timeout", (10, 60))
    return original_request(*args, **kwargs)


reranker.session.request = request_with_timeout
