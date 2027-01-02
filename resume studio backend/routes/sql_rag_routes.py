from fastapi import APIRouter, Depends, status, Request
from sqlalchemy.orm import Session
from pathlib import Path
from uuid import uuid4
from sql_operations.connections import get_db
from fastapi import FastAPI, File, HTTPException, UploadFile, Query
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import text, select
from sql_operations.schemas import Candidate
from sql_operations.connections import SessionLocal
# Change this import to the module where your combined SQL + RAG pipeline lives.
# The imported object must accept a folder path, e.g. processing_chain.invoke("test").
from ingest_all import final_chain
from fastapi.middleware.cors import CORSMiddleware
from router_main import answer_question
from user.schemas import UserSchema, UserResponseSchema,LoginUserSchema, UserUpdateSchema, UserAuthentication, ResumeSelectSchema, ResumeSelectResponseSchema
from user import controllers
from rag.audio_schema import TextRequest
from user.require_role import require_role
from user.helpers import is_authenticated

from pydantic import BaseModel

class DescriptionRequest(BaseModel):
    description: str

class SourceHashRequest(BaseModel):
    source_hash : str

BASE_DIR = Path(__file__).resolve().parent.parent
UPLOAD_DIR = BASE_DIR / "test"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
def run_pipeline(folder_path: str):
    """Run the existing SQL + RAG pipeline for the uploaded PDF folder."""
    return final_chain.invoke(folder_path)

sql_rag_route = APIRouter()
user_routes = APIRouter(prefix="/user")


@sql_rag_route.post("/upload")
async def upload_resume(file: UploadFile = File(...),user: UserAuthentication = Depends(require_role("admin"))):
    # Basic file validation
    if not file.filename or Path(file.filename).suffix.lower() != ".pdf":
        raise HTTPException(status_code=400, detail="Please upload a PDF file.")

    # Use a unique stored filename to avoid overwriting files with the same name.
    safe_filename = Path(file.filename).name
    stored_filename = f"{uuid4().hex}_{safe_filename}"
    destination = UPLOAD_DIR / stored_filename

    try:
        # Save the uploaded PDF into the test folder.
        file_bytes = await file.read()
        if not file_bytes:
            raise HTTPException(status_code=400, detail="The uploaded PDF is empty.")

        destination.write_bytes(file_bytes)

        # Wait until both pipeline branches finish before returning the response.
        pipeline_result = await run_in_threadpool(
            run_pipeline, str(UPLOAD_DIR)
        )

        return {
            "status": "uploaded",
            "message": "PDF saved and processing pipeline completed.",
            "filename": safe_filename,
            "stored_filename": stored_filename,
            "saved_to": str(destination),
            "pipeline_result": pipeline_result,
        }

    except HTTPException:
        # Preserve intentional HTTP errors.
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"PDF was saved, but pipeline processing failed: {exc}",
        ) from exc
    finally:
        await file.close()

        if destination.exists():
            destination.unlink()
            print(f"Deleted temporary PDF: {destination.name}")


@sql_rag_route.get("/chat")
def get_response(message: str = Query(..., min_length=2, max_length=300),user: UserAuthentication = Depends(is_authenticated)) ->dict:

    try:
         answer = answer_question(message)
    except Exception as e:
        print("Error", e)
        if "429" in str(e) or "RESOURCE_EXHAUSTED" in str(e):
            raise HTTPException(
                status_code=429,
                detail="The assistant is busy right now. Please try again in a minute.",
            )
        raise HTTPException(status_code=500, detail="Something went wrong. Please try again.")
    
    return answer


@sql_rag_route.get("/allrecords")
def get_all_uploaded_resumes(user: UserAuthentication = Depends(is_authenticated)):
    try:
        with SessionLocal() as db:
            statement = select(
                                Candidate.id,
                                Candidate.date,
                                Candidate.source_file, 
                                Candidate.name, 
                                Candidate.source_hash,
                                Candidate.email, 
                                Candidate.job_title
                                )
            rows = db.execute(statement=statement).mappings().all()

            response_data = [
                        {   "Candidate ID": row['id'],
                            "Date": row['date'].strftime("%d-%m-%Y"),
                            "Candidate name": row["name"],
                            "Resume name": row["source_file"].split("_", 1)[-1],
                            "Source hash": row["source_hash"],
                            "Email": row["email"],
                            "Job title": row["job_title"]
                        }
                        for row in rows
                    ]
            return response_data
    except Exception as e:
        raise HTTPException(status_code=500, detail="Unable to fetch record. Something went wrong.")
        


@user_routes.post("/register",response_model=UserResponseSchema, status_code=status.HTTP_201_CREATED)
def register_user(body: UserSchema, db: Session=Depends(get_db),user: UserAuthentication = Depends(require_role("admin"))):
    return controllers.registerUser(body=body, db=db)



@user_routes.post("/login", status_code=status.HTTP_200_OK)
def login_user(body: LoginUserSchema, db: Session=Depends(get_db)):
    return controllers.loginUser(body=body, db=db)


@user_routes.get("/is_auth",response_model=UserResponseSchema, status_code=status.HTTP_200_OK)
def is_auth(request: Request, db: Session=Depends(get_db)):
    return controllers.is_authenticated(request=request, db=db)


@user_routes.get("/member_list", status_code=status.HTTP_200_OK)
def member_list(db: Session=Depends(get_db), user: UserAuthentication = Depends(is_authenticated)):
    return controllers.getMemberList(db=db)

@user_routes.delete('/delete/{user_id}')
def delete_user(user_id: int, db: Session=Depends(get_db),user: UserAuthentication = Depends(require_role("admin"))):
    return controllers.delete_user(user_id=user_id, db=db)

@sql_rag_route.get("/download_resume/{candidate_id}")
def download_original_resume(candidate_id: int, db: Session=Depends(get_db),user: UserAuthentication = Depends(is_authenticated)):
    return controllers.get_original_resume(candidate_id=candidate_id, db=db)

@sql_rag_route.delete('/delete_resume/{candidate_id}')
def delete_resume(candidate_id: int, db: Session=Depends(get_db),user: UserAuthentication = Depends(require_role("admin"))):
    return controllers.delete_resume(candidate_id=candidate_id, db=db)

@user_routes.put('/update_user/{user_id}')
def update_user_details(user_id: int, body: UserUpdateSchema, db: Session=Depends(get_db),user: UserAuthentication = Depends(require_role("admin"))):
    return controllers.update_user(user_id=user_id, body= body, db=db)

@sql_rag_route.post('/audio/generate_audio')
def text_to_audio(request: TextRequest, user: UserAuthentication = Depends(is_authenticated)):
    return controllers.text_to_audio(request=request)


@sql_rag_route.post('/description')
async def description_list_resumes(description: DescriptionRequest, db: Session=Depends(get_db),user: UserAuthentication = Depends(is_authenticated)):
    return await controllers.description_list_resumes(description=description.description, db=db)

@sql_rag_route.get('/download/description_resume')
def download_description_resume(source_hash: str, db: Session=Depends(get_db), user: UserAuthentication = Depends(is_authenticated)):
    return controllers.download_description_resume(source_hash=source_hash, db=db)

@sql_rag_route.get('/uploaded/date_count')
def get_uploaded_resume_count(db: Session=Depends(get_db), user: UserAuthentication = Depends(is_authenticated)):
    return controllers.get_resume_date_count(db=db)

@user_routes.post('/save_resume')
def save_select_resumes(body: ResumeSelectSchema,db: Session=Depends(get_db), user: UserAuthentication = Depends(is_authenticated)):
    return controllers.save_selected_resumes(body=body,db=db, user=user)

@user_routes.get('/list_selected_resume')
def get_selected_resumes(db: Session=Depends(get_db), user: UserAuthentication = Depends(is_authenticated)):
    return controllers.get_selected_resumes(db=db, user= user)

@user_routes.delete('/delete_selected_resume/{source_hash}')
def delete_selected_resume(source_hash: str, db: Session=Depends(get_db), user: UserAuthentication = Depends(is_authenticated)):
    return controllers.delete_selected_resume(source_hash=source_hash, db=db, user=user)


@user_routes.post('/search_resume_count')
def search_resume_count(db: Session=Depends(get_db), user: UserAuthentication = Depends(is_authenticated)):
    return controllers.increment_user_search(db=db, user=user, search_type="resume")

@user_routes.post('/jd_search_count')
def search_resume_count(db: Session=Depends(get_db), user: UserAuthentication = Depends(is_authenticated)):
    return controllers.increment_user_search(db=db, user=user, search_type="jd_search")

@user_routes.get("/analytics/searches")
def my_search_analytics(db=Depends(get_db), user=Depends(is_authenticated)):
    return controllers.get_user_search_analytics(user["_id"], db)

@user_routes.get("/candidate/profile-summary/{source_hash}")
def get_candidate_profile_summary(source_hash: str, db=Depends(get_db), user=Depends(is_authenticated)):
    return controllers.get_candidate_profile_summary(source_hash=source_hash, db=db)