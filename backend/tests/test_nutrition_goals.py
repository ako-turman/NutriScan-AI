"""Saved-goal API checks against a separate in-memory SQLite database."""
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
from models import Base, NutritionTarget, User, UserProfile

ANNA = UUID("00000000-0000-4000-8000-000000000001")
DANA = UUID("00000000-0000-4000-8000-000000000002")


class NutritionGoalAPITests(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(
            "sqlite+pysqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool,
        )
        cls.sessions = sessionmaker(bind=cls.engine, expire_on_commit=False)
        Base.metadata.create_all(cls.engine)

    @classmethod
    def tearDownClass(cls):
        cls.engine.dispose()

    def setUp(self):
        with self.sessions() as db:
            db.query(NutritionTarget).delete()
            db.query(UserProfile).delete()
            db.query(User).delete()
            db.add_all([
                User(id=ANNA, email="anna.goal@example.com", name="Anna", password_hash="test-only"),
                User(id=DANA, email="dana.goal@example.com", name="Dana", password_hash="test-only"),
            ])
            db.flush()
            db.add_all([
                UserProfile(user_id=ANNA, age=30, height_cm=165, weight_kg=65, sex="female", activity_level="inactive", goal="maintain", allergies=""),
                UserProfile(user_id=DANA, age=30, height_cm=180, weight_kg=80, sex="male", activity_level="inactive", goal="maintain", allergies=""),
            ])
            db.commit()
        self.owner = ANNA
        self.old_overrides = dict(app.dependency_overrides)
        def test_database():
            with self.sessions() as db:
                yield db
        app.dependency_overrides[get_db] = test_database
        app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(id=self.owner)
        self.client = TestClient(app)
        self.client.__enter__()

    def tearDown(self):
        self.client.__exit__(None, None, None)
        app.dependency_overrides.clear()
        app.dependency_overrides.update(self.old_overrides)

    def estimate(self):
        response = self.client.post("/nutrition/estimate", json={"life_stage": "general_adult"})
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def save(self, kcal=2000, **patch):
        estimate = self.estimate()
        return self.client.put("/nutrition/target", json={
            "life_stage": "general_adult", "calories_kcal": kcal,
            "profile_revision": estimate["profile_revision"], **patch,
        })

    def update_profile(self, **values):
        with self.sessions() as db:
            row = db.get(UserProfile, self.owner)
            for key, value in values.items(): setattr(row, key, value)
            db.commit()

    def test_empty_goal_and_authentication(self):
        self.assertIsNone(self.client.get("/nutrition/target").json())
        del app.dependency_overrides[get_current_user]
        self.assertEqual(self.client.get("/nutrition/target").status_code, 401)
        self.assertEqual(self.client.put("/nutrition/target", json={}).status_code, 401)

    def test_save_reload_and_server_macro_calculation(self):
        response = self.save()
        self.assertEqual(response.status_code, 200, response.text)
        data = response.json()
        self.assertEqual(data["calories_kcal"], 2000)
        self.assertEqual(data["protein_g"], 100)
        self.assertEqual(data["fat_g"], 66.7)
        self.assertEqual(data["carbs_g"], 250)
        self.assertEqual(data["mode"], "manual")
        self.assertFalse(data["requires_review"])
        self.assertEqual(self.client.get("/nutrition/target").json(), data)

    def test_two_accounts_are_isolated(self):
        self.assertEqual(self.save(2000).status_code, 200)
        self.owner = DANA
        self.assertIsNone(self.client.get("/nutrition/target?user_id=" + str(ANNA)).json())
        self.assertEqual(self.save(2600).status_code, 200)
        self.owner = ANNA
        self.assertEqual(self.client.get("/nutrition/target").json()["calories_kcal"], 2000)
        self.assertEqual(self.save(user_id=str(DANA)).status_code, 422)

    def test_profile_change_marks_goal_for_review_without_overwriting(self):
        self.assertEqual(self.save().status_code, 200)
        self.update_profile(weight_kg=66)
        data = self.client.get("/nutrition/target").json()
        self.assertTrue(data["requires_review"])
        self.assertEqual(data["calories_kcal"], 2000)

    def test_stale_profile_revision_cannot_overwrite_goal(self):
        old_revision = self.estimate()["profile_revision"]
        self.assertEqual(self.save().status_code, 200)
        self.update_profile(age=31)
        response = self.client.put("/nutrition/target", json={
            "life_stage": "general_adult", "calories_kcal": 2100, "profile_revision": old_revision,
        })
        self.assertEqual(response.status_code, 409)
        self.assertEqual(self.client.get("/nutrition/target").json()["calories_kcal"], 2000)

    def test_unrelated_profile_note_does_not_invalidate_goal(self):
        self.assertEqual(self.save().status_code, 200)
        self.update_profile(allergies="milk")
        self.assertFalse(self.client.get("/nutrition/target").json()["requires_review"])

    def test_manual_correction_limits_and_schema_validation(self):
        for kcal in (999, 1600, 2500, 50001, True, "2000"):
            with self.subTest(kcal=kcal): self.assertEqual(self.save(kcal).status_code, 422)
        for patch in ({"protein_percent": 21}, {"mode": "calculated"}, {"protein_g": 10}):
            with self.subTest(fields=list(patch)): self.assertEqual(self.save(**patch).status_code, 422)

    def test_custom_percentages_and_calculated_mode(self):
        response = self.save(2080)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["mode"], "calculated")
        response = self.save(2000, protein_percent=25, fat_percent=30, carbs_percent=45)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["protein_g"], 125)
        self.assertEqual(response.json()["carbs_g"], 225)
        self.assertEqual(response.json()["mode"], "manual")

    def test_lower_goal_is_blocked_in_underweight_general_mode(self):
        self.update_profile(height_cm=170, weight_kg=40)
        basis = self.estimate()["maintenance_kcal"]
        self.assertEqual(self.save(basis - 1).status_code, 422)
        self.assertEqual(self.save(basis).status_code, 200)

    def test_unsupported_life_stage_and_missing_profile(self):
        self.assertEqual(self.save(life_stage="pregnancy").status_code, 422)
        with self.sessions() as db:
            db.delete(db.get(UserProfile, self.owner)); db.commit()
        response = self.client.put("/nutrition/target", json={
            "life_stage": "general_adult", "calories_kcal": 2000, "profile_revision": "0" * 64,
        })
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "profile_missing")

    def test_database_error_does_not_expose_private_message(self):
        marker = "PRIVATE_TARGET_SQL_MESSAGE"
        db = Mock(spec=Session)
        db.scalar.side_effect = SQLAlchemyError(marker)
        app.dependency_overrides[get_db] = lambda: db
        response = self.client.put("/nutrition/target", json={
            "life_stage": "general_adult", "calories_kcal": 2000, "profile_revision": "0" * 64,
        })
        self.assertEqual(response.status_code, 503)
        self.assertNotIn(marker, response.text)
        db.rollback.assert_called_once()


if __name__ == "__main__": main()
