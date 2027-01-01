import logging
from time import perf_counter
from uuid import uuid4

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from auth import router as auth_router
from auth_access import router as auth_access_router
from auth_recovery import router as auth_recovery_router
from auth_reset import router as auth_reset_router
from database import check_database
from diary import router as diary_router
from dietary import router as dietary_router
from nutrition import router as nutrition_router
from nutrition_targets import router as nutrition_targets_router
from profiles import router as profiles_router
from request_limits import (
    limit_auth,
    limit_recovery,
    limit_reset,
)


# Пишем собственный журнал: только шаблон маршрута и технические поля.
# Обычный access-log Uvicorn содержит полный URL с query-параметрами.
logging.getLogger("uvicorn.access").disabled = True

audit_logger = logging.getLogger("nutriscan.audit")
audit_logger.setLevel(logging.INFO)
audit_logger.propagate = False

if not audit_logger.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(
        logging.Formatter("%(asctime)s %(levelname)s %(message)s")
    )
    audit_logger.addHandler(handler)


app = FastAPI(title="NutriScan AI API")

app.include_router(
    auth_router,
    dependencies=[Depends(limit_auth)],
)

app.include_router(auth_access_router)
app.include_router(diary_router)
app.include_router(dietary_router)
app.include_router(profiles_router)
app.include_router(nutrition_router)
app.include_router(nutrition_targets_router)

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
    messages = {
        "restrictions_selection_required": "Выберите хотя бы один пункт или добавьте свой.",
        "restrictions_selection_forbidden": "Для списка выберите состояние «Указаны».",
        "restrictions_duplicates": "Удалите повторяющиеся пункты.",
        "missing": "Обязательное поле.",
        "extra_forbidden": "Неизвестное поле.",
        "string_type": "Ожидается текст.",
        "string_too_short": "Слишком короткое значение.",
        "string_too_long": "Слишком длинное значение.",
        "float_type": "Ожидается число.",
        "int_parsing": "Ожидается целое число.",
        "int_type": "Ожидается целое число.",
        "literal_error": "Выберите допустимое значение.",
        "finite_number": "Ожидается конечное число.",
        "greater_than": "Значение должно быть больше допустимой границы.",
        "greater_than_equal": "Значение меньше допустимой границы.",
        "less_than_equal": "Значение превышает допустимую границу.",
        "uuid_parsing": "Некорректный идентификатор.",
        "json_invalid": "Некорректный JSON.",
    }

    errors = []
    macro_fields = {
        "body.protein_percent": ("белков", 10, 35),
        "body.fat_percent": ("жиров", 20, 35),
        "body.carbs_percent": ("углеводов", 45, 65),
    }

    for error in exc.errors():
        field = ".".join(str(part) for part in error["loc"])
        error_type = error["type"]
        message = messages.get(error_type, "Некорректное значение.")

        if field == "body.age" and error_type in {
            "int_type", "int_parsing", "greater_than_equal", "less_than_equal",
        }:
            message = "Укажите возраст целым числом от 1 до 120 лет."

        elif field == "body.weight_kg" and error_type in {
            "float_type", "float_parsing", "finite_number", "greater_than", "less_than_equal",
        }:
            message = "Укажите вес числом больше 0 и не больше 500 кг."

        elif field == "body.height_cm" and error_type in {
            "float_type", "float_parsing", "finite_number", "greater_than_equal", "less_than_equal",
        }:
            message = "Укажите рост числом от 50 до 300 см."

        elif field == "body.sex" and error_type == "literal_error":
            message = "Выберите пол для формулы: female, male или передайте null."

        elif field == "body.goal" and error_type in {"missing", "literal_error"}:
            message = "Выберите цель: lose, maintain или gain."

        elif field == "body.activity_level" and error_type == "literal_error":
            message = (
                "Выберите активность inactive, low_active, active, very_active "
                "или передайте null."
            )

        elif field == "body.allergies" and error_type == "string_too_long":
            message = "Ограничения питания: не больше 500 символов."

        elif field in macro_fields and error_type in {
            "float_type", "float_parsing", "finite_number", "greater_than_equal", "less_than_equal",
        }:
            nutrient, lower, upper = macro_fields[field]
            message = f"Укажите долю энергии из {nutrient} числом от {lower} до {upper}%."

        elif field == "body.life_stage" and error_type in {"missing", "literal_error"}:
            message = "Укажите область применения: general_adult, pregnancy или breastfeeding."

        elif field == "body.calories_kcal" and error_type in {
            "int_type", "int_parsing", "greater_than_equal", "less_than_equal",
        }:
            message = "Укажите калорийность целым числом в пределах доступного диапазона."

        errors.append({
            "field": field,
            "message": message,
            "type": error_type,
        })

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


@app.middleware("http")
async def safe_request_log(request: Request, call_next):
    request_id = uuid4().hex
    started = perf_counter()
    error_type = "-"

    # Не помещаем произвольные значения HTTP-метода в журнал.
    method = request.method if request.method in {
        "GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD",
    } else "OTHER"

    try:
        response = await call_next(request)
    except Exception as exc:
        # Не выводим str(exc), SQL, тело запроса и traceback с данными.
        error_type = type(exc).__name__
        response = JSONResponse(
            status_code=500,
            content={
                "detail": "Внутренняя ошибка сервера. Попробуйте позже.",
                "request_id": request_id,
            },
        )

    route = request.scope.get("route")
    route_template = getattr(route, "path", "<unmatched>")
    elapsed_ms = round((perf_counter() - started) * 1000)

    if response.status_code >= 500:
        level = logging.ERROR
    elif response.status_code in {401, 403, 429}:
        level = logging.WARNING
    else:
        level = logging.INFO

    audit_logger.log(
        level,
        "request_id=%s method=%s route=%s status=%s duration_ms=%s error_type=%s",
        request_id,
        method,
        route_template,
        response.status_code,
        elapsed_ms,
        error_type,
    )

    response.headers["X-Request-ID"] = request_id
    response.headers["Cache-Control"] = "no-store"
    return response
