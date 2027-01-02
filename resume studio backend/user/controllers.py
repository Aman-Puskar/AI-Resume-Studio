from user.schemas import UserSchema, LoginUserSchema, UserUpdateSchema, ResumeSelectSchema, UserAuthentication
from sqlalchemy.orm import Session, joinedload
from fastapi import HTTPException, Request, Response
from pwdlib import PasswordHash
from fastapi import status 
import asyncio
import jwt
from rag.retriever import load_retrievers
from rag.audio_schema import TextRequest
import pickle
from langchain_ollama import OllamaEmbeddings
from sql_operations.user_models import UserModel, ResumeSelectionModel
from jwt import InvalidTokenError
from datetime import datetime, timedelta
from user.settings import settings
from sql_operations.user_models import UserModel
from sqlalchemy import select, func
from pathlib import Path
from sql_operations.schemas import Candidate
from langchain_community.vectorstores import FAISS
from langchain_community.retrievers import BM25Retriever
from fastapi.responses import StreamingResponse
from rag.elevenlab_audio import client
import rag.retriever as retriever
from rag.rerank_with_score import rerank_document_withScore
from sql_operations.connections import get_db
from pydantic import BaseModel
import pymupdf
from rag.resume_score_materials import score_llm, prompt_score, score_parser
from redis_config.redis_client import redis_client, version_key, reason_key

class DescriptionRequest(BaseModel):
    description: str


FAISS_INDEX_PATH = "faiss_resume_index"
BM25_INDEX_PATH = "bm25_resume.pkl"

password_hash = PasswordHash.recommended()
def get_password_hash(password):
     return password_hash.hash(password=password)

def verify_password(plain_password, hashed_password):
      return password_hash.verify(plain_password, hashed_password)




def registerUser(body: UserSchema, db: Session):
    print(body)

    # username validation
    is_user = db.query(UserModel).filter(UserModel.username == body.username).first()
    if is_user:
        raise HTTPException(status_code=400, detail='username already exists...')

    
    # email validation
    is_email = db.query(UserModel).filter(UserModel.email == body.email).first()
    if is_email:
            raise HTTPException(status_code=400, detail='email already exists...')

    hash_password = get_password_hash(body.password)
    new_user = UserModel (
            name = body.name,
            username = body.username,
            hash_password = hash_password,
            email = body.email,
            role = body.role
            )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    
    # return {'msg', 'Registeration Done'}
    return new_user

def loginUser(body: LoginUserSchema, db: Session):
    print(body)
    user = db.query(UserModel).filter(UserModel.email == body.email).first()
    if not user:
                 raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail='Invalid email or password')

    # validate password
    if not verify_password(body.password, user.hash_password):
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail='Invalid email or password')

    # add current token version in redis
    redis_client.set(version_key(user.id), user.token_version, ex=3600)

    # now we will generate token according to the detail of the user
    exp_time = datetime.now() + timedelta(minutes=settings.EXP_TIME)   #timedelta(minutes=settings.EXP_TIME)
    token = jwt.encode(
          {
            "_id":user.id,
            "name":user.name,
           "role":user.role,
           "token_version":user.token_version,
           "exp": exp_time.timestamp()
           },
            settings.SECRET_KEY,
            algorithm=settings.ALGORITHM
            )
    # return {'msg': 'Login sucessfully'}
    return {"access_token": token}



def is_authenticated(request: Request, db: Session):
    try:
        token = request.headers.get("authorization")
        if not token:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="You are unauthorized") 
        token = token.split(" ")[-1]
        #    it will give you error if the token is expired
        data = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])     

        user_id = data.get("_id")
        token_version = data.get("token_version")

        cached_t_version = redis_client.get(version_key(user_id))
        if cached_t_version is None:
            user = db.query(UserModel).filter(UserModel.id == user_id).first()
            if not user:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="You are unauthorized, Please login again"
                )
            cached_t_version = user.token_version
            redis_client.set(version_key(user_id), cached_t_version, ex=3600)


        if int(cached_t_version) != token_version:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="You are unauthorized, Please login again."
            )

        
        user = db.query(UserModel).filter(UserModel.id == user_id).first()
        if not user:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="You are unauthorized") 
            
                
        
        print(data)
        #    return complete user data
        return user
    except InvalidTokenError :
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="You are unauthorized") 


def getMemberList(db: Session):
        try:
           statement = select(
                  UserModel.id,
                  UserModel.name,
                  UserModel.username,
                  UserModel.email,
                  UserModel.role
           )
           rows = db.execute(statement=statement).mappings().all()
           return rows
        except Exception as e:
                raise HTTPException(status_code=500, detail="Unable to fetch record. Something went wrong.")

def get_original_resume(candidate_id: int, db: Session):
       candidate = db.query(Candidate).filter(Candidate.id == candidate_id).first()
       if not candidate:
              raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail='Candidate not found')
       if not candidate.original_resume:
              raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail='Original resume not found')
       filename = Path(
        candidate.source_file.split("_", 1)[-1] or "resume.pdf"
            ).name
       return Response(
            content=candidate.original_resume,
            media_type="application/pdf",
            headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
            }
       )

def delete_user(user_id: int, db: Session):
       user = db.query(UserModel).filter(UserModel.id == user_id).first()
       if not user:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail='User not found')
       db.delete(user)
       db.commit()
       redis_client.set(reason_key(user_id), "user_deleted", ex=3600)
       redis_client.delete(version_key(user_id))

       return {
                        "status": "success",
                        "message": "User deleted successfully",
                        "user_id": user_id
                }


def update_user(user_id: int, body: UserUpdateSchema, db: Session):
       user = db.query(UserModel).filter(UserModel.id == user_id).first()
       if not user:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail='User not found')
       update_data = body.model_dump(exclude_unset=True)
       print(update_data) 
       try:
        for key, value in update_data.items():

            if key == "password":
                if not value or not value.strip():
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Password cannot be empty"
                    )

                user.hash_password = get_password_hash(value)
                user.token_version += 1 
                redis_client.set(version_key(user_id), user.token_version, ex=3600)
                redis_client.set(reason_key(user_id), "password_changed", ex=3600)

            elif key == "role":
                #   if not value or not value.strip():
                #         raise HTTPException(
                #               status_code=status.HTTP_400_BAD_REQUEST,
                #               detail="select the user"
                #         )
                  if value != user.role:
                        user.token_version += 1
                        redis_client.set(version_key(user_id), user.token_version, ex=3600)
                        redis_client.set(reason_key(user_id), "role_changed", ex=3600)
                  setattr(user, key, value)
                  

            else:
                setattr(user, key, value)

        db.commit()
        db.refresh(user)

        return {
                "message": "User updated successfully",
                "user_id": user.id
                }

       except Exception:
        db.rollback()
        raise




def delete_resume(candidate_id: int, db: Session):
    candidate = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not candidate:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail='Candidate not found')
    source_hash = candidate.source_hash
    # print(source_hash)
    embedding = OllamaEmbeddings(model="qwen3-embedding:0.6b")
    try:
        # Delete from FAISS
        vector_store = FAISS.load_local(
            FAISS_INDEX_PATH,
            embedding,
            allow_dangerous_deserialization=True
        )

        ids = [
            doc_id for doc_id, doc in vector_store.docstore._dict.items()
            if doc.metadata.get("source_hash") == source_hash
        ]

        if ids:
            vector_store.delete(ids=ids)
            vector_store.save_local(FAISS_INDEX_PATH)

        # Delete from BM25
        with open(BM25_INDEX_PATH, "rb") as f:
            bm25 = pickle.load(f)

        remaining_docs = [
            doc for doc in bm25.docs
            if doc.metadata.get("source_hash") != source_hash
        ]

        bm25 = (
            BM25Retriever.from_documents(remaining_docs, k=20)
            if remaining_docs else bm25
        )

        if not remaining_docs:
            bm25.docs = []
            bm25.vectorizer = None

        with open(BM25_INDEX_PATH, "wb") as f:
            pickle.dump(bm25, f)

        # Delete candidate and related SQL records
        db.delete(candidate)
        db.commit()
        load_retrievers()
        return {"message": "Resume deleted successfully"}

    except Exception:
        db.rollback()
        raise  


def text_to_audio(request: TextRequest):
    print('Getting the audio...')
    try:
        # Get the audio stream from ElevenLabs
        audio_stream = client.text_to_speech.convert(
            text=request.text,
            voice_id="Xb7hH8MSUJpSbSDYk0k2",
            model_id="eleven_multilingual_v2",
            output_format="mp3_44100_128",
        )
        
        return StreamingResponse(audio_stream, media_type="audio/mpeg")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


def resume_from_sourcehash(sourcehash: str, db: Session):

    candidate = db.query(Candidate).filter(
        Candidate.source_hash == sourcehash
    ).first()

    if not candidate:
        print(f"Candidate not found in MySQL: {sourcehash}")
        return None

    if not candidate.original_resume:
        print(f"Original resume missing: {candidate.name}")
        return None

    pdf_bytes = candidate.original_resume

    pdf_document = pymupdf.open(
        stream=pdf_bytes,
        filetype="pdf"
    )

    resume_text = ""

    for page in pdf_document:
        resume_text += page.get_text() + "\n"

    pdf_document.close()

    return resume_text

async def description_list_resumes(description: str, db: Session):


    # documents = retriever.hybrid_retriever.invoke(description)

    # matched_resumes = rerank_document_withScore(
    #     query=description,
    #     documents=documents
    # )

    # print("Retrieved candidates:", matched_resumes)

    # evaluated_resumes = []

    # for resume in matched_resumes:

    #     source_hash = resume.get("source_hash")

    #     # Fetch original resume from MySQL
    #     original_resume_text = resume_from_sourcehash(
    #         sourcehash=source_hash,
    #         db=db
    #     )

    #     # Skip candidates not found in MySQL
    #     if not original_resume_text:
    #         continue

    #     try:
    #         prompt = prompt_score.invoke({
    #             "description": description,
    #             "resume_data": original_resume_text
    #         })

    #         response = score_llm.invoke(prompt)

    #         parsed_response = score_parser.parse(response.content)

    #         resume["score"] = parsed_response.score
    #         resume['details'] = parsed_response.details
    #         evaluated_resumes.append(resume)

    #     except Exception as e:
    #         print(
    #             f"Error evaluating {resume.get('source')}: {e}"
    #         )
    #         continue

    # # Sort by LLM match score
    # evaluated_resumes.sort(
    #     key=lambda x: x["score"],
    #     reverse=True
    # )
    # # print(evaluated_resumes)
    # return evaluated_resumes





    # new api design 
    # import asyncio

# async def description_list_resumes(description: str, db: Session):


    documents = retriever.hybrid_retriever.invoke(description)
    matched_resumes = rerank_document_withScore(query=description, documents=documents)

    # Limit to 2 concurrent LLM calls to stay under TPM
    # semaphore = asyncio.Semaphore(3)

    async def evaluate_one(resume):
        # async with semaphore:  # Wait for a slot before calling LLM
            source_hash = resume.get("source_hash")
            original_resume_text = resume_from_sourcehash(sourcehash=source_hash, db=db)

            if not original_resume_text:
                return None

            try:
                prompt = prompt_score.invoke({
                    "description": description,
                    "resume_data": original_resume_text
                })
                response = await score_llm.ainvoke(prompt)
                print(response)
                # parsed_response = score_parser.parse(response.content)
                resume["score"] = response.score
                resume["details"] = response.details
                return resume
            except Exception as e:
                print(f"Error evaluating {resume.get('source')}: {e}")
                return None

    results = await asyncio.gather(*[evaluate_one(r) for r in matched_resumes])
    evaluated_resumes = [r for r in results if r is not None]
    evaluated_resumes.sort(key=lambda x: x["score"], reverse=True)
    return evaluated_resumes




def download_description_resume(source_hash: str, db: Session):
    candidate = db.query(Candidate).filter(
             Candidate.source_hash == source_hash
         ).first()
    if not candidate:
                   raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail='Candidate not found')
    if not candidate.original_resume:
                   raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail='Original resume not found')
    filename = Path(
             candidate.source_file.split("_", 1)[-1] or "resume.pdf"
                 ).name
    return Response(
                 content=candidate.original_resume,
                 media_type="application/pdf",
                 headers={
                 "Content-Disposition": f'attachment; filename="{filename}"'
                 }
            )


def get_resume_date_count(db: Session):
    results = (
        db.query(
            Candidate.date,
            func.count(Candidate.id).label("total_resumes"),
            func.group_concat(Candidate.source_file).label("resume_names")
        )
        .group_by(Candidate.date)
        .order_by(Candidate.date.desc())
        .all()
    )

    return {
    "upload_statistics": [
        {
            "date": date.strftime("%d-%m-%Y"),
            "total_resumes": count,
            "resume_names": [
                name.split("_", 1)[-1]
                for name in names.split(",")
            ] if names else []
        }
        for date, count, names in results
    ]
}





def save_selected_resumes(body: ResumeSelectSchema, db: Session, user: UserAuthentication):
    user_id = user["_id"]  
    existing = db.query(ResumeSelectionModel).filter(
        ResumeSelectionModel.user_id == user_id,
        ResumeSelectionModel.source_hash == body.source_hash
        ).first()
    if existing:
        return {
            "status": "exists",
            "message": "Resume already selected",
            "selection_id": existing.id
        }
    resume_selected = ResumeSelectionModel(
        user_id=user_id,
        candidate_name=body.candidate_name,
        job_title=body.job_title,
        resume_name=body.resume_name,
        source_hash=body.source_hash
    )

    try:
        db.add(resume_selected)
        db.commit()
        db.refresh(resume_selected)
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to save selection: {str(e)}"
        )

    return {
        "status": "success",
        "message": "Resume added to Interview Kit",
        # "data": resume_selected
    }


def get_selected_resumes(db: Session, user: UserAuthentication):
    user_id = user["_id"]
    rows = (
        db.query(ResumeSelectionModel)
        .filter(ResumeSelectionModel.user_id == user_id)
        .order_by(ResumeSelectionModel.created_at.desc())
        .all()
    )

    # If no records exist, return an empty list
    if not rows:
        return []

    return [
        {
            # "id": r.id,
            # "user_id": r.user_id,
            "candidate_name": r.candidate_name,
            "job_title": r.job_title,
            "resume_name": r.resume_name,
            "source_hash": r.source_hash,
            "created_at": r.created_at,
        }
        for r in rows
    ]


def delete_selected_resume(source_hash: str, db: Session, user):
    user_id = user["_id"]   # if is_authenticated returns dict
    # or: user_id = user.id  # if you switched to UserAuthentication

    deleted = db.query(ResumeSelectionModel).filter(
        ResumeSelectionModel.user_id == user_id,
        ResumeSelectionModel.source_hash == source_hash
    ).delete()

    db.commit()

    if deleted == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected resume not found for this user"
        )

    return {
        "status": "success",
        "message": "Resume removed from Interview Kit",
        "source_hash": source_hash
    }


from datetime import date
from sqlalchemy import text

def increment_user_search(db: Session, user: dict, search_type: str):
    today = date.today()

    column = "resume_search" if search_type == "resume" else "jd_search"
    db.execute(text(f"""
        INSERT INTO user_search_analytics (date, user_id, resume_search, jd_search)
        VALUES (:today, :uid, :r, :j)
        ON DUPLICATE KEY UPDATE
            {column} = {column} + 1
    """), {
        "today": today,
        "uid": user['_id'],
        "r": 1 if search_type == "resume" else 0,
        "j": 1 if search_type == "jd" else 0
    })
    db.commit()


from sql_operations.user_models import UserSearchAnalytics

def get_user_search_analytics(user_id: int, db):
    rows = (
        db.query(UserSearchAnalytics)
        .filter(UserSearchAnalytics.user_id == user_id)
        .order_by(UserSearchAnalytics.date.asc())
        .all()
    )
    return [
        {
            "date": str(r.date),
            "resume_search": r.resume_search,
            "jd_search": r.jd_search
        }
        for r in rows
    ]


def get_candidate_profile_summary(source_hash: str, db = Session):
     try:
          candidate = db.query(Candidate).options(
               joinedload(Candidate.skills),
               joinedload(Candidate.experience),
               joinedload(Candidate.education)
          ).filter(Candidate.source_hash == source_hash).first()
          profile_summary = candidate.summary
          skills = [s.skill for s in candidate.skills]
          experience = [
                    {
                        "company": e.company,
                        "job_title": e.job_title,
                        "start_date": e.start_date,
                        "end_date": e.end_date
                    }
                    for e in candidate.experience
                        ]
          return {
               "profile_summary":profile_summary,
               "skills": skills,
               "experience": experience
          }
     except Exception as e:
          raise HTTPException(status_code= 500, detail="unable to find the candidate")