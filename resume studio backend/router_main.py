from router import route_question
from sql_operations.sql_agent import ask_agent
from rag.generate_answers import get_answer
from rag_and_sql.pipeline import get_seperate_questions
from rag.general_answers import general_answer
def answer_question(question: str) -> dict:
    route = route_question(question)                

    if route == "sql":                              
        print("Entering SQL pipeline...")
        out = ask_agent(question)                    
        # return {"route": "sql","question":question, "answer": out["answer"], "sql": out["sql"]}
        source = "SQL database"
        follow_up_questions=out['follow_up_questions']
        resumes = out['resumes']
        if not out['answer'] or out['answer'] == None:
            response = get_answer(question)
            out['answer'] = response.answer
            source = "Vector database"
            follow_up_questions = response.followup_questions
            resumes = response.resumes
        return {"route": source, "question":question, 'follow_up_questions': follow_up_questions ,"answer": out['answer'], 'sql_query': out['sql_query'], "resumes": resumes}

    elif route == "rag_and_sql":
        sql_and_rag_answers = []
        seen = set()
        all_resumes = []
        answer_dict = {}
        print("Entering RAG and SQL pipeline")
        sql_rag_question = get_seperate_questions(question=question)
        if sql_rag_question.database_lookup_task and sql_rag_question.resume_analysis_task:
            sql_answer = ask_agent(sql_rag_question.database_lookup_task)
            sql_follow_up_questions = sql_answer['follow_up_questions']
            sql_resumes = sql_answer['resumes']

            sql_and_rag_answers.append(sql_answer['answer'])

            rag_answer = get_answer(sql_rag_question.resume_analysis_task)
            rag_follow_up_questions = rag_answer.followup_questions
            rag_resumes = rag_answer.resumes
            sql_and_rag_answers.append(rag_answer.answer)

            for resume in sql_resumes + rag_resumes:
                # Get the hash (the only key in the dict)
                source_hash = next(iter(resume))
                
                if source_hash not in seen:
                    seen.add(source_hash)
                    all_resumes.append(resume)
                
            answer_dict = {
            'route': ' SQL and Vector database',
            'question': question,
            'answers': sql_and_rag_answers,
            'resumes': all_resumes,
            'follow_up_questions': sql_follow_up_questions[:1]+rag_follow_up_questions[:2]
                }
        else:
            response = get_answer(question)
            answer_dict = {
                        'route': 'SQL -> Vector database',
                        'question': question,
                        'answers': response.answer,
                        'resumes': response.resumes,
                        'follow_up_questions':response.followup_questions
                            }

        return answer_dict

    elif route == "general":
        print("Entering General pipeline...")

        response = general_answer(question=question)
        return {"route" : "General",'follow_up_questions':"", "question":question, "answer": response, "resumes":""}
        

    print("Entering RAG pipeline...")
    response = get_answer(question)
    print(response.resumes)
    return {"route" : "Vector database",'follow_up_questions':response.followup_questions, "question":question, "answer": response.answer, "resumes":response.resumes}

