# Kubernetes Cluster Summary

## Cluster: interview-prep

Created: 2025-10-26
**Updated: 2025-10-26 (Evening) - Cluster recreated with ingress support**

### Architecture

**4-Node Cluster:**
- 1 Control Plane node (with port mappings for ingress)
- 3 Worker nodes
- Kubernetes version: v1.34.0
- Container runtime: containerd 2.1.3

### Network Configuration

#### Layer 1: Docker Network (Node Layer)
```
Network: kind
CIDR: 172.18.0.0/16

Node IPs:
- interview-prep-control-plane: 172.18.0.3
- interview-prep-worker:        172.18.0.4
- interview-prep-worker2:       172.18.0.5
- interview-prep-worker3:       172.18.0.2
```

#### Layer 2: Pod Network (CNI - kindnetd)
```
Cluster CIDR: 10.244.0.0/16

Per-Node Subnets (/24):
- control-plane: 10.244.0.0/24
- worker:        10.244.1.0/24
- worker2:       10.244.2.0/24
- worker3:       10.244.3.0/24
```

#### Layer 3: Service Network
```
Service CIDR: 10.96.0.0/12
(Virtual IPs managed by kube-proxy)
```

### Routing Example (from worker node)

```
Default gateway: 172.18.0.1

Pod traffic routing:
  10.244.0.0/24 → 172.18.0.3 (to control-plane pods)
  10.244.2.0/24 → 172.18.0.5 (to worker2 pods)
  10.244.3.0/24 → 172.18.0.2 (to worker3 pods)
  10.244.1.0/24 → local (this node's pods)

Docker network:
  172.18.0.0/16 → local bridge
```

### Running System Pods

**Control Plane (kube-system namespace):**
- etcd
- kube-apiserver
- kube-controller-manager
- kube-scheduler
- coredns (2 replicas)

**Per-Node DaemonSets:**
- kindnet (CNI plugin) - 4 pods
- kube-proxy (service networking) - 4 pods

**Storage:**
- local-path-provisioner (dynamic PV provisioning)

**Ingress (ingress-nginx namespace):**
- ingress-nginx-controller deployment
- ingress-nginx-controller service (LoadBalancer)
- Admission webhook jobs

### Ingress Configuration

**Port Mappings (Control Plane):**
```yaml
extraPortMappings:
- containerPort: 80
  hostPort: 80
- containerPort: 443
  hostPort: 443
```

**Ingress Controller:**
- nginx-ingress-controller (deployed in `ingress-nginx` namespace)
- Running on control-plane node
- Accessible from Mac at `http://localhost` (no port needed!)

### Access

**From your Mac:**
```bash
kubectl config use-context kind-interview-prep
kubectl get nodes
```

**API Server:**
- Accessible via kubectl (endpoint configured in kubeconfig)

### Quick Commands

**View cluster:**
```bash
kubectl get nodes -o wide
kubectl get pods -A -o wide
kubectl cluster-info
```

**Inspect a node:**
```bash
docker exec -it interview-prep-worker bash
# Inside node:
ip addr show
ip route
```

**Check Docker network:**
```bash
docker network inspect kind
docker ps
```

**Delete cluster:**
```bash
kind delete cluster --name interview-prep
```

### Deployed Applications

**introspect namespace:**
- **introspect-app deployment:** 3 replicas
  - Node.js container introspection web app
  - Exposes pod/network/resource information
  - Resource limits: 128Mi memory, 200m CPU
  - Health checks configured
- **introspect-service:** ClusterIP service (port 80 → 3000)
- **Ready for Ingress:** Waiting for Ingress resource to route traffic

### Current Status

✅ All nodes: Ready
✅ All system pods: Running
✅ CNI: kindnetd installed
✅ Storage: local-path provisioner ready
✅ DNS: CoreDNS running (2 replicas)
✅ Ingress controller: nginx-ingress deployed
✅ Application: introspect-app running (3 pods)
⏳ Next step: Create Ingress resource to route traffic

### What We Learned Today

**Kubernetes Networking Deep Dive:**
- kubectl port-forward connects to single pod (not load balanced)
- Service DNS: `<service>.<namespace>.svc.cluster.local`
- NAT layers: Pod → Node → Docker Host → Internet
- Traceroute limitations through NAT (ICMP from intermediate routers)
- Controller pattern: Watch API → Reconcile state → Repeat

**Namespaces:**
- Logical isolation and organization
- Production: Separate clusters for dev/staging/prod
- Namespaces within cluster: teams, apps, or functions
- Must exist before resources can be created in them

**Ingress Controllers:**
- Not the standard nginx image - custom controller + nginx
- Watches Ingress resources and auto-generates nginx config
- Controller pattern in action
- Port mappings required in kind config for local access

**Cluster Operations:**
- Practiced node draining (pods reschedule to other nodes)
- Rolling updates preserve availability
- Images must be loaded into kind after cluster recreation
- Declarative YAML preferred over imperative commands

### Next Steps

**Immediate (Next Session):**
1. Create Ingress resource for introspect-app
2. Test access via `http://localhost` (no port-forward needed!)
3. Practice troubleshooting exercises (see interview-prep-exercises.md)

**Interview Prep Focus:**
- CrashLoopBackOff, Pending, ImagePullBackOff scenarios
- Resource requests/limits and QoS classes
- PV/PVC troubleshooting
- kubectl get/describe/logs/exec mastery
- Node troubleshooting and capacity analysis
- Autoscaling (HPA/VPA) concepts

### Configuration Files

- Cluster config: `/Users/gwr/dev/k8s/kind-config.yaml` (updated with port mappings)
- App manifests: `/Users/gwr/dev/k8s/introspect-app/k8s/`
- Interview exercises: `/Users/gwr/dev/k8s/interview-prep-exercises.md`
- Setup notes: `/Users/gwr/dev/k8s/kubernetes-setup-notes.md`
- This summary: `/Users/gwr/dev/k8s/cluster-summary.md`

### Quick Reference Commands

```bash
# Access app (once Ingress created)
http://localhost

# View app resources
kubectl get all -n introspect

# View ingress controller
kubectl get all -n ingress-nginx

# Cluster info
kubectl cluster-info
kubectl get nodes -o wide
kubectl get pods -A -o wide

# Debugging
kubectl describe pod <pod> -n introspect
kubectl logs <pod> -n introspect
kubectl exec -it <pod> -n introspect -- sh

# Load image after cluster recreation
kind load docker-image introspect-app:latest --name interview-prep
```
