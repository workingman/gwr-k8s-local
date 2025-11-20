# GKE VPC-Native Networking Explanation

## Your Question: Why are secondary ranges larger than the primary?

```
Primary:    10.0.0.0/24    (254 addresses for nodes)
Secondary:  10.244.0.0/16  (65,534 addresses for pods)
Secondary:  10.96.0.0/16   (65,534 addresses for services)
```

## The Answer: They're Not Nested!

**Key Concept:** Secondary ranges are NOT subnets OF the primary range. They're **separate, parallel address spaces** defined on the same subnet resource.

### How It Works

```
┌─────────────────────────────────────────────────────────────┐
│  GCP Subnet: gwr-prod-gke-subnet                            │
│                                                               │
│  ┌─────────────────────────────────────────────────────┐    │
│  │ Primary Range: 10.0.0.0/24                          │    │
│  │ Purpose: VM Node IPs                                │    │
│  │ Examples:                                           │    │
│  │   - 10.0.0.2  → gwr-prod-gke-node-1                │    │
│  │   - 10.0.0.3  → gwr-prod-gke-node-2                │    │
│  │   - 10.0.0.4  → gwr-prod-gke-node-3                │    │
│  │                                                      │    │
│  │ These are "real" IPs - the VMs actually have NICs   │    │
│  │ with these addresses on the VPC network.            │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                               │
│  ┌─────────────────────────────────────────────────────┐    │
│  │ Secondary Range "pods": 10.244.0.0/16               │    │
│  │ Purpose: Pod Alias IPs                              │    │
│  │ Examples:                                           │    │
│  │   - 10.244.0.5  → pod-abc (on node 10.0.0.2)       │    │
│  │   - 10.244.1.20 → pod-xyz (on node 10.0.0.3)       │    │
│  │                                                      │    │
│  │ These are "alias IPs" - routed TO the nodes but     │    │
│  │ not part of the node's primary network.             │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                               │
│  ┌─────────────────────────────────────────────────────┐    │
│  │ Secondary Range "services": 10.96.0.0/16            │    │
│  │ Purpose: ClusterIP Virtual IPs                      │    │
│  │ Examples:                                           │    │
│  │   - 10.96.5.100 → my-service (virtual, load-bal)   │    │
│  │   - 10.96.0.1   → kubernetes service (API)         │    │
│  │                                                      │    │
│  │ These are virtual IPs managed by kube-proxy,        │    │
│  │ implemented via iptables/eBPF on nodes.             │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                               │
│  All three ranges are independent and non-overlapping!       │
└─────────────────────────────────────────────────────────────┘
```

## Why This Design?

### 1. **Efficiency**
- **Nodes:** You only need a few IPs (3 nodes = 3 IPs)
  - /24 gives you 254 addresses (plenty of room)
- **Pods:** You need LOTS of IPs (hundreds or thousands of pods)
  - /16 gives you 65,534 addresses
- **Services:** You need moderate IPs (dozens to hundreds of services)
  - /16 gives you 65,534 addresses (over-provisioned but safe)

### 2. **IP Aliasing (Alias IPs)**
Pod IPs are "alias IPs" that GCP routes to the node VMs:

```
┌──────────────────────┐
│ Node: 10.0.0.2       │
│ (Primary IP)         │
│                      │
│ Pods running here:   │
│  → 10.244.0.5        │ ← Alias IP (routed to node)
│  → 10.244.0.6        │ ← Alias IP (routed to node)
│  → 10.244.0.7        │ ← Alias IP (routed to node)
└──────────────────────┘
```

GCP's VPC automatically routes:
- Traffic to `10.244.0.5` → Node `10.0.0.2`
- Node `10.0.0.2` → Pod with IP `10.244.0.5`

### 3. **No NAT Required**
Unlike traditional Kubernetes (with bridge networking), pod IPs are **first-class VPC citizens**:
- Pods can be reached directly from anywhere in the VPC
- No NAT or IP masquerading needed
- Better performance
- Simpler network debugging

## Comparison: Traditional vs VPC-Native

### Traditional Kubernetes (kind, kubeadm)
```
Node IP: 172.18.0.2 (real)
│
└─ Docker bridge: 10.244.0.0/24 (virtual, on node)
   │
   ├─ Pod: 10.244.0.5 (NAT'd through node)
   └─ Pod: 10.244.0.6 (NAT'd through node)

Traffic flow:
External → 172.18.0.2 → NAT → 10.244.0.5
```

### GKE VPC-Native
```
Node IP: 10.0.0.2 (primary)
Pod IPs: 10.244.0.5, 10.244.0.6 (alias IPs, routed)

Traffic flow:
External → 10.244.0.5 (direct, VPC routing)
```

## How GCP Routes Secondary Ranges

GCP maintains routing tables that know which pod IPs belong to which nodes:

```
VPC Route Table:
─────────────────────────────────────────────────────────
Destination          Next Hop           Type
─────────────────────────────────────────────────────────
10.0.0.0/24         Local VPC          Subnet route
10.244.0.0/24       Node 10.0.0.2      Alias route
10.244.1.0/24       Node 10.0.0.3      Alias route
10.244.2.0/24       Node 10.0.0.4      Alias route
10.96.0.0/16        Virtual (kube)     Service route
```

Each node gets a **slice** of the /16 pod range:
- Node 1: 10.244.0.0/24 (256 pod IPs)
- Node 2: 10.244.1.0/24 (256 pod IPs)
- Node 3: 10.244.2.0/24 (256 pod IPs)
- ...up to 256 nodes total (256 × 256 = 65,536 pods)

## Checking Your Actual Configuration

After cluster is ready, you can see the IP allocation:

```bash
# View subnet details
gcloud compute networks subnets describe gwr-prod-gke-subnet \
  --region=northamerica-northeast1 \
  --project=dgbi-projects

# View IP allocation per node
gcloud container clusters describe gwr-prod-gke \
  --location=northamerica-northeast1-a \
  --project=dgbi-projects \
  --format="value(clusterIpv4Cidr,servicesIpv4Cidr)"

# See which pod CIDR is assigned to each node
kubectl get nodes -o custom-columns=\
NAME:.metadata.name,\
POD_CIDR:.spec.podCIDR,\
POD_CIDRS:.spec.podCIDRs
```

## Benefits of VPC-Native Networking

1. **Direct pod connectivity** - No NAT, pods are routable within VPC
2. **Better performance** - Fewer hops, less overhead
3. **Simpler debugging** - Pods have "real" IPs
4. **Firewall rules** - Can apply VPC firewall rules to pod IPs
5. **Peering works** - Peered VPCs can reach pods directly
6. **Hybrid connectivity** - On-prem networks can reach pods via VPN/Interconnect

## Summary

**Your /24 primary is perfect** - it's only for the actual VM nodes (max 3 nodes = 3 IPs).

**Your /16 secondaries are separate** - they're not "inside" the /24, they're parallel address spaces that GCP routes efficiently.

Think of it like this:
- Primary range = physical apartment addresses
- Secondary ranges = apartment unit numbers (lots more of them!)

The subnet resource groups them together, but they're logically independent address spaces.
