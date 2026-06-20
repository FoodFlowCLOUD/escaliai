@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"

echo ==========================================
echo  EscaliAI - Primeira execucao (setup)
echo ==========================================
echo.

REM ---------- 1. Verificar Node.js ----------
where node >nul 2>nul
if errorlevel 1 (
  echo [ERRO] Node.js nao encontrado no PATH.
  echo        Baixe e instale o Node.js 20 ou superior:
  echo        https://nodejs.org/
  pause
  exit /b 1
)
set "NODE_VER="
for /f "delims=" %%i in ('node -v') do set "NODE_VER=%%i"
if not defined NODE_VER (
  echo [ERRO] Nao foi possivel ler a versao do Node.js.
  pause
  exit /b 1
)
set "NODE_STRIP=%NODE_VER:v=%"
for /f "tokens=1 delims=." %%a in ("%NODE_STRIP%") do set "NODE_MAJOR=%%a"
if %NODE_MAJOR% LSS 20 (
  echo [ERRO] Node.js %NODE_VER% e muito antigo. E necessario Node 20 ou superior.
  echo        https://nodejs.org/
  pause
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo [ERRO] npm nao encontrado no PATH. Reinstale o Node.js: https://nodejs.org/
  pause
  exit /b 1
)
echo [ok] Node.js %NODE_VER%

REM ---------- 2. Instalar dependencias ----------
echo.
echo [1/6] Instalando dependencias (npm install)... isso pode demorar alguns minutos.
call npm install
if errorlevel 1 (
  echo [ERRO] npm install falhou. Veja as mensagens acima.
  pause
  exit /b 1
)

REM ---------- 3. Build ----------
echo.
echo [2/6] Compilando (npm run build)...
call npm run build
if errorlevel 1 (
  echo [ERRO] O build falhou. Veja as mensagens acima.
  pause
  exit /b 1
)

REM ---------- 4. Gerar .env ----------
echo.
echo [3/6] Gerando .env com segredos aleatorios...
if exist ".env" (
  echo       .env ja existe - mantendo o atual.
) else (
  node scripts\gen-env.js
  if errorlevel 1 (
    echo [ERRO] A geracao do .env falhou.
    pause
    exit /b 1
  )
)

REM ---------- 5. Banco de dados ----------
echo.
echo [4/6] Inicializando o banco de dados (SQLite)...
node scripts\init-db.js
if errorlevel 1 (
  echo [ERRO] A inicializacao do banco falhou.
  pause
  exit /b 1
)

REM ---------- 6. Registrar MCP no Claude Code ----------
echo.
echo [5/6] Registrando o servidor MCP "escaliai" no Claude Code...
where claude >nul 2>nul
if errorlevel 1 (
  echo [AVISO] O CLI "claude" nao foi encontrado no PATH.
  echo         Registre manualmente executando:
  echo.
  echo   claude mcp add --transport stdio escaliai --scope user -- node "%~dp0apps\mcp\dist\index.js"
  echo.
  echo         Ou adicione ao .mcp.json do seu projeto - troque cada \ do caminho por \\ :
  echo   { "mcpServers": { "escaliai": { "type": "stdio", "command": "node", "args": ["%~dp0apps\mcp\dist\index.js"] } } }
  echo.
) else (
  REM remove um registro anterior para a re-execucao do firstrun ser idempotente
  REM (e para atualizar o caminho caso a pasta tenha sido movida)
  call claude mcp remove escaliai --scope user >nul 2>nul
  call claude mcp add --transport stdio escaliai --scope user -- node "%~dp0apps\mcp\dist\index.js"
  if errorlevel 1 (
    echo [AVISO] O registro automatico falhou. Registre manualmente:
    echo   claude mcp add --transport stdio escaliai --scope user -- node "%~dp0apps\mcp\dist\index.js"
  ) else (
    echo [ok] MCP "escaliai" registrado no Claude Code (escopo: user^).
  )
)

echo.
echo [6/6] Setup concluido com sucesso!
echo       Iniciando o EscaliAI...
echo.
call "%~dp0run.bat"
endlocal
