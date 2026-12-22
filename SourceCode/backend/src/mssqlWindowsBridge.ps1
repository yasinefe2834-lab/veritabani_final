# ============================================================================
# StokZeka - Windows Integrated Security (Shared Memory / ODBC) Kalici SQL Koprusu
# Node.js backend'in sifir native derleme ile SQL Server'a parametreli SqlCommand
# uzerinden baglanmasini saglar.
# ============================================================================

param(
    [Parameter(Mandatory = $true)]
    [string]$ConnectionString
)

$ErrorActionPreference = 'Stop'
[Console]::InputEncoding  = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

$conn = New-Object System.Data.SqlClient.SqlConnection $ConnectionString
$conn.Open()

function Convert-SqlParamType {
    param([string]$TypeName)
    switch ($TypeName) {
        'int'     { return [System.Data.SqlDbType]::Int }
        'decimal' { return [System.Data.SqlDbType]::Decimal }
        'date'    { return [System.Data.SqlDbType]::Date }
        'bit'     { return [System.Data.SqlDbType]::Bit }
        default   { return [System.Data.SqlDbType]::NVarChar }
    }
}

function Convert-CellValue {
    param($Val)
    if ($null -eq $Val -or [System.DBNull]::Value.Equals($Val)) {
        return $null
    }
    if ($Val -is [System.DateTime]) {
        if ($Val.Hour -eq 0 -and $Val.Minute -eq 0 -and $Val.Second -eq 0) {
            return $Val.ToString('yyyy-MM-dd')
        }
        return $Val.ToString('yyyy-MM-ddTHH:mm:ss')
    }
    if ($Val -is [System.Decimal]) {
        return [double]$Val
    }
    return $Val
}

function Invoke-SqlCommand {
    param($ConnObj, $TxObj, [string]$SqlText, $ParamsList)

    $cmd = $ConnObj.CreateCommand()
    $cmd.CommandText = $SqlText
    $cmd.CommandTimeout = 60
    if ($null -ne $TxObj) {
        $cmd.Transaction = $TxObj
    }

    if ($null -ne $ParamsList) {
        foreach ($p in $ParamsList) {
            $sqlType = Convert-SqlParamType $p.type
            $paramName = '@' + $p.name
            $sqlParam = $cmd.Parameters.Add($paramName, $sqlType)
            if ($sqlType -eq [System.Data.SqlDbType]::NVarChar) {
                $sqlParam.Size = -1
            }
            if ($sqlType -eq [System.Data.SqlDbType]::Decimal) {
                $sqlParam.Precision = 18
                $sqlParam.Scale = 2
            }
            if ($null -eq $p.value) {
                $sqlParam.Value = [System.DBNull]::Value
            } elseif ($sqlType -eq [System.Data.SqlDbType]::Date) {
                $sqlParam.Value = [System.DateTime]::Parse([string]$p.value)
            } elseif ($sqlType -eq [System.Data.SqlDbType]::Int) {
                $sqlParam.Value = [int]$p.value
            } elseif ($sqlType -eq [System.Data.SqlDbType]::Decimal) {
                $sqlParam.Value = [decimal]$p.value
            } elseif ($sqlType -eq [System.Data.SqlDbType]::Bit) {
                $sqlParam.Value = [bool]$p.value
            } else {
                $sqlParam.Value = [string]$p.value
            }
        }
    }

    $rows = New-Object System.Collections.ArrayList
    $reader = $cmd.ExecuteReader()
    try {
        $fieldCount = $reader.FieldCount
        $recordsAffected = $reader.RecordsAffected
        while ($reader.Read()) {
            $rowObj = [ordered]@{}
            for ($i = 0; $i -lt $fieldCount; $i++) {
                $colName = $reader.GetName($i)
                if ([string]::IsNullOrEmpty($colName)) {
                    $colName = "Col$i"
                }
                $rowObj[$colName] = Convert-CellValue $reader.GetValue($i)
            }
            [void]$rows.Add($rowObj)
        }
    } finally {
        $reader.Close()
    }

    return @{
        recordset    = @($rows)
        rowsAffected = @($recordsAffected)
    }
}

# Hazir sinyali gonder
[Console]::Out.WriteLine('{"ready":true}')
[Console]::Out.Flush()

while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { break }
    if ([string]::IsNullOrWhiteSpace($line)) { continue }

    $reqId = $null
    try {
        $req = $line | ConvertFrom-Json
        $reqId = $req.id

        if ($conn.State -ne [System.Data.ConnectionState]::Open) {
            $conn.Open()
        }

        if ($null -ne $req.transactionStatements) {
            $tx = $conn.BeginTransaction()
            try {
                $lastResult = $null
                foreach ($st in $req.transactionStatements) {
                    $lastResult = Invoke-SqlCommand -ConnObj $conn -TxObj $tx -SqlText $st.sql -ParamsList $st.params
                }
                $tx.Commit()
                $resp = @{ id = $reqId; ok = $true; result = $lastResult }
            } catch {
                try { $tx.Rollback() } catch {}
                throw
            }
        } else {
            $res = Invoke-SqlCommand -ConnObj $conn -TxObj $null -SqlText $req.sql -ParamsList $req.params
            $resp = @{ id = $reqId; ok = $true; result = $res }
        }
    } catch {
        $ex = $_.Exception
        $inner = $ex
        while ($null -ne $inner.InnerException) {
            $inner = $inner.InnerException
        }
        $errNum = $null
        if ($inner -is [System.Data.SqlClient.SqlException]) {
            $errNum = $inner.Number
        } elseif ($ex -is [System.Data.SqlClient.SqlException]) {
            $errNum = $ex.Number
        }
        $resp = @{
            id          = $reqId
            ok          = $false
            error       = $inner.Message
            errorNumber = $errNum
        }
    }

    $jsonOut = $resp | ConvertTo-Json -Depth 10 -Compress
    [Console]::Out.WriteLine($jsonOut)
    [Console]::Out.Flush()
}

try { $conn.Close() } catch {}
