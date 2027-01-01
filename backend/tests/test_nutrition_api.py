"""Проверка API расчёта на отдельной SQLite в памяти.

Из backend:
python -m unittest discover -s tests -p test_nutrition_api.py -v

get_db заменяется тестовой сессией. Рабочая PostgreSQL не используется.
Для авторизованных сценариев подставляем проверенного пользователя,
а выбор его профиля выполняет настоящий SQL-запрос приложения.
"""

from types import SimpleNamespace
from unittest import TestCase, main
from unittest.mock import Mock
from uuid import UUID

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from auth_access import get_current_user
from dependencies import get_db
from main import app
from models import Base, User, UserProfile


ANNA_ID = UUID("00000000-0000-4000-8000-000000000001")
DANA_ID = UUID("00000000-0000-4000-8000-000000000002")
URL = "/nutrition/estimate"


class NutritionAPITests(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        cls.sessions = sessionmaker(bind=cls.engine, expire_on_commit=False)
        Base.metadata.create_all(
            cls.engine, tables=[User.__table__, UserProfile.__table__],
        )

    @classmethod
    def tearDownClass(cls):
        cls.engine.dispose()

    def setUp(self):
        with self.sessions() as db:
            db.query(UserProfile).delete()
            db.query(User).delete()
            db.add_all([
                User(id=ANNA_ID, email="anna.test@example.com", name="Anna", password_hash="test-only"),
                User(id=DANA_ID, email="dana.test@example.com", name="Dana", password_hash="test-only"),
            ])
            db.flush()
            db.add_all([
                UserProfile(
                    user_id=ANNA_ID, age=30, height_cm=165, weight_kg=65,
                    sex="female", activity_level="inactive", goal="lose", allergies="",
                ),
                UserProfile(
                    user_id=DANA_ID, age=30, height_cm=180, weight_kg=80,
                    sex="male", activity_level="inactive", goal="gain", allergies="",
                ),
            ])
            db.commit()

        self.owner_id = ANNA_ID
        self.original_overrides = dict(app.dependency_overrides)

        def test_db():
            with self.sessions() as db:
                yield db

        app.dependency_overrides[get_db] = test_db
        app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(id=self.owner_id)
        self.client = TestClient(app)
        self.client.__enter__()

    def tearDown(self):
        try:
            self.client.__exit__(None, None, None)
        finally:
            app.dependency_overrides.clear()
            app.dependency_overrides.update(self.original_overrides)

    def post(self, patch=None, url=URL):
        return self.client.post(url, json={"life_stage": "general_adult", **(patch or {})})

    def update_profile(self, **values):
        with self.sessions() as db:
            profile = db.get(UserProfile, self.owner_id)
            for field, value in values.items():
                setattr(profile, field, value)
            db.commit()

    def test_request_without_token_is_401(self):
        del app.dependency_overrides[get_current_user]
        self.assertEqual(self.post().status_code, 401)

    def test_success_uses_saved_profile_and_json_numbers(self):
        response = self.post()
        self.assertEqual(response.status_code, 200, response.text)
        data = response.json()
        self.assertEqual(data["maintenance_kcal"], 2080)
        self.assertEqual(data["protein_g"], 104.0)
        self.assertEqual(data["fat_g"], 69.3)
        self.assertEqual(data["carbs_g"], 260.0)
        self.assertEqual(data["formula_version"], "eer_2023_adult_v1")
        self.assertIsInstance(data["protein_g"], (int, float))
        self.assertEqual(response.headers["cache-control"], "no-store")

    def test_accounts_use_their_own_profiles_even_with_other_user_query(self):
        self.assertEqual(self.post().json()["maintenance_kcal"], 2080)
        self.owner_id = DANA_ID
        response = self.post(url=URL + "?user_id=" + str(ANNA_ID))
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["maintenance_kcal"], 2726)
        self.assertEqual(response.json()["profile_goal"], "gain")

    def test_client_cannot_supply_owner_or_profile_fields(self):
        for patch in (
            {"user_id": str(DANA_ID)}, {"age": 40}, {"weight_kg": 80},
            {"height_cm": 180}, {"sex": "male"}, {"activity_level": "active"},
            {"goal": "gain"},
        ):
            with self.subTest(fields=list(patch)):
                self.assertEqual(self.post(patch).status_code, 422)

    def test_missing_profile_is_409(self):
        with self.sessions() as db:
            db.delete(db.get(UserProfile, self.owner_id))
            db.commit()
        response = self.post()
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "profile_missing")

    def test_missing_parameters_are_listed_without_defaults(self):
        self.update_profile(height_cm=None, sex=None, activity_level=None)
        response = self.post()
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()["code"], "profile_incomplete")
        self.assertEqual(
            {error["field"] for error in response.json()["errors"]},
            {"profile.height_cm", "profile.sex", "profile.activity_level"},
        )

    def test_age_18_is_not_silently_treated_as_adult_19(self):
        self.update_profile(age=18)
        response = self.post()
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()["errors"][0]["field"], "profile.age")

    def test_life_stage_is_required(self):
        response = self.client.post(URL, json={})
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()["errors"][0]["field"], "body.life_stage")

    def test_unsupported_life_stages_are_rejected(self):
        for life_stage in ("pregnancy", "breastfeeding"):
            with self.subTest(life_stage=life_stage):
                response = self.post({"life_stage": life_stage})
                self.assertEqual(response.status_code, 422)
                self.assertEqual(response.json()["code"], "unsupported_life_stage")

    def test_custom_macro_distribution(self):
        response = self.post({"protein_percent": 25, "fat_percent": 30, "carbs_percent": 45})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["maintenance_kcal"], 2080)
        self.assertEqual(response.json()["protein_g"], 130.0)
        self.assertEqual(response.json()["carbs_g"], 234.0)

    def test_invalid_distribution_and_types_are_rejected(self):
        for patch in (
            {"protein_percent": 21}, {"protein_percent": 9},
            {"fat_percent": 36}, {"carbs_percent": 66},
            {"protein_percent": True}, {"fat_percent": "30"},
        ):
            with self.subTest(fields=list(patch)):
                self.assertEqual(self.post(patch).status_code, 422)

    def test_calculation_does_not_change_saved_goal_or_profile(self):
        before = self.client.get("/profile/me").json()
        response = self.post()
        self.assertEqual(response.json()["purpose"], "maintenance")
        self.assertEqual(response.json()["profile_goal"], "lose")
        after = self.client.get("/profile/me").json()
        self.assertEqual(before, after)

    def test_changes_in_profile_are_used_on_the_next_request(self):
        self.assertEqual(self.post().json()["maintenance_kcal"], 2080)
        self.update_profile(weight_kg=66)
        self.assertEqual(self.post().json()["maintenance_kcal"], 2091)

    def test_database_error_is_safe_and_returns_503(self):
        secret = "TEST_PRIVATE_DATABASE_MESSAGE_DO_NOT_EXPOSE"
        failing_db = Mock(spec=Session)
        failing_db.scalar.side_effect = SQLAlchemyError(secret)
        app.dependency_overrides[get_db] = lambda: failing_db
        response = self.post()
        self.assertEqual(response.status_code, 503)
        self.assertNotIn(secret, response.text)
        failing_db.rollback.assert_called_once()

    def test_invalid_request_does_not_echo_private_input(self):
        secret = "TEST_PRIVATE_REQUEST_VALUE_DO_NOT_EXPOSE"
        response = self.post({"life_stage": secret})
        self.assertEqual(response.status_code, 422)
        self.assertNotIn(secret, response.text)


if __name__ == "__main__":
    main()
