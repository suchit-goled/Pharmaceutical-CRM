# MedIntel Pharmaceutical CRM

React/TypeScript and FastAPI application for representative visit logging, reviewable AI drafts and synthetic healthcare workflows.

[Hosted demo](https://pharmaceutical-crm-omega.vercel.app) · [Two-minute walkthrough](docs/DEMO.md) · [Validation and limitations](docs/VALIDATION.md)

The hosted demo may run an older revision. These screenshots show local synthetic demo data.

| Representative dashboard | Healthcare directory | Visit workflow |
|---|---|---|
| ![Dashboard](docs/screenshots/review-dashboard.png) | ![Directory](docs/screenshots/review-directory.png) | ![Visit workflow](docs/screenshots/review-interaction.png) |

## Implemented

- React, TypeScript, Redux Toolkit and Tailwind frontend.
- FastAPI, SQLAlchemy and PostgreSQL/SQLite persistence.
- JWT authentication and role-specific patient, doctor, pharmacist, representative and admin workflows.
- Role-gated CRM directories, leads, tasks, interaction history and exports.
- Sequential LangGraph pipeline: extraction → analysis → suggestions → visit intelligence → completeness check → response.
- Optional Groq provider integration; deterministic fallback when the provider is unavailable.
- Synthetic appointment, medication, pharmacy and report workflows.

## What is simulated

Demo people, records, products and dashboard totals are fixtures. Generated scores are heuristic/provider output, not calibrated probabilities, clinical validation or legal compliance certification. A completeness check is not a regulatory review.

Payment endpoints are **simulation only** when `DEMO_MODE=true`; they never confirm payment, change an order or appointment, or provide a payable UPI QR. With demo mode disabled they return 501 until a real gateway is integrated.

There is no persistent LangGraph checkpointer, autonomous scheduling, proven 100k concurrency, or measured productivity improvement. Serverless temporary SQLite storage is disposable, not a durable production database.

## Setup

Requirements: Python 3.12, Node.js 22+ and npm. Python dependencies tested in CI are captured in `requirements-ci.txt`.

```bash
git clone https://github.com/suchit-goled/Pharmaceutical-CRM.git
cd Pharmaceutical-CRM
python -m venv .venv
source .venv/bin/activate
# Windows: .venv\Scripts\activate
pip install -r requirements-ci.txt
cp .env.example .env
```

Set `DATABASE_URL` and `JWT_SECRET_KEY` in `.env`. Generate the secret using `python -c "import secrets; print(secrets.token_hex(32))"`. Set `DEMO_MODE=true` only for a disposable synthetic demo; this seeds demo accounts on an empty database. Production startup rejects missing or weak JWT secrets. Optional `GROQ_API_KEY` enables provider generation.

```bash
# Terminal 1
cd backend
python -m uvicorn app:app --reload
# Terminal 2, from repository root
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`. The Vite proxy sends API requests to `http://127.0.0.1:8000`. The shared Axios client attaches authentication to legacy interaction endpoints as well.

## Tests and evidence

```bash
# From repository root, with the Python environment active
python -m pytest -q
npm run build --prefix frontend
```

Tests create an isolated SQLite database with explicit synthetic fixtures, do not require an AI key, and include anonymous/wrong-role denial and fallback extraction examples. Geocoding uses a mocked response in its unit test. [Validation notes](docs/VALIDATION.md) explain the scope; no clinical accuracy percentage is claimed.

## My contribution

Built role interfaces, FastAPI endpoints, data models, interaction forms and the LangGraph node integration. The AI output remains a draft for human review.

## Planned

Real payment integration, durable deployment storage, evaluation against a larger annotated dataset, persistent graph state and measured end-to-end performance.
