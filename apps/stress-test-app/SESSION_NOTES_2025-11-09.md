# Session Notes - 2025-11-09

## Summary
Continued development of stress-test-app, focusing on fixing load distribution issues and optimizing the load generator for realistic HPA demonstrations.

## Issues Identified and Fixed

### 1. Headless Service Preventing Load Balancing
**Problem**: Worker service had `clusterIP: None`, making it a headless service that doesn't provide load balancing.

**Symptoms**:
- 2 pods at 100% CPU while others sat at 0%
- Requests not distributing across workers

**Fix**:
- Removed `clusterIP: None` from `yamls/07-services.yaml`
- Had to delete and recreate service (clusterIP is immutable)
- Service now has proper ClusterIP: 10.110.250.192

**Files Changed**:
- `yamls/07-services.yaml:18-34` - Removed headless service configuration

### 2. RPS Settings Too High for Work Duration
**Problem**: Math issue with load generation
- Work duration: 5 seconds
- Minimum RPS: 1 (1 request per second)
- Result: 5 concurrent requests minimum (RPS × duration)
- This was overwhelming even at the lowest setting

**Analysis**:
```
Concurrent requests = RPS × Work Duration
1 RPS × 5s = 5 concurrent requests
```

**Fix**:
1. Reduced work duration from 5s to 2s
2. Added fractional RPS buttons (0.1, 0.2, 0.5, 1, 2, 5)

**New Load Profile**:
- 0.1 RPS = 0.2 concurrent requests (very light)
- 0.2 RPS = 0.4 concurrent requests (light)
- 0.5 RPS = 1.0 concurrent request (should not trigger scaling)
- 1 RPS = 2.0 concurrent requests (starts to stress single pod)
- 2 RPS = 4.0 concurrent requests (should trigger scaling)
- 5 RPS = 10.0 concurrent requests (heavy load)

**Files Changed**:
- `app/server.js:207` - Default duration config: 5 → 2
- `app/server.js:375` - Default parameter: 5 → 2
- `app/server.js:673-678` - Updated RPS buttons
- `app/server.js:685` - Updated help text

### 3. parseInt() Truncating Fractional RPS Values
**Problem**: `parseInt(0.1)` returns 0, causing fractional RPS to be treated as "stop generator"

**Symptoms**:
- Clicking 0.1, 0.2, or 0.5 RPS showed "Load generator stopped"
- Only integer values (1, 2, 5) worked

**Fix**:
- Changed `parseInt(rps)` to `parseFloat(rps)` in load generator endpoint

**Files Changed**:
- `app/server.js:924` - parseInt → parseFloat

### 4. HTTP Keep-Alive Causing Connection Affinity
**Problem**: Node.js `fetch()` uses HTTP keep-alive by default
- Established persistent TCP connections to worker pods
- All requests reused the same connection(s)
- Kubernetes service load balancing only happens on NEW TCP connections
- Result: All traffic routed to 1-2 pods, others idle

**Symptoms**:
- Uneven load distribution across pods
- Some workers at 120m CPU, others at 1m CPU
- HPA saw average of 32% but individual pods maxed out

**Fix**:
- Switched from `fetch()` to native `http.request()`
- Added `Connection: 'close'` header to force TCP close after each request
- Set `agent: false` to disable connection pooling
- Each request now creates a fresh TCP connection

**Files Changed**:
- `app/server.js:5` - Added `const http = require('http')`
- `app/server.js:260-304` - Rewrote `sendWorkRequest()` function

**Technical Details**:
```javascript
// Before: fetch() with keep-alive (bad)
const response = await fetch(workerServiceUrl, {...});

// After: http.request() with connection close (good)
const options = {
  headers: {
    'Connection': 'close'  // Force new connection each time
  },
  agent: false  // Disable connection pooling
};
```

## Added Features

### Enhanced Logging
Added emoji-based logging to track request processing:
- 🚀 Request started with duration, intensity, worker hostname
- ✅ Request completed with processing time
- ❌ Request failed with error message

**Files Changed**:
- `app/server.js:379,414,425` - Added console.log statements with emojis and request IDs

## Resource Configuration Reference

### Worker Deployment Resources
```yaml
resources:
  requests:
    memory: "128Mi"
    cpu: "250m"      # HPA calculates % based on this
  limits:
    memory: "512Mi"
    cpu: "1000m"
```

### HPA Calculation
- HPA uses CPU **request** as baseline (250m)
- Target: 50% of request = 125m CPU
- Scale UP when: Average CPU > 125m
- Scale DOWN when: Average CPU < 125m

### Current HPA Settings
```yaml
minReplicas: 1
maxReplicas: 5
targets:
  cpu: 50%
  memory: 70%
behavior:
  scaleUp:
    stabilizationWindowSeconds: 15
    policies:
    - type: Pods
      value: 1
      periodSeconds: 30  # Add 1 pod every 30s
  scaleDown:
    stabilizationWindowSeconds: 60
    policies:
    - type: Percent
      value: 50
      periodSeconds: 15  # Remove 50% every 15s
```

## Deployment Steps Used

1. Build image: `docker build -t stress-test-app:latest .`
2. Load to kind: `kind load docker-image stress-test-app:latest --name gwr-prod`
3. Restart deployments: `kubectl rollout restart deployment/stress-test-controller deployment/stress-test-worker -n practice`
4. Wait for rollout: `kubectl rollout status deployment/stress-test-controller -n practice`

## Testing Commands

### Watch HPA scaling
```bash
kubectl get hpa -n practice -w
```

### Watch pod resource usage
```bash
kubectl top pods -n practice
```

### Watch worker logs (see load distribution)
```bash
kubectl logs -f -n practice -l app=stress-test-worker
```

### Check pod status
```bash
kubectl get pods -n practice -o wide
```

## Key Learnings

1. **Kubernetes service load balancing is connection-based**, not request-based
   - HTTP keep-alive breaks round-robin distribution
   - Must close connections to get fresh routing decisions

2. **HPA calculates CPU % based on requests, not limits**
   - Important for setting realistic scaling thresholds

3. **Load = RPS × Duration**
   - Need to balance both values for realistic demos
   - Too high on either parameter swamps the system

4. **Kind-specific considerations**:
   - Runs containers within containers
   - Shares host CPU resources across "nodes"
   - metrics-server still works correctly
   - No special HPA behavior

## Next Steps / Ideas

- Consider adding a "watch logs" button in the UI
- Add per-pod request count to metrics
- Visualize load distribution in the UI
- Add ability to adjust work duration from UI
- Consider showing TCP connection metrics

## Application Access

- URL: http://stress-test.local
- Namespace: practice
- Components:
  - 1x stress-test-controller (serves UI, sends requests)
  - 1-5x stress-test-worker (processes work requests, scales via HPA)
