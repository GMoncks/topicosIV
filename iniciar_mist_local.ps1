<#
.SYNOPSIS
    Sobe todo o ecossistema MIST localmente, sem Docker.

.DESCRIPTION
    Abre uma janela do PowerShell para cada componente (6 microsservicos,
    API Gateway, frontend Vite e, opcionalmente, o MIST Local Daemon),
    aguarda os endpoints /health responderem e mostra as URLs de acesso.

    Tudo o que e gerado fica dentro do repositorio, em .local\ (ignorado pelo git):
      .local\run\mist_local_pids.json  -> PIDs das janelas, usados pelo -Stop
      .local\llm\                      -> LLM local (llama.cpp, modelo e api_key.txt)

.EXAMPLE
    .\iniciar_mist_local.bat              # sobe tudo
    .\iniciar_mist_local.bat -Reload      # sobe com hot-reload do uvicorn
    .\iniciar_mist_local.bat -NoDaemon    # sem o daemon de jogos
    .\iniciar_mist_local.bat -NoFrontend  # apenas backend
    .\iniciar_mist_local.bat -WithLLM     # sobe tambem a LLM local (Qwen)
    .\iniciar_mist_local.bat -Stop        # encerra tudo que foi aberto
    .\iniciar_mist_local.bat -Stop -WithLLM  # encerra tambem a LLM local
#>
[CmdletBinding()]
param(
    [switch]$Reload,
    [switch]$NoFrontend,
    [switch]$NoDaemon,
    [switch]$Stop,
    [switch]$WithLLM,
    [int]$HealthTimeoutSeconds = 90
)

$ErrorActionPreference = 'Stop'
$Root    = $PSScriptRoot
$LocalDir = Join-Path $Root '.local'
$PidFile = Join-Path $LocalDir 'run\mist_local_pids.json'
$LlmScript = Join-Path $Root 'Qwen_Local\windows\iniciar-llm-windows.ps1'
New-Item -ItemType Directory -Force -Path (Split-Path $PidFile) | Out-Null

# ------------------------------------------------------------------------------
# -Stop: encerra as janelas abertas anteriormente (e seus processos filhos)
# ------------------------------------------------------------------------------
if ($Stop) {
    if ($WithLLM) { & $LlmScript -Stop }
    if (-not (Test-Path $PidFile)) {
        Write-Host 'Nenhum processo MIST registrado (arquivo de PIDs nao encontrado).' -ForegroundColor Yellow
        return
    }
    $entries = Get-Content $PidFile -Raw | ConvertFrom-Json
    foreach ($e in $entries) {
        if (Get-Process -Id $e.Pid -ErrorAction SilentlyContinue) {
            # /T derruba a arvore inteira (powershell -> uvicorn -> workers / node)
            & taskkill.exe /PID $e.Pid /T /F | Out-Null
            Write-Host ("  [parado] {0} (PID {1})" -f $e.Name, $e.Pid) -ForegroundColor DarkGray
        }
    }
    Remove-Item $PidFile -Force
    Write-Host 'MIST encerrado.' -ForegroundColor Green
    return
}

# ------------------------------------------------------------------------------
# Pre-requisitos
# ------------------------------------------------------------------------------
$Python  = Join-Path $Root '.venv\Scripts\python.exe'
if (-not (Test-Path $Python)) {
    throw "Ambiente virtual nao encontrado em .venv. Rode: python -m venv .venv  (as dependencias sao instaladas por este script)"
}
function Test-PythonDeps {
    # No PowerShell 5.1, stderr de um executavel vira erro terminante com 'Stop'.
    $ErrorActionPreference = 'Continue'
    $null = & $Python -c "import uvicorn, fastapi, sqlalchemy, bcrypt, multipart, httpx, jwt" 2>&1
    return ($LASTEXITCODE -eq 0)
}
if (-not (Test-PythonDeps)) {
    # O requirements.txt da raiz nao tem tudo: cada servico tem o seu.
    Write-Host 'Instalando dependencias Python (raiz + requirements.txt de cada servico)...' -ForegroundColor Cyan
    $reqArgs = @('-m', 'pip', 'install', '-q', '-r', (Join-Path $Root 'requirements.txt'))
    Get-ChildItem (Join-Path $Root 'services'), (Join-Path $Root 'gateway') -Recurse -Filter 'requirements.txt' |
        ForEach-Object { $reqArgs += @('-r', $_.FullName) }
    $ErrorActionPreference = 'Continue'
    & $Python @reqArgs
    $ErrorActionPreference = 'Stop'
    if (-not (Test-PythonDeps)) { throw 'Falha ao instalar as dependencias Python no .venv.' }
}

$FrontendDir = Join-Path $Root 'frontend'

if (-not $NoFrontend) {
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
        throw 'npm nao encontrado no PATH. Instale o Node.js 18+ ou use -NoFrontend.'
    }
    # npm ci so roda na primeira vez ou quando o package-lock.json muda
    $lock  = Join-Path $FrontendDir 'package-lock.json'
    $stamp = Join-Path $FrontendDir 'node_modules\.mist-lock-hash'
    $hash  = (Get-FileHash $lock -Algorithm SHA256).Hash
    $installed = if (Test-Path $stamp) { (Get-Content $stamp -Raw).Trim() } else { '' }
    if ($installed -ne $hash) {
        Write-Host 'Instalando dependencias do frontend (npm ci)...' -ForegroundColor Cyan
        Push-Location $FrontendDir
        # Avisos do npm saem no stderr; nao devem virar erro terminante.
        $ErrorActionPreference = 'Continue'
        try { & npm ci --no-audit --no-fund; if ($LASTEXITCODE -ne 0) { throw 'npm ci falhou.' } }
        finally { Pop-Location; $ErrorActionPreference = 'Stop' }
        Set-Content -Path $stamp -Value $hash -Encoding ASCII
    }
}

if (Test-Path $PidFile) {
    Write-Host 'Ja existe uma execucao registrada. Encerrando-a antes de subir de novo...' -ForegroundColor Yellow
    & $PSCommandPath -Stop
}

# ------------------------------------------------------------------------------
# Variaveis de ambiente (herdadas por todas as janelas abertas)
# Varios servicos usam hostnames do Docker como padrao (ex.: market-service:8005),
# entao todas as URLs sao fixadas em localhost aqui.
# ------------------------------------------------------------------------------
$env:ENVIRONMENT          = 'development'
$env:JWT_SECRET_KEY       = 'mist_super_secret_jwt_key_development_secret_32bytes'
$env:JWT_ALGORITHM        = 'HS256'
$env:ACCESS_TOKEN_EXPIRE_MINUTES = '1440'
$env:CORS_ORIGINS         = 'http://localhost:3000,http://127.0.0.1:3000,http://localhost:8000'
$env:AUTH_SERVICE_URL     = 'http://localhost:8001'
$env:STORE_SERVICE_URL    = 'http://localhost:8002'
$env:LIBRARY_SERVICE_URL  = 'http://localhost:8003'
$env:SOCIAL_SERVICE_URL   = 'http://localhost:8004'
$env:MARKET_SERVICE_URL   = 'http://localhost:8005'
$env:UGC_SERVICE_URL      = 'http://localhost:8006'
$env:VITE_API_GATEWAY_URL = 'http://localhost:8000'
$env:PYTHONUNBUFFERED     = '1'

# ------------------------------------------------------------------------------
# LLM local (Qwen). Instalada em .local\llm por Qwen_Local\windows\instalar-llm-windows.bat.
# -WithLLM apenas liga o servidor; ver Qwen_Local\windows\LEIAME_WINDOWS.md.
# ------------------------------------------------------------------------------
if ($WithLLM) {
    $global:LASTEXITCODE = 0
    try { & $LlmScript }
    catch { Write-Host $_.Exception.Message -ForegroundColor Red; $global:LASTEXITCODE = 1 }
    if ($LASTEXITCODE -ne 0) { Write-Host 'LLM local nao subiu.' -ForegroundColor Yellow }
}

# ------------------------------------------------------------------------------
# Componentes
# ------------------------------------------------------------------------------
$services = @(
    @{ Name = 'auth-service';    Dir = 'services\auth-service';    Port = 8001 },
    @{ Name = 'store-service';   Dir = 'services\store-service';   Port = 8002 },
    @{ Name = 'library-service'; Dir = 'services\library-service'; Port = 8003 },
    @{ Name = 'social-service';  Dir = 'services\social-service';  Port = 8004 },
    @{ Name = 'market-service';  Dir = 'services\market-service';  Port = 8005 },
    @{ Name = 'ugc-service';     Dir = 'services\ugc-service';     Port = 8006 },
    @{ Name = 'gateway';         Dir = 'gateway';                  Port = 8000 }
)

function Test-PortBusy([int]$Port) {
    return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

$busy = @($services | Where-Object { Test-PortBusy $_.Port } | ForEach-Object { $_.Port })
if (-not $NoFrontend -and (Test-PortBusy 3000)) { $busy += 3000 }
if ($busy.Count -gt 0) {
    throw ("Porta(s) ja em uso: {0}. Feche o que esta usando (ou rode -Stop) e tente de novo." -f ($busy -join ', '))
}

$started = New-Object System.Collections.Generic.List[object]

function Start-MistWindow([string]$Name, [string]$WorkDir, [string]$Command) {
    # Aspas simples dentro do comando: caminhos com espaco ("Meu Drive") funcionam.
    $full = "`$Host.UI.RawUI.WindowTitle = 'MIST - $Name'; $Command"
    $p = Start-Process -FilePath 'powershell.exe' `
        -ArgumentList @('-NoExit', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $full) `
        -WorkingDirectory $WorkDir -PassThru
    $started.Add([pscustomobject]@{ Name = $Name; Pid = $p.Id })
    Write-Host ("  [aberto] {0,-16} PID {1}" -f $Name, $p.Id) -ForegroundColor DarkGray
}

Write-Host ''
Write-Host 'Iniciando MIST (sem Docker)...' -ForegroundColor Cyan

$reloadArg = if ($Reload) { ' --reload' } else { '' }
foreach ($s in $services) {
    $dir = Join-Path $Root $s.Dir
    Start-MistWindow $s.Name $dir ("& '{0}' -m uvicorn app.main:app --host 127.0.0.1 --port {1}{2}" -f $Python, $s.Port, $reloadArg)
}

if (-not $NoFrontend) {
    Start-MistWindow 'frontend' $FrontendDir 'npm run dev'
}

if (-not $NoDaemon) {
    Start-MistWindow 'daemon' $Root ("& '{0}' runner\mist_daemon.py" -f $Python)
}

$started | ConvertTo-Json | Set-Content -Path $PidFile -Encoding UTF8

# ------------------------------------------------------------------------------
# Aguarda os /health
# ------------------------------------------------------------------------------
Write-Host ''
Write-Host "Aguardando os servicos responderem (ate $HealthTimeoutSeconds s)..." -ForegroundColor Cyan

$checks = @($services | ForEach-Object { @{ Name = $_.Name; Url = "http://127.0.0.1:$($_.Port)/health" } })
if (-not $NoFrontend) { $checks += @{ Name = 'frontend'; Url = 'http://localhost:3000/' } }

$pending  = [System.Collections.ArrayList]@($checks)
$deadline = (Get-Date).AddSeconds($HealthTimeoutSeconds)
while ($pending.Count -gt 0 -and (Get-Date) -lt $deadline) {
    foreach ($c in @($pending)) {
        try {
            $r = Invoke-WebRequest -Uri $c.Url -UseBasicParsing -TimeoutSec 2
            if ($r.StatusCode -eq 200) {
                Write-Host ("  [ok]     {0}" -f $c.Name) -ForegroundColor Green
                $pending.Remove($c) | Out-Null
            }
        } catch { }
    }
    if ($pending.Count -gt 0) { Start-Sleep -Milliseconds 1000 }
}

foreach ($c in $pending) {
    Write-Host ("  [falhou] {0} - veja a janela 'MIST - {0}' para o erro" -f $c.Name) -ForegroundColor Red
}

Write-Host ''
if (-not $NoFrontend) { Write-Host '  Frontend:      http://localhost:3000' -ForegroundColor White }
Write-Host '  Gateway (API): http://localhost:8000/docs' -ForegroundColor White
if (-not $NoDaemon)   { Write-Host '  Daemon jogos:  http://127.0.0.1:39090' -ForegroundColor White }
Write-Host ''
Write-Host 'Para encerrar tudo:  .\iniciar_mist_local.bat -Stop' -ForegroundColor Yellow

if ($pending.Count -gt 0) { exit 1 }
