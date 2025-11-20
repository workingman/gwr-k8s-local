#!/bin/bash
# Scale GKE cluster nodes up for practice sessions

set -e

CLUSTER_NAME="gwr-prod-gke"
LOCATION="us-central1-a"
NODE_POOL="gwr-prod-gke-node-pool"
NODE_COUNT="${1:-1}" # Default to 1 node, or use first argument

echo "🚀 Scaling up GKE cluster to $NODE_COUNT node(s)..."
echo "Cluster: $CLUSTER_NAME"
echo "Location: $LOCATION"
echo ""

gcloud container clusters resize "$CLUSTER_NAME" \
  --node-pool "$NODE_POOL" \
  --num-nodes "$NODE_COUNT" \
  --location "$LOCATION" \
  --quiet

echo ""
echo "✅ Cluster scaled up to $NODE_COUNT node(s)"
echo "⏳ Waiting for nodes to be ready..."
echo ""

# Get credentials and switch context
gcloud container clusters get-credentials "$CLUSTER_NAME" \
  --location="$LOCATION" \
  --project="dgbi-projects"

# Wait for nodes to be ready
kubectl wait --for=condition=ready node --all --timeout=300s

echo ""
echo "✅ All nodes are ready!"
echo "Current context: $(kubectl config current-context)"
echo ""
echo "To check node status: kubectl get nodes"
