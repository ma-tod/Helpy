from contextlib import asynccontextmanager

from beanie import init_beanie
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient

from app.config import CONFIG


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize application services."""
    database_url, database_name = CONFIG.database_url, CONFIG.database_name
    app.db = AsyncIOMotorClient(database_url).get_database(database_name)  # type: ignore[attr-defined]
    await init_beanie(app.db, document_models=[])  # type: ignore[arg-type,attr-defined]
    print("Startup complete")
    yield
    print("Shutdown complete")

app = FastAPI(
    title="Helpy",
    lifespan=lifespan
)
