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
- **Ingress:** nginx-ingress-controller
- **External Access:** Ports 80 and 443 mapped to localhost

## Recreation Steps

### 1. Create the kind cluster

```bash
kind create cluster --name gwr-prod --config kind-config.yaml
```

### 2. Install ingress-nginx controller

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
- role: worker
- role: worker
```

## Verification

After running the two commands above, verify the cluster is ready:

```bash
# Check cluster context
kubectl config current-context
# Should show: kind-gwr-prod

# Check all nodes are Ready
kubectl get nodes
# Should show: 4 nodes, all Ready

# Check ingress-nginx is running
kubectl get pods -n ingress-nginx
# Should show: ingress-nginx-controller pod Running

# Check ingress-nginx service
kubectl get svc -n ingress-nginx
# Should show: ingress-nginx-controller service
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

### Ingress Components (Step 2)
- ingress-nginx-controller (deployment in ingress-nginx namespace)
- ingress-nginx-controller service
- Webhook admission controllers

## Access

- **kubectl:** Automatically configured via kubeconfig
- **Ingress:** http://localhost (port 80) and https://localhost (port 443)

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

- The cluster is ephemeral - all data is lost when deleted
- Images must be loaded into kind using `kind load docker-image <image> --name gwr-prod`
- For production use cases, consider managed Kubernetes services (EKS, GKE, AKS)
