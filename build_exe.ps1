# MyAppMG 独立桌面版 EXE 打包脚本（自动保留 release\MyAppMG\data 个人配置与壁纸）
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Py = Join-Path $Root ".venv\Scripts\python.exe"
$PyInstaller = Join-Path $Root ".venv\Scripts\pyinstaller.exe"
$OutDir = Join-Path $Root "release\MyAppMG"
$DataBackup = Join-Path $Root "build\_data_backup"

# 1. 停止正在运行的 MyAppMG 及它拉起的 cloudflared（避免文件占用）
Get-Process MyAppMG -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Get-Process cloudflared -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$OutDir*" } | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 500

# 2. 备份已有数据目录（含已上传壁纸、宿主机 IP 与桌面排序配置）
$OutData = Join-Path $OutDir "data"
if (Test-Path $DataBackup) { Remove-Item $DataBackup -Recurse -Force }
if (Test-Path $OutData) {
    Copy-Item $OutData $DataBackup -Recurse -Force
}

Write-Host "[1/4] 生成自定义应用图标..." -ForegroundColor Cyan
& $Py (Join-Path $Root "tools\make_icon.py")

Write-Host "[2/4] 构建前端静态产物..." -ForegroundColor Cyan
Push-Location (Join-Path $Root "frontend")
npm run build
Pop-Location

Write-Host "[3/4] 使用 PyInstaller 打包独立桌面版..." -ForegroundColor Cyan
Push-Location $Root
& $PyInstaller --noconfirm --clean --distpath (Join-Path $Root "release") (Join-Path $Root "MyAppMG.spec")
Pop-Location

Write-Host "[4/4] 同步 cloudflared 与恢复个人数据目录..." -ForegroundColor Cyan
$ToolsDir = Join-Path $OutDir "tools"
New-Item -ItemType Directory -Force -Path $ToolsDir | Out-Null
$CfSrc = Join-Path $Root "tools\cloudflared.exe"
if (Test-Path $CfSrc) {
    Copy-Item $CfSrc (Join-Path $ToolsDir "cloudflared.exe") -Force
}
if (Test-Path $DataBackup) {
    Copy-Item $DataBackup $OutData -Recurse -Force
    Remove-Item $DataBackup -Recurse -Force
}

Write-Host ""
Write-Host "==================================================" -ForegroundColor Green
Write-Host "  MyAppMG 独立桌面版打包完成！" -ForegroundColor Green
Write-Host "  可执行文件: $OutDir\MyAppMG.exe" -ForegroundColor Yellow
Write-Host "==================================================" -ForegroundColor Green
