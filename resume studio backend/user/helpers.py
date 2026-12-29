from sqlalchemy.orm import Session
from fastapi import HTTPException, Request, Depends
from pwdlib import PasswordHash
from fastapi import status
import jwt
from jwt import InvalidTokenError
from datetime import datetime, timedelta
from user.settings import settings
from sql_operations.connections import get_db
from redis_config.redis_client import redis_client,version_key, reason_key






def is_authenticated(request: Request, db: Session=Depends(get_db)):
    try:
        token = request.headers.get("authorization")
        if not token:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="You are unauthorized") 
        token = token.split(" ")[-1]
        #    it will give you error if the token is expired
        data = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])    
        user_id = data.get("_id")

        token_version = data.get("token_version")
        cached_t_version = redis_client.get(version_key(user_id))
        if cached_t_version is None:
            reason = redis_client.get(reason_key(user_id)) or "token_revoked"
            messages = {
                            "password_changed": "Password changed. Please login again.",
                            "role_changed": "Your role was updated. Please login again.",
                            "user_deleted": "Your account was removed.",
                            "token_revoked": "Token revoked. Please login again."
                        }
            raise HTTPException(
                                    status_code=status.HTTP_401_UNAUTHORIZED,
                                    detail=messages.get(reason, "Token revoked. Please login again.")
                                )
            
            
        if int(cached_t_version) != token_version:
            reason = redis_client.get(reason_key(user_id)) or "token_revoked"
            messages = {
                "password_changed": "Password changed. Please login again.",
                "role_changed": "Your role was updated. Please login again.",
                "user_deleted": "Your account was removed.",
                "token_revoked": "Token revoked. Please login again."
            }
            raise HTTPException(
                        status_code=status.HTTP_401_UNAUTHORIZED,
                        detail=messages.get(reason, "Token revoked. Please login again.")
                    )

            # validate user and expiry date
        # user_id = data.get("_id")
        #    exp_time = data.get("exp")
        #    current_time = datetime.now().timestamp()

        #    print(current_time - exp_time)
        #    if current_time > exp_time:
        #           raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="You are unauthorized") 

            
                
        
        # print(data)
        #    return complete user data
        print(data)
        return data
    except InvalidTokenError :
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="You are unauthorized") 


# user: UserAuthentication = Depends(is_authenticated)