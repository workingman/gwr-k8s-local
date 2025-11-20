# Session Notes - 2025-11-20

## Current Status
- Cluster: kind gwr-prod cluster deleted
- n8n: Gracefully shut down before cluster deletion
- Data: PVC data lost (kind uses hostPath by default, data stored in container filesystem)

## Key Learning
When deleting a kind cluster, PVC data is lost because:
- Default kind PVs use hostPath inside the node containers
- Node containers are removed when cluster is deleted
- No separate Docker volumes created unless explicitly configured

## Next Session Tasks

### Priority: Configure Docker Persistent Volumes
Set up kind cluster to use actual Docker volumes that survive cluster deletion:
- Configure kind cluster config to use Docker volumes instead of hostPath
- Ensures PVC data persists across cluster deletion/recreation
- Alternative: Set up regular backup process for important PVCs

### Reference from Previous Sessions
- RUNBOOK.md has complete cluster recreation procedure
- kind-config.yaml has current configuration (uses extraMounts with hostPath)
- apps/n8n/* has n8n deployment manifests

## Quick Cluster Recreation
```bash
kind create cluster --name gwr-prod --config kind-config.yaml
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/main/deploy/static/provider/kind/deploy.yaml
kubectl patch deployment -n ingress-nginx ingress-nginx-controller \
  --type='json' \
  -p='[{"op": "add", "path": "/spec/template/spec/nodeSelector", "value": {"ingress-ready": "true"}}]'
```

---

*Previous detailed notes available in git history if needed*
