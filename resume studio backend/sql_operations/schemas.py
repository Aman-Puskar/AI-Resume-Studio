# schemas.py
# Purpose: define the 4 tables as Python classes

from sqlalchemy import Column, Integer, String, Float, Text, ForeignKey, Date, func
from sqlalchemy.orm import relationship
from sql_operations.connections import Base

from sqlalchemy.dialects.mysql import MEDIUMBLOB


class Candidate(Base):                     # main table: one row per resume
    __tablename__ = "candidates"

    id = Column(Integer, primary_key=True, autoincrement=True)
    date = Column(Date, server_default=func.current_date(), nullable=False)
    name = Column(String(200))
    email = Column(String(200))
    phone = Column(String(50))
    location = Column(String(150))
    job_title = Column(String(200))
    total_experience_years = Column(Float, nullable=True)   # NULL if not stated
    summary = Column(Text)
    source_file = Column(String(300))
    source_hash = Column(String(64), unique=True)           # prevents duplicate uploads
    original_resume = Column(MEDIUMBLOB, nullable=True)

    # links to child tables; deleting a candidate deletes their child rows too
    experience = relationship("Experience", back_populates="candidate", cascade="all, delete-orphan")
    skills = relationship("Skill", back_populates="candidate", cascade="all, delete-orphan")
    education = relationship("Education", back_populates="candidate", cascade="all, delete-orphan")


class Experience(Base):                    # one row per job
    __tablename__ = "experience"

    id = Column(Integer, primary_key=True, autoincrement=True)
    candidate_id = Column(Integer, ForeignKey("candidates.id", ondelete="CASCADE"))
    company = Column(String(200))
    job_title = Column(String(200))
    start_date = Column(String(30))
    end_date = Column(String(30))

    candidate = relationship("Candidate", back_populates="experience")


class Skill(Base):                         # one row per skill
    __tablename__ = "skills"

    id = Column(Integer, primary_key=True, autoincrement=True)
    candidate_id = Column(Integer, ForeignKey("candidates.id", ondelete="CASCADE"))
    skill = Column(String(150))

    candidate = relationship("Candidate", back_populates="skills")


class Education(Base):                     # one row per education entry
    __tablename__ = "education"

    id = Column(Integer, primary_key=True, autoincrement=True)
    candidate_id = Column(Integer, ForeignKey("candidates.id", ondelete="CASCADE"))
    institution = Column(String(300))
    degree = Column(String(200))
    score = Column(String(50))
    year = Column(String(20))

    candidate = relationship("Candidate", back_populates="education")