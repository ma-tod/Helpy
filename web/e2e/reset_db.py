"""Empties the browser tests' own database. playwright.config.ts runs this right before it starts the API."""

from decouple import config
from pymongo import MongoClient

# Fixed on purpose: it must never be the database from `.env`.
DATABASE = "helpy_e2e"

with MongoClient(config("DATABASE_URL"), serverSelectionTimeoutMS=5000) as client:
    client.drop_database(DATABASE)
