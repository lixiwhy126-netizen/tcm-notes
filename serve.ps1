$root = $PSScriptRoot
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add('http://127.0.0.1:8899/')
$listener.Start()
Write-Host "serving $root on http://127.0.0.1:8899/"
$mime = @{
  '.html'='text/html; charset=utf-8'; '.js'='application/javascript; charset=utf-8';
  '.css'='text/css; charset=utf-8'; '.json'='application/json; charset=utf-8';
  '.wasm'='application/wasm'; '.svg'='image/svg+xml'; '.png'='image/png';
  '.jpg'='image/jpeg'; '.jpeg'='image/jpeg'; '.ico'='image/x-icon'
}
function Write-Json($ctx, $status, $obj) {
  $json = $obj | ConvertTo-Json -Depth 8 -Compress
  $bytes = [Text.Encoding]::UTF8.GetBytes($json)
  $ctx.Response.StatusCode = $status
  $ctx.Response.ContentType = 'application/json; charset=utf-8'
  $ctx.Response.Headers.Add('Cache-Control','no-store')
  $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
  $ctx.Response.Close()
}
function Read-JsonBody($ctx) {
  if ($ctx.Request.ContentLength64 -gt 16000000) { throw 'Request body is too large' }
  $reader = New-Object IO.StreamReader($ctx.Request.InputStream, $ctx.Request.ContentEncoding)
  $text = $reader.ReadToEnd()
  $reader.Close()
  return $text
}
function Test-RemoteUrl($url, $allowLoopback) {
  $uri = $null
  if (-not [Uri]::TryCreate($url, [UriKind]::Absolute, [ref]$uri)) { return $false }
  if ($uri.Scheme -eq 'https') { return $true }
  return $allowLoopback -and $uri.Scheme -eq 'http' -and $uri.IsLoopback
}
function Invoke-WebDAV($data) {
  $url = [string]$data.url
  if (-not (Test-RemoteUrl $url $true)) { throw 'WebDAV requires HTTPS (loopback HTTP is allowed for local testing)' }
  $action = [string]$data.action
  $method = 'GET'
  if ($action -eq 'upload') { $method = 'PUT' }
  $req = [System.Net.HttpWebRequest]::Create($url)
  $req.Method = $method
  $req.Timeout = 45000
  $req.ReadWriteTimeout = 45000
  $req.UserAgent = 'TCM-Case-Recorder/1.0'
  if ($data.username) {
    $token = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(([string]$data.username + ':' + [string]$data.password)))
    $req.Headers.Add('Authorization', 'Basic ' + $token)
  }
  if ($method -eq 'PUT') {
    $body = [Text.Encoding]::UTF8.GetBytes([string]$data.payload)
    if ($data.payloadBase64) { $body = [Convert]::FromBase64String([string]$data.payloadBase64) }
    $req.ContentType = 'application/json; charset=utf-8'
    $req.ContentLength = $body.Length
    $stream = $req.GetRequestStream()
    $stream.Write($body, 0, $body.Length)
    $stream.Close()
  }
  try {
    $res = $req.GetResponse()
    $status = [int]$res.StatusCode
    $result = ''
    if ($method -eq 'GET') {
      $reader = New-Object IO.StreamReader($res.GetResponseStream(), [Text.Encoding]::UTF8)
      $result = $reader.ReadToEnd()
      $reader.Close()
    }
    $etag = $res.Headers['ETag']
    $modified = $res.Headers['Last-Modified']
    $res.Close()
    return @{ status=$status; body=$result; etag=$etag; lastModified=$modified }
  } catch [System.Net.WebException] {
    $res = $_.Exception.Response
    if ($res) {
      $status = [int]$res.StatusCode
      $errorBody = ''
      try {
        $reader = New-Object IO.StreamReader($res.GetResponseStream(), [Text.Encoding]::UTF8)
        $errorBody = $reader.ReadToEnd()
        $reader.Close()
      } catch {}
      $res.Close()
      return @{ status=$status; body=$errorBody; httpError=$_.Exception.Message }
    }
    throw
  }
}
while ($listener.IsListening) {
  try {
    $ctx = $listener.GetContext()
    $path = $ctx.Request.Url.LocalPath
    if ($path -eq '/api/local-backup' -and $ctx.Request.HttpMethod -eq 'POST') {
      try {
        $data = (Read-JsonBody $ctx) | ConvertFrom-Json
        $bytes = [Convert]::FromBase64String([string]$data.payloadBase64)
        $backupDir = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'TCM-Backups'
        if ($env:TCM_BACKUP_DIR) { $backupDir = $env:TCM_BACKUP_DIR }
        if (-not (Test-Path -LiteralPath $backupDir)) { New-Item -ItemType Directory -Path $backupDir | Out-Null }
        $latest = Join-Path $backupDir 'latest.json'
        $daily = Join-Path $backupDir ('backup-' + (Get-Date -Format 'yyyy-MM-dd') + '.json')
        [IO.File]::WriteAllBytes($latest, $bytes)
        [IO.File]::WriteAllBytes($daily, $bytes)
        Write-Json $ctx 200 @{ path=$latest }
      } catch {
        Write-Json $ctx 400 @{ error=$_.Exception.Message }
      }
      continue
    }
    if ($path -eq '/api/webdav' -and $ctx.Request.HttpMethod -eq 'POST') {
      try {
        $data = (Read-JsonBody $ctx) | ConvertFrom-Json
        $result = Invoke-WebDAV $data
        Write-Json $ctx 200 $result
      } catch {
        Write-Json $ctx 400 @{ error=$_.Exception.Message }
      }
      continue
    }
    $relative = $path.TrimStart('/')
    if ($relative -eq '') { $relative = 'index.html' }
    $file = [IO.Path]::GetFullPath((Join-Path $root ([Uri]::UnescapeDataString($relative))))
    $rootPath = [IO.Path]::GetFullPath($root)
    if ($file.StartsWith($rootPath, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $file -PathType Leaf)) {
      $bytes = [IO.File]::ReadAllBytes($file)
      $ext = [IO.Path]::GetExtension($file)
      $ct = $mime[$ext]
      if (-not $ct) { $ct = 'application/octet-stream' }
      $ctx.Response.ContentType = $ct
      $ctx.Response.Headers.Add('Cache-Control','no-store')
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
      $ctx.Response.Close()
    } else {
      Write-Json $ctx 404 @{ error='Not found' }
    }
  } catch {
    try { Write-Json $ctx 500 @{ error=$_.Exception.Message } } catch {}
  }
}
