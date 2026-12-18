@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
if exist "%~dp0runtime\node.exe" (
  "%~dp0runtime\node.exe" "%~dp0start.cjs" "%~1"
) else (
  where node.exe >nul 2>&1
  if errorlevel 1 (
    echo Please use the Windows portable package or install Node.js 24 LTS.
    pause
    popd
    exit /b 1
  )
  node.exe "%~dp0start.cjs" "%~1"
)
if errorlevel 1 pause
popd
