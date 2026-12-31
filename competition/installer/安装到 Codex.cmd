@echo off
setlocal
chcp 65001 >nul
"%~dp0bridge\runtime\node.exe" "%~dp0codex-setup.cjs"
set "code=%errorlevel%"
pause
exit /b %code%
