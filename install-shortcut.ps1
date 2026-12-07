$ErrorActionPreference = "Stop"

$appDir = "C:\Users\user2\Desktop\kaste"
$electronExe = Join-Path $appDir "node_modules\electron\dist\electron.exe"
$iconPath = Join-Path $appDir "assets\icon.ico"

$wsh = New-Object -ComObject WScript.Shell

# Desktop shortcut
$sc = $wsh.CreateShortcut("C:\Users\user2\Desktop\Kaste.lnk")
$sc.TargetPath = $electronExe
$sc.Arguments = "`"$appDir`""
$sc.WorkingDirectory = $appDir
$sc.IconLocation = "$iconPath,0"
$sc.Description = "Kaste — Offline File Converter & Compressor"
$sc.Save()

# Start Menu shortcut
$startMenuDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"
$sc2 = $wsh.CreateShortcut((Join-Path $startMenuDir "Kaste.lnk"))
$sc2.TargetPath = $electronExe
$sc2.Arguments = "`"$appDir`""
$sc2.WorkingDirectory = $appDir
$sc2.IconLocation = "$iconPath,0"
$sc2.Description = "Kaste — Offline File Converter & Compressor"
$sc2.Save()

Write-Output "Installed Kaste Desktop & Start Menu shortcuts!"
