@echo off
REM Atalho para iniciar_mist_local.ps1 ignorando a politica de execucao
REM (o Google Drive e tratado como unidade remota, entao RemoteSigned bloqueia o .ps1).
REM Aceita os mesmos parametros: -Stop, -Reload, -NoDaemon, -NoFrontend
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0iniciar_mist_local.ps1" %*
