@echo off
setlocal
cd /d "%~dp0.."

set LOG=tools\sync.log
echo ---- run >> "%LOG%"

call :findgit
if not defined GITDIR (
  echo no git found, abort >> "%LOG%"
  goto :done
)
set "PATH=%GITDIR%;%PATH%"
set "CURLDIR=%GITDIR%"
if exist "%GITDIR%\..\..\usr\bin\curl.exe" set "CURLDIR=%GITDIR%\..\..\usr\bin"

rem github.com direct connect is often blocked on this network.
rem probe common local proxy ports first, use the first one that reaches github.
set "GITPROXY="
call :findproxy
if defined GITPROXY (
  echo proxy ok >> "%LOG%"
) else (
  echo proxy none >> "%LOG%"
)

git add -A
git diff --cached --quiet
if %errorlevel%==0 (
  echo no staged change, skip >> "%LOG%"
  goto :done
)

git -c user.name="zzm1387562" -c user.email="337397844+zzm1387562@users.noreply.github.com" commit -m "chore(auto): local sync" >> "%LOG%" 2>&1
if not %errorlevel%==0 (
  echo commit failed >> "%LOG%"
  goto :done
)

git %GITPROXY% push origin main >> "%LOG%" 2>&1
if %errorlevel%==0 (
  echo pushed >> "%LOG%"
) else (
  echo push failed, will retry next run >> "%LOG%"
)

goto :done

:findproxy
for %%P in (7890 7891 10809 10808 1080 2080) do (
  if not defined GITPROXY (
    "%CURLDIR%\curl.exe" -s -o NUL -m 4 -x "http://127.0.0.1:%%P" https://github.com
    if not errorlevel 1 set "GITPROXY=-c http.proxy=http://127.0.0.1:%%P -c https.proxy=http://127.0.0.1:%%P"
  )
)
goto :eof

:findgit
rem Prefer a real Git installation. Fall back to the PortableGit shipped
rem with WorkBuddy; the version folder changes on upgrade, so glob it.
if exist "C:\Program Files\Git\cmd\git.exe" (
  set "GITDIR=C:\Program Files\Git\cmd"
  goto :eof
)
for /d %%D in ("D:\ai\WorkBuddy\versions\*") do (
  if exist "%%D\resources\vendor\PortableGit\mingw64\bin\git.exe" (
    set "GITDIR=%%D\resources\vendor\PortableGit\mingw64\bin"
  )
)
goto :eof

:done
echo ---- end >> "%LOG%"
endlocal
