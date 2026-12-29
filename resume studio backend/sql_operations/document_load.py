# document_loader.py
# Purpose: read resume PDFs from a folder, ONE at a time, even if there are thousands

from pathlib import Path
from langchain_community.document_loaders import PyMuPDFLoader   # reads a PDF page by page
# from .extractor import extract_fields
from sql_operations.connections import SessionLocal
import hashlib
from sql_operations.schemas import Candidate, Experience, Skill, Education



def check_existing_resume(file_path: str):

       with SessionLocal() as db:
        file_hash = hashlib.sha256(Path(file_path).read_bytes()).hexdigest()

        existing = db.query(Candidate).filter_by(source_hash=file_hash).first()
        if existing:
            return {
                "filename": Path(file_path).name,
                "status": "already_exists",
                "candidate_id": existing.id,
                "message": "Resume already exists in database"
            }

        return None


def list_pdfs(folder: str):
    """Return all PDF paths in the folder (and subfolders), sorted by name."""
    return sorted(Path(folder).glob("**/*.pdf"))


def load_original_resume(pdf_path) -> bytes:
    """Load the complete original PDF as binary data."""

    with open(pdf_path, "rb") as file:
        return file.read()

def load_resume_text(pdf_path) -> str:
    """Load ONE PDF and join all its pages into one text."""
    pages = PyMuPDFLoader(str(pdf_path)).load()          # one Document per page, all from this PDF
    text = "\n".join(p.page_content for p in pages)      # join the pages of THIS resume only

    if len(text.strip()) < 50:                           # almost no text means a scanned PDF
        raise ValueError("No readable text (maybe a scanned PDF)")
    return text


def iter_resumes(folder: str):
    """Go through every PDF in the folder, one by one.
    Yields (pdf_path, text). A bad PDF is reported and skipped, so the rest still run."""
    for pdf_path in list_pdfs(folder):
        try:
            existing = check_existing_resume(pdf_path)
            if existing:
                yield {
                    "type" : "existing",
                    "info" : existing['message'],
                    "text": None,
                    "pdf_path": pdf_path,
                    "candidate_id": existing['candidate_id']
                } 
                continue
                
            # yield pdf_path, load_resume_text(pdf_path)   # yield = hand over one resume, then continue
            yield {
                "type": "new",
                "info": "unique",
                "text": load_resume_text(pdf_path),
                "pdf_path": pdf_path,
                "original_resume": load_original_resume(pdf_path)
            }
        except Exception as e:
            print(f"Skipped {pdf_path.name}: {e}")       # report the problem and move on

# for pdf_path, text in iter_resumes("materials/"):
#     resume = extract_fields(text)    # the text goes straight into the field extractor
#     print(resume.model_dump_json(indent=2))

# def get_pdf_text(folder_name: str):
#     for pdf_path, text in iter_resumes(folder=folder_name):
#         return text   