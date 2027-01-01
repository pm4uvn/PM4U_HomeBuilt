@echo off
setlocal
cd /d "%~dp0"

echo === PM4U HomeBuild — chay local ===

echo Dang dong tien trinh cu tren cong 3001 (neu co)...
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":3001" ^| findstr "LISTENING"') do (
    taskkill /F /PID %%p >nul 2>&1
)

if exist ".next" (
    echo Dang xoa cache .next...
    rmdir /s /q ".next"
)

echo Dang khoi dong dev server (http://localhost:3001)...
rem Cho Next.js san sang roi moi mo trinh duyet, tranh tab giu Server Action ID cu.
start "" /B powershell.exe -NoProfile -WindowStyle Hidden -Command ^
  "$deadline=(Get-Date).AddSeconds(60); while((Get-Date)-lt $deadline) { try { $r=Invoke-WebRequest -Uri 'http://localhost:3001' -UseBasicParsing -TimeoutSec 2; if($r.StatusCode -eq 200) { Start-Process 'http://localhost:3001'; exit } } catch {}; Start-Sleep -Milliseconds 500 }"
call npm run dev

endlocal
