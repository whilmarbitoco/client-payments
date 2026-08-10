$ErrorActionPreference = 'Stop'
$base = 'http://localhost:5200'
$headers = @{ Origin = $base; Referer = "$base/login" }

$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
Invoke-WebRequest -Uri "$base/login?/signInEmail" -Method Post `
  -Body 'email=demo%40example.com&password=password123' `
  -ContentType 'application/x-www-form-urlencoded' -Headers $headers `
  -WebSession $session -MaximumRedirection 5 -UseBasicParsing -TimeoutSec 60 | Out-Null

function Post-Action($path, $body) {
  try {
    $r = Invoke-WebRequest -Uri "$base$path" -Method Post -Body $body `
      -ContentType 'application/x-www-form-urlencoded' -Headers $headers `
      -WebSession $session -MaximumRedirection 5 -UseBasicParsing -TimeoutSec 60
    return $r
  } catch {
    $resp = $_.Exception.Response
    if ($resp) {
      $stream = $resp.GetResponseStream()
      $reader = New-Object System.IO.StreamReader($stream)
      $content = $reader.ReadToEnd()
      return @{ StatusCode = [int]$resp.StatusCode; Content = $content }
    }
    throw
  }
}

function Get-Page($path) {
  $r = Invoke-WebRequest -Uri "$base$path" -WebSession $session -UseBasicParsing -TimeoutSec 60
  return $r.Content
}

# 1. Create client
$create = Post-Action '/clients/new' 'name=Test%20Client&company=Acme%20Corp&email=test%40acme.com&phone=09171234567&address=Makati&notes='
Write-Output "create status: $($create.StatusCode)"

# 2. Get id from DB
$ids = (npx tsx scripts/_ids.mts 2>$null | Select-Object -Last 1) | ConvertFrom-Json
$testClient = $ids | Where-Object { $_.name -eq 'Test Client' } | Select-Object -First 1
if (-not $testClient) { Write-Output 'CREATE FAILED - client not found'; exit 1 }
$id = $testClient.id
Write-Output "created id: $id"

# 3. Detail page shows client + financials
$detail = Get-Page "/clients/$id"
Write-Output "detail has name: $($detail.Contains('Test Client'))"

# 4. Invalid create (empty name) -> 400 with message
$bad = Post-Action '/clients/new' 'name=&company='
Write-Output "invalid-create status: $($bad.StatusCode) has-msg: $($bad.Content.Contains('Name is required'))"

# 5. Archive
Post-Action "/clients/$id?/archive" '' | Out-Null
$arch = Get-Page "/clients/$id"
Write-Output "after archive -> archived-badge: $($arch.Contains('>Archived<'))"

# 6. Restore
Post-Action "/clients/$id?/restore" '' | Out-Null
$res = Get-Page "/clients/$id"
Write-Output "after restore -> active-badge: $($res.Contains('>Active<'))"

# 7. Edit client
$edit = Post-Action "/clients/$id" 'name=Test%20Client%20II&company=Acme%20Inc&email=test%40acme.com&phone=09171234567&address=Makati&notes=Hello'
$editPage = Get-Page "/clients/$id"
Write-Output "edit -> renamed: $($editPage.Contains('Test Client II'))"

# 8. Cleanup: archive the test client so it doesn't pollute (keep as archived record)
Post-Action "/clients/$id?/archive" '' | Out-Null
Write-Output 'DONE'
