@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"

echo ==========================================
echo  EscaliAI - Instalador (skill + servidor)
echo ==========================================
echo.
echo Este instalador faz tudo de uma vez:
echo   1. Instala a skill "arquiteto-de-projetos" no Claude Code
echo   2. Instala dependencias, compila e registra o servidor MCP
echo   3. Abre o EscaliAI no navegador
echo.

REM ---------- 1. Instalar a skill (rapido, nao depende de Node) ----------
set "SKILL_SRC=%~dp0arquiteto-de-projetos\"
set "SKILL_DEST=%USERPROFILE%\.claude\skills\arquiteto-de-projetos"

echo [1/2] Instalando a skill "arquiteto-de-projetos"...
if not exist "%SKILL_SRC%SKILL.md" (
  echo [ERRO] Pasta "arquiteto-de-projetos" nao encontrada ao lado do INSTALAR.bat.
  pause
  exit /b 1
)
if not exist "%SKILL_DEST%" mkdir "%SKILL_DEST%"
xcopy "%SKILL_SRC%SKILL.md"     "%SKILL_DEST%\"            /Y >nul
xcopy "%SKILL_SRC%references"   "%SKILL_DEST%\references\" /E /I /Y >nul
xcopy "%SKILL_SRC%assets"       "%SKILL_DEST%\assets\"     /E /I /Y >nul
xcopy "%SKILL_SRC%scripts"      "%SKILL_DEST%\scripts\"    /E /I /Y >nul
if errorlevel 1 (
  echo [ERRO] A copia da skill falhou. Veja as mensagens acima.
  pause
  exit /b 1
)
echo [ok] Skill instalada em "%SKILL_DEST%"
echo       (reinicie a sessao do Claude Code para ela aparecer; confirme com /skills)
echo.

REM ---------- 2. Setup do EscaliAI + registro do MCP + abrir o app ----------
echo [2/2] Configurando o servidor EscaliAI (npm install + build + MCP)...
echo       Isso pode demorar alguns minutos na primeira vez.
echo.
call "%~dp0firstrun.bat"

endlocal
