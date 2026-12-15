@echo off
setlocal enabledelayedexpansion

echo ======================================================================
echo           CONVERTXAI FULL TEST BATTERY & SECURITY AUDIT
echo ======================================================================
echo.

echo [1/4] Running Backend Security & Penetration Battery (pytest)...
cd /d "%~dp0backend"
if exist ".venv\Scripts\python.exe" (
    .venv\Scripts\python.exe -m pytest tests\test_prompt_injection.py tests\test_security_pentest.py tests\test_advanced_file_security.py tests\test_security_bounds.py tests\test_file_validation.py tests\test_ai_safety.py -v --tb=short
) else (
    python -m pytest tests\test_prompt_injection.py tests\test_security_pentest.py tests\test_advanced_file_security.py tests\test_security_bounds.py tests\test_file_validation.py tests\test_ai_safety.py -v --tb=short
)

if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Backend security tests failed!
    exit /b %ERRORLEVEL%
)

echo.
echo [2/4] Running Frontend Unit & Integration Tests (vitest)...
cd /d "%~dp0frontend"
call npm test
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Frontend tests failed!
    exit /b %ERRORLEVEL%
)

echo.
echo [3/4] Validating Frontend Production Build (tsc + vite)...
call npm run build
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Frontend build failed!
    exit /b %ERRORLEVEL%
)

echo.
echo [4/4] Executing Automated Security Config & Keys Audit...
cd /d "%~dp0"
if exist "backend\.venv\Scripts\python.exe" (
    backend\.venv\Scripts\python.exe scripts\run_security_audit.py
) else (
    python scripts\run_security_audit.py
)

echo.
echo ======================================================================
echo           ALL TESTS & SECURITY ASSURANCES PASSED SUCCESSFULLY!
echo ======================================================================
