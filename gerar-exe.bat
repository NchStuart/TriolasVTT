@echo off
REM Duplo clique para gerar o .exe.
REM O Node.js e necessario SOMENTE neste PC (o de quem gera o executavel).
where npm >nul 2>nul
if errorlevel 1 (
  echo.
  echo O Node.js nao esta instalado neste PC.
  echo 1. Baixe a versao LTS em https://nodejs.org
  echo 2. Instale com as opcoes padrao
  echo 3. FECHE esta janela e de duplo clique em gerar-exe.bat de novo
  echo.
  start https://nodejs.org
  pause
  exit /b 1
)
set CSC_IDENTITY_AUTO_DISCOVERY=false
call npm install || goto erro
call npm run dist || goto erro
echo.
echo Pronto! Os arquivos estao na pasta "release":
echo   - DnD-VTT-Setup-x.x.x.exe  (instalador)
explorer release
goto fim
:erro
echo Algo deu errado. Copie a mensagem acima e me envie.
:fim
pause
