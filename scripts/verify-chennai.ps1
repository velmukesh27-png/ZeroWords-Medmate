param([string]$Archive="$env:USERPROFILE/Downloads/MedMate-Chennai/Pharmassist Dataset.zip")
$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
$dir=New-Item -Force -ItemType Directory .workflows/chennai
if(!(Test-Path .workflows/ph0.json)){
 Invoke-WebRequest 'https://data.mendeley.com/public-api/datasets/zbnhmbbymd' -Headers @{Accept='application/vnd.mendeley-public-dataset.1+json'} -OutFile .workflows/ph0.json
}
$d=Get-Content -Raw .workflows/ph0.json|ConvertFrom-Json
if($d.doi.id -ne '10.17632/zbnhmbbymd.1' -or $d.data_licence.short_name -ne 'CC BY 4.0'){throw "Unexpected source"}
$expected=[Collections.Generic.Dictionary[string,object]]::new()
foreach($file in $d.files){$expected.Add($file.filename,$file)}
$zip=[IO.Compression.ZipFile]::OpenRead($Archive)
try {
if($expected.Count -ne 4999 -or $zip.Entries.Count -ne 4999){throw "Unexpected file count"}
$files=foreach($item in $zip.Entries){
 $file=$expected[$item.Name]
 if(!$file -or $file.size -ne $item.Length){throw "Bad entry size or name"}
 $expected.Remove($item.Name)|Out-Null
 $stream=$item.Open()
 try{$hash=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream)).ToLowerInvariant()}finally{$stream.Dispose()}
 if($hash -ne $file.content_details.sha256_hash){throw "Hash mismatch $($item.Name)"}
 if($item.Name -eq 'metadata.csv'){[IO.Compression.ZipFileExtensions]::ExtractToFile($item,"$dir/metadata.csv",$true);continue}
 if($item.Name -eq 'Augmentation Strategy.docx'){continue}
 if($item.FullName -cnotmatch '^Pharmassist Dataset/(raw|augmented)/([^/]+)/[^/]+\.jpg$'){throw "Unexpected path"}
 if($Matches[1] -eq 'raw'){[IO.Compression.ZipFileExtensions]::ExtractToFile($item,"$dir/$hash.jpg",$true)}
 [pscustomobject]@{name=$item.Name;type=$Matches[1];label=$Matches[2];hash=$hash;id=$file.id}
}
$files|ConvertTo-Json -Compress|Set-Content "$dir/files.json" -Encoding utf8
Write-Output "Verified $($zip.Entries.Count) files"
}finally{$zip.Dispose()}
