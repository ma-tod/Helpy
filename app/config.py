from decouple import config
from pydantic import BaseModel


class SecuritySettings(BaseModel):
    SECRET_KEY: str = config("SECRET_KEY")
    REFRESH_TOKEN_EXPIRE_TIME: int = config("REFRESH_TOKEN_EXPIRE_TIME", cast=int)
    ACCESS_TOKEN_EXPIRE_TIME: int = config("ACCESS_TOKEN_EXPIRE_TIME", cast=int)


class Settings(BaseModel):
    development: bool = config("DEVELOPMENT", cast=bool)
    testing: bool = False
    database_url: str = config("DATABASE_URL")
    database_name: str = config("DATABASE_NAME")


class EmailSettings(BaseModel):
    test_mail: str = config("TEST_EMAIL")
    send_mail: bool = config("SEND_EMAILS", cast=bool)
    email_sender: str = config("EMAIL_SENDER")
    email_password: str = config("EMAIL_PASSWORD")
    email_api_password: str = config("EMAIL_PASSWORD_API")


class DefaultAdminSettings(BaseModel):
    email: str = config("DEFAULT_ADMIN_EMAIL", default="admin@default.com")
    password: str = config("DEFAULT_ADMIN_PASSWORD", default="root")


API_V1_PREFIX = "/api/v1"

CONFIG = Settings()

SECURITY_CONFIG = SecuritySettings()
MAIL_SETTINGS = EmailSettings()
DEFAULT_ADMIN_CONFIG = DefaultAdminSettings()
