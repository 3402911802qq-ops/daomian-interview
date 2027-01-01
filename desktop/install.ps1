[CmdletBinding()]
param(
  [switch]$NoLaunch
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root 'release\Daomian-win32-x64'
$sourceExe = Join-Path $source 'Daomian.exe'
if (-not (Test-Path -LiteralPath $sourceExe)) {
  throw '未找到打包后的桌面应用。请先在项目目录运行：pnpm build，然后运行 pnpm desktop:build。'
}

$installDir = Join-Path $env:LOCALAPPDATA 'Programs\Daomian'
$exe = Join-Path $installDir 'Daomian.exe'
$shortcutName = '到面 - O2O 面试模拟器.lnk'
$desktop = [Environment]::GetFolderPath('Desktop')
$programs = [Environment]::GetFolderPath('Programs')
$shortcutPaths = @(
  (Join-Path $desktop $shortcutName),
  (Join-Path $programs $shortcutName)
)

# 关闭正在从安装目录运行的旧版本，避免文件被占用。
Get-CimInstance Win32_Process -Filter "Name='Daomian.exe'" -ErrorAction SilentlyContinue | ForEach-Object {
  $processPath = $_.ExecutablePath
  if ($processPath -and $processPath.StartsWith($installDir, [System.StringComparison]::OrdinalIgnoreCase)) {
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
  }
}
Start-Sleep -Milliseconds 700

New-Item -ItemType Directory -Path (Split-Path -Parent $installDir) -Force | Out-Null
if (Test-Path -LiteralPath $installDir) {
  Remove-Item -LiteralPath $installDir -Recurse -Force
}
Copy-Item -LiteralPath $source -Destination $installDir -Recurse -Force
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'uninstall.ps1') -Destination (Join-Path $installDir 'uninstall.ps1') -Force

$shell = New-Object -ComObject WScript.Shell
foreach ($shortcutPath in $shortcutPaths) {
  $shortcut = $shell.CreateShortcut($shortcutPath)
  $shortcut.TargetPath = $exe
  $shortcut.WorkingDirectory = $installDir
  $shortcut.IconLocation = "$exe,0"
  $shortcut.Description = '到面 · O2O 面试模拟器'
  $shortcut.Save()
}

# 注册到 Windows“设置 → 应用”，支持标准卸载。
$regPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Daomian'
New-Item -Path $regPath -Force | Out-Null
$sizeKb = [int]((Get-ChildItem -LiteralPath $installDir -Recurse -File | Measure-Object -Property Length -Sum).Sum / 1KB)
$uninstallScript = Join-Path $installDir 'uninstall.ps1'
$uninstallCommand = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "' + $uninstallScript + '"'
Set-ItemProperty -Path $regPath -Name DisplayName -Value '到面 · O2O 面试模拟器'
Set-ItemProperty -Path $regPath -Name DisplayVersion -Value '1.0.0'
Set-ItemProperty -Path $regPath -Name Publisher -Value 'Daomian contributors'
Set-ItemProperty -Path $regPath -Name InstallLocation -Value $installDir
Set-ItemProperty -Path $regPath -Name DisplayIcon -Value "$exe,0"
Set-ItemProperty -Path $regPath -Name UninstallString -Value $uninstallCommand
Set-ItemProperty -Path $regPath -Name InstallDate -Value (Get-Date -Format 'yyyyMMdd')
Set-ItemProperty -Path $regPath -Name EstimatedSize -Value $sizeKb -Type DWord
Set-ItemProperty -Path $regPath -Name NoModify -Value 1 -Type DWord
Set-ItemProperty -Path $regPath -Name NoRepair -Value 1 -Type DWord

if (-not $NoLaunch) {
  # 开发环境可能继承 ELECTRON_RUN_AS_NODE；普通桌面启动时不存在该变量。
  Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
  Start-Process -FilePath $exe -WorkingDirectory $installDir
}

Write-Output "到面已安装到：$installDir"
Write-Output "桌面快捷方式：$($shortcutPaths[0])"
Write-Output "开始菜单：$($shortcutPaths[1])"
