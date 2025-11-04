# Kubernetes Interview Prep - Setup Notes

## Environment Setup

### Installed Tools
- **Docker Desktop** v28.5.1 (via Homebrew)
- **kubectl** v1.34.1 (via Homebrew)
- **kind** v0.30.0 (via Homebrew)

### Installation Commands Used
```bash
# Had to create this directory first (needed sudo in terminal)
sudo mkdir -p /usr/local/cli-plugins

# Then installed
brew install --cask docker
brew install kubectl
brew install kind
```

## Kubernetes Architecture Overview

### Component Hierarchy
```
Deployment (desired state, rolling updates)
  ↓ creates & manages
ReplicaSet (ensures N pods exist)
  ↓ creates & monitors
Pods (actual instances)
  ↓ contain
Containers (your application)

Service (separate)
  ↓ routes to (via label selectors)
Pods (matching labels)

Scheduler
  ↓ assigns
Pods → Nodes (physical/VM machines)
```

### Key Relationships

**Containers → Pods:**
- Containers that work together closely = same pod
- Each pod = one instance of your app (possibly with sidecars)
- Multiple replicas = multiple separate pods (each with same containers)

**Pods → Nodes:**
- By default: scheduler tries to spread pods but doesn't guarantee it
- Multiple pods can run on same node
- Use `podAntiAffinity` to force spreading across nodes
- Use `topologySpreadConstraints` for balanced distribution

**Service → Pods:**
- Service provides stable endpoint (ClusterIP)
- Routes traffic to all matching pods (label selector)
- Service doesn't care about Deployments - only pod labels

**Deployment → Pods:**
- Deployment manages ReplicaSets
- ReplicaSet ensures correct number of pods exist
- Self-healing: if pod dies, new one created
- Rolling updates: new ReplicaSet created, old pods gradually replaced

## Network Architecture

### kind Network Layers (Using Defaults)

```
Layer 1: Docker/Node Network
  Range: 172.18.0.0/16
  Used by: Node containers (kind "nodes")
  Managed by: Docker bridge network

Layer 2: Pod Network
  Range: 10.244.0.0/16 (entire cluster)
  Per-node: 10.244.X.0/24 (where X = node number)
  Used by: Pods
  Managed by: kindnetd (CNI plugin)

Layer 3: Service Network
  Range: 10.96.0.0/12
  Used by: Service ClusterIPs (virtual IPs)
  Managed by: kube-proxy (iptables/IPVS rules)
```

### Network Flow Example

**Pod on Node 1 → Pod on Node 2:**
```
Pod (10.244.1.10)
  ↓ veth pair
cni0 bridge (10.244.1.1)
  ↓ routing table
Docker bridge (172.18.0.x)
  ↓
Node 2 eth0
  ↓ cni0 bridge
Pod (10.244.2.10)
```

### RFC 1918 Private IP Ranges
- **10.0.0.0/8** (10.0.0.0 - 10.255.255.255)
- **172.16.0.0/12** (172.16.0.0 - 172.31.255.255) ← 172.18.x.x is here
- **192.168.0.0/16** (192.168.0.0 - 192.168.255.255)

## kind Cluster Configuration

### Single Node Cluster
```bash
kind create cluster --name test-cluster
```

### Multi-Node Cluster (Recommended for Interview Prep)
```yaml
# kind-config.yaml
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
nodes:
- role: control-plane
- role: worker
- role: worker
- role: worker
```

```bash
kind create cluster --name multi-node --config kind-config.yaml
```

**Result:** 1 control plane + 3 worker nodes (4 Docker containers total)

### Resource Considerations
- 1 node: ~1GB RAM
- 4 nodes (1 control + 3 workers): ~4-5GB RAM
- Recommended: 8GB+ RAM on Mac

## Multi-Cluster Setup

### Two Isolated Clusters
```bash
kind create cluster --name cluster1
kind create cluster --name cluster2

# Switch between them
kubectl config use-context kind-cluster1
kubectl config use-context kind-cluster2
```

**Network Isolation:**
- Each cluster gets own Docker network
- cluster1: 172.18.0.0/16
- cluster2: 172.19.0.0/16
- Can use same pod CIDRs (no conflict - isolated)

### Shared Network for Inter-Cluster Communication
```bash
# Create shared Docker network
docker network create multi-cluster --subnet=172.20.0.0/16

# Create cluster with different pod CIDRs
# cluster1: podSubnet: 10.244.0.0/16
# cluster2: podSubnet: 10.245.0.0/16

# Connect nodes to shared network
docker network connect multi-cluster cluster1-control-plane
docker network connect multi-cluster cluster2-control-plane
# ... etc for all nodes
```

## Essential kubectl Commands

### Context Management
```bash
kubectl config get-contexts          # List all clusters
kubectl config use-context <name>    # Switch cluster
kubectl config current-context       # Show current cluster
```

### Node Operations
```bash
kubectl get nodes                    # List nodes
kubectl get nodes -o wide            # Show IPs
kubectl describe node <name>         # Node details
kubectl drain <node>                 # Evict pods (maintenance)
kubectl uncordon <node>              # Re-enable scheduling
```

### Pod Operations
```bash
kubectl get pods                     # List pods
kubectl get pods -o wide             # Show node placement & IPs
kubectl get pods --all-namespaces    # All namespaces
kubectl describe pod <name>          # Pod details
kubectl logs <pod>                   # Pod logs
kubectl exec -it <pod> -- bash       # Shell into pod
```

### Deployment Operations
```bash
kubectl create deployment <name> --image=<image> --replicas=3
kubectl get deployments
kubectl scale deployment <name> --replicas=5
kubectl set image deployment/<name> <container>=<new-image>
kubectl rollout status deployment/<name>
kubectl rollout undo deployment/<name>
kubectl delete deployment <name>
```

### Service Operations
```bash
kubectl expose deployment <name> --port=80 --type=ClusterIP
kubectl get services
kubectl get svc <name> -o yaml
kubectl get endpoints               # See pod IPs behind services
```

### Debugging
```bash
kubectl get events --sort-by=.metadata.creationTimestamp
kubectl logs <pod> -f                # Follow logs
kubectl logs <pod> -c <container>    # Specific container
kubectl port-forward <pod> 8080:80   # Forward port to local
```

## Docker Commands for kind

### Cluster Management
```bash
kind get clusters                    # List clusters
kind delete cluster --name <name>    # Delete cluster
kind delete clusters --all           # Delete all
```

### Node Inspection
```bash
docker ps                            # See kind node containers
docker exec -it <node> bash          # Shell into node

# Inside node container:
ip addr show                         # Network interfaces
ip route                             # Routing table
iptables -t nat -L                   # kube-proxy rules
```

### Network Inspection
```bash
docker network ls                    # List networks
docker network inspect kind          # See node IPs
docker network inspect <network>     # Details
```

## Key Concepts for Interview

### Pod Scheduling & Distribution
- **Default:** Scheduler tries to spread but no guarantee
- **podAntiAffinity (required):** Forces pods on different nodes
  - If not enough nodes → pods stay Pending
- **podAntiAffinity (preferred):** Best-effort spreading
- **topologySpreadConstraints:** Balanced distribution (maxSkew)

### Service Types
- **ClusterIP:** Internal only (default)
- **NodePort:** Exposes on each node's IP at static port
- **LoadBalancer:** Cloud provider LB (not available in kind without MetalLB)
- **ExternalName:** DNS CNAME record

### Storage
- **Volume:** Pod-level storage (dies with pod)
- **PersistentVolume (PV):** Cluster-level storage resource
- **PersistentVolumeClaim (PVC):** Request for storage (binds to PV)

### Namespaces
- **default:** Where pods go unless specified
- **kube-system:** K8s system components
- **kube-public:** Publicly readable
- **kube-node-lease:** Node heartbeats

### Control Plane Components
- **API Server:** REST API frontend, all requests go here
- **etcd:** Key-value store for cluster state
- **Scheduler:** Assigns pods to nodes
- **Controller Manager:** Runs controllers (Deployment, ReplicaSet, etc.)

### Node Components
- **kubelet:** Agent ensuring pods run correctly
- **kube-proxy:** Network proxy (iptables/IPVS rules)
- **Container Runtime:** Runs containers (containerd, Docker, CRI-O)

## Next Steps for Interview Prep

1. **Create multi-node kind cluster**
   - Practice with 3-4 nodes
   - Deploy apps and observe pod distribution

2. **Practice deployments**
   - Create deployments with different replica counts
   - Scale up/down
   - Rolling updates
   - Rollbacks

3. **Service discovery**
   - Create different service types
   - Test pod-to-service communication
   - Understand DNS (service-name.namespace.svc.cluster.local)

4. **Pod scheduling**
   - Use node selectors
   - Try affinity/anti-affinity
   - Topology spread constraints

5. **Debugging scenarios**
   - Pods in Pending state
   - CrashLoopBackOff
   - ImagePullBackOff
   - Service connectivity issues

6. **ConfigMaps & Secrets**
   - Store configuration
   - Mount as volumes vs environment variables
   - Update and rolling restart

7. **Resource limits**
   - CPU/Memory requests and limits
   - ResourceQuotas
   - LimitRanges

8. **Multi-cluster concepts**
   - Service mesh basics (Istio)
   - Multi-cluster service discovery
   - Federation

## Useful Resources

- **Official Docs:** https://kubernetes.io/docs/
- **kubectl Cheat Sheet:** https://kubernetes.io/docs/reference/kubectl/cheatsheet/
- **kind Docs:** https://kind.sigs.k8s.io/
- **Mermaid Live:** https://mermaid.live (for diagrams)

## Current Working Directory
```
/Users/gwr/dev/k8s
```

## Notes
- Docker Desktop must be running for kind to work
- Each kind "node" is a Docker container
- kind is great for local dev/testing but not production
- For production, use: EKS, GKE, AKS, or self-managed clusters
