from langchain_core.runnables import RunnableParallel,  RunnableLambda
from sql_operations.pipeline_sql import chain_sql
from pipeline_rag import chain_rag

def message(data):
    return {
        "message_sql": data["sql_msg"],
        "message_rag": data["rag_msg"]
    }

rag_sql_chain = RunnableParallel(
    {
        "sql_msg": chain_sql,
        "rag_msg": chain_rag
    }
    
)
message_chain = RunnableLambda(message)
final_chain = rag_sql_chain | message_chain
# print("Running ingest all ....")
# result = final_chain.invoke("test")
# print(result)