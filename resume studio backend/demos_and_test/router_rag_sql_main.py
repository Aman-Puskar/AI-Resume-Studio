from router_main import answer_question

for q in ["how many candidates have more than 5 years of experience",
           "which application is best for AI Engineer role?"]:
    response = answer_question(q)
    print(response)