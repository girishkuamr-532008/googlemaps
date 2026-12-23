from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from adk_agent import chat_with_maps_grounding, generate_itinerary_json
from auth import create_access_token, get_current_user, hash_password, verify_password
from database import get_db
from models import ConversationMessage, FavoritePlace, Trip, User
from schemas import ChatRequest, FavoriteCreateRequest, LoginRequest, RegisterRequest, TripGenerateRequest

app = FastAPI(title="Google Maps AI API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/auth/register")
def register(body: RegisterRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == body.email).first():
        raise HTTPException(status_code=409, detail="Email already registered")
    user = User(email=body.email, password_hash=hash_password(body.password), display_name=body.display_name)
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"access_token": create_access_token(user.id, user.email), "token_type": "bearer"}


@app.post("/auth/login")
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    return {"access_token": create_access_token(user.id, user.email), "token_type": "bearer"}


@app.post("/trips/generate")
def generate_trip(body: TripGenerateRequest):
    itinerary = generate_itinerary_json(body.model_dump())
    return {"itinerary": itinerary}


@app.post("/chat")
def chat(body: ChatRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    result = chat_with_maps_grounding(body.message, body.latitude, body.longitude)
    db.add(ConversationMessage(user_id=user.id, trip_id=body.trip_id, role="user", content=body.message, places=[]))
    db.add(ConversationMessage(user_id=user.id, trip_id=body.trip_id, role="assistant", content=result["reply"], places=[]))
    db.commit()
    return result


@app.get("/trips")
def list_trips(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"trips": db.query(Trip).filter(Trip.user_id == user.id).order_by(Trip.updated_at.desc()).all()}


@app.get("/favorites")
def list_favorites(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"favorites": db.query(FavoritePlace).filter(FavoritePlace.user_id == user.id).all()}


@app.post("/favorites")
def add_favorite(body: FavoriteCreateRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    fav = FavoritePlace(user_id=user.id, **body.model_dump())
    db.add(fav)
    db.commit()
    db.refresh(fav)
    return {"favorite": fav}
