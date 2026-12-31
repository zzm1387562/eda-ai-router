@echo off
setlocal
chcp 65001 >nul
"%~dp0bridge\runtime\node.exe" "%~dp0bridge\open-pet.cjs"
if errorlevel 1 pause
exit /b %errorlevel%
