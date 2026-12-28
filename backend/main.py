from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from auth import router as auth_router
from auth_access import router as auth_access_router
from auth_recovery import router as auth_recovery_router
from auth_reset import router as auth_reset_router
from database import check_database
from request_limits import (
    limit_auth,
    limit_recovery,
    limit_reset,
)


app = FastAPI(title="NutriScan AI API")

app.include_router(
    auth_router,
    dependencies=[Depends(limit_auth)],
)

app.include_router(auth_access_router)

app.include_router(
    auth_recovery_router,
    dependencies=[Depends(limit_recovery)],
)

app.include_router(
    auth_reset_router,
    dependencies=[Depends(limit_reset)],
)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(
    request: Request,
    exc: RequestValidationError,
):
    errors = [
        {
            "field": ".".join(str(part) for part in error["loc"]),
            "message": error["msg"],
            "type": error["type"],
        }
        for error in exc.errors()
    ]

    return JSONResponse(
        status_code=422,
        content={
            "detail": "Проверьте введённые данные.",
            "errors": errors,
        },
    )


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/health/db")
def health_database():
    try:
        check_database()
    except SQLAlchemyError:
        raise HTTPException(
            status_code=503,
            detail="База данных недоступна",
        ) from None

    return {"status": "ok", "database": "available"}