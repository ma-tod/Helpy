# Helpy

[![CI](https://github.com/ma-tod/Helpy/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/ma-tod/Helpy/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/ma-tod/Helpy/branch/master/graph/badge.svg)](https://codecov.io/gh/ma-tod/Helpy)
![Python 3.13](https://img.shields.io/badge/python-3.13-blue)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

Coordinating tutoring at a school: a FastAPI backend (`api/`) and a SvelteKit website (`web/`). Parents, teachers and
admins post **requests** for tutoring help for a student, student tutors (**members**) respond with **offers**, and an
admin (or the request owner, once an admin forwarded the offer) accepts one, which turns it into a **partnership**.

## Features

- **Accounts and roles**: admins, members (student tutors), teachers and users (e.g. parents). Self-registration
  with admin approval for members, teachers and outside accounts; accounts from the school's mail domains can be
  approved automatically. Everyone who registers confirms their email address via a mailed link before they can log
  in, and every account accepts the terms of service before using the API.
- **Students**: private profiles, only visible to whoever created them and to admins.
- **Requests**: tutoring requests for a student with subjects and hours. Admins decide whether a request is public
  and keep internal notes.
- **Offers**: members offer to cover all or part of a request's hours, optionally with an hourly price. An admin
  forwards an offer to the request owner, who accepts or declines it; members can withdraw and resubmit.
  Accepting takes the hours off the request and shrinks or declines competing offers.
- **Partnerships**: the ongoing tutoring between a member and a student, created from an accepted offer, directly
  by an admin, or from a member's **partnership draft** (tutoring they already give). Parties or admins end it with
  a reason.
- **Event log**: a timeline per request, offer, partnership and draft, e.g. "subjects changed from ... to ...",
  "seen by an admin", "declined because another offer was accepted".
- **Emails**: confirming the address, a new password, approval, and notifications about what concerns the recipient
  (new requests in a tutor's subjects, forwarded and decided offers, partnerships, reports). Admins remind tutors about
  an open request by hand, or automatically every few days.
- **Legal pages**: legal notice, privacy policy and terms of use, each our fixed part plus the school's own text;
  changed terms make everyone agree again.

## Tech stack

- Python 3.13, [FastAPI](https://fastapi.tiangolo.com/)
- MongoDB via [Beanie](https://beanie-odm.dev/) (async ODM on top of Motor and Pydantic v2)
- JWT auth (`fastapi-jwt`), Argon2 password hashing (`pwdlib`)
- Website (in progress): [SvelteKit](https://svelte.dev/), TypeScript, Tailwind CSS, shadcn-svelte, Paraglide (English/German)
- pytest, Vitest, ruff, ESLint, pre-commit, GitHub Actions

## Getting started

### With Docker

```bash
cp .env.example .env        # then fill in real values, at least SECRET_KEY, the admin and the Mongo credentials
docker compose up --build
```

This starts the API on <http://localhost:8000> and MongoDB 7 with authentication (reachable from the host on
`127.0.0.1:27017`, e.g. for MongoDB Compass). Interactive API docs: <http://localhost:8000/docs>.

### Local development

Requires Python 3.13 and a running MongoDB. The backend lives in `api/`; `.env` and the virtual environment stay in the
repository root.

```bash
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -e "./api[dev]"
pre-commit install

cp .env.example .env        # point DATABASE_URL at your MongoDB
cd api
uvicorn app.main:app --reload
```

On startup, a default admin is created from `DEFAULT_ADMIN_EMAIL` / `DEFAULT_ADMIN_PASSWORD` if no admin exists.
All configuration is read from `.env` or environment variables. See [`.env.example`](.env.example).

### Website

Requires Node.js 24 or newer, [pnpm](https://pnpm.io/) 12 and the running API.

```bash
cd web
pnpm install
pnpm dev                    # http://localhost:5173
```

More in [`web/README.md`](web/README.md).

### Tests

```bash
cd api
pytest
```

The integration tests use the MongoDB from `DATABASE_URL` but always switch to a separate `helpy_test` database,
which is wiped before every test.

## Quickstart with Postman

Import [`api/postman/Helpy.postman_collection.json`](api/postman). Set `admin_email` / `admin_password` as collection
variables. Logging in stores the tokens, and every create request stores the new id (`request_id`, `offer_id`, ...),
so the requests below can run one after another:

1. **Auth > Login** as the default admin, then **Accounts > Accept Tos** (every account has to accept the terms of
   service once before it can use the API).
2. As the admin: **Create Subject**, then **Create Account** twice, for a parent (`user`) and a tutor (`member`).
3. Log in as the parent (change the login body), accept the ToS, then **Create Student** and **Create Request**.
4. As the admin: make the request public with **Update Request** (`"visibility_status": "public"`).
5. Log in as the member, accept the ToS and **Create Offer** on the request.
6. As the admin: **Forward Offer** to the parent.
7. As the parent: **Accept** the offer. This creates a partnership and stores its `partnership_id`, so
   **Get Partnership Events** shows its timeline right away.

All routes live under `/api/v1`.

## Customization

### Feature flags

Admins change these at runtime via `GET/PATCH /api/v1/settings/feature-flags`, no restart needed:

| Flag | Default | Effect |
|---|---|---|
| `allow_member_hours` | `true` | members may choose how many of the requested hours they cover |
| `allow_member_price` | `true` | members may propose an hourly price |
| `lesson_minutes` | `45` | how many minutes one tutoring hour stands for (15-120); running partnerships keep the value they started with |
| `min_year` / `max_year` | `5` / `13` | school years students (and tutors) can be in (1-15); the API refuses others. A tutor's year may be `null`: from outside the school, e.g. a former student |
| `email_language` | `de` | language of every mail (`de` or `en`) |
| `new_request_recipients` | `matching_subjects` | tutors mailed when a request is published: `all` approved ones, or only those with a requested subject |
| `visible_contacts` | `false` | partnership parties see the student's and the student owner's email |
| `allow_outside_accounts` | `false` | users outside the school (e.g. parents) may register, pending admin approval |
| `outside_account_email_domains` | `[]` | mail domains whose users are approved automatically once they confirm their address, e.g. `["school.de"]` |
| `allow_teacher_accounts` | `false` | teachers may register |
| `event_visibility` | all types for all roles | which event types non-admins see in a timeline (admins see everything) |
| `show_event_actors` | `false` | non-admins see who triggered an event |
| `anonymize_student_names` | `true` | tutors don't see the student's name on requests, only once a partnership exists; owners and admins always do. Mails never name the student |
| `auto_reminders_enabled` | `false` | every `reminder_interval_days` each tutor gets one mail summing up the open requests that suit them (same rule as `new_request_recipients`, none they already have an offer on), sent between 15:00 and 19:00 in `TIME_ZONE` |
| `reminder_interval_days` | `7` | days between two reminder rounds (1-60) |
| `reminder_max_count` | none | how many automatic reminders a request gets at most; `null` = no limit. Admins can also remind the tutors of one request by hand (`POST /requests/{id}/remind`), which doesn't count |

### Configuration

Deployment settings come from `.env` or environment variables, see [`.env.example`](.env.example): the database
connection, the JWT secret and token lifetimes, the default admin seeded on first start, the MongoDB credentials for
Docker, and the email settings below.

### Legal texts

The website shows `/imprint`, `/privacy` and `/terms` to everyone, linked in the footer of every page. Privacy policy
and terms start with a fixed part that describes what Helpy does (`web/src/lib/legal/platform/`, German and English);
the school adds its own plain text below it - and writes the whole legal notice - under *Settings → Legal* on the
website (`GET/PATCH /api/v1/settings/legal`). Changing the school's terms raises `terms_version`, and every account
agrees again before it can go on.

The fixed parts are drafts, not legal advice: have them and the school's texts checked (e.g. by the school's data
protection officer) before going live. In its privacy additions the school names at least its contact, the legal
basis and how long data and server logs are kept.

### Rate limits

`RATE_LIMIT_ENABLED=True` limits the routes anyone can call without logging in, per client IP: login 10 per minute,
confirming a mailed link 10, registering and asking for a mail again 5 (`429` with `Retry-After` above that). Behind
the website (or another proxy) the API only sees that server's IP: list it in `TRUSTED_PROXIES`, so the browser's IP
from `X-Forwarded-For` is used - from anyone else the header is ignored. The website sends that header with every API
call. Off by default (development, tests); switch it on in production together with `TRUSTED_PROXIES`, see
[`web/README.md`](web/README.md) when a reverse proxy sits in front of the website.

### Email

Mails go out over plain SMTP, so any provider works (IServ, Gmail, the school's own server). With `SEND_EMAILS=False`
(the default) they are only logged. Their language is the `email_language` flag; `SCHOOL_NAME` names the software in
every mail, `WEBSITE_URL` is used for links. `TIME_ZONE` (default `Europe/Berlin`) is the school's time zone, so
reminders go out in its afternoon even when the server runs on UTC.

| Provider | `SMTP_HOST` | `SMTP_PORT` | `SMTP_SECURITY` | `SMTP_USER` / `SMTP_PASSWORD` |
|---|---|---|---|---|
| Mailpit (testing) | `localhost` (`mailpit` from the `api` container) | `1025` | `none` | empty |
| Gmail | `smtp.gmail.com` | `587` | `starttls` | the Gmail address / an [app password](https://myaccount.google.com/apppasswords) |

`docker compose up` also starts [Mailpit](https://mailpit.axllent.org/), which catches every mail instead of
delivering it: set `SEND_EMAILS=True` and read them at <http://localhost:8025>.

## Architecture

```
api/                     the backend (Python package, Dockerfile, Postman collection)
  app/
    main.py              FastAPI app, Beanie init, router registration
    config.py            settings from .env (python-decouple)
    src/
      domain/<name>/     models.py (Beanie documents) + schemas.py (API DTOs) per resource
      domain/data/       shared enums (privileges, statuses, event types, ...)
      routers/           one router per resource
      services/          logic spanning several documents (accepting offers, cascading deletes, event log, auth)
  resources/strings.py   user-facing messages
  test/                  unit + integration tests
web/                     the website (SvelteKit)
  messages/              texts in English and German
  src/routes/            pages
  src/lib/               components, API client
compose.yaml             MongoDB + API
```

## License

[MIT](LICENSE)
