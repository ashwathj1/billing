# Exercise the release artifact on a disposable Windows build runner.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$version = (Get-Content -Raw package.json | ConvertFrom-Json).version
$archive = (Resolve-Path "dist/SweetStallBilling-Portable-$version.zip").Path
$root = Join-Path ([IO.Path]::GetTempPath()) ("Sweet Stall test " + [Guid]::NewGuid())
$expectedRoot = [IO.Path]::GetFullPath($root)
if (!$expectedRoot.StartsWith([IO.Path]::GetFullPath([IO.Path]::GetTempPath()), [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Test folder must be inside the temporary directory'
}
$setup = Join-Path $root 'Setup.exe'
$payload = Join-Path $root 'Register.zip'
$app = Join-Path $root 'Sweet Stall Billing'
function Invoke-SetupCheck([bool]$expectSuccess) {
    $process = Start-Process -FilePath $setup -ArgumentList '/S' -WindowStyle Hidden -PassThru
    if (!$process.WaitForExit(120000)) {
        $process.Kill()
        throw 'Setup timed out'
    }
    if (($process.ExitCode -eq 0) -ne $expectSuccess) {
        throw "Unexpected Setup result $($process.ExitCode)"
    }
}
try {
    [IO.Compression.ZipFile]::ExtractToDirectory($archive, $root)
    Rename-Item -LiteralPath $payload -NewName 'original.zip'
    Invoke-SetupCheck $false
    Set-Content -LiteralPath $payload -Value 'Incorrect payload'
    Invoke-SetupCheck $false
    if (Test-Path $app) { throw 'Invalid payload produced an application' }
    Remove-Item -LiteralPath $payload
    Rename-Item -LiteralPath (Join-Path $root 'original.zip') -NewName 'Register.zip'
    Invoke-SetupCheck $true
    foreach ($file in @('Sweet Stall Billing.exe','resources\app.asar')) {
        $src = (Get-FileHash -LiteralPath (Join-Path 'dist\win-unpacked' $file)).Hash
        $dst = (Get-FileHash -LiteralPath (Join-Path $app $file)).Hash
        if ($src -ne $dst) { throw "Extraction mismatch for $file" }
    }
    node (Join-Path $PSScriptRoot 'check-startup.mjs') $app
    if ($LASTEXITCODE -ne 0) { throw 'Packaged first launch failed' }
    $marker = Join-Path $app 'existing.txt'
    Set-Content -LiteralPath $marker -Value 'preserve'
    Invoke-SetupCheck $false
    if ((Get-Content -LiteralPath $marker) -ne 'preserve') { throw 'Existing register changed' }
} finally {
    if ([IO.Path]::GetFullPath($root) -ne $expectedRoot) { throw 'Unexpected cleanup target' }
    if (Test-Path $root) { Remove-Item -LiteralPath $root -Recurse -Force }
}
