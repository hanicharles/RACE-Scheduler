


import sys
import os

# Ensure the current directory is in sys.path so 'app' module can be found if run directly
sys.path.append(os.path.join(os.path.dirname(__file__), ".."))

from app.database import Base, engine
from app import models
from sqlalchemy import text

def init():
    print("Connecting to database...")
    try:
        # Try to connect
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        print("Connection successful.")
    except Exception as e:
        print(f"Connection failed: {e}")
        return

    print("Creating tables...")
    Base.metadata.create_all(bind=engine)
    print("Tables created successfully.")

if __name__ == "__main__":
    init()

