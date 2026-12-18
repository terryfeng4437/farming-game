$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

$projectRoot = Split-Path -Parent $PSScriptRoot
$modelDir = Join-Path $projectRoot 'Model'
$assetsDir = Join-Path $projectRoot 'public\assets'

function Extract-ZipEntries {
    param(
        [string]$ZipPath,
        [string]$Prefix,
        [string]$DestDir,
        [string]$FilterRegex = '.*',
        [bool]$PreserveSubdirs = $true
    )

    if (-not (Test-Path -LiteralPath $ZipPath)) {
        throw "Zip not found: $ZipPath"
    }

    $normalizedPrefix = $Prefix.Replace('\', '/')
    if ($normalizedPrefix -ne '' -and -not $normalizedPrefix.EndsWith('/')) {
        $normalizedPrefix += '/'
    }

    $zip = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)
    $count = 0
    try {
        foreach ($entry in $zip.Entries) {
            if ($entry.FullName.EndsWith('/')) { continue }
            $full = $entry.FullName.Replace('\', '/')
            if ($normalizedPrefix -ne '' -and -not $full.StartsWith($normalizedPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
                continue
            }
            $rel = if ($normalizedPrefix -ne '') { $full.Substring($normalizedPrefix.Length) } else { $full }
            if ($rel -notmatch $FilterRegex) { continue }

            $targetRel = if ($PreserveSubdirs) { $rel.Replace('/', '\') } else { [System.IO.Path]::GetFileName($rel) }
            $targetPath = Join-Path $DestDir $targetRel
            $targetParent = Split-Path -Parent $targetPath
            if (-not (Test-Path -LiteralPath $targetParent)) {
                New-Item -ItemType Directory -Path $targetParent -Force | Out-Null
            }
            [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $targetPath, $true)
            $count++
        }
    }
    finally {
        $zip.Dispose()
    }
    Write-Output "Extracted $count files from $([System.IO.Path]::GetFileName($ZipPath)) -> $DestDir"
}

# 1. cozy_farm_starter_plot_v1.0.1.zip
Extract-ZipEntries -ZipPath (Join-Path $modelDir 'cozy_farm_starter_plot_v1.0.1.zip') `
    -Prefix 'Low-Poly_Cozy_Farm_Kit_Starter_Plot/GLB/' `
    -DestDir (Join-Path $assetsDir 'farm') `
    -FilterRegex '\.glb$' `
    -PreserveSubdirs $false

# 2. kenney_mini-characters.zip
Extract-ZipEntries -ZipPath (Join-Path $modelDir 'kenney_mini-characters.zip') `
    -Prefix 'Models/GLB format/' `
    -DestDir (Join-Path $assetsDir 'characters') `
    -FilterRegex '\.(glb|png)$' `
    -PreserveSubdirs $true

# 3. kenney_survival-kit.zip
Extract-ZipEntries -ZipPath (Join-Path $modelDir 'kenney_survival-kit.zip') `
    -Prefix 'Models/GLB format/' `
    -DestDir (Join-Path $assetsDir 'tools') `
    -FilterRegex '\.(glb|png)$' `
    -PreserveSubdirs $true

Extract-ZipEntries -ZipPath (Join-Path $modelDir 'kenney_survival-kit.zip') `
    -Prefix 'Previews/' `
    -DestDir (Join-Path $assetsDir 'ui\tools') `
    -FilterRegex '^(tool-.*|bucket)\.png$' `
    -PreserveSubdirs $false

# 4. kenney_fantasy-town-kit_2.0.zip
Extract-ZipEntries -ZipPath (Join-Path $modelDir 'kenney_fantasy-town-kit_2.0.zip') `
    -Prefix 'Models/GLB format/' `
    -DestDir (Join-Path $assetsDir 'town') `
    -FilterRegex '\.(glb|png)$' `
    -PreserveSubdirs $true

# 5. kenney_food-kit.zip
Extract-ZipEntries -ZipPath (Join-Path $modelDir 'kenney_food-kit.zip') `
    -Prefix 'Models/GLB format/' `
    -DestDir (Join-Path $assetsDir 'food') `
    -FilterRegex '\.(glb|png)$' `
    -PreserveSubdirs $true

# 6. kenney_generic-items.zip
Extract-ZipEntries -ZipPath (Join-Path $modelDir 'kenney_generic-items.zip') `
    -Prefix 'PNG/Colored/' `
    -DestDir (Join-Path $assetsDir 'ui\items') `
    -FilterRegex '\.png$' `
    -PreserveSubdirs $false

# 7. Three FBX-*.zip (detect by contents)
Get-ChildItem -LiteralPath $modelDir -Filter 'FBX-*.zip' | ForEach-Object {
    $zip = [System.IO.Compression.ZipFile]::OpenRead($_.FullName)
    $names = @()
    try {
        $names = $zip.Entries | ForEach-Object { [System.IO.Path]::GetFileName($_.FullName) }
    } finally {
        $zip.Dispose()
    }

    if (($names -contains 'Tomato_1.fbx') -or ($names -contains 'Carrot_1.fbx')) {
        Extract-ZipEntries -ZipPath $_.FullName -Prefix 'FBX/' -DestDir (Join-Path $assetsDir 'crops_fbx') -FilterRegex '\.(fbx|png|jpg)$' -PreserveSubdirs $false
    } elseif (($names -contains 'BirchTree_1.fbx') -or ($names -contains 'Grass_Small.fbx')) {
        Extract-ZipEntries -ZipPath $_.FullName -Prefix 'FBX/' -DestDir (Join-Path $assetsDir 'nature_fbx') -FilterRegex '\.(fbx|png|jpg)$' -PreserveSubdirs $false
    } elseif (($names -contains 'ShibaInu.fbx') -or ($names -contains 'Horse.fbx')) {
        Extract-ZipEntries -ZipPath $_.FullName -Prefix 'FBX/' -DestDir (Join-Path $assetsDir 'animals_fbx') -FilterRegex '\.(fbx|png|jpg)$' -PreserveSubdirs $false
    } else {
        Write-Warning "Unrecognized FBX zip: $($_.Name)"
    }
}

# 8. Sound packs
Extract-ZipEntries -ZipPath (Join-Path $modelDir 'kenney_impact-sounds.zip') `
    -Prefix 'Audio/' `
    -DestDir (Join-Path $assetsDir 'audio\impact') `
    -FilterRegex '\.ogg$' `
    -PreserveSubdirs $false

Extract-ZipEntries -ZipPath (Join-Path $modelDir 'kenney_interface-sounds.zip') `
    -Prefix 'Audio/' `
    -DestDir (Join-Path $assetsDir 'audio\ui') `
    -FilterRegex '\.ogg$' `
    -PreserveSubdirs $false

Write-Output 'Asset extraction complete!'
