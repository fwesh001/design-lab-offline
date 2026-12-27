@echo off
rem Design Lab launcher — dedicated profile so --allow-file-access-from-files
rem is honoured even when Chrome/Edge is already running with normal profile.
set "APP=%~dp0index.html"
set "PROFILE=%~dp0.chrome-profile"
set "ARGS=--allow-file-access-from-files --user-data-dir="%PROFILE%" --no-first-run --disable-extensions"
set "URL=file:///%APP:\=/%"

if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" %ARGS% "%URL%"
  exit /b
)
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" %ARGS% "%URL%"
  exit /b
)
if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" (
  start "" "%LocalAppData%\Google\Chrome\Application\chrome.exe" %ARGS% "%URL%"
  exit /b
)
where chrome >nul 2>nul
if %errorlevel%==0 (
  start "" chrome %ARGS% "%URL%"
  exit /b
)
rem Edge fallback (Windows 10/11; Edge on Win7 also works if installed)
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" %ARGS% "%URL%"
  exit /b
)
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" %ARGS% "%URL%"
  exit /b
)
where msedge >nul 2>nul
if %errorlevel%==0 (
  start "" msedge %ARGS% "%URL%"
  exit /b
)
echo Chrome or Edge was not found. Install Chrome 109 (last Windows 7 version), then run this again.
pause
