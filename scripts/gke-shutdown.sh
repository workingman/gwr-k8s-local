#!/bin/bash
# Shutdown GKE cluster to save money between practice sessions

set -e

CLUSTER_NAME="gwr-prod-gke"
LOCATION="us-central1-a"
NODE_POOL="gwr-prod-gke-node-pool"

echo "🛑 Shutting down GKE cluster..."
echo ""
echo "⚠️  This will:"
echo "   - Scale all nodes to 0"
echo "   - Stop all running pods"
echo "   - Save ~\$7/month per node on compute costs"
echo ""
echo "Note: Persistent volumes and cluster configuration will be preserved"
echo ""

read -p "Continue? (y/N): " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
  echo "Cancelled"
  exit 0
fi

echo "Disabling autoscaling..."
gcloud container clusters update "$CLUSTER_NAME" \
  --location "$LOCATION" \
  --no-enable-autoscaling \
  --node-pool "$NODE_POOL" \
  --quiet

echo "Scaling nodes to 0..."
gcloud container clusters resize "$CLUSTER_NAME" \
  --node-pool "$NODE_POOL" \
  --num-nodes 0 \
  --location "$LOCATION" \
  --quiet

echo ""
echo "✅ Cluster shut down (0 nodes)"
echo "💰 Saving money on node costs!"
echo ""
echo "Note: Control plane still incurs charges (~\$0.10/hour = ~\$73/month)"
echo ""
echo "To resume: ./scripts/gke-launch.sh"
echo "To destroy completely: cd terraform && terraform destroy"
