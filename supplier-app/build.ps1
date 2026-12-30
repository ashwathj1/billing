$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    npm.cmd ci
    if ($LASTEXITCODE) { throw 'Dependency installation failed' }
    npm.cmd run android
    if ($LASTEXITCODE) { throw 'Android sync failed' }
    if (!$env:JAVA_HOME) { $env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr' }
    if (!$env:ANDROID_HOME) { $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
    Push-Location android
    try {
        .\gradlew.bat assembleDebug
        if ($LASTEXITCODE) { throw 'APK build failed' }
    } finally { Pop-Location }
    Copy-Item -LiteralPath 'android/app/build/outputs/apk/debug/app-debug.apk' -Destination '../dist/RestaurantSupplier.apk'
} finally { Pop-Location }
