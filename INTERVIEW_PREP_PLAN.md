# ScaleOps Interview Preparation - 3 Hour Plan

## Quick Assessment

### Your Strengths
- ✅ **PV/PVC mastery** - You've built a complete persistent storage setup for n8n
- ✅ **kubectl basics** - You're comfortable with get, describe, logs, apply
- ✅ **Networking** - You understand ingress, services, and pod routing
- ✅ **Infrastructure ready** - You have `apps/fails/*` for practicing failures

### Enhancement Areas (Based on Your Feedback)
- 🎯 **StorageClass & PV types** - Practice dynamic provisioning, try emptyDir, configMap, secret volumes
- 🎯 **kubectl shortcuts** - Master resource type shortcuts (po, svc, deploy, etc.) and `-A` flag
- 🎯 **kubectl subtleties** - Understand apply vs create, and YAML kind types (Pod vs Deployment)

### Critical Gaps
- ⚠️ **Requests & Limits** - Not covered in your session notes
- ⚠️ **Autoscaling (HPA/VPA)** - Not practiced yet
- ⚠️ **Live troubleshooting** - You understand concepts but need hands-on reps with:
  - CrashLoopBackOff (OOM kills, misconfig)
  - ImagePullBackOff
  - Pending pods (resource constraints, PVC issues)
- ⚠️ **Resource exhaustion** - Need to see what it looks like when a node runs out of CPU/memory

---

## Hour 1: Hands-On Troubleshooting Practice (CRITICAL)
**This is what they'll test you on first.**

### Setup: Deploy introspect-app (15 min)
- [ ] Apply the YAMLs in apps/introspect-app/yamls/
- [ ] Verify it's running correctly
- [ ] Add to /etc/hosts: `127.0.0.1 introspect.local`
- [ ] Test load balancing across multiple pods
- [ ] Use this as your "known good" baseline

### Practice Failure Scenarios (45 min)

#### Scenario 1: CrashLoopBackOff
- [ ] Create pod with bad command or non-existent binary
- [ ] Create pod with insufficient memory (set limits, make it OOM)
- [ ] Use `kubectl describe pod` to see exit codes
- [ ] Check `kubectl logs` to understand why it crashed
- [ ] Understand common exit codes (137 = SIGKILL/OOM, 1 = general error)

#### Scenario 2: Pending Pod
- [ ] Create pod requesting more CPU/memory than cluster has
- [ ] Create pod with PVC that can't bind (wrong storageClass)
- [ ] Examine `kubectl describe pod` events section
- [ ] Identify resource constraint messages
- [ ] Fix the issue and verify pod schedules

#### Scenario 3: ImagePullBackOff
- [ ] Deploy pod with non-existent image name
- [ ] Check events with `kubectl describe pod`
- [ ] Understand registry authentication errors
- [ ] Fix image name and verify successful pull

---

## Hour 2: Resource Management Deep Dive (HIGH PRIORITY)

### Requests & Limits (30 min)

#### Concepts to Master
- [ ] CPU units: cores vs millicores (1000m = 1 core)
- [ ] Memory units: Mi (mebibytes) vs Gi (gibibytes)
- [ ] Difference between requests and limits:
  - `requests` = scheduling guarantee (minimum resources)
  - `limits` = hard ceiling (container killed if exceeded)

#### Hands-On Practice
- [ ] Add requests/limits to introspect-app deployment
- [ ] Try setting limits lower than requests (should fail validation)
- [ ] Create a pod that OOMs due to memory limit
- [ ] Observe what happens when pod exceeds memory limit
- [ ] Check node allocatable resources: `kubectl describe node`

### Storage Review (15 min)
- [ ] Review PV/PVC concepts (you already know this well)
- [ ] Access modes: ReadWriteOnce, ReadWriteMany, ReadOnlyMany
- [ ] Reclaim policies: Retain, Delete, Recycle
- [ ] **Storage classes and dynamic provisioning** (practice this!)
- [ ] Verify PVC binding status with `kubectl get pvc`
- [ ] **Try different volume types**: emptyDir, configMap, secret (not just hostPath)
- [ ] Create a PVC that uses a storageClass (even if kind doesn't have one by default)

### Quick Theory Review (15 min)
- [ ] Container vs Pod vs Deployment vs Node hierarchy
- [ ] When to use Deployment vs StatefulSet vs DaemonSet
- [ ] ReplicaSet role (managed by Deployment)
- [ ] Service types: ClusterIP, NodePort, LoadBalancer, ExternalName

### kubectl Subtleties & Best Practices (10 min)
- [ ] **apply vs create**:
  - `create`: Creates resource, fails if exists (imperative)
  - `apply`: Creates or updates, declarative, tracks changes
  - Interview tip: Use `apply` for YAML files, `create` for quick tests
- [ ] **YAML Kind types**:
  - Pod: Single pod, no restart/scaling management
  - Deployment: Manages ReplicaSet, handles rolling updates
  - When to use each: Pod for one-off debugging, Deployment for real workloads
- [ ] **Resource type shortcuts**: `po`, `svc`, `deploy`, `rs`, `ns`, `pv`, `pvc`, `cm`
- [ ] **Common flag combos**:
  - `-A` or `--all-namespaces`: See all namespaces at once
  - `-o wide`: More columns (IP, node, etc.)
  - `--show-labels`: See labels attached to resources
---

## Hour 3: Autoscaling & Interview Prep (MEDIUM PRIORITY)

### Autoscaling Concepts (30 min)

#### HPA (Horizontal Pod Autoscaler)
- [ ] Scales number of replicas based on CPU/memory metrics
- [ ] Requires metrics-server installed in cluster
- [ ] Read docs: `kubectl explain hpa`
- [ ] Understand target metrics and threshold behavior
- [ ] Know limitations: needs requests defined

#### VPA (Vertical Pod Autoscaler)
- [ ] Adjusts CPU/memory requests/limits automatically
- [ ] Understand when to use HPA vs VPA:
  - HPA: stateless apps, can scale horizontally
  - VPA: stateful apps, single instance apps
- [ ] Know that VPA may restart pods to apply changes

### kubectl Speed Practice (20 min)
- [ ] Time yourself running common debugging commands
- [ ] Practice output formats: `-o wide`, `-o yaml`, `-o json`, `--show-labels`
- [ ] Cross-namespace queries: `--all-namespaces` or `-A`
- [ ] **Practice shortcuts**: Use `po` instead of `pods`, `deploy` instead of `deployments`
- [ ] Practice: "Find all pending pods across all namespaces in under 10 seconds"
  - `kubectl get po -A --field-selector=status.phase=Pending`
- [ ] Practice: "Get pod with labels and node placement"
  - `kubectl get po -o wide --show-labels`
- [ ] Practice: "Show me everything in the cluster"
  - `kubectl get all -A`
- [ ] Use `kubectl get events --sort-by='.lastTimestamp'`
- [ ] Practice resource type/name syntax: `kubectl get po/pod-name` (faster than two args)

### Final Review & Mental Prep (10 min)
- [ ] Review commands from archive/scaleops-test.txt
- [ ] Mental walkthrough: "Pod is pending - what are the first 3 commands?"
  1. `kubectl get pods -n <namespace>`
  2. `kubectl describe pod <pod-name>`
  3. `kubectl get events -n <namespace> --sort-by='.lastTimestamp'`
- [ ] Mental walkthrough: "Pod is CrashLooping - first 3 commands?"
  1. `kubectl describe pod <pod-name>`
  2. `kubectl logs <pod-name>`
  3. `kubectl logs <pod-name> --previous` (if current container restarted)

---

## Execution Instructions

### Start Here
```bash
# 1. Deploy introspect-app to have a working baseline
kubectl apply -f apps/introspect-app/yamls/

# 2. Create a "practice" namespace for breaking things
kubectl create namespace practice

# 3. Work through failure scenarios in practice namespace
# (create YAML files in apps/fails/ or use kubectl run for quick tests)
```

### Key Resources
- Your RUNBOOK.md (you already debugged ingress-nginx issues)
- apps/fails/* directory (set up for exactly this purpose)
- ScaleOps prep sheet commands (archive/scaleops-test.txt)

### Interview Tips
**Verbalize your troubleshooting process:**
1. "Let me check the pod status first"
2. "Now I'll describe the pod to see events"
3. "The events show X, so let me check Y"

This shows systematic thinking even if you don't immediately know the answer.

---

## Notes & Feedback Section

<!-- Add your feedback and notes here -->


---

## Progress Tracking

- [ ] Hour 1 Complete
- [ ] Hour 2 Complete
- [ ] Hour 3 Complete
- [ ] Ready for interview
