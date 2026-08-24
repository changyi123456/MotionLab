@echo off
setlocal
cd /d "%~dp0"
if exist "node_modules\electron\dist\electron.exe" (
  npm.cmd run start
  goto :eof
)
echo.
echo MotionLab 3D Workbench - first-time setup needed
echo ================================================
echo.
echo Electron is not installed yet. Install dependencies now? (about 200 MB, ~2 min)
echo.
choice /c YN /m "Install now"
if errorlevel 2 goto :cancel

echo.
echo Running npm install...
npm.cmd install
if errorlevel 1 (
  echo.
  echo Install failed. Make sure Node.js is installed: https://nodejs.org/
  pause
  goto :eof
)
echo.
echo Install complete. Starting MotionLab 3D...
npm.cmd run start
goto :eof

:cancel
echo Cancelled. Run 'npm install' manually when ready, then double-click this file again.
pause
