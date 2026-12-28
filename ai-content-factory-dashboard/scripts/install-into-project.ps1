<#
  Copies this dashboard into your existing project as a NEW subfolder, after making a zip backup
  of the project. It never overwrites or deletes existing files.

  Usage (PowerShell, from this folder):
    powershell -ExecutionPolicy Bypass -File scripts\install-into-project.ps1
    powershell -ExecutionPolicy Bypass -File scripts\install-into-project.ps1 -Project "C:\Users\DELL\Documents\AI-Content-Factory"
#>
param(
  [string]$Project = "C:\Users\DELL\Documents\AI-Content-Factory",
  [string]$Folder = "dashboard"
)
$ErrorActionPreference = "Stop"
$src = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path $Project)) { throw "Project folder not found: $Project" }
$dest = Join-Path $Project $Folder
if (Test-Path $dest) { throw "$dest already exists. Nothing was changed. Choose another name with -Folder." }

# 1) checkpoint: git commit if the project is a git repo, plus a zip backup
$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backup = Join-Path (Split-Path -Parent $Project) ("AI-Content-Factory_backup_" + $stamp + ".zip")
Write-Host "Backing up $Project -> $backup"
Compress-Archive -Path (Join-Path $Project "*") -DestinationPath $backup
if (Test-Path (Join-Path $Project ".git")) {
  Push-Location $Project
  git add -A; git commit -m "Checkpoint before adding AI Content Factory dashboard" 2>$null
  Pop-Location
}

# 2) copy (excluding local data, venv and caches)
New-Item -ItemType Directory -Path $dest | Out-Null
robocopy $src $dest /E /XD .venv data __pycache__ .pytest_cache /NFL /NDL /NJH /NJS | Out-Null
Write-Host "Installed to $dest"
Write-Host "Start it with: $dest\start-dashboard.bat"
