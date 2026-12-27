@echo off
rem Double-click on Windows. Builds the planner the first time, then opens it.
cd /d "%~dp0"
where node >nul 2>nul || (echo This needs Node. Get it from https://nodejs.org, then start this again. & pause & exit /b 1)
if not exist dist\index.html (
  echo First run: setting up. This takes a minute.
  call npm ci --silent && call npm run build --silent || (echo Setup did not finish. Check your internet and start this again. & pause & exit /b 1)
)
start "" http://localhost:8080
node server\server.mjs
