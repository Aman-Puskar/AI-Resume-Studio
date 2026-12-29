# # # # from dotenv import load_dotenv
# # # # from langchain_openai import ChatOpenAI
# # # # import os

# # # # load_dotenv()

# # # # llm = ChatOpenAI(
# # # #     model="meta/muse-ember-1.1:free",
# # # #     base_url="https://openrouter.ai/api/v1",
# # # #     api_key=os.getenv("OPENROUTER_API_KEY"),
# # # #     temperature=0
# # # # )

# # # # response = llm.invoke("my name is aman puskar and i am student.")

# # # # print(response.content)




# # # # from openai import OpenAI
# # # # import os
# # # # from dotenv import load_dotenv

# # # # load_dotenv()

# # # # # Initialize the client with OpenRouter's base URL
# # # # client = OpenAI(
# # # #     base_url="https://openrouter.ai/api/v1",
# # # #     api_key=os.getenv("OPENROUTER_API_KEY"),
# # # # )

# # # # response = client.audio.speech.create(
# # # #     model="fish-audio/s3-pro:free",
# # # #     voice="alloy",  # You may need to check if Fish Audio requires a specific voice ID
# # # #     input="my name is aman puskar and i am student.",
# # # #     response_format="mp3"
# # # # )

# # # # # Save the audio to a file
# # # # response.stream_to_file("output.mp3")
# # # # print("Audio saved to output.mp3")



# # # # import os
# # # # from dotenv import load_dotenv
# # # # from openai import OpenAI

# # # # # 1. Load environment variables
# # # # load_dotenv()

# # # # # 2. Initialize client, pointing to OpenRouter
# # # # client = OpenAI(
# # # #     base_url="https://openrouter.ai/api/v1",
# # # #     api_key=os.getenv("OPENROUTER_API_KEY"),
# # # # )

# # # # # 3. Call speech synthesis interface
# # # # response = client.audio.speech.create(
# # # #     model="fish-audio/s3-pro:free",  # Model name consistent with your original code
# # # #     voice="alloy",                   # Fish Audio usually accepts default voice; if error occurs, check specific voice ID on OpenRouter
# # # #     input="""Aman Puskar – Resume Summary

# # # # AI‑focused Full‑Stack Developer with experience building Generative AI tools, Retrieval‑Augmented Generation (RAG) pipelines, and NLP/OCR automation.
# # # # Education: B.Tech from Noida Institute of Engineering and Technology (2022‑2026), plus senior secondary and secondary qualifications.
# # # # Internship at R Systems International Ltd.: Developed a RAG system for document Q&A, created OCR pipelines, applied NLP preprocessing, built vector search with Pinecone, and performed prompt engineering.
# # # # Technical Skills: Languages – Python, FastAPI, Java, SQL, JavaScript; Full‑Stack – Spring Boot, Spring MVC, React, MySQL; AI/GenAI – LangChain, RAG pipelines, Pinecone, prompt engineering, semantic embeddings, vector search, OCR, TensorFlow, Keras, SpaCy; Tools – VS Code, IntelliJ IDEA, Git, Jupyter; Platforms – Render, Vercel, GitHub, Kaggle.""",
# # # #     response_format="mp3"
# # # # )

# # # # # 4. Save file (choose one of the following methods)
# # # # # Method A: Use new SDK recommended method (if you encounter AttributeError, use Method B)
# # # # try:
# # # #     response.write_to_file("output.mp3")
# # # # except AttributeError:
# # # #     # Method B: Manually write binary data, compatible with all versions
# # # #     with open("output.mp3", "wb") as f:
# # # #         f.write(response.content)

# # # # print("Audio saved to output.mp3")








# # # import os
# # # from dotenv import load_dotenv
# # # from langchain_openai import ChatOpenAI
# # # from langchain_core.messages import HumanMessage

# # # # 1. Load the variables from the .env file into your environment
# # # load_dotenv()

# # # # 2. Initialize the model
# # # # Notice we don't need to hardcode the key. It automatically reads ZAI_API_KEY from the environment.
# # # # import os
# # # from dotenv import load_dotenv
# # # from langchain_openai import ChatOpenAI

# # # load_dotenv()

# # # llm = ChatOpenAI(
# # #     model="glm-5.3-flashx",
# # #     openai_api_key=os.getenv("ZAI_API_KEY"), # Must match the name in .env
# # #     openai_api_base="https://api.z.ai/api/paas/v4",
# # # )

# # # response = llm.invoke("Hello")
# # # print(response.content)


# # # # from openai import OpenAI
# # # # import os
# # # # from dotenv import load_dotenv

# # # # load_dotenv()

# # # # client = OpenAI(
# # # #     api_key=os.getenv("ZAI_API_KEY"),
# # # #     base_url="https://api.z.ai/api/paas/v4"
# # # # )

# # # # models = client.models.list()

# # # # for model in models.data:
# # # #     print(model.id)





# # import os
# # from dotenv import load_dotenv
# # from langchain_openai import ChatOpenAI

# # load_dotenv()

# # llm = ChatOpenAI(
# #     model="GLM-5.3",
# #     api_key=os.getenv("SAMBANOVA_API_KEY"),
# #     base_url="https://api.sambanova.ai/v1",
# #     temperature=0.3,
# #     max_tokens=1024
# # )

# # response = llm.invoke("Hello, explain what an AI agent is.")
# # print(response.content)



# from openai import OpenAI
# import os
# from dotenv import load_dotenv

# load_dotenv()

# client = OpenAI(
#     api_key=os.getenv("SAMBANOVA_API_KEY"),
#     base_url="https://api.sambanova.ai/v1"
# )

# models = client.models.list()

# for model in models.data:
#     print(model.id)