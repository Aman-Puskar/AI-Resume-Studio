# db_loader.py
# Purpose: save extracted ResumeData into the database

import hashlib
from pathlib import Path
from sqlalchemy.orm import Session
from sql_operations.resumes_models import ResumeData
from sql_operations.schemas import Candidate, Experience, Skill, Education


def cut(value, size):
    """Trim a text value to the column size, so MySQL never rejects it."""
    return value[:size] if value else None


def save_resume(db: Session, data: ResumeData, file_path: str, original_resume:bytes) -> Candidate:
    # SHA-256 hash of the file, to prevent duplicate uploads
    file_hash = hashlib.sha256(Path(file_path).read_bytes()).hexdigest()

    existing = db.query(Candidate).filter_by(source_hash=file_hash).first()
    if existing:
        # return {"message":f'record already existing {existing}'}
        return existing

    candidate = Candidate(
        name=cut(data.name, 200),
        email=cut(data.email, 200),
        phone=cut(data.phone, 50),
        location=cut(data.location, 150),
        job_title=cut(data.job_title, 200),
        total_experience_years=data.total_experience_years,
        summary=data.summary,
        source_file=Path(file_path).name,
        source_hash=file_hash,
        original_resume = original_resume,
        experience=[
            Experience(
                company=cut(e.company, 200),
                job_title=cut(e.job_title, 200),
                start_date=cut(e.start_date, 50),
                end_date=cut(e.end_date, 50),
            )
            for e in data.experience
        ],
        skills=[Skill(skill=cut(s, 150)) for s in data.skills],
        education=[
            Education(
                institution=cut(e.institution, 300),
                degree=cut(e.degree, 200),
                score=cut(e.score, 100),
                year=cut(e.year, 50),
            )
            for e in data.education
        ],
    )

    try:
        db.add(candidate)
        db.commit()
        db.refresh(candidate)
        return candidate
    except Exception:
        db.rollback()        
        raise                