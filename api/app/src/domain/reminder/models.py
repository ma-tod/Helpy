from datetime import datetime

from beanie import Document


class ReminderState(Document):
    last_run_at: datetime | None = None

    class Settings:
        name = "reminder_state"

    @classmethod
    async def get_or_create(cls) -> "ReminderState":
        state = await cls.find_one({})
        if state is None:
            state = await cls().insert()
        return state
