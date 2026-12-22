import pytest_asyncio
from asgi_lifespan import LifespanManager
from httpx import ASGITransport, AsyncClient

from app.config import API_V1_PREFIX, CONFIG
from app.main import app
from app.src.domain.account.models import Account
from app.src.domain.draft.models import PartnershipDraft
from app.src.domain.event.models import Event
from app.src.domain.legal.models import LegalTexts
from app.src.domain.offer.models import Offer
from app.src.domain.partnership.models import Partnership
from app.src.domain.reminder.models import ReminderState
from app.src.domain.request.models import Request
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.student.models import Student
from app.src.domain.subject.models import Subject
from app.src.domain.token.models import AccountToken

CONFIG.testing = True

# Mirrors main.py's document_models list - every Beanie Document that needs wiping between tests.
# Scoped to test/integration only - unit tests never touch the DB, so they don't need this at all.
_COLLECTIONS = [
    Account,
    Subject,
    Student,
    Request,
    Offer,
    Partnership,
    PartnershipDraft,
    FeatureFlags,
    Event,
    AccountToken,
    ReminderState,
    LegalTexts,
]


@pytest_asyncio.fixture(scope="session")
async def client():
    """An httpx client wired to the FastAPI app, running the app's real startup (init_beanie +
    ensure_default_admin) against the `helpy_test` database via asgi-lifespan. The API prefix is part of
    the base URL, so tests use paths like "/accounts"."""
    async with LifespanManager(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url=f"http://test{API_V1_PREFIX}") as ac:
            yield ac


@pytest_asyncio.fixture(autouse=True)
async def clean_db(client):
    """Wipes every collection and re-seeds the default admin (with accepted ToS) before each test,
    so tests never depend on leftover state from a previous test."""
    for model in _COLLECTIONS:
        await model.get_pymongo_collection().delete_many({})
    await Account.ensure_default_admin()
    # The seeded admin starts without accepted ToS like any real account; tests act as an admin who has agreed.
    await Account.find_one({"privileges": "admin"}).update({"$set": {"tos_version": 1}})
