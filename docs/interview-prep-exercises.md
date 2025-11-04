# ScaleOps Interview Prep - Practice Exercises Plan

## Interview Focus Areas

**Part 1: Hands-on Troubleshooting**
- kubectl get/describe commands
- Log and event investigation
- Common issues: Pending pods, CrashLoopBackOff, ImagePullBackOff, PVC not bound

**Part 2: Resource Management Discussion**
- CPU/Memory requests & limits
- Storage (PV/PVC)
- Autoscaling (HPA, VPA)
- Understanding: container, pod, deployment, node relationships

---

## Tomorrow's Practice Exercises

### Exercise 1: Broken Deployments (CrashLoopBackOff)

**Setup:**
- Deploy a pod with intentional misconfigurations
- Practice identifying issues using logs and describe

**Scenarios to create:**
1. **Bad environment variable** - pod crashes on startup
2. **OOMKilled** - memory limit too low
3. **Missing dependency** - app crashes because service unavailable
4. **Wrong command** - container exits immediately

**Commands to practice:**
```bash
kubectl get pods -n introspect
kubectl describe pod <pod-name> -n introspect
kubectl logs <pod-name> -n introspect
kubectl logs <pod-name> -n introspect --previous  # see crashed container logs
```

**Skills:**
- Reading exit codes
- Interpreting OOM messages
- Finding crash reasons in events

---

### Exercise 2: ImagePullBackOff

**Setup:**
- Modify deployment to use non-existent image
- Practice diagnosing image pull failures

**Scenarios:**
1. **Typo in image name** - `introspect-app:lattest` (typo)
2. **Non-existent tag** - `introspect-app:v99.99.99`
3. **Wrong imagePullPolicy** - Already practiced this!

**Commands:**
```bash
kubectl describe pod <pod-name>  # Look for "Failed to pull image" in Events
kubectl get events -n introspect --sort-by=.metadata.creationTimestamp
```

---

### Exercise 3: Pending Pods (Resource Constraints)

**Setup:**
- Create pods with impossible resource requests
- Practice identifying scheduling failures

**Scenarios:**
1. **Excessive CPU request** - Request 100 CPUs (cluster can't fulfill)
2. **Excessive memory request** - Request 1TB RAM
3. **Node selector that doesn't match** - Label mismatch
4. **Insufficient cluster capacity** - Scale to more replicas than nodes can handle

**Commands:**
```bash
kubectl get pods -n introspect
kubectl describe pod <pending-pod>  # Look for "FailedScheduling" events
kubectl get nodes -o wide
kubectl describe node <node-name>  # Check allocatable resources
kubectl top nodes  # See current resource usage
kubectl top pods -n introspect
```

**Skills:**
- Understanding requests vs limits
- Reading node capacity/allocatable
- Identifying resource pressure

---

### Exercise 4: Storage Issues (PVC Not Bound)

**Setup:**
- Create a deployment that requires persistent storage
- Practice PV/PVC troubleshooting

**Scenarios:**
1. **PVC with no matching PV** - wrong storage class or size
2. **PVC pending** - no available PVs
3. **Pod pending** - waiting for PVC to bind

**Commands:**
```bash
kubectl get pvc -n introspect
kubectl describe pvc <pvc-name> -n introspect
kubectl get pv  # cluster-wide
kubectl describe pv <pv-name>
kubectl get storageclass
```

**Create test manifests:**
- Deployment with volume mount
- PVC requesting storage
- Practice diagnosing binding issues

---

### Exercise 5: Resource Requests & Limits

**Setup:**
- Deploy apps with different request/limit configurations
- Practice understanding resource behavior

**Experiments:**
1. **No limits** - observe behavior
2. **Requests = Limits** (guaranteed QoS)
3. **Requests < Limits** (burstable QoS)
4. **OOM scenarios** - trigger memory limit enforcement

**Manifests to create:**
```yaml
# Low memory limit (will OOM)
resources:
  requests:
    memory: "32Mi"
  limits:
    memory: "32Mi"

# CPU throttling test
resources:
  requests:
    cpu: "100m"
  limits:
    cpu: "100m"
```

**Commands:**
```bash
kubectl top pods -n introspect
kubectl describe pod <pod>  # Check QoS class
kubectl get events --field-selector reason=OOMKilling
```

---

### Exercise 6: Node Troubleshooting

**Setup:**
- Practice node-level diagnostics
- Understand node conditions and capacity

**Tasks:**
1. Check node status and conditions
2. Review allocatable vs capacity
3. Drain a node and observe pod rescheduling
4. Cordon/uncordon practice

**Commands:**
```bash
kubectl get nodes
kubectl describe node <node-name>
kubectl top nodes
kubectl drain <node> --ignore-daemonsets --delete-emptydir-data
kubectl cordon <node>
kubectl uncordon <node>
docker exec -it <kind-node> bash  # Inspect node internals
```

---

### Exercise 7: Advanced Debugging

**Setup:**
- Multi-container pod debugging
- Service connectivity issues

**Scenarios:**
1. **Init container failure** - pod stuck in Init state
2. **Sidecar container crash** - one container healthy, one crashing
3. **Service not routing** - endpoints not registered
4. **DNS issues** - service name resolution fails

**Commands:**
```bash
kubectl logs <pod> -c <container-name>  # Multi-container pods
kubectl exec -it <pod> -c <container> -- sh
kubectl get endpoints -n introspect
kubectl run debug --image=curlimages/curl -it --rm -- sh
# Inside debug pod:
curl http://introspect-service.introspect.svc.cluster.local
nslookup introspect-service.introspect.svc.cluster.local
```

---

### Exercise 8: Autoscaling Practice

**Setup:**
- Configure HPA (Horizontal Pod Autoscaler)
- Test scaling behavior

**Tasks:**
1. Install metrics-server (required for HPA)
2. Create HPA for introspect-app
3. Generate load and watch scaling
4. Discuss VPA conceptually

**Commands:**
```bash
kubectl autoscale deployment introspect-app --cpu-percent=50 --min=1 --max=10 -n introspect
kubectl get hpa -n introspect
kubectl describe hpa introspect-app -n introspect

# Generate load (from another pod)
kubectl run load-generator --image=busybox --rm -it -- /bin/sh
# while true; do wget -q -O- http://introspect-service.introspect; done
```

---

## Discussion Topics to Prepare

### Container → Pod → Deployment → Node Hierarchy

**Be ready to explain:**
- **Container**: Single process in isolated environment
- **Pod**: One or more containers sharing network/storage, scheduled together
- **Deployment**: Declarative updates for Pods, manages ReplicaSets
- **ReplicaSet**: Ensures N identical pods are running
- **Node**: Physical/virtual machine running kubelet, kube-proxy, container runtime

**Key questions:**
- When would you use multiple containers in a pod?
- What's the difference between Deployment and StatefulSet?
- How does pod scheduling work?

### Requests & Limits

**Key concepts:**
- **Requests**: Guaranteed resources, used for scheduling
- **Limits**: Maximum resources, enforced at runtime
- **QoS Classes**: Guaranteed, Burstable, BestEffort
- **CPU**: Throttled when limit exceeded
- **Memory**: OOMKilled when limit exceeded

### Storage

**Key concepts:**
- **PV (PersistentVolume)**: Cluster-level storage resource
- **PVC (PersistentVolumeClaim)**: User's request for storage
- **StorageClass**: Dynamic provisioning of PVs
- **Access modes**: ReadWriteOnce, ReadOnlyMany, ReadWriteMany
- **Reclaim policies**: Retain, Delete, Recycle

### Autoscaling

**Types:**
- **HPA (Horizontal Pod Autoscaler)**: Scale pod count based on metrics
- **VPA (Vertical Pod Autoscaler)**: Adjust requests/limits automatically
- **Cluster Autoscaler**: Add/remove nodes based on demand

---

## Practice Schedule for Tomorrow

**Session 1 (Morning): Troubleshooting Drills**
1. Exercise 1: CrashLoopBackOff scenarios (1 hour)
2. Exercise 2: ImagePullBackOff (30 min)
3. Exercise 3: Pending pods (1 hour)

**Session 2 (Afternoon): Resource Management**
1. Exercise 4: Storage/PVC issues (1 hour)
2. Exercise 5: Requests & limits experiments (1 hour)
3. Exercise 6: Node troubleshooting (45 min)

**Session 3 (Evening): Advanced Topics**
1. Exercise 7: Advanced debugging (1 hour)
2. Exercise 8: Autoscaling (1 hour)
3. Review discussion topics (30 min)

---

## Key kubectl Commands to Master

```bash
# Pod inspection
kubectl get pods -n <namespace>
kubectl get pods -o wide
kubectl describe pod <pod-name>
kubectl logs <pod-name>
kubectl logs <pod-name> --previous
kubectl logs <pod-name> -c <container-name>
kubectl exec -it <pod-name> -- sh

# Events and debugging
kubectl get events -n <namespace> --sort-by=.metadata.creationTimestamp
kubectl get events --field-selector reason=Failed

# Resources
kubectl top nodes
kubectl top pods -n <namespace>
kubectl describe node <node-name>

# Storage
kubectl get pv
kubectl get pvc -n <namespace>
kubectl describe pvc <pvc-name>

# Scaling
kubectl scale deployment <name> --replicas=5
kubectl autoscale deployment <name> --cpu-percent=50 --min=1 --max=10
kubectl get hpa

# Node management
kubectl drain <node> --ignore-daemonsets
kubectl cordon <node>
kubectl uncordon <node>

# Quick debug pod
kubectl run debug --image=curlimages/curl -it --rm -- sh
```

---

## Success Criteria

By end of tomorrow, you should be able to:
- ✅ Quickly diagnose CrashLoopBackOff, Pending, ImagePullBackOff
- ✅ Read and interpret pod/node events
- ✅ Understand resource requests/limits and QoS
- ✅ Explain PV/PVC binding process
- ✅ Describe container→pod→deployment→node relationships
- ✅ Discuss autoscaling approaches
- ✅ Confidently use kubectl get/describe/logs/exec

Good luck! 🚀
