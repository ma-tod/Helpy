from typing import Literal
from zoneinfo import ZoneInfo

from decouple import Csv, config
from pydantic import BaseModel, ConfigDict, field_validator


class SecuritySettings(BaseModel):
    SECRET_KEY: str = config("SECRET_KEY")
    REFRESH_TOKEN_EXPIRE_TIME: int = config("REFRESH_TOKEN_EXPIRE_TIME", cast=int)
    ACCESS_TOKEN_EXPIRE_TIME: int = config("ACCESS_TOKEN_EXPIRE_TIME", cast=int)


class Settings(BaseModel):
    model_config = ConfigDict(validate_default=True)

    development: bool = config("DEVELOPMENT", cast=bool)
    testing: bool = False  # set by the tests: no background reminder check
    database_url: str = config("DATABASE_URL")
    database_name: str = config("DATABASE_NAME")
    # Limits on login, registration and the other public routes, per client IP. Off until the website passes the
    # browser's IP on (X-Forwarded-For).
    rate_limit_enabled: bool = config("RATE_LIMIT_ENABLED", default=False, cast=bool)
    # Only requests from these IPs (e.g. the website's server) may name the client in X-Forwarded-For.
    trusted_proxies: list[str] = config("TRUSTED_PROXIES", default="", cast=Csv())
    # The school's time zone, e.g. for sending reminders in the afternoon there (servers usually run on UTC).
    time_zone: str = config("TIME_ZONE", default="Europe/Berlin")

    @field_validator("time_zone")
    @classmethod
    def known_time_zone(cls, value: str) -> str:
        ZoneInfo(value)  # a mistyped zone fails on startup, not on the first reminder
        return value

    @property
    def zone(self) -> ZoneInfo:
        return ZoneInfo(self.time_zone)


class EmailSettings(BaseModel):
    # Checks the values from .env, e.g. a mistyped SMTP_SECURITY fails on startup instead of on the first mail.
    model_config = ConfigDict(validate_default=True)

    send_emails: bool = config("SEND_EMAILS", default=False, cast=bool)
    smtp_host: str = config("SMTP_HOST", default="localhost")
    smtp_port: int = config("SMTP_PORT", default=1025, cast=int)
    smtp_user: str = config("SMTP_USER", default="")
    smtp_password: str = config("SMTP_PASSWORD", default="")
    # "starttls" (port 587), "ssl" (port 465) or "none" (e.g. Mailpit)
    smtp_security: Literal["starttls", "ssl", "none"] = config("SMTP_SECURITY", default="none")
    sender: str = config("EMAIL_SENDER", default="noreply@example.com")
    sender_name: str = config("EMAIL_SENDER_NAME", default="Helpy")
    # The software's name as the school calls it, shown in every mail.
    school_name: str = config("SCHOOL_NAME", default="Helpy")
    # Base URL of the website, for links in mails.
    website_url: str = config("WEBSITE_URL", default="http://localhost:5173")


class DefaultAdminSettings(BaseModel):
    email: str = config("DEFAULT_ADMIN_EMAIL", default="admin@default.com")
    password: str = config("DEFAULT_ADMIN_PASSWORD", default="root")


API_V1_PREFIX = "/api/v1"

CONFIG = Settings()

SECURITY_CONFIG = SecuritySettings()
MAIL_SETTINGS = EmailSettings()
DEFAULT_ADMIN_CONFIG = DefaultAdminSettings()
