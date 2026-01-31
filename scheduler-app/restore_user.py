
import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), ".."))

from app.database import SessionLocal
from app import models, auth

def restore():
    print("🔧 Restoring user...")
    db = SessionLocal()
    email = "cnayakabk@gmail.com"
    
    # Check if exists (paranoia)
    existing = db.query(models.User).filter(models.User.email == email).first()
    if existing:
        print("User already exists!")
        return

    # Get role
    role = db.query(models.Role).filter(models.Role.name == "user").first()
    if not role:
        # Fallback to admin or create user role if missing?
        # seed_db should have created it.
        role = db.query(models.Role).filter(models.Role.name == "admin").first()
        if not role:
            print("❌ No roles found! Run seed_db.py first.")
            return

    password = "password123"
    hashed = auth.get_password_hash(password)
    
    new_user = models.User(
        email=email,
        name="Chalukya",
        hashed_password=hashed,
        role=role
    )
    
    db.add(new_user)
    db.commit()
    print(f"✅ User restored: {email}")
    print(f"🔑 Password: {password}")
    
    db.close()

if __name__ == "__main__":
    restore()
