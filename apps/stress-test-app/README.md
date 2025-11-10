# Resource Stress Test App

A simple Node.js web application for demonstrating Kubernetes resource management, limits, throttling, and OOM scenarios in Lens. Perfect for creating visual demonstrations of how containers behave under resource pressure.

## Features

- **Interactive Controls** - Web-based buttons to instantly increase/decrease CPU, memory, and disk usage
- **Real-time Metrics** - Live display of resource consumption with auto-refresh
- **Visual Feedback** - Color-coded warnings when resources are stressed
- **Multi-pod Support** - Deploy across multiple pods to demonstrate distributed load
- **PVC Integration** - Optional disk stress testing with persistent volume claims
- **Clean Interface** - Beautiful, responsive UI similar to the introspect-app

## How It Works

### CPU Stress
- Creates computation loops that consume CPU cycles
- Configurable load: 25%, 50%, 75%, or 100%
- Uses multiple workers based on available cores
- Instantly stop/start with button controls

### Memory Stress
- Allocates memory blocks (1MB each)
- Configurable allocation: 100MB, 250MB, 500MB, 1000MB
- Fills buffers with data to ensure actual allocation
- Instant release with button control

### Disk Stress
- Writes files to mounted volume (requires PVC)
- Configurable write: 100MB, 250MB, 500MB, 1000MB
- Each file is 1MB, filled with data
- Instant cleanup with button control
- Gracefully disabled if no PVC is mounted
- Default path: `/data` (configurable via `DISK_PATH` env var)

## Endpoints

### Web Interface
- **GET /** - Interactive HTML dashboard with controls and metrics

### API Endpoints
- **POST /api/cpu** - Set CPU load (body: `{"load": 0-100}`)
- **POST /api/memory** - Set memory allocation (body: `{"megabytes": number}`)
- **POST /api/disk** - Set disk usage (body: `{"megabytes": number}`)
- **GET /api/metrics** - Get current resource metrics
- **GET /api/status** - Get current stress test status

### Health Endpoints
- **GET /health** - Liveness probe
- **GET /ready** - Readiness probe

## Build and Deploy

### 1. Build the Docker image

```bash
cd apps/stress-test-app
docker build -t stress-test-app:latest .
```

### 2. Load image into kind cluster

```bash
kind load docker-image stress-test-app:latest --name <your-cluster-name>
```

### 3. Deploy to Kubernetes

Create deployment and service YAML files (examples below), then:

```bash
kubectl apply -f yamls/namespace.yaml
kubectl apply -f yamls/deployment.yaml
kubectl apply -f yamls/service.yaml
```

### 4. Access the application

```bash
# Port-forward to access locally
kubectl port-forward -n practice svc/stress-test-service 8080:80

# Open browser to:
# http://localhost:8080
```

## Demo Scenarios for Lens

### Scenario 1: CPU Throttling
1. Deploy with CPU limits (e.g., 500m CPU limit)
2. Click "100% Load" button
3. Watch in Lens as the pod gets throttled
4. Observe CPU metrics hitting the limit

### Scenario 2: Memory OOM Kill
1. Deploy with memory limits (e.g., 256Mi limit)
2. Click "500 MB" or "1000 MB" button
3. Watch in Lens as memory usage climbs
4. Pod will be OOM killed and restarted when limit is exceeded

### Scenario 3: Horizontal Pod Autoscaling
1. Configure HPA based on CPU or memory
2. Increase load across pods
3. Watch HPA create new pods in Lens
4. Reduce load and watch pods scale down

### Scenario 4: Node Resource Pressure
1. Deploy multiple replicas
2. Stress all pods simultaneously
3. Observe node-level metrics in Lens
4. Watch how Kubernetes schedules pods across nodes

### Scenario 5: Disk/PVC Stress (Optional)
1. Deploy with PVC mounted to `/data`
2. Click disk stress buttons (100MB, 250MB, etc.)
3. Watch disk usage in Lens
4. Demonstrate PVC expansion if supported by StorageClass
5. Show what happens when disk fills up
6. Clear disk to free space

## Example Kubernetes Resources

### Deployment with Resource Limits

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: stress-test
  namespace: practice
spec:
  replicas: 3
  selector:
    matchLabels:
      app: stress-test
  template:
    metadata:
      labels:
        app: stress-test
    spec:
      containers:
      - name: stress-test
        image: stress-test-app:latest
        imagePullPolicy: IfNotPresent
        ports:
        - containerPort: 3000
        resources:
          requests:
            memory: "128Mi"
            cpu: "250m"
          limits:
            memory: "512Mi"
            cpu: "1000m"
        env:
        - name: POD_NAME
          valueFrom:
            fieldRef:
              fieldPath: metadata.name
        - name: POD_NAMESPACE
          valueFrom:
            fieldRef:
              fieldPath: metadata.namespace
        - name: NODE_NAME
          valueFrom:
            fieldRef:
              fieldPath: spec.nodeName
```

## Tips for Great Demos

1. **Start Small** - Begin with low resource limits to quickly demonstrate throttling/OOM
2. **Multiple Pods** - Deploy 3+ replicas to show distributed effects
3. **Watch Metrics** - Have Lens open showing pod metrics, node metrics, and events
4. **Gradual Increase** - Start with 25% load, then increase to show progressive effects
5. **Recovery** - Show how pods recover after releasing resources or being restarted

## Cleanup

```bash
kubectl delete -f yamls/deployment.yaml
kubectl delete -f yamls/service.yaml
kubectl delete namespace practice
```

## Directory Structure

```
stress-test-app/
├── app/
│   ├── server.js          # Express server with stress test logic
│   └── package.json       # Dependencies
├── Dockerfile             # Container image definition
├── yamls/                 # Kubernetes manifests (create as needed)
│   ├── namespace.yaml
│   ├── deployment.yaml
│   └── service.yaml
└── README.md             # This file
```
