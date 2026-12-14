# OPINTRIA Quick Start Guide

## Option 1: One-Click Windows Scripts

1. Run `setup.bat` to create `.venv`, install Python & Node dependencies, run Alembic migrations, train the baseline ML artifact, and build the frontend bundle.
2. Run `run.bat` to launch the server at `http://127.0.0.1:8040/dashboard`.
3. Run `test.bat` to execute Pytest and Vitest suites.

## Option 2: Manual Setup (PowerShell)

```powershell
copy .env.example .env
python -m venv .venv
.\.venv\Scripts\pip.exe install -r backend\requirements.txt
cd backend
..\.venv\Scripts\alembic.exe upgrade head
cd ..
.\.venv\Scripts\python.exe scripts\train_ml.py
cd frontend
npm install
npm run build
cd ..\backend
..\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
```

## Option 3: PostgreSQL Configuration

Update `.env`:
```env
DATABASE_URL=postgresql+psycopg://postgres:your_password@localhost:5432/opintria
```
Create the `opintria` database in PostgreSQL, then run `alembic upgrade head`.

## Option 4: Docker Compose

```bash
docker compose up --build
```
Access the app at `http://localhost:8000/dashboard`.
