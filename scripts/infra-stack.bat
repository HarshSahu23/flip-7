@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0infra-stack.ps1" %*
exit /b %ERRORLEVEL%
