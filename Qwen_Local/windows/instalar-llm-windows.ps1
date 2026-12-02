<#
.SYNOPSIS
    Instala a LLM local Qwen3.6-35B-A3B (UD-Q4_K_M) no Windows, sem WSL.

.DESCRIPTION
    Versao Windows do plano do Dell G15 (Implementation_Plan.md):
      - llama.cpp oficial (build CUDA 13 para Windows, suporta RTX 50xx / Blackwell);
      - modelo unsloth/Qwen3.6-35B-A3B-GGUF, arquivo UD-Q4_K_M (~20,6 GiB), download resumivel;
      - chave LLAMA_API_KEY gerada localmente.
    Tudo fica em .local\llm dentro do repositorio (ignorado pelo git).

    Diferencas em relacao ao G15 (Linux):
      - TurboQuant (-ctk turbo4 -ctv turbo3) so existe no fork compilado no Linux.
        Aqui usamos o KV cache q8_0 do llama.cpp oficial; com 12 GB de VRAM nao e necessario.
      - Sem systemd/GNOME/tampa/ufw: o servidor roda numa janela do PowerShell e escuta
        apenas em 127.0.0.1.

.EXAMPLE
    .\instalar-llm-windows.bat
    .\instalar-llm-windows.bat -SkipModel      # so atualiza o llama.cpp
#>
[CmdletBinding()]
param(
    # Tudo fica dentro do repositorio, em .local\llm (ignorado pelo git)
    [string]$InstallDir = '',
    [string]$ModelRepo  = 'unsloth/Qwen3.6-35B-A3B-GGUF',
    [string]$ModelFile  = 'Qwen3.6-35B-A3B-UD-Q4_K_M.gguf',
    [string]$CudaFlavor = 'cuda-13',
    [switch]$SkipModel,
    [switch]$SkipLlamaCpp
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
# $PSScriptRoot fica vazio dentro do param() no PowerShell 5.1 quando chamado via -File (.bat)
if (-not $InstallDir) {
    $scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
    $InstallDir = Join-Path $scriptDir '..\..\.local\llm'
}
$InstallDir = [IO.Path]::GetFullPath($InstallDir)
$ModelDir = Join-Path $InstallDir 'models'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Write-Step([string]$msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }

function Get-Download([string]$Url, [string]$OutFile) {
    # curl.exe (nativo do Windows 10+) e muito mais rapido que Invoke-WebRequest e retoma (-C -).
    & curl.exe -L --fail --retry 5 --retry-delay 5 -C - -o $OutFile $Url
    if ($LASTEXITCODE -ne 0) { throw "Falha ao baixar $Url (curl codigo $LASTEXITCODE)." }
}

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null

# ------------------------------------------------------------------------------
Write-Step 'Verificando GPU NVIDIA'
$gpu = & nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv,noheader 2>$null
if ($LASTEXITCODE -ne 0 -or -not $gpu) { throw 'nvidia-smi nao encontrado. Instale/atualize o driver NVIDIA.' }
Write-Host "  $gpu"

# ------------------------------------------------------------------------------
if (-not $SkipLlamaCpp) {
    Write-Step "Baixando llama.cpp oficial (Windows $CudaFlavor x64)"
    $releases = Invoke-RestMethod -Uri 'https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=10' `
        -Headers @{ 'User-Agent' = 'mist-llm-installer' }
    $release = $releases | Where-Object {
        $_.assets | Where-Object { $_.name -like "llama-*-bin-win-$CudaFlavor*-x64.zip" }
    } | Select-Object -First 1
    if (-not $release) { throw "Nenhuma release recente do llama.cpp com build win-$CudaFlavor-x64." }

    $binAsset    = $release.assets | Where-Object { $_.name -like "llama-*-bin-win-$CudaFlavor*-x64.zip" } | Select-Object -First 1
    $cudartAsset = $release.assets | Where-Object { $_.name -like "cudart-llama-bin-win-$CudaFlavor*-x64.zip" } | Select-Object -First 1
    Write-Host "  Release: $($release.tag_name)"

    $llamaDir = Join-Path $InstallDir 'llama.cpp'
    $tmp = Join-Path $InstallDir 'downloads'
    New-Item -ItemType Directory -Force -Path $tmp | Out-Null

    foreach ($asset in @($binAsset, $cudartAsset) | Where-Object { $_ }) {
        $zip = Join-Path $tmp $asset.name
        if (-not (Test-Path $zip) -or (Get-Item $zip).Length -ne $asset.size) {
            Write-Host "  Baixando $($asset.name) ($([math]::Round($asset.size/1MB)) MB)..."
            Get-Download $asset.browser_download_url $zip
        }
    }

    if (Test-Path $llamaDir) {
        Get-Process llama-server -ErrorAction SilentlyContinue | Stop-Process -Force
        Remove-Item -Recurse -Force $llamaDir
    }
    foreach ($asset in @($binAsset, $cudartAsset) | Where-Object { $_ }) {
        Expand-Archive -Path (Join-Path $tmp $asset.name) -DestinationPath $llamaDir -Force
    }
    $server = Get-ChildItem $llamaDir -Recurse -Filter 'llama-server.exe' | Select-Object -First 1
    if (-not $server) { throw 'llama-server.exe nao encontrado apos extrair o llama.cpp.' }
    Set-Content -Path (Join-Path $InstallDir 'llama-cpp-version.txt') -Value $release.tag_name -Encoding ASCII
    Remove-Item -Recurse -Force $tmp
    Write-Host "  OK: $($server.FullName)" -ForegroundColor Green
}

# ------------------------------------------------------------------------------
$modelPath = Join-Path $ModelDir $ModelFile
if (-not $SkipModel) {
    Write-Step "Baixando modelo $ModelRepo / $ModelFile"
    $tree = Invoke-RestMethod -Uri "https://huggingface.co/api/models/$ModelRepo/tree/main" `
        -Headers @{ 'User-Agent' = 'mist-llm-installer' }
    $entry = $tree | Where-Object { $_.path -eq $ModelFile } | Select-Object -First 1
    if (-not $entry) { throw "Arquivo $ModelFile nao encontrado em $ModelRepo." }
    $expected = [int64]$entry.size

    New-Item -ItemType Directory -Force -Path $ModelDir | Out-Null
    $drive = (Get-Item $ModelDir).PSDrive
    $have = if (Test-Path $modelPath) { (Get-Item $modelPath).Length } else { 0 }
    if ($drive.Free -lt ($expected - $have + 2GB)) {
        throw ("Espaco insuficiente em {0}: (precisa de ~{1:N1} GiB livres)." -f $drive.Name, (($expected - $have) / 1GB + 2))
    }

    if ($have -eq $expected) {
        Write-Host '  Modelo ja baixado e com tamanho correto.' -ForegroundColor Green
    } else {
        Write-Host ("  {0:N2} GiB - o download retoma de onde parou se for interrompido." -f ($expected / 1GB))
        Get-Download "https://huggingface.co/$ModelRepo/resolve/main/$ModelFile" $modelPath
        $have = (Get-Item $modelPath).Length
        if ($have -ne $expected) { throw "Tamanho do modelo incorreto ($have bytes, esperado $expected). Rode o instalador de novo para retomar." }
        Write-Host '  OK: tamanho validado em bytes.' -ForegroundColor Green
    }
}

# ------------------------------------------------------------------------------
Write-Step 'Configuracao local'
$keyFile = Join-Path $InstallDir 'api_key.txt'
if (-not (Test-Path $keyFile)) {
    $bytes = New-Object byte[] 20
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $key = 'llm-win-' + (($bytes | ForEach-Object { $_.ToString('x2') }) -join '')
    Set-Content -Path $keyFile -Value $key -Encoding ASCII -NoNewline
    Write-Host '  Nova LLAMA_API_KEY gerada.'
}

Write-Host ''
Write-Host '======================================================================' -ForegroundColor Green
Write-Host '  INSTALACAO CONCLUIDA' -ForegroundColor Green
Write-Host "  Binarios : $InstallDir\llama.cpp"
Write-Host "  Modelo   : $modelPath"
Write-Host "  API key  : $keyFile"
Write-Host '  Iniciar  : Qwen_Local\windows\iniciar-llm-windows.bat'
Write-Host '======================================================================' -ForegroundColor Green
