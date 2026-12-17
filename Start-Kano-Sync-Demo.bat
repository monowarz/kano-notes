@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is required for the temporary local sync and sharing demo.
  pause
) else (
  start "Kano temporary sync and sharing demo" cmd /k node start-sync-demo.cjs
  timeout /t 2 /nobreak >nul
  start "" "http://127.0.0.1:8001/"
)
