@echo off
setlocal DisableDelayedExpansion
chcp 65001 >nul
if not exist "%~dp0bridge\runtime\node.exe" goto missing
if not exist "%~dp0install.cjs" goto missing
if not exist "%~dp0bridge\DeepSeek-plugin\index.js" goto missing
"%~dp0bridge\runtime\node.exe" "%~dp0install.cjs" WorkBuddy
set "result=%errorlevel%"
goto done
:missing
echo 安装文件不完整。请右键比赛 ZIP，选择「全部解压」，再从解压后的文件夹运行此入口。
echo 请检查同一文件夹内有 install.cjs 和 bridge\runtime\node.exe。
set "result=2"
:done
pause
exit /b %result%
