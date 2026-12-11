@echo off
setlocal
title GomiCal - Local App
cd /d "%~dp0"
if errorlevel 1 goto folder_error

where node >nul 2>&1
if errorlevel 1 goto node_missing

if exist "node_modules\vite\bin\vite.js" goto launch
where npm >nul 2>&1
if errorlevel 1 goto node_missing
echo Installing GomiCal dependencies for the first launch...
echo This step needs an internet connection.
call npm ci
if errorlevel 1 goto install_error

:launch
echo How would you like to open GomiCal?
echo.
echo   1. Use any browser I choose - show me the address
echo   2. Open my Windows default browser automatically
echo.
choice /c 12 /n /m "Choose 1 or 2: "
if errorlevel 2 goto default_browser
if errorlevel 1 goto manual_browser
goto launch_error

:manual_browser
echo.
echo Open this address in Chrome, Edge, Firefox, or any browser you prefer:
echo.
echo   http://127.0.0.1:5173/
echo.
echo Wait for Vite to say ready before opening the address.
echo Keep this window open while using the app.
echo Close this window to stop GomiCal.
echo.
node "node_modules\vite\bin\vite.js" --host 127.0.0.1 --port 5173 --strictPort
if errorlevel 1 goto launch_error
exit /b 0

:default_browser
echo.
echo Starting GomiCal and opening your default browser...
echo You can also open http://127.0.0.1:5173/ in another browser.
echo Keep this window open while using the app.
echo Close this window to stop GomiCal.
echo.
node "node_modules\vite\bin\vite.js" --host 127.0.0.1 --port 5173 --strictPort --open
if errorlevel 1 goto launch_error
exit /b 0

:node_missing
echo Node.js and npm are required to run GomiCal.
echo Install Node.js LTS from https://nodejs.org/ then double-click this file again.
pause
exit /b 1

:folder_error
echo Could not open the GomiCal folder. Keep this launcher in the project folder.
pause
exit /b 1

:install_error
echo Dependency installation failed. Check the error above and your internet connection.
pause
exit /b 1

:launch_error
echo GomiCal could not start. Check the error above.
echo If port 5173 is already in use, close the other GomiCal window before trying again.
pause
exit /b 1
