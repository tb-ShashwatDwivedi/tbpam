ui = true
disable_mlock = true

# --- Configure the non-loopback interface ---
api_addr     = "http://127.0.0.1:8200"
cluster_addr = "http://127.0.0.1:8201"
cluster_name = "vault-cluster"

# --- Listener configuration ---
listener "tcp" {
  address         = "[::]:8200"
  tls_disable     = "true"
}

# --- Integrated storage (Raft) ---
storage "raft" {
  path    = "/vault/data"
  node_id = "vault-1"

  # For a single node, no retry_join stanzas are needed.
}
