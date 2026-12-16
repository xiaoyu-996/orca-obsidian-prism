@echo off
setlocal EnableExtensions

rem Obsidian Prism for Orca - Windows Double-Click Installer (GPL-3.0-only)
rem Repository: https://github.com/xiaoyu-996/orca-obsidian-prism

set "SCRIPT_DIR=%~dp0"
set "INSTALLER=%SCRIPT_DIR%tools\install-orca-plugin.mjs"

echo.
echo === Obsidian Prism for Orca - One-Click Installer ===
echo Community port of RMvdesi/obsidian-prism for stablyai/orca (GPL-3.0-only)
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js ^>= 22 is required but was not found on PATH.
  echo         Install via: winget install OpenJS.NodeJS.LTS
  echo         Or download: https://nodejs.org/
  set "EXIT_CODE=1"
  goto :finish
)

for /f "tokens=1 delims=." %%V in ('node -p "process.versions.node"') do set "NODE_MAJOR=%%V"
if not defined NODE_MAJOR set "NODE_MAJOR=0"
if %NODE_MAJOR% LSS 22 (
  echo [ERROR] Node.js ^>= 22 is required. Detected major version: %NODE_MAJOR%.
  echo         Upgrade via: winget install OpenJS.NodeJS.LTS
  set "EXIT_CODE=1"
  goto :finish
)

if not exist "%INSTALLER%" (
  echo [ERROR] Installer script not found: "%INSTALLER%"
  set "EXIT_CODE=1"
  goto :finish
)

if "%~1"=="" (
  node "%INSTALLER%" --install --register-orca
) else (
  node "%INSTALLER%" %*
)
set "EXIT_CODE=%ERRORLEVEL%"

:finish
if "%~1"=="" (
  echo %cmdcmdline% | find /i "%~f0" >nul
  if not errorlevel 1 (
    echo.
    pause
  )
)
exit /b %EXIT_CODE%
