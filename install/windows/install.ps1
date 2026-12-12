# Cai Dai Duong CAPTCHA tren Windows (chay 1 lan trong PowerShell, khong can quyen quan tri):
#   irm https://raw.githubusercontent.com/trithucnguyen97/Daiduongcaptcha/main/install/windows/install.ps1 | iex
# - Kiem tra PowerShell/.NET (Windows 10/11 co san PowerShell 5.1; can .NET Framework 4.7+ de kiem chu ky)
# - Tai extension ve %USERPROFILE%\DaiDuongCaptcha\extension (kiem chu ky + SHA-256 qua update.ps1)
# - Tao lich Task Scheduler chay update.ps1 an moi 15 phut: phan vo tu cap nhat, extension tu nap lai
# Go:  $env:DDC_UNINSTALL=1; irm .../install/windows/install.ps1 | iex
# File chi dung ky tu ASCII de chay dung tren moi bang ma Windows.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch {}
$Base = if ($env:DDC_BASE) { $env:DDC_BASE } else { 'https://raw.githubusercontent.com/trithucnguyen97/Daiduongcaptcha/main' }
$Root = if ($env:DDC_ROOT) { $env:DDC_ROOT } else { Join-Path $env:USERPROFILE 'DaiDuongCaptcha' }
$Ext = Join-Path $Root 'extension'
$TaskName = 'DaiDuongCaptcha Update'

if ($env:DDC_UNINSTALL -eq '1') {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
  Remove-Item -Recurse -Force $Root -ErrorAction SilentlyContinue
  Remove-Item Env:\DDC_UNINSTALL -ErrorAction SilentlyContinue
  Write-Host "Da go bo cap nhat va xoa $Root."
  Write-Host 'Con mot buoc: vao chrome://extensions va bam Xoa tren the Dai Duong CAPTCHA.'
  return
}

# PowerShell 5.1 (co san tu Windows 10) hoac PowerShell 7. .NET Framework 4.7+ de kiem chu ky ECDSA.
if ($PSVersionTable.PSVersion.Major -lt 5) {
  Write-Host 'PowerShell qua cu (can 5.1). Hay cap nhat Windows (Windows 10/11 da co san PowerShell 5.1).' -ForegroundColor Red
  return
}
if ($PSVersionTable.PSEdition -ne 'Core') {
  $release = 0
  try { $release = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full' -Name Release).Release } catch {}
  if ($release -lt 460798) {
    Write-Host 'May thieu .NET Framework 4.7 tro len. Dang mo trang tai .NET Framework 4.8 cua Microsoft:' -ForegroundColor Yellow
    Write-Host 'cai xong, khoi dong lai may roi chay lai lenh cai nay.'
    Start-Process 'https://dotnet.microsoft.com/download/dotnet-framework/net48'
    return
  }
}

Write-Host "Dang tai Dai Duong CAPTCHA (khoang 80 MB) ve $Ext ..."
New-Item -ItemType Directory -Force -Path $Root | Out-Null
$boot = Join-Path ([IO.Path]::GetTempPath()) ('ddc-boot-' + [Guid]::NewGuid().ToString('N') + '.ps1')
Invoke-WebRequest -UseBasicParsing -Uri "$Base/install/windows/update.ps1?t=$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())" -OutFile $boot
$env:DDC_ROOT = $Root; $env:DDC_BASE = $Base
$hostExe = (Get-Process -Id $PID).Path
& $hostExe -NoProfile -ExecutionPolicy Bypass -File $boot
Remove-Item $boot -Force -ErrorAction SilentlyContinue
if (-not (Test-Path (Join-Path $Ext 'manifest.json'))) {
  Write-Host "Tai chua xong. Xem $Root\update.log roi chay lai lenh cai." -ForegroundColor Red
  return
}

if ($env:DDC_NO_TASK -ne '1') {
  $vbs = Join-Path $Ext 'install\windows\run-hidden.vbs'
  $action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "//B //Nologo `"$vbs`""
  $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 15) -RepetitionDuration (New-TimeSpan -Days 3650)
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
  Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Description 'Tu cap nhat extension Dai Duong CAPTCHA tu GitHub (da ky).' -Force | Out-Null
  Write-Host 'Da dat lich tu cap nhat moi 15 phut.'
}

if ($env:DDC_NO_OPEN -ne '1') {
  try { Set-Clipboard -Value $Ext } catch {}
  try { Start-Process explorer.exe $Ext } catch {}
  try { Start-Process chrome 'chrome://extensions' } catch {}
}
Write-Host ''
Write-Host 'Da tai xong. Lam tiep trong Chrome (chi mot lan):' -ForegroundColor Green
Write-Host '  1. O trang chrome://extensions, bat "Che do danh cho nha phat trien" (goc tren ben phai).'
Write-Host '  2. Bam "Tai tien ich da giai nen", dan (Ctrl+V) duong dan nay vao o thu muc roi bam "Chon thu muc":'
Write-Host "     $Ext"
Write-Host '  3. Bam "Chi tiet" tren the Dai Duong CAPTCHA, bat "Cho phep tap lenh nguoi dung".'
Write-Host 'Duong dan da duoc chep san. Tu gio extension tu cap nhat, khong can lam gi them.'
