# n8n Workflow: GCP Cost Monitoring & Alerting

## Overview
Automated n8n workflow to monitor GCP resources that accumulate costs and send email alerts when issues are detected.

## Architecture

```
n8n Schedule Trigger (daily)
  ↓
Check GCP Resources (gcloud commands via SSH/Execute Command)
  ↓
Parse Results & Detect Issues
  ↓
Send Email Alert (if issues found)
```

## GCP Resources to Monitor

### 1. Static IP Addresses (RESERVED state)
**Cost**: $7.30/month per unused IP
**Command**:
```bash
gcloud compute addresses list --format="json"
```
**Alert on**: `status: RESERVED`

### 2. Compute Engine VMs (Running)
**Cost**: Variable, ~$25-100+/month per VM
**Command**:
```bash
gcloud compute instances list --format="json"
```
**Alert on**:
- VMs running longer than expected
- VMs with no labels/owner
- VMs in wrong zones (expensive regions)

### 3. Persistent Disks (Unattached)
**Cost**: ~$0.04/GB/month for unattached disks
**Command**:
```bash
gcloud compute disks list --format="json"
```
**Alert on**: `users: []` (no VM attached)

### 4. Load Balancers
**Cost**: ~$18/month each
**Command**:
```bash
gcloud compute forwarding-rules list --format="json"
```
**Alert on**:
- Count > expected number
- No backend services attached

### 5. Cloud Storage Buckets (Large/Old)
**Cost**: ~$0.020/GB/month
**Command**:
```bash
gsutil du -s gs://*
```
**Alert on**: Unexpected large buckets or old data

### 6. GKE Clusters
**Cost**: $0.10/hour per cluster ($73/month) + node costs
**Command**:
```bash
gcloud container clusters list --format="json"
```
**Alert on**:
- Clusters running when not expected
- Node counts higher than expected

### 7. Cloud SQL Instances
**Cost**: Variable, $10-200+/month
**Command**:
```bash
gcloud sql instances list --format="json"
```
**Alert on**: Running instances with no connections/usage

## n8n Workflow Design

### Node 1: Schedule Trigger
- **Type**: Cron
- **Schedule**: Daily at 9 AM
- **Config**: `0 9 * * *`

### Node 2: Execute Command (Static IPs)
- **Type**: SSH or Execute Command
- **Command**: `/Users/gwr/dev/k8s/scripts/check-static-ip-status.sh`
- **Or**: Direct gcloud command with JSON output
- **Output**: Parse for RESERVED IPs

### Node 3: Execute Command (VMs)
- **Type**: Execute Command
- **Command**: `gcloud compute instances list --format="json"`
- **Parse**: Count running VMs, check labels

### Node 4: Execute Command (Disks)
- **Type**: Execute Command
- **Command**: `gcloud compute disks list --filter="NOT users:*" --format="json"`
- **Parse**: Find unattached disks

### Node 5: Execute Command (Other Resources)
- Additional checks for LBs, GKE, Cloud SQL, etc.

### Node 6: Function Node (Aggregate Issues)
- **Type**: Code/Function
- **Logic**:
  - Collect all issues from previous nodes
  - Format into readable report
  - Calculate total waste cost
  - Only proceed if issues found

### Node 7: Send Email
- **Type**: Email (Gmail/SendGrid/etc)
- **Trigger**: Only if issues exist
- **Subject**: "⚠️ GCP Cost Alert: $X.XX/month in waste detected"
- **Body**:
  ```
  Issues detected in GCP project: dgbi-projects

  RESERVED Static IPs (costing $7.30/mo each):
  - nginx-ingress-ip-old (34.1.2.3) - RESERVED

  Unattached Disks (costing $X/mo):
  - old-disk-1 (100GB, $4/mo)
  - backup-disk-2 (500GB, $20/mo)

  Running VMs:
  - test-vm-1 (running 30 days, $50/mo)

  Total estimated monthly waste: $81.30

  Action required: Review and cleanup resources
  ```

### Node 8: Webhook (Optional)
- **Type**: Webhook
- **Use**: Send to Slack/Discord for instant notifications

## Email Template Structure

```
Subject: GCP Cost Alert - $XX.XX/month waste detected

Body:
═══════════════════════════════════════
🚨 GCP COST MONITORING ALERT
═══════════════════════════════════════

Project: dgbi-projects
Scan Date: 2025-11-10
Total Estimated Monthly Waste: $XX.XX

ISSUES DETECTED:
───────────────────────────────────────

💸 RESERVED Static IPs ($7.30/mo each):
  • nginx-ingress-ip-backup (35.1.2.3)
    Region: us-central1
    Reserved since: 2025-10-15

💾 Unattached Persistent Disks:
  • old-data-disk (200GB) - $8.00/mo
    Zone: us-central1-a
    Last attached: Never

🖥️  Unexpected Running VMs:
  • test-instance-old - $30.50/mo
    Zone: us-central1-a
    Running: 45 days

RECOMMENDATIONS:
───────────────────────────────────────
1. Delete or attach RESERVED IPs
2. Delete or attach unused disks
3. Stop/delete unnecessary VMs

View in Console:
https://console.cloud.google.com/networking/addresses/list
https://console.cloud.google.com/compute/disks

═══════════════════════════════════════
```

## Alternative: Use GCP Billing API

For more accurate cost data:
```bash
# Get current month billing
gcloud billing accounts list
gcloud beta billing projects describe dgbi-projects
```

Can integrate with BigQuery export for detailed cost analysis.

## Implementation Options

### Option A: Local Script + n8n HTTP Request
1. Script runs on local machine/server
2. Exposes endpoint or saves results to file
3. n8n polls endpoint or reads file

### Option B: n8n Direct gcloud Commands
1. n8n executes gcloud commands directly
2. Requires gcloud CLI installed on n8n server
3. Requires service account authentication

### Option C: Cloud Functions + n8n
1. Deploy Cloud Function to run checks
2. n8n triggers via HTTP
3. Cloud Function returns JSON with issues

## TODO List

### Phase 1: Basic Setup
- [ ] Set up n8n workflow canvas
- [ ] Add Schedule Trigger (daily 9 AM)
- [ ] Configure gcloud authentication in n8n environment
- [ ] Test gcloud commands execute from n8n

### Phase 2: Static IP Monitoring
- [ ] Create Execute Command node for static IPs
- [ ] Parse JSON output for RESERVED status
- [ ] Test with current nginx-ingress-ip (should be IN_USE)
- [ ] Add temporary test RESERVED IP to verify alerting

### Phase 3: Additional Resource Checks
- [ ] Add node for checking unattached disks
- [ ] Add node for checking running VMs
- [ ] Add node for checking load balancers count
- [ ] Add node for checking GKE clusters

### Phase 4: Alert Logic
- [ ] Create Function node to aggregate all issues
- [ ] Build email body template with formatting
- [ ] Calculate total estimated monthly cost
- [ ] Add logic to skip email if no issues found

### Phase 5: Email Configuration
- [ ] Configure email credentials (Gmail/SendGrid)
- [ ] Test email delivery
- [ ] Refine email template formatting
- [ ] Add direct links to GCP Console resources

### Phase 6: Testing & Refinement
- [ ] Test with known RESERVED IP
- [ ] Test with unattached disk
- [ ] Test with no issues (should not send email)
- [ ] Verify cost calculations are accurate
- [ ] Add error handling for gcloud command failures

### Phase 7: Optional Enhancements
- [ ] Add Slack/Discord webhook notifications
- [ ] Create dashboard view of historical costs
- [ ] Add budget threshold alerting
- [ ] Integrate with GCP Billing API for exact costs
- [ ] Add weekly summary email (even if no issues)
- [ ] Add ability to acknowledge/snooze alerts

## Required Credentials

### For n8n to access GCP:
1. **Service Account** with permissions:
   - Compute Viewer
   - Cloud SQL Viewer
   - Storage Admin (for gsutil)
   - Kubernetes Engine Viewer

2. **Setup**:
   ```bash
   # Create service account
   gcloud iam service-accounts create n8n-cost-monitor

   # Grant permissions
   gcloud projects add-iam-policy-binding dgbi-projects \
     --member="serviceAccount:n8n-cost-monitor@dgbi-projects.iam.gserviceaccount.com" \
     --role="roles/compute.viewer"

   # Create key
   gcloud iam service-accounts keys create ~/n8n-gcp-key.json \
     --iam-account=n8n-cost-monitor@dgbi-projects.iam.gserviceaccount.com

   # Set in n8n environment
   export GOOGLE_APPLICATION_CREDENTIALS="/path/to/n8n-gcp-key.json"
   ```

## Expected Savings

By monitoring and catching:
- 1 RESERVED IP for 1 week: Save $1.68
- 1 unattached 100GB disk for 1 month: Save $4
- 1 forgotten VM for 1 week: Save ~$7-25
- Annual potential savings: $100-500+

## Notes

- Start simple (just static IPs) then expand
- Consider weekly vs daily checks (reduce alert fatigue)
- Add "acknowledge" mechanism to avoid repeat alerts
- Store results in database for trending
- Consider cost per alert vs actual savings

## Files Referenced

- `/Users/gwr/dev/k8s/scripts/check-static-ip-status.sh` - Existing IP check script
- Can reuse this logic in n8n workflow

## Next Steps When Ready

1. Open n8n
2. Create new workflow "GCP Cost Monitor"
3. Start with Schedule + Static IP check + Email
4. Test end-to-end
5. Expand to other resources incrementally
