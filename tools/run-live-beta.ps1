# Run from the Kano repo root. Prompts only; never stores credentials in files.
$ErrorActionPreference = 'Stop'
if (-not (Test-Path '.\package.json')) { throw 'Run from the Kano repository root.' }
if ((Read-Host 'Five NEW empty disposable accounts only. Writes harmless test notes. Type YES to continue') -cne 'YES') { return }
$values = @{}
$previous = @{}
try {
    $values['KANO_ALLOW_LIVE_TEST'] = 'YES'
    $values['KANO_PROJECT_URL'] = Read-Host 'Supabase project URL (https://...supabase.co)'
    $values['KANO_PUBLIC_KEY'] = Read-Host 'Supabase publishable key or anon key (NOT service_role)'
    foreach ($letter in @('A','B','C','D','E')) {
        $values["KANO_TEST_EMAIL_$letter"] = Read-Host "Disposable email $letter"
        $secure = Read-Host "Disposable password $letter" -AsSecureString
        $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
        try { $values["KANO_TEST_PASSWORD_$letter"] = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
        finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr); $secure.Dispose() }
    }
    foreach ($key in $values.Keys) {
        $previous[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
        [Environment]::SetEnvironmentVariable($key, $values[$key], 'Process')
    }
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Build failed. No test writes attempted.' }
    & npm.cmd run test:live-beta
    if ($LASTEXITCODE -ne 0) { throw 'Live beta checks failed. Keep public registration disabled.' }
} finally {
    foreach ($key in $previous.Keys) { [Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process') }
    $values.Clear()
    $previous.Clear()
}
