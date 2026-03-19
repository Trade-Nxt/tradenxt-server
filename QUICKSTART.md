# Quick Start Guide

## Option 1: Start with Docker (Recommended)
1. Make sure Docker Desktop is running
2. Run: `start-server.bat`

## Option 2: Start without Docker
If you have MongoDB installed locally:
1. Start MongoDB service or run `mongod`
2. Run: `npm start`

## Default Login Credentials
- Email: admin@tradenxt.com
- Password: tradenxt123

## Troubleshooting

### Port 5000 already in use
Run these commands:
```
netstat -ano | findstr :5000
taskkill /PID <PID_NUMBER> /F
```

### MongoDB not running
Start Docker Desktop, then run:
```
docker run -d --name tradenxt-mongodb -p 27017:27017 mongo:7
```

Or if container exists:
```
docker start tradenxt-mongodb
```
