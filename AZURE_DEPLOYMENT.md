# Azure App Service Configuration

## Environment Variables Required

```
NODE_ENV=production
PORT=5000
MONGODB_URI=<your-mongodb-connection-string>
JWT_SECRET=<your-jwt-secret>
JWT_EXPIRES_IN=7d
CORS_ORIGIN=<your-frontend-url>
```

## Deployment Steps

### Option 1: Azure Container Registry + App Service

1. **Build and push Docker image:**
```bash
# Login to Azure
az login

# Create resource group
az group create --name tradenxt-rg --location eastus

# Create container registry
az acr create --resource-group tradenxt-rg --name tradenxtregistry --sku Basic

# Login to ACR
az acr login --name tradenxtregistry

# Build and push image
docker build -t tradenxtregistry.azurecr.io/tradenxt-server:latest .
docker push tradenxtregistry.azurecr.io/tradenxt-server:latest
```

2. **Create App Service:**
```bash
# Create App Service plan
az appservice plan create --name tradenxt-plan --resource-group tradenxt-rg --is-linux --sku B1

# Create web app
az webapp create --resource-group tradenxt-rg --plan tradenxt-plan --name tradenxt-api --deployment-container-image-name tradenxtregistry.azurecr.io/tradenxt-server:latest

# Configure environment variables
az webapp config appsettings set --resource-group tradenxt-rg --name tradenxt-api --settings \
  NODE_ENV=production \
  PORT=5000 \
  MONGODB_URI="<your-mongodb-uri>" \
  JWT_SECRET="<your-jwt-secret>" \
  CORS_ORIGIN="<your-frontend-url>"
```

### Option 2: Direct Deployment (No Docker)

```bash
# Create App Service
az webapp up --name tradenxt-api --resource-group tradenxt-rg --runtime "NODE:20-lts" --sku B1

# Configure environment variables
az webapp config appsettings set --resource-group tradenxt-rg --name tradenxt-api --settings \
  NODE_ENV=production \
  MONGODB_URI="<your-mongodb-uri>" \
  JWT_SECRET="<your-jwt-secret>" \
  CORS_ORIGIN="<your-frontend-url>"
```

## MongoDB Setup

### Option 1: Azure Cosmos DB (MongoDB API)
```bash
az cosmosdb create --name tradenxt-db --resource-group tradenxt-rg --kind MongoDB
```

### Option 2: MongoDB Atlas
- Create cluster at https://cloud.mongodb.com
- Whitelist Azure App Service IP
- Get connection string

## Post-Deployment

1. **Run migrations:**
```bash
az webapp ssh --resource-group tradenxt-rg --name tradenxt-api
npm run migrate:branch
npm run seed:branch
```

2. **Enable logging:**
```bash
az webapp log config --name tradenxt-api --resource-group tradenxt-rg --docker-container-logging filesystem
az webapp log tail --name tradenxt-api --resource-group tradenxt-rg
```

3. **Configure custom domain (optional):**
```bash
az webapp config hostname add --webapp-name tradenxt-api --resource-group tradenxt-rg --hostname api.yourdomain.com
```

## Scaling

```bash
# Scale up (vertical)
az appservice plan update --name tradenxt-plan --resource-group tradenxt-rg --sku P1V2

# Scale out (horizontal)
az appservice plan update --name tradenxt-plan --resource-group tradenxt-rg --number-of-workers 3
```

## Monitoring

```bash
# Enable Application Insights
az monitor app-insights component create --app tradenxt-insights --location eastus --resource-group tradenxt-rg --application-type web

# Link to App Service
az webapp config appsettings set --resource-group tradenxt-rg --name tradenxt-api --settings \
  APPINSIGHTS_INSTRUMENTATIONKEY="<instrumentation-key>"
```
