import json
import os
from google import genai
from google.adk.agents import LlmAgent

MODEL_NAME = os.getenv("GEMINI_MODEL", "gemini-helium")

# Google ADK Agent Definition for multi-turn road trip orchestration
travel_planner_agent = LlmAgent(
    name="google_maps_ai_planner",
    model=MODEL_NAME,
    description="Intelligent travel planning and road trip recommendation agent.",
    instruction=(
        "You are Google Maps AI. Build geographically coherent road trip itineraries "
        "respecting origin, destination, duration, budget, travelers, dining, and lodging preferences. "
        "Ground place recommendations using Google Maps services and never fabricate URLs or ratings."
    ),
)


def _get_client() -> genai.Client:
    return genai.Client(api_key=os.environ["GEMINI_API_KEY"])


def generate_itinerary_json(payload: dict) -> dict:
    client = _get_client()
    prompt = json.dumps(payload)
    interaction = client.interactions.create(
        model=MODEL_NAME,
        input=f"Create a structured JSON day-by-day road trip itinerary for: {prompt}",
        system_instruction=travel_planner_agent.instruction,
        response_format={"type": "text", "mime_type": "application/json"},
        store=False,
    )
    return json.loads(interaction.output_text or "{}")


def chat_with_maps_grounding(message: str, lat: float | None = None, lng: float | None = None) -> dict:
    client = _get_client()
    maps_tool: dict = {"type": "google_maps"}
    if lat is not None and lng is not None:
        maps_tool["latitude"] = lat
        maps_tool["longitude"] = lng

    interaction = client.interactions.create(
        model=MODEL_NAME,
        input=message,
        system_instruction=travel_planner_agent.instruction,
        tools=[maps_tool],
        store=False,
    )
    return {"reply": interaction.output_text or "", "steps": [s.model_dump() for s in (interaction.steps or [])]}
