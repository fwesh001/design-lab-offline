@echo off
setlocal EnableExtensions
rem Design Lab launcher v2.13 - dedicated profile so
rem --allow-file-access-from-files is honoured even when Chrome/Edge
rem is already running with the normal profile.
rem Shop fix: finds Chrome/Edge/Brave in more places, a portable
rem browser folder beside the app, and offers the bundled Edge 109
rem offline installer when no browser is found (Windows 7 PCs).
set "APP=%~dp0index.html"
set "PROFILE=%~dp0.chrome-profile"
set "ARGS=--allow-file-access-from-files --user-data-dir="%PROFILE%" --no-first-run --no-default-browser-check --disable-extensions --disable-sync"
set "URL=file:///%APP:\=/%"
set "BROWSER="

rem 1) Portable browser shipped beside the app (optional)
call :check "%~dp0browser\msedge.exe"
call :check "%~dp0browser\chrome.exe"
call :check "%~dp0..\browser\msedge.exe"
call :check "%~dp0..\browser\chrome.exe"
if defined BROWSER goto launch

rem 2) Google Chrome (64-bit, 32-bit, per-user, Beta)
call :check "%ProgramFiles%\Google\Chrome\Application\chrome.exe"
call :check "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
call :check "%LocalAppData%\Google\Chrome\Application\chrome.exe"
call :check "%ProgramFiles%\Google\Chrome Beta\Application\chrome.exe"
call :check "%ProgramFiles(x86)%\Google\Chrome Beta\Application\chrome.exe"
call :check "%LocalAppData%\Google\Chrome SxS\Application\chrome.exe"
if defined BROWSER goto launch

rem 3) Microsoft Edge (Win7 last version is Edge 109)
call :check "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
call :check "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
call :check "%LocalAppData%\Microsoft\Edge\Application\msedge.exe"
call :check "%ProgramFiles(x86)%\Microsoft\Edge Beta\Application\msedge.exe"
call :check "%ProgramFiles%\Microsoft\Edge Beta\Application\msedge.exe"
if defined BROWSER goto launch

rem 4) Brave (Chromium-based, same flags work)
call :check "%ProgramFiles%\BraveSoftware\Brave-Browser\Application\brave.exe"
call :check "%ProgramFiles(x86)%\BraveSoftware\Brave-Browser\Application\brave.exe"
call :check "%LocalAppData%\BraveSoftware\Brave-Browser\Application\brave.exe"
if defined BROWSER goto launch

rem 5) Anything on PATH
for /f "delims=" %%I in ('where chrome 2^>nul') do if not defined BROWSER set "BROWSER=%%I"
for /f "delims=" %%I in ('where msedge 2^>nul') do if not defined BROWSER set "BROWSER=%%I"
for /f "delims=" %%I in ('where brave 2^>nul') do if not defined BROWSER set "BROWSER=%%I"
if defined BROWSER goto launch

rem 6) No browser: offer the Edge 109 offline installer if present
set "INSTALLER="
if exist "%~dp0MicrosoftEdge_X64_109.0.1518.140.exe" set "INSTALLER=%~dp0MicrosoftEdge_X64_109.0.1518.140.exe"
if not defined INSTALLER if exist "%~dp0..\MicrosoftEdge_X64_109.0.1518.140.exe" set "INSTALLER=%~dp0..\MicrosoftEdge_X64_109.0.1518.140.exe"
if not defined INSTALLER if exist "%USERPROFILE%\Desktop\MicrosoftEdge_X64_109.0.1518.140.exe" set "INSTALLER=%USERPROFILE%\Desktop\MicrosoftEdge_X64_109.0.1518.140.exe"
if not defined INSTALLER if exist "%USERPROFILE%\Downloads\MicrosoftEdge_X64_109.0.1518.140.exe" set "INSTALLER=%USERPROFILE%\Downloads\MicrosoftEdge_X64_109.0.1518.140.exe"

echo.
echo  Design Lab needs Chrome or Edge. Neither was found on this PC.
echo  Internet Explorer (the blue e) cannot run Design Lab.
echo.
echo  BEFORE installing: set the Windows date and time correctly
echo  (click the clock, bottom-right). A wrong date can stop the
echo  installer and the activation code from working.
echo.
if defined INSTALLER (
  echo  Found the offline installer:
  echo    %INSTALLER%
  echo  Edge 109 is the last Edge version for Windows 7. No internet
  echo  is needed to install it.
  echo.
  echo  Press any key to install Edge now, wait for it to finish,
  echo  then this launcher will open Design Lab.
  pause >nul
  start /wait "" "%INSTALLER%"
  call :check "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
  call :check "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
  call :check "%LocalAppData%\Microsoft\Edge\Application\msedge.exe"
  if defined BROWSER goto launch
  echo.
  echo  Edge still was not found. If the installer finished, restart
  echo  the PC, then double-click "Start Design Lab.bat" again.
  pause
  exit /b 1
)
echo  Copy "MicrosoftEdge_X64_109.0.1518.140.exe" (134 MB, from
echo  ZCODE Studio) into this folder or onto the Desktop, then
echo  double-click "Start Design Lab.bat" again - it will offer
echo  to install Edge for you. No internet is needed.
echo.
pause
exit /b 1

:launch
start "" "%BROWSER%" %ARGS% "%URL%"
exit /b 0

:check
if not defined BROWSER if exist "%~1" set "BROWSER=%~1"
exit /b
