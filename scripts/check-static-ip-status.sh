#!/bin/bash
# Check if nginx-ingress static IP is IN_USE (free) or RESERVED (costs $7.30/mo)

IP_NAME="nginx-ingress-ip"
REGION="us-central1"

STATUS=$(gcloud compute addresses describe "$IP_NAME" \
  --region="$REGION" \
  --format="value(status)" 2>/dev/null)

if [ $? -ne 0 ]; then
  echo "ERROR: Could not find static IP '$IP_NAME' in region '$REGION'"
  exit 1
fi

ADDRESS=$(gcloud compute addresses describe "$IP_NAME" \
  --region="$REGION" \
  --format="value(address)")

if [ "$STATUS" = "RESERVED" ]; then
  echo "⚠️  WARNING: $IP_NAME ($ADDRESS) is RESERVED!"
  echo "   This is costing $7.30/month."
  echo "   Either attach it to a LoadBalancer or delete it."
  exit 1
elif [ "$STATUS" = "IN_USE" ]; then
  USED_BY=$(gcloud compute addresses describe "$IP_NAME" \
    --region="$REGION" \
    --format="value(users[0])" | rev | cut -d'/' -f1 | rev)
  echo "✅ OK: $IP_NAME ($ADDRESS) is IN_USE"
  echo "   Attached to: $USED_BY"
  echo "   Cost: Free (covered by LoadBalancer)"
  exit 0
else
  echo "❓ UNKNOWN: $IP_NAME ($ADDRESS) has status: $STATUS"
  exit 1
fi
