<#
.SYNOPSIS
    Chay moi truong dev cua hataro-web (Pure Django SSR tren port 8000).

.DESCRIPTION
    Chay tu thu muc goc repo:

        .\dev.ps1                 # collectstatic + runserver 127.0.0.1:8000
        .\dev.ps1 -Install        # cai/refresh dependencies bang uv roi chay
        .\dev.ps1 -Migrate        # chay migrate truoc khi serve
        .\dev.ps1 -NoCollect      # bo qua collectstatic (chi khi chac chan da co staticfiles/)

.NOTES
    Dependency dung uv (hoac pip).
    Script khong tu tao .env vi .env.example tro vao Postgres production;
    mac dinh settings se dung SQLite dev (db.sqlite3).
#>

[CmdletBinding()]
param(
    [switch]$Install,
    [switch]$Migrate,
    [switch]$NoCollect
)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

$root         = $PSScriptRoot
$venvPy       = Join-Path $root '.venv\Scripts\python.exe'
$requirements = Join-Path $root 'requirements.txt'
$managePy     = Join-Path $root 'manage.py'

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

if ($Install -or -not (Test-Path -LiteralPath $venvPy)) {
    Assert-Command 'uv' 'Cai uv: https://docs.astral.sh/uv/getting-started/installation/'
    Write-Step 'Tao/cap nhat .venv bang uv'
    if (-not (Test-Path -LiteralPath $venvPy)) {
        & uv venv (Join-Path $root '.venv')
        if ($LASTEXITCODE -ne 0) { throw 'uv venv that bai.' }
    }
    & uv pip install --python $venvPy -r $requirements
    if ($LASTEXITCODE -ne 0) { throw 'uv pip install that bai.' }
}

if (-not (Test-Path -LiteralPath (Join-Path $root '.env'))) {
    Write-Warn '.env chua co -> dung SQLite dev mac dinh (db.sqlite3).'
}

if ($Migrate) {
    Write-Step 'Migrate database'
    & $venvPy $managePy migrate --noinput
    if ($LASTEXITCODE -ne 0) { throw 'migrate that bai.' }
}

if (-not $NoCollect) {
    Write-Step 'collectstatic'
    & $venvPy $managePy collectstatic --noinput | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'collectstatic that bai.' }
}

Write-Step 'Django SSR -> http://127.0.0.1:8000'
& $venvPy $managePy runserver 127.0.0.1:8000
