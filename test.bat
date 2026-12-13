@echo off
setlocal
echo === Running OPINTRIA Test Suite ===

if not exist ".venv\Scripts\pytest.exe" (
    echo [ERROR] Virtual environment not found. Run setup.bat first.
    exit /b 1
)

.\.venv\Scripts\pytest.exe backend\tests\test_opintria.py -v
if errorlevel 1 (
    echo [FAIL] Backend tests failed.
    exit /b 1
)

pushd frontend
call npm test
if errorlevel 1 (
    popd
    echo [FAIL] Frontend tests failed.
    exit /b 1
)
popd

echo [PASS] All OPINTRIA backend and frontend tests passed.
exit /b 0
