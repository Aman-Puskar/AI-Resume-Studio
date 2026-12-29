# resume_models.py
# Purpose: define the fields we want from a resume, with hints for the LLM

from typing import Optional
from pydantic import BaseModel, Field


class ExperienceItem(BaseModel):         # one row of the `experience` table
    company: Optional[str] = Field(None, description="Company name only")
    job_title: Optional[str] = Field(None, description="Role held at this company, usually written just below the company name")
    start_date: Optional[str] = Field(None, description="Start month and year, e.g. May 2025")
    end_date: Optional[str] = Field(None, description="End month and year, or Present")


class EducationItem(BaseModel):          # one row of the `education` table
    institution: Optional[str] = Field(None, description="College, university or school name, e.g. Galgotias University")
    degree: Optional[str] = Field(None, description="Degree or class, e.g. MBA, B.Tech, Class XII")
    score: Optional[str] = Field(None, description="CGPA or percentage exactly as written, e.g. CGPA 7.97 or 72.25%")
    year: Optional[str] = Field(None, description="Passing year or year range , eg: 2023, 1918, 2022 - 2026 = 2026")


class ResumeData(BaseModel):             # one row of `candidates` + lists for the child tables
    name: Optional[str] = None
    email: Optional[str] = None          # filled by regex in extractor.py
    phone: Optional[str] = None          # filled by regex in extractor.py
    location: Optional[str] = Field(None, description="City and state")
    job_title: Optional[str] = Field(None, description="Most recent job title; if there is no job, the headline under the name")
    total_experience_years: Optional[float] = Field(None, description="Number of years of experience stated anywhere in the resume, e.g. 'nearly 5 years' gives 5")
    summary: Optional[str] = Field(None, description="Maximum 2 sentences")
    skills: list[str] = Field([], description="All skills and tools from the skills sections, one short lowercase item each")
    experience: list[ExperienceItem] = []
    education: list[EducationItem] = []