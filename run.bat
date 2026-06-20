@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"

if not exist ".env" (
  echo [ERRO] .env nao encontrado. Rode firstrun.bat antes de usar o run.bat.
  pause
  exit /b 1
)
if not exist "node_modules" (
  echo [ERRO] node_modules nao encontrado. Rode firstrun.bat antes de usar o run.bat.
  pause
  exit /b 1
)
if not exist "apps\server\dist\index.js" (
  echo [ERRO] Build do servidor nao encontrado. Rode firstrun.bat antes de usar o run.bat.
  pause
  exit /b 1
)

REM Apenas para montar a URL. NAO usamos a variavel PORT (que seria herdada pelo
REM servidor filho e teria precedencia sobre o .env): o servidor le o .env sozinho.
set "URLPORT=4818"
for /f "usebackq tokens=2 delims==" %%a in (`findstr /b /c:"PORT" ".env"`) do set "URLPORT=%%a"
REM remove espacos eventuais ao redor do valor (ex.: "PORT = 5050")
for /f "tokens=* delims= " %%p in ("%URLPORT%") do set "URLPORT=%%p"

echo ==========================================
echo  EscaliAI
echo ==========================================
echo  URL:            http://localhost:%URLPORT%
echo  Pasta de dados: %~dp0data
echo  Para parar:     feche a janela "EscaliAI Server"
echo ==========================================
echo.

start "EscaliAI Server" cmd /k node "%~dp0apps\server\dist\index.js"

REM aguarda o servidor responder antes de abrir o navegador (ate ~30s)
echo Aguardando o servidor subir...
set "UP="
for /l %%i in (1,1,30) do (
  if not defined UP (
    curl -s -o nul "http://127.0.0.1:%URLPORT%/api/health" && set "UP=1"
    if not defined UP timeout /t 1 /nobreak >nul
  )
)
if not defined UP (
  echo [AVISO] O servidor nao respondeu em 30s. Verifique a janela "EscaliAI Server".
  echo         Abrindo o navegador mesmo assim...
)
start http://localhost:%URLPORT%
endlocal
