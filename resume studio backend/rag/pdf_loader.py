from langchain_community.document_loaders import DirectoryLoader, PyMuPDFLoader
from sql_operations.document_load import iter_resumes
from pathlib import Path
import hashlib
from pathlib import Path
def load_documents(folder: str):

    all_documents = []
    file_hash = None

    for item in iter_resumes(folder):

        if item["type"] == "existing":
            print(f"Resume already exists in vector database: {item['pdf_path']}")
            continue
        
        try:
            file_hash = hashlib.sha256(Path(item['pdf_path']).read_bytes()).hexdigest()


            loader = PyMuPDFLoader(str(item["pdf_path"]))
            documents = loader.load()

            all_documents.extend(documents)

        except Exception as e:
            print(f"Failed to load PDF: {e}")

    return {
        "file_hash": file_hash,
        "documents": all_documents
    }


    # loader = DirectoryLoader(
    #     folder,
    #     glob="**/*.pdf",
    #     loader_cls=PyMuPDFLoader
    #      )
    # return loader.load()

# documents = loader.load() 
# print('loaded succesfully!!!') 