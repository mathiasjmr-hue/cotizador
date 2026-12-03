@echo off
rem Doble clic para probar la plataforma con pagos simulados (Windows). No se cobra dinero.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto sinnode
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=5)?0:1)"
if errorlevel 1 goto sinnode
start "" /min cmd /c "timeout /t 3 >nul & start http://localhost:3000"
node --disable-warning=ExperimentalWarning scripts/demo.js %*
pause
exit /b 0
:sinnode
echo Falta Node.js 22.5 o mas nuevo. Instalalo desde https://nodejs.org (boton LTS) y volve a abrir este archivo.
pause
exit /b 1
