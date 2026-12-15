$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$FrontendDir = Join-Path $RootDir "frontend"
$BackendDir = Join-Path $RootDir "backend"
$PyInstaller = Join-Path $BackendDir ".venv\Scripts\pyinstaller.exe"

if (-not (Test-Path $PyInstaller)) {
    Write-Error "PyInstaller no encontrado en $PyInstaller. Instalá backend/requirements-desktop.txt primero."
    exit 1
}

Write-Host "1/2 Compilando frontend..." -ForegroundColor Cyan
Push-Location $FrontendDir
try {
    pnpm run build
} finally {
    Pop-Location
}

Write-Host "2/2 Empaquetando WiFi Impostor.exe..." -ForegroundColor Cyan
Push-Location $BackendDir
try {
    & $PyInstaller `
        --noconfirm `
        --onefile `
        --windowed `
        --name "WiFi Impostor" `
        --icon "..\frontend\public\favicon.ico" `
        --add-data "..\frontend\dist;frontend_dist" `
        --hidden-import uvicorn.logging `
        --hidden-import uvicorn.loops `
        --hidden-import uvicorn.loops.auto `
        --hidden-import uvicorn.protocols `
        --hidden-import uvicorn.protocols.http `
        --hidden-import uvicorn.protocols.http.auto `
        --hidden-import uvicorn.lifespan `
        --hidden-import uvicorn.lifespan.on `
        --hidden-import app.main `
        desktop_app.py
} finally {
    Pop-Location
}

Write-Host "`nListo! Ejecutable generado en: $BackendDir\dist\WiFi Impostor.exe" -ForegroundColor Green
