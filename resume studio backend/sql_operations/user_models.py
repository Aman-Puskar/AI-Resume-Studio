from sql_operations.connections import Base
from sqlalchemy import Column, Integer, String, Float, Boolean



class UserModel(Base):
    __tablename__ = "user_detail"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(100))
    username = Column(String(100), nullable=False, unique=True)
    hash_password = Column(String(255), nullable=False)
    email = Column(String(255), nullable=False, unique=True)
    role =Column(String(100), nullable=False)
    token_version = Column(Integer, default=187, nullable=False)
