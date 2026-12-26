@echo off
setlocal
cd /d "%~dp0"
where npm.cmd >nul 2>&1 || (echo Install Node.js 24 or newer and try again. & pause & exit /b 1)
if not exist node_modules\.bin\vite.cmd (
  call npm.cmd ci --include=dev
  if errorlevel 1 goto failed
)
call npm.cmd run build
if errorlevel 1 goto failed
call npm.cmd run local
if errorlevel 1 goto failed
exit /b
:failed
echo Could not start Color Clash. Check the message above. See the error above.
pause
exit /b 1
