# gwr-prod Kubernetes Cluster

Local Kubernetes cluster for development and experimentation using kind (Kubernetes in Docker).

## Quick Start

See [RUNBOOK.md](RUNBOOK.md) for complete cluster recreation procedures.

**TL;DR:**
```bash
kind create cluster --name gwr-prod --config kind-config.yaml
kubectl apply -f https://raw.githubusercontent.com/metallb/metallb/v0.14.8/config/manifests/metallb-native.yaml
kubectl wait --namespace metallb-system --for=condition=ready pod --selector=app=metallb --timeout=90s
kubectl apply -f metallb-config.yaml
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/main/deploy/static/provider/kind/deploy.yaml
```

## Repository Structure

```
.
├── RUNBOOK.md           # Complete cluster recreation procedures
├── kind-config.yaml     # kind cluster configuration
├── docs/                # Documentation and learning notes
├── apps/                # Application deployments and experiments
└── archive/             # Historical files and session notes
```

## Cluster Specifications

- **Name:** gwr-prod
- **Nodes:** 4 (1 control-plane + 3 workers)
- **LoadBalancer:** MetalLB (IP pool: 172.18.255.200-250)
- **Ingress:** nginx-ingress-controller
- **Access:** http://localhost and https://localhost
- **Persistent Storage:** Host path mount for application data

## Documentation

- **[RUNBOOK.md](RUNBOOK.md)** - Authoritative cluster recreation guide
- **[docs/kubernetes-setup-notes.md](docs/kubernetes-setup-notes.md)** - Learning notes and K8s concepts
- **[docs/cluster-summary.md](docs/cluster-summary.md)** - Historical cluster state (deprecated, see RUNBOOK.md)
- **[docs/interview-prep-exercises.md](docs/interview-prep-exercises.md)** - Practice exercises
- **[docs/interview-prep-progress.md](docs/interview-prep-progress.md)** - Progress tracking

## Future Enhancements

- Tailscale funnel integration for external access (see ../pop/framework/SESSION_NOTES.md)
- Monitoring and observability
- Application-specific documentation

## Prerequisites

- Docker Desktop running
- kubectl installed
- kind installed
