variable "project_id" {
  description = "GCP Project ID"
  type        = string
  default     = "dgbi-projects"
}

variable "region" {
  description = "GCP region for the cluster"
  type        = string
  default     = "us-central1" # Iowa - good quota availability
}

variable "cluster_name" {
  description = "Name of the GKE cluster"
  type        = string
  default     = "gwr-prod-gke"
}

variable "node_count" {
  description = "Number of nodes per zone (set to 0 to save money)"
  type        = number
  default     = 1
}

variable "min_node_count" {
  description = "Minimum number of nodes for autoscaling"
  type        = number
  default     = 0
}

variable "max_node_count" {
  description = "Maximum number of nodes for autoscaling"
  type        = number
  default     = 3
}

variable "machine_type" {
  description = "Machine type for nodes"
  type        = string
  default     = "t2a-standard-1" # ARM-based: 1 vCPU, 4GB RAM, ~$5-6/month
}

variable "disk_size_gb" {
  description = "Disk size for each node in GB"
  type        = number
  default     = 15 # ARM images need at least 12GB, 15 for safety
}
