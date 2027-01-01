param([switch]$SkipWebBuild)
$ErrorActionPreference="Stop"
Set-Location $PSScriptRoot
if(!$SkipWebBuild){
    Push-Location ..
    try{
        & npm.cmd run build
        if($LASTEXITCODE -ne 0){ throw "Web build failed: npm run build" }
    } finally { Pop-Location }
}
if(!(Test-Path -LiteralPath "..\dist\index.html")){ throw 'Missing dist/index.html. Run npm run build first.' }
$toolsDir=Join-Path $env:ANDROID_HOME "build-tools\36.0.0"
$jar=Join-Path $env:ANDROID_HOME "platforms\android-36\android.jar"
$keystore=Join-Path $env:USERPROFILE ".android\debug.keystore"
if(!(Test-Path $keystore)){throw 'Android debug keystore missing. See README.'}
$versionCode="35"
$versionName="1.17.0"
$keyAlias="androiddebugkey"; $storePass="android"; $keyPass="android"
$releaseProps=Join-Path $PSScriptRoot "release.properties"
if(Test-Path $releaseProps){
    $props=@{}
    Get-Content $releaseProps | ForEach-Object { if($_ -match '^\s*([^#=]+)=(.*)$'){ $props[$matches[1].Trim()]=$matches[2].Trim() } }
    $candidate=if($props['storeFile']){Join-Path $PSScriptRoot $props['storeFile']}else{""}
    if($candidate -and (Test-Path $candidate) -and $props['storePassword']){
        $keystore=$candidate; $keyAlias=$props['keyAlias']; $storePass=$props['storePassword']; $keyPass=if($props['keyPassword']){$props['keyPassword']}else{$storePass}
        Write-Host "Signing with release keystore: $keystore"
    }
}
function Invoke-BuildStep($exe) {
 & $exe @args
 if($LASTEXITCODE -ne 0){throw "Build failed in $exe"}
}
$build=Join-Path $PSScriptRoot ("build-"+[guid]::NewGuid().ToString('N').Substring(0,7))
New-Item -ItemType Directory -Path "$build\classes","$build\dex","$build\gen" | Out-Null

# Gradle uses namespace; the manual aapt2 pipeline injects package into a temp manifest.
$manifest=Join-Path $PSScriptRoot "src\main\AndroidManifest.xml"
$tempManifest=Join-Path $build "AndroidManifest.xml"
$content=[IO.File]::ReadAllText($manifest,[Text.Encoding]::UTF8)
$manifestOpen='<manifest package="life.nuistcampus.app" android:versionCode="'+$versionCode+'" android:versionName="'+$versionName+'" '
$content=$content -replace '<manifest ',$manifestOpen
$content=[regex]::Replace($content,'(<manifest[^>]*>)',"`$1`n    <uses-sdk android:minSdkVersion=`"28`" android:targetSdkVersion=`"36`" />",1)
[IO.File]::WriteAllText($tempManifest,$content,(New-Object Text.UTF8Encoding($false)))

Invoke-BuildStep "$toolsDir\aapt2.exe" compile --dir "src\main\res" -o "$build\res.zip"
Invoke-BuildStep "$toolsDir\aapt2.exe" link -o "$build\base.apk" --manifest $tempManifest --java "$build\gen" -I $jar "$build\res.zip"
$javaFiles=@(Get-ChildItem -LiteralPath "src\main\java" -Recurse -Filter *.java | ForEach-Object { $_.FullName }) + @(Get-ChildItem -LiteralPath "$build\gen" -Recurse -Filter *.java | ForEach-Object { $_.FullName })
Invoke-BuildStep javac -encoding UTF-8 -source 17 -target 17 -classpath $jar -d "$build\classes" @javaFiles
Invoke-BuildStep jar cf "$build\code.jar" -C "$build\classes" .
Invoke-BuildStep "$toolsDir\d8.bat" --min-api 28 --lib $jar --output "$build\dex" "$build\code.jar"
Copy-Item ..\dist "$build\assets" -Recurse
Invoke-BuildStep jar uf "$build\base.apk" -C "$build" assets
Invoke-BuildStep jar uf "$build\base.apk" -C "$build\dex" classes.dex
Invoke-BuildStep "$toolsDir\zipalign.exe" -f -p 4 "$build\base.apk" "$build\aligned.apk"
Invoke-BuildStep "$toolsDir\apksigner.bat" sign --ks $keystore --ks-key-alias $keyAlias --ks-pass "pass:$storePass" --key-pass "pass:$keyPass" --out NUIST-Campus.apk "$build\aligned.apk"
Invoke-BuildStep "$toolsDir\apksigner.bat" verify --verbose NUIST-Campus.apk
$debugKeystore=Join-Path $env:USERPROFILE ".android\debug.keystore"
if((Test-Path $debugKeystore) -and ($keystore -ne $debugKeystore)){
    Invoke-BuildStep "$toolsDir\apksigner.bat" sign --ks $debugKeystore --ks-key-alias androiddebugkey --ks-pass "pass:android" --key-pass "pass:android" --out NUIST-Campus-upgrade-debug.apk "$build\aligned.apk"
}
for($cleanupTry=0;$cleanupTry -lt 5;$cleanupTry++){
    try{ Remove-Item -LiteralPath $build -Recurse -Force -ErrorAction Stop; break }
    catch{ Start-Sleep -Milliseconds 500 }
}
if(Test-Path -LiteralPath $build){ Write-Host "Note: temporary build dir kept: $build" }
