from typing import Literal
from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    display_name: str | None = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TripGenerateRequest(BaseModel):
    prompt: str | None = None
    origin: str | None = None
    destination: str | None = None
    duration_days: int = Field(default=3, ge=1, le=7)
    start_date: str | None = None
    end_date: str | None = None
    budget_usd: float = Field(default=1400, ge=100)
    travelers: int = Field(default=2, ge=1, le=20)
    travel_mode: Literal["DRIVING", "TRANSIT", "WALKING", "BICYCLING"] = "DRIVING"
    interests: list[str] = Field(default_factory=list)
    food_preference: str = "Local specialties"
    accommodation_preference: str = "Boutique hotel"


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1500)
    trip_id: int | None = None
    latitude: float | None = None
    longitude: float | None = None


class FavoriteCreateRequest(BaseModel):
    place_key: str
    name: str
    category: str = "attraction"
    address: str = ""
    lat: float
    lng: float
    google_maps_uri: str | None = None
    notes: str | None = None
