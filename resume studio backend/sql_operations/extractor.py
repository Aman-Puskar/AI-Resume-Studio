# extractor.py
# Purpose: turn the resume text into a ResumeData object (local LLM + regex)

import re                                    # regex, for email and phone
import ollama                                # talks to the local LLM
from sql_operations.resumes_models import ResumeData         # the fields we defined
from langchain_groq import ChatGroq
from dotenv import load_dotenv
load_dotenv()


MODEL_NAME = "openai/gpt-oss-120b"                    # change here to use another model

SYSTEM_PROMPT = (
    "You extract data from a resume into the given JSON schema. "
    "Use only information written in the resume. "
    "Fill every field whose value appears in the text; use null only when it is truly absent. "
    "For each job, the job title is usually written on the line below the company name. "
    "For each education entry, copy the institution name and the score (CGPA or percentage). "
    "For skills, list every item from the skills sections as short lowercase keywords. "
    "If the resume states total experience (for example 'nearly 5 years'), put the number in total_experience_years. "
    "Keep the summary to a maximum of 2 sentences."
)


def extract_fields(text: str) -> ResumeData:
    """Send the resume text to the local LLM and return a validated ResumeData object."""
    # response = ChatGroq(
    #     model=MODEL_NAME,
    # messages=[
    #         {"role": "system", "content": SYSTEM_PROMPT},
    #         {"role": "user", "content": text},
    #     ],
    #     format=ResumeData.model_json_schema(),   # forces the answer to match our fields
    #     # think=False,
    #     options={
    #         "temperature": 0,                    # same input -> same output
    #         "num_ctx": 8192,                     # context size, so long resumes are not cut off
    #     },

    llm = ChatGroq(model="openai/gpt-oss-120b")
    llm_with_structuredOutput = llm.with_structured_output(ResumeData)
    response = llm_with_structuredOutput.invoke([
    {"role": "system", "content": SYSTEM_PROMPT},
    {"role": "user", "content": text},
])
    # )
    # resume = ResumeData.model_validate_json(response.content)   # check JSON fits the model

    resume = response
    # Email and phone: regex is more reliable than the LLM, so we overwrite them
    email = re.search(r"[\w.+-]+@[\w-]+\.[\w.]+", text)
    phone = re.search(r"\+?\d[\d\s-]{8,13}\d", text)
    resume.email = email.group() if email else None
    resume.phone = phone.group() if phone else None

    # Clean skills: lowercase, strip spaces, remove duplicates
    resume.skills = sorted({s.lower().strip() for s in resume.skills if s.strip()})
    return resume