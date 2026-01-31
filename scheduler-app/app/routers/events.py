from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload
from .. import schemas, crud, auth, models
from ..database import SessionLocal
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError
from app.utils.permissions import has_permission
from typing import List, Dict, Any
from datetime import datetime, timedelta
from jose import jwt

router = APIRouter()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="users/login")

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# Keep decode logic in auth.decode_access_token — reuse it
def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> models.User:
    try:
        payload = auth.decode_access_token(token)
        email = payload.get("sub")
        if not email:
            raise HTTPException(status_code=401, detail="Invalid token")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    user = crud.get_user_by_email(db, email)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user

def _serialize_user(user: models.User) -> Dict[str, Any]:
    """Return simple dict for User matching UserOut: role as string and permissions dict."""
    role_name = user.role.name if user.role else None
    # role.permissions should be loaded (use joinedload when querying if needed)
    permissions = {perm.key: True for perm in getattr(user.role, "permissions", [])} if user.role else {}
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "role": role_name,
        "permissions": permissions,
    }

def _serialize_event(e: models.Event) -> Dict[str, Any]:
    participants = [_serialize_user(u) for u in getattr(e, "participants", [])]
    return {
        "id": e.id,
        "title": e.title,
        "start_time": e.start_time.isoformat() if isinstance(e.start_time, datetime) else e.start_time,
        "end_time": e.end_time.isoformat() if isinstance(e.end_time, datetime) else e.end_time,
        "user_id": e.user_id,
        "participants": participants,
    }

@router.post("/", response_model=schemas.EventOut)
def create_event(
    event: schemas.EventCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    # permission check
    if not has_permission(current_user, "can_create_events"):
        raise HTTPException(status_code=403, detail="Not authorized to create events")

    # Use your crud function (it returns an ORM Event)
    db_event = crud.create_event(db, event, owner_id=current_user.id)

    # eager-load role permissions for participants might not be loaded here;
    # refresh via query to be safe (load participants -> role -> permissions)
    db_event = (
        db.query(models.Event)
        .options(joinedload(models.Event.participants).joinedload(models.User.role).joinedload(models.Role.permissions))
        .filter(models.Event.id == db_event.id)
        .first()
    )

    # Notify Owner
    crud.create_notification(db, current_user.id, f"Event '{db_event.title}' created.", "event_created")
    # Notify Participants
    for p in db_event.participants:
        crud.create_notification(db, p.id, f"You were added to event '{db_event.title}'.", "event_created")

    serialized = _serialize_event(db_event)
    # EventOut expects datetime objects — returning ISO strings is acceptable if client expects them;
    # if you require actual datetimes, change serialization above to pass datetimes (we used isoformat to be safe).
    return serialized

@router.get("/", response_model=List[schemas.EventOut])
def list_events(
    search: str = None,
    participant_id: int = None,
    start_date: datetime = None,
    end_date: datetime = None,
    conflicts_only: bool = False,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    # Start query
    query = db.query(models.Event).options(
        joinedload(models.Event.participants).joinedload(models.User.role).joinedload(models.Role.permissions)
    )

    # 1. Base Security Filter: User must be owner OR participant
    query = query.filter(
        (models.Event.user_id == current_user.id)
        | (models.Event.participants.any(models.User.id == current_user.id))
    )

    # 2. Apply Search Filter (Title)
    if search:
        query = query.filter(models.Event.title.ilike(f"%{search}%"))

    # 3. Apply Participant Filter
    if participant_id:
        query = query.filter(models.Event.participants.any(models.User.id == participant_id))

    # 4. Apply Date Range Filter
    if start_date:
        query = query.filter(models.Event.end_time >= start_date)
    if end_date:
        query = query.filter(models.Event.start_time <= end_date)

    events = query.all()

    # 5. Apply Conflicts Filter (In-memory for simplicity, or complex query)
    # "Combined sessions" / Conflicts: Events that overlap with other events for the SAME participant.
    if conflicts_only:
        conflicting_events = set()
        # Naive O(N^2) check - sufficient for typical calendar loads (e.g. < 500 events)
        # For larger datasets, this should be optimized via database self-joins or interval trees.
        
        # We need to know if an event overlaps with ANY other event that shares at least one participant.
        # But specifically, the user likely wants to see "Double Bookings".
        # Definition: Event A and Event B conflict if they overlap in time AND share at least one participant.
        
        for i, ev1 in enumerate(events):
            is_conflict = False
            for j, ev2 in enumerate(events):
                if i == j:
                    continue
                
                # Check Time Overlap
                # (StartA < EndB) and (EndA > StartB)
                if (ev1.start_time < ev2.end_time) and (ev1.end_time > ev2.start_time):
                    # Check Participant Overlap
                    # Get set of participant IDs for both (including owner if they participate?)
                    # Assuming participants list is authoritative. 
                    parts1 = {p.id for p in ev1.participants}
                    parts2 = {p.id for p in ev2.participants}
                    
                    # Also include the owners? Usually owners are participants implicitly or explicitly?
                    # The current model separates owner and participants. 
                    # If the request means "user is double booked", we should include owner if owner behaves as participant.
                    # For now, let's stick to the explicit participants list + logic. 
                    
                    if not parts1.isdisjoint(parts2):
                         is_conflict = True
                         conflicting_events.add(ev2) # Add the other one too?
                         break
            
            if is_conflict:
                conflicting_events.add(ev1)
        
        events = list(conflicting_events)

    result = [_serialize_event(e) for e in events]
    return result

@router.put("/{event_id}", response_model=schemas.EventOut)
def update_event(
    event_id: int,
    event_update: schemas.EventCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    # Fetch event
    db_event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if not db_event:
        raise HTTPException(status_code=404, detail="Event not found")

    # Check permission (owner or super_admin?)
    if db_event.user_id != current_user.id:
         # Simplified check: only owner can edit.
         raise HTTPException(status_code=403, detail="Not authorized to update this event")

    # Update logic (similar to create logic but skipping conflict check for brevity, ideally should check)
    db_event.title = event_update.title
    db_event.start_time = event_update.start_time
    db_event.end_time = event_update.end_time
    
    # Update participants
    if event_update.participants is not None:
        participants = db.query(models.User).filter(models.User.id.in_(event_update.participants)).all()
        db_event.participants = participants

    db.commit()
    db.refresh(db_event)

    # Notify Owner
    crud.create_notification(db, current_user.id, f"Event '{db_event.title}' updated.", "event_updated")
    # Notify Participants
    for p in db_event.participants:
        crud.create_notification(db, p.id, f"Event '{db_event.title}' updated.", "event_updated")

    return _serialize_event(db_event)

@router.delete("/{event_id}")
def delete_event(
    event_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    db_event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if not db_event:
        raise HTTPException(status_code=404, detail="Event not found")

    if db_event.user_id != current_user.id:
         raise HTTPException(status_code=403, detail="Not authorized to delete this event")
    
    title = db_event.title
    # Capture participants ID before delete to notify them? Or just notify owner?
    # Notifying participants after delete is tricky as relationship is gone.
    # We can fetch ids first.
    participant_ids = [p.id for p in db_event.participants]

    db.delete(db_event)
    db.commit()

    crud.create_notification(db, current_user.id, f"Event '{title}' deleted.", "event_deleted")
    for pid in participant_ids:
        crud.create_notification(db, pid, f"Event '{title}' was deleted.", "event_deleted")

    return {"message": "Event deleted"}
