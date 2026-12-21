param(
    [Parameter(Mandatory)][string[]]$Scenes,
    [ValidateSet('mesh','stills','build','review','web')][string]$Step='build',
    [string]$Blender='D:/LONG_WORKSPACE_PLS_DONT_TOUCH/LONG_APPS/Blender Foundation/Blender 5.3/blender.exe',
    [string]$Work='studio-work/Mira-Series',
    [string]$Atelier='Worlds-3D/Atelier-Phase01'
)
$ErrorActionPreference='Stop'
$env:PYTHONUTF8='1'
$env:PYTHONDONTWRITEBYTECODE='1'
$env:OPENBLAS_NUM_THREADS='1'
$py='studio-work/A02-depth-study/env/Scripts/python.exe'
$kit=Join-Path $PSScriptRoot '../..'
$failed=@()
foreach($id in $Scenes){
    if($id -notmatch '^A0[13456789]$'){throw 'Unexpected scene ID'}
    $folder=Join-Path $Work $id
    $out=Join-Path $Atelier "$id-Mira"
    $log=Join-Path $folder "$Step.txt"
    try {
        if($Step -in 'mesh','build','stills'){
            $opts=@()
            if($Step -ne 'build'){$opts+=("--"+$Step)}
            & $Blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P "$PSScriptRoot/build.py" -- $Work $Atelier $id @opts *> $log
            if($LASTEXITCODE -ne 0){throw "Blender $id"}
        }
        if($Step -in 'web','review'){
            & node "$kit/mesh-survey.mjs" $out "$out/survey.json" $id *> $log
            if($LASTEXITCODE -ne 0){throw "Survey $id"}
            & node "$kit/offline.mjs" $out "--atelier-$($id.ToLowerInvariant())" --mira *>> $log
            if($LASTEXITCODE -ne 0){throw "Bundle $id"}
            & node "$kit/inlay/inspect.mjs" $out "$folder/browser" *>> $log
            if($LASTEXITCODE -ne 0){throw "Inspect $id"}
        }
        if($Step -eq 'review'){
            & $py "$PSScriptRoot/review.py" $Work $Atelier $id *>> $log
            if($LASTEXITCODE -ne 0){throw "Review $id"}
        }
        Write-Output "$id $Step OK"
    } catch {
        $failed+=$id
        Write-Output $_.Exception.Message
        if(Test-Path $log){ Get-Content $log -Tail 12 | ForEach-Object { $_.Substring(0,[Math]::Min(180,$_.Length)) }}
    }
}
if($failed.Count){throw "Check $failed"}
