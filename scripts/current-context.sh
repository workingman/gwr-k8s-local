#!/bin/bash
# Show current kubectl context and cluster info

CONTEXT=$(kubectl config current-context)

echo "Current kubectl context: $CONTEXT"
echo ""

if [[ $CONTEXT == *"kind"* ]]; then
  echo "📍 You are connected to: LOCAL KIND CLUSTER"
  echo "   Access: http://localhost"
elif [[ $CONTEXT == *"gke"* ]]; then
  echo "📍 You are connected to: GKE CLUSTER (Google Cloud)"
  echo "   💰 This cluster may incur charges"
else
  echo "📍 You are connected to: UNKNOWN CLUSTER"
fi

echo ""
echo "Nodes:"
kubectl get nodes
