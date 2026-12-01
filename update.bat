@echo off
cd /d "%~dp0"
echo ==============================================
echo Starting YRPM System Update...
echo ==============================================

echo.
echo [1/5] Pulling latest code from Git (safe conflict-free sync)...
if exist "%~dp0\backend\scripts\safe-git-pull.js" (
    node "%~dp0\backend\scripts\safe-git-pull.js"
) else (
    git fetch origin main
    if errorlevel 1 (
        echo [ERROR] Failed to fetch from GitHub! Check network or repository access.
        pause
        exit /b 1
    )
    git reset --hard origin/main
)
if errorlevel 1 (
    echo [ERROR] Git sync failed! Update aborted so old code is not silently rebuilt.
    pause
    exit /b 1
)

echo.
echo [2/5] Updating Backend...
cd /d "%~dp0\backend"
call npm install
echo Syncing Git Changelog and generating Excel report...
node "%~dp0\backend\scripts\sync-changelog.js"
echo Building Backend...
call npm run build
if errorlevel 1 (
    echo [ERROR] Backend TypeScript build failed!
    pause
    exit /b 1
)

echo.
echo [3/5] Updating Database Schema...
echo Stopping PM2 temporarily to release files...
call npx pm2 stop yrpm-system 2>nul || echo PM2 process not running.

call npx prisma db push
call npx prisma generate

echo.
echo [4/5] Updating Frontend...
cd /d "%~dp0\frontend"
call npm install
echo Building Frontend...
call npm run build
if errorlevel 1 (
    echo [ERROR] Frontend Vite build failed!
    pause
    exit /b 1
)

echo.
echo [5/5] Restarting Server (PM2)...
cd /d "%~dp0\backend"
call npx pm2 restart yrpm-system 2>nul || call npx pm2 start dist/index.js --name yrpm-system

echo.
echo ==============================================
echo Update Complete! System restarted on latest commit.
echo ==============================================
pause
