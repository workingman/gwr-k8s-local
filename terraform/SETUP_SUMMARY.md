# GKE Cluster Setup Summary

## Overview

Complete GKE setup with cost optimization and easy cluster management for practicing Kubernetes in Google Cloud.

## Created Files

### Terraform Configuration (`terraform/`)
- `provider.tf` - Google Cloud provider setup
- `variables.tf` - Configuration variables (node count, machine type, region)
- `main.tf` - GKE cluster, VPC, node pool with **Cluster Autoscaler (0-3 nodes)**
- `outputs.tf` - Useful outputs after deployment
- `README.md` - Complete Terraform setup guide

### Helper Scripts (`scripts/`)
- `gke-launch.sh` - Start practice session (1 node, autoscales up as needed)
- `gke-shutdown.sh` - Stop cluster (0 nodes) to save money
- `gke-connect.sh` - Switch kubectl to GKE
- `kind-connect.sh` - Switch kubectl back to local kind
- `current-context.sh` - Check which cluster you're using
- `gke-scale-up.sh` / `gke-scale-down.sh` - Manual node scaling (if needed)

### Documentation
- `terraform/README.md` - Full setup and usage guide
- `RUNBOOK.md` - Updated with comprehensive GKE section
- `.gitignore` - Updated to exclude Terraform state files

## Key Features

### Cost-Optimized
- e2-micro Spot VMs (~$2.50/month per node when running)
- Cluster Autoscaler (0-3 nodes)
- Montreal region (cheapest in Canada)
- ~$75/month with 1 node running 8hrs/day

### Auto-Scaling
- **Cluster Autoscaler**: Automatically adds/removes nodes based on workload
- **HPA**: Pod-level autoscaling enabled
- Start with 1 node, scales up to 3 as needed

### Easy Context Switching
- Switch between kind (local) and GKE (cloud) with one command
- Always know which cluster you're using

## Getting Started

### 1. Set up Google Cloud (if not already done)

```bash
brew install google-cloud-sdk
gcloud auth login
gcloud auth application-default login
gcloud config set project dgbi-projects
gcloud services enable container.googleapis.com compute.googleapis.com
```

### 2. Create the cluster

```bash
cd terraform
terraform init
terraform apply
```

Takes 5-10 minutes, costs ~$73/month for control plane.

### 3. Daily workflow

```bash
# Start practice session
./scripts/gke-launch.sh

# Check which cluster you're using
./scripts/current-context.sh

# Deploy applications
kubectl apply -f apps/...

# Cluster Autoscaler will add nodes as needed (up to 3)
watch kubectl get nodes

# End session and save money
./scripts/gke-shutdown.sh
```

## Cost Breakdown

| Component | Cost | When Charged |
|-----------|------|--------------|
| Control Plane | ~$0.10/hour (~$73/month) | Always (when cluster exists) |
| e2-micro Spot VM | ~$0.0035/hour (~$2.50/month) | Per node, when running |
| Persistent Disk | ~$0.04/GB/month | Per disk, always |
| Load Balancer | ~$18/month | Per Ingress with external IP |

### Example Scenarios

- **1 node, 8 hours/day**: ~$73 + $2 = **~$75/month**
- **1 node, 24/7**: ~$73 + $2.50 = **~$75.50/month**
- **2 nodes, 24/7**: ~$73 + $5 = **~$78/month**
- **Scaled to 0**: **~$73/month** (control plane only)
- **Destroyed cluster**: **$0/month**

## How Autoscaling Works

### Cluster Autoscaler (Node-level)

1. Start with `./scripts/gke-launch.sh` (1 node)
2. Deploy workloads with resource requests
3. If pods can't be scheduled, Cluster Autoscaler adds nodes (up to 3)
4. If nodes are underutilized for 10+ minutes, they're removed
5. Scale to 0 with `./scripts/gke-shutdown.sh` when done

**Important**: Cluster Autoscaler scales based on pod **resource requests**, not actual usage. Always specify:

```yaml
resources:
  requests:
    cpu: 100m
    memory: 128Mi
  limits:
    cpu: 200m
    memory: 256Mi
```

### HPA (Pod-level)

HPA scales pods based on CPU/memory metrics. Example:

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: my-app-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: my-app
  minReplicas: 1
  maxReplicas: 10
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
```

## Switching Between Clusters

```bash
# Check current cluster
./scripts/current-context.sh

# Switch to GKE (cloud)
./scripts/gke-connect.sh

# Switch to kind (local)
./scripts/kind-connect.sh
```

## Differences from Kind

| Feature | Kind (Local) | GKE (Cloud) |
|---------|-------------|-------------|
| **Cost** | Free | ~$75-150/month |
| **Access** | localhost:80/443 | Real external IPs |
| **Ingress** | nginx-ingress | Google Cloud Load Balancer |
| **Storage** | hostPath mounts | GCE Persistent Disks |
| **Monitoring** | metrics-server | Cloud Monitoring |
| **Reliability** | Local only | Highly available |
| **Autoscaling** | Manual | Cluster Autoscaler + HPA |

## Cost-Saving Tips

1. **Scale to 0** between sessions: `./scripts/gke-shutdown.sh`
2. **Destroy cluster** when not using for weeks: `terraform destroy`
3. **Avoid LoadBalancer services** - use ClusterIP and port-forward
4. **Use Spot VMs** - already configured (up to 91% cheaper)
5. **Monitor spending** - check Google Cloud Console regularly

## Troubleshooting

### Nodes not scaling up
```bash
# Check autoscaler events
kubectl get events --all-namespaces | grep -i autoscal

# Ensure pods have resource requests
kubectl describe pod <pod-name> | grep -A 5 Requests
```

### High unexpected costs
```bash
# Check running nodes
kubectl get nodes

# Check for LoadBalancer services (each costs ~$18/month)
kubectl get svc --all-namespaces | grep LoadBalancer

# Check persistent volumes
kubectl get pv
```

### Can't connect to cluster
```bash
# Re-fetch credentials
./scripts/gke-connect.sh
```

## Complete Teardown

To delete everything and stop all charges:

```bash
cd terraform
terraform destroy
```

**Warning**: This cannot be undone. All data will be lost.

## Next Steps

- Deploy your applications to GKE
- Test Cluster Autoscaler with workload scaling
- Set up monitoring and alerting
- Configure cost budgets in Google Cloud Console
- Practice disaster recovery scenarios
