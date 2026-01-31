from app.database import engine, Base
from app import models

# This will create tables that are defined in models but missing in DB
Base.metadata.create_all(bind=engine)
print("Tables created successfully.")
