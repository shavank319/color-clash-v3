@echo off
setlocal
cd /d "%~dp0"
if not exist package.json (
  echo Please extract the complete ZIP first, then run this launcher inside the Color-Clash folder.
  pause
  exit /b 1
)
where npm.cmd >nul 2>&1 || (echo Install Node.js 24 or newer and try again. & pause & exit /b 1)
if not exist node_modules\.bin\vite.cmd (
  if exist package-lock.json (
    call npm.cmd ci --include=dev
  ) else (
    echo package-lock.json is missing. Installing dependencies to generate it.
    call npm.cmd install --include=dev
  )
  if errorlevel 1 goto failed
)
call npm.cmd run build
if errorlevel 1 goto failed
call npm.cmd run local
if errorlevel 1 goto failed
exit /b
:failed
echo Could not start Color Clash. Check the message above.
pause
exit /b 1
