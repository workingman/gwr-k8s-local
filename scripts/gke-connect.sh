#!/bin/bash
# Switch kubectl context to GKE cluster

set -e

CLUSTER_NAME="gwr-prod-gke"
LOCATION="us-central1-a"
PROJECT="dgbi-projects"

echo "🔄 Switching to GKE cluster..."

gcloud container clusters get-credentials "$CLUSTER_NAME" \
  --location="$LOCATION" \
  --project="$PROJECT"

echo ""
echo "✅ Connected to GKE cluster"
echo "Current context: $(kubectl config current-context)"
echo ""
kubectl get nodes
