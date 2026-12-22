param(
  [switch]$Studio,
  [switch]$NoLaunch,
  [switch]$NoBrowser,
  [switch]$ForcePortableTools
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$toolsDir = Join-Path $root 'runtime\tools'
$downloads = Join-Path $toolsDir '_download'
$nodeVersionMin = 24
$bunVersion = '1.2.18'
$ffmpegUrl = 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip'

function Write-Step([string]$Message) {
  Write-Host ''
  Write-Host "==> $Message" -ForegroundColor Cyan
}

function Write-Ok([string]$Message) {
  Write-Host "    $Message"
}

function Download-File([string]$Url, [string]$Dest) {
  $dir = Split-Path -Parent $Dest
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
  for ($attempt = 1; $attempt -le 3; $attempt++) {
    try {
      Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $Dest -Headers @{ 'User-Agent' = 'EliteEditor-Setup' }
      try { Unblock-File -Path $Dest -ErrorAction SilentlyContinue } catch {}
      return
    } catch {
      if ($attempt -eq 3) { throw "Download failed: $Url`n$($_.Exception.Message)" }
      Start-Sleep -Seconds 2
    }
  }
}

function Expand-Zip([string]$Zip, [string]$Dest) {
  if (Test-Path $Dest) { Remove-Item -Recurse -Force $Dest }
  New-Item -ItemType Directory -Path $Dest -Force | Out-Null
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [System.IO.Compression.ZipFile]::ExtractToDirectory($Zip, $Dest)
}

function Find-Exe([string]$Dir, [string]$Name) {
  $item = Get-ChildItem -Path $Dir -Filter $Name -Recurse -File -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($item) { return $item.FullName }
  return $null
}

function Get-NodeMajor([string]$Exe) {
  try {
    $text = (& $Exe --version 2>$null | Select-Object -First 1)
    if ("$text" -match '^v?(\d+)\.') { return [int]$Matches[1] }
  } catch {}
  return 0
}

function Get-BunVersion([string]$Exe) {
  try {
    $text = (& $Exe --version 2>$null | Select-Object -First 1)
    return "$text".Trim()
  } catch { return '' }
}

function Resolve-NodeVersion {
  $index = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json' -UseBasicParsing -Headers @{ 'User-Agent' = 'EliteEditor-Setup' }
  $v24 = $index | Where-Object { $_.version -like 'v24.*' -and $_.lts } | Select-Object -First 1
  if (-not $v24) { $v24 = $index | Where-Object { $_.lts } | Select-Object -First 1 }
  if (-not $v24) { throw 'Could not find a Node.js LTS release at nodejs.org.' }
  return $v24.version
}

function Install-PortableNode {
  Write-Step 'Installing portable Node.js (LTS) into runtime\tools\node'
  $version = Resolve-NodeVersion
  $zip = Join-Path $downloads ("node-$version-win-x64.zip")
  $url = "https://nodejs.org/dist/$version/node-$version-win-x64.zip"
  Write-Ok "Downloading $url"
  Download-File $url $zip
  $temp = Join-Path $downloads 'node-extract'
  Expand-Zip $zip $temp
  $child = Get-ChildItem -Path $temp -Directory | Select-Object -First 1
  if (-not $child) { throw 'The Node.js ZIP did not contain a folder.' }
  $target = Join-Path $toolsDir 'node'
  if (Test-Path $target) { Remove-Item -Recurse -Force $target }
  Move-Item -Path $child.FullName -Destination $target
  Remove-Item -Recurse -Force $temp -ErrorAction SilentlyContinue
  Remove-Item -Force $zip -ErrorAction SilentlyContinue
  return (Join-Path $target 'node.exe')
}

function Install-PortableBun {
  Write-Step "Installing portable Bun $bunVersion into runtime\tools\bun"
  $zip = Join-Path $downloads "bun-v$bunVersion-windows-x64.zip"
  $url = "https://github.com/oven-sh/bun/releases/download/bun-v$bunVersion/bun-windows-x64.zip"
  Write-Ok "Downloading $url"
  Download-File $url $zip
  $temp = Join-Path $downloads 'bun-extract'
  Expand-Zip $zip $temp
  $found = Find-Exe $temp 'bun.exe'
  if (-not $found) { throw 'The Bun ZIP did not contain bun.exe.' }
  $target = Join-Path $toolsDir 'bun'
  New-Item -ItemType Directory -Path $target -Force | Out-Null
  Copy-Item -Force $found (Join-Path $target 'bun.exe')
  $bunx = Find-Exe $temp 'bunx.exe'
  if ($bunx) { Copy-Item -Force $bunx (Join-Path $target 'bunx.exe') }
  Remove-Item -Recurse -Force $temp -ErrorAction SilentlyContinue
  Remove-Item -Force $zip -ErrorAction SilentlyContinue
  return (Join-Path $target 'bun.exe')
}

function Install-PortableFfmpeg {
  Write-Step 'Installing portable FFmpeg and ffprobe into runtime\tools\ffmpeg'
  $zip = Join-Path $downloads 'ffmpeg-release-essentials.zip'
  Write-Ok "Downloading $ffmpegUrl (about 100 MB)"
  Download-File $ffmpegUrl $zip
  $temp = Join-Path $downloads 'ffmpeg-extract'
  Expand-Zip $zip $temp
  $ffmpeg = Find-Exe $temp 'ffmpeg.exe'
  $ffprobe = Find-Exe $temp 'ffprobe.exe'
  if (-not $ffmpeg -or -not $ffprobe) { throw 'The FFmpeg ZIP did not contain ffmpeg.exe and ffprobe.exe.' }
  $bin = Join-Path $toolsDir 'ffmpeg\bin'
  New-Item -ItemType Directory -Path $bin -Force | Out-Null
  Copy-Item -Force $ffmpeg (Join-Path $bin 'ffmpeg.exe')
  Copy-Item -Force $ffprobe (Join-Path $bin 'ffprobe.exe')
  Remove-Item -Recurse -Force $temp -ErrorAction SilentlyContinue
  Remove-Item -Force $zip -ErrorAction SilentlyContinue
  return (Join-Path $bin 'ffmpeg.exe')
}

function Find-Node {
  $local = Join-Path $toolsDir 'node\node.exe'
  if ($ForcePortableTools) {
    if (Test-Path $local) {
      if ((Get-NodeMajor $local) -ge $nodeVersionMin) { return $local }
    }
    return Install-PortableNode
  }
  $system = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($system -and (Get-NodeMajor $system.Source) -ge $nodeVersionMin) { return $system.Source }
  if (Test-Path $local) {
    if ((Get-NodeMajor $local) -ge $nodeVersionMin) { return $local }
  }
  return Install-PortableNode
}

function Find-Bun {
  $local = Join-Path $toolsDir 'bun\bun.exe'
  if ($ForcePortableTools) {
    if (Test-Path $local) {
      if ((Get-BunVersion $local) -eq $bunVersion) { return $local }
    }
    return Install-PortableBun
  }
  $system = Get-Command bun.exe -ErrorAction SilentlyContinue
  if ($system -and (Get-BunVersion $system.Source) -eq $bunVersion) { return $system.Source }
  if (Test-Path $local) {
    if ((Get-BunVersion $local) -eq $bunVersion) { return $local }
  }
  return Install-PortableBun
}

function Find-Ffmpeg {
  $localBin = Join-Path $toolsDir 'ffmpeg\bin'
  $localFfmpeg = Join-Path $localBin 'ffmpeg.exe'
  $localFfprobe = Join-Path $localBin 'ffprobe.exe'
  if ($ForcePortableTools) {
    if ((Test-Path $localFfmpeg) -and (Test-Path $localFfprobe)) { return $localFfmpeg }
    return Install-PortableFfmpeg
  }
  $sysFfmpeg = Get-Command ffmpeg.exe -ErrorAction SilentlyContinue
  $sysFfprobe = Get-Command ffprobe.exe -ErrorAction SilentlyContinue
  if ($sysFfmpeg -and $sysFfprobe) { return $sysFfmpeg.Source }
  if ((Test-Path $localFfmpeg) -and (Test-Path $localFfprobe)) { return $localFfmpeg }
  return Install-PortableFfmpeg
}

function Invoke-Checked([string]$Label, [scriptblock]$Action) {
  Write-Step $Label
  & $Action
  if ($LASTEXITCODE -ne 0) { throw "$Label failed (exit code $LASTEXITCODE)." }
}

try {
  New-Item -ItemType Directory -Path $toolsDir -Force | Out-Null

  Write-Step 'Checking Node.js, Bun and FFmpeg'
  $nodeExe = Find-Node
  $bunExe = Find-Bun
  $ffmpegExe = Find-Ffmpeg

  $nodeDir = Split-Path -Parent $nodeExe
  $bunDir = Split-Path -Parent $bunExe
  $ffmpegDir = Split-Path -Parent $ffmpegExe
  $env:Path = "$nodeDir;$bunDir;$ffmpegDir;$env:Path"

  $nodeVersion = (& $nodeExe --version 2>$null | Select-Object -First 1)
  $bunFound = Get-BunVersion $bunExe
  $ffmpegVersion = (& $ffmpegExe -version 2>$null | Select-Object -First 1)
  Write-Ok "Node.js $nodeVersion  ($nodeExe)"
  Write-Ok "Bun $bunFound  ($bunExe)"
  Write-Ok "FFmpeg  ($ffmpegExe)"
  if ($ffmpegVersion) { Write-Ok "$ffmpegVersion" }

  $npm = Join-Path $nodeDir 'npm.cmd'
  if (-not (Test-Path $npm)) {
    $npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if (-not $npmCmd) { throw 'npm was not found next to Node.js.' }
    $npm = $npmCmd.Source
  }

  if ($Studio) {
    Push-Location (Join-Path $root 'studio')
    try {
      if (-not (Test-Path 'node_modules')) {
        Invoke-Checked 'Installing Studio dependencies (npm ci)' { & $npm ci --no-audit --no-fund }
      } else {
        Write-Step 'Studio dependencies are already installed'
      }
      Invoke-Checked 'Preparing Studio folders and audio' { & $npm run setup }
      if (-not (Test-Path 'dist\index.html')) {
        Invoke-Checked 'Building Studio interface' { & $npm run build }
      } else {
        Write-Step 'Studio interface is already built'
      }
    } finally { Pop-Location }
    if ($NoLaunch) { Write-Ok 'Ready. Launch skipped (-NoLaunch).'; exit 0 }
    Write-Step 'Starting Elite Editor Studio'
    Write-Ok 'Keep this window open. Press Ctrl+C to stop.'
    $studioArgs = @((Join-Path $root 'studio\scripts\launch.mjs'))
    if ($NoBrowser) { $studioArgs += '--no-browser' }
    & $nodeExe @studioArgs
    exit $LASTEXITCODE
  }

  if (-not (Test-Path 'node_modules')) {
    Invoke-Checked 'Installing editor dependencies (npm ci)' { & $npm ci --no-audit --no-fund }
  } else {
    Write-Step 'Editor dependencies are already installed'
  }

  $vendorDir = Join-Path $root 'vendor\opencut-classic'
  if (-not (Test-Path (Join-Path $vendorDir 'node_modules'))) {
    Push-Location $vendorDir
    try {
      Invoke-Checked 'Installing timeline editor dependencies (bun install)' { & $bunExe install --frozen-lockfile }
    } finally { Pop-Location }
  } else {
    Write-Step 'Timeline editor dependencies are already installed'
  }

  Invoke-Checked 'Preparing editor folders and audio' { & $npm run setup }

  if ($NoLaunch) { Write-Ok 'Ready. Launch skipped (-NoLaunch).'; exit 0 }

  Write-Step 'Starting Elite Editor'
  $dev = Start-Process -FilePath $nodeExe -ArgumentList 'scripts/opencut-dev.mjs' -WorkingDirectory $root -NoNewWindow -PassThru
  $url = 'http://127.0.0.1:5181/projects'
  $ready = $false
  for ($i = 0; $i -lt 180; $i++) {
    if ($dev.HasExited) { break }
    try {
      $response = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 3
      if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500) { $ready = $true; break }
    } catch {}
    Start-Sleep -Seconds 1
  }
  if (-not $ready) {
    if ($dev.HasExited) { throw "The editor stopped before it was ready (exit code $($dev.ExitCode)). Read the messages above." }
    Write-Warning "The editor is still starting. Open $url in your browser when it is ready."
  } else {
    Write-Host ''
    Write-Host "Elite Editor is running at $url" -ForegroundColor Green
    Write-Host 'Keep this window open. Press Ctrl+C to stop.'
    if (-not $NoBrowser) { Start-Process $url }
  }
  $dev.WaitForExit()
  exit $dev.ExitCode
} catch {
  Write-Host ''
  Write-Host "Setup error: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
