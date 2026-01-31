
import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), ".."))

from app.database import SessionLocal
from app import models
from passlib.context import CryptContext

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def verify_admin():
    db = SessionLocal()
    user = db.query(models.User).filter(models.User.email == "admin@example.com").first()
    if not user:
        print("❌ Admin user not found!")
    else:
        print(f"✅ Admin user found: {user.email}")
        if pwd_context.verify("admin123", user.hashed_password):
            print("✅ Password 'admin123' works!")
        else:
            print("❌ Password 'admin123' failed!")
            # Try to see if it's double hashed or something weird? Unlikely.
            
    db.close()

if __name__ == "__main__":
    verify_admin()
