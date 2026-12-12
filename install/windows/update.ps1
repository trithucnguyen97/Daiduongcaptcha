# Bo cap nhat phan vo Dai Duong CAPTCHA cho Windows - Task Scheduler chay moi 15 phut (cai bang install.ps1).
# 1. Tai install/shell.txt + shell.p1363 tu GitHub, kiem chu ky ECDSA P-256 bang khoa cong khai gan san ben duoi.
# 2. Danh sach khong doi -> thoat. Doi -> tai cac file khac SHA-256, kiem tung file, dat vao thu muc extension
#    (manifest.json sau cung), xoa file khong con trong danh sach.
# 3. Extension thay manifest.json doi phien ban thi tu nap lai (updater.mjs).
# Chay duoc tren Windows PowerShell 5.1 (.NET Framework 4.7+) va PowerShell 7. File chi dung ky tu ASCII.
# Bien moi truong de thu: DDC_ROOT (mac dinh %USERPROFILE%\DaiDuongCaptcha), DDC_BASE (mac dinh GitHub nhanh main).
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch {}

$Base = if ($env:DDC_BASE) { $env:DDC_BASE } else { 'https://raw.githubusercontent.com/trithucnguyen97/Daiduongcaptcha/main' }
$Root = if ($env:DDC_ROOT) { $env:DDC_ROOT } else { Join-Path $env:USERPROFILE 'DaiDuongCaptcha' }
$Ext = Join-Path $Root 'extension'
$Log = Join-Path $Root 'update.log'
# Khoa cong khai (JWK x, y) - giong pubkey.json va install/macos/update.sh
$PubX = '5UUgv-x1U2bmlV1nRdB1LgfAlK0-ioYqyxyvMRJTYTs'
$PubY = 'qmL9rOBGKQUftnLRViKmeoHck5NG4iNFgb7OO2zuiwg'

New-Item -ItemType Directory -Force -Path $Ext | Out-Null
function Write-Log([string]$Message) {
  $line = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + ' ' + $Message
  $old = @(); if (Test-Path $Log) { $old = @(Get-Content $Log -Tail 299) }
  Set-Content -Path $Log -Value ($old + $line) -Encoding UTF8
  Write-Host $Message
}
function Get-Local([string]$Rel) { Join-Path $Ext ($Rel -replace '/', [IO.Path]::DirectorySeparatorChar) }
function Get-Sha([string]$Path) { (Get-FileHash -Algorithm SHA256 -LiteralPath $Path).Hash.ToLowerInvariant() }
function Save-Remote([string]$Rel, [string]$Out) {
  $stamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Out) | Out-Null
  Invoke-WebRequest -UseBasicParsing -Uri "$Base/$($Rel)?t=$stamp" -OutFile $Out -TimeoutSec 600
}
function ConvertFrom-B64Url([string]$s) {
  $s = $s.Replace('-', '+').Replace('_', '/')
  switch ($s.Length % 4) { 2 { $s += '==' } 3 { $s += '=' } }
  [Convert]::FromBase64String($s)
}
function Test-Signature([byte[]]$Data, [byte[]]$Sig) {
  $point = New-Object System.Security.Cryptography.ECPoint
  $point.X = ConvertFrom-B64Url $PubX
  $point.Y = ConvertFrom-B64Url $PubY
  $params = New-Object System.Security.Cryptography.ECParameters
  $params.Curve = [System.Security.Cryptography.ECCurve+NamedCurves]::nistP256
  $params.Q = $point
  $ec = [System.Security.Cryptography.ECDsa]::Create($params)
  try { return $ec.VerifyData($Data, $Sig, [System.Security.Cryptography.HashAlgorithmName]::SHA256) } finally { $ec.Dispose() }
}

# Mot luot moi luc; khoa bo do qua 30 phut thi coi nhu hong.
$Lock = Join-Path $Root '.update.lock'
if (Test-Path $Lock) {
  if ((Get-Item $Lock).LastWriteTime -gt (Get-Date).AddMinutes(-30)) { exit 0 }
  Remove-Item -Recurse -Force $Lock
}
New-Item -ItemType Directory -Path $Lock | Out-Null
$Tmp = Join-Path ([IO.Path]::GetTempPath()) ('ddc-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $Tmp | Out-Null
function Invoke-Update {
  $listPath = Join-Path $Tmp 'shell.txt'; $sigPath = Join-Path $Tmp 'shell.p1363'
  try { Save-Remote 'install/shell.txt' $listPath; Save-Remote 'install/shell.p1363' $sigPath }
  catch { Write-Log ('Khong tai duoc danh sach phan vo (mang hoac GitHub): ' + $_.Exception.Message); return 1 }
  $listBytes = [IO.File]::ReadAllBytes($listPath)
  $sig = [Convert]::FromBase64String(([IO.File]::ReadAllText($sigPath)).Trim())
  $ok = $false
  try { $ok = Test-Signature $listBytes $sig }
  catch { Write-Log ('May chua kiem duoc chu ky (can .NET Framework 4.7 tro len): ' + $_.Exception.Message); return 1 }
  if (-not $ok) { Write-Log 'Sai chu ky danh sach phan vo - bo qua.'; return 1 }

  $old = Get-Local 'install/shell.txt'
  if ((Test-Path $old) -and ((Get-Sha $old) -eq (Get-Sha $listPath))) { return 0 }
  $lines = ([Text.Encoding]::UTF8.GetString($listBytes)) -split "`n" | Where-Object { $_ -ne '' }
  $version = $lines[0] -replace '^version ', ''
  $entries = @()
  foreach ($line in $lines | Select-Object -Skip 1) {
    $hash, $rel = $line.Split(' ', 2)
    if ($rel -notmatch '^[A-Za-z0-9._/-]+$' -or $rel.StartsWith('/') -or $rel.Contains('..')) { Write-Log "Duong dan khong hop le: $rel"; return 1 }
    $entries += [pscustomobject]@{ Hash = $hash; Rel = $rel }
  }

  # Tai file khac SHA-256 vao thu muc tam, kiem tung file truoc khi dung toi thu muc extension.
  $staged = @()
  foreach ($e in $entries) {
    $dest = Get-Local $e.Rel
    if ((Test-Path -LiteralPath $dest) -and ((Get-Sha $dest) -eq $e.Hash)) { continue }
    $out = Join-Path (Join-Path $Tmp 'new') ($e.Rel -replace '/', [IO.Path]::DirectorySeparatorChar)
    try { Save-Remote $e.Rel $out } catch { Write-Log "Khong tai duoc $($e.Rel). Thu lai luot sau."; return 1 }
    if ((Get-Sha $out) -ne $e.Hash) { Write-Log "SHA-256 cua $($e.Rel) khong khop - bo qua ban nay."; return 1 }
    $staged += [pscustomobject]@{ Rel = $e.Rel; From = $out; To = $dest }
  }

  # Dat file moi vao cho, manifest.json cuoi cung de extension chi nap lai khi da du file.
  foreach ($s in @($staged | Where-Object { $_.Rel -ne 'manifest.json' }) + @($staged | Where-Object { $_.Rel -eq 'manifest.json' })) {
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $s.To) | Out-Null
    Move-Item -LiteralPath $s.From -Destination $s.To -Force
  }
  # Xoa file thuoc danh sach cu ma danh sach moi khong con (khong dung file khac trong thu muc).
  if (Test-Path $old) {
    $keep = @{}; foreach ($e in $entries) { $keep[$e.Rel] = $true }
    foreach ($line in (Get-Content $old | Select-Object -Skip 1)) {
      $rel = ($line.Split(' ', 2))[1]
      if ($rel -and -not $keep.ContainsKey($rel) -and -not $rel.Contains('..')) {
        $p = Get-Local $rel; if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Force }
      }
    }
  }
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $old) | Out-Null
  Copy-Item -LiteralPath $listPath -Destination $old -Force
  Write-Log "Da cap nhat phan vo len v$version ($($staged.Count) file thay doi)."
  return 0
}

$code = 1
try { $code = Invoke-Update }
catch { Write-Log ('Loi cap nhat: ' + $_.Exception.Message) }
finally {
  Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue
  Remove-Item -Recurse -Force $Lock -ErrorAction SilentlyContinue
}
exit $code
