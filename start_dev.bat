@echo off
echo ========================================================
echo   Starting ConvertX AI (DocuFlow AI) Development Servers
echo ========================================================
cd /d "%~dp0"

echo [1/2] Launching Backend API on http://localhost:8000...
start "ConvertX AI - Backend API" cmd /k "cd backend && (if exist .venv\Scripts\activate (call .venv\Scripts\activate) else (call venv\Scripts\activate)) && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload"

echo [2/2] Launching Frontend UI on http://localhost:5175...
start "ConvertX AI - Frontend UI" cmd /k "cd frontend && npm run dev"

echo.
echo ========================================================
echo   Services are running!
echo   - Web UI:       http://localhost:5175
echo   - Backend API:  http://localhost:8000
echo   - Swagger Docs: http://localhost:8000/docs
echo ========================================================

