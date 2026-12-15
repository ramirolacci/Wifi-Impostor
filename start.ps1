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

# Abrir ventana de escritorio dedicada (Edge/Chrome --app) o navegador por defecto
$EdgePath = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
if (-not (Test-Path $EdgePath)) {
    $EdgePath = "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
}

Start-Job -ScriptBlock {
    param($TargetUrl, $Edge)
    Start-Sleep -Seconds 2
    if (Test-Path $Edge) {
        Start-Process $Edge "--app=$TargetUrl"
    } else {
        Start-Process $TargetUrl
    }
} -ArgumentList $Url, $EdgePath | Out-Null

Push-Location $BackendDir
try {
    & $PythonExe -m uvicorn app.main:app --host 127.0.0.1 --port 8765
} finally {
    Pop-Location
}
