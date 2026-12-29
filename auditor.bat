@echo off
rem Abre el auditor. La primera vez lo prepara: instala lo que le falta y fabrica «Website Auditor.exe».
title Website Auditor
cd /d "%~dp0"
where node >nul 2>nul || (echo Falta Node.js. Descargalo de https://nodejs.org, instalalo y vuelve a abrir este archivo. & goto mal)
if not exist node_modules call npm install --omit=dev
if not exist node_modules goto mal
set "CSC=%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "Website Auditor.exe" if exist "%CSC%" "%CSC%" /nologo /target:winexe /optimize /win32icon:icono.ico /r:System.Windows.Forms.dll "/out:Website Auditor.exe" programa\Auditor.cs
if exist "Website Auditor.exe" (start "" "Website Auditor.exe" & exit /b 0)
rem Sin compilador tambien funciona: se abre en el navegador y esta ventana se queda abierta.
node servidor.mjs
:mal
pause
