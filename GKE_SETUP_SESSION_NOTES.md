# GKE Setup Session Notes - 2025-11-09

## 🎯 Mission Accomplished

Successfully migrated from local kind cluster to Google Cloud GKE cluster with cost optimization and autoscaling.

## 📋 What We Built

### Infrastructure Created
- **Project:** dgbi-projects (consolidated project)
- **Cluster:** gwr-prod-gke
- **Location:** us-central1-a (Iowa, USA)
- **Node Type:** t2a-standard-1 (ARM-based, 1 vCPU, 4GB RAM)
- **Autoscaling:** 0-3 nodes
- **Networking:** VPC-native with alias IPs
- **Disk Size:** 15GB per node (ARM images need 12GB minimum)

### Files Created/Modified

**Terraform Configuration:**
- `terraform/provider.tf` - Google Cloud provider
- `terraform/variables.tf` - Configuration variables
- `terraform/main.tf` - VPC, subnet, GKE cluster, node pool
- `terraform/outputs.tf` - Cluster connection info
- `terraform/README.md` - Setup and usage guide
- `terraform/SETUP_SUMMARY.md` - Quick reference
- `terraform/gke-architecture.html` - Interactive architecture diagrams
- `terraform/terraform-graph.html` - Terraform resource dependency graphs
- `terraform/networking-explained.md` - VPC-native networking deep dive
- `terraform/nat-and-routing.md` - NAT behavior explanation

**Helper Scripts:**
- `scripts/gke-launch.sh` - Start cluster (1 node, autoscales)
- `scripts/gke-shutdown.sh` - Scale to 0 nodes (save money)
- `scripts/gke-connect.sh` - Switch kubectl to GKE
- `scripts/kind-connect.sh` - Switch kubectl to kind
- `scripts/current-context.sh` - Check current cluster

**Documentation:**
- Updated `RUNBOOK.md` with complete GKE section
- Updated `.gitignore` for Terraform state files

## 🐛 Issues Encountered and Fixed

### 1. Project Billing Quota Limit
**Problem:** New account had 5-project billing limit
**Solution:**
- Deleted empty `gwr-k8s-infra` project
- Created consolidated `dgbi-projects` project
- Detached billing from `aipop-474621` to free quota

### 2. Montreal Zone Stockout (30+ minutes stuck)
**Problem:**
```
GCE_STOCKOUT: The zone 'northamerica-northeast1-a' does not have enough
resources available to fulfill the request.
```
**Solution:** Moved to us-central1-a (Iowa)

### 3. E2 Machine Type Quota Blocked
**Problem:** New projects have E2_CPUS quota = 0
**Solution:** Switched to T2A (ARM) which had 248 CPU quota available

### 4. Spot VM Quota Too Low
**Problem:** PREEMPTIBLE_CPUS quota = 1 (needed 2 for e2-micro)
**Solution:** Disabled Spot VMs, using regular VMs instead

### 5. ARM Image Disk Size Too Small
**Problem:**
```
Disk cannot be smaller than the chosen image 'gke-1335-gke1201000-cos-arm64'
(12.0 GB). Was: 10GB
```
**Solution:** Increased disk_size_gb from 10 to 15 GB

### 6. Missing GKE Auth Plugin
**Problem:** kubectl couldn't connect to cluster
**Solution:** Installed `gke-gcloud-auth-plugin`

## 💰 Cost Analysis

### Expected Costs (with FREE TIER!)
- **Control plane:** $0/month (first zonal cluster is FREE)
- **1 × t2a-standard-1 node:** ~$5-6/month
- **3 × t2a-standard-1 nodes (max):** ~$15-18/month
- **Scaled to 0 nodes:** $0/month

### Cost Comparison
| Scenario | Monthly Cost |
|----------|--------------|
| 1 node, 24/7 | ~$5-6 |
| 1 node, 8hrs/day | ~$2 |
| 3 nodes, 24/7 | ~$15-18 |
| Scaled to 0 | $0 |

**vs. Original e2-micro estimate:** $73 + $7 = $80/month (WRONG - we get free tier!)

## 🔧 Current Configuration

### Cluster Specs
```yaml
Project: dgbi-projects
Cluster: gwr-prod-gke
Location: us-central1-a (zonal)
Kubernetes: 1.33.5-gke.1201000

Node Pool:
  Name: gwr-prod-gke-node-pool
  Machine: t2a-standard-1 (ARM64)
  vCPUs: 1
  RAM: 4GB
  Disk: 15GB pd-standard
  Autoscaling: 0-3 nodes
  Spot: false (regular VMs)

Networking:
  VPC: gwr-prod-gke-vpc
  Subnet: gwr-prod-gke-subnet
  Primary Range: 10.0.0.0/24 (nodes)
  Pod Range: 10.244.0.0/16 (alias IPs)
  Service Range: 10.96.0.0/16 (ClusterIP)

Features:
  - VPC-native networking
  - Workload Identity
  - Cloud Monitoring + Managed Prometheus
  - Cloud Logging (system + workloads)
  - HPA enabled
  - HTTP Load Balancing enabled
  - Cluster Autoscaler (0-3 nodes)
  - Auto-repair: true
  - Auto-upgrade: true
```

### Autoscaling Behavior
- **Scales UP:** When pods can't be scheduled (based on resource requests)
- **Scales DOWN:** After 10+ minutes of low utilization
- **Based on:** Pod resource requests, NOT actual usage
- **Range:** 0-3 nodes

## 🚀 Quick Start Commands

### Daily Usage
```bash
# Start cluster for practice
./scripts/gke-launch.sh

# Check which cluster you're on
./scripts/current-context.sh

# View cluster status
kubectl get nodes
kubectl get pods -A

# Deploy apps
kubectl apply -f apps/my-app/

# Scale down to save money
./scripts/gke-shutdown.sh
```

### Terraform Management
```bash
# See current state
cd terraform
terraform show

# Make changes
vim variables.tf  # Edit config
terraform plan    # Preview changes
terraform apply   # Apply changes

# Complete teardown
terraform destroy
```

### Context Switching
```bash
# Switch to GKE
./scripts/gke-connect.sh

# Switch to kind
./scripts/kind-connect.sh

# Or manually
kubectl config use-context gke_dgbi-projects_us-central1-a_gwr-prod-gke
kubectl config use-context kind-gwr-prod
```

## 📊 Monitoring

```bash
# View node metrics
kubectl top nodes

# View pod metrics
kubectl top pods -A

# Watch autoscaling
watch kubectl get nodes

# Check autoscaler events
kubectl get events -A | grep -i autoscal

# Google Cloud Console
gcloud console workloads
```

## ⚠️ Important Notes for Deploying Apps

### ARM Compatibility
- Cluster uses ARM64 architecture (t2a = ARM-based Ampere Altra)
- Most container images work (multi-arch)
- Some images may need ARM-specific versions
- Check image tags: look for `arm64`, `aarch64`, or multi-platform support

### Storage Changes
- **No hostPath mounts** (unlike kind)
- Use PersistentVolumeClaims (GKE auto-provisions GCE Persistent Disks)
- Available storage classes:
  - `standard` - HDD (~$0.04/GB/month)
  - `premium-rwo` - SSD (more expensive)

### Ingress Changes
- **No nginx-ingress** (unlike kind)
- Use GKE Ingress (Google Cloud Load Balancer)
- Each Ingress costs ~$18/month
- Alternative: Use `kubectl port-forward` for testing

### Resource Requests Required
- Cluster Autoscaler scales based on **resource requests**
- ALWAYS specify requests in your deployments:
```yaml
resources:
  requests:
    cpu: 100m
    memory: 128Mi
  limits:
    cpu: 200m
    memory: 256Mi
```

### Network Access
- Pods have real VPC IP addresses (no NAT for pod-to-pod)
- LoadBalancer services get real external IPs (cost extra)
- Use ClusterIP and port-forward to save money

## 🔄 Next Steps for App Deployment

1. **Test with simple app first**
   ```bash
   kubectl run nginx --image=nginx --port=80
   kubectl expose pod nginx --type=ClusterIP --port=80
   kubectl port-forward pod/nginx 8080:80
   # Visit http://localhost:8080
   ```

2. **Deploy existing apps from apps/ directory**
   - Review YAML files for hostPath volumes
   - Add resource requests if missing
   - Test ARM compatibility
   - Consider using port-forward instead of Ingress

3. **Monitor costs**
   - Check Google Cloud Console billing
   - Watch node count with `kubectl get nodes`
   - Scale down when not using: `./scripts/gke-shutdown.sh`

4. **Optimize for ARM**
   - Use multi-arch images when possible
   - Test all apps work on ARM64
   - Update images if needed (check Docker Hub for arm64 tags)

## 📚 Key Learnings

1. **VPC-Native Networking is Powerful**
   - Pods are first-class VPC citizens
   - Direct routing, no NAT within VPC
   - Secondary IP ranges are parallel, not nested

2. **GKE Quotas Can Be Tricky**
   - New projects have very restrictive quotas
   - T2A (ARM) had better quota availability
   - Check quotas BEFORE choosing machine types

3. **ARM is Cost-Effective**
   - T2A significantly cheaper than x86
   - Good software compatibility
   - 248 CPU quota available vs 0 for E2

4. **Free Tier is Real**
   - First zonal cluster = $0 control plane
   - Makes GKE viable for learning/practice
   - Only pay for nodes when running

5. **Autoscaling Requires Planning**
   - Must specify resource requests
   - Cluster won't scale without pending pods
   - Can scale to 0 for maximum savings

## 🎓 Resources Created for Reference

- **Architecture Diagrams:** `terraform/gke-architecture.html`
- **Terraform Graph:** `terraform/terraform-graph.html`
- **VPC Networking:** `terraform/networking-explained.md`
- **NAT Behavior:** `terraform/nat-and-routing.md`
- **Setup Guide:** `terraform/README.md`
- **Quick Reference:** `terraform/SETUP_SUMMARY.md`
- **Main Runbook:** `RUNBOOK.md` (GKE section added)

## ✅ Status: READY FOR APP DEPLOYMENT

- Cluster: ✅ Running and healthy
- Context: ✅ kubectl configured
- Auth: ✅ gke-gcloud-auth-plugin installed
- Nodes: ✅ 1 node ready, can scale to 3
- Cost: ✅ ~$5-6/month (with free tier)
- Documentation: ✅ Complete

**Current kubectl context:** `gke_dgbi-projects_us-central1-a_gwr-prod-gke`

---

**Session Duration:** ~2 hours
**Token Usage:** 183k/200k (91%)
**Outcome:** Complete GKE cluster ready for Kubernetes practice 🎉
