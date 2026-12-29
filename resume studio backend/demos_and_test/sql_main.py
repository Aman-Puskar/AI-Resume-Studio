# test_agent.py
from sql_operations.sql_agent import ask_agent

for q in ["what is aman puskar qualification"]:
    out = ask_agent(q)
    print("\nQ:", out["question"])
    print("SQL:", out["sql"])
    print("ANSWER:", out["answer"])