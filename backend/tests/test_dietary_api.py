"""API с настоящей SQLAlchemy и SQLite в памяти. Рабочая PostgreSQL не используется.

Из backend: python -m unittest discover -s tests -p "test_dietary*.py" -v
Для проверок авторизованного доступа подставляется ID проверенного пользователя.
Запросы загрузки и сохранения ограничений выполняет настоящий код приложения.
"""
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest import TestCase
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
from models import Base, DietaryRestrictions, User, UserProfile

ANNA = UUID("00000000-0000-4000-8000-000000000001")
DANA = UUID("00000000-0000-4000-8000-000000000002")
URL = "/profile/restrictions"


def body(**patch):
    data = dict(allergies_status="specified", allergy_codes=["milk"], custom_allergies=[],
                preferences_status="specified", preference_codes=["vegan"], custom_preferences=[],
                reviewed_legacy_note="", expected_version=0)
    data.update(patch)
    return data


class DietaryAPITests(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine("sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False}, poolclass=StaticPool)
        cls.sessions = sessionmaker(bind=cls.engine, expire_on_commit=False)
        Base.metadata.create_all(cls.engine, tables=[User.__table__, UserProfile.__table__, DietaryRestrictions.__table__])

    @classmethod
    def tearDownClass(cls):
        cls.engine.dispose()

    def setUp(self):
        with self.sessions() as db:
            db.query(DietaryRestrictions).delete(); db.query(UserProfile).delete(); db.query(User).delete()
            for uid, name in ((ANNA, "Anna"), (DANA, "Dana")):
                db.add(User(id=uid, name=name, email=f"{name.lower()}.test@example.com", password_hash="test-only"))
            db.commit()
        self.owner = ANNA
        self.previous = dict(app.dependency_overrides)
        def test_db():
            with self.sessions() as db: yield db
        app.dependency_overrides[get_db] = test_db
        app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(id=self.owner)
        self.client = TestClient(app)
        self.client.__enter__()

    def tearDown(self):
        try: self.client.__exit__(None, None, None)
        finally:
            app.dependency_overrides.clear(); app.dependency_overrides.update(self.previous)

    def analyze(self, product="yogurt", **patch):
        return self.client.post("/products/analyze", json={"product_id": product, **patch})

    def test_all_routes_require_authentication(self):
        del app.dependency_overrides[get_current_user]
        self.assertEqual(self.client.get(URL).status_code, 401)
        self.assertEqual(self.client.put(URL, json=body()).status_code, 401)
        self.assertEqual(self.analyze().status_code, 401)

    def test_empty_profile_is_explicitly_unknown(self):
        response = self.client.get(URL)
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["version"], 0)
        self.assertEqual(data["allergies_status"], "unknown")
        self.assertEqual(data["preferences_status"], "unknown")
        self.assertEqual(response.headers["cache-control"], "no-store")
        self.assertEqual(self.analyze().json()["overall"], "unknown")

    def test_save_load_and_update_roundtrip(self):
        response = self.client.put(URL, json=body(custom_allergies=[" Мёд "]))
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["custom_allergies"], ["Мёд"])
        self.assertEqual(response.json(), self.client.get(URL).json())
        response = self.client.put(URL, json=body(expected_version=1, allergy_codes=["eggs"]))
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.client.get(URL).json()["allergy_codes"], ["eggs"])
        self.assertEqual(response.json()["version"], 2)

    def test_accounts_and_query_owner_are_isolated(self):
        self.client.put(URL, json=body())
        self.owner = DANA
        self.assertEqual(self.client.get(URL + "?user_id=" + str(ANNA)).json()["version"], 0)
        self.assertEqual(self.analyze().json()["allergen_findings"], [])
        response = self.client.put(URL, json=body(allergy_codes=["peanuts"]))
        self.assertEqual(response.status_code, 200, response.text)
        self.owner = ANNA
        self.assertEqual(self.client.get(URL).json()["allergy_codes"], ["milk"])

    def test_user_id_is_not_accepted_from_body(self):
        self.assertEqual(self.client.put(URL, json=body(user_id=str(DANA))).status_code, 422)
        self.assertEqual(self.analyze(user_id=str(DANA)).status_code, 422)

    def test_stale_save_returns_conflict_and_does_not_overwrite(self):
        self.assertEqual(self.client.put(URL, json=body()).status_code, 200)
        self.assertEqual(self.client.put(URL, json=body(allergy_codes=["eggs"])).status_code, 409)
        self.assertEqual(self.client.get(URL).json()["allergy_codes"], ["milk"])

    def test_invalid_save_preserves_previous_values(self):
        self.client.put(URL, json=body())
        for patch in ({"allergy_codes": []}, {"allergy_codes": ["invalid"]},
                      {"allergies_status": "none_reported"}, {"allergy_codes": ["milk", "milk"]},
                      {"expected_version": True}):
            with self.subTest(patch=patch):
                data = body(expected_version=1); data.update(patch)
                self.assertEqual(self.client.put(URL, json=data).status_code, 422)
                self.assertEqual(self.client.get(URL).json()["allergy_codes"], ["milk"])

    def test_explicit_none_roundtrip(self):
        response = self.client.put(URL, json=body(allergies_status="none_reported", allergy_codes=[],
            preferences_status="none_reported", preference_codes=[]))
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.client.get(URL).json()["allergies_status"], "none_reported")

    def test_analysis_uses_latest_saved_selections(self):
        self.client.put(URL, json=body())
        first = self.analyze().json()
        self.assertEqual(first["allergen_findings"][0]["result"], "contains")
        self.assertEqual(first["preference_findings"][0]["result"], "conflict")
        self.client.put(URL, json=body(expected_version=1, allergy_codes=["peanuts"]))
        second = self.analyze().json()
        self.assertEqual(second["allergen_findings"][0]["result"], "unknown")
        self.assertEqual(second["restrictions_version"], 2)

    def test_trace_and_incomplete_product(self):
        self.client.put(URL, json=body())
        self.assertEqual(self.analyze("oatmeal").json()["allergen_findings"][0]["result"], "may_contain")
        self.assertIsNone(self.analyze("apple").json()["ingredients"])
        self.assertEqual(self.analyze("apple").json()["overall"], "unknown")

    def test_unknown_product_is_404(self):
        self.assertEqual(self.analyze("missing").status_code, 404)

    def test_legacy_note_is_retained_and_requires_review(self):
        with self.sessions() as db:
            db.add(UserProfile(user_id=ANNA, goal="maintain", allergies="Мед")); db.commit()
        data = self.client.get(URL).json()
        self.assertEqual(data["legacy_note"], "Мед")
        self.assertTrue(data["legacy_note_pending"])
        response = self.client.put(URL, json=body(custom_allergies=["Мёд"], reviewed_legacy_note="Мед"))
        self.assertEqual(response.status_code, 200, response.text)
        self.assertFalse(response.json()["legacy_note_pending"])
        with self.sessions() as db:
            self.assertEqual(db.get(UserProfile, ANNA).allergies, "Мед")
            db.get(UserProfile, ANNA).allergies = "Новая заметка"; db.commit()
        self.assertTrue(self.client.get(URL).json()["legacy_note_pending"])
        self.assertEqual(self.client.put(URL, json=body(expected_version=1, reviewed_legacy_note="Мед")).status_code, 409)

    def test_database_errors_are_safe(self):
        secret = "TEST_PRIVATE_DB_DO_NOT_EXPOSE"
        failing = Mock(spec=Session); failing.scalar.side_effect = SQLAlchemyError(secret)
        app.dependency_overrides[get_db] = lambda: failing
        for response in (self.client.get(URL), self.client.put(URL, json=body()), self.analyze()):
            self.assertEqual(response.status_code, 503)
            self.assertNotIn(secret, response.text)

    def test_invalid_input_is_not_echoed(self):
        secret = "TEST_PRIVATE_REQUEST_DO_NOT_EXPOSE"
        response = self.client.put(URL, json=body(allergy_codes=[secret]))
        self.assertEqual(response.status_code, 422)
        self.assertNotIn(secret, response.text)
