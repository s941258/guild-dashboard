<# : TianBeng installer (batch wrapper, PowerShell below)
@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-Expression ([System.IO.File]::ReadAllText('%~f0', [System.Text.Encoding]::UTF8))"
echo.
pause
exit /b
#>

# ===== 天崩助手一鍵安裝／更新 =====
# 1. 找永恆版的 AddOns 資料夾（第一次找不到會請你選，之後記住）
# 2. 讓你選正式版或測試版（測試版會先顯示警語），從公會網站下載
# 3. 刪掉舊的 TianBeng 資料夾，換成新的（你的設定存在 WTF 資料夾，不會被刪）
# 4. 也可以安裝公會其他自製插件（version.json 的 extras，例如爆你個頭）

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

$Site = 'https://guild-dashboard-pearl.vercel.app'
$CfgDir = Join-Path $env:APPDATA 'TianBeng'
$CfgFile = Join-Path $CfgDir 'addons-path.txt'

function Say($text, $color) {
  if ($color) { Write-Host $text -ForegroundColor $color } else { Write-Host $text }
}

# 把使用者選的資料夾整理成 ...\Interface\AddOns
function Get-AddOnsPath($p) {
  if (-not $p) { return $null }
  $p = $p.TrimEnd('\')
  if ((Split-Path $p -Leaf) -ieq 'AddOns') { return $p }
  if ((Split-Path $p -Leaf) -ieq 'Interface') { return (Join-Path $p 'AddOns') }
  return (Join-Path $p 'Interface\AddOns')
}

# 遊戲根目錄候選（例如 C:\Program Files (x86)\World of Warcraft）
function Get-WowRoots {
  $roots = New-Object System.Collections.Generic.List[string]
  $keys = @('HKLM:\SOFTWARE\WOW6432Node\Blizzard Entertainment', 'HKLM:\SOFTWARE\Blizzard Entertainment')
  foreach ($k in $keys) {
    if (Test-Path $k) {
      Get-ChildItem $k -ErrorAction SilentlyContinue | ForEach-Object {
        $ip = (Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue).InstallPath
        if ($ip -and (Test-Path $ip)) {
          $ip = $ip.TrimEnd('\')
          # InstallPath 常常指到 _retail_ 這種子資料夾，往上一層才是根目錄
          if ((Split-Path $ip -Leaf) -match '^_.+_$') { $ip = Split-Path $ip -Parent }
          $roots.Add($ip)
        }
      }
    }
  }
  $drives = Get-PSDrive -PSProvider FileSystem -ErrorAction SilentlyContinue | ForEach-Object { $_.Root }
  foreach ($d in $drives) {
    foreach ($sub in @('World of Warcraft', 'Program Files (x86)\World of Warcraft', 'Program Files\World of Warcraft', 'Games\World of Warcraft', 'Game\World of Warcraft', 'Blizzard\World of Warcraft', 'Battle.net\World of Warcraft')) {
      $p = Join-Path $d $sub
      if (Test-Path $p) { $roots.Add($p) }
    }
  }
  return $roots | Select-Object -Unique
}

# 根目錄底下的版本資料夾（_retail_、_classic_ 等，永恆版通常名字裡有 forever）
function Get-Flavors($roots) {
  $list = @()
  foreach ($r in $roots) {
    Get-ChildItem $r -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^_.+_$' } | ForEach-Object { $list += $_.FullName }
  }
  return $list | Select-Object -Unique
}

function Pick-Folder {
  Say '請在跳出的視窗選擇「永恆版」的遊戲資料夾（裡面有 Interface 資料夾的那一層）。' Yellow
  try {
    Add-Type -AssemblyName System.Windows.Forms
    $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
    $dlg.Description = '選擇魔獸世界：永恆的遊戲資料夾（例如 World of Warcraft\_forever_）'
    if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { return $dlg.SelectedPath }
  } catch {}
  $typed = Read-Host '或直接貼上資料夾路徑後按 Enter'
  return $typed.Trim('"')
}

Say ''
Say '==== 天崩助手 一鍵安裝／更新 ====' Cyan
Say ''

function Find-AddOns {
  # ---------- 1. 找 AddOns 資料夾 ----------
  $addons = $null
  if (Test-Path $CfgFile) {
    $saved = (Get-Content $CfgFile -Raw -Encoding UTF8).Trim()
    if ($saved -and (Test-Path (Split-Path $saved -Parent))) { $addons = $saved }
  }

  if (-not $addons) {
    $flavors = @(Get-Flavors (Get-WowRoots))
    # 已經裝過天崩助手的，最準
    $hasTB = @($flavors | Where-Object { Test-Path (Join-Path $_ 'Interface\AddOns\TianBeng') })
    $forever = @($flavors | Where-Object { (Split-Path $_ -Leaf) -match 'forever' })
    if ($hasTB.Count -eq 1) { $addons = Get-AddOnsPath $hasTB[0] }
    elseif ($forever.Count -eq 1) { $addons = Get-AddOnsPath $forever[0] }
    elseif ($flavors.Count -gt 0) {
      Say '找到這些遊戲版本資料夾，請選永恆版：' Yellow
      for ($i = 0; $i -lt $flavors.Count; $i++) { Say ("  {0}. {1}" -f ($i + 1), $flavors[$i]) }
      Say '  0. 都不是，我自己選'
      $n = Read-Host '輸入數字後按 Enter'
      if ($n -match '^\d+$' -and [int]$n -ge 1 -and [int]$n -le $flavors.Count) { $addons = Get-AddOnsPath $flavors[[int]$n - 1] }
    }
    if (-not $addons) { $addons = Get-AddOnsPath (Pick-Folder) }
  }

  if (-not $addons -or -not (Test-Path (Split-Path $addons -Parent))) {
    Say '找不到遊戲資料夾，安裝取消。' Red
    return $null
  }
  if (-not (Test-Path $addons)) { New-Item -ItemType Directory -Path $addons -Force | Out-Null }
  Say ("插件資料夾：{0}" -f $addons)
  return $addons

}

function Install-TianBeng($addons, $info, $preset) {

  # ---------- 2. 選擇版本 ----------
  $dest = Join-Path $addons 'TianBeng'
  $old = $null
  $oldToc = Join-Path $dest 'TianBeng_Forever.toc'
  if (Test-Path $oldToc) {
    $line = Select-String -Path $oldToc -Pattern '^## Version:\s*(.+)$' -Encoding UTF8 | Select-Object -First 1
    if ($line) { $old = $line.Matches[0].Groups[1].Value.Trim() }
  }

  $choices = @(@{ kind = '正式版'; version = [string]$info.version; file = [string]$info.file; notes = '' })
  if ($info.test -and $info.test.file) {
    $choices += @{ kind = '測試版'; version = [string]$info.test.version; file = [string]$info.test.file; notes = [string]$info.test.notes }
  }

  if ($preset) { $n = [string]$preset } else {
  Say ''
  if ($old) {
    $tag = ''
    if ($old -match 'test') { $tag = '（測試版）' }
    Say ("目前安裝：{0}{1}" -f $old, $tag)
  } else { Say '目前安裝：還沒安裝' }
  Say ("  1. 正式版 {0}（建議）" -f $choices[0].version) Green
  if ($choices.Count -gt 1) {
    Say ("  2. 測試版 {0}  ⚠ 還在測試中" -f $choices[1].version) Yellow
    if ($choices[1].notes) { Say ("       新功能：{0}" -f $choices[1].notes) }
  }
  Say '  0. 取消'
  $n = Read-Host '輸入數字後按 Enter'
  }
  if ($n -notmatch '^\d+$' -or [int]$n -lt 1 -or [int]$n -gt $choices.Count) { Say '已取消，沒有變更。'; return }
  $pick = $choices[[int]$n - 1]

  if ($pick.kind -eq '測試版') {
    Say ''
    Say '⚠ 注意：測試版還在測試中' Red
    Say '  ・可能有錯誤、畫面異常，或功能還沒完成' Red
    Say '  ・新功能只有同樣裝測試版的人看得到' Red
    Say '  ・遇到問題請截圖給會長；想換回正式版，再執行一次選 1 就好' Red
    $ok = Read-Host '確定要安裝測試版嗎？輸入 Y 後按 Enter'
    if ($ok -notmatch '^[Yy]') { Say '已取消，沒有變更。'; return }
  }
  if ($old -and $old -eq $pick.version) {
    $again = Read-Host ("你已經裝了 {0}，要重新安裝嗎？輸入 Y 後按 Enter" -f $old)
    if ($again -notmatch '^[Yy]') { Say '沒有變更。'; return }
  }

  # ---------- 3. 下載並換成新版 ----------
  $file = $pick.file
  if ($file -notmatch '^(test/)?TianBeng-[\w\.]+\.zip$') { throw "版本資料不正確：$file" }
  $tmp = Join-Path $env:TEMP ('TianBeng-install-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp -Force | Out-Null
  $zip = Join-Path $tmp 'TianBeng.zip'
  Say ("正在下載{0} {1} ..." -f $pick.kind, $pick.version)
  Invoke-WebRequest -Uri "$Site/downloads/$file" -OutFile $zip -UseBasicParsing
  Expand-Archive -Path $zip -DestinationPath (Join-Path $tmp 'x') -Force
  $src = Join-Path $tmp 'x\TianBeng'
  if (-not (Test-Path (Join-Path $src 'TianBeng_Forever.toc'))) { throw '下載的檔案不完整，請稍後再試。' }

  if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
  Copy-Item $src $dest -Recurse -Force
  Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue

  if (-not (Test-Path $CfgDir)) { New-Item -ItemType Directory -Path $CfgDir -Force | Out-Null }
  Set-Content -Path $CfgFile -Value $addons -Encoding UTF8

  Say ''
  if ($old) { Say ("完成！天崩助手 {0} → {1}（{2}）" -f $old, $pick.version, $pick.kind) Green }
  else { Say ("完成！已安裝天崩助手 {0}（{1}）" -f $pick.version, $pick.kind) Green }
  if (Get-Process -Name 'Wow*' -ErrorAction SilentlyContinue) {
    Say '遊戲正在執行中：請完全關閉遊戲再重新開啟，新版才會生效。' Yellow
  }
  Say '之後要更新，再執行一次這個檔案就好。'
}


# 讀插件資料夾裡 .toc 的版本號
function Get-TocVersion($dir, $names) {
  foreach ($nm in $names) {
    $toc = Join-Path $dir $nm
    if (Test-Path $toc) {
      $line = Select-String -Path $toc -Pattern '^## Version:\s*(.+)$' -Encoding UTF8 | Select-Object -First 1
      if ($line) { return $line.Matches[0].Groups[1].Value.Trim() }
    }
  }
  return $null
}

# ---------- 其他公會自製插件（version.json 的 extras）----------
function Install-Extra($addons, $x) {
  $folder = [string]$x.folder
  if ($folder -notmatch '^[A-Za-z0-9]+$') { throw "版本資料不正確：$folder" }
  $dest = Join-Path $addons $folder
  $old = Get-TocVersion $dest @(($folder + '_Forever.toc'), ($folder + '.toc'))

  Say ''
  Say ("==== {0}（{1}）====" -f $x.name, $folder) Cyan
  if ($x.desc) { Say ([string]$x.desc) }
  if ($old) { Say ("目前安裝：{0}" -f $old) } else { Say '目前安裝：還沒安裝' }
  $tag = ''
  if ($x.test) { $tag = '  ⚠ 還在測試中' }
  Say ("  1. 安裝／更新到 {0}{1}" -f $x.version, $tag) Yellow
  if ($x.notes) { Say ("       內容：{0}" -f $x.notes) }
  if ($old) { Say '  2. 移除這個插件' }
  Say '  0. 取消'
  $n = Read-Host '輸入數字後按 Enter'

  if ($n -eq '2' -and $old) {
    $ok = Read-Host ("確定要移除 {0} 嗎？輸入 Y 後按 Enter" -f $x.name)
    if ($ok -notmatch '^[Yy]') { Say '已取消，沒有變更。'; return }
    Remove-Item $dest -Recurse -Force
    Say ("已移除 {0}。" -f $x.name) Green
    return
  }
  if ($n -ne '1') { Say '已取消，沒有變更。'; return }

  if ($x.test) {
    Say ''
    Say ("⚠ 注意：{0} 還在測試中" -f $x.name) Red
    Say '  ・可能有錯誤、畫面異常，或功能還沒完成' Red
    Say '  ・遇到問題請截圖給會長；不想用了，再執行一次選「移除」就好' Red
    $ok = Read-Host '確定要安裝嗎？輸入 Y 後按 Enter'
    if ($ok -notmatch '^[Yy]') { Say '已取消，沒有變更。'; return }
  }
  if ($old -and $old -eq [string]$x.version) {
    $again = Read-Host ("你已經裝了 {0}，要重新安裝嗎？輸入 Y 後按 Enter" -f $old)
    if ($again -notmatch '^[Yy]') { Say '沒有變更。'; return }
  }

  $file = [string]$x.file
  if ($file -notmatch ('^(test/)?' + $folder + '-[\w\.]+\.zip$')) { throw "版本資料不正確：$file" }
  $tmp = Join-Path $env:TEMP ($folder + '-install-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp -Force | Out-Null
  $zip = Join-Path $tmp 'addon.zip'
  Say ("正在下載 {0} {1} ..." -f $x.name, $x.version)
  Invoke-WebRequest -Uri "$Site/downloads/$file" -OutFile $zip -UseBasicParsing
  Expand-Archive -Path $zip -DestinationPath (Join-Path $tmp 'x') -Force
  $src = Join-Path $tmp ('x\' + $folder)
  if (-not (Test-Path (Join-Path $src ($folder + '.toc')))) { throw '下載的檔案不完整，請稍後再試。' }

  if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
  Copy-Item $src $dest -Recurse -Force
  Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue

  Say ''
  if ($old) { Say ("完成！{0} {1} → {2}" -f $x.name, $old, $x.version) Green }
  else { Say ("完成！已安裝 {0} {1}" -f $x.name, $x.version) Green }
  if (Get-Process -Name 'Wow*' -ErrorAction SilentlyContinue) {
    Say '遊戲正在執行中：請完全關閉遊戲再重新開啟，才會生效。' Yellow
  }
}

# ---------- 主選單 ----------
function Main {
  $addons = Find-AddOns
  if (-not $addons) { return }
  Say '正在查詢最新版本...'
  $info = Invoke-RestMethod -Uri "$Site/downloads/version.json" -UseBasicParsing
  $extras = @()
  if ($info.extras) { $extras = @($info.extras) }

  # 沒有其他插件時，照舊直接進天崩助手
  if ($extras.Count -eq 0) { Install-TianBeng $addons $info 0; return }

  while ($true) {
    Say ''
    Say '要安裝或更新哪一個插件？' Cyan
    $tbOld = Get-TocVersion (Join-Path $addons 'TianBeng') @('TianBeng_Forever.toc')
    if ($tbOld) { Say ("  （天崩助手目前安裝：{0}）" -f $tbOld) } else { Say '  （天崩助手還沒安裝）' }
    $items = @(@{ type = 'tb'; preset = 1 })
    Say ("  1. 天崩助手 正式版 {0}（建議）" -f $info.version) Green
    if ($info.test -and $info.test.file) {
      $items += @{ type = 'tb'; preset = 2 }
      Say ("  2. 天崩助手 測試版 {0}  ⚠ 測試中" -f $info.test.version) Yellow
      if ($info.test.notes) { Say ("       新功能：{0}" -f $info.test.notes) }
    }
    foreach ($x in $extras) {
      $f = [string]$x.folder
      $xo = $null
      if ($f -match '^[A-Za-z0-9]+$') { $xo = Get-TocVersion (Join-Path $addons $f) @(($f + '_Forever.toc'), ($f + '.toc')) }
      $now = '還沒安裝'
      if ($xo) { $now = '目前 ' + $xo }
      $tag = ''
      if ($x.test) { $tag = '  ⚠ 測試中' }
      $items += @{ type = 'extra'; x = $x }
      Say ("  {0}. {1} {2}（{3}）{4}" -f $items.Count, $x.name, $x.version, $now, $tag) Yellow
    }
    Say '  0. 結束'
    $n = Read-Host '輸入數字後按 Enter'
    if ($n -notmatch '^\d+$' -or [int]$n -eq 0) { break }
    $k = [int]$n
    try {
      if ($k -ge 1 -and $k -le $items.Count) {
        $it = $items[$k - 1]
        if ($it.type -eq 'tb') { Install-TianBeng $addons $info $it.preset }
        else { Install-Extra $addons $it.x }
      } else { Say '沒有這個選項。' }
    } catch {
      Say ''
      Say ('安裝失敗：' + $_.Exception.Message) Red
      Say '請截圖這個視窗給會長。' Yellow
    }
  }
  if (-not (Test-Path $CfgDir)) { New-Item -ItemType Directory -Path $CfgDir -Force | Out-Null }
  Set-Content -Path $CfgFile -Value $addons -Encoding UTF8
  Say '之後要更新，再執行一次這個檔案就好。'
}

try {
  Main
} catch {
  Say ''
  Say ('安裝失敗：' + $_.Exception.Message) Red
  Say '請截圖這個視窗給會長。' Yellow
}
