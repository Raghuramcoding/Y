[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$browserRoot = $PSScriptRoot
$repositoryRoot = Split-Path -Parent $browserRoot
$releaseRoot = Join-Path $repositoryRoot "releases"
$packagesRoot = Join-Path $browserRoot "packages"
$packageManifest = Join-Path $browserRoot "packages.config"
New-Item -ItemType Directory -Path $packagesRoot -Force | Out-Null
New-Item -ItemType Directory -Path $releaseRoot -Force | Out-Null
$packageRequirements = @{
  "cefsharp.winforms" = @("lib\net462\CefSharp.WinForms.dll")
  "cefsharp.common" = @(
    "lib\net462\CefSharp.dll",
    "lib\net462\CefSharp.Core.dll",
    "CefSharp\x64\CefSharp.BrowserSubprocess.exe",
    "CefSharp\x64\CefSharp.Core.Runtime.dll"
  )
  "chromiumembeddedframework.runtime.win-x64" = @(
    "CEF\win-x64\locales\en-US.pak",
    "runtimes\win-x64\native\libcef.dll"
  )
  "microsoft.netframework.referenceassemblies.net48" = @(
    "build\.NETFramework\v4.8\mscorlib.dll",
    "build\.NETFramework\v4.8\RedistList\FrameworkList.xml"
  )
  "system.runtime.interopservices.runtimeinformation" = @(
    "lib\net45\System.Runtime.InteropServices.RuntimeInformation.dll"
  )
}

if (-not (Test-Path -LiteralPath $packageManifest -PathType Leaf)) {
  throw "Package manifest not found: $packageManifest"
}

[xml]$manifest = Get-Content -LiteralPath $packageManifest -Raw
foreach ($package in $manifest.packages.package) {
  $packageId = [string]$package.id
  $version = [string]$package.version
  $packageKey = $packageId.ToLowerInvariant()
  if (-not $packageRequirements.ContainsKey($packageKey)) {
    throw "No package validation rule exists for $packageId."
  }

  $targetPath = Join-Path $packagesRoot ($packageId + "." + $version)
  $packageIsComplete = Test-Path -LiteralPath $targetPath -PathType Container
  foreach ($requiredFile in $packageRequirements[$packageKey]) {
    if (-not (Test-Path -LiteralPath (Join-Path $targetPath $requiredFile) -PathType Leaf)) {
      $packageIsComplete = $false
    }
  }

  if ($packageIsComplete) {
    continue
  }

  $temporaryPath = Join-Path $env:TEMP ("RKBrowser-package-" + [Guid]::NewGuid().ToString("N"))
  $archivePath = Join-Path $temporaryPath ($packageId + ".zip")
  $extractPath = Join-Path $temporaryPath "extracted"
  New-Item -ItemType Directory -Path $temporaryPath -Force | Out-Null

  try {
    $packageUrl = "https://api.nuget.org/v3-flatcontainer/{0}/{1}/{0}.{1}.nupkg" -f $packageId.ToLowerInvariant(), $version
    & curl.exe -fSL --max-time 300 $packageUrl -o $archivePath
    if ($LASTEXITCODE -ne 0) {
      throw "Could not download $packageId $version from NuGet."
    }

    Expand-Archive -LiteralPath $archivePath -DestinationPath $extractPath
    foreach ($requiredFile in $packageRequirements[$packageKey]) {
      if (-not (Test-Path -LiteralPath (Join-Path $extractPath $requiredFile) -PathType Leaf)) {
        throw "Downloaded package $packageId $version is missing $requiredFile."
      }
    }

    if (Test-Path -LiteralPath $targetPath) {
      Remove-Item -LiteralPath $targetPath -Recurse -Force
    }
    Move-Item -LiteralPath $extractPath -Destination $targetPath
    Write-Output "Restored $packageId $version"
  } finally {
    if (Test-Path -LiteralPath $temporaryPath) {
      Remove-Item -LiteralPath $temporaryPath -Recurse -Force
    }
  }
}

$compilerPath = Join-Path $env:windir "Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$msbuildPath = Join-Path $env:windir "Microsoft.NET\Framework64\v4.0.30319\MSBuild.exe"
if (-not (Test-Path -LiteralPath $compilerPath -PathType Leaf)) {
  throw "The .NET Framework C# compiler was not found at $compilerPath."
}
if (-not (Test-Path -LiteralPath $msbuildPath -PathType Leaf)) {
  throw "MSBuild was not found at $msbuildPath."
}

$intermediatePath = Join-Path $browserRoot "obj\Release"
New-Item -ItemType Directory -Path $intermediatePath -Force | Out-Null
$testExecutable = Join-Path $intermediatePath "BrowserAddressTests.exe"
& $compilerPath /nologo /target:exe /out:$testExecutable `
  (Join-Path $browserRoot "BrowserAddress.cs") `
  (Join-Path $browserRoot "Tests\BrowserAddressTests.cs")
if ($LASTEXITCODE -ne 0) {
  throw "Browser address tests did not compile."
}

& $testExecutable
if ($LASTEXITCODE -ne 0) {
  throw "Browser address tests failed."
}

& $msbuildPath (Join-Path $browserRoot "RKBrowser.csproj") /nologo /m `
  /p:Configuration=Release /p:Platform=x64
if ($LASTEXITCODE -ne 0) {
  throw "RK Browser failed to build."
}

$buildPath = Join-Path $browserRoot "bin\Release"
$requiredRuntimeFiles = @(
  "RKBrowser.exe",
  "CefSharp.BrowserSubprocess.exe",
  "CefSharp.Core.Runtime.dll",
  "libcef.dll",
  "resources.pak",
  "locales\en-US.pak"
)
foreach ($requiredFile in $requiredRuntimeFiles) {
  if (-not (Test-Path -LiteralPath (Join-Path $buildPath $requiredFile) -PathType Leaf)) {
    throw "The built browser is missing runtime file $requiredFile."
  }
}

$distributionPath = Join-Path $releaseRoot "RKBrowser"
if (Test-Path -LiteralPath $distributionPath) {
  Remove-Item -LiteralPath $distributionPath -Recurse -Force
}
New-Item -ItemType Directory -Path $distributionPath -Force | Out-Null
$buildFiles = Get-ChildItem -LiteralPath $buildPath -Recurse -File |
  Where-Object { $_.Extension -notin @(".pdb", ".xml") }
foreach ($file in $buildFiles) {
  $relativePath = $file.FullName.Substring($buildPath.Length).TrimStart("\")
  $destinationPath = Join-Path $distributionPath $relativePath
  $destinationDirectory = Split-Path -Parent $destinationPath
  if (-not (Test-Path -LiteralPath $destinationDirectory -PathType Container)) {
    New-Item -ItemType Directory -Path $destinationDirectory -Force | Out-Null
  }
  Copy-Item -LiteralPath $file.FullName -Destination $destinationPath -Force
}

$licensePath = Join-Path $distributionPath "licenses"
New-Item -ItemType Directory -Path $licensePath -Force | Out-Null
foreach ($package in $manifest.packages.package) {
  $packageId = [string]$package.id
  $version = [string]$package.version
  $packagePath = Join-Path $packagesRoot ($packageId + "." + $version)
  $license = Get-ChildItem -LiteralPath $packagePath -File |
    Where-Object { $_.Name -match "^(LICENSE|LICENSE\.TXT|LICENSE\.MD)$" } |
    Select-Object -First 1
  if ($license) {
    Copy-Item -LiteralPath $license.FullName -Destination (Join-Path $licensePath ($packageId + "-" + $license.Name))
  }
}

$portableArchive = Join-Path $releaseRoot "RKBrowser-Portable.zip"
if (Test-Path -LiteralPath $portableArchive) {
  Remove-Item -LiteralPath $portableArchive -Force
}
Compress-Archive -Path (Join-Path $distributionPath "*") -DestinationPath $portableArchive -CompressionLevel Optimal

$installerPath = Join-Path $releaseRoot "RKBrowser-Setup.exe"
if (Test-Path -LiteralPath $installerPath) {
  Remove-Item -LiteralPath $installerPath -Force
}
$installerSource = Join-Path $browserRoot "Installer.cs"
& $compilerPath /nologo /target:winexe /out:$installerPath `
  /reference:System.Windows.Forms.dll `
  ("/resource:{0},RKBrowserPortable" -f $portableArchive) `
  ("/resource:{0},RKBrowserSetup" -f (Join-Path $browserRoot "Setup-RKBrowser.ps1")) `
  $installerSource
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $installerPath -PathType Leaf)) {
  throw "The RK Browser installer could not be compiled."
}

Write-Output "Portable browser: $distributionPath"
Write-Output "Portable archive: $portableArchive"
Write-Output "Installer: $installerPath"
