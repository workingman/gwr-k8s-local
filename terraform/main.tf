# VPC Network for the cluster
resource "google_compute_network" "vpc" {
  name                    = "${var.cluster_name}-vpc"
  auto_create_subnetworks = false
}

# Subnet for the cluster
resource "google_compute_subnetwork" "subnet" {
  name          = "${var.cluster_name}-subnet"
  ip_cidr_range = "10.0.0.0/24"
  region        = var.region
  network       = google_compute_network.vpc.id

  secondary_ip_range {
    range_name    = "pods"
    ip_cidr_range = "10.244.0.0/16" # Matching your kind pod network
  }

  secondary_ip_range {
    range_name    = "services"
    ip_cidr_range = "10.96.0.0/16" # Matching your kind service network
  }
}

# GKE Cluster
resource "google_container_cluster" "primary" {
  name     = var.cluster_name
  location = "${var.region}-a" # Zonal cluster (cheaper than regional)

  # We can't create a cluster with no node pool, so we create the smallest possible default node pool and immediately delete it
  remove_default_node_pool = true
  initial_node_count       = 1

  network    = google_compute_network.vpc.name
  subnetwork = google_compute_subnetwork.subnet.name

  # IP allocation for pods and services
  ip_allocation_policy {
    cluster_secondary_range_name  = "pods"
    services_secondary_range_name = "services"
  }

  # Enable workload identity (best practice for security)
  workload_identity_config {
    workload_pool = "${var.project_id}.svc.id.goog"
  }

  # Enable monitoring and logging (free tier available)
  monitoring_config {
    enable_components = ["SYSTEM_COMPONENTS"]
    managed_prometheus {
      enabled = true
    }
  }

  logging_config {
    enable_components = ["SYSTEM_COMPONENTS", "WORKLOADS"]
  }

  # Maintenance window (to avoid disruptions during practice)
  maintenance_policy {
    daily_maintenance_window {
      start_time = "03:00" # 3 AM local time
    }
  }

  # Enable HTTP load balancing (for Ingress support)
  addons_config {
    http_load_balancing {
      disabled = false
    }
    horizontal_pod_autoscaling {
      disabled = false
    }
  }
}

# Separately managed node pool
resource "google_container_node_pool" "primary_nodes" {
  name     = "${var.cluster_name}-node-pool"
  location = google_container_cluster.primary.location
  cluster  = google_container_cluster.primary.name

  # Start with node_count, but allow scaling to 0
  initial_node_count = var.node_count

  autoscaling {
    min_node_count = var.min_node_count
    max_node_count = var.max_node_count
  }

  node_config {
    machine_type = var.machine_type
    disk_size_gb = var.disk_size_gb
    disk_type    = "pd-standard" # Cheapest disk type

    # Scopes needed for the nodes
    oauth_scopes = [
      "https://www.googleapis.com/auth/cloud-platform"
    ]

    # Enable workload identity on nodes
    workload_metadata_config {
      mode = "GKE_METADATA"
    }

    # Labels
    labels = {
      environment = "dev"
      managed_by  = "terraform"
    }

    # Use preemptible nodes for even more cost savings (optional, can be interrupted)
    # Uncomment the next line to use preemptible nodes
    # preemptible = true

    # Or use Spot VMs (newer, better than preemptible)
    # spot = true  # Disabled due to quota limitations - using regular VMs
  }

  management {
    auto_repair  = true
    auto_upgrade = true
  }
}
