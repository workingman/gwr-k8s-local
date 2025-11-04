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

### 3. Install ingress-nginx controller

```bash
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/main/deploy/static/provider/kind/deploy.yaml
```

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

**Note:** The IP address pool (172.18.255.200-250) is within the kind Docker network range (172.18.0.0/16). This allows LoadBalancer services to receive external IPs that are accessible from your Mac.

## Verification

After running the three commands above, verify the cluster is ready:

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

# Check ingress-nginx is running
kubectl get pods -n ingress-nginx
# Should show: ingress-nginx-controller pod Running

# Check ingress-nginx service has EXTERNAL-IP
kubectl get svc -n ingress-nginx ingress-nginx-controller
# Should show: EXTERNAL-IP from the MetalLB pool (e.g., 172.18.255.200)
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
- IPAddressPool: 172.18.255.200-172.18.255.250
- L2Advertisement for ARP-based load balancing

### Ingress Components (Step 3)
- ingress-nginx-controller (deployment in ingress-nginx namespace)
- ingress-nginx-controller service (LoadBalancer with MetalLB IP)
- Webhook admission controllers

## Access

- **kubectl:** Automatically configured via kubeconfig
- **Ingress:** http://localhost (port 80) and https://localhost (port 443)
- **LoadBalancer Services:** Accessible via assigned MetalLB IPs (e.g., http://172.18.255.200)
  - These IPs are only accessible from your Mac (same Docker network as kind nodes)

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
