from pydantic import BaseModel, Field
from langchain_groq import ChatGroq
from langchain_google_genai import ChatGoogleGenerativeAI
from dotenv import load_dotenv
from langchain_classic.output_parsers import PydanticOutputParser
from langchain_core.prompts import PromptTemplate
load_dotenv()
class ResumeScore(BaseModel):
    score: int = Field(
        description="Overall resume match percentage between 0 and 100."
    )

    details: list[dict[str, list[str]]] = Field(
            description="Each dictionary must contain matched and not_matched lists of keywords."

    )
score_parser = PydanticOutputParser(pydantic_object=ResumeScore)
# score_llm = ChatGroq(model="openai/gpt-oss-120b")
# score_llm = ChatGoogleGenerativeAI(model="gemini-2.5-flash")
llm = ChatGoogleGenerativeAI(model="gemini-2.5-flash")
score_llm = llm.with_structured_output(ResumeScore)



prompt_score = PromptTemplate(
    template="""
You are an expert technical recruiter and resume evaluator.

Evaluate the candidate's resume against the given job description
and calculate an objective resume match score.

## EVALUATION CRITERIA

1. Technical Skills (40%): Match required skills, tools, and technologies.
2. Relevant Experience (30%): Evaluate relevant internships and work experience.
3. Projects (20%): Evaluate relevant projects and practical implementation.
4. Education (10%): Evaluate educational qualifications and certifications.

## SCORING RULES

- Return an integer score between 0 and 100.
- Base the score only on evidence available in the resume.
- Give partial credit for relevant but incomplete skills or experience.
- Do not assume skills or experience that are not demonstrated.
- Prioritize mandatory job requirements.
- Avoid unnecessarily high scores.

## KEYWORD MATCHING

Compare job requirements with the candidate's resume.

- matched: Return a list of 5–6 relevant keywords or skills
  found or demonstrated in the resume.
- not_matched: Return a list of 5–6 important job requirements
  missing from the resume.

Rules:
- Return individual keywords or short phrases only.
- Do not provide explanations or summaries.
- Do not repeat keywords between the two lists.
- Prioritize the most relevant requirements.
- Return fewer than 5 if fewer relevant keywords exist.
- Both fields must always be lists of strings.

## JOB DESCRIPTION:
{description}

## CANDIDATE RESUME:
{resume_data}

## OUTPUT REQUIREMENTS:
- Return only valid JSON.
- Follow the Pydantic schema exactly.
- Do not include Markdown or additional commentary.

""",
    input_variables=["description", "resume_data"],
)
