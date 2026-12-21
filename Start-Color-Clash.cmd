@echo off
setlocal
cd /d "%~dp0"
where npm.cmd >nul 2>&1 || (echo Install Node.js 24 or newer and try again. & pause & exit /b 1)
if not exist node_modules\.bin\vite.cmd (
  call npm.cmd ci
  if errorlevel 1 goto failed
)
call npm.cmd run build
if errorlevel 1 goto failed
set "PORT=3001"
set "SCORE_FILE=%CD%\scores.json"
set "OPEN_GAME=1"
call npm.cmd start
if errorlevel 1 goto failed
exit /b
:failed
echo Could not start Color Clash. Check the message above. If port 3001 is busy, close the old server first.
pause
exit /b 1
