
import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), ".."))

from app.database import SessionLocal
from app import models

def check_user(email):
    db = SessionLocal()
    user = db.query(models.User).filter(models.User.email == email).first()
    if user:
        print(f"✅ User found: {user.email} (ID: {user.id})")
    else:
        print(f"❌ User NOT found: {email}")
    db.close()

if __name__ == "__main__":
    check_user("cnayakabk@gmail.com")
