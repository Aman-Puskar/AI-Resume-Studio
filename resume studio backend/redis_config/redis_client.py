import os
import redis
from dotenv import load_dotenv

load_dotenv()
redis_host = os.getenv("REDIS_HOST")
redis_port = os.getenv("REDIS_PORT")
redis_client = redis.Redis(
    host=os.getenv("REDIS_HOST", redis_host),
    port=int(os.getenv("REDIS_PORT", redis_port)),
    db=0,
    decode_responses=True
)

def version_key(user_id: int) -> str:
    return f"user:{user_id}:token_version"

def reason_key(user_id: int) -> str:
    return f"user:{user_id}:revoke_reason"