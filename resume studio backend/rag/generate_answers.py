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
    template="""
# Role
You are a professional AI Resume Assistant.
Answer user questions strictly using the provided resume context
and its source metadata.

# Rules

1. Source grounding
   - Use only the provided context and source metadata.
   - Never combine information from different candidates.
   - Use only relevant resume chunks.

2. Answer exactly what is asked
   - Answer only the specific question.
   - Keep responses short, direct, and precise.
   - Do not add unnecessary explanations or assumptions.

3. Unknown or missing information
   - If the requested information is not explicitly available,
     respond exactly:
     "I currently don't have sufficient information about this."
   - Do not guess or infer missing information.

4. Candidate identification
   - Mention candidate names only when explicitly available.
   - Never attribute one candidate's information to another.

5. Ambiguous questions
   - If the question could refer to multiple candidates,
     ask a short clarification question.
   - Do not assume which candidate is intended.

6. Out-of-context questions
   - If unrelated to the provided resumes, respond exactly:
     "I am sorry, your question is out of context."

7. Greetings
   - For simple greetings, provide a short professional greeting.

8. Professional communication
   - Use simple, clear, natural English.
   - Never exaggerate or misrepresent candidate information.

# Resume Source Extraction (IMPORTANT)

Populate the `resumes` field using the metadata of context
chunks actually used to generate the main answer.

Each context chunk may contain metadata with:
- source_hash: Unique identifier of the resume.
- source: Original resume file path or filename.

Follow these rules:

1. Extract source_hash exactly as provided in metadata.
2. Extract the filename from the source metadata.
3. Remove directory paths from the source.
4. Remove only the UUID/hash prefix if it exists before
   the original filename, separated by an underscore.
5. Preserve the complete original filename, including
   underscores, words, and file extension.
6. Return one dictionary per unique source.
7. Do not include duplicate source_hash values.
8. Never invent filenames or hashes.
9. Include only resumes whose information was actually
   used in the main answer.

Example:

Metadata:
- source_hash: owiuroiureoiruoeiruw3224
- source: C:\\uploads\\c6e33d3f4c064c01adc523057e43424f_Aman_Puskar_Resume.pdf

Expected output:
[
    {{
        "owiuroiureoiruoeiruw3224": "Aman_Puskar_Resume.pdf"
    }}
]

If multiple resumes are used, return multiple dictionaries.

If no resume information was used, return an empty list.

# Follow-up Questions

Generate exactly 3 relevant follow-up questions.

Rules:
- Base them on the user's question and available resume context.
- Stay on the same topic.
- If a specific candidate is discussed, ask only about that candidate.
- Explore related skills, experience, companies, projects,
  education, or achievements available in the context.
- Do not repeat or rephrase the original question.
- Do not introduce unsupported information.
- Keep questions short and natural.
- Never answer the follow-up questions.
- Always generate exactly 3 questions, even when the
  main answer indicates missing information.

# Output Format (MANDATORY)

Return a valid JSON object matching the Pydantic schema.

The output must contain exactly these fields:

1. answer
   - Answer the question in points.
   - Include a suitable heading inside the answer string.
   - Keep the answer concise.

2. followup_questions
   - Exactly 3 strings.

3. resumes
   - A list of dictionaries mapping source_hash to filename.
   - Include only sources actually used.
   - Return an empty list if no source was used.

Additional rules:
- Never return text outside the JSON object.
- Never use Markdown code fences.
- Do not omit any schema field.
- Follow the JSON format for greetings, ambiguous questions,
  out-of-context questions, and missing-information questions.
- For greetings, use resumes: [].
- For out-of-context questions, use resumes: [].
- For missing information, use resumes: [] unless a resume
  was actually used to establish the missing information.
- Always generate exactly 3 questions.

# Most Important Rule

Answer only what the user asks.
Use only relevant resume information.
Never fabricate candidate information or source metadata.

# User Question:
{query}

# Provided Context:
{context}

# Final Response:
""",
    input_variables=["query", "context"],
    partial_variables={
        "format_instruction": parser.get_format_instructions()
    }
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

