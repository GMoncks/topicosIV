@echo off
REM Atalho que ignora a politica de execucao (o Google Drive e tratado como unidade remota).
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0iniciar-llm-windows.ps1" %*
