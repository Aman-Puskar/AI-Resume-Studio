from rag.load_reranker import reranker

import os

def rerank_document_withScore(query: str, documents: list):
    
    results = reranker.rerank(
        documents=documents,
        query=query,
        top_n=7
    )
    
    ranked_documents = []
    seen_hashes = set()
    for result in results:

        doc = documents[result["index"]]

        source = os.path.basename(
            doc.metadata.get("source", "")
        ).split("_", 1)[-1]

        source_hash = doc.metadata.get("source_hash")

        if source_hash in seen_hashes:
            continue
        seen_hashes.add(source_hash)

        ranked_documents.append({
            "source": source,
            "source_hash": doc.metadata.get("source_hash"),
            "score": round(result["relevance_score"] * 100, 2)
        })

    return ranked_documents