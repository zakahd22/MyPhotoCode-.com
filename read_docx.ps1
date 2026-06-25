Add-Type -AssemblyName System.IO.Compression.FileSystem
$origPath = "C:\Users\Admin\Downloads\MYPHOTOCODE-NEW-PHOTOBOOTHS PER REGISTRAR MAQUINES A LA WEB.DOCX"
$tempPath = "C:\Users\Admin\Desktop\Nueva proj\temp_docx.docx"
Copy-Item -Path $origPath -Destination $tempPath -Force
$zip = [System.IO.Compression.ZipFile]::OpenRead($tempPath)
$entry = $zip.Entries | Where-Object { $_.FullName -eq "word/document.xml" }
$stream = $entry.Open()
$reader = New-Object System.IO.StreamReader($stream)
$xml = $reader.ReadToEnd()
$reader.Close()
$stream.Close()
$zip.Dispose()
Remove-Item -Path $tempPath -Force
$text = $xml -replace '<[^>]+>', ' '
Write-Host $text
