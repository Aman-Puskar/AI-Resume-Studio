# main.py
# Purpose: Run the full resume processing and database insertion pipeline

from langchain_core.runnables import RunnableLambda
from sql_operations.document_load import iter_resumes
from sql_operations.extractor import extract_fields
from sql_operations.inserting_into_tables import save_resume
from sql_operations.connections import SessionLocal


# 1. Step: Folder name -> iterates and yields each resume (path, text)
def process_folder(folder_name: str):
    # results = []
    message = ""
    
    # Open a single database session for the batch
    with SessionLocal() as db:
        # iter_resumes yields (pdf_path, text) one by one
        # for pdf_path, text in iter_resumes(folder_name):
        for item in iter_resumes(folder_name):
            try:
                if item['type'] == 'existing':
                    print(f'Resume already in the sql database... , ID: {item['candidate_id']}')
                    # results.append(f'Resume already in the sql database...')
                    message = f'Resume already in the sql database...'
                    continue 

                resume_data = extract_fields(item['text'])
                original_resume = item['original_resume']
                # Step B: Save candidate and child rows to MySQL database
                saved_candidate = save_resume(db=db, data=resume_data, file_path=item['pdf_path'], original_resume=original_resume)
                
                print(f"Successfully processed & saved: {saved_candidate.name} (ID: {saved_candidate.id})")
                # results.append(f'Successfully uploaded into sql database...')
                message = f'Successfully uploaded into sql database...'

                
            except Exception as e:
                print(f"Failed to process {item['pdf_path'].name}: {e}")
                
    return message


# 2. Wrap it into a simple LangChain Runnable
chain_sql = RunnableLambda(process_folder)

# if __name__ == "__main__":
#     # Pass your resumes folder name here
#     folder_to_scan = "materials"
    
#     print(f"Starting Sql pipeline on folder: '{folder_to_scan}'...")
#     chain_sql.invoke(folder_to_scan)
#     print("Sql Pipeline execution completed.")