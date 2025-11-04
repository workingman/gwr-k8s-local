# Container Introspection App

A simple Node.js web service that displays container internals in a beautiful web interface for Kubernetes learning and exploration.

## Features

- **Beautiful HTML Interface** - Single-page view displaying all introspection data
- **Auto-refresh** - Page refreshes every 10 seconds to show current state
- **Multiple Replicas** - See different pods respond to each request
- **Comprehensive Data** - Pod info, networking, resources, processes, and environment

## Endpoints

### Web Interface
- **GET /** - HTML page with all introspection data (tables, formatting, auto-refresh)

### JSON API Endpoints
- **GET /api/pod** - Pod information (hostname, IP, node name, etc.)
- **GET /api/network** - Network configuration (interfaces, routing table, DNS)
- **GET /api/resources** - CPU and memory information
- **GET /api/process** - Process information (PID, uptime, memory usage)
- **GET /api/env** - Environment variables

### Health Endpoints
- **GET /health** - Liveness probe endpoint
- **GET /ready** - Readiness probe endpoint

## Build and Deploy

### 1. Build the Docker image

```bash
cd /Users/gwr/dev/k8s/introspect-app
docker build -t introspect-app:latest .
```

### 2. Load image into kind cluster

```bash
kind load docker-image introspect-app:latest --name interview-prep
```

### 3. Deploy to Kubernetes

```bash
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml
```

### 4. Verify deployment

```bash
# Check pods
kubectl get pods -l app=introspect -o wide

# Check service
kubectl get svc introspect-service

# Check endpoints
kubectl get endpoints introspect-service
```

### 5. Access the web interface

```bash
# Port-forward to access locally
kubectl port-forward svc/introspect-service 8080:80

# Open your browser to:
# http://localhost:8080
```

You'll see a beautiful interface showing:
- Pod information (name, namespace, IP, node placement)
- Network configuration (interfaces, routing table, DNS, ARP)
- System resources (CPU, memory, load average)
- Process information (PID, memory usage, uptime)
- Environment variables

The page auto-refreshes every 10 seconds. Each refresh may hit a different pod!

### 6. Test load balancing

Refresh the page multiple times and watch the **Pod Name** and **Node Name** in the header change as different pods respond to your requests.

Or test via command line:
```bash
# Make multiple requests to see different pods responding
for i in {1..10}; do
  curl -s http://localhost:8080/api/pod | jq -r '.hostname'
done
```

## Kubernetes Features Demonstrated

- **Multiple replicas** - 3 pods by default
- **Service discovery** - ClusterIP service with label selectors
- **Pod metadata injection** - Environment variables from Kubernetes downward API
- **Health checks** - Liveness and readiness probes
- **Resource limits** - CPU and memory constraints
- **Load balancing** - Service distributes traffic across pods

## Cleanup

```bash
kubectl delete -f k8s/deployment.yaml
kubectl delete -f k8s/service.yaml
```

## Directory Structure

```
introspect-app/
├── app/
│   ├── server.js          # Node.js Express server
│   └── package.json       # Dependencies
├── Dockerfile             # Container image definition
├── k8s/
│   ├── deployment.yaml    # Kubernetes deployment (3 replicas)
│   └── service.yaml       # ClusterIP service
└── README.md             # This file
```
