@echo off
cd /d "%~dp0"
echo.
echo ========================================
echo   CastingVision - Запуск с туннелем
echo ========================================
echo.

echo [1/2] Запускаю сервер CastingVision...
start "CastingVision Server" cmd /k "npm start"

timeout /t 3 /nobreak >nul

echo [2/2] Запускаю ngrok туннель...
start "CastingVision Tunnel" cmd /k "python tunnel.py"

echo.
echo Готово. Закройте окна для остановки.
pause
