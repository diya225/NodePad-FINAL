@echo off
echo ================================
echo NodePad Backend Compiler (Windows)
echo ================================
echo.

REM Check if gcc is available
where gcc >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: GCC not found!
    echo Please install MinGW or TDM-GCC from:
    echo - MinGW: https://sourceforge.net/projects/mingw/
    echo - TDM-GCC: https://jmeubank.github.io/tdm-gcc/
    echo.
    pause
    exit /b 1
)

echo Compiling backend server...
gcc backend_server.c -o backend_server.exe -lws2_32

if %ERRORLEVEL% EQU 0 (
    echo.
    echo ================================
    echo Compilation successful!
    echo ================================
    echo.
    echo To run the backend server:
    echo   backend_server.exe
    echo.
    echo The server will start on http://localhost:8080
    echo.
) else (
    echo.
    echo ================================
    echo Compilation FAILED!
    echo ================================
    echo Please check the error messages above.
    echo.
)

pause
