
import sys
import os
from datetime import datetime

# Ensure the current directory is in sys.path so 'app' module can be found
sys.path.append(os.path.join(os.path.dirname(__file__), ".."))

from app.database import SessionLocal, engine, Base
from app import models

def seed():
    print("🌱 Seeding database...")
    db = SessionLocal()

    try:
        # 1. Define Permissions
        permissions_data = [
            {"key": "can_create_events", "description": "Allows creating new events"},
            {"key": "can_manage_users", "description": "Allows managing users and roles"},
        ]

        perms = {}
        for p_data in permissions_data:
            perm = db.query(models.Permission).filter(models.Permission.key == p_data["key"]).first()
            if not perm:
                print(f"   Creating permission: {p_data['key']}")
                perm = models.Permission(key=p_data["key"], description=p_data["description"])
                db.add(perm)
            else:
                print(f"   Permission exists: {p_data['key']}")
            perms[p_data["key"]] = perm
        
        db.commit() # Commit to get IDs if needed, though objects are attached

        # 2. Define Roles
        roles_data = [
            {
                "name": "user",
                "permissions": ["can_create_events"]
            },
            {
                "name": "admin",
                "permissions": ["can_create_events", "can_manage_users"]
            },
            {
                "name": "super_admin",
                "permissions": ["can_create_events", "can_manage_users"]
            }
        ]

        for r_data in roles_data:
            role = db.query(models.Role).filter(models.Role.name == r_data["name"]).first()
            if not role:
                print(f"   Creating role: {r_data['name']}")
                role = models.Role(name=r_data["name"])
                db.add(role)
            else:
                print(f"   Role exists: {r_data['name']}")
            
            # Update permissions for the role
            # We clear existing and re-add to ensure state matches definitions
            # (Or just add missing ones. Re-adding is safer for idempotent updates if definitions change)
            
            # Current permissions for this role
            current_perms = {p.key for p in role.permissions}
            
            for p_key in r_data["permissions"]:
                if p_key in perms:
                    perm_obj = perms[p_key]
                    if perm_obj not in role.permissions:
                         print(f"     -> Adding permission {p_key} to role {r_data['name']}")
                         role.permissions.append(perm_obj)
        
        
        db.commit()

        # 3. Create Default User (if not exists)
        default_email = "admin@example.com"
        default_user = db.query(models.User).filter(models.User.email == default_email).first()
        if not default_user:
            print(f"   Creating default user: {default_email}")
            from passlib.context import CryptContext
            pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
            hashed_pw = pwd_context.hash("admin123")
            
            admin_role = db.query(models.Role).filter(models.Role.name == "admin").first()
            new_user = models.User(
                email=default_email,
                name="System Admin",
                hashed_password=hashed_pw,
                role=admin_role,
                created_at=datetime.utcnow()
            )
            db.add(new_user)
            db.commit()
            print(f"   ✅ Default user created. Login with: {default_email} / admin123")
        else:
            print(f"   Default user exists: {default_email}")

        print("✅ Seeding complete.")

    except Exception as e:
        import traceback
        print(f"❌ Error seeding database: {e}")
        traceback.print_exc()
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    seed()
