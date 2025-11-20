#!/bin/bash
# Switch kubectl context back to local kind cluster

set -e

CLUSTER_NAME="gwr-prod"

echo "🔄 Switching to kind cluster..."

kubectl config use-context "kind-$CLUSTER_NAME"

echo ""
echo "✅ Connected to kind cluster"
echo "Current context: $(kubectl config current-context)"
echo ""
kubectl get nodes
