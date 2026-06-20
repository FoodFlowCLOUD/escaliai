@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"

set "SRC=%~dp0"
set "DEST=%USERPROFILE%\.claude\skills\arquiteto-de-projetos"

echo ==========================================
echo  Instalando a skill "arquiteto-de-projetos"
echo ==========================================
echo  Origem:  %SRC%
echo  Destino: %DEST%
echo.

if not exist "%SRC%SKILL.md" (
  echo [ERRO] SKILL.md nao encontrado nesta pasta.
  echo        Rode o instalar.bat de dentro da pasta "arquiteto-de-projetos".
  pause
  exit /b 1
)

if not exist "%DEST%" mkdir "%DEST%"
xcopy "%SRC%SKILL.md"     "%DEST%\"           /Y >nul
xcopy "%SRC%references"   "%DEST%\references\" /E /I /Y >nul
xcopy "%SRC%assets"       "%DEST%\assets\"     /E /I /Y >nul
xcopy "%SRC%scripts"      "%DEST%\scripts\"    /E /I /Y >nul
if errorlevel 1 (
  echo [ERRO] A copia falhou. Veja as mensagens acima.
  pause
  exit /b 1
)

echo [ok] Skill instalada (escopo do usuario, vale para todos os projetos).
echo.
echo ALTERNATIVA por projeto (versionavel no git):
echo   copie esta pasta para  ^<seu-repo^>\.claude\skills\arquiteto-de-projetos\
echo.
echo IMPORTANTE: reinicie a sessao do Claude Code para a skill aparecer.
echo             Confirme depois com /skills (ou peça "liste suas skills").
echo.
pause
endlocal
