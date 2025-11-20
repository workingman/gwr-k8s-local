# Session Notes - November 10, 2025

## Session Summary

This session focused on:
1. Kubernetes HPA behavior and resource request optimization
2. OOMKilled pod debugging and monitoring gaps
3. Cluster shutdown and cost optimization
4. Planning Prometheus + Grafana installation

## Key Learnings

### HPA and Resource Requests
- **HPA uses pod CPU % of request, not node utilization**
  - Formula: `(Pod Actual CPU / Pod Request) × 100`
  - Node usage is irrelevant to HPA decisions
- **Discovered averaging problem with HPA:**
  - HPA averages across all replicas
  - Can't distinguish "5 pods at 20%" vs "2 pods at 50%, 3 at 0%"
  - Best for evenly-distributed workloads (HTTP requests, not bursty work)
- **Fixed scheduling issues:**
  - Reduced worker CPU request: 250m → 50m
  - Reason: System pods request ~500-700m per node but only use ~15m
  - This is standard K8s behavior (requests are guarantees, not usage)

### OOMKilled Debugging
- **Key finding: Kubernetes does NOT emit pod-level OOMKilled events**
  - Only stored in `pod.status.containerStatuses[].lastState.terminated.reason`
  - Lost when pod is deleted or restarts
  - GitHub issue #69676 documents this limitation
- **OOMKilling events exist at NODE level in default namespace:**
  ```bash
  kubectl get events --all-namespaces --field-selector reason=OOMKilling
  ```
- **Best practices:**
  - Check `kubectl get pod POD_NAME -o json | jq '.status.containerStatuses[0].lastState.terminated'` immediately when RESTARTS > 0
  - Use GKE logs: `gcloud logging read 'resource.type="k8s_node" AND "OOMKilling"'`
  - Install monitoring (Prometheus) for persistent tracking

### Prometheus Adoption
- **65% of K8s users run Prometheus** (industry standard)
- Running K8s without Prometheus in production is uncommon
- Provides visibility into:
  - Pod restarts and OOMKills (via kube_pod_container_status_terminated_reason)
  - Resource usage trends
  - HPA scaling decisions
  - Application performance

### Cost Optimization
- **GKE Free Tier:** First zonal cluster control plane is FREE ($74.40/month credit)
- **Current costs with cluster running (2x t2a-standard-1):**
  - Nodes: ~$36/month
  - LoadBalancer: ~$18/month
  - Static IP: ~$3.65/month
  - Control plane: $0 (free tier)
  - **Total: ~$58/month**
- **Costs while shut down:**
  - Control plane: $0 (free tier)
  - Static IP: ~$3.65/month
  - **Total: ~$3.65/month**

### Cluster Autoscaler Issue
- **Problem:** Autoscaler fights manual scale-down operations
- **Solution:** Disable autoscaling before scaling to 0
- **Scripts updated:** gke-shutdown.sh and gke-scale-down.sh now disable autoscaling first

## Current Infrastructure State

### Cluster Status
- **Nodes:** 0 (shut down)
- **Control plane:** Running (FREE)
- **Autoscaling:** Disabled
- **Static IP:** 34.60.163.99 (reserved, IN_USE)
- **DNS:** stress-test.dgbi.ca → 34.60.163.99

### Applications Deployed
- stress-test-app with Kustomize (base + dev/prod overlays)
- Platform-independent YAMLs
- ARM64 tolerations configured
- CPU requests optimized (50m per worker)
- podAntiAffinity configured for spreading

## Next Steps (Priority Order)

### 1. Scale Up Node Size (Required for Prometheus)
**Current:** t2a-standard-1 (1 vCPU, 940m allocatable)
**Target:** t2a-standard-2 (2 vCPUs, ~1880m allocatable)

**Why:** Current nodes too small for Prometheus stack
- Available CPU: 175m
- Prometheus needs: 640m minimum

**Action Items:**
```bash
# 1. Update Terraform configuration
cd terraform
# Edit main.tf: machine_type = "t2a-standard-2"

# 2. Apply changes
terraform plan
terraform apply

# 3. Re-enable autoscaling with new node size
gcloud container clusters update gwr-prod-gke \
  --location=us-central1-a \
  --enable-autoscaling \
  --node-pool=gwr-prod-gke-node-pool \
  --min-nodes=0 \
  --max-nodes=3

# 4. Launch cluster
./scripts/gke-launch.sh
```

**Expected cost increase:**
- Old: ~$58/month (2x t2a-standard-1)
- New: ~$94/month (2-3x t2a-standard-2)

### 2. Install Prometheus + Grafana
**Using:** kube-prometheus-stack Helm chart

**Minimal Resource Requirements:**
- Prometheus Server: 250m CPU, 512Mi memory
- Grafana: 100m CPU, 200Mi memory
- kube-state-metrics: 20m CPU, 70Mi memory
- Prometheus Operator: 200m CPU, 400Mi memory
- node-exporter: 30m CPU × nodes, 50Mi memory
- Alertmanager: 10m CPU, 100Mi memory
- **Total:** ~640m CPU, ~1382Mi memory

**Action Items:**
```bash
# 1. Add Prometheus Helm repo
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update

# 2. Create monitoring namespace
kubectl create namespace monitoring

# 3. Install kube-prometheus-stack with minimal config
helm install prometheus prometheus-community/kube-prometheus-stack \
  --namespace monitoring \
  --set prometheus.prometheusSpec.retention=7d \
  --set prometheus.prometheusSpec.storageSpec.volumeClaimTemplate.spec.resources.requests.storage=8Gi \
  --set grafana.adminPassword=YOUR_PASSWORD

# 4. Access Grafana
kubectl port-forward -n monitoring svc/prometheus-grafana 3000:80
# Open: http://localhost:3000 (admin/YOUR_PASSWORD)
```

**Benefits:**
- OOMKill tracking via kube_pod_container_status_terminated_reason
- HPA decision visibility
- Resource usage trends
- Pre-built dashboards for K8s

### 3. Configure Prometheus Alerts for OOMKills
**Create custom alert rule:**
```yaml
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: oom-alerts
  namespace: monitoring
spec:
  groups:
  - name: oom-detection
    interval: 30s
    rules:
    - alert: PodOOMKilled
      expr: sum_over_time(kube_pod_container_status_terminated_reason{reason="OOMKilled"}[5m]) > 0
      annotations:
        summary: "Pod {{ $labels.namespace }}/{{ $labels.pod }} was OOMKilled"
        description: "Container {{ $labels.container }} in pod {{ $labels.namespace }}/{{ $labels.pod }} was killed due to OOM"
```

### 4. Import Kubernetes Dashboards to Grafana
**Recommended dashboards:**
- Kubernetes Cluster Monitoring (ID: 7249)
- Kubernetes Pod Resources (ID: 6417)
- Node Exporter Full (ID: 1860)

### 5. Test with Stress App
**Verify monitoring works:**
1. Deploy stress-test-app: `kubectl apply -k apps/stress-test-app/overlays/prod`
2. Generate load via UI
3. Watch metrics in Grafana
4. Verify HPA scaling is visible
5. Intentionally trigger OOMKill and verify alert fires

## Reference Commands

### Cluster Management
```bash
# Start cluster (re-enables autoscaling)
./scripts/gke-launch.sh

# Shutdown cluster (disables autoscaling, scales to 0)
./scripts/gke-shutdown.sh

# Check node capacity
kubectl describe nodes | grep -A 6 "Allocated resources:"

# Check current context
./scripts/current-context.sh
```

### OOMKill Debugging
```bash
# Check for OOMKilling events (node level)
kubectl get events --all-namespaces --field-selector reason=OOMKilling

# Check pod termination reason (before deletion)
kubectl get pod POD_NAME -n NAMESPACE -o json | jq '.status.containerStatuses[0].lastState.terminated'

# Get logs from previous container (after restart)
kubectl logs -n NAMESPACE POD_NAME --previous

# GKE logs for OOM
gcloud logging read 'resource.type="k8s_node" AND "OOMKilling"' --limit 10 --project=dgbi-projects
```

### HPA Monitoring
```bash
# Watch HPA in real-time
kubectl get hpa -n practice -w

# See detailed HPA metrics
kubectl describe hpa HPA_NAME -n NAMESPACE

# Check pod CPU usage vs request
kubectl top pods -n NAMESPACE
kubectl get pod POD_NAME -o jsonpath='{.spec.containers[0].resources.requests.cpu}'
```

## Files Modified This Session

### Scripts Updated
- `/Users/gwr/dev/k8s/scripts/gke-shutdown.sh` - Added autoscaling disable
- `/Users/gwr/dev/k8s/scripts/gke-scale-down.sh` - Added autoscaling disable

### Application Updates
- `/Users/gwr/dev/k8s/apps/stress-test-app/base/05-worker-deployment.yaml` - CPU request 250m → 50m, added podAntiAffinity

### Documentation
- `/Users/gwr/dev/k8s/RUNBOOK.md` - Added static IP setup instructions
- `/Users/gwr/dev/k8s/apps/stress-test-app/README.md` - Updated DNS IP to 34.60.163.99

## Important Links

### Kubernetes Issues
- [Issue #69676 - Log OOMKilled containers](https://github.com/kubernetes/kubernetes/issues/69676)
- [kubernetes-oom-event-generator](https://github.com/xing/kubernetes-oom-event-generator) - Third-party solution for OOM events

### Prometheus Resources
- [kube-prometheus-stack Helm chart](https://artifacthub.io/packages/helm/prometheus-community/kube-prometheus-stack)
- [Prometheus Operator Documentation](https://prometheus-operator.dev/)

### GKE Documentation
- [GKE Pricing](https://cloud.google.com/kubernetes-engine/pricing) - Free tier details
- [GKE Autoscaling](https://cloud.google.com/kubernetes-engine/docs/concepts/cluster-autoscaler)

## Cluster Credentials

**GKE Cluster:**
- Name: gwr-prod-gke
- Location: us-central1-a (zonal)
- Project: dgbi-projects
- Node Pool: gwr-prod-gke-node-pool
- Current machine type: t2a-standard-1
- Target machine type: t2a-standard-2
- Autoscaling: 0-3 nodes (currently disabled)

**Static IP:**
- Name: nginx-ingress-ip
- Address: 34.60.163.99
- Region: us-central1
- DNS: stress-test.dgbi.ca

## Notes for Tomorrow

1. **Remember to re-enable autoscaling after Terraform changes** - The shutdown script disables it
2. **Prometheus installation will take 5-10 minutes** - Be patient for all pods to start
3. **Budget ~$94/month** after scaling to t2a-standard-2
4. **Grafana password** - Set during Helm install, save it somewhere secure
5. **Test OOM alerts** before considering monitoring "done"

## Questions to Explore

- Can we optimize Prometheus retention/resources further?
- Should we use Loki for log aggregation alongside Prometheus?
- Would VPA (Vertical Pod Autoscaler) help with the worker sizing?
- Is there value in setting up custom metrics for HPA (queue depth vs CPU)?
