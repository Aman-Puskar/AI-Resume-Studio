from pydantic import BaseModel, Field
from typing import Annotated, Literal, Optional

class UserSchema(BaseModel):

    name : Annotated[str, Field(description='name of the user')]
    username : Annotated[str, Field(description='username of the user')]
    password : Annotated[str, Field(description='')]
    email : Annotated[str, Field(description='email of the user')]
    role : Annotated[Literal['admin', 'user'], Field(description='provide the role of the user either admin or user')]
    # token_version = Column(Integer, default=1, nullable=False)




class UserResponseSchema(BaseModel):
    id : Annotated[int, Field(description='id of the user')]
    name : Annotated[str, Field(description='name of the user')]
    username : Annotated[str, Field(description='username of the user')]
    email : Annotated[str, Field(description='email of the user')]
    role : Annotated[Literal['admin', 'user'], Field(description='provide the role of the user either admin or user')]


class LoginUserSchema(BaseModel):
    email : Annotated[str, Field(description='email of the user')]
    password : Annotated[str, Field(description='')]

class UserUpdateSchema(BaseModel):
    name: Optional[str] = Field(None, description="Name of the user")
    username: Optional[str] = Field(None, description="Username of the user")
    password: Optional[str] = Field(None, description="Password of the user")
    email: Optional[str] = Field(None, description="Email of the user")
    role: Optional[Literal['admin', 'user']] = Field(
        None,
        description="Role of the user"
    )


class UserAuthentication(BaseModel):
    id : int
    name: str
    role: str


class ResumeSelectSchema(BaseModel):
    # user_id: int
    candidate_name: str
    job_title: str
    resume_name: str
    source_hash: str

class ResumeSelectResponseSchema(BaseModel):
    candidate_name: str
    job_title: str
    resume_name: str
    souce_hash: str