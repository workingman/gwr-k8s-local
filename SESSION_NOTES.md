# Session Notes - 2025-11-03

## Session Summary

Created a production-ready runbook for recreating the gwr-prod kind-based Kubernetes cluster from scratch.

## What We Accomplished

### 1. Repository Organization
- ✅ Initialized git repository
- ✅ Organized files into logical structure:
  - `docs/` - Documentation and learning notes
  - `apps/` - Application deployments (n8n, introspect-app, etc.)
  - `archive/` - Historical session files
- ✅ Created comprehensive README.md
- ✅ Added .gitignore (excludes .claude/ and persistent-storage/)

### 2. Cluster Configuration
- ✅ Created explicit network configuration in kind-config.yaml:
  - Pod subnet: 10.244.0.0/16
  - Service subnet: 10.96.0.0/12
  - Docker network: 172.18.0.0/16 (automatic)
- ✅ Configured persistent storage with host path mounts:
  - Mac: `/Users/gwr/dev/k8s/persistent-storage`
  - Node: `/mnt/data`
  - Survives cluster deletion/recreation

### 3. RUNBOOK.md - Complete Cluster Recreation Guide
**Two-step cluster setup:**
1. Create cluster with kind-config.yaml
2. Install and patch ingress-nginx

**Key learnings:**
- Simplified approach: NO MetalLB (tried and reverted)
- Traffic flow: Browser → localhost:80 → extraPortMappings → control-plane:80 → ingress-nginx → services
- **Critical fix:** ingress-nginx must run on control-plane node (added nodeSelector patch)
- Use `/etc/hosts` with `127.0.0.1` for application hostnames

### 4. n8n Deployment
- ✅ Created proper persistent storage setup:
  - PersistentVolume pointing to `/mnt/data/n8n`
  - PersistentVolumeClaim binding to specific PV
  - Deployment mounting to `/home/node/.n8n`
- ✅ Fixed initial storage configuration (was using wrong paths)
- ✅ Ingress working: http://n8n.local
- ✅ Workflows will persist across cluster deletion

### 5. Key Technical Decisions

**Chose simplicity over complexity:**
- ❌ MetalLB - Added, tested, removed (routing issues on Mac, unnecessary complexity)
- ✅ extraPortMappings - Simpler, works perfectly with localhost access
- ✅ Host path storage - Simple, persistent, backed up by Time Machine

**Why no MetalLB:**
- Docker Desktop on Mac runs containers in VM
- No automatic routing from Mac → Docker bridge networks (172.18.x.x)
- extraPortMappings provides clean localhost access without routing complexity
- LoadBalancer services can still exist (status: pending) without breaking anything

### 6. Git Commits
- Initial commit: Repository structure and configuration
- Added persistent storage configuration
- Added MetalLB (experimental)
- Removed MetalLB (reverted to simpler setup)
- Added ingress-nginx nodeSelector patch

## Current Cluster State

**Running:**
- ✅ gwr-prod cluster (4 nodes: 1 control-plane + 3 workers)
- ✅ ingress-nginx (on control-plane node)
- ✅ n8n (1 replica, working ingress at http://n8n.local)

**Not running:**
- ⏸️ introspect-app (has YAMLs, needs deployment)

## Configuration Files Status

**Production-ready:**
- ✅ kind-config.yaml (with persistent storage mounts)
- ✅ RUNBOOK.md (complete 2-step setup + verification)
- ✅ README.md (overview and quick start)
- ✅ apps/n8n/* (6 YAMLs: namespace, pv, pvc, deployment, service, ingress)

**Needs review:**
- 📝 apps/introspect-app/yamls/* (5 YAMLs, need to verify persistent storage not needed)

## Important Lessons Learned

### Ingress-nginx on kind
1. The official kind manifest uses LoadBalancer type (expects MetalLB OR cloud provider)
2. Without MetalLB, service shows `<pending>` but that's OK
3. **Critical:** Must patch deployment to run on control-plane node:
   ```bash
   kubectl patch deployment -n ingress-nginx ingress-nginx-controller \
     --type='json' \
     -p='[{"op": "add", "path": "/spec/template/spec/nodeSelector", "value": {"ingress-ready": "true"}}]'
   ```
4. extraPortMappings only forward to control-plane node (not workers)

### Persistent Storage Pattern
```
Mac: /Users/gwr/dev/k8s/persistent-storage/<app-name>
  ↓ (kind extraMounts)
Node: /mnt/data/<app-name>
  ↓ (PV hostPath)
Pod: <app-specific-path>
  ↓ (PVC + volumeMount)
Container filesystem
```

### /etc/hosts Pattern
For each ingress-enabled app:
```
127.0.0.1 app-name.local
```

## Next Session Tasks

### Immediate
1. **Deploy introspect-app**
   - Review YAMLs in apps/introspect-app/yamls/
   - Apply in correct order (namespace → deployment → service → ingress)
   - Add to /etc/hosts: `127.0.0.1 introspect.local`
   - Verify load balancing across multiple pods

2. **Troubleshooting Practice**
   - Review exercises in archive/scaleops-test.txt
   - Practice debugging scenarios:
     - CrashLoopBackOff
     - ImagePullBackOff
     - Pending pods
     - Service connectivity issues
   - Use apps/fails/* for deliberate failure scenarios

### Future Enhancements
- [ ] Tailscale funnel integration (see ../pop/framework/SESSION_NOTES.md)
- [ ] Document /etc/hosts management strategy
- [ ] Create helper script for common operations?
- [ ] Monitoring/observability setup
- [ ] Backup automation for persistent-storage/

## Reference Commands

**Cluster management:**
```bash
# Recreate cluster from scratch (see RUNBOOK.md for full procedure)
kind delete cluster --name gwr-prod
kind create cluster --name gwr-prod --config kind-config.yaml

# Verify ingress-nginx location
kubectl get pods -n ingress-nginx -o wide
# Should show NODE = gwr-prod-control-plane

# Test ingress without browser
curl -v -H "Host: app.local" http://localhost
```

**Debugging:**
```bash
# Check what's inside persistent storage
ls -lah /Users/gwr/dev/k8s/persistent-storage/

# View inside kind node
docker exec -it gwr-prod-control-plane ls -la /mnt/data/

# Check ingress logs
kubectl logs -n ingress-nginx deployment/ingress-nginx-controller --tail=50

# Verify service endpoints
kubectl get endpoints -n <namespace>
```

## Questions for Future Investigation

1. How to best manage /etc/hosts entries? (Manual is fine for now)
2. Should we create a simple "cluster reset" script?
3. Do we want any cluster-level monitoring (Prometheus/Grafana)?
4. Should we document the Helm approach for comparison?

## Files Changed This Session

**Created:**
- RUNBOOK.md
- README.md
- SESSION_NOTES.md (this file)
- .gitignore
- apps/n8n/1-namespace.yaml
- apps/n8n/2-pv.yaml
- apps/n8n/3-pvc.yaml
- apps/n8n/4-deployment.yaml
- apps/n8n/5-service.yaml
- apps/n8n/6-ingress.yaml

**Modified:**
- kind-config.yaml (added networking section and extraMounts)
- Directory structure (organized into docs/, apps/, archive/)

**Archived:**
- metallb-config.yaml (moved to archive/)

## Session End Status

**Cluster health:** ✅ Healthy
**n8n:** ✅ Running and accessible
**introspect-app:** ⏸️ Ready to deploy
**Git:** ✅ All changes committed
**Documentation:** ✅ Complete and tested

---

*Next session: Deploy introspect-app and practice troubleshooting scenarios*
