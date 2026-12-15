$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $RootDir "backend"
$PythonExe = Join-Path $BackendDir ".venv\Scripts\python.exe"
$Url = "http://127.0.0.1:8765"

if (-not (Test-Path $PythonExe)) {
    Write-Error "No se encontró el entorno virtual en $PythonExe"
    exit 1
}

Write-Host "Iniciando WiFi Impostor en $Url ..." -ForegroundColor Cyan

# Buscar Chrome primero, luego Edge como respaldo
$ChromeCandidates = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LocalAppData\Google\Chrome\Application\chrome.exe"
)
$EdgeCandidates = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
)

$BrowserExe = $ChromeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $BrowserExe) {
    $BrowserExe = $EdgeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
}

Start-Job -ScriptBlock {
    param($TargetUrl, $Exe)
    Start-Sleep -Seconds 2
    if ($Exe) {
        Start-Process $Exe "--app=$TargetUrl"
    } else {
        Start-Process $TargetUrl
    }
} -ArgumentList $Url, $BrowserExe | Out-Null

Push-Location $BackendDir
try {
    & $PythonExe -m uvicorn app.main:app --host 127.0.0.1 --port 8765
} finally {
    Pop-Location
}
