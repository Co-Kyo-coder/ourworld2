@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js 22 or newer to host Tidehaven.
  pause
  exit /b 1
)
node server.cjs
pause
