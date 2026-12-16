# Obsidian Prism for Orca - Windows One-Click Installer (GPL-3.0-only)
# Repository: https://github.com/xiaoyu-996/orca-obsidian-prism
# Upstream:   https://github.com/RMvdesi/obsidian-prism (GPL-3.0-only)
#             https://github.com/stablyai/orca (MIT)
#
# Remote one-liner:
#   irm https://raw.githubusercontent.com/xiaoyu-996/orca-obsidian-prism/main/install.ps1 | iex
# Local usage:
#   .\install.ps1 [-Yes] [-NoShortcuts] [-Relaunch] [-Uninstall] [-PurgeData] [-Status] [-InstallDir <path>]

[CmdletBinding()]
param(
  [switch]$Yes,
  [switch]$NoShortcuts,
  [switch]$Relaunch,
  [switch]$Uninstall,
  [switch]$PurgeData,
  [switch]$Status,
  [switch]$SkipOrca,
  [string]$InstallDir = '',
  [string]$RepoUrl = 'https://github.com/xiaoyu-996/orca-obsidian-prism.git',
  [string]$Branch = 'main'
)

$ErrorActionPreference = 'Stop'

function Test-EnvFlag {
  param([string]$Name)
  $val = [Environment]::GetEnvironmentVariable($Name)
  if (-not $val) { return $false }
  return $val -match '^(1|true|yes|on)$'
}

if (-not $Yes -and (Test-EnvFlag 'ORCA_PRISM_YES')) { $Yes = $true }
if (-not $NoShortcuts -and (Test-EnvFlag 'ORCA_PRISM_NO_SHORTCUTS')) { $NoShortcuts = $true }
if (-not $Relaunch -and (Test-EnvFlag 'ORCA_PRISM_RELAUNCH')) { $Relaunch = $true }
if (-not $Uninstall -and (Test-EnvFlag 'ORCA_PRISM_UNINSTALL')) { $Uninstall = $true }
if (-not $PurgeData -and (Test-EnvFlag 'ORCA_PRISM_PURGE_DATA')) { $PurgeData = $true }
if (-not $Status -and (Test-EnvFlag 'ORCA_PRISM_STATUS')) { $Status = $true }
if (-not $SkipOrca -and (Test-EnvFlag 'ORCA_PRISM_SKIP_ORCA')) { $SkipOrca = $true }
if (-not $InstallDir -and $env:ORCA_PRISM_INSTALL_DIR) { $InstallDir = $env:ORCA_PRISM_INSTALL_DIR }
if ($env:ORCA_PRISM_REPO_URL) { $RepoUrl = $env:ORCA_PRISM_REPO_URL }
if ($env:ORCA_PRISM_BRANCH) { $Branch = $env:ORCA_PRISM_BRANCH }

Write-Host ''
Write-Host '=== Obsidian Prism for Orca - One-Click Installer ===' -ForegroundColor Cyan
Write-Host 'Community port of RMvdesi/obsidian-prism for stablyai/orca (GPL-3.0-only)' -ForegroundColor DarkGray
Write-Host ''

# 1. Verify Node.js >= 22
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  Write-Error 'Node.js >= 22 is required but was not found on PATH. Install via: winget install OpenJS.NodeJS.LTS (or https://nodejs.org/)'
  exit 1
}

$nodeVerRaw = (& node -v 2>$null).Trim()
if ($nodeVerRaw -notmatch '^v(\d+)\.') {
  Write-Error "Unable to parse Node.js version: $nodeVerRaw"
  exit 1
}
$nodeMajor = [int]$Matches[1]
if ($nodeMajor -lt 22) {
  Write-Error "Node.js >= 22 is required (detected $nodeVerRaw). Upgrade via: winget install OpenJS.NodeJS.LTS"
  exit 1
}
Write-Host "[1/3] Node.js $nodeVerRaw detected." -ForegroundColor Green

# 2. Resolve local repo or fetch into ~/.orca-prism/repo
function Test-PrismRepoRoot {
  param([string]$Dir)
  if (-not $Dir) { return $false }
  return (Test-Path (Join-Path $Dir 'tools\install-orca-plugin.mjs')) -and
         (Test-Path (Join-Path $Dir 'packages\orca-plugin-prism\orca-plugin.json'))
}

$repoDir = ''
if (Test-PrismRepoRoot $PSScriptRoot) {
  $repoDir = $PSScriptRoot
  Write-Host "[2/3] Using local repository: $repoDir" -ForegroundColor Green
} elseif (Test-PrismRepoRoot (Get-Location).Path) {
  $repoDir = (Get-Location).Path
  Write-Host "[2/3] Using current working directory: $repoDir" -ForegroundColor Green
} else {
  if (-not $InstallDir) {
    $InstallDir = Join-Path $env:USERPROFILE '.orca-prism\repo'
  }
  $repoDir = $InstallDir
  $gitCmd = Get-Command git -ErrorAction SilentlyContinue

  if (Test-Path (Join-Path $repoDir '.git')) {
    Write-Host "[2/3] Updating existing repository in $repoDir..." -ForegroundColor Yellow
    if ($gitCmd) {
      & git -C $repoDir pull --ff-only origin $Branch
      if ($LASTEXITCODE -ne 0) {
        Write-Warning 'git pull --ff-only failed (offline or local changes); continuing with existing checkout.'
      }
    }
  } elseif ($gitCmd) {
    Write-Host "[2/3] Cloning $RepoUrl ($Branch) -> $repoDir..." -ForegroundColor Yellow
    $parentDir = Split-Path -Parent $repoDir
    if ($parentDir -and -not (Test-Path $parentDir)) {
      New-Item -ItemType Directory -Path $parentDir -Force | Out-Null
    }
    if ((Test-Path $repoDir) -and -not (Test-PrismRepoRoot $repoDir)) {
      Remove-Item -Path $repoDir -Recurse -Force
    }
    & git clone --depth 1 --branch $Branch $RepoUrl $repoDir
    if ($LASTEXITCODE -ne 0) {
      Write-Error "git clone failed with exit code $LASTEXITCODE"
      exit $LASTEXITCODE
    }
  } else {
    $archiveBase = $RepoUrl -replace '\.git$', ''
    $zipUrl = "$archiveBase/archive/refs/heads/$Branch.zip"
    Write-Host "[2/3] git not found; downloading source archive $zipUrl..." -ForegroundColor Yellow
    $tmpRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("orca-prism-dl-" + [System.Guid]::NewGuid().ToString('N'))
    $zipPath = Join-Path $tmpRoot 'source.zip'
    $extractDir = Join-Path $tmpRoot 'extract'
    New-Item -ItemType Directory -Path $extractDir -Force | Out-Null
    try {
      Invoke-WebRequest -Uri $zipUrl -OutFile $zipPath -UseBasicParsing
      Expand-Archive -Path $zipPath -DestinationPath $extractDir -Force
      $topDir = Get-ChildItem -Path $extractDir -Directory | Select-Object -First 1
      if (-not $topDir) {
        throw 'Downloaded archive did not contain an expected root directory.'
      }
      $parentDir = Split-Path -Parent $repoDir
      if ($parentDir -and -not (Test-Path $parentDir)) {
        New-Item -ItemType Directory -Path $parentDir -Force | Out-Null
      }
      if (Test-Path $repoDir) {
        Remove-Item -Path $repoDir -Recurse -Force
      }
      Move-Item -Path $topDir.FullName -Destination $repoDir
    } finally {
      if (Test-Path $tmpRoot) {
        Remove-Item -Path $tmpRoot -Recurse -Force -ErrorAction SilentlyContinue
      }
    }
  }
}

if (-not (Test-PrismRepoRoot $repoDir)) {
  Write-Error "Invalid repository directory (missing tools/install-orca-plugin.mjs): $repoDir"
  exit 1
}

# 3. Delegate build, shortcut patching, and Orca plugin registration to pure-Node installer
$installerScript = Join-Path $repoDir 'tools\install-orca-plugin.mjs'
$nodeArgs = @($installerScript)

if ($Status) {
  $nodeArgs += '--status'
} elseif ($Uninstall) {
  $nodeArgs += '--uninstall'
  if (-not $SkipOrca) { $nodeArgs += '--unregister-orca' }
  if ($PurgeData) { $nodeArgs += '--purge-data' }
} else {
  $nodeArgs += '--install'
  if (-not $SkipOrca) { $nodeArgs += '--register-orca' }
  if ($Yes) { $nodeArgs += '--yes' }
  if ($NoShortcuts) { $nodeArgs += '--no-shortcuts' }
  if ($Relaunch) { $nodeArgs += '--relaunch' }
}

Write-Host "[3/3] Running installer: node tools/install-orca-plugin.mjs $($nodeArgs[1..($nodeArgs.Count-1)] -join ' ')" -ForegroundColor Cyan
& node @nodeArgs
$exitCode = $LASTEXITCODE

if ($exitCode -eq 0 -and -not $Status -and -not $Uninstall) {
  Write-Host ''
  Write-Host "Done! To uninstall later, run: & `"$repoDir\install.ps1`" -Uninstall" -ForegroundColor Green
}
exit $exitCode
