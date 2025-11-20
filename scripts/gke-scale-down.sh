#!/bin/bash
# Scale GKE cluster nodes to 0 to save money

set -e

CLUSTER_NAME="gwr-prod-gke"
LOCATION="us-central1-a"
NODE_POOL="gwr-prod-gke-node-pool"

echo "🛑 Scaling down GKE cluster to 0 nodes..."
echo "Cluster: $CLUSTER_NAME"
echo "Location: $LOCATION"
echo ""

echo "Disabling autoscaling..."
gcloud container clusters update "$CLUSTER_NAME" \
  --location "$LOCATION" \
  --no-enable-autoscaling \
  --node-pool "$NODE_POOL" \
  --quiet

echo ""
echo "Scaling nodes to 0..."
gcloud container clusters resize "$CLUSTER_NAME" \
  --node-pool "$NODE_POOL" \
  --num-nodes 0 \
  --location "$LOCATION" \
  --quiet

echo ""
echo "✅ Cluster scaled down to 0 nodes"
echo "💰 You are now saving money on node costs!"
echo ""
echo "Note: The control plane still incurs charges (~$0.10/hour = ~$73/month)"
echo "To eliminate all costs, run: cd terraform && terraform destroy"
