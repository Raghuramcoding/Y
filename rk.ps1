[CmdletBinding()]
param(
  [Parameter(Position = 0)]
  [ValidateSet("crawl", "search", "serve", "desktop", "open", "register", "unregister", "help")]
  [string]$Action = "help",

  [Parameter()]
  [ValidateRange(1024, 65535)]
  [int]$Port = 8765,

  [Parameter(Position = 1, ValueFromRemainingArguments = $true)]
  [string[]]$Arguments
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$sitePath = Join-Path $PSScriptRoot "Sites\RK Network"
$catalogPath = Join-Path $sitePath "sites.json"

function Get-RkCatalog {
  if (-not (Test-Path -LiteralPath $catalogPath -PathType Leaf)) {
    throw "RK page catalog not found: $catalogPath"
  }

  $catalog = Get-Content -LiteralPath $catalogPath -Raw | ConvertFrom-Json
  if (-not $catalog -or -not $catalog.PSObject.Properties["rk://home/"]) {
    throw "RK page catalog must contain the rk://home/ page."
  }
  return $catalog
}

function ConvertTo-RkAddress {
  param([Parameter(Mandatory = $true)][string]$Value)

  $address = $Value.Trim()
  if (-not $address) {
    throw "An RK address cannot be empty."
  }
  if ($address -notmatch "^rk://") {
    $address = "rk://$address"
  }

  if ($address -notmatch "^rk://([a-z0-9][a-z0-9.-]*)(/[^?#]*)?$") {
    throw "Invalid RK address '$Value'. Expected rk://host/path without a query or fragment."
  }

  $hostName = $Matches[1].ToLowerInvariant()
  $path = $Matches[2]
  if (-not $path) {
    $path = "/"
  }
  $path = $path -replace "/+", "/"
  if ($path.Length -gt 1) {
    $path = $path.TrimEnd("/")
  }
  return "rk://$hostName$path"
}

function ConvertTo-WebAddress {
  param([Parameter(Mandatory = $true)][string]$Value)

  $address = $Value.Trim()
  if ($address -match "^y://") {
    $address = "https://$($address.Substring(4))"
  } elseif ($address -match "^www://") {
    $address = "https://$($address.Substring(6))"
  } elseif ($address -match "^www\.") {
    $address = "https://$address"
  }

  if ($address -notmatch "^https?://") {
    throw "Invalid web address '$Value'. Use y://, www://, www., http://, or https://."
  }

  $parsedAddress = $null
  if (-not [Uri]::TryCreate($address, [UriKind]::Absolute, [ref]$parsedAddress) -or
      $parsedAddress.Scheme -notin @("http", "https") -or
      -not $parsedAddress.Host -or $parsedAddress.UserInfo) {
    throw "Invalid web address '$Value'. Use a public http:// or https:// address without credentials."
  }
  return $parsedAddress.AbsoluteUri
}

function Get-RkPage {
  param(
    [Parameter(Mandatory = $true)]$Catalog,
    [Parameter(Mandatory = $true)][string]$Address
  )

  $property = $Catalog.PSObject.Properties[$Address]
  if ($property) {
    return $property.Value
  }
  return $null
}

function Get-RkIndex {
  param([Parameter(Mandatory = $true)]$Catalog)

  $queue = New-Object "System.Collections.Generic.Queue[string]"
  $visited = New-Object "System.Collections.Generic.HashSet[string]" ([StringComparer]::OrdinalIgnoreCase)
  $indexed = New-Object "System.Collections.Generic.List[object]"
  $brokenLinks = 0
  $queue.Enqueue("rk://home/")
  foreach ($catalogAddress in $Catalog.PSObject.Properties.Name) {
    if ($catalogAddress -ne "rk://home/") {
      $queue.Enqueue([string]$catalogAddress)
    }
  }

  while ($queue.Count -gt 0) {
    $address = $queue.Dequeue()
    if (-not $visited.Add($address)) {
      continue
    }

    $page = Get-RkPage -Catalog $Catalog -Address $address
    if (-not $page) {
      continue
    }

    $indexed.Add([pscustomobject]@{
      Address = $address
      Title = [string]$page.title
      Summary = [string]$page.summary
      Text = (@($page.paragraphs) -join " ")
    })

    foreach ($link in @($page.links)) {
      try {
        $target = ConvertTo-RkAddress -Value ([string]$link.url)
      } catch {
        $brokenLinks += 1
        continue
      }

      if (-not (Get-RkPage -Catalog $Catalog -Address $target)) {
        $brokenLinks += 1
      } elseif (-not $visited.Contains($target)) {
        $queue.Enqueue($target)
      }
    }
  }

  return [pscustomobject]@{
    Pages = $indexed.ToArray()
    BrokenLinks = $brokenLinks
  }
}

function Get-RkMatchCount {
  param(
    [Parameter(Mandatory = $true)][string]$Text,
    [Parameter(Mandatory = $true)][string[]]$Terms
  )

  $words = [regex]::Matches($Text.ToLowerInvariant(), "[a-z0-9]+")
  $count = 0
  foreach ($term in $Terms) {
    foreach ($word in $words) {
      if ($word.Value -ceq $term) {
        $count += 1
      }
    }
  }
  return $count
}

function Invoke-RkServer {
  param([Parameter(Mandatory = $true)][int]$Port)

  $baseUrl = "http://localhost:$Port/"
  $files = @{
    "index.html" = @{ Path = (Join-Path $sitePath "index.html"); ContentType = "text/html; charset=utf-8" }
    "app.js" = @{ Path = (Join-Path $sitePath "app.js"); ContentType = "text/javascript; charset=utf-8" }
    "styles.css" = @{ Path = (Join-Path $sitePath "styles.css"); ContentType = "text/css; charset=utf-8" }
    "sites.json" = @{ Path = (Join-Path $sitePath "sites.json"); ContentType = "application/json; charset=utf-8" }
    "engine.js" = @{ Path = (Join-Path $sitePath "engine.js"); ContentType = "text/javascript; charset=utf-8" }
    "engine.css" = @{ Path = (Join-Path $sitePath "engine.css"); ContentType = "text/css; charset=utf-8" }
  }
  Get-ChildItem -LiteralPath $sitePath -Filter "*.html" -File | ForEach-Object {
    $files[$_.Name] = @{ Path = $_.FullName; ContentType = "text/html; charset=utf-8" }
  }
  $listener = New-Object System.Net.HttpListener
  $listener.Prefixes.Add($baseUrl)

  try {
    $listener.Start()
  } catch {
    $listener.Close()
    throw "Could not start the local RK server at $baseUrl. $($_.Exception.Message)"
  }

  Write-Host "RK Network: $baseUrl"
  Write-Host "Press Ctrl+C to stop the local server."

  try {
    while ($listener.IsListening) {
      $context = $listener.GetContext()
      $response = $context.Response
      try {
        if ($context.Request.HttpMethod -notin @("GET", "HEAD")) {
          $response.StatusCode = 405
          $bytes = [Text.Encoding]::UTF8.GetBytes("Only GET and HEAD are supported.")
          $response.ContentType = "text/plain; charset=utf-8"
        } else {
          $requestPath = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath).TrimStart("/")
          if (-not $requestPath) {
            $requestPath = "index.html"
          }
          if (-not $files.ContainsKey($requestPath)) {
            $response.StatusCode = 404
            $bytes = [Text.Encoding]::UTF8.GetBytes("RK local server: file not found.")
            $response.ContentType = "text/plain; charset=utf-8"
          } else {
            $file = $files[$requestPath]
            $bytes = [IO.File]::ReadAllBytes($file.Path)
            $response.ContentType = $file.ContentType
          }
        }

        $response.ContentLength64 = $bytes.Length
        if ($context.Request.HttpMethod -ne "HEAD") {
          $response.OutputStream.Write($bytes, 0, $bytes.Length)
        }
      } catch {
        Write-Error "Could not serve '$($context.Request.RawUrl)': $($_.Exception.Message)"
        $response.StatusCode = 500
      } finally {
        $response.Close()
      }
    }
  } finally {
    $listener.Stop()
    $listener.Close()
  }
}

function Invoke-RkDesktop {
  param([string]$Address = "rk://home/")

  $browserCandidates = @(
    (Join-Path $PSScriptRoot "Browser\dist\RKBrowser\RKBrowser.exe"),
    (Join-Path $PSScriptRoot "Browser\bin\Release\RKBrowser.exe")
  )
  $browserPath = $browserCandidates |
    Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } |
    Select-Object -First 1
  if (-not $browserPath) {
    throw "RK Browser is not built. Run .\Browser\Build.ps1 to create the standalone browser and installer."
  }

  Start-Process -FilePath $browserPath -ArgumentList @($Address)
  Write-Output "Opened $Address in RK Browser."
}

    function Assert-RkProtocolRegistrationAvailable {
      param([Parameter(Mandatory = $true)][string]$Scheme)

      $protocolKey = "HKCU:\Software\Classes\$Scheme"
      $machineKey = "HKLM:\Software\Classes\$Scheme"
      $existing = Get-ItemProperty -LiteralPath $protocolKey -ErrorAction SilentlyContinue
      if ($existing) {
        $owner = $existing.PSObject.Properties["RKNetworkHandler"]
        if (-not $owner -or $owner.Value -ne "RK Network") {
          throw "The ${Scheme}:// scheme is already registered by another application. No changes were made."
        }
      } elseif (Test-Path -LiteralPath $machineKey) {
        throw "The ${Scheme}:// scheme is already registered for this computer. No changes were made."
      }
    }

    function Set-RkProtocolRegistration {
      param(
        [Parameter(Mandatory = $true)][string]$Scheme,
        [Parameter(Mandatory = $true)][string]$Description,
        [Parameter(Mandatory = $true)][string]$HandlerCommand
      )

      $protocolKey = "HKCU:\Software\Classes\$Scheme"
      New-Item -Path $protocolKey -Force | Out-Null
      Set-Item -LiteralPath $protocolKey -Value $Description
      New-ItemProperty -LiteralPath $protocolKey -Name "URL Protocol" -Value "" -PropertyType String -Force | Out-Null
      New-ItemProperty -LiteralPath $protocolKey -Name "RKNetworkHandler" -Value "RK Network" -PropertyType String -Force | Out-Null
      $commandKey = Join-Path $protocolKey "shell\open\command"
      New-Item -Path $commandKey -Force | Out-Null
      Set-Item -LiteralPath $commandKey -Value $HandlerCommand
    }

    function Register-RkProtocol {
      foreach ($scheme in @("rk", "www", "y")) {
        Assert-RkProtocolRegistrationAvailable -Scheme $scheme
      }

      $powershellPath = Join-Path $PSHOME "powershell.exe"
      $handlerCommand = '"{0}" -NoProfile -ExecutionPolicy Bypass -File "{1}" open "%1"' -f $powershellPath, $PSCommandPath
      Set-RkProtocolRegistration -Scheme "rk" -Description "URL:RK Network" -HandlerCommand $handlerCommand
      Set-RkProtocolRegistration -Scheme "www" -Description "URL:RK Network Web Address" -HandlerCommand $handlerCommand
      Set-RkProtocolRegistration -Scheme "y" -Description "URL:Y Web Address" -HandlerCommand $handlerCommand
      Write-Output "Registered rk://, www://, and y:// for this Windows user. Use .\rk.ps1 unregister to remove them."
    }

    function Unregister-RkProtocol {
      $removedSchemes = @()
      foreach ($scheme in @("rk", "www", "y")) {
        $protocolKey = "HKCU:\Software\Classes\$scheme"
        $existing = Get-ItemProperty -LiteralPath $protocolKey -ErrorAction SilentlyContinue
        $owner = if ($existing) { $existing.PSObject.Properties["RKNetworkHandler"] } else { $null }
        if ($owner -and $owner.Value -eq "RK Network") {
          Remove-Item -LiteralPath $protocolKey -Recurse -Force
          $removedSchemes += $scheme
        }
      }

      if ($removedSchemes.Count -eq 0) {
        throw "RK Network does not own any URL scheme registrations; nothing was removed."
      }
      Write-Output ("Removed the RK Network handler for: " + (($removedSchemes | ForEach-Object { "{0}://" -f $_ }) -join ", ") + ".")
    }

switch ($Action) {
  "help" {
    @"
RK Network local tools

      .\rk.ps1 crawl                 Crawl rk://home/ and list discovered pages
      .\rk.ps1 search WORDS          Search the crawled local pages
      .\rk.ps1 serve                 Serve the browser app at http://localhost:8765/
      .\rk.ps1 desktop               Open the standalone RK desktop app
      .\rk.ps1 register              Register rk://, www://, and y:// for this Windows user
      .\rk.ps1 unregister            Remove RK Network's URL registrations
      .\rk.ps1 open rk://home/       Open an RK address in the desktop app
      .\rk.ps1 open y://example.com    Open a website using the y:// HTTPS alias

The crawler reads Sites\RK Network\sites.json. The server listens on localhost.
"@
  }
  "crawl" {
    $catalog = Get-RkCatalog
    $result = Get-RkIndex -Catalog $catalog
    Write-Output ("Crawled {0} pages." -f $result.Pages.Count)
    if ($result.BrokenLinks -gt 0) {
      Write-Warning ("Skipped {0} broken links." -f $result.BrokenLinks)
    }
    $result.Pages | Select-Object Address, Title | Format-Table -AutoSize
  }
  "search" {
    $query = $Arguments -join " "
    $terms = @([regex]::Matches($query.ToLowerInvariant(), "[a-z0-9]+") | ForEach-Object { $_.Value })
    if ($terms.Count -eq 0) {
      throw "Provide search words, for example: .\rk.ps1 search protocol"
    }

    $catalog = Get-RkCatalog
    $index = Get-RkIndex -Catalog $catalog
    $results = foreach ($page in $index.Pages) {
      $score = (Get-RkMatchCount -Text $page.Title -Terms $terms) * 5 +
        (Get-RkMatchCount -Text $page.Summary -Terms $terms) * 3 +
        (Get-RkMatchCount -Text $page.Text -Terms $terms)
      if ($score -gt 0) {
        [pscustomobject]@{
          Score = $score
          Title = $page.Title
          Address = $page.Address
          Summary = $page.Summary
        }
      }
    }

    $sortedResults = @($results | Sort-Object -Property @{ Expression = "Score"; Descending = $true }, @{ Expression = "Title"; Descending = $false })
    if ($sortedResults.Count -eq 0) {
      Write-Output "No indexed pages matched '$query'."
    } else {
      Write-Output ("Found {0} pages for '{1}'." -f $sortedResults.Count, $query)
      $sortedResults | Select-Object Title, Address, Summary | Format-List
    }
  }
  "serve" {
    Invoke-RkServer -Port $Port
  }
  "desktop" {
    Invoke-RkDesktop
  }
  "open" {
    if (-not $Arguments -or $Arguments.Count -ne 1) {
      throw "Provide one RK or web address, for example: .\rk.ps1 open rk://home/ or .\rk.ps1 open y://example.com"
    }

    $destination = $Arguments[0]
    if ($destination -match "^(y://|www://|www\.|https?://)") {
      $null = ConvertTo-WebAddress -Value $destination
      Invoke-RkDesktop -Address $destination
    } else {
      $address = ConvertTo-RkAddress -Value $destination
      Invoke-RkDesktop -Address $address
    }
  }
  "register" {
    Register-RkProtocol
  }
  "unregister" {
    Unregister-RkProtocol
  }
}
