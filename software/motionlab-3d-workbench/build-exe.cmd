@echo off
setlocal
cd /d "%~dp0"

echo MotionLab 3D Workbench - build standalone .exe
echo ===============================================
echo.

if not exist "node_modules\electron\dist\electron.exe" (
  echo Electron is not installed yet. Installing dependencies...
  npm.cmd install
  if errorlevel 1 (
    echo.
    echo Install failed. Make sure Node.js is installed: https://nodejs.org/
    pause
    goto :eof
  )
)

echo.
echo Building portable .exe (this takes 1-3 minutes)...
echo Output will appear in: dist\
echo.

npm.cmd run dist
if errorlevel 1 (
  echo.
  echo Build failed. See output above for details.
  pause
  goto :eof
)

echo.
echo ================================================
echo Build complete!
echo.
echo Find your .exe in:  %~dp0dist\
echo.
explorer "%~dp0dist"
pause
