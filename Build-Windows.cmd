@echo off
chcp 65001 >nul
cd /d "%~dp0"
where npm >nul 2>nul || (echo Требуется Node.js и npm. & pause & exit /b 1)
call npm install --no-audit --no-fund || (pause & exit /b 1)
call npm test || (pause & exit /b 1)
call npm run build:win || (pause & exit /b 1)
echo EXE находится в папке dist.
pause
