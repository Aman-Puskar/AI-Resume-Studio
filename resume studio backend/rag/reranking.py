# from rag.load_reranker import reranker

# def rerank_documents(input_documents_query):
#     query = input_documents_query['query']
#     documents = input_documents_query['documents']
#     # print(documents)
#     # print(documents)
#     # print("-"*20)
#     # Create query-document pairs
#     pairs = [
#         (query, doc.page_content)
#         for doc in documents
#     ]

#     # Calculate relevance scores
#     scores = reranker.predict(pairs)

#     # Combine documents with their scores
#     scored_docs = list(zip(documents, scores))

#     # Sort by highest relevance score
#     scored_docs.sort(
#         key=lambda x: x[1],
#         reverse=True
#     )

#     # Return top N documents
#     # return scored_docs[:5]
#     return {
#         'context': [doc for doc, score in scored_docs[:6]],
#         'query': query
#     }


from rag.load_reranker import reranker

# def rerank_documents(input_documents_query):
#     query = input_documents_query['query']
#     documents = input_documents_query['documents']
    
#     # 🛑 CRITICAL FIX: Only rerank the top 20 documents.
#     # If your Vector DB returns 100 documents, passing all 100 to the 
#     # CrossEncoder will take 30+ seconds. Reranking the top 20 is enough.
#     documents = documents[:13] 

#     pairs = [
#         (query, doc.page_content)
#         for doc in documents
#     ]

#     # 🚀 FIX 2: Add batch_size. This tells PyTorch to process 
#     # 8 or 16 documents at the exact same time instead of one-by-one.
#     scores = reranker.predict(pairs, batch_size=13) 

#     scored_docs = list(zip(documents, scores))
#     scored_docs.sort(key=lambda x: x[1], reverse=True)

#     return {
#         'context': [doc for doc, score in scored_docs[:6]],
#         'query': query
#     }


def rerank_documents(data):
    docuements = data['documents']
    query = data["query"]
    reranked_docs = reranker.compress_documents(
    documents=docuements,
    query=query
    )
    return {"context":reranked_docs,
            "query":query
        }