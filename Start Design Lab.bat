@echo off
setlocal EnableExtensions
rem Design Lab launcher v2.22 - dedicated profile so
rem --allow-file-access-from-files is honoured even when Chrome/Edge
rem is already running with the normal profile.
rem Browser hunt order: portable folder, Windows registry App Paths,
rem standard install folders, every user profile on this PC, the
rem default-browser registration + pinned/Desktop/Start shortcuts
rem (PowerShell, read-only), other drives, PATH. Only when all of
rem that fails does it offer the Edge 109 offline installer.
rem Shop fix v2.22: Chrome was on the taskbar but installed under a
rem different user/drive, so the old fixed-path checks missed it.
title Design Lab
set "APP=%~dp0index.html"
set "PROFILE=%~dp0.chrome-profile"
set "ARGS=--allow-file-access-from-files --user-data-dir="%PROFILE%" --no-first-run --no-default-browser-check --disable-extensions --disable-sync"
set "URL=file:///%APP:\=/%?via=launcher"
set "PF=%ProgramFiles%"
set "PF86=%ProgramFiles(x86)%"
set "PW=%ProgramW6432%"
set "LAD=%LocalAppData%"
set "SYS=%SystemDrive%"
if not defined SYS set "SYS=C:"
set "TRIED="

:detect
set "BROWSER="

rem 1) Portable browser shipped beside the app (optional)
call :check "%~dp0browser\msedge.exe"
call :check "%~dp0browser\chrome.exe"
call :check "%~dp0..\browser\msedge.exe"
call :check "%~dp0..\browser\chrome.exe"
if defined BROWSER goto launch

rem 2) Registry App Paths - where Windows itself records each
rem    browser's real location, whichever user/drive installed it
call :regapp chrome.exe
call :regapp msedge.exe
call :regapp brave.exe
call :regapp chromium.exe
call :regapp vivaldi.exe
if defined BROWSER goto launch

rem 3) Standard install folders (64-bit, 32-bit, per-user)
call :stdpaths "%PF%"
call :stdpaths "%PF86%"
call :stdpaths "%PW%"
call :check "%LAD%\Google\Chrome\Application\chrome.exe"
call :check "%LAD%\Google\Chrome Beta\Application\chrome.exe"
call :check "%LAD%\Google\Chrome SxS\Application\chrome.exe"
call :check "%LAD%\Microsoft\Edge\Application\msedge.exe"
call :check "%LAD%\BraveSoftware\Brave-Browser\Application\brave.exe"
call :check "%LAD%\Chromium\Application\chrome.exe"
call :check "%LAD%\Vivaldi\Application\vivaldi.exe"
if defined BROWSER goto launch

rem 4) Every user profile on the system drive (browser may have
rem    been installed while signed in as a different user)
for /d %%U in ("%SYS%\Users\*") do call :scanuser "%%U"
for /d %%U in ("%SYS%\Documents and Settings\*") do call :scanuser "%%U"
if defined BROWSER goto launch

rem 5) Default-browser registration + pinned taskbar / Desktop /
rem    Start Menu shortcuts, read with PowerShell (ships with
rem    Windows 7; read-only, nothing is changed)
call :psfallback
if defined BROWSER goto launch

rem 6) Other drives: Program Files + user profiles on C: to H:
rem    and on the drive this app folder sits on
for %%D in (C D E F G H) do call :scandrive %%D
call :scandrive %~d0
if defined BROWSER goto launch

rem 7) Anything on PATH
for /f "delims=" %%I in ('where chrome 2^>nul') do call :check "%%I"
for /f "delims=" %%I in ('where msedge 2^>nul') do call :check "%%I"
for /f "delims=" %%I in ('where brave 2^>nul') do call :check "%%I"
if defined BROWSER goto launch

rem 8) No browser anywhere: offer the Edge 109 offline installer
if defined TRIED goto giveup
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
if not defined INSTALLER goto noinstaller
echo  Found the offline installer:
echo    %INSTALLER%
echo  Edge 109 is the last Edge version for Windows 7. No internet
echo  is needed to install it.
echo.
echo  Press any key to install Edge now, wait for it to finish,
echo  then this launcher will open Design Lab.
pause >nul
set "TRIED=1"
start /wait "" "%INSTALLER%"
goto detect

:noinstaller
echo  Copy "MicrosoftEdge_X64_109.0.1518.140.exe" (134 MB, from
echo  ZCODE Studio) into this folder or onto the Desktop, then
echo  double-click "Start Design Lab.bat" again - it will offer
echo  to install Edge for you. No internet is needed.
echo.
pause
exit /b 1

:giveup
echo.
echo  Edge still was not found after installing. Restart the PC,
echo  then double-click "Start Design Lab.bat" again.
echo.
pause
exit /b 1

:launch
start "" "%BROWSER%" %ARGS% "%URL%"
exit /b 0

rem ---- subroutines ----

:check
if not defined BROWSER if exist "%~1" set "BROWSER=%~1"
exit /b

:checkexp
rem Like :check, but first expands %%VARIABLES%% and strips quotes
rem (registry values can be REG_EXPAND_SZ or quoted).
if defined BROWSER exit /b
set "CAND=%~1"
if not defined CAND exit /b
set "CAND=%CAND:"=%"
call set "CAND=%CAND%"
if exist "%CAND%" set "BROWSER=%CAND%"
exit /b

:regapp
rem %1 = exe name, e.g. chrome.exe. Checks per-user, machine and
rem 32-bit-on-64-bit App Paths registrations.
call :regkey "HKCU\Software\Microsoft\Windows\CurrentVersion\App Paths\%~1"
call :regkey "HKLM\Software\Microsoft\Windows\CurrentVersion\App Paths\%~1"
call :regkey "HKLM\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths\%~1"
exit /b

:regkey
if defined BROWSER exit /b
for /f "tokens=2*" %%A in ('reg query "%~1" /ve 2^>nul ^| findstr /i /c:"REG_SZ" /c:"REG_EXPAND_SZ"') do call :checkexp "%%B"
exit /b

:stdpaths
rem %1 = a Program Files folder. Checks every browser under it.
if defined BROWSER exit /b
if "%~1"=="" exit /b
call :check "%~1\Google\Chrome\Application\chrome.exe"
call :check "%~1\Google\Chrome Beta\Application\chrome.exe"
call :check "%~1\Microsoft\Edge\Application\msedge.exe"
call :check "%~1\Microsoft\Edge Beta\Application\msedge.exe"
call :check "%~1\BraveSoftware\Brave-Browser\Application\brave.exe"
call :check "%~1\Chromium\Application\chrome.exe"
call :check "%~1\Vivaldi\Application\vivaldi.exe"
exit /b

:scanuser
rem %1 = a user profile folder. Per-user installs plus a browser
rem exe dropped on the Desktop/Downloads (or one folder deep).
if defined BROWSER exit /b
call :check "%~1\AppData\Local\Google\Chrome\Application\chrome.exe"
call :check "%~1\AppData\Local\Google\Chrome Beta\Application\chrome.exe"
call :check "%~1\AppData\Local\Microsoft\Edge\Application\msedge.exe"
call :check "%~1\AppData\Local\BraveSoftware\Brave-Browser\Application\brave.exe"
call :check "%~1\AppData\Local\Chromium\Application\chrome.exe"
call :check "%~1\AppData\Local\Vivaldi\Application\vivaldi.exe"
call :check "%~1\Local Settings\Application Data\Google\Chrome\Application\chrome.exe"
call :check "%~1\Desktop\chrome.exe"
call :check "%~1\Desktop\msedge.exe"
call :check "%~1\Downloads\chrome.exe"
call :check "%~1\Downloads\msedge.exe"
for /d %%D in ("%~1\Desktop\*") do call :check "%%D\chrome.exe"
for /d %%D in ("%~1\Desktop\*") do call :check "%%D\msedge.exe"
for /d %%D in ("%~1\Downloads\*") do call :check "%%D\chrome.exe"
for /d %%D in ("%~1\Downloads\*") do call :check "%%D\msedge.exe"
exit /b

:scandrive
rem %1 = drive letter (with or without colon).
if defined BROWSER exit /b
set "DR=%~1"
set "DR=%DR:~0,1%"
if not exist "%DR%:\" exit /b
call :stdpaths "%DR%:\Program Files"
call :stdpaths "%DR%:\Program Files (x86)"
for /d %%U in ("%DR%:\Users\*") do call :scanuser "%%U"
exit /b

:psfallback
rem Read-only PowerShell hunt: the registered default browser,
rem then pinned taskbar / Desktop / Start Menu shortcut targets.
rem Prints the first chrome/msedge/brave/chromium/vivaldi exe
rem path that really exists; the batch file verifies it again.
if defined BROWSER exit /b
if not exist "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" exit /b
set "PS1=%TEMP%\designlab-find-browser.ps1"
> "%PS1%" echo $names='(chrome^|msedge^|brave^|chromium^|vivaldi)\.exe$'
>>"%PS1%" echo $p=$null
>>"%PS1%" echo try{$p=(Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice' -ErrorAction Stop).ProgId}catch{}
>>"%PS1%" echo if($p){
>>"%PS1%" echo   $c=$null
>>"%PS1%" echo   try{$c=(Get-ItemProperty ('Registry::HKEY_CLASSES_ROOT\'+$p+'\shell\open\command') -ErrorAction Stop).'(default)'}catch{}
>>"%PS1%" echo   if($c -and $c -match '"([^"]+\.exe)"'){$t=$matches[1];if($t -match $names -and (Test-Path $t)){$t;exit}}
>>"%PS1%" echo   if($c -and $c -match '^^(.+?\.exe)'){$t=$matches[1];if($t -match $names -and (Test-Path $t)){$t;exit}}
>>"%PS1%" echo }
>>"%PS1%" echo $s=New-Object -ComObject WScript.Shell
>>"%PS1%" echo $dirs=@("$env:APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar","$env:USERPROFILE\Desktop","$env:PUBLIC\Desktop","$env:APPDATA\Microsoft\Windows\Start Menu\Programs","$env:ProgramData\Microsoft\Windows\Start Menu\Programs")
>>"%PS1%" echo foreach($d in $dirs){
>>"%PS1%" echo   if(Test-Path $d){
>>"%PS1%" echo     $files=Get-ChildItem $d -Filter *.lnk -Recurse -ErrorAction SilentlyContinue
>>"%PS1%" echo     foreach($f in $files){
>>"%PS1%" echo       $t=$null
>>"%PS1%" echo       try{$t=$s.CreateShortcut($f.FullName).TargetPath}catch{}
>>"%PS1%" echo       if($t -and $t -match $names -and (Test-Path $t)){$t;exit}
>>"%PS1%" echo     }
>>"%PS1%" echo   }
>>"%PS1%" echo }
for /f "delims=" %%I in ('powershell -NoProfile -ExecutionPolicy Bypass -File "%PS1%" 2^>nul') do call :check "%%I"
del "%PS1%" 2>nul
exit /b
