@echo off
echo ===================================================
echo MedIntel AI Pharmaceutical CRM - Daily Audit Runner
echo ===================================================
cd /d "%~dp0.."

if exist backend\.venv\Scripts\python.exe (
    backend\.venv\Scripts\python.exe scripts\daily_audit_runner.py
) else (
    python scripts\daily_audit_runner.py
)
echo.
echo Daily audit run finished.
