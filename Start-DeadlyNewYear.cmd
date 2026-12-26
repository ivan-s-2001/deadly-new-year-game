@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Требуется Node.js 22 или выше: https://nodejs.org/ & pause & exit /b 1)
echo Запуск локального сервера игры...
start "Смертельный Новый год - сервер" cmd /k "node src\server.mjs"
powershell -NoProfile -Command "$limit=(Get-Date).AddSeconds(10); while((Get-Date) -lt $limit){try {Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8731/api/state' -TimeoutSec 1 | Out-Null; exit 0} catch {Start-Sleep -Milliseconds 250}}; exit 1"
if errorlevel 1 (echo Сервер не запустился. Проверьте окно сервера и порт 8731. & pause & exit /b 1)
start "" "http://127.0.0.1:8731/tv"
echo Закрывайте сервер только после окончания игры.
