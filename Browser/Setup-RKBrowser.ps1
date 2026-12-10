$ErrorActionPreference = "Stop"
$temporaryPath = Join-Path $env:TEMP ("RKBrowser-Install-" + [Guid]::NewGuid().ToString("N"))
$archivePath = Join-Path $PSScriptRoot "RKBrowser-Portable.zip"
$installPath = Join-Path $env:LOCALAPPDATA "Programs\RK Browser"
$startMenuPath = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"
$shortcutPath = Join-Path $startMenuPath "RK Browser.lnk"

if (-not (Test-Path -LiteralPath $archivePath -PathType Leaf)) {
  throw "The RK Browser installation archive is missing."
}

New-Item -ItemType Directory -Path $temporaryPath -Force | Out-Null
try {
  Expand-Archive -LiteralPath $archivePath -DestinationPath $temporaryPath
  New-Item -ItemType Directory -Path $installPath -Force | Out-Null
  Get-ChildItem -LiteralPath $temporaryPath -Force |
    Copy-Item -Destination $installPath -Recurse -Force

  New-Item -ItemType Directory -Path $startMenuPath -Force | Out-Null
  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut($shortcutPath)
  $shortcut.TargetPath = Join-Path $installPath "RKBrowser.exe"
  $shortcut.WorkingDirectory = $installPath
  $shortcut.Description = "Standalone RK web browser"
  $shortcut.Save()

  Write-Output "RK Browser installed to $installPath"
} finally {
  if (Test-Path -LiteralPath $temporaryPath) {
    Remove-Item -LiteralPath $temporaryPath -Recurse -Force
  }
}
