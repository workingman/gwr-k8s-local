# Kubernetes Cluster Recreation Runbook

## Overview

This document contains the complete procedure to recreate the `gwr-prod` Kubernetes cluster from scratch using kind (Kubernetes in Docker).

## Prerequisites

- Docker Desktop running
- `kind` installed
- `kubectl` installed

## Cluster Specification

- **Name:** gwr-prod
- **Architecture:** 4-node cluster
  - 1 control-plane node (with ingress port mappings)
  - 3 worker nodes
- **LoadBalancer:** MetalLB (IP pool: 172.18.255.200-250)
- **Ingress:** nginx-ingress-controller
- **External Access:** Ports 80 and 443 mapped to localhost
- **Persistent Storage:** Host path mount at `/Users/gwr/dev/k8s/persistent-storage` → `/mnt/data` in all nodes

## Recreation Steps

### 0. Create persistent storage directory (first time only)

```bash
mkdir -p /Users/gwr/dev/k8s/persistent-storage
```

This directory will be mounted into all cluster nodes, allowing applications to store data that survives cluster deletion.

### 1. Create the kind cluster

```bash
kind create cluster --name gwr-prod --config kind-config.yaml
```

### 2. Install MetalLB (LoadBalancer support)

```bash
kubectl apply -f https://raw.githubusercontent.com/metallb/metallb/v0.14.8/config/manifests/metallb-native.yaml
```

Wait for MetalLB to be ready:

```bash
kubectl wait --namespace metallb-system \
  --for=condition=ready pod \
  --selector=app=metallb \
  --timeout=90s
```

Apply MetalLB configuration:

```bash
kubectl apply -f metallb-config.yaml
```

**Why this is needed:** kind doesn't provide LoadBalancer support by default. Services with `type: LoadBalancer` will stay in `Pending` state forever without MetalLB. MetalLB provides LoadBalancer IPs from the configured pool (172.18.255.200-250), making your YAMLs platform-independent between kind and cloud providers like GKE.

### 3. Install ingress-nginx controller

```bash
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/main/deploy/static/provider/kind/deploy.yaml
```

Wait for ingress-nginx to be ready:

```bash
kubectl wait --namespace ingress-nginx \
  --for=condition=ready pod \
  --selector=app.kubernetes.io/component=controller \
  --timeout=90s
```

Ensure ingress-nginx runs on control-plane node (required for extraPortMappings to work):

```bash
kubectl patch deployment -n ingress-nginx ingress-nginx-controller \
  --type='json' \
  -p='[{"op": "add", "path": "/spec/template/spec/nodeSelector", "value": {"ingress-ready": "true"}}]'
```

**Why this is needed:** The extraPortMappings in kind-config.yaml only forward `localhost:80/443` to the control-plane node. The ingress-nginx pod must run on that node (which has the `ingress-ready=true` label) to receive traffic from your Mac.

Wait for the patched deployment to be ready:

```bash
kubectl wait --namespace ingress-nginx \
  --for=condition=ready pod \
  --selector=app.kubernetes.io/component=controller \
  --timeout=90s
```

### 4. Install metrics-server (optional, for resource monitoring)

```bash
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml
```

Patch metrics-server to work with kind's self-signed certificates:

```bash
kubectl patch deployment metrics-server -n kube-system --type='json' \
  -p='[{"op": "add", "path": "/spec/template/spec/containers/0/args/-", "value": "--kubelet-insecure-tls"}]'
```

Wait for metrics-server to be ready:

```bash
kubectl wait --namespace kube-system \
  --for=condition=ready pod \
  --selector=k8s-app=metrics-server \
  --timeout=90s
```

**Why this is useful:** Metrics-server enables `kubectl top nodes` and `kubectl top pods` commands, which show actual CPU and memory usage (not just requests/limits). This is essential for troubleshooting performance issues and right-sizing resource requests.

That's it! The cluster infrastructure is now ready.

## Configuration Files

### kind-config.yaml

```yaml
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
networking:
  podSubnet: "10.244.0.0/16"
  serviceSubnet: "10.96.0.0/12"
nodes:
- role: control-plane
  extraMounts:
  - hostPath: /Users/gwr/dev/k8s/persistent-storage
    containerPath: /mnt/data
  kubeadmConfigPatches:
  - |
    kind: InitConfiguration
    nodeRegistration:
      kubeletExtraArgs:
        node-labels: "ingress-ready=true"
  extraPortMappings:
  - containerPort: 80
    hostPort: 80
    protocol: TCP
  - containerPort: 443
    hostPort: 443
    protocol: TCP
- role: worker
  extraMounts:
  - hostPath: /Users/gwr/dev/k8s/persistent-storage
    containerPath: /mnt/data
- role: worker
  extraMounts:
  - hostPath: /Users/gwr/dev/k8s/persistent-storage
    containerPath: /mnt/data
- role: worker
  extraMounts:
  - hostPath: /Users/gwr/dev/k8s/persistent-storage
    containerPath: /mnt/data
```

### metallb-config.yaml

```yaml
apiVersion: metallb.io/v1beta1
kind: IPAddressPool
metadata:
  name: example-pool
  namespace: metallb-system
spec:
  addresses:
  - 172.18.255.200-172.18.255.250
---
apiVersion: metallb.io/v1beta1
kind: L2Advertisement
metadata:
  name: example-l2
  namespace: metallb-system
spec:
  ipAddressPools:
  - example-pool
```

## Verification

After running the installation steps above, verify the cluster is ready:

```bash
# Check cluster context
kubectl config current-context
# Should show: kind-gwr-prod, if not then run "kubectl cluster-info --context kind-gwr-prod"

# Check all nodes are Ready
kubectl get nodes
# Should show: 4 nodes, all Ready

# Check MetalLB is running
kubectl get pods -n metallb-system
# Should show: controller and speaker pods Running

# Check MetalLB IP pool
kubectl get ipaddresspool -n metallb-system
# Should show: example-pool with IP range 172.18.255.200-172.18.255.250

# Check ingress-nginx is running
kubectl get pods -n ingress-nginx
# Should show: ingress-nginx-controller pod Running

# Check ingress-nginx service (should get LoadBalancer IP from MetalLB)
kubectl get svc -n ingress-nginx ingress-nginx-controller
# Should show: LoadBalancer with EXTERNAL-IP from MetalLB pool (172.18.255.x)

# Check metrics-server (if installed)
kubectl get pods -n kube-system -l k8s-app=metrics-server
# Should show: metrics-server pod Running

# Test metrics (wait 30-60 seconds after installation for metrics to collect)
kubectl top nodes
kubectl top pods -A
# Should show: CPU and memory usage for nodes and pods
```

## What Gets Created

### Nodes
- `gwr-prod-control-plane` (172.18.0.x)
- `gwr-prod-worker` (172.18.0.x)
- `gwr-prod-worker2` (172.18.0.x)
- `gwr-prod-worker3` (172.18.0.x)

### Network Configuration
- **Docker Network:** 172.18.0.0/16 (kind bridge network, Docker-managed)
- **Pod Network:** 10.244.0.0/16 (explicitly configured, managed by kindnetd CNI)
- **Service Network:** 10.96.0.0/12 (explicitly configured, ClusterIP range)
- **LoadBalancer IP Pool:** 172.18.255.200-250 (MetalLB managed)

### System Components (Automatic)
- etcd
- kube-apiserver
- kube-controller-manager
- kube-scheduler
- coredns (2 replicas)
- kindnet CNI (DaemonSet)
- kube-proxy (DaemonSet)
- local-path-provisioner (storage)

### MetalLB Components (Step 2)
- metallb-controller (deployment in metallb-system namespace)
- metallb-speaker (DaemonSet in metallb-system namespace)
- IPAddressPool (172.18.255.200-250)
- L2Advertisement (layer 2 mode)
- Provides LoadBalancer support for Services

### Ingress Components (Step 3)
- ingress-nginx-controller (deployment in ingress-nginx namespace)
- ingress-nginx-controller service (LoadBalancer type, gets IP from MetalLB)
- Webhook admission controllers

### Metrics Components (Step 4, Optional)
- metrics-server (deployment in kube-system namespace)
- Enables `kubectl top` commands for resource monitoring

## Access

- **kubectl:** Automatically configured via kubeconfig
- **Ingress:** http://localhost (port 80) and https://localhost (port 443)
  - Use `/etc/hosts` to map application hostnames to `127.0.0.1` (e.g., `127.0.0.1 n8n.local`)
  - Traffic flows: Browser → localhost:80 → kind node:80 (via extraPortMappings) → ingress-nginx → services → pods

## Persistent Storage

### Overview

The cluster is configured with a host path mount that allows applications to persist data across cluster deletions. The directory `/Users/gwr/dev/k8s/persistent-storage` on your Mac is mounted to `/mnt/data` inside all cluster nodes.

### Using Persistent Storage in Applications

For applications that need persistent storage (e.g., n8n workflows, databases), configure them to use a PersistentVolume with a `hostPath` type pointing to `/mnt/data`.

**Example PersistentVolume:**

```yaml
apiVersion: v1
kind: PersistentVolume
metadata:
  name: app-pv
spec:
  capacity:
    storage: 10Gi
  accessModes:
    - ReadWriteOnce
  hostPath:
    path: /mnt/data/app-name
    type: DirectoryOrCreate
```

**Example PersistentVolumeClaim:**

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: app-pvc
  namespace: app-namespace
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 10Gi
```

### Data Protection Strategy

1. **Host Path Mount** - Primary data lives in `/Users/gwr/dev/k8s/persistent-storage`
   - Survives cluster deletion and recreation
   - Backed up by Time Machine (if enabled)
   - Accessible directly from your Mac for inspection/backup

2. **Git-Based Backups** (Recommended for workflows/configs)
   - Periodically export application data (e.g., n8n workflows) to JSON/YAML
   - Commit exports to git for version control
   - Provides change history and easy rollback

3. **Important Notes**
   - The persistent storage directory is shared across all nodes (same directory mounted on each)
   - Only use `ReadWriteOnce` access mode with `hostPath` to avoid conflicts
   - For multi-instance applications, ensure proper file locking or use separate subdirectories
   - Regular backups of `/Users/gwr/dev/k8s/persistent-storage` are recommended

### Backup Example

```bash
# Manual backup of persistent storage
tar -czf ~/backups/k8s-storage-$(date +%Y%m%d).tar.gz /Users/gwr/dev/k8s/persistent-storage

# View what's stored
ls -lah /Users/gwr/dev/k8s/persistent-storage
```

## Cluster Deletion

To delete the cluster:

```bash
kind delete cluster --name gwr-prod
```

---

# GKE Cluster Setup (Google Cloud)

## Overview

This section documents the GKE (Google Kubernetes Engine) cluster setup as a cloud alternative to the local kind cluster. The GKE cluster provides a production-like environment for practicing Kubernetes in the cloud.

## Cluster Specification

- **Name:** gwr-prod-gke
- **Location:** northamerica-northeast1-a (Montreal, Canada)
- **Node Type:** e2-micro (2 vCPU, 1GB RAM) Spot VMs
- **Autoscaling:** 0-3 nodes
- **Management:** Terraform for infrastructure as code
- **Cost:** ~$75/month with 1 node running 8 hours/day

## Prerequisites

1. Google Cloud SDK installed:
   ```bash
   brew install google-cloud-sdk
   gcloud auth login
   gcloud auth application-default login
   gcloud config set project dgbi-projects
   ```

2. Enable required APIs:
   ```bash
   gcloud services enable container.googleapis.com compute.googleapis.com
   ```

3. Terraform installed:
   ```bash
   brew install terraform
   ```

## Initial Setup (One-Time)

```bash
# Initialize and create cluster
cd terraform
terraform init
terraform plan
terraform apply

# This takes 5-10 minutes
# Cost: ~$73/month for control plane + ~$7/month per node
```

### Install nginx-ingress-controller

After cluster creation, install nginx-ingress for cost-effective external access:

```bash
# 1. Install nginx-ingress
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/controller-v1.11.0/deploy/static/provider/cloud/deploy.yaml

# 2. Add ARM64 tolerations (for t2a nodes)
kubectl patch deployment ingress-nginx-controller -n ingress-nginx --type='json' \
  -p='[{"op": "add", "path": "/spec/template/spec/tolerations", "value": [{"key": "kubernetes.io/arch", "operator": "Equal", "value": "arm64", "effect": "NoSchedule"}]}]'

# 3. Fix admission webhook jobs for ARM64
kubectl delete job ingress-nginx-admission-create ingress-nginx-admission-patch -n ingress-nginx
kubectl apply -f nginx-ingress-admission-jobs-arm64.yaml

# 4. Wait for nginx-ingress to be ready
kubectl wait --namespace ingress-nginx \
  --for=condition=ready pod \
  --selector=app.kubernetes.io/component=controller \
  --timeout=120s

# 5. (Optional) Create and assign a static IP for DNS stability
# Without this, the IP is ephemeral and changes if nginx-ingress is deleted
gcloud compute addresses create nginx-ingress-ip --region=us-central1

# Get the static IP
gcloud compute addresses describe nginx-ingress-ip --region=us-central1 --format="value(address)"

# Assign the static IP to nginx-ingress
kubectl patch svc ingress-nginx-controller -n ingress-nginx -p '{"spec":{"loadBalancerIP":"STATIC_IP_HERE"}}'

# 6. Get the external IP (this is the ONLY LoadBalancer you'll pay for)
kubectl get svc -n ingress-nginx ingress-nginx-controller
# EXTERNAL-IP is your single entry point for all apps (~$18/month)
# Use this IP for DNS A records (e.g., *.dgbi.ca -> EXTERNAL-IP)
```

**Why nginx-ingress?**
- Single LoadBalancer (~$18/month) shared by all applications
- Without it: Each app's LoadBalancer Service costs $18/month
- Platform-independent: Same setup as kind (both use nginx-ingress)
- All apps route via Ingress resources with hostname-based routing

## Daily Workflow

### Starting a Practice Session

```bash
# Launch cluster (starts with 1 node)
./scripts/gke-launch.sh

# Cluster Autoscaler will add nodes (up to 3) as needed
```

### Checking Current Cluster

```bash
./scripts/current-context.sh
```

Shows whether you're connected to kind (local) or GKE (cloud).

### Switching Between Clusters

```bash
# Switch to GKE
./scripts/gke-connect.sh

# Switch back to kind
./scripts/kind-connect.sh
```

### Ending Practice Session (Cost Savings)

```bash
# Scale to 0 nodes (saves ~$7/month per node)
./scripts/gke-shutdown.sh

# Control plane continues running (~$73/month)
```

## Autoscaling Behavior

### Cluster Autoscaler (Node-Level)

The GKE cluster automatically scales nodes based on workload:

- **Scales UP**: When pods can't be scheduled due to insufficient resources
- **Scales DOWN**: When nodes are underutilized for 10+ minutes
- **Range**: 0-3 nodes

**Example Workflow:**
```bash
# Start with 1 node
./scripts/gke-launch.sh

# Deploy workload requiring 2 nodes
kubectl apply -f apps/stress-test-app/yamls/

# Cluster Autoscaler automatically adds nodes
# Watch it happen:
watch kubectl get nodes

# Remove workload
kubectl delete namespace stress-test

# Nodes automatically scale down after ~10 minutes
```

**Important**: Cluster Autoscaler scales based on pod **resource requests**, not actual usage. Ensure your deployments specify requests:

```yaml
resources:
  requests:
    cpu: 100m
    memory: 128Mi
  limits:
    cpu: 200m
    memory: 256Mi
```

### HPA (Pod-Level)

Horizontal Pod Autoscaler is enabled for scaling pods based on CPU/memory metrics. See `apps/stress-test-app/yamls/06-hpa.yaml` for an example.

## Monitoring

GKE includes built-in monitoring via Cloud Monitoring:

```bash
# Check node and pod metrics
kubectl top nodes
kubectl top pods -A

# View in Google Cloud Console
gcloud console workloads
```

## Cost Management

### Understanding Costs

| Component | Cost | When Charged |
|-----------|------|--------------|
| Control Plane | ~$0.10/hour (~$73/month) | Always (when cluster exists) |
| e2-micro Spot VM | ~$0.0035/hour (~$2.50/month) | Per node, when running |
| Persistent Disk | ~$0.04/GB/month | Per disk, always |
| Load Balancer | ~$18/month | Per Ingress with external IP |
| Network Egress | Variable | When downloading data |

### Cost-Saving Strategies

1. **Scale to 0 nodes** between sessions:
   ```bash
   ./scripts/gke-shutdown.sh
   ```

2. **Destroy cluster** when not using for extended periods:
   ```bash
   cd terraform
   terraform destroy
   # Recreate later with: terraform apply
   ```

3. **Avoid LoadBalancer services**:
   - Use `type: ClusterIP` instead
   - Use `kubectl port-forward` for testing
   - Use Ingress sparingly (each costs ~$18/month)

4. **Monitor spending**:
   ```bash
   # View current charges in Cloud Console
   open "https://console.cloud.google.com/billing"
   ```

## Differences from Kind Cluster

| Feature | Kind (Local) | GKE (Cloud) |
|---------|-------------|-------------|
| **Cost** | Free | ~$75-150/month |
| **Access** | localhost:80/443 | Real external IPs |
| **Ingress** | nginx-ingress | Google Cloud Load Balancer |
| **Storage** | hostPath mounts | GCE Persistent Disks |
| **Networking** | Docker network | VPC with Cloud NAT |
| **Monitoring** | metrics-server | Cloud Monitoring (richer) |
| **Reliability** | Local only | Highly available |
| **Node Types** | Docker containers | Real VMs |

## Persistent Storage in GKE

Unlike kind's hostPath mounts, GKE uses GCE Persistent Disks:

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: my-pvc
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 10Gi
  storageClassName: standard  # Uses GCE PD standard disks
```

GKE automatically provisions persistent disks. No manual PV creation needed.

**Storage Classes Available:**
- `standard` - Standard persistent disk (HDD, cheapest)
- `standard-rwo` - Regional standard disk (replicated)
- `premium-rwo` - Regional SSD disk (faster, more expensive)

## Deploying Applications to GKE

Most of your existing YAML files will work on GKE with minimal changes:

1. **Remove hostPath volumes** - use PVCs instead
2. **Check Ingress annotations** - GKE uses different ingress class
3. **Adjust resource requests** - e2-micro has limited resources

Example: Deploying n8n to GKE:

```bash
# Switch to GKE
./scripts/gke-connect.sh

# Create namespace
kubectl apply -f apps/n8n/1-namespace.yaml

# Update PV to use PVC (GKE auto-provisions)
# Edit apps/n8n/2-pv.yaml or skip and use dynamic provisioning

kubectl apply -f apps/n8n/3-pvc.yaml
kubectl apply -f apps/n8n/4-deployment.yaml
kubectl apply -f apps/n8n/5-service.yaml

# For Ingress, use GKE ingress class
kubectl apply -f apps/n8n/6-ingress.yaml
```

## Troubleshooting

### Nodes not scaling up

Check autoscaler events:
```bash
kubectl get events --all-namespaces | grep -i autoscal
```

Ensure pods have resource requests:
```bash
kubectl describe pod <pod-name> | grep -A 5 Requests
```

### High unexpected costs

Check for:
```bash
# Running nodes
kubectl get nodes

# LoadBalancer services (each costs ~$18/month)
kubectl get svc --all-namespaces | grep LoadBalancer

# Persistent volumes
kubectl get pv
```

### Can't connect to cluster

Re-fetch credentials:
```bash
./scripts/gke-connect.sh
```

Or manually:
```bash
gcloud container clusters get-credentials gwr-prod-gke \
  --location=northamerica-northeast1-a \
  --project=dgbi-projects
```

## Complete Teardown

To delete the cluster and stop all charges:

```bash
cd terraform
terraform destroy
```

This deletes:
- GKE cluster
- Node pools
- VPC and subnets
- All persistent disks

**Warning**: This cannot be undone.

## Next Steps (Not Yet Implemented)

- [ ] Tailscale funnel integration for external access (see ../pop/framework/SESSION_NOTES.md)
- [ ] Application deployments
- [ ] Monitoring setup
- [ ] Backup/restore procedures

## Notes

- The cluster itself is ephemeral, but data in `/Users/gwr/dev/k8s/persistent-storage` survives cluster deletion
- Application data not stored in persistent volumes will be lost when the cluster is deleted
- Images must be loaded into kind using `kind load docker-image <image> --name gwr-prod`
- For production use cases, consider managed Kubernetes services (EKS, GKE, AKS)
- The persistent storage setup is suitable for local development only, not production
