$ErrorActionPreference="Stop"
Set-Location $PSScriptRoot
$toolsDir=Join-Path $env:ANDROID_HOME "build-tools\36.0.0"
$jar=Join-Path $env:ANDROID_HOME "platforms\android-36\android.jar"
$keystore=Join-Path $env:USERPROFILE ".android\debug.keystore"
if(!(Test-Path $keystore)){throw 'Android debug keystore missing. See README.'}
function Invoke-BuildStep($exe) {
 & $exe @args
 if($LASTEXITCODE -ne 0){throw "Build failed in $exe"}
}
$build=Join-Path $PSScriptRoot ("build-"+[guid]::NewGuid().ToString('N').Substring(0,7))
New-Item -ItemType Directory -Path "$build\classes","$build\dex" | Out-Null

# Gradle 使用 namespace；aapt2 手工打包时临时补上 package 属性。
$manifest=Join-Path $PSScriptRoot "src\main\AndroidManifest.xml"
$tempManifest=Join-Path $build "AndroidManifest.xml"
$content=[IO.File]::ReadAllText($manifest,[Text.Encoding]::UTF8)
$content=$content -replace '<manifest ', '<manifest package="life.nuistcampus.app" android:versionCode="1" android:versionName="1.0.0" '
$content=[regex]::Replace($content,'(<manifest[^>]*>)',"`$1`n    <uses-sdk android:minSdkVersion=`"28`" android:targetSdkVersion=`"36`" />",1)
[IO.File]::WriteAllText($tempManifest,$content,(New-Object Text.UTF8Encoding($false)))

Invoke-BuildStep "$toolsDir\aapt2.exe" compile --dir "src\main\res" -o "$build\res.zip"
Invoke-BuildStep "$toolsDir\aapt2.exe" link -o "$build\base.apk" --manifest $tempManifest -I $jar "$build\res.zip"
$javaFiles=Get-ChildItem -LiteralPath "src\main\java" -Recurse -Filter *.java | ForEach-Object { $_.FullName }
Invoke-BuildStep javac -encoding UTF-8 -source 8 -target 8 -classpath $jar -d "$build\classes" @javaFiles
Invoke-BuildStep jar cf "$build\code.jar" -C "$build\classes" .
Invoke-BuildStep "$toolsDir\d8.bat" --min-api 28 --lib $jar --output "$build\dex" "$build\code.jar"
Copy-Item ..\dist "$build\assets" -Recurse
Invoke-BuildStep jar uf "$build\base.apk" -C "$build" assets
Invoke-BuildStep jar uf "$build\base.apk" -C "$build\dex" classes.dex
Invoke-BuildStep "$toolsDir\zipalign.exe" -f -p 4 "$build\base.apk" "$build\aligned.apk"
Invoke-BuildStep "$toolsDir\apksigner.bat" sign --ks $keystore --ks-key-alias androiddebugkey --ks-pass pass:android --key-pass pass:android --out NUIST-Campus.apk "$build\aligned.apk"
Invoke-BuildStep "$toolsDir\apksigner.bat" verify --verbose NUIST-Campus.apk
