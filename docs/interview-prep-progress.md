# Kubernetes Interview Prep - Session Summary

## Cluster Setup ✅

**kind cluster:** `interview-prep`
- 1 control-plane + 3 worker nodes
- Config: `/Users/gwr/dev/k8s/kind-config.yaml`

**Infrastructure Installed:**
- ✅ MetalLB (LoadBalancer support) - IP pool: 172.18.255.200-250
- ✅ ingress-nginx (on control-plane node with hostNetwork)
- ✅ metrics-server (with `--kubelet-insecure-tls`)
- ✅ n8n (workflow automation) - accessible at http://n8n.local
- ✅ k9s (terminal UI for cluster management)

**Access:**
- Ingress via localhost:80 → control-plane → ingress-nginx
- `/etc/hosts` entries: `127.0.0.1 introspect.local n8n.local`

---

## Exercises Completed ✅

### ✅ Exercise 1: CrashLoopBackOff (3/4 scenarios)
- **1a: Bad environment variable** - Modified introspect-app to require REQUIRED_CONFIG
- **1b: OOMKilled** - Created oom-test deployment with 32Mi limit, stress allocating 100M
- **1c: Missing dependency** - Created missing-test trying to curl non-existent service
- ⏭️ 1d: Wrong command - **Skipped** (too simple)

**Key Learning:**
- Exit code 137 = OOMKilled
- `kubectl logs <pod> --previous` shows crashed container logs
- Events show crash reasons
- kubectl only keeps current + previous container logs

### ✅ Exercise 4: Storage (PVC Not Bound)
- Created PVC with non-existent storageClassName
- Pod stuck in Pending waiting for PVC
- Fixed by changing to `storageClassName: standard`
- Learned PVC storageClassName is immutable after creation

**Key Learning:**
- kind uses `local-path-provisioner` (no quota enforcement - shows full node disk in df)
- Production uses cloud volumes (AWS EBS, GCE PD) with actual size limits enforced
- Pod waits for PVC to bind before starting
- Can delete PVC while pod is pending - pod will start once new PVC binds

### ✅ Exercise 3: Pending Pods (Resource Constraints) (2/4 scenarios)
- **3a: Excessive CPU request** - Requested 100 CPUs (cluster can't fulfill)
- **3b: Node selector mismatch** - Used `disktype: ssd` label that didn't exist
- Added label with `kubectl label nodes <node> disktype=ssd`
- Learned nodeSelector only checked at scheduling time, not continuously

**Key Learning:**
- `kubectl describe pod` shows FailedScheduling events
- Pods don't get rescheduled when node labels change
- Running pods stay on their node until deleted/crashed
- Scheduling decisions happen once at pod creation

---

## Exercises Remaining

### Exercise 2: ImagePullBackOff
- Typo in image name
- Non-existent tag
- Wrong imagePullPolicy

### Exercise 3: Pending Pods (remaining scenarios)
- Insufficient cluster capacity (scale beyond what nodes can handle)

### Exercise 5: Resource Requests & Limits
- QoS classes (Guaranteed, Burstable, BestEffort)
- CPU throttling experiments
- Memory OOM scenarios

### Exercise 6: Node Troubleshooting
- Node status and conditions
- Drain/cordon/uncordon practice
- Allocatable vs capacity

### Exercise 7: Advanced Debugging
- Init container failures
- Multi-container pods
- Service connectivity issues
- DNS troubleshooting

### Exercise 8: Autoscaling
- HPA setup
- Load generation
- Scaling behavior observation

---

## Key Files Created

```
/Users/gwr/dev/k8s/
├── kind-config.yaml
├── metallb-config.yaml
├── interview-prep-progress.md (this file)
├── yamls/
│   ├── oom-test.yaml (memory limit 32Mi, stress allocates 100M)
│   ├── missing-test.yaml (curl to non-existent service)
│   ├── huge-cpu-pod.yaml (requests 100 CPUs)
│   ├── label-mismatch-pod.yaml (nodeSelector: disktype=ssd)
│   ├── pvc-broken.yaml (fixed to use storageClassName: standard)
│   └── pod-waiting-pvc.yaml
├── introspect-app/
│   ├── app/server.js (modified with REQUIRED_CONFIG check)
│   └── k8s/
│       ├── deployment.yaml (has REQUIRED_CONFIG env var)
│       ├── service.yaml
│       ├── ingress.yaml
│       └── namespace.yaml
└── n8n/
    ├── namespace.yaml
    ├── pvc.yaml
    ├── deployment.yaml (N8N_SECURE_COOKIE=false, GENERIC_TIMEZONE=America/Vancouver)
    ├── service.yaml
    └── ingress.yaml
```

---

## Useful Commands Reference

### Diagnostics
```bash
kubectl get pods -n introspect
kubectl describe pod <pod> -n introspect
kubectl logs <pod> -n introspect
kubectl logs <pod> -n introspect --previous  # Shows crashed container logs
kubectl get events -n introspect --sort-by=.metadata.creationTimestamp
kubectl get events -n introspect --field-selector reason=OOMKilling
```

### Resources
```bash
kubectl top nodes
kubectl top pods -n introspect
kubectl describe node <node> | grep -A10 "Capacity:\|Allocatable:"
kubectl get pod <pod> -n introspect -o jsonpath='{.spec.containers[*].resources}'
```

### Storage
```bash
kubectl get pvc -A
kubectl get pv
kubectl get storageclass
kubectl describe pvc <pvc> -n introspect
# Inside pod: df -h /mountpoint
```

### Nodes
```bash
kubectl get nodes --show-labels
kubectl label nodes <node> <key>=<value>
kubectl label nodes <node> <key>-  # Remove label
kubectl describe node <node>
```

### k9s shortcuts
- `:pods` - view pods
- `:deploy` - view deployments
- `:svc` - view services
- `:ns` - view namespaces
- `0` - show all namespaces
- `d` - describe selected resource
- `l` - logs
- `s` - shell into pod
- `y` - view YAML
- `?` - help
- `q` - quit

### Cluster Management
```bash
# Context/namespace
kubectl config get-contexts
kubectl config use-context kind-interview-prep
kubectl config set-context --current --namespace=introspect

# Service/Ingress
kubectl get svc -A
kubectl get ingress -A
kubectl get endpoints -n introspect

# Quick debug pod
kubectl run test --image=curlimages/curl -i --rm --restart=Never -- curl <url>
```

---

## Architecture Notes

### Networking Flow
```
Browser (http://introspect.local)
  ↓ /etc/hosts: 127.0.0.1
localhost:80 (Mac)
  ↓ Docker port mapping (kind-config.yaml extraPortMappings)
control-plane:80
  ↓ hostNetwork: true
ingress-nginx-controller (pod on control-plane)
  ↓ routes by Host header
Service (ClusterIP)
  ↓ label selector
Pods
```

### Storage Architecture
```
Pod → PVC (request) → PV (resource) → StorageClass (provisioner) → Actual Storage

In kind:
- StorageClass: standard (local-path-provisioner)
- PV path: /var/local-path-provisioner/pvc-<uuid> (inside node container)
- No quota enforcement (shows full node disk)

In production:
- Cloud volumes (EBS, GCE PD, Azure Disk)
- Actual size limits enforced
```

### Resource Management
```
CPU:
- Units: millicores (m) or cores
- 1000m = 1 CPU core
- 500m = 0.5 CPU = half a core
- Exceeding limit → throttled (slowed down)

Memory:
- Units: Mi (mebibytes), Gi (gibibytes)
- Exceeding limit → OOMKilled (exit code 137)

QoS Classes:
- Guaranteed: requests = limits (all resources)
- Burstable: requests < limits
- BestEffort: no requests/limits set
```

---

## Troubleshooting Scenarios Practiced

### CrashLoopBackOff
**Symptoms:** Pod continuously restarting
**Diagnosis:**
- `kubectl describe pod` - check Last State, Exit Code
- `kubectl logs --previous` - see crashed container output
- Exit code 137 = OOMKilled
- Exit code 1 = Application error

### Pending Pods
**Symptoms:** Pod stuck in Pending state
**Diagnosis:**
- `kubectl describe pod` - check Events for FailedScheduling
- Reasons: insufficient resources, node selector mismatch, PVC not bound
- `kubectl get events` - see scheduler decisions
- `kubectl describe node` - check node capacity

### PVC Not Binding
**Symptoms:** PVC in Pending state, pods waiting
**Diagnosis:**
- `kubectl describe pvc` - check Events
- Reasons: no matching StorageClass, no available PVs
- `kubectl get storageclass` - verify SC exists
- Remember: storageClassName is immutable after creation

---

## Important Interview Points

1. **Scheduling is one-time** - Pods don't get rescheduled when node labels change
2. **PVC fields are mostly immutable** - Must delete/recreate for storageClassName changes
3. **Exit codes matter** - 137=OOM, 1=app error, 0=success
4. **kubectl logs --previous** - Essential for crash debugging
5. **local-path != production storage** - No quota enforcement in kind
6. **CPU throttled, Memory killed** - Different behavior when exceeding limits
7. **Centralized logging needed** - kubectl only keeps 2 container logs (current + previous)
8. **nodeSelector vs affinity** - nodeSelector is hard requirement, affinity can be preferred
9. **Requests for scheduling, Limits for runtime** - Scheduler uses requests, runtime enforces limits
10. **metrics-server needed for kubectl top** - Not included by default

---

## Next Session - Pick Up Here

**Suggested next:** Exercise 2 (ImagePullBackOff) or Exercise 5 (Resource Requests & Limits)

**Current namespace:** `introspect` (set as default)

**To resume:**
```bash
# Verify cluster is running
kind get clusters

# Check current context
kubectl config current-context

# Should show: kind-interview-prep
```

**Quick health check:**
```bash
kubectl get nodes
kubectl get pods -A
kubectl get svc -A | grep LoadBalancer
# ingress-nginx-controller should show EXTERNAL-IP: 172.18.255.200
```

**Access applications:**
- Introspect app: http://introspect.local
- n8n: http://n8n.local
- k9s: just run `k9s`
