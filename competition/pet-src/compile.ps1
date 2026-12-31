param([Parameter(Mandatory=$true)][string]$PetDir, [Parameter(Mandatory=$true)][string]$Preview)
$ErrorActionPreference = 'Stop'
$refs = foreach ($a in @('WindowsBase','PresentationCore','PresentationFramework','System.Xaml')) {
    (Get-ChildItem "$env:windir/Microsoft.NET/assembly/GAC_*/$a/*/$a.dll" | Select-Object -First 1).FullName
}
$dest = (Resolve-Path -LiteralPath $PetDir).Path
Push-Location -LiteralPath $PSScriptRoot
try {
& "$env:windir/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe /platform:x64 /optimize /codepage:65001 "/out:$dest\RouterPet.exe" "/reference:$($refs -join ',')" /reference:System.Web.Extensions.dll RouterPet.cs Layer.cs Controls.cs Entrance44.cs Tasks760.cs Projects860.cs Modes870.cs
} finally { Pop-Location }
if($LASTEXITCODE -ne 0){throw 'Build failed'}
& "$PetDir/RouterPet.exe" --verify $Preview 2>&1 | Out-String
if($LASTEXITCODE -ne 0){throw 'Preview test failed'}
