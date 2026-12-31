@echo off
setlocal DisableDelayedExpansion
chcp 65001 >nul
"%~dp0bridge\runtime\node.exe" "%~dp0bridge\start-mcp.mjs" --hub-only
if errorlevel 1 goto done
"%~dp0bridge\runtime\node.exe" "%~dp0check-connection.cjs"
:done
set "result=%errorlevel%"
pause
exit /b %result%
