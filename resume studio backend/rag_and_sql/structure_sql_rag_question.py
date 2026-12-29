from pydantic import BaseModel, Field
from typing import Annotated
from typing import Optional
from pydantic import BaseModel, Field

class QueryDecomposition(BaseModel):
    database_lookup_task: Optional[str] = Field(
        default=None,
        description="A plain-English instruction describing which candidates or facts to filter from the structured records. Must be a normal English sentence, or null if not needed."
    )
    resume_analysis_task: Optional[str] = Field(
        default=None,
        description="A plain-English instruction describing what to read, summarize, or evaluate from the resume documents. Must be a normal English sentence, or null if not needed."
    )