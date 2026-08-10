$ErrorActionPreference = 'Stop'
$base = 'http://localhost:5200'
$headers = @{ Origin = $base }

$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
Invoke-WebRequest -Uri "$base/login?/signInEmail" -Method Post `
  -Body 'email=demo%40example.com&password=password123' `
  -ContentType 'application/x-www-form-urlencoded' -Headers $headers `
  -WebSession $session -MaximumRedirection 5 -UseBasicParsing -TimeoutSec 60 | Out-Null

$ids = (npx tsx scripts/_ids.mts 2>$null | Select-Object -Last 1) | ConvertFrom-Json
$testClient = $ids | Where-Object { $_.name -like 'Test Client*' } | Select-Object -First 1
if (-not $testClient) { Write-Output 'no test client'; exit 1 }
$id = $testClient.id
Write-Output "client: $($testClient.name) ($id)"

# Try archive without following redirect to see raw status/location
try {
  $r = Invoke-WebRequest -Uri "$base/clients/$id?/archive" -Method Post -Body '' `
    -ContentType 'application/x-www-form-urlencoded' -Headers $headers `
    -WebSession $session -MaximumRedirection 0 -UseBasicParsing -TimeoutSec 60
  Write-Output "archive raw: $($r.StatusCode) loc=$($r.Headers['Location'])"
} catch {
  $resp = $_.Exception.Response
  Write-Output "archive threw: $([int]$resp.StatusCode) loc=$($resp.Headers['Location'])"
}

# Check DB status now
$state = npx tsx -e "import('./scripts/_state.mts')" 2>$null | Select-Object -Last 1
Write-Output "db state: $state"
