<#
.SYNOPSIS
    Inicia (ou para) o llama-server com o Qwen3.6-35B-A3B no Windows.

.DESCRIPTION
    Equivalente Windows da opcao "1) Iniciar Modo Servidor" do llm-control do G15.
    Abre uma janela "MIST - Qwen LLM" com o llama-server e espera o /health responder.

    Ajuste de memoria (RTX 5070 12 GB + 32 GB RAM):
      -NCpuMoe = quantas camadas de "experts" do MoE ficam na RAM (o resto vai para a VRAM).
      Cada camada devolvida a GPU usa ~480 MiB de VRAM. Depois de iniciar, rode
      `nvidia-smi`: se sobrar mais de 1 GiB livre, diminua o NCpuMoe em 1-2 e reinicie;
      se faltar VRAM (erro de alocacao CUDA), aumente.

.EXAMPLE
    .\iniciar-llm-windows.bat                  # padrao: 64k de contexto, NCpuMoe 26
    .\iniciar-llm-windows.bat -NCpuMoe 22      # mais experts na GPU (mais rapido)
    .\iniciar-llm-windows.bat -CtxSize 131072  # 128k de contexto
    .\iniciar-llm-windows.bat -Stop
#>
[CmdletBinding()]
param(
    [int]$CtxSize = 65536,
    [int]$NCpuMoe = 26,
    [int]$Threads = 6,
    [int]$Port = 8080,
    [string]$BindHost = '127.0.0.1',
    # Tudo fica dentro do repositorio, em .local\llm (ignorado pelo git)
    [string]$InstallDir = '',
    [string]$ModelFile = 'Qwen3.6-35B-A3B-UD-Q4_K_M.gguf',
    [int]$HealthTimeoutSeconds = 600,
    [switch]$Stop
)

$ErrorActionPreference = 'Stop'
# $PSScriptRoot fica vazio dentro do param() no PowerShell 5.1 quando chamado via -File (.bat)
if (-not $InstallDir) {
    $scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
    $InstallDir = Join-Path $scriptDir '..\..\.local\llm'
}
$InstallDir = [IO.Path]::GetFullPath($InstallDir)

if ($Stop) {
    $procs = Get-Process llama-server -ErrorAction SilentlyContinue
    if ($procs) { $procs | Stop-Process -Force; Write-Host 'llama-server encerrado (RAM/VRAM liberadas).' -ForegroundColor Green }
    else { Write-Host 'llama-server nao estava rodando.' -ForegroundColor Yellow }
    return
}

$server = Get-ChildItem (Join-Path $InstallDir 'llama.cpp') -Recurse -Filter 'llama-server.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
$keyFile = Join-Path $InstallDir 'api_key.txt'
$modelPath = Join-Path $InstallDir "models\$ModelFile"
if (-not $server -or -not (Test-Path $keyFile)) {
    throw 'LLM nao instalada. Rode antes: Qwen_Local\windows\instalar-llm-windows.bat'
}
if (-not (Test-Path $modelPath)) { throw "Modelo nao encontrado em $modelPath. Rode o instalador de novo." }
$apiKey = (Get-Content $keyFile -Raw).Trim()

$healthUrl = "http://${BindHost}:$Port/health"
try {
    if ((Invoke-WebRequest $healthUrl -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200) {
        Write-Host "A LLM ja esta rodando em http://${BindHost}:$Port" -ForegroundColor Green
        return
    }
} catch { }

$llamaArgs = @(
    # Aspas simples: o comando vai por -Command e aspas duplas seriam corrompidas pelo Start-Process.
    '-m', "'$modelPath'",
    '--alias', $ModelFile,
    '--host', $BindHost, '--port', $Port,
    '--api-key', $apiKey,
    '-c', $CtxSize, '--parallel', 1,
    '-ngl', 99, '--n-cpu-moe', $NCpuMoe,
    '-fa', 'on', '-ctk', 'q8_0', '-ctv', 'q8_0',
    # = --no-mmap do G15 (renomeado no llama.cpp atual): carrega o modelo inteiro na RAM/VRAM
    '--load-mode', 'none',
    '-t', $Threads,
    '--jinja', '--reasoning-format', 'deepseek'
) -join ' '

# A chave aparece so na linha de comando do processo local; a janela mostra uma versao mascarada.
# Sem aspas simples na versao exibida: ela vai dentro de uma string '...' no -Command.
$shown = $llamaArgs.Replace($apiKey, 'llm-win-****').Replace("'", '')
$command = "`$Host.UI.RawUI.WindowTitle = 'MIST - Qwen LLM'; Write-Host 'llama-server $shown' -ForegroundColor DarkGray; & '$($server.FullName)' $llamaArgs"
$proc = Start-Process powershell.exe -ArgumentList @('-NoExit', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $command) `
    -WorkingDirectory $server.DirectoryName -PassThru

Write-Host "Carregando o modelo (~20,6 GiB) na RAM/VRAM. Isso leva de 1 a 3 minutos..." -ForegroundColor Cyan
$deadline = (Get-Date).AddSeconds($HealthTimeoutSeconds)
$ok = $false
$started = Get-Date
while ((Get-Date) -lt $deadline) {
    # A janela usa -NoExit, entao o que importa e o processo llama-server em si.
    if ($proc.HasExited) { break }
    if (((Get-Date) - $started).TotalSeconds -gt 15 -and -not (Get-Process llama-server -ErrorAction SilentlyContinue)) { break }
    try {
        if ((Invoke-WebRequest $healthUrl -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200) { $ok = $true; break }
    } catch { }
    Start-Sleep -Seconds 3
}

if (-not $ok) {
    Write-Host "A LLM nao respondeu em $HealthTimeoutSeconds s. Veja o erro na janela 'MIST - Qwen LLM'." -ForegroundColor Red
    Write-Host 'Se for falta de memoria CUDA, aumente -NCpuMoe (ex.: 30) ou diminua -CtxSize.' -ForegroundColor Yellow
    exit 1
}

$vram = & nvidia-smi --query-gpu=memory.used,memory.total --format=csv,noheader 2>$null
Write-Host ''
Write-Host '======================================================================' -ForegroundColor Green
Write-Host '  LLM LOCAL ONLINE (Qwen3.6-35B-A3B UD-Q4_K_M)' -ForegroundColor Green
Write-Host "  WebUI / API : http://${BindHost}:$Port   (OpenAI: http://${BindHost}:$Port/v1)"
Write-Host "  API key     : $keyFile"
Write-Host "  VRAM        : $vram"
Write-Host '  Parar       : Qwen_Local\windows\iniciar-llm-windows.bat -Stop'
Write-Host '======================================================================' -ForegroundColor Green
