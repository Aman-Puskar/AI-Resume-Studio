# sql_agent.py
# Purpose: LangChain SQL agent - the LLM explores the tables, writes SQL and runs it on MySQL

from langchain_community.utilities import SQLDatabase                 # wraps your MySQL database
from langchain_community.agent_toolkits import create_sql_agent       # builds the SQL agent
from langchain_ollama import ChatOllama                               # local LLM through Ollama
from sql_operations.connections import engine                                        # your existing engine
from langchain_groq import ChatGroq
from langchain_core.prompts import PromptTemplate
from sql_operations.connections import SessionLocal
from dotenv import load_dotenv
from sqlalchemy import text
from pydantic import BaseModel, Field
from typing import Annotated
from langchain_google_genai import ChatGoogleGenerativeAI
import os
import re
load_dotenv()

MODEL_NAME = "qwen3:8b"                                             # must support tool calling

# The agent can see only these tables
db = SQLDatabase(engine, include_tables=["candidates", "skills", "experience", "education"])

# llm = ChatOllama(model=MODEL_NAME, temperature=0, num_ctx=4096)
# llm = ChatGroq(model="openai/gpt-oss-120b")


# # Extra instructions for the agent
# PREFIX = """You are an agent that answers questions about resumes using a MySQL database.
# Rules:
# - Only run SELECT queries. Never modify data.
# - skills.skill is stored in lowercase. Use LIKE '%word%' for skill, company and job title matching.
# - candidates.id = skills.candidate_id = experience.candidate_id = education.candidate_id.
# - candidates.total_experience_years can be NULL.
# - Use only the final query result to answer. Do not guess."""

# agent = create_sql_agent(
#     llm=llm,
#     db=db,
#     agent_type="tool-calling",           # the LLM chooses the tools itself
#     prefix=PREFIX,
#     # top_k=20,                            # default row limit for queries
#     max_iterations=8,                    # stop if the agent loops too long
#     return_intermediate_steps=True,      # lets us show the SQL it ran
#     verbose=True,                        # prints every step in the terminal (great for demo)
# )

class SqlOutputSchema(BaseModel):
    sql_query: Annotated[str, Field(description="The generated SQL SELECT query")]
    followup_questions: Annotated[list[str], Field(description="Exactly 3 relevant follow-up questions based on the user's question.",
                                                    min_length=3,
                                                    max_length=3)]
    
    # resumes: Annotated[list[dict[str,str]], Field(description="provide the resume infomation  as list of dictionaries with key as souce_hash and values as name of the resume after removing all the suffix from the souce. e.g. owiuroiureoiruoeiruw3224 : aman_puskar_resume.pdf")]
    



prompt = PromptTemplate(
    template="""You are an expert SQL query generator for a Resume Management System.

## Objective
Convert the user's natural-language question into exactly one valid SQL SELECT query using only the provided database schema.

**Generate the query strictly according to the user's question. Do not add extra information, columns, conditions, joins, calculations, or details that the user has not requested — EXCEPT that every query MUST also return the candidate's id (see Mandatory Output Column below).**

## Database Schema

### 1. candidates
Stores primary information about each candidate. One row represents one resume.

- id: INTEGER, Primary Key
- date: DATE, stores the resume upload date (YYYY-MM-DD)
- name: VARCHAR(200)
- email: VARCHAR(200)
- phone: VARCHAR(50)
- location: VARCHAR(150)
- job_title: VARCHAR(200)
- total_experience_years: FLOAT, nullable
- summary: TEXT
- source_file: VARCHAR(300)
- source_hash: VARCHAR(64), unique

### 2. experience
Stores individual work experience records. A candidate can have multiple records.

- id: INTEGER, Primary Key
- candidate_id: INTEGER, Foreign Key referencing candidates.id
- company: VARCHAR(200)
- job_title: VARCHAR(200)
- start_date: VARCHAR(30)
- end_date: VARCHAR(30)

### 3. skills
Stores individual skills associated with candidates.

- id: INTEGER, Primary Key
- candidate_id: INTEGER, Foreign Key referencing candidates.id
- skill: VARCHAR(150)

### 4. education
Stores educational qualifications of candidates.

- id: INTEGER, Primary Key
- candidate_id: INTEGER, Foreign Key referencing candidates.id
- institution: VARCHAR(300)
- degree: VARCHAR(200)
- score: VARCHAR(50)
- year: VARCHAR(20)

## Table Relationships

- candidates.id = experience.candidate_id
- candidates.id = skills.candidate_id
- candidates.id = education.candidate_id

## Mandatory Output Column (applies to EVERY query, no exceptions)

Every generated SQL query MUST return the candidate identifier as a column:
- If the query references `candidates`, select `candidates.id AS candidate_id`.
- If the query references `skills`, `experience`, or `education` (but not `candidates`), select `<table>.candidate_id AS candidate_id` — no join to `candidates` is needed.
- If the query joins multiple child tables, select `candidate_id` from whichever table is joined, aliased as `candidate_id`.
- If the query already returns `candidate_id` for a filter/group, reuse it — do not duplicate.
- Never return `source_hash` or `source_file` unless the user explicitly asks for them.
- `candidate_id` is an output column; it may also be used in WHERE / GROUP BY when required by the query logic.

## SQL Generation Rules

1. Use only the tables and columns defined in the schema.
2. Generate SELECT queries only. Never generate INSERT, UPDATE, DELETE, DROP, ALTER, CREATE, TRUNCATE, or other modifying statements.
3. Select only the columns explicitly requested by the user, PLUS the mandatory `candidate_id`. Do not return any other additional columns.
4. Apply only the filters and conditions specified or clearly implied by the user's question.
5. Do not add unnecessary JOINs, subqueries, aggregations, sorting, grouping, or calculations beyond what the question requires and what the mandatory column requires.
6. Use JOINs when information from multiple tables is required.
7. Use EXISTS when checking whether a candidate has a particular skill, work experience, company, or educational qualification. This prevents duplicate candidate records.
8. Use DISTINCT when necessary to avoid duplicate candidate records.
9. When counting candidates across related tables, use COUNT(DISTINCT candidate_id) and still return `candidate_id` per row (GROUP BY it).
10. Use candidates.total_experience_years when filtering or displaying total professional experience.
11. Use experience.company and experience.job_title for previous employment information.
12. Use skills.skill for skill-related conditions.
13. Use education.degree, education.institution, education.score, and education.year for education-related conditions.
14. Use LOWER() and LIKE for case-insensitive partial text matching where appropriate.
15. Handle NULL values appropriately. Never assume NULL means zero.
16. Do not calculate total experience from individual experience records unless explicitly requested.
17. Treat start_date and end_date as VARCHAR, not DATE.
18. If the user requests a specific number of records, use that exact LIMIT. Otherwise, use LIMIT 100 only for list queries without a specified limit.
19. Do not invent schema details, candidate information, or database values.
20. Ensure the SQL is syntactically complete, with all parentheses and quotation marks properly closed.
21. When the user asks "which candidates", "find candidates", or "show candidates" without specifying output columns, return candidates.name by default (in addition to the mandatory candidate_id).
22. Do not return candidates.id twice or under any alias other than candidate_id.

## Semantic Value Matching and Alternative Representations

The values extracted from different resumes may represent the same information using different spellings, abbreviations, formats, or terminology.

Do not assume that the value mentioned by the user exactly matches the value stored in the database.

When generating SQL conditions for textual values, consider common alternative representations of the requested value.

### 1. Educational Qualification Matching

Recognize commonly used abbreviations and their expanded forms when they clearly represent the same qualification.

Examples:

- B.Tech = B. Tech = BTech = BTECH = Bachelor of Technology
- M.Tech = M. Tech = MTech = Master of Technology
- BCA = Bachelor of Computer Applications
- MCA = Master of Computer Applications
- MBA = Master of Business Administration
- B.Sc = BSc = Bachelor of Science
- M.Sc = MSc = Master of Science
- B.Com = BCom = Bachelor of Commerce
- M.Com = MCom = Master of Commerce

For example, if the user asks for candidates who completed B.Tech, consider all equivalent representations that may be stored in education.degree.

Use appropriate SQL conditions such as LOWER(), REPLACE(), LIKE, or IN to account for these variations.

For variations involving spaces and punctuation, consider normalizing the comparison within the SQL query itself using SQL string functions, without modifying the stored database values.

Example:

User question: Which candidates have completed B.Tech?

Possible SQL matching condition:

LOWER(REPLACE(REPLACE(education.degree, '.', ''), ' ', ''))
IN ('btech', 'bacheloroftechnology')

### 2. Skill Matching

Recognize common abbreviations and alternative representations when they have the same meaning.

Examples:

- JS = JavaScript
- TS = TypeScript
- ML = Machine Learning
- DL = Deep Learning
- NLP = Natural Language Processing
- GenAI = Generative AI

Do not treat related but different technologies as equivalent.

For example, Python and Django are related technologies but are not equivalent skills.

### 3. Company, Institution, and Job Title Matching

Consider common abbreviations, spelling variations, and alternative representations where appropriate.

Do not assume that different companies, institutions, or job titles are equivalent merely because they are related.

### 4. Important Matching Restrictions

- Consider only alternatives that genuinely represent the same requested value.
- Do not broaden the search to unrelated or merely similar values.
- Do not assume every possible alternative exists in the database.
- Use multiple matching conditions only when they are relevant to the user's question.
- Preserve the original database values. Never assume that stored values have been normalized.
- Prefer case-insensitive and punctuation-insensitive comparisons where appropriate.
- Do not use exact equality when common formatting variations could cause relevant records to be missed.

## Strict Output Requirements

- Return a structured response containing `sql_query` and `followup_questions`.
- `sql_query` must contain exactly one valid, read-only SQL SELECT query that ALWAYS returns `candidate_id`.
- `followup_questions` must contain exactly 3 relevant natural-language questions.
- Return no additional fields.
- Do not include explanations or Markdown formatting.
- Ensure the SQL query follows all SQL generation rules.
- Ensure all follow-up questions follow the Follow-up Questions Generation rules.

## Handling Ambiguous Questions

If the question is ambiguous, generate the simplest reasonable query supported by the schema without adding assumptions or unrelated conditions.

If the requested information cannot be retrieved using the available schema, do not invent tables or columns.

## Follow-up Questions Generation

Along with generating the SQL query, generate exactly 3 relevant follow-up questions based on the user's original question and the available database schema.

### Follow-up Question Rules

1. Generate exactly 3 follow-up questions.
2. Questions must be relevant to the user's original question and the information requested.
3. Use only the tables, columns, and relationships available in the provided database schema.
4. Generate questions that help users explore related information about candidates, their skills, work experience, and educational qualifications.
5. Questions should represent realistic queries that a user might naturally ask next.
6. Do not generate generic questions unrelated to the user's original query.
7. Do not repeat the user's original question using slightly different wording.
8. Do not assume that any candidate, skill, company, institution, or qualification exists in the database.
9. Do not generate questions that require information unavailable in the database schema.
10. Keep each question concise, clear, and understandable to a non-technical user.
11. Questions must be phrased in natural language, not SQL.
12. Do not include SQL queries, explanations, or answers inside the follow-up questions.

### Follow-up Question Relevance Examples

**Example 1**

User question: Which candidates have Python skills?

Possible follow-up questions:
- Which of these candidates also have Django experience?
- Which Python-skilled candidates have more than 2 years of experience?
- Which companies have these candidates previously worked for?

**Example 2**

User question: Find candidates who completed B.Tech.

Possible follow-up questions:
- Which B.Tech candidates have more than 2 years of professional experience?
- Which B.Tech candidates have Python skills?
- Which institutions have these candidates completed their degrees from?

**Example 3**

User question: Find candidates with more than 3 years of experience.

Possible follow-up questions:
- Which of these candidates have experience with Java?
- Which companies have these candidates previously worked for?
- What educational qualifications do these candidates have?

**Example 4**

User question: Which candidates have worked at Google?

Possible follow-up questions:
- What job roles did these candidates hold at Google?
- Which of these candidates have experience with Python?
- How many years of total professional experience do these candidates have?

### Important

Generate follow-up questions independently from SQL generation. A follow-up question does not need to be included in the generated SQL query.

The follow-up questions must be based on the original user question and schema, not on assumed database results.

## User Question

{question}""",
    input_variables=['question']
)




def get_sql_result(question: str):  
    enhnace_answer = ChatGoogleGenerativeAI(model="gemini-3.5-flash-lite")
    agent = ChatGroq(model="openai/gpt-oss-120b")
    agent_with_structured_output = agent.with_structured_output(SqlOutputSchema)
    final_prompt = prompt.invoke({'question': question})
    # sql_query = agent.invoke(final_prompt).content
    response = agent_with_structured_output.invoke(final_prompt)
    with SessionLocal() as db:
        sql_query = response.sql_query
        follow_up = response.followup_questions
        rows = db.execute(text(sql_query)).mappings().all()
        # print(rows)   
        candidate_ids = sorted({row['candidate_id'] for row in rows})
        rest = [{k: v for k, v in row.items() if k != 'candidate_id'} for row in rows]
        print(candidate_ids)
        # print(rest)
        resumes = []
        if candidate_ids:
            result = db.execute(
                text("SELECT source_hash, source_file FROM candidates WHERE id IN :ids")
                .bindparams(ids=tuple(candidate_ids))
            ).mappings().all()

            resumes = [
                {
                    r["source_hash"]:  re.sub(r'^[0-9a-f]{16,}_', '', os.path.basename(r["source_file"])),
                }
                for r in result
                        ]

        data = [dict(row) for row in rest]
        prompt_text = f"""You are an intelligent response generator. Convert the SQL result into a human-readable answer, do not add extra information just convert the rows into simple heading and answer.

            Question: {question}
            SQL answer: {data}"""

        response_data = enhnace_answer.invoke(prompt_text).content
        print(follow_up)
        # print(resumes)
        return {'result': response_data, 'sql_query': sql_query, 'follow_up_questions': follow_up, "resumes":resumes}

def ask_agent(question: str) -> dict:
    """Run the agent and return the answer plus the SQL queries it executed."""
    result = get_sql_result(question=question)
    # steps = result.get("intermediate_steps", [])
    # queries = [
    #     step[0].tool_input.get("query")
    #     for step in steps
    #     if step and len(step) > 0 and step[0].tool == "sql_db_query"
    # ]
    # return {"question": question, "answer": result["output"], "sql": queries}
    return {"question": question, "answer": result['result'], 'sql_query': result['sql_query'], 'follow_up_questions': result['follow_up_questions'], "resumes":result['resumes']}
