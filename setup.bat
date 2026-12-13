@echo off
setlocal
echo === OPINTRIA Windows Setup ===

python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python is not installed or not on PATH. Install Python 3.10+ and retry.
    exit /b 1
)

node --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not on PATH. Install Node.js 18+ and retry.
    exit /b 1
)

if not exist ".env" (
    copy ".env.example" ".env" >nul
    echo [INFO] Created .env from .env.example
) else (
    echo [INFO] Existing .env preserved.
)

if not exist ".venv" (
    echo [INFO] Creating Python virtual environment...
    python -m venv .venv
    if errorlevel 1 exit /b 1
)

echo [INFO] Installing backend Python dependencies...
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\pip.exe install -r backend\requirements.txt
if errorlevel 1 exit /b 1

echo [INFO] Running database migrations...
pushd backend
..\.venv\Scripts\alembic.exe upgrade head
if errorlevel 1 (
    popd
    exit /b 1
)
popd

echo [INFO] Training ML review authenticity baseline model...
.\.venv\Scripts\python.exe scripts\train_ml.py
if errorlevel 1 exit /b 1

echo [INFO] Populating initial product catalog and review dataset...
.\.venv\Scripts\python.exe scripts\populate_catalog.py
if errorlevel 1 exit /b 1

echo [INFO] Installing frontend dependencies and building production bundle...
pushd frontend
call npm install
if errorlevel 1 (
    popd
    exit /b 1
)
call npm run build
if errorlevel 1 (
    popd
    exit /b 1
)
popd

echo [SUCCESS] OPINTRIA setup complete. Run run.bat to start the application.
endlocal
