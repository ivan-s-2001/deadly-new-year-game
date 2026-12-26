@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Требуется Node.js 22 или выше. & pause & exit /b 1)
start "Демонстрация - сервер" cmd /k "node scripts\demo.mjs"
powershell -NoProfile -Command "$limit=(Get-Date).AddSeconds(10); while((Get-Date) -lt $limit){try {Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8732/api/state' -TimeoutSec 1 | Out-Null; exit 0} catch {Start-Sleep -Milliseconds 250}}; exit 1"
if errorlevel 1 (echo Сервер не запустился. Проверьте окно сервера. & pause & exit /b 1)
start "" "http://127.0.0.1:8732/tv"
