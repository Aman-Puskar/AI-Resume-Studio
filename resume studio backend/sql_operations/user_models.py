from sql_operations.connections import Base
from sqlalchemy import Column, Integer, String, Float, Boolean, ForeignKey, DateTime, func, Date
from sqlalchemy.orm import relationship


class UserModel(Base):
    __tablename__ = "user_detail"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(100))
    username = Column(String(100), nullable=False, unique=True)
    hash_password = Column(String(255), nullable=False)
    email = Column(String(255), nullable=False, unique=True)
    role =Column(String(100), nullable=False)
    token_version = Column(Integer, default=187, nullable=False)


    resume_selections = relationship(
        "ResumeSelectionModel",
        back_populates="user",
        cascade="all, delete-orphan"
    )



class ResumeSelectionModel(Base):
    __tablename__ = "resume_selections"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(
        Integer,
        ForeignKey("user_detail.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    candidate_name = Column(String(200), nullable=True)
    job_title = Column(String(200), nullable=True)
    resume_name = Column(String(300), nullable=False)
    source_hash = Column(String(150), nullable=False, index=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

    # Link back to user
    user = relationship("UserModel", back_populates="resume_selections")



class UserSearchAnalytics(Base):
    __tablename__ = "user_search_analytics"

    user_id = Column(Integer, primary_key=True)
    date = Column(Date, primary_key=True)
    resume_search = Column(Integer, default=0)
    jd_search = Column(Integer, default=0)