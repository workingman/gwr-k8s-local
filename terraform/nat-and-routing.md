# NAT and Routing in GKE VPC-Native Networking

## Your Question: Does NAT only happen at the inbound load balancer?

**Short answer:** For inbound traffic, the Load Balancer acts as a reverse proxy (source NAT). For outbound traffic, Cloud NAT or node masquerading handles it. For pod-to-pod and VPC-internal traffic, there's NO NAT!

## Traffic Flow Scenarios

### 1. External → Pod (Inbound via Ingress/LoadBalancer)

```
┌─────────────────────────────────────────────────────────────┐
│ Internet Client: 1.2.3.4                                    │
└──────────────┬──────────────────────────────────────────────┘
               │ HTTPS to example.com
               │ Source: 1.2.3.4
               │ Dest: 34.95.x.x (LB external IP)
               ↓
┌─────────────────────────────────────────────────────────────┐
│ Google Cloud Load Balancer                                  │
│ - Terminates TLS                                            │
│ - Acts as reverse proxy                                     │
│ - SOURCE NAT: Changes source IP to LB internal IP          │
│ - Preserves original client IP in X-Forwarded-For header   │
└──────────────┬──────────────────────────────────────────────┘
               │ HTTP to backend
               │ Source: 10.128.0.x (LB internal IP)
               │ Dest: 10.244.0.5 (Pod IP)
               │ X-Forwarded-For: 1.2.3.4
               ↓
┌─────────────────────────────────────────────────────────────┐
│ Pod: 10.244.0.5                                             │
│ - Receives traffic from LB internal IP                     │
│ - Sees LB IP as source (not original client)               │
│ - Can read X-Forwarded-For for real client IP              │
└─────────────────────────────────────────────────────────────┘
```

**YES, there IS NAT here!** The Load Balancer:
- Terminates the client connection
- Opens a new connection to the pod
- Changes source IP to LB's internal IP
- This is **Source NAT (SNAT)** or "reverse proxy" behavior

### 2. Pod → Internet (Outbound)

```
┌─────────────────────────────────────────────────────────────┐
│ Pod: 10.244.0.5                                             │
│ Wants to reach api.example.com (8.8.8.8)                   │
└──────────────┬──────────────────────────────────────────────┘
               │ Source: 10.244.0.5 (private)
               │ Dest: 8.8.8.8 (public)
               ↓
┌─────────────────────────────────────────────────────────────┐
│ Node: 10.0.0.2                                              │
│ VPC routing sends traffic to Cloud Router                  │
└──────────────┬──────────────────────────────────────────────┘
               │
               ↓
┌─────────────────────────────────────────────────────────────┐
│ Cloud NAT (if configured)                                   │
│ - SOURCE NAT: Changes 10.244.0.5 → External NAT IP         │
│ - Allows private pods to reach internet                    │
└──────────────┬──────────────────────────────────────────────┘
               │ Source: 34.95.x.x (Cloud NAT IP)
               │ Dest: 8.8.8.8
               ↓
┌─────────────────────────────────────────────────────────────┐
│ Internet: 8.8.8.8                                           │
│ Sees traffic from 34.95.x.x (not pod IP)                   │
└─────────────────────────────────────────────────────────────┘
```

**YES, there IS NAT here too!**
- Pod IPs (10.244.x.x) are private
- Can't route on the internet
- Cloud NAT translates to public IP

**Alternative:** If you don't configure Cloud NAT, GKE falls back to **IP masquerading** on the node:
- Node does SNAT using its own IP (10.0.0.2 → node's external IP if it has one)

### 3. Pod → Pod (Same Cluster)

```
┌─────────────────────────────────────────────────────────────┐
│ Pod A: 10.244.0.5 (on Node 1: 10.0.0.2)                    │
└──────────────┬──────────────────────────────────────────────┘
               │ Source: 10.244.0.5
               │ Dest: 10.244.1.20
               ↓
┌─────────────────────────────────────────────────────────────┐
│ Node 1 routing table                                        │
│ "10.244.1.0/24 is on Node 2 (10.0.0.3)"                    │
└──────────────┬──────────────────────────────────────────────┘
               │ Packet forwarded to Node 2
               │ NO NAT! Preserves source/dest
               ↓
┌─────────────────────────────────────────────────────────────┐
│ Node 2: 10.0.0.3                                            │
│ Routes to local pod 10.244.1.20                             │
└──────────────┬──────────────────────────────────────────────┘
               │ NO NAT!
               ↓
┌─────────────────────────────────────────────────────────────┐
│ Pod B: 10.244.1.20                                          │
│ Sees source IP: 10.244.0.5 (original pod!)                 │
└─────────────────────────────────────────────────────────────┘
```

**NO NAT!** This is the beauty of VPC-native networking:
- Pod IPs are routable within the VPC
- Direct pod-to-pod communication
- No masquerading, no NAT
- Better performance and easier debugging

### 4. Pod → Service (ClusterIP)

```
┌─────────────────────────────────────────────────────────────┐
│ Pod A: 10.244.0.5                                           │
│ Connects to: my-service:80 (DNS resolves to 10.96.5.100)   │
└──────────────┬──────────────────────────────────────────────┘
               │ Source: 10.244.0.5
               │ Dest: 10.96.5.100 (ClusterIP)
               ↓
┌─────────────────────────────────────────────────────────────┐
│ Node's kube-proxy (iptables/eBPF)                           │
│ - Intercepts traffic to 10.96.5.100                         │
│ - DNAT: Changes dest to real pod IP (e.g., 10.244.1.20)    │
│ - Load balances across pod endpoints                        │
└──────────────┬──────────────────────────────────────────────┘
               │ Source: 10.244.0.5 (unchanged)
               │ Dest: 10.244.1.20 (changed from service IP)
               ↓
┌─────────────────────────────────────────────────────────────┐
│ Pod B: 10.244.1.20 (backend pod)                            │
│ Sees source: 10.244.0.5 (original pod)                     │
│ Response goes back to 10.244.0.5 directly                  │
└─────────────────────────────────────────────────────────────┘
```

**Partial NAT (DNAT only):**
- Destination is rewritten (service IP → pod IP)
- Source is preserved (pod IP → pod IP)
- This is **Destination NAT (DNAT)**
- Return traffic is un-NAT'd automatically

### 5. VPC Peer or On-Prem → Pod

```
┌─────────────────────────────────────────────────────────────┐
│ Another GCP VPC or On-Prem Network                          │
│ Connected via VPC Peering or Cloud VPN/Interconnect         │
└──────────────┬──────────────────────────────────────────────┘
               │ Source: 192.168.1.10
               │ Dest: 10.244.0.5 (pod IP)
               ↓
┌─────────────────────────────────────────────────────────────┐
│ GCP VPC Routing                                             │
│ Routes 10.244.0.0/16 to GKE cluster nodes                   │
└──────────────┬──────────────────────────────────────────────┘
               │ NO NAT!
               ↓
┌─────────────────────────────────────────────────────────────┐
│ Node routes to Pod: 10.244.0.5                              │
│ Pod sees real source IP: 192.168.1.10                       │
└─────────────────────────────────────────────────────────────┘
```

**NO NAT!** This is another huge benefit:
- Pod IPs are routable across VPC peers
- On-prem can reach pods directly (if you advertise routes)
- No complex NAT or port-forwarding needed

## Summary Table

| Scenario | NAT Type | Where | Why |
|----------|----------|-------|-----|
| **Internet → Pod (Ingress)** | Source NAT (SNAT) | Load Balancer | LB is reverse proxy |
| **Pod → Internet** | Source NAT (SNAT) | Cloud NAT or Node | Private IPs need translation |
| **Pod → Pod** | None | N/A | VPC-native routing |
| **Pod → Service** | Dest NAT (DNAT) | kube-proxy on node | Service IP → Pod IP |
| **VPC/On-prem → Pod** | None | N/A | VPC routes are advertised |

## Key Insight: "No NAT" Within VPC

The revolutionary aspect of GKE VPC-native networking is **no NAT for intra-VPC traffic**:

```
Traditional K8s:
  VM 172.18.0.2
  └─ Bridge 10.244.0.0/24
     └─ Pod 10.244.0.5
        │
        └→ Traffic to OTHER pods is NAT'd through 172.18.0.2

GKE VPC-Native:
  VM 10.0.0.2 (primary IP)
  Pod 10.244.0.5 (alias IP)
  │
  └→ Traffic to OTHER pods uses 10.244.0.5 directly (no NAT!)
```

## Checking Your NAT Configuration

```bash
# Check if Cloud NAT is configured (it's not by default in our setup)
gcloud compute routers list --project=dgbi-projects

# Check node IP masquerade setting
kubectl get configmap kube-proxy -n kube-system -o yaml | grep -A 5 "masquerade"

# Test: See what IP external services see from your pod
kubectl run test --rm -it --image=curlimages/curl --restart=Never -- \
  curl -s https://ifconfig.me
# This will show either:
# - Cloud NAT IP (if configured)
# - Node's external IP (if using IP masquerade)
# - Will fail if no outbound connectivity
```

## Our Current Setup

Based on the Terraform we created:

1. ✅ **VPC-native enabled** (secondary ranges configured)
2. ❌ **Cloud NAT NOT configured** (not in our Terraform)
3. ✅ **Node IP masquerading** (GKE default fallback)

This means:
- **Inbound**: Load Balancer does SNAT ✓
- **Outbound**: Nodes do IP masquerading (pods NAT through node's IP) ✓
- **Pod-to-pod**: No NAT ✓
- **VPC-internal**: No NAT ✓

## Adding Cloud NAT (Optional)

If you want dedicated NAT IPs for outbound traffic (better than node masquerading):

```bash
# Create Cloud Router
gcloud compute routers create gwr-prod-router \
  --network=gwr-prod-gke-vpc \
  --region=northamerica-northeast1 \
  --project=dgbi-projects

# Create Cloud NAT
gcloud compute routers nats create gwr-prod-nat \
  --router=gwr-prod-router \
  --region=northamerica-northeast1 \
  --nat-all-subnet-ip-ranges \
  --auto-allocate-nat-external-ips \
  --project=dgbi-projects
```

This gives you:
- Dedicated NAT IPs (not shared with node IPs)
- Better logging and monitoring
- More stable outbound IPs (for allowlisting)
- Costs ~$0.045/hour (~$33/month) + data processing fees

## Visualizing NAT Points

```
                Internet
                   ↑
                   │ [NAT: Cloud NAT or Node Masquerade]
                   │
    ┌──────────────┴──────────────┐
    │                             │
[NAT: LB]                         │
    │                             │
    ↓                             │
┌─────────────────────────────────┴──────┐
│         GCP VPC                        │
│                                        │
│  Load Balancer ──→ [No NAT] ──→ Pods  │
│                                        │
│  Pod ←──[No NAT]──→ Pod                │
│  Pod ──→ [DNAT via kube-proxy] ──→ Svc│
│                                        │
│  Peered VPC ──→ [No NAT] ──→ Pods     │
│                                        │
└────────────────────────────────────────┘
```

The "no NAT within VPC" is what makes VPC-native networking special!
