from fastapi import HTTPException, Depends
from user.helpers import is_authenticated
from user.schemas import UserAuthentication
def require_role(*roles: str):
    def checker(user: UserAuthentication = Depends(is_authenticated)) -> UserAuthentication:
        if user['role'] not in roles:
            raise HTTPException(403, "You don't have permission")
        return user
    return checker


# user: UserAuthentication = Depends(require_role("admin", "user"))