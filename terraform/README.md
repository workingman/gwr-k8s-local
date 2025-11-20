# GKE Cluster Terraform Configuration

This directory contains Terraform configuration to create a cost-optimized GKE (Google Kubernetes Engine) cluster.

## Prerequisites

1. **Google Cloud SDK** installed and configured:
   ```bash
   # Install (macOS)
   brew install google-cloud-sdk

   # Login
   gcloud auth login
   gcloud auth application-default login

   # Set project
   gcloud config set project dgbi-projects
   ```

2. **Terraform** installed:
   ```bash
   brew install terraform
   ```

3. **Enable required APIs** in GCP:
   ```bash
   gcloud services enable container.googleapis.com
   gcloud services enable compute.googleapis.com
   ```

## Cluster Configuration

- **Name**: gwr-prod-gke
- **Location**: northamerica-northeast1-a (Montreal - cheapest Canada region)
- **Node Type**: e2-micro (2 vCPU, 1GB RAM) with Spot VMs
- **Node Pool**: Autoscaling (0-3 nodes)
- **Disk**: 10GB standard persistent disk per node
- **Network**: Custom VPC with secondary ranges for pods/services

### Cost-Saving Features

1. **Spot VMs**: Up to 91% cheaper than regular nodes (can be interrupted)
2. **Zonal cluster**: Cheaper than regional
3. **Autoscaling to 0**: Scale down completely when not in use
4. **Small machine type**: e2-micro (~$7/month per node)
5. **Minimal disk**: 10GB standard disks

### Estimated Costs

- **Control plane**: ~$0.10/hour (~$73/month) - always running
- **Per node**: ~$7/month for e2-micro Spot VM (when running)
- **Storage**: ~$0.40/month per 10GB persistent disk
- **Networking**: Variable (ingress/egress charges)

**Example**: 1 node running 8 hours/day = ~$73 + $2 = **~$75/month**

## Initial Setup

1. **Initialize Terraform**:
   ```bash
   cd terraform
   terraform init
   ```

2. **Review the plan**:
   ```bash
   terraform plan
   ```

3. **Create the cluster**:
   ```bash
   terraform apply
   ```
   This takes 5-10 minutes. You'll be prompted to confirm.

4. **Get credentials and connect**:
   ```bash
   # Terraform outputs the command, or run:
   terraform output -raw get_credentials_command | bash

   # Verify connection
   kubectl get nodes
   ```

## Daily Usage

### Start a Practice Session

```bash
# From project root
./scripts/gke-launch.sh
```

This starts 1 node. Cluster Autoscaler will automatically add more nodes (up to 3) if your workloads need them.

### Check Current Context

```bash
./scripts/current-context.sh
```

### Switch Between Clusters

```bash
# Switch to GKE
./scripts/gke-connect.sh

# Switch to local kind
./scripts/kind-connect.sh
```

### End Practice Session (Save Money)

```bash
./scripts/gke-shutdown.sh
```

This scales to 0 nodes. Control plane charges continue (~$73/month).

## Autoscaling Behavior

### Cluster Autoscaler (Node-level)

- **Scales UP**: When pods can't be scheduled due to insufficient resources
- **Scales DOWN**: When nodes are underutilized for 10+ minutes
- **Range**: 0-3 nodes (configured in `variables.tf`)

Example:
```bash
# Start with 1 node
./scripts/gke-launch.sh

# Deploy workload that needs 2 nodes
kubectl apply -f my-app.yaml

# Cluster Autoscaler automatically adds a 2nd node
# Wait ~60 seconds, then check:
kubectl get nodes
```

### HPA (Pod-level)

HPA is enabled for scaling pods based on CPU/memory:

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

## Monitoring

GKE includes built-in monitoring (Cloud Monitoring):

```bash
# View in console
gcloud console workloads

# Check metrics
kubectl top nodes
kubectl top pods -A
```

## Modify Configuration

Edit `variables.tf` to change:
- Node count
- Machine type
- Autoscaling limits
- Disk size

Then apply changes:
```bash
terraform plan
terraform apply
```

## Complete Teardown

To delete everything and stop all charges:

```bash
cd terraform
terraform destroy
```

This will:
- Delete the GKE cluster
- Delete the VPC and subnets
- Stop all charges

**Note**: This cannot be undone. Persistent volumes will be deleted.

## Troubleshooting

### "ERROR: (gcloud.container.clusters.get-credentials) NOT_FOUND"

The cluster doesn't exist yet. Run `terraform apply` first.

### "ERROR: (gcloud.container.clusters.resize) FAILED_PRECONDITION"

The cluster might be updating. Wait a few minutes and try again.

### Nodes not scaling up

1. Check autoscaling is enabled:
   ```bash
   gcloud container node-pools describe gwr-prod-gke-node-pool \
     --cluster=gwr-prod-gke \
     --location=northamerica-northeast1-a
   ```

2. Check if pods have resource requests:
   ```bash
   kubectl describe pod <pod-name>
   ```

   Cluster Autoscaler only scales based on pod resource requests, not actual usage.

3. Check autoscaler events:
   ```bash
   kubectl get events --all-namespaces | grep -i autoscal
   ```

### High costs

1. Check running nodes:
   ```bash
   kubectl get nodes
   ```

2. Scale down if not needed:
   ```bash
   ./scripts/gke-shutdown.sh
   ```

3. Check for persistent load balancers:
   ```bash
   kubectl get svc --all-namespaces -o wide
   ```

   Each LoadBalancer service costs ~$18/month.

## Files

- `provider.tf` - Terraform and Google Cloud provider configuration
- `variables.tf` - Configurable variables (node count, machine type, etc.)
- `main.tf` - GKE cluster, VPC, and node pool resources
- `outputs.tf` - Useful outputs after apply (credentials command, etc.)
