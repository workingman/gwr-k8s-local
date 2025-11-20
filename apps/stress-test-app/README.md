# Stress Test App - Kustomize Deployment

This app demonstrates platform-independent Kubernetes deployments using Kustomize for environment management.

## Structure

```
stress-test-app/
├── base/                           # Base manifests (environment-agnostic)
│   ├── 01-namespace.yaml
│   ├── 02-serviceaccount.yaml
│   ├── 03-rbac.yaml
│   ├── 04-controller-deployment.yaml
│   ├── 05-worker-deployment.yaml
│   ├── 06-hpa.yaml
│   ├── 07-services.yaml          # ClusterIP (routes via nginx-ingress)
│   ├── 08-ingress.yaml            # nginx ingress, no host specified
│   └── kustomization.yaml
└── overlays/
    ├── dev/                        # Development environment (kind cluster)
    │   ├── kustomization.yaml
    │   └── ingress-patch.yaml      # Sets host: stress-test.local
    └── prod/                       # Production environment (GKE cluster)
        ├── kustomization.yaml
        └── ingress-patch.yaml      # Sets host: stress-test.dgbi.ca
```

## Prerequisites

- **Infrastructure:** nginx-ingress-controller installed on cluster
- **Image:** workingman/stress-test-app:latest pushed to Docker Hub
- **DNS (prod):** A record for stress-test.dgbi.ca pointing to nginx-ingress IP

## Deployment

### Development (kind cluster)

```bash
# Switch to kind context
./scripts/kind-connect.sh

# Deploy
kubectl apply -k apps/stress-test-app/overlays/dev

# Access via /etc/hosts
echo "127.0.0.1 stress-test.local" | sudo tee -a /etc/hosts

# Visit: http://stress-test.local/
```

### Production (GKE cluster)

```bash
# Switch to GKE context
./scripts/gke-connect.sh

# Deploy
kubectl apply -k apps/stress-test-app/overlays/prod

# Ensure DNS is set
# stress-test.dgbi.ca A 34.60.163.99

# Visit: http://stress-test.dgbi.ca/
```

## Preview Before Deploying

```bash
# See what will be deployed (dev)
kubectl kustomize apps/stress-test-app/overlays/dev

# See what will be deployed (prod)
kubectl kustomize apps/stress-test-app/overlays/prod
```

## Key Differences Between Environments

| Aspect | Dev (kind) | Prod (GKE) |
|--------|-----------|------------|
| **Hostname** | stress-test.local | stress-test.dgbi.ca |
| **DNS** | /etc/hosts | Real A record |
| **Access** | localhost:80 | nginx-ingress LoadBalancer |
| **Cost** | Free | ~$18/month (shared nginx) |

## Features

- **HPA:** Scales worker pods from 1-5 based on CPU/memory
- **ARM64:** Tolerations included for ARM nodes
- **Platform-independent:** Same base YAMLs work on both clusters
- **Cost-optimized:** Uses ClusterIP + shared nginx-ingress LoadBalancer

## Testing HPA

1. Access the controller UI
2. Select a worker pod
3. Click "100% CPU" or "1000 MB" memory buttons
4. Watch HPA scale up:
   ```bash
   kubectl get hpa -n practice -w
   ```
5. Release load, watch scale down after ~60 seconds

## Cleanup

```bash
kubectl delete namespace practice
```

## Notes

- Base YAMLs should never have environment-specific config
- Use overlays for hostname, replica count, resource limits
- Both environments use ingressClassName: nginx
- Controller pod has a caching bug - restart if showing stale pods
