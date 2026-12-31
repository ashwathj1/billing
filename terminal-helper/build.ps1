$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    New-Item -ItemType Directory -Force bin | Out-Null
    Copy-Item -Path vendor/* -Destination bin
    Copy-Item -LiteralPath vendor/PaytmPayments_v1.1.4.dll -Destination bin/PaytmPayments.dll
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    & $compiler /nologo /target:exe /out:bin/TerminalHelper.exe /reference:vendor/Newtonsoft.Json.dll /reference:vendor/PaytmPayments_v1.1.4.dll Program.cs
    if ($LASTEXITCODE) { throw 'Terminal helper build failed' }
    Copy-Item -LiteralPath vendor/PaytmPayments.dll.config -Destination bin/TerminalHelper.exe.config
} finally { Pop-Location }
