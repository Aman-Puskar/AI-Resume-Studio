# create_tables.py
# Purpose: create the tables from the classes (existing tables are skipped)

from sql_operations.connections import Base, engine
from sql_operations.user_models import   UserModel                         # import so Base knows the table classes

Base.metadata.create_all(engine)           # creates only the missing tables
print("Tables are ready")