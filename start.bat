@echo off
title CleanQuote — Server
echo.
echo  ==========================================
echo   CleanQuote
echo  ==========================================
echo.

:: Install dependencies automatically on first run
if not exist node_modules (
  echo  Installing dependencies ^(first run only^)...
  echo.
  npm install
  echo.
)

:: Open the browser after a short delay while Node starts
start "" cmd /c "ping -n 3 127.0.0.1 >nul && start http://localhost:8080"

:: Start the proxy + static file server
node server.js

echo.
pause
