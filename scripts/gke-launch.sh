#!/bin/bash
# Launch GKE cluster for a practice session
# Starts with 1 node, Cluster Autoscaler will add more as needed

set -e

CLUSTER_NAME="gwr-prod-gke"
LOCATION="us-central1-a"
NODE_POOL="gwr-prod-gke-node-pool"

echo "🚀 Launching GKE cluster for practice session..."
echo "Starting with 1 node - Cluster Autoscaler will add more as needed"
echo ""

gcloud container clusters resize "$CLUSTER_NAME" \
  --node-pool "$NODE_POOL" \
  --num-nodes 1 \
  --location "$LOCATION" \
  --quiet

echo ""
echo "✅ Cluster launching..."
echo "⏳ Waiting for node to be ready..."
echo ""

# Get credentials and switch context
gcloud container clusters get-credentials "$CLUSTER_NAME" \
  --location="$LOCATION" \
  --project="dgbi-projects"

# Wait for nodes to be ready
kubectl wait --for=condition=ready node --all --timeout=300s

echo ""
echo "✅ Cluster is ready!"
echo "Current context: $(kubectl config current-context)"
echo ""
echo "📊 Autoscaling is enabled (0-3 nodes)"
echo "   - Deploy workloads and Cluster Autoscaler will add nodes automatically"
echo "   - When workloads are removed, nodes will scale down automatically"
echo ""
echo "💰 When finished, run: ./scripts/gke-shutdown.sh"
