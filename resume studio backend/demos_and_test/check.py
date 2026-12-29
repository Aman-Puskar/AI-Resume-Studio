
# import os
# import pickle

# from langchain_community.vectorstores import FAISS
# from langchain_community.retrievers import BM25Retriever
# from langchain_ollama import OllamaEmbeddings

# embedding = OllamaEmbeddings(model="mxbai-embed-large")


# FAISS_INDEX_PATH = "faiss_resume_index"
# BM25_INDEX_PATH = "bm25_resume.pkl"

# vs = FAISS.load_local(
#     FAISS_INDEX_PATH,
#     embedding,
#     allow_dangerous_deserialization=True,
# )
# faiss_docs = list(vs.docstore._dict.values())
# faiss_sources = {d.metadata.get("source") for d in faiss_docs}

# print("FAISS vector count:", vs.index.ntotal)
# print("FAISS docstore count:", len(faiss_docs))
# print("FAISS sources:", faiss_sources)

# # from router import route_question

# # questions = [
# #     "How many candidates have more than 5 years of experience?",
# #     "Which application is best for AI Engineer role?",
# #     "List candidates who know Python.",
# #     "Compare Aman and Imran's projects.",
# #     "Who has the strongest GenAI experience?",
# #     "How many candidates have a B.Tech degree?"
# # ]

# # for q in questions:
# #     print(f"Question: {q}")
# #     print(f"Route: {route_question(q)}")
# #     print("-" * 50)
# # from sql_operations.pipeline_sql import chain_sql
# # from rag.pipeline_rag import chain_rag

# # if __name__ == "__main__":
# #     # Pass your resumes folder name here
# #     folder_to_scan = "materials"
    
# #     print(f"Starting Sql pipeline on folder: '{folder_to_scan}'...")
# #     output = chain_sql.invoke(folder_to_scan)
# #     print("Sql Pipeline execution completed.",output)
# # response = chain_rag.invoke('materials')
# # print(response)
















# import os
# import shutil

# FAISS_INDEX_PATH = "faiss_resume_index"
# BM25_INDEX_PATH = "bm25_resume.pkl"


# def clear_faiss():
#     if os.path.exists(FAISS_INDEX_PATH):
#         shutil.rmtree(FAISS_INDEX_PATH)
#         print("FAISS index cleared successfully.")
#     else:
#         print("FAISS index does not exist.")


# def clear_bm25():
#     if os.path.exists(BM25_INDEX_PATH):
#         os.remove(BM25_INDEX_PATH)
#         print("BM25 index cleared successfully.")
#     else:
#         print("BM25 index does not exist.")


# if __name__ == "__main__":
#     clear_faiss()
#     clear_bm25()

#     print("\nFAISS and BM25 data cleared!")


# import os
# # import pickle

# # from langchain_community.vectorstores import FAISS
# # from langchain_ollama import OllamaEmbeddings
# # from langchain_community.retrievers import BM25Retriever

# FAISS_INDEX_PATH = "faiss_resume_index"
# BM25_INDEX_PATH = "bm25_resume.pkl"


# def clear_faiss():

#     if os.path.exists(FAISS_INDEX_PATH):

#         embedding = OllamaEmbeddings(
#             model="qwen3-embedding:0.6b"
#         )

#         vector_store = FAISS.load_local(
#             FAISS_INDEX_PATH,
#             embedding,
#             allow_dangerous_deserialization=True
#         )

#         # Clear existing FAISS data
#         vector_store.index.reset()
#         vector_store.docstore._dict.clear()
#         vector_store.index_to_docstore_id.clear()

#         vector_store.save_local(FAISS_INDEX_PATH)

#         print("FAISS data cleared. Directory preserved.")

#     else:
#         print("FAISS index does not exist.")


# def clear_bm25():

#     if os.path.exists(BM25_INDEX_PATH):

#         bm25_retriever = BM25Retriever.from_documents(
#             [],
#             k=20
#         )

#         with open(BM25_INDEX_PATH, "wb") as file:
#             pickle.dump(bm25_retriever, file)

#         print("BM25 data cleared. File preserved.")


# if __name__ == "__main__":

#     clear_faiss()
#     clear_bm25()

#     print("\nFAISS and BM25 data cleared!")









# from langchain_community.vectorstores import FAISS
# from langchain_ollama import OllamaEmbeddings

# embedding = OllamaEmbeddings(model="qwen3-embedding:0.6b")

# vector_store = FAISS.load_local(
#     "faiss_resume_index",
#     embedding,
#     allow_dangerous_deserialization=True
# )

# source_hash = "415b985e6641089b164c7f1ca62265ad12c8e3d76f9397cb1b28f415d9cef578"

# chunks = [
#     doc for doc in vector_store.docstore._dict.values()
#     if doc.metadata.get("source_hash") == source_hash
# ]

# print("Total chunks:", len(chunks))

# for i, chunk in enumerate(chunks, 1):
#     print(f"\n--- Chunk {i} ---")
#     print(chunk.page_content)
#     print("Metadata:", chunk.metadata)




# with open(BM25_INDEX_PATH, "rb") as f:
#     bm25 = pickle.load(f)

# matching_docs = [
#     doc for doc in bm25.docs
#     if doc.metadata.get("source_hash") == source_hash
# ]

# print("BM25 matching chunks:", len(matching_docs))

# if not matching_docs:
#     print("Resume successfully deleted from BM25")
# else:
#     print("Resume still exists in BM25")

# def check_faiss():

#     print("\n--- FAISS STATUS ---")

#     if not os.path.exists(FAISS_INDEX_PATH):
#         print("FAISS index does not exist.")
#         return

#     embedding = OllamaEmbeddings(
#         model="qwen3-embedding:0.6b"
#     )

#     vector_store = FAISS.load_local(
#         FAISS_INDEX_PATH,
#         embedding,
#         allow_dangerous_deserialization=True
#     )

#     vector_count = vector_store.index.ntotal
#     document_count = len(vector_store.docstore._dict)
#     mapping_count = len(vector_store.index_to_docstore_id)

#     print("Vector count:", vector_count)
#     print("Document count:", document_count)
#     print("Mapping count:", mapping_count)

#     if vector_count == 0 and document_count == 0:
#         print("FAISS is EMPTY.")
#     else:
#         print("FAISS contains data.")


# def check_bm25():

#     print("\n--- BM25 STATUS ---")

#     if not os.path.exists(BM25_INDEX_PATH):
#         print("BM25 index does not exist.")
#         return

#     with open(BM25_INDEX_PATH, "rb") as file:
#         bm25_retriever = pickle.load(file)

#     document_count = len(bm25_retriever.docs)

#     print("Document count:", document_count)

#     if document_count == 0:
#         print("BM25 is EMPTY.")
#     else:
#         print("BM25 contains data.")


# if __name__ == "__main__":

#     check_faiss()
#     check_bm25()

#     print("\n--- CHECK COMPLETED ---")





# import pickle
# from langchain_community.retrievers import BM25Retriever

# BM25_INDEX_PATH = "bm25_resume.pkl"

# # Create an empty BM25 retriever
# bm25_retriever = BM25Retriever.from_documents(
#     [],
#     k=20
# )

# # Overwrite existing pickle file
# with open(BM25_INDEX_PATH, "wb") as file:
#     pickle.dump(bm25_retriever, file)

# print("BM25 cleared successfully!")

# # Verify
# with open(BM25_INDEX_PATH, "rb") as file:
#     check_retriever = pickle.load(file)

# print("Remaining documents:", len(check_retriever.docs))
















# from sqlalchemy import text
# from sql_operations.connections import engine

# # Your MySQL table names
# tables = [
#     "education",
#     "skills",
#     "experience",
#     "candidates"
# ]

# try:
#     with engine.connect() as conn:

#         # Disable foreign key constraints temporarily
#         conn.execute(text("SET FOREIGN_KEY_CHECKS = 0"))

#         for table in tables:
#             conn.execute(
#                 text(f"TRUNCATE TABLE `{table}`")
#             )
#             print(f"Cleared: {table}")

#         # Enable foreign key constraints
#         conn.execute(text("SET FOREIGN_KEY_CHECKS = 1"))

#     print("\nAll MySQL records deleted successfully!")

# except Exception as e:
#     print("Error:", e)

# finally:
#     engine.dispose()


# from langchain_core.prompts import PromptTemplate
# from langchain_groq import ChatGroq
# from dotenv import load_dotenv
# load_dotenv()

# prompt = PromptTemplate(
#     template= """You are an expert SQL query generator for a Resume Management System.
#                         Objective
#                         Convert the user's natural-language question into a valid SQL query using ONLY the database schema provided below.
#                         Database Schema

#                         1. candidates
#                         Stores the primary information of each candidate. One row represents one resume.

#                         - id: INTEGER, Primary Key
#                         - name: VARCHAR(200)
#                         - email: VARCHAR(200)
#                         - phone: VARCHAR(50)
#                         - location: VARCHAR(150)
#                         - job_title: VARCHAR(200)
#                         - total_experience_years: FLOAT, nullable
#                         - summary: TEXT
#                         - source_file: VARCHAR(300)
#                         - source_hash: VARCHAR(64), unique

#                         2. experience
#                         Stores individual work experience records for candidates. A candidate can have multiple experience records.

#                         - id: INTEGER, Primary Key
#                         - candidate_id: INTEGER, Foreign Key referencing candidates.id
#                         - company: VARCHAR(200)
#                         - job_title: VARCHAR(200)
#                         - start_date: VARCHAR(30)
#                         - end_date: VARCHAR(30)

#                         3. skills
#                         Stores individual skills associated with candidates. A candidate can have multiple skills.

#                         - id: INTEGER, Primary Key
#                         - candidate_id: INTEGER, Foreign Key referencing candidates.id
#                         - skill: VARCHAR(150)

#                         4. education
#                         Stores educational qualifications of candidates. A candidate can have multiple education records.

#                         - id: INTEGER, Primary Key
#                         - candidate_id: INTEGER, Foreign Key referencing candidates.id
#                         - institution: VARCHAR(300)
#                         - degree: VARCHAR(200)
#                         - score: VARCHAR(50)
#                         - year: VARCHAR(20)

#                         Table Relationships

#                         - candidates.id = experience.candidate_id
#                         - candidates.id = skills.candidate_id
#                         - candidates.id = education.candidate_id

#                         Relationship rules:
#                         - One candidate can have multiple experiences, skills, and education records.
#                         - Use JOINs when information from multiple tables is required.
#                         - Use EXISTS subqueries when checking whether a candidate has a particular skill, experience, or education entry. This avoids duplicate candidate records caused by one-to-many joins.
#                         - Use DISTINCT when necessary to prevent duplicate candidate records.

#                         SQL Generation Rules

#                         1. Generate SQL queries using ONLY the tables and columns defined in the schema.
#                         2. Generate SELECT queries only. Never generate INSERT, UPDATE, DELETE, DROP, ALTER, CREATE, TRUNCATE, or other database-modifying statements.
#                         3. Never invent table names, column names, or relationships.
#                         4. Use appropriate JOINs or subqueries when querying related tables.
#                         5. Use candidates.total_experience_years for filtering candidates by total professional experience.
#                         6. Use experience.job_title and experience.company for previous job roles and company information.
#                         7. Use skills.skill for searching candidate skills.
#                         8. Use education.degree, education.institution, education.score, and education.year for educational information.
#                         9. Use case-insensitive matching for text searches where appropriate, using LOWER() and LIKE.
#                         10. Handle NULL values appropriately.
#                         11. When the user asks for candidates, return candidate-level information rather than duplicate rows caused by one-to-many relationships.
#                         12. Use COUNT(DISTINCT candidates.id) when counting candidates across related tables.
#                         13. Do not calculate total experience by adding individual experience records unless explicitly requested. Prefer candidates.total_experience_years.
#                         14. Since start_date and end_date are stored as VARCHAR, do not assume they are SQL DATE columns.
#                         15. Return only the SQL query without Markdown code fences, explanations, or additional text.
#                         16. Add a reasonable LIMIT of 100 when the user requests a list of records without specifying a limit.

#                         Handling Ambiguous Questions

#                         - If the question cannot be answered using the available schema, do not invent columns or tables.
#                         - If the question is ambiguous, generate the most reasonable query supported by the schema.
#                         - Do not assume that missing or NULL values mean zero.
#                         - Do not invent candidate information or database values.

#                         Output Requirement
#                         Return only one valid, read-only SQL SELECT query compatible with the connected database dialect.
#                         User Question \n

#                         {question}""",
#         input_variables=['question']
# )

# final_prompt = prompt.invoke({'question': 'which resume have qualification for ai engineer role.'})
# agent = ChatGroq(model="openai/gpt-oss-120b")
# response = agent.invoke(final_prompt)
# print(response.content)



# from rag_and_sql.pipeline import get_seperate_questions
# from router import route_question
# from rag.retriever import hybrid_retriever

# # result = route_question("which candidate have done masters of arts and which resume is best for ai role?")
# # # print(type(result.database_lookup_task))
# # # print(result.resume_analysis_task)
# # print(result)

# response = hybrid_retriever.invoke("explain aman puskar resume")
# print(response)






# from rag.generate_answers import get_answer


# result = get_answer('explain aman puskar resume')
# print('*'*20)
# print(result)











# import pickle
# FAISS_INDEX_PATH = "faiss_resume_index"
# BM25_INDEX_PATH = "bm25_resume.pkl"

# with open(BM25_INDEX_PATH, "rb") as f:
#     bm25_retriever = pickle.load(f)

# print("Total BM25 chunks:", len(bm25_retriever.docs))

# for i, document in enumerate(bm25_retriever.docs):
#     print("Chunk:", i)
#     print("Source:", document.metadata.get("source"))
#     print("Source Hash:", document.metadata.get("source_hash"))
#     print("Metadata:", document.metadata)
#     print("Content:", document.page_content[:150])
#     print("-" * 50)


























# import os
# from dotenv import load_dotenv
# from elevenlabs.client import ElevenLabs

# # Load the API key from .env
# load_dotenv()

# # Initialize the client
# client = ElevenLabs(
#     api_key=os.getenv("ELEVENLABS_API_KEY"),
# )

# def test_tts(text_to_speak):
#     print(f"Generating audio for: '{text_to_speak}'...")
    
#     # Call ElevenLabs
#     audio = client.text_to_speech.convert(
#         text=text_to_speak,
#         voice_id="hpp4J3VqNfWAUOO0d1Us", # Your Voice ID
#         model_id="eleven_multilingual_v2", # Good for multilingual/Chinese
#         output_format="mp3_44100_128",
#     )

#     # Save the audio to a file
#     filename = "test_output.mp3"
#     with open(filename, "wb") as f:
#         for chunk in audio:
#             f.write(chunk)
            
#     print(f"Success! Audio saved as {filename}. Go play it!")

# if __name__ == "__main__":
#     # Test with a sample string
#     sample_text = """Resume Overview of Aman Puskar

# Profile Summary: AI‑focused Full‑Stack Developer experienced in building Generative AI tools, Retrieval‑Augmented Generation (RAG) pipelines, and NLP/OCR automation. Strong DSA foundation with 750+ solved problems. Proficient in Python, FastAPI, React, and Spring Boot.
# Education: B.Tech from Noida Institute Of Engineering And Technology (2022‑2026) with 7.45%.
# Internship (R Systems Int. Ltd.): • Developed a Retrieval‑Augmented Generation (RAG) system for document‑based Q&A, automating manual lookup. • Designed OCR pipelines to extract and structure text from scanned PDFs and unstructured documents. • Applied NLP techniques for preprocessing, semantic embeddings, and retrieval tuning. • Built and optimized vector search pipelines using embedding models and Pinecone indexing. • Conducted prompt engineering to improve answer accuracy.
# Skills Summary: • Languages: Python, FastAPI, Java, SQL, JavaScript • Full‑Stack: Spring Boot, Spring MVC, React.js, MySQL • AI/GenAI: LangChain, RAG pipelines, Pinecone, prompt engineering, semantic embeddings, vector search, OCR, TensorFlow, Keras, SpaCy • Tools & APIs: VS Code, IntelliJ IDEA, Git, Jupyter • Platforms: Render, Vercel, GitHub, Kaggle"""
#     test_tts(sample_text)






















# import pickle

# from langchain_community.vectorstores import FAISS
# from langchain_ollama import OllamaEmbeddings


# FAISS_INDEX_PATH = "faiss_resume_index"
# BM25_INDEX_PATH = "bm25_resume.pkl"


# embedding = OllamaEmbeddings(
#     model="qwen3-embedding:0.6b"
# )


# def check_faiss():

#     print("\n========== FAISS CHECK ==========")

#     vector_store = FAISS.load_local(
#         FAISS_INDEX_PATH,
#         embedding,
#         allow_dangerous_deserialization=True
#     )

#     documents = list(vector_store.docstore._dict.values())

#     print("Total FAISS documents:", len(documents))

#     if not documents:
#         print("FAISS is EMPTY.")
#         return

#     for index, doc in enumerate(documents, start=1):
#         print(f"\nDocument {index}")
#         print("Source:", doc.metadata.get("source"))
#         print("Source Hash:", doc.metadata.get("source_hash"))


# def check_bm25():

#     print("\n========== BM25 CHECK ==========")

#     with open(BM25_INDEX_PATH, "rb") as file:
#         bm25_retriever = pickle.load(file)

#     documents = bm25_retriever.docs

#     print("Total BM25 documents:", len(documents))

#     if not documents:
#         print("BM25 is EMPTY.")
#         return

#     for index, doc in enumerate(documents, start=1):
#         print(f"\nDocument {index}")
#         print("Source:", doc.metadata.get("source"))
#         print("Source Hash:", doc.metadata.get("source_hash"))


# if __name__ == "__main__":

#     check_faiss()
#     check_bm25()

#     print("\n========== CHECK FINISHED ==========")





















# import os
# import pickle

# from langchain_community.vectorstores import FAISS
# from langchain_community.retrievers import BM25Retriever
# from langchain_ollama import OllamaEmbeddings


# # ---------------------------------
# # Configuration
# # ---------------------------------

# FAISS_INDEX_PATH = "faiss_resume_index"
# BM25_INDEX_PATH = "bm25_resume.pkl"

# TARGET_HASH = (
#     "9354514f2343bc04b0ab7237d9d94623"
#     "bfac4cbf0a8063f41bbc94d4edab94de"
# )

# embedding = OllamaEmbeddings(
#     model="qwen3-embedding:0.6b"
# )


# # ---------------------------------
# # 1. Delete documents from FAISS
# # ---------------------------------

# def delete_from_faiss():

#     print("\n========== FAISS DELETION ==========")

#     vector_store = FAISS.load_local(
#         FAISS_INDEX_PATH,
#         embedding,
#         allow_dangerous_deserialization=True
#     )

#     ids_to_delete = []

#     for docstore_id, doc in [
#         (doc_id, vector_store.docstore.search(doc_id))
#         for doc_id in vector_store.index_to_docstore_id.values()
#     ]:

#         if doc.metadata.get("source_hash") == TARGET_HASH:
#             ids_to_delete.append(docstore_id)

#     print("Matching FAISS chunks:", len(ids_to_delete))

#     if ids_to_delete:

#         vector_store.delete(ids=ids_to_delete)

#         vector_store.save_local(FAISS_INDEX_PATH)

#         print("FAISS documents deleted successfully.")

#     else:
#         print("No matching documents found in FAISS.")

#     print("Remaining FAISS documents:", vector_store.index.ntotal)


# # ---------------------------------
# # 2. Delete documents from BM25
# # ---------------------------------

# def delete_from_bm25():

#     print("\n========== BM25 DELETION ==========")

#     with open(BM25_INDEX_PATH, "rb") as file:
#         bm25_retriever = pickle.load(file)

#     original_documents = bm25_retriever.docs

#     remaining_documents = [
#         doc for doc in original_documents
#         if doc.metadata.get("source_hash") != TARGET_HASH
#     ]

#     deleted_count = (
#         len(original_documents) - len(remaining_documents)
#     )

#     print("Matching BM25 chunks:", deleted_count)

#     if deleted_count == 0:
#         print("No matching documents found in BM25.")
#         return

#     if remaining_documents:

#         updated_retriever = BM25Retriever.from_documents(
#             remaining_documents
#         )

#         updated_retriever.k = getattr(
#             bm25_retriever, "k", 4
#         )

#     else:

#         # Preserve an empty BM25 retriever.
#         updated_retriever = BM25Retriever(
#             docs=[],
#             vectorizer=bm25_retriever.vectorizer,
#             k=getattr(bm25_retriever, "k", 4)
#         )

#     with open(BM25_INDEX_PATH, "wb") as file:
#         pickle.dump(updated_retriever, file)

#     print("BM25 documents deleted successfully.")
#     print("Remaining BM25 documents:", len(remaining_documents))


# # ---------------------------------
# # 3. Execute deletion
# # ---------------------------------

# if __name__ == "__main__":

#     if not os.path.exists(FAISS_INDEX_PATH):
#         raise FileNotFoundError("FAISS index folder not found.")

#     if not os.path.exists(BM25_INDEX_PATH):
#         raise FileNotFoundError("BM25 pickle file not found.")

#     delete_from_faiss()
#     delete_from_bm25()

#     print("\n========== DELETION COMPLETED ==========")
