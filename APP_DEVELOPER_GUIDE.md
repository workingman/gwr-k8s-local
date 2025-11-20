# App Developer Guide: Writing Portable Kubernetes YAMLs

## Overview

This guide helps you create Kubernetes manifests that work across different cluster environments (local kind clusters, GKE, EKS, AKS, etc.) without modification.

## Core Principles

**Platform independence means:**
- YAMLs work on any conformant Kubernetes cluster
- Infrastructure provides the implementation (StorageClass, LoadBalancer, etc.)
- No hardcoded platform-specific values
- Apps don't care where they run

## Required Standards

### 1. Images Must Be in a Registry

**❌ Don't do this:**
```yaml
spec:
  containers:
  - name: myapp
    image: myapp:latest
    imagePullPolicy: Never  # Only works with kind/minikube
```

**✅ Do this:**
```yaml
spec:
  containers:
  - name: myapp
    image: yourusername/myapp:latest  # Docker Hub
    # OR: gcr.io/project-id/myapp:latest  # Google Container Registry
    # OR: ghcr.io/username/myapp:latest   # GitHub Container Registry
    imagePullPolicy: IfNotPresent
```

**Why:** `imagePullPolicy: Never` assumes the image is loaded locally (kind/minikube). Cloud clusters need to pull from a registry.

**Recommendation:** Use Docker Hub public images for development, private registries for production.

### 2. Support Multiple Architectures

**✅ Build multi-arch images:**
```bash
# Build for both x86_64 and ARM64
docker buildx build --platform linux/amd64,linux/arm64 \
  -t yourusername/myapp:latest --push .
```

**✅ Add ARM64 tolerations (harmless on x86):**
```yaml
spec:
  template:
    spec:
      tolerations:
      - key: "kubernetes.io/arch"
        operator: "Equal"
        value: "arm64"
        effect: "NoSchedule"
      containers:
      - name: myapp
        image: yourusername/myapp:latest
```

**Why:** Some cloud providers use ARM nodes for cost savings (GKE t2a instances). Tolerations are ignored on x86 clusters, so this makes your app work everywhere.

### 3. Use PersistentVolumeClaims, Not hostPath

**❌ Don't do this:**
```yaml
volumes:
- name: data
  hostPath:
    path: /mnt/data  # Platform-specific, only works on kind
    type: DirectoryOrCreate
```

**✅ Do this:**
```yaml
# Create a PVC
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: myapp-data
spec:
  accessModes:
  - ReadWriteOnce
  resources:
    requests:
      storage: 1Gi
  # storageClassName: standard  # Optional, uses cluster default if omitted

---
# Use it in your deployment
volumes:
- name: data
  persistentVolumeClaim:
    claimName: myapp-data
```

**Why:**
- `hostPath` is platform-specific and doesn't work on managed clusters
- PVCs let the cluster provision appropriate storage (local-path on kind, GCE PD on GKE, EBS on EKS)
- Storage is automatically managed and cleaned up

**Important: App developers should NOT create StorageClasses**

StorageClasses are infrastructure resources (cluster-scoped, platform-specific provisioners). The cluster administrator provides StorageClasses, and apps consume them via PVCs.

- ✅ Use the cluster's default StorageClass (omit `storageClassName`)
- ✅ Reference infrastructure-provided StorageClasses by name
- ❌ Don't create custom StorageClasses in your app manifests
- If you need special storage characteristics, request a StorageClass from your infrastructure team

### 4. Always Specify Resource Requests and Limits

**❌ Don't do this:**
```yaml
containers:
- name: myapp
  image: yourusername/myapp:latest
  # No resources specified
```

**✅ Do this:**
```yaml
containers:
- name: myapp
  image: yourusername/myapp:latest
  resources:
    requests:
      cpu: 100m      # Minimum needed
      memory: 128Mi
    limits:
      cpu: 500m      # Maximum allowed
      memory: 512Mi
```

**Why:**
- Required for HorizontalPodAutoscaler to work
- Cluster autoscaler uses requests to decide when to add nodes
- Prevents apps from consuming all cluster resources
- Helps with scheduling and bin-packing

**Guidelines:**
- Start conservative, measure actual usage with `kubectl top pods`
- Requests should be close to actual average usage
- Limits should allow for spikes but prevent runaway processes

### 5. External Access: Use ClusterIP + Ingress (Not LoadBalancer)

**✅ Recommended pattern for external access:**
```yaml
# Service - ClusterIP (internal only, no extra cost)
apiVersion: v1
kind: Service
metadata:
  name: myapp
spec:
  type: ClusterIP  # Internal only
  selector:
    app: myapp
  ports:
  - port: 80
    targetPort: 8080
---
# Ingress - Routes via nginx-ingress (shared LoadBalancer)
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: myapp
spec:
  ingressClassName: nginx  # Uses nginx-ingress-controller
  rules:
  - host: myapp.example.com  # Change to your domain
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: myapp
            port:
              number: 80
```

**Why ClusterIP + Ingress?**
- **Cost-effective:** All apps share one nginx-ingress LoadBalancer (~$18/month total)
- **Platform-independent:** Works on kind, GKE, EKS, AKS (all use nginx-ingress)
- **Scalable:** Add unlimited apps without additional LoadBalancer costs
- **Standard pattern:** Industry best practice for multi-app clusters

**❌ Don't do this (expensive):**
```yaml
spec:
  type: LoadBalancer  # Each app = $18/month on cloud!
```

**Platform behavior:**
- **kind:** nginx-ingress (installed in RUNBOOK), routes via localhost:80
- **GKE:** nginx-ingress (single LoadBalancer ~$18/month for ALL apps)
- **EKS/AKS:** nginx-ingress (same pattern)

**Alternative for development:** Use `kubectl port-forward svc/myapp 8080:80` to avoid setting up DNS.

### 6. Ingress Configuration (nginx-ingress Standard)

**✅ Use nginx-ingress for platform independence:**
```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: myapp-ingress
spec:
  ingressClassName: nginx  # Works on kind, GKE, EKS, AKS
  rules:
  - host: myapp.example.com  # Change to real domain or use /etc/hosts locally
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: myapp
            port:
              number: 80
```

**Why nginx-ingress?**
- **Platform-independent:** Same config works everywhere (kind, GKE, EKS, AKS)
- **Cost-effective:** All apps share one LoadBalancer (~$18/month total)
- **Industry standard:** Most widely used ingress controller
- **Feature-rich:** Supports annotations for redirects, rate limiting, auth, etc.

**DNS/Host Setup:**
- **Local (kind):** Add to `/etc/hosts`: `127.0.0.1 myapp.example.com`
- **Cloud (GKE):** Point DNS A record to nginx-ingress external IP
- **Testing:** Use `kubectl port-forward svc/myapp 8080:80` to bypass DNS

**Note:** nginx-ingress must be installed (see RUNBOOK for instructions). This is infrastructure-provided, not created by apps.

### 7. Namespaces Are Good Practice

**✅ Always create a namespace for your app:**
```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: myapp
---
# All other resources should specify:
metadata:
  namespace: myapp
```

**Why:**
- Isolates apps from each other
- Makes cleanup easy (`kubectl delete namespace myapp`)
- Allows resource quotas and network policies per app
- Prevents naming conflicts

## Common Pitfalls to Avoid

### 1. Hardcoded Node Selectors
**❌ Don't:**
```yaml
nodeSelector:
  kubernetes.io/hostname: specific-node-name
```

**Why:** Node names differ between clusters.

### 2. Creating Custom StorageClasses
**❌ Don't:**
```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: my-custom-storage
provisioner: kubernetes.io/gce-pd  # Platform-specific!
```

**Why:** StorageClasses are infrastructure resources with platform-specific provisioners. Let the cluster admin provide them.

### 3. Assuming Specific Storage Classes Exist
**❌ Don't:**
```yaml
storageClassName: local-path  # Only exists on kind
```

**✅ Do:**
```yaml
# Omit storageClassName to use cluster default
# Or document which class to use for each platform
```

### 4. Hardcoded IP Addresses or Hostnames
**❌ Don't:**
```yaml
- name: DATABASE_HOST
  value: 10.0.1.5  # Platform-specific IP
```

**✅ Do:**
```yaml
- name: DATABASE_HOST
  value: postgres.database.svc.cluster.local  # DNS name
```

### 5. Using :latest Tag Without imagePullPolicy
**❌ Don't:**
```yaml
image: myapp:latest
# Default imagePullPolicy: IfNotPresent means new :latest won't be pulled
```

**✅ Do:**
```yaml
image: myapp:v1.2.3  # Use specific version tags
# OR
image: myapp:latest
imagePullPolicy: Always  # Force pull on every pod start
```

## Complete Example: Portable App

```yaml
# 01-namespace.yaml
apiVersion: v1
kind: Namespace
metadata:
  name: myapp

---
# 02-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: myapp
  namespace: myapp
spec:
  replicas: 2
  selector:
    matchLabels:
      app: myapp
  template:
    metadata:
      labels:
        app: myapp
    spec:
      # ARM64 tolerance (ignored on x86)
      tolerations:
      - key: "kubernetes.io/arch"
        operator: "Equal"
        value: "arm64"
        effect: "NoSchedule"
      containers:
      - name: myapp
        image: yourusername/myapp:v1.0.0  # In a registry, versioned
        imagePullPolicy: IfNotPresent
        ports:
        - containerPort: 8080
        # Always specify resources
        resources:
          requests:
            cpu: 100m
            memory: 128Mi
          limits:
            cpu: 500m
            memory: 512Mi
        # Environment variables from ConfigMap/Secret
        env:
        - name: DATABASE_HOST
          value: postgres.database.svc.cluster.local
        # Storage via PVC
        volumeMounts:
        - name: data
          mountPath: /data
      volumes:
      - name: data
        persistentVolumeClaim:
          claimName: myapp-data

---
# 03-pvc.yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: myapp-data
  namespace: myapp
spec:
  accessModes:
  - ReadWriteOnce
  resources:
    requests:
      storage: 1Gi
  # storageClassName omitted - uses cluster default

---
# 04-service.yaml
apiVersion: v1
kind: Service
metadata:
  name: myapp
  namespace: myapp
spec:
  type: ClusterIP  # Internal only, routes via Ingress
  selector:
    app: myapp
  ports:
  - port: 80
    targetPort: 8080

---
# 05-ingress.yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: myapp
  namespace: myapp
spec:
  ingressClassName: nginx
  rules:
  - host: myapp.example.com
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: myapp
            port:
              number: 80

---
# 06-hpa.yaml (optional)
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: myapp-hpa
  namespace: myapp
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: myapp
  minReplicas: 2
  maxReplicas: 10
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
```

## Testing Platform Independence

To ensure your app is truly portable:

1. **Test on kind:**
   ```bash
   kubectl apply -f myapp/
   kubectl get pods -n myapp
   kubectl get svc -n myapp  # Should get LoadBalancer IP from MetalLB
   ```

2. **Test on GKE (or other cloud):**
   ```bash
   # Switch context
   kubectl config use-context gke_project_region_cluster

   # Same commands
   kubectl apply -f myapp/
   kubectl get pods -n myapp
   kubectl get svc -n myapp  # Should get public IP
   ```

3. **Verify no platform-specific changes were needed**

## Quick Checklist

Before deploying your app, verify:

- [ ] Images are in a registry (Docker Hub, GCR, GHCR, etc.)
- [ ] `imagePullPolicy` is `IfNotPresent` or `Always` (not `Never`)
- [ ] ARM64 tolerations are included
- [ ] Using PVCs instead of hostPath for storage
- [ ] NOT creating custom StorageClasses (infrastructure provides these)
- [ ] Resource requests and limits are specified
- [ ] No hardcoded node selectors or IP addresses
- [ ] Namespace is defined
- [ ] Service uses `ClusterIP` (not LoadBalancer or NodePort)
- [ ] Ingress uses `ingressClassName: nginx` for external access
- [ ] Host is configurable (not hardcoded to platform-specific domain)

## Resource Management: Infrastructure vs Application Teams

Understanding which Kubernetes resources are managed by whom helps maintain platform independence.

### Infrastructure Team Manages (Cluster-Scoped)

These resources are **cluster-scoped** or have **cluster-wide impact**. Apps should **consume, not create** them:

| Resource | Why Infrastructure Manages | How Apps Use It |
|----------|---------------------------|-----------------|
| **StorageClass** | Platform-specific provisioners (GCE PD, EBS, local-path) | Reference by name in PVCs |
| **IngressClass** | Defines which ingress controller (nginx, gce, alb) | Reference in Ingress metadata |
| **PriorityClass** | Controls pod scheduling priority across cluster | Reference in pod spec |
| **RuntimeClass** | Specifies container runtime (containerd, gvisor, kata) | Reference in pod spec |
| **ClusterRole** | Cluster-wide RBAC permissions | Bind to ServiceAccounts via ClusterRoleBinding |
| **CustomResourceDefinitions (CRDs)** | Extends Kubernetes API | Use the custom resources defined by CRD |
| **ResourceQuota** | Limits resources per namespace | Work within the limits |
| **LimitRange** | Default/max resources per namespace | Ensure requests/limits fit within range |
| **PodSecurityAdmission** | Security policies (privileged, restricted, etc.) | Ensure pods comply with policies |
| **NetworkPolicy** (baseline) | Cluster security baseline (e.g., deny-all) | Add app-specific policies on top |
| **ValidatingWebhook / MutatingWebhook** | Admission control for security/compliance | Ensure resources pass validation |

**Why apps shouldn't create these:**
- Platform-specific implementation details
- Security and resource governance
- Cluster-wide scope (not isolated to app)
- Reusable across many apps

### Application Team Manages (Namespaced)

These are **app-specific** and should be in your manifests:

| Resource | Why Apps Manage | Notes |
|----------|-----------------|-------|
| **Deployment** | App workload definition | Core app resource |
| **StatefulSet** | Stateful app workload | For databases, etc. |
| **Service** | App networking | ClusterIP or LoadBalancer |
| **ConfigMap** | App configuration | Non-sensitive config |
| **Secret** | App secrets | Credentials, keys |
| **PersistentVolumeClaim** | App storage needs | References StorageClass |
| **Ingress** | App HTTP routing | References IngressClass |
| **HorizontalPodAutoscaler** | App scaling behavior | App knows its scaling needs |
| **Job / CronJob** | App batch workloads | Scheduled tasks |
| **ServiceAccount** | App workload identity | For pod RBAC |
| **Role / RoleBinding** | Namespace-scoped RBAC | App-specific permissions |
| **PodDisruptionBudget** | App availability requirements | App knows its HA needs |

### Grey Area (Requires Flexibility)

Some resources need **collaboration** between teams:

**Namespace:**
- **Infrastructure creates:** With ResourceQuota, LimitRange, default NetworkPolicies
- **Apps deploy into:** Reference the namespace in all resources
- **Best practice:** Infra creates namespaces, apps just use them

**NetworkPolicy (app-specific):**
- **Infrastructure sets:** Baseline deny-all or cluster-wide policies
- **Apps add:** Specific ingress/egress rules for their microservices
- **Best practice:** Apps create their own NetworkPolicies that work within infra baseline

**ServiceAccount (privileged):**
- **Infrastructure creates:** ServiceAccounts with elevated cluster permissions
- **Apps create:** ServiceAccounts for their own workload identity
- **Best practice:** Apps create their own, bind to infra-provided ClusterRoles if needed

**VerticalPodAutoscaler:**
- Could be managed by either team
- Apps know resource patterns, but infra might manage VPA cluster-wide

## Making Your App Flexible

To avoid tight coupling to infrastructure team:

### ✅ Good: Reference, Don't Create
```yaml
# App YAML - references infrastructure-provided StorageClass
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: myapp-data
spec:
  storageClassName: fast-ssd  # Infra provides this
  # OR omit to use cluster default
  resources:
    requests:
      storage: 10Gi
```

### ✅ Good: Make It Configurable
```yaml
# App YAML - ingress class is documented but not hardcoded
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: myapp
  # Uncomment and set based on cluster:
  # annotations:
  #   kubernetes.io/ingress.class: nginx  # kind
  #   kubernetes.io/ingress.class: gce    # GKE
spec:
  # ingressClassName: nginx  # Or use this (newer API)
  rules: [...]
```

### ✅ Good: Use Defaults
```yaml
# App YAML - no storageClassName means use cluster default
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: myapp-data
spec:
  # storageClassName omitted - uses whatever infra set as default
  resources:
    requests:
      storage: 10Gi
```

### ❌ Bad: Create Cluster-Scoped Resources
```yaml
# App YAML - DON'T DO THIS
apiVersion: storage.k8s.io/v1
kind: StorageClass  # Cluster-scoped, platform-specific
metadata:
  name: my-storage
provisioner: kubernetes.io/gce-pd  # Won't work on EKS!
```

### ❌ Bad: Hardcode Platform-Specific Values
```yaml
# App YAML - DON'T DO THIS
spec:
  ingressClassName: gce  # Hardcoded to GKE, breaks on kind/EKS
  storageClassName: gce-pd-ssd  # Hardcoded to GKE
```

## When You Need Special Infrastructure

If your app needs something the infrastructure doesn't provide:

1. **Storage needs:** Request a new StorageClass from infra team
   - "We need fast SSD storage with ReadWriteMany access"
   - Infra creates the StorageClass, you reference it

2. **Ingress needs:** Ask infra to install/configure ingress controller
   - "We need an ingress controller for HTTP routing"
   - Infra installs nginx/gce/alb, you create Ingress resources

3. **Priority needs:** Request a PriorityClass
   - "We need high-priority scheduling for critical services"
   - Infra creates PriorityClass, you reference it in pods

4. **RBAC needs:** Request ClusterRole if namespace-scoped Role isn't enough
   - "We need to list all namespaces"
   - Infra creates ClusterRole, you bind it to your ServiceAccount

## Enforcing These Rules with Linters

You don't have to manually check for violations. Production-grade tools can automatically validate your YAMLs in CI/CD pipelines.

### Recommended Tools

**1. KubeLinter (CI/CD)**
```bash
# Install
brew install kube-linter

# Run locally
kube-linter lint apps/my-app/

# In CI/CD pipeline
kube-linter lint --config .kube-linter.yaml apps/
```

See `.kube-linter.yaml` for configuration that enforces this guide.

**2. Kyverno (Runtime + CI/CD)**
```bash
# Install in cluster (admission controller)
kubectl apply -f https://github.com/kyverno/kyverno/releases/download/v1.11.0/install.yaml

# Apply policies
kubectl apply -f kyverno-policies.yaml

# CLI validation
kyverno apply kyverno-policies.yaml --resource apps/my-app/
```

See `kyverno-policies.yaml` for policies that enforce this guide.

**3. OPA/Gatekeeper (Advanced)**
- Most flexible, but requires learning Rego
- Use for complex cross-cutting policies
- See: https://open-policy-agent.github.io/gatekeeper/

**4. Polaris (Quick Scanning)**
```bash
# Install
brew install polaris

# Scan manifests
polaris audit --audit-path apps/my-app/
```

**5. Datree (User-Friendly)**
```bash
# Install
curl https://get.datree.io | /bin/bash

# Test manifests
datree test apps/my-app/*.yaml
```

### CI/CD Integration Example

**GitHub Actions:**
```yaml
name: Validate Kubernetes YAMLs
on: [push, pull_request]

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v3

    - name: Run KubeLinter
      uses: stackrox/kube-linter-action@v1
      with:
        directory: apps/
        config: .kube-linter.yaml
```

**GitLab CI:**
```yaml
validate-k8s:
  image: stackrox/kube-linter:latest
  script:
    - kube-linter lint --config .kube-linter.yaml apps/
```

### What Gets Caught

These tools will automatically flag:
- ✅ Missing resource requests/limits
- ✅ `imagePullPolicy: Never`
- ✅ hostPath volumes
- ✅ Apps creating StorageClasses
- ✅ Missing health probes
- ✅ Security issues (running as root, privilege escalation)
- ✅ Hardcoded platform-specific values

## Environment Management with Kustomize

Different environments (dev, staging, prod) often need slight configuration differences while keeping the core application YAMLs identical.

### Directory Structure

```
apps/myapp/
├── base/                    # Base YAMLs (environment-agnostic)
│   ├── deployment.yaml
│   ├── service.yaml
│   ├── ingress.yaml
│   └── kustomization.yaml
└── overlays/
    ├── dev/                 # Development environment (kind)
    │   ├── kustomization.yaml
    │   └── ingress-patch.yaml
    └── prod/                # Production environment (GKE/cloud)
        ├── kustomization.yaml
        └── ingress-patch.yaml
```

### Base Kustomization

**base/kustomization.yaml:**
```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

resources:
- namespace.yaml
- deployment.yaml
- service.yaml
- ingress.yaml
```

### Environment Overlays

**overlays/dev/kustomization.yaml:**
```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

namespace: myapp

resources:
- ../../base

patches:
- path: ingress-patch.yaml
```

**overlays/dev/ingress-patch.yaml:**
```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: myapp-ingress
spec:
  rules:
  - host: myapp.local  # For kind with /etc/hosts
```

**overlays/prod/ingress-patch.yaml:**
```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: myapp-ingress
spec:
  rules:
  - host: myapp.yourdomain.com  # Real domain for production
```

### Deployment

```bash
# Deploy to dev (kind)
kubectl apply -k apps/myapp/overlays/dev

# Deploy to prod (GKE)
kubectl apply -k apps/myapp/overlays/prod

# Preview what will be deployed
kubectl kustomize apps/myapp/overlays/prod
```

### Common Use Cases for Overlays

**1. Different hostnames (dev vs prod):**
```yaml
# Dev: myapp.local
# Prod: myapp.company.com
```

**2. Different replica counts:**
```yaml
# Dev: 1 replica
# Prod: 3 replicas
```

**3. Different resource limits:**
```yaml
# Dev: Small limits (100m CPU, 128Mi RAM)
# Prod: Production limits (500m CPU, 1Gi RAM)
```

**4. Environment-specific secrets:**
```yaml
# Dev: Uses dev-api-key
# Prod: Uses prod-api-key
```

### Why Kustomize?

- ✅ Built into kubectl (no extra tools)
- ✅ Keeps base YAMLs clean and reusable
- ✅ Clear separation of base vs environment-specific config
- ✅ Works with any CI/CD pipeline
- ✅ Industry standard (used by Kubernetes SIG)

### Example: stress-test-app

See `apps/stress-test-app/` for a complete example:
- Base YAMLs are platform-agnostic
- Dev overlay: Uses `stress-test.local` (for kind)
- Prod overlay: Uses `stress-test.dgbi.ca` (for GKE)

## Summary

**The golden rule:** Your YAML should describe *what* your app needs, not *how* the cluster provides it. Let the infrastructure handle the "how" (storage provisioning, load balancing, architecture differences, etc.).

**The flexibility rule:** Reference infrastructure resources by name or use defaults. Don't create cluster-scoped resources or hardcode platform-specific implementations.

**The environment rule:** Use Kustomize overlays to manage environment-specific configuration (hostnames, replicas, resources) while keeping base YAMLs unchanged.

**The validation rule:** Use linters and policy engines in CI/CD to automatically enforce these guidelines before deployment.

Following these guidelines ensures your apps can move between development (kind), staging (cloud), and production environments seamlessly.
