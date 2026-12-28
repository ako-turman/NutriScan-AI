from fastapi import FastAPI, HTTPException
from sqlalchemy.exc import SQLAlchemyError

from database import check_database


app = FastAPI(title="NutriScan AI API")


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

    return {
        "status": "ok",
        "database": "available",
    }