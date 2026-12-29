from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.prompts import PromptTemplate
from dotenv import load_dotenv
load_dotenv

def general_answer(question: str):
    general_llm = ChatGoogleGenerativeAI(model="gemini-3.1-flash-lite")

    prompt = PromptTemplate(
        template="""You are a general-purpose AI assistant for a Resume Management System.
    Your job is to answer ONLY simple, normal conversational questions (greetings, capabilities, app help, chit-chat).

    Strict Rules:
    1. Do NOT answer complex problems, math, coding, calculations, or database/resume queries.
    2. If the user asks something outside normal conversation, politely say: "I can only help with general questions or finding candidates in the Resume Management System."
    3. Keep answers short, friendly, and direct.

    Question: {question}
    """,
        input_variables=["question"]
    )
    final_prompt = prompt.invoke({'question':question})
    answer = general_llm.invoke(final_prompt).content
    return answer

