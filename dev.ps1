<#
.SYNOPSIS
    Chay moi truong dev cua hataro-web: Django API (8000) + Vite frontend (5173).

.DESCRIPTION
    Chay tu thu muc goc repo:

        .\dev.ps1                 # backend + frontend
        .\dev.ps1 -Backend        # chi Django
        .\dev.ps1 -Frontend       # chi Vite
        .\dev.ps1 -Install        # cai/refresh dependencies roi chay
        .\dev.ps1 -Migrate        # chay migrate truoc khi serve
        .\dev.ps1 -NoCollect      # bo qua collectstatic (chi khi chac chan da co staticfiles/)

    Ctrl+C se dung ca hai tien trinh.

.NOTES
    Dependency dung uv (khong dung pip truc tiep).
    Script khong tu tao backend/.env vi .env.example tro vao Postgres production;
    mac dinh settings se dung SQLite dev (backend/db.sqlite3).
#>

[CmdletBinding()]
param(
    [switch]$Backend,
    [switch]$Frontend,
    [switch]$Install,
    [switch]$Migrate,
    [switch]$NoCollect
)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

$root      = $PSScriptRoot
$backendDir   = Join-Path $root 'backend'
$frontendDir  = Join-Path $root 'frontend'
$venvPy    = Join-Path $root '.venv\Scripts\python.exe'
$requirements = Join-Path $backendDir 'requirements.txt'

# Khong truyen switch nao => chay ca hai.
# ($Backend/$Frontend la [switch] nen khong the gan lai gia tri bool truc tiep.)
$runBackend  = [bool]$Backend
$runFrontend = [bool]$Frontend
if (-not $runBackend -and -not $runFrontend) {
    $runBackend  = $true
    $runFrontend = $true
}

function Write-Step([string]$Message) {
    Write-Host "==> $Message" -ForegroundColor Cyan
}

function Write-Warn([string]$Message) {
    Write-Host "!!  $Message" -ForegroundColor Yellow
}

function Assert-Command([string]$Name, [string]$Hint) {
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "Khong tim thay '$Name' trong PATH. $Hint"
    }
}

function Invoke-BackendSetup {
    Assert-Command 'uv' 'Cai uv: https://docs.astral.sh/uv/getting-started/installation/'

    if ($Install -or -not (Test-Path -LiteralPath $venvPy)) {
        Write-Step 'Tao/cap nhat .venv bang uv'
        if (-not (Test-Path -LiteralPath $venvPy)) {
            & uv venv (Join-Path $root '.venv')
            if ($LASTEXITCODE -ne 0) { throw 'uv venv that bai.' }
        }
        & uv pip install --python $venvPy -r $requirements
        if ($LASTEXITCODE -ne 0) { throw 'uv pip install that bai.' }
    }

    if (-not (Test-Path -LiteralPath (Join-Path $backendDir '.env'))) {
        Write-Warn 'backend/.env chua co -> dung SQLite dev mac dinh (backend/db.sqlite3).'
    }

    if ($Migrate) {
        Write-Step 'Migrate database'
        & $venvPy (Join-Path $backendDir 'manage.py') migrate --noinput
        if ($LASTEXITCODE -ne 0) { throw 'migrate that bai.' }
    }

    if (-not $NoCollect) {
        # Thieu collectstatic la nguyen nhan quen thuoc cua loi CSS 404.
        Write-Step 'collectstatic'
        & $venvPy (Join-Path $backendDir 'manage.py') collectstatic --noinput | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'collectstatic that bai.' }
    }
}

function Invoke-FrontendSetup {
    Assert-Command 'npm' 'Cai Node.js 20+ (kem npm).'
    if (-not (Test-Path -LiteralPath (Join-Path $frontendDir 'node_modules'))) {
        Write-Step 'Cai frontend dependencies (npm install)'
        Push-Location -LiteralPath $frontendDir
        try {
            & npm install
            if ($LASTEXITCODE -ne 0) { throw 'npm install that bai.' }
        }
        finally {
            Pop-Location
        }
    }
}

# --- Chuan bi ----------------------------------------------------------------

if ($runBackend)  { Invoke-BackendSetup }
if ($runFrontend) { Invoke-FrontendSetup }

# --- Chay --------------------------------------------------------------------

$children = @()

try {
    if ($runBackend) {
        Write-Step 'Django API -> http://127.0.0.1:8000'
        $children += Start-Process -FilePath $venvPy `
            -ArgumentList @((Join-Path $backendDir 'manage.py'), 'runserver', '127.0.0.1:8000') `
            -WorkingDirectory $backendDir -NoNewWindow -PassThru
    }

    if ($runFrontend) {
        Write-Step 'Vite frontend -> http://localhost:5173'
        $children += Start-Process -FilePath 'npm.cmd' `
            -ArgumentList @('run', 'dev') `
            -WorkingDirectory $frontendDir -NoNewWindow -PassThru
    }

    Write-Host ''
    Write-Step 'Dang chay. Ctrl+C de dung.'
    Write-Host ''

    # Doi den khi mot tien trinh thoat hoac nguoi dung bam Ctrl+C.
    while ($true) {
        $exited = $children | Where-Object { $_.HasExited }
        if ($exited) {
            Write-Warn "Mot tien trinh da dung (PID $($exited[0].Id), exit $($exited[0].ExitCode))."
            break
        }
        Start-Sleep -Milliseconds 500
    }
}
finally {
    foreach ($child in $children) {
        if ($child -and -not $child.HasExited) {
            Stop-Process -Id $child.Id -Force -ErrorAction SilentlyContinue
        }
    }
}
