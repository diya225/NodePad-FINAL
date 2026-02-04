@echo off
title NodePad Launcher

:menu
cls
echo ========================================
echo       NodePad - DSA Text Editor
echo ========================================
echo.
echo 1. Build Backend (First time setup)
echo 2. Start Backend Server
echo 3. Open Frontend (Browser)
echo 4. Build and Start (Complete Setup)
echo 5. Exit
echo.
echo ========================================
choice /c 12345 /n /m "Select an option (1-5): "

if errorlevel 5 goto exit
if errorlevel 4 goto buildandstart
if errorlevel 3 goto frontend
if errorlevel 2 goto backend
if errorlevel 1 goto build

:build
cls
echo Building backend...
echo.
call build_windows.bat
echo.
pause
goto menu

:backend
cls
echo Starting backend server...
echo.
echo The server will run on http://localhost:8080
echo Press Ctrl+C to stop the server
echo.
if not exist backend_server.exe (
    echo ERROR: Backend not compiled!
    echo Please run option 1 first to build the backend.
    echo.
    pause
    goto menu
)
backend_server.exe
pause
goto menu

:frontend
cls
echo Opening frontend in browser...
echo.
if not exist index.html (
    echo ERROR: index.html not found!
    echo Please make sure all files are in the same directory.
    pause
    goto menu
)
start index.html
echo Frontend opened in your default browser!
echo Make sure the backend server is running (option 2)
echo.
pause
goto menu

:buildandstart
cls
echo Complete setup: Building and starting...
echo.

REM Check if backend exists
if not exist backend_server.exe (
    echo Step 1: Building backend...
    call build_windows.bat
    echo.
)

REM Start backend in new window
echo Step 2: Starting backend server...
start "NodePad Backend" cmd /k backend_server.exe

REM Wait a moment for server to start
timeout /t 2 /nobreak >nul

REM Open frontend
echo Step 3: Opening frontend...
start index.html

echo.
echo ========================================
echo Setup complete!
echo ========================================
echo.
echo - Backend server is running in a separate window
echo - Frontend is open in your browser
echo - Close the backend window to stop the server
echo.
pause
goto menu

:exit
echo.
echo Thanks for using NodePad!
echo.
timeout /t 2 /nobreak >nul
exit

