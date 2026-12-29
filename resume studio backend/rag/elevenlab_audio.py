from elevenlabs.client import ElevenLabs
from dotenv import load_dotenv
import os
load_dotenv()

client = ElevenLabs(api_key=os.getenv("ELEVENLABS_API_KEY"))