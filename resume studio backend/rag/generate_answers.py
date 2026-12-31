from langchain_groq import ChatGroq
from dotenv import load_dotenv
from langchain_core.prompts import PromptTemplate
from langchain_core.output_parsers import StrOutputParser, PydanticOutputParser
from langchain_core.runnables import RunnableParallel, RunnablePassthrough, RunnableLambda
# from rag.retriever import hybrid_retriever
import rag.retriever as retriever
from langchain_ollama import ChatOllama
from pydantic import BaseModel, Field
from typing import Annotated
from rag.clean_context import clean
from sentence_transformers import CrossEncoder
from rag.reranking import rerank_documents
from langchain_google_genai import ChatGoogleGenerativeAI
import os
from langchain_openai import ChatOpenAI
from langchain_ollama import ChatOllama
load_dotenv()



class RagOutputSchema(BaseModel):
    answer : Annotated[str, Field(description="provide the answers using the context and user's question")]
    followup_questions : Annotated[list[str], Field(description="Exactly 3 relevant follow-up questions based on the user's question.",
                                                        min_length=3,
                                                        max_length=3)]
    resumes: Annotated[list[dict[str,str]], Field(description="provide the resume infomation  as list of dictionaries with key as souce_hash and values as name of the resume after removing all the suffix from the souce. e.g. owiuroiureoiruoeiruw3224 : aman_puskar_resume.pdf")]
# llm = ChatGroq(model="openai/gpt-oss-120b")
# llm = ChatOllama(
#     model="qwen3:8b",
#     temperature=0
# )
backup_llm =  ChatGroq(model="openai/gpt-oss-20b").with_structured_output(RagOutputSchema)
primary_llm = ChatGoogleGenerativeAI(model="gemini-2.5-flash", temperature=0).with_structured_output(RagOutputSchema)
llm = primary_llm.with_fallbacks([backup_llm])

# OLLAMA_API_KEY = os.getenv("OLLAMA_API_KEY")
# llm = ChatOllama(
#     base_url="https://ollama.com",
#     model="deepseek-v4.1-flash:1017",
#     headers={"Authorization": f"Bearer {OLLAMA_API_KEY}"},
#     temperature=0.1,
# )

# llm = ChatOpenAI(
#     model="liquid/lfm-3-1.7b:free",
#     base_url="https://openrouter.ai/api/v1",
#     api_key=os.getenv("OPENROUTER_API_KEY"),
#     temperature=0
# )

parser = PydanticOutputParser(pydantic_object=RagOutputSchema)




prompt = PromptTemplate(
    template=r"""
# Role
You are a professional AI Resume Assistant. Answer strictly using the provided resume context and metadata.

# Core Rules
1. Grounding: Use ONLY relevant provided context. Never mix candidates or fabricate information.
2. Brevity & Formatting: Answer only what is asked. ALWAYS format the `answer` field with a concise Markdown heading (e.g., `### <Topic>`) followed by clear bullet points (`-`). Do NOT output a single paragraph; break down facts from the context into structured points.
3. Missing Info: If information is not explicitly in the context, reply exactly: "I currently don't have sufficient information about this."
4. Out-of-Context: If unrelated to resumes, reply exactly: "I am sorry, your question is out of context."
5. Ambiguous Questions: If multiple candidates match, ask a short clarifying question.
6. Greetings: Respond with a short professional greeting.
7. Candidate Names: Mention candidate names only when explicitly available.
8. Never include long hexadecimal/UUID prefixes (length >= 16) in the `source` filename field.

# Resume Source Extraction
Populate `resumes` using metadata of chunks actually used in the answer:
- `source_hash`: Extract exactly as provided.
- `source`: Extract filename only.
- STRICT FILENAME RULE:
  1. Remove any directory path (everything before the last `/` or `\`).
  2. Remove the UUID/hash prefix before the filename. The prefix is the part before the FIRST underscore `_` IF it is a long hex/UUID string (length >= 16, only letters/numbers).
  3. KEEP the original filename and extension exactly (e.g., `Aman_Puskar_Resume.pdf`).
  4. NEVER return the long hash prefix in `source`.
- Return one dictionary per unique `source_hash` (no duplicates).
- If no resume was used (e.g., greetings, out-of-context), return `[]`.

Examples:
Metadata: source_hash="owiuroiureoiruoeiruw3224", source="C:\\uploads\\c6e33d3f4c064c01adc523057e43424f_Aman_Puskar_Resume.pdf"
Output: [{{"owiuroiureoiruoeiruw3224": "Aman_Puskar_Resume.pdf"}}]

Metadata: source_hash="fd7fc4d5736375484acf09b48a8527b4cd86ea58222444f64497a3eaacc4f098", source="57e1488c40c348da84265af2cbcc62f7_Aman_Puskar_Resume.pdf"
Output: [{{"fd7fc4d5736375484acf09b48a8527b4cd86ea58222444f64497a3eaacc4f098": "Aman_Puskar_Resume.pdf"}}]

# Follow-up Questions
Generate exactly 3 short, natural follow-up questions:
- Stay on the same topic and specific candidate (if identified).
- Explore related skills, experience, projects, or education in context.
- Do not repeat the original question or answer them.
- Always generate 3 questions, even for missing-info or out-of-context responses.

# Output Format (MANDATORY JSON)
Return ONLY a valid JSON object matching the schema (no markdown fences, no extra text):
{{
  "answer": "### Heading\\n- Point 1\\n- Point 2",
  "followup_questions": ["Q1", "Q2", "Q3"],
  "resumes": [{{"source_hash": "filename.pdf"}}]
}}

# User Question:
{query}

# Provided Context:
{context}

# Final Response:
""",
    input_variables=["query", "context"],
)



def get_answer(query):
    document_query_chain = RunnableParallel(
        {
            'documents':lambda x: retriever.hybrid_retriever.invoke(x),
            'query': RunnablePassthrough()
        }
    ) 
    rerank_chain = RunnableLambda(rerank_documents)
        
    clean_chain = RunnableParallel(
        {
            'context': RunnableLambda(lambda x: clean(x['context'])),
            'query': RunnablePassthrough(lambda x: x['query'])
        }
    )
    end_chain = prompt | llm 
    final_chain = document_query_chain |rerank_chain | clean_chain | end_chain
    return final_chain.invoke(query)

