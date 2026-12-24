@echo off
cd /d "%~dp0"
echo DuePilot will run at http://localhost:3000
start "" http://localhost:3000
node --env-file-if-exists=.env server.ts
pause
