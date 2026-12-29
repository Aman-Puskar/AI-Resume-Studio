from sql_operations.connections import SessionLocal
from sqlalchemy import text, select
from pathlib import Path
from sql_operations.schemas import Candidate
db = SessionLocal()
# sql_query = "select source_file, name, email, job_title from candidates"
statement = select(Candidate.source_file, Candidate.name, Candidate.email, Candidate.job_title, Candidate.job_title)


rows = db.execute(statement=statement).mappings().all()
# print(result)
# rows = result.mappings().all()
# print(rows[0]['source_file'].split("_", 1)[-1])
# for row in rows:
#     pdf_name = Path(row["source_file"]).name.split("_", 1)[-1]
#     print(pdf_name)
# for row in rows[0]:
#     print(row)
response_data = [
    {
        "Resume name": row["source_file"].split("_", 1)[-1],
        "Candidate name": row["name"],
        "Email": row["email"],
        "Job title": row["job_title"]
    }
    for row in rows
]

# return response_data
print(response_data[0])