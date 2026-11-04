# Only the app's local test copy is opened here. No source workbook is edited.
$ErrorActionPreference='Stop'
[Console]::InputEncoding=New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)
$request=[Console]::In.ReadToEnd() | ConvertFrom-Json
$excel=$null;$book=$null
function Read-Table($sheet) {
  $values=$sheet.Range('A1:D200').Value2
  $formulas=$sheet.Range('A1:D200').Formula
  if([string]$values[3,1] -ne 'NO' -or [string]$values[3,2] -ne '거래처' -or [string]$values[3,3] -ne '날짜' -or [string]$values[3,4] -ne '운송업체'){return $null}
  $rows=@();$expected=1
  for($r=4;$r -le 200;$r++){
    if($null -eq $values[$r,1] -or [string]$values[$r,1] -ne [string]$expected){break}
    $flags=@();for($c=2;$c -le 4;$c++){$flags+=([string]$formulas[$r,$c]).StartsWith('=')}
    $rows+=@{row=$r;number=$expected;values=@($values[$r,2],$values[$r,3],$values[$r,4]);formulas=$flags}
    $expected++
  }
  return @{name=$sheet.Name;title=[string]$values[2,1];rows=$rows}
}
try {
  $path=[IO.Path]::GetFullPath([string]$request.path)
  if([IO.Path]::GetFileName($path) -ne 'Shipment-Test-Copy.xls'){throw 'Only the local shipment test copy is supported.'}
  $excel=New-Object -ComObject Excel.Application
  $excel.Visible=$false;$excel.DisplayAlerts=$false;$excel.EnableEvents=$false;$excel.AutomationSecurity=3;$excel.AskToUpdateLinks=$false
  $book=$excel.Workbooks.Open($path,0,($request.action -ne 'write'))
  if($request.action -eq 'write'){
    if($book.ReadOnly){throw 'The test copy is open elsewhere. Close it in Excel and try again.'}
    # Validate every target before changing any cells.
    foreach($item in $request.writes){
      $sheet=$book.Worksheets.Item([string]$item.sheet)
      $table=Read-Table $sheet
      $row=@($table.rows | Where-Object {$_.row -eq [int]$item.row -and $_.number -eq [int]$item.number})
      if($row.Count -ne 1 -or $row[0].formulas -contains $true){throw 'The test worksheet layout changed. Review the update again.'}
      if((ConvertTo-Json -Compress -InputObject @($row[0].values)) -ne (ConvertTo-Json -Compress -InputObject @($item.before))){throw 'The test copy changed. Review the update again.'}
      [void][Runtime.InteropServices.Marshal]::ReleaseComObject($sheet)
    }
    foreach($item in $request.writes){
      $sheet=$book.Worksheets.Item([string]$item.sheet)
      $r=[int]$item.row
      if($item.action -eq 'remove'){
        # Keep invoice sequence, borders, date formatting and the rest of the sheet.
        [void]$sheet.Range("B${r}:D${r}").ClearContents()
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($sheet)
        continue
      }
      # Text is literal, including names beginning with formula characters.
      $sheet.Cells.Item($r,2).Value2="'"+[string]$item.values[0]
      $sheet.Cells.Item($r,3).Value2=[double]$item.values[1]
      $sheet.Cells.Item($r,4).Value2="'"+[string]$item.values[2]
      [void][Runtime.InteropServices.Marshal]::ReleaseComObject($sheet)
    }
    $book.Save()
  }
  $tables=@();$names=@()
  foreach($sheet in $book.Worksheets){
    $names+=$sheet.Name
    if($sheet.Name -match '^(SA|SE|SU)\(\d{4}\.\d{1,2}월\)$'){$table=Read-Table $sheet;if($null -ne $table){$tables+=$table}}
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($sheet)
  }
  @{tables=$tables;sheets=$names;date1904=$book.Date1904;fileFormat=$book.FileFormat} | ConvertTo-Json -Depth 9 -Compress | Write-Output
} catch {
  @{error=$_.Exception.Message} | ConvertTo-Json -Compress | Write-Output
  exit 1
} finally {
  if($book){$book.Close($false);[void][Runtime.InteropServices.Marshal]::ReleaseComObject($book)}
  if($excel){$excel.Quit();[void][Runtime.InteropServices.Marshal]::ReleaseComObject($excel)}
  [GC]::Collect();[GC]::WaitForPendingFinalizers()
}
