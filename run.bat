@echo off
setlocal
if not exist ".venv\Scripts\uvicorn.exe" (
    echo [ERROR] Virtual environment not found. Run setup.bat first.
    exit /b 1
)

echo === Starting OPINTRIA Server ===
echo Application URL: http://127.0.0.1:8040/dashboard
echo API Docs URL:    http://127.0.0.1:8040/docs
echo Press Ctrl+C to stop.
echo.

pushd backend
..\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8040
set EXIT_CODE=%errorlevel%
popd

if not "%EXIT_CODE%"=="0" (
    echo [ERROR] Server exited with code %EXIT_CODE%.
    pause
)
exit /b %EXIT_CODE%
