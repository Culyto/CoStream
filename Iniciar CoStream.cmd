@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js 22 o superior es necesario. Instala Node.js y vuelve a abrir este archivo.
  pause
  exit /b 1
)
node "%~dp0launcher.mjs"
if errorlevel 1 pause
