@echo off
cd /d "%~dp0"
if not exist data (echo Abhi koi data nahin. & pause & exit /b)
echo Pehle server wali window band karein, phir koi button dabayein.
pause
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HH-mm"') do set D=%%i
xcopy data "backups\%D%\" /e /i /y
pause
