@echo off
echo Starting TradeNXT Backend...
echo.

echo Step 1: Starting MongoDB with Docker...
docker run -d --name tradenxt-mongodb -p 27017:27017 mongo:7
if %errorlevel% neq 0 (
    echo MongoDB container might already exist, trying to start it...
    docker start tradenxt-mongodb
)

echo.
echo Step 2: Waiting for MongoDB to be ready...
timeout /t 5 /nobreak > nul

echo.
echo Step 3: Starting Backend Server...
npm start

pause
