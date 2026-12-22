import asyncio
from contextlib import asynccontextmanager, suppress

import structlog
from beanie import init_beanie
from fastapi import APIRouter, FastAPI
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo.errors import PyMongoError
from slowapi.errors import RateLimitExceeded

from app.config import API_V1_PREFIX, CONFIG
from app.src.domain.account.models import Account, Member, Teacher, User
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
from app.src.routers.account import router as account_router
from app.src.routers.auth import router as auth_router
from app.src.routers.draft import router as draft_router
from app.src.routers.offer import router as offer_router
from app.src.routers.partnership import router as partnership_router
from app.src.routers.request import router as request_router
from app.src.routers.settings import router as settings_router
from app.src.routers.student import router as student_router
from app.src.routers.subject import router as subject_router
from app.src.services.rate_limit import limiter, too_many_requests
from app.src.services.reminders import run_reminders

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize application services."""
    database_url, database_name = CONFIG.database_url, CONFIG.database_name
    app.db = AsyncIOMotorClient(database_url, tz_aware=True).get_database(database_name)  # type: ignore[attr-defined]
    try:
        await init_beanie(  # type: ignore[arg-type,attr-defined]
            app.db,
            document_models=[
                Account,
                Member,
                Teacher,
                User,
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
            ],
        )
        await Account.ensure_default_admin()
    except PyMongoError:
        logger.error("Database connection could not be established")
    # Tests call the reminder check themselves, at the times they need.
    reminders = None if CONFIG.testing else asyncio.create_task(run_reminders())
    logger.info("Startup completed")
    yield
    if reminders is not None:
        reminders.cancel()
        with suppress(asyncio.CancelledError):
            await reminders
    logger.info("Shutdown completed")


app = FastAPI(title="Helpy", lifespan=lifespan)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, too_many_requests)

api_v1 = APIRouter(prefix=API_V1_PREFIX)
api_v1.include_router(auth_router)
api_v1.include_router(account_router)
api_v1.include_router(request_router)
api_v1.include_router(subject_router)
api_v1.include_router(student_router)
api_v1.include_router(offer_router)
api_v1.include_router(partnership_router)
api_v1.include_router(draft_router)
api_v1.include_router(settings_router)
app.include_router(api_v1)
