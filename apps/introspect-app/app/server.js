const express = require('express');
const os = require('os');
const { exec } = require('child_process');
const { promisify } = require('util');
const fs = require('fs').promises;
const path = require('path');

const execAsync = promisify(exec);
const app = express();
const PORT = process.env.PORT || 3000;

// Require REQUIRED_CONFIG environment variable - to break the container for testing
  if (!process.env.REQUIRED_CONFIG) {
    console.error('ERROR: REQUIRED_CONFIG environment variable is missing!');
    process.exit(1);
  }

// Middleware for JSON responses
app.use(express.json());

// Helper to safely execute shell commands
async function safeExec(command) {
  try {
    const { stdout, stderr } = await execAsync(command);
    return { stdout: stdout.trim(), stderr: stderr.trim() };
  } catch (error) {
    return { error: error.message };
  }
}

// Helper function to gather all data
async function getAllData() {
  const podIP = await getPodIP();
  const cpus = os.cpus();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();

  return {
    pod: {
      timestamp: new Date().toISOString(),
      hostname: os.hostname(),
      platform: os.platform(),
      arch: os.arch(),
      uptime: os.uptime(),
      nodeVersion: process.version,
      podIP: podIP,
      nodeName: process.env.NODE_NAME || 'unknown',
      podName: process.env.POD_NAME || os.hostname(),
      podNamespace: process.env.POD_NAMESPACE || 'unknown',
    },
    network: {
      interfaces: os.networkInterfaces(),
      routingTable: await safeExec('ip route'),
      dnsConfig: await safeExec('cat /etc/resolv.conf'),
      arpTable: await safeExec('ip neigh'),
    },
    resources: {
      cpu: {
        cores: cpus.length,
        model: cpus[0]?.model,
        speed: cpus[0]?.speed,
      },
      memory: {
        total: totalMem,
        free: freeMem,
        used: totalMem - freeMem,
        percentUsed: ((totalMem - freeMem) / totalMem * 100).toFixed(2),
      },
      loadAverage: os.loadavg(),
    },
    process: {
      pid: process.pid,
      ppid: process.ppid,
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage(),
      cwd: process.cwd(),
    },
    env: process.env,
  };
}

// Home endpoint - HTML page
app.get('/', async (req, res) => {
  const data = await getAllData();

  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Container Introspection - ${data.pod.hostname}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      padding: 20px;
      min-height: 100vh;
    }
    .container {
      max-width: 1200px;
      margin: 0 auto;
      background: white;
      border-radius: 12px;
      box-shadow: 0 20px 60px rgba(0,0,0,0.3);
      overflow: hidden;
    }
    header {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 30px;
      text-align: center;
    }
    header h1 { font-size: 2.5em; margin-bottom: 10px; }
    header p { font-size: 1.1em; opacity: 0.9; }
    .content { padding: 30px; }
    .section {
      margin-bottom: 40px;
      border-bottom: 2px solid #f0f0f0;
      padding-bottom: 30px;
    }
    .section:last-child { border-bottom: none; }
    h2 {
      color: #667eea;
      font-size: 1.8em;
      margin-bottom: 20px;
      padding-bottom: 10px;
      border-bottom: 3px solid #667eea;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 15px;
      background: white;
    }
    th {
      background: #f8f9fa;
      color: #495057;
      font-weight: 600;
      text-align: left;
      padding: 12px 15px;
      border-bottom: 2px solid #dee2e6;
    }
    td {
      padding: 10px 15px;
      border-bottom: 1px solid #e9ecef;
      vertical-align: top;
    }
    tr:hover { background: #f8f9fa; }
    .key { font-weight: 600; color: #495057; width: 30%; }
    .value {
      font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
      font-size: 0.9em;
      color: #212529;
    }
    pre {
      background: #f8f9fa;
      padding: 15px;
      border-radius: 6px;
      overflow-x: auto;
      font-size: 0.85em;
      border: 1px solid #dee2e6;
    }
    .highlight {
      background: rgba(255, 255, 255, 0.25);
      padding: 4px 10px;
      border-radius: 4px;
      font-weight: 700;
      color: #ffffff;
      border: 1px solid rgba(255, 255, 255, 0.3);
    }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      background: #667eea;
      color: white;
      border-radius: 20px;
      font-size: 0.85em;
      font-weight: 600;
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>🔍 Container Introspection</h1>
      <p>Pod: <span class="highlight">${data.pod.hostname}</span> | Node: <span class="highlight">${data.pod.nodeName}</span></p>
    </header>

    <div class="content">
      <!-- Pod Information -->
      <div class="section">
        <h2>📦 Pod Information</h2>
        <table>
          <tr><td class="key">Pod Name</td><td class="value">${data.pod.podName}</td></tr>
          <tr><td class="key">Namespace</td><td class="value">${data.pod.podNamespace}</td></tr>
          <tr><td class="key">Hostname</td><td class="value">${data.pod.hostname}</td></tr>
          <tr><td class="key">Pod IP</td><td class="value">${data.pod.podIP}</td></tr>
          <tr><td class="key">Node Name</td><td class="value">${data.pod.nodeName}</td></tr>
          <tr><td class="key">Platform</td><td class="value">${data.pod.platform} (${data.pod.arch})</td></tr>
          <tr><td class="key">Node Version</td><td class="value">${data.pod.nodeVersion}</td></tr>
          <tr><td class="key">Uptime</td><td class="value">${Math.floor(data.pod.uptime)} seconds</td></tr>
          <tr><td class="key">Timestamp</td><td class="value">${data.pod.timestamp}</td></tr>
        </table>
      </div>

      <!-- Network Information -->
      <div class="section">
        <h2>🌐 Network Configuration</h2>

        <h3 style="margin: 20px 0 10px 0; color: #495057;">Network Interfaces</h3>
        <table>
          <thead>
            <tr>
              <th>Interface</th>
              <th>Address</th>
              <th>Netmask</th>
              <th>Family</th>
              <th>Internal</th>
            </tr>
          </thead>
          <tbody>
            ${Object.entries(data.network.interfaces).map(([name, addrs]) =>
              addrs.map(addr => `
                <tr>
                  <td class="value">${name}</td>
                  <td class="value">${addr.address}</td>
                  <td class="value">${addr.netmask}</td>
                  <td class="value">${addr.family}</td>
                  <td class="value">${addr.internal ? 'Yes' : 'No'}</td>
                </tr>
              `).join('')
            ).join('')}
          </tbody>
        </table>

        <h3 style="margin: 20px 0 10px 0; color: #495057;">Routing Table</h3>
        <pre>${data.network.routingTable.stdout || data.network.routingTable.error || 'N/A'}</pre>

        <h3 style="margin: 20px 0 10px 0; color: #495057;">DNS Configuration</h3>
        <pre>${data.network.dnsConfig.stdout || data.network.dnsConfig.error || 'N/A'}</pre>

        <h3 style="margin: 20px 0 10px 0; color: #495057;">ARP Table</h3>
        <pre>${data.network.arpTable.stdout || data.network.arpTable.error || 'N/A'}</pre>
      </div>

      <!-- Resources -->
      <div class="section">
        <h2>💻 System Resources</h2>
        <table>
          <tr><td class="key">CPU Cores</td><td class="value">${data.resources.cpu.cores}</td></tr>
          <tr><td class="key">CPU Model</td><td class="value">${data.resources.cpu.model}</td></tr>
          <tr><td class="key">CPU Speed</td><td class="value">${data.resources.cpu.speed} MHz</td></tr>
          <tr><td class="key">Total Memory</td><td class="value">${(data.resources.memory.total / 1024 / 1024).toFixed(2)} MB</td></tr>
          <tr><td class="key">Free Memory</td><td class="value">${(data.resources.memory.free / 1024 / 1024).toFixed(2)} MB</td></tr>
          <tr><td class="key">Used Memory</td><td class="value">${(data.resources.memory.used / 1024 / 1024).toFixed(2)} MB (${data.resources.memory.percentUsed}%)</td></tr>
          <tr><td class="key">Load Average</td><td class="value">${data.resources.loadAverage.map(l => l.toFixed(2)).join(', ')}</td></tr>
        </table>
      </div>

      <!-- Process Information -->
      <div class="section">
        <h2>⚙️ Process Information</h2>
        <table>
          <tr><td class="key">Process ID</td><td class="value">${data.process.pid}</td></tr>
          <tr><td class="key">Parent PID</td><td class="value">${data.process.ppid}</td></tr>
          <tr><td class="key">Process Uptime</td><td class="value">${Math.floor(data.process.uptime)} seconds</td></tr>
          <tr><td class="key">Working Directory</td><td class="value">${data.process.cwd}</td></tr>
          <tr><td class="key">RSS Memory</td><td class="value">${(data.process.memoryUsage.rss / 1024 / 1024).toFixed(2)} MB</td></tr>
          <tr><td class="key">Heap Total</td><td class="value">${(data.process.memoryUsage.heapTotal / 1024 / 1024).toFixed(2)} MB</td></tr>
          <tr><td class="key">Heap Used</td><td class="value">${(data.process.memoryUsage.heapUsed / 1024 / 1024).toFixed(2)} MB</td></tr>
        </table>
      </div>

      <!-- Environment Variables -->
      <div class="section">
        <h2>🔐 Environment Variables</h2>
        <table>
          <thead>
            <tr>
              <th>Variable</th>
              <th>Value</th>
            </tr>
          </thead>
          <tbody>
            ${Object.entries(data.env).sort().map(([key, value]) => `
              <tr>
                <td class="key">${key}</td>
                <td class="value">${value}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <script>
    // Auto-refresh every 10 seconds
    setTimeout(() => location.reload(), 10000);
  </script>
</body>
</html>
  `);
});

// API endpoints (JSON)
app.get('/api/pod', async (req, res) => {
  const podIP = await getPodIP();
  res.json({
    timestamp: new Date().toISOString(),
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    uptime: os.uptime(),
    nodeVersion: process.version,
    podIP: podIP,
    nodeName: process.env.NODE_NAME || 'unknown',
    podName: process.env.POD_NAME || os.hostname(),
    podNamespace: process.env.POD_NAMESPACE || 'unknown',
  });
});

app.get('/api/network', async (req, res) => {
  const networkInfo = {
    hostname: os.hostname(),
    interfaces: os.networkInterfaces(),
    routingTable: await safeExec('ip route'),
    dnsConfig: await safeExec('cat /etc/resolv.conf'),
    arpTable: await safeExec('ip neigh'),
    listening: await safeExec('netstat -tuln'),
  };
  res.json(networkInfo);
});

app.get('/api/resources', (req, res) => {
  const cpus = os.cpus();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();

  res.json({
    hostname: os.hostname(),
    cpu: {
      cores: cpus.length,
      model: cpus[0]?.model,
      speed: cpus[0]?.speed,
    },
    memory: {
      total: totalMem,
      free: freeMem,
      used: totalMem - freeMem,
      percentUsed: ((totalMem - freeMem) / totalMem * 100).toFixed(2),
    },
    loadAverage: os.loadavg(),
  });
});

app.get('/api/process', (req, res) => {
  res.json({
    hostname: os.hostname(),
    pid: process.pid,
    ppid: process.ppid,
    uptime: process.uptime(),
    memoryUsage: process.memoryUsage(),
    cwd: process.cwd(),
    argv: process.argv,
  });
});

app.get('/api/env', (req, res) => {
  res.json({
    hostname: os.hostname(),
    environment: process.env,
  });
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
  });
});

// Readiness check
app.get('/ready', (req, res) => {
  res.json({
    status: 'ready',
    timestamp: new Date().toISOString(),
  });
});

// Helper function to get pod IP
async function getPodIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      // Skip loopback and non-IPv4
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'unknown';
}

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Introspection server running on port ${PORT}`);
  console.log(`Hostname: ${os.hostname()}`);
  console.log(`Pod Name: ${process.env.POD_NAME || 'unknown'}`);
  console.log(`Node Name: ${process.env.NODE_NAME || 'unknown'}`);
});
