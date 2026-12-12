param(
    [string[]]$Skill,
    [switch]$All,
    [string]$Destination = (Join-Path -Path $env:USERPROFILE -ChildPath '.codex\skills'),
    [switch]$WhatIf
)

$ErrorActionPreference = 'Stop'

$KnownSkills = @('jianzhuxuezhang-image')
if (-not $All -and (-not $Skill -or $Skill.Count -eq 0)) {
    throw 'Specify -All, or one or more skill names with -Skill.'
}

$requested = if ($All) { $KnownSkills } else { $Skill }
$invalid = @($requested | Where-Object { $_ -notin $KnownSkills })
if ($invalid.Count -gt 0) {
    throw "Unknown skill(s): $($invalid -join ', ')."
}

function Get-SkillSnapshot {
    param([string]$Path)

    $sourcePrefix = [IO.Path]::GetFullPath($Path).TrimEnd('\') + '\'
    Get-ChildItem -LiteralPath $Path -Recurse -File -Force | Sort-Object FullName | ForEach-Object {
        $fullPath = [IO.Path]::GetFullPath($_.FullName)
        $relative = $fullPath.Substring($sourcePrefix.Length).Replace('\', '/')
        $hash = Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256
        [pscustomobject]@{
            RelativePath = $relative
            Length = $_.Length
            Sha256 = $hash.Hash
        }
    }
}

function Test-SnapshotEqual {
    param($SourceSnapshot, $TargetSnapshot)

    if ($SourceSnapshot.Count -ne $TargetSnapshot.Count) { return $false }
    for ($i = 0; $i -lt $SourceSnapshot.Count; $i++) {
        if (
            $SourceSnapshot[$i].RelativePath -ne $TargetSnapshot[$i].RelativePath -or
            $SourceSnapshot[$i].Length -ne $TargetSnapshot[$i].Length -or
            $SourceSnapshot[$i].Sha256 -ne $TargetSnapshot[$i].Sha256
        ) {
            return $false
        }
    }
    return $true
}


$Destination = [IO.Path]::GetFullPath($Destination)
if ((Test-Path -LiteralPath $Destination) -and !(Test-Path -LiteralPath $Destination -PathType Container)) {throw 'Destination must be a directory'}
if ($requested -contains 'wps-local-sync' -or $requested -contains 'wps-report-workflow'){
    Write-Warning '使用 PowerShell 7。先核 WPS_LOCAL_AI_HOME，缺后端时见解压包 skills/wps-report-workflow/references/wps-runtime.md。'
}
$plan = @(foreach ($name in ($requested | Sort-Object -Unique)) {
    $src=Join-Path (Join-Path $PSScriptRoot 'skills') $name
    $dest=Join-Path $Destination $name
    $action='would-install'
    $extras=@()
    if (!(Test-Path -LiteralPath (Join-Path $src 'SKILL.md') -PathType Leaf)){
        $action='source-invalid'
    } elseif (Test-Path -LiteralPath $dest){
        $action='conflict'
        if ((Test-Path -LiteralPath $dest -PathType Container) -and !((Get-Item -LiteralPath $dest -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)){
            $ref=@(Get-SkillSnapshot $src)
            $existing=@(Get-SkillSnapshot $dest)
            if (Test-SnapshotEqual $ref $existing){$action='already-current'}
            else {
                $known=@{}
                foreach($obj in $ref){$known[$obj.RelativePath]=$true}
                $extras=@($existing | Where-Object {!$known.ContainsKey($_.RelativePath)})
            }
        }
    }
    [pscustomobject]@{Skill=$name;Action=$action;Target=$dest;ExtraFiles=$extras.Count;Source=$src}
})
$plan | Select-Object Skill,Action,Target,ExtraFiles
if (@($plan | Where-Object {$_.Action -in 'conflict','source-invalid'}).Count) {
    throw 'Preflight conflict. No skills were installed. Preserve local files and select a clean destination.'
}
if ($WhatIf) {return}
if (!(Test-Path -LiteralPath $Destination)){New-Item -Path $Destination -ItemType Directory -ErrorAction Stop | Out-Null}
foreach ($item in $plan){
    if ($item.Action -eq 'already-current'){continue}
    if (Test-Path -LiteralPath $item.Target){throw 'Target changed during installation.'}
    $staging=Join-Path $Destination ('.stage-'+[guid]::NewGuid().ToString('N'))
    Copy-Item -LiteralPath $item.Source -Destination $staging -Recurse -Force
    if (!(Test-SnapshotEqual @(Get-SkillSnapshot $item.Source) @(Get-SkillSnapshot $staging))){throw "Copy mismatch in $staging"}
    [IO.Directory]::Move($staging,$item.Target)
    [pscustomobject]@{Skill=$item.Skill;Action='installed';Target=$item.Target;ExtraFiles=0}
}
