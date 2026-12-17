@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 22 or later, or deploy the prebuilt dist folder.
 pause
 exit /b 1
)
start "" "http://localhost:8000/"
node serve.cjs
pause
