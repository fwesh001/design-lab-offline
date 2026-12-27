@echo off
rem Design Lab launcher — lets Chrome load the local AI model files.
set "APP=%~dp0index.html"
where chrome >nul 2>nul
if %errorlevel%==0 (
  start "" chrome --allow-file-access-from-files "file:///%APP:\=/%"
) else if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --allow-file-access-from-files "file:///%APP:\=/%"
) else if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" --allow-file-access-from-files "file:///%APP:\=/%"
) else (
  echo Chrome was not found. Install Chrome 109 (last Windows 7 version), then run this again.
  pause
)
