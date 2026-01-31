from pydantic import BaseModel, EmailStr
from datetime import datetime
from typing import List, Optional, Dict

# ─────────────── Permission Schema ─────────────── #

class UserPermissions(BaseModel):
    can_create_users: bool = False
    can_create_events: bool = False

    class Config:
        from_attributes = True


# ─────────────── Forgot/Reset Password Schemas ─────────────── #

class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str
    confirm_password: str


# ─────────────── User Schemas ─────────────── #

class UserBase(BaseModel):
    email: EmailStr
    name: str

    class Config:
        from_attributes = True


class UserCreate(UserBase):
    password: str
    role: str = "user"
    can_create_events: Optional[bool] = False
    can_create_users: Optional[bool] = False


class RoleOut(BaseModel):
    name: str
    class Config:
        from_attributes = True


class UserOut(UserBase):
    id: int
    role: Optional[str] = None
    permissions: Dict[str, bool] = {}

    class Config:
        from_attributes = True

    @classmethod
    def from_orm(cls, obj):
        # Convert nested Role object to string safely
        role_name = obj.role.name if hasattr(obj.role, "name") else obj.role
        return cls(
            id=obj.id,
            email=obj.email,
            name=obj.name,
            role=role_name,
            permissions=obj.permissions if hasattr(obj, "permissions") else {}
        )



class UserProfileOut(UserOut):
    created_at: Optional[datetime] = None
    total_events_created: int = 0
    upcoming_sessions: int = 0
    completed_sessions: int = 0

    class Config:
        from_attributes = True

# ─────────────── Token Schemas ─────────────── #

class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    email: Optional[str] = None


# ─────────────── Event Schemas ─────────────── #

class EventBase(BaseModel):
    title: str
    start_time: datetime
    end_time: datetime

    class Config:
        from_attributes = True


class EventCreate(EventBase):
    participants: Optional[List[int]] = []


class EventOut(EventBase):
    id: int
    user_id: int
    participants: List[UserOut] = []

    class Config:
        from_attributes = True

    @classmethod
    def from_orm(cls, obj):
        # Manually convert participants to UserOut properly
        participants = []
        for p in getattr(obj, "participants", []):
            participants.append(UserOut.from_orm(p))

        return cls(
            id=obj.id,
            title=obj.title,
            start_time=obj.start_time,
            end_time=obj.end_time,
            user_id=obj.user_id,
            participants=participants
        )


# ─────────────── Update Permission Schema ─────────────── #

class UserPermissionUpdate(BaseModel):
    role: str
    can_create_users: bool
    can_create_events: bool


# ─────────────── Invite User Schema ─────────────── #

class UserInvite(BaseModel):
    email: EmailStr
    role: str
    can_create_events: Optional[bool] = False
    can_create_users: Optional[bool] = False

    class Config:
        from_attributes = True

# ─────────────── Notification Schemas ─────────────── #

class NotificationBase(BaseModel):
    message: str
    type: str

class NotificationCreate(NotificationBase):
    pass

class NotificationOut(NotificationBase):
    id: int
    user_id: int
    is_read: bool
    created_at: datetime

    class Config:
        from_attributes = True
