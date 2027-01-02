# # create_tables.py
# # Purpose: create the tables from the classes (existing tables are skipped)

# from connections import Base, engine
# from user_models import   UserModel, ResumeSelectionModel                        # import so Base knows the table classes

# Base.metadata.create_all(engine)           # creates only the missing tables
# print("Tables are ready")

# create_tables.py
from sql_operations.connections import Base, engine
from sql_operations.user_models import UserModel, ResumeSelectionModel, UserSearchAnalytics   # ✅ must import both classes

Base.metadata.create_all(engine)
print("Tables are ready")