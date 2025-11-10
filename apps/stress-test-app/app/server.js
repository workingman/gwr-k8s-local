const express = require('express');
const os = require('os');
const fs = require('fs').promises;
const path = require('path');
const http = require('http');
const k8s = require('@kubernetes/client-node');

const app = express();
const PORT = process.env.PORT || 3000;
const MODE = process.env.MODE || 'worker'; // 'controller' or 'worker'
const DISK_PATH = process.env.DISK_PATH || '/data';
const NAMESPACE = process.env.POD_NAMESPACE || 'practice';

// Middleware
app.use(express.json());

// ============================================================================
// WORKER MODE - Stress Testing Functions
// ============================================================================

const state = {
  cpuWorkers: [],
  memoryBlocks: [],
  diskFiles: [],
  targetCpuLoad: 0,
  targetMemoryMB: 0,
  targetDiskMB: 0,
};

function startCpuStress(percentage) {
  stopCpuStress();
  if (percentage <= 0) return;

  const numCores = os.cpus().length;
  const workersNeeded = Math.ceil((percentage / 100) * numCores);

  for (let i = 0; i < workersNeeded; i++) {
    const worker = { interval: null, active: true };
    worker.interval = setInterval(() => {
      const start = Date.now();
      while (Date.now() - start < (percentage >= 100 ? 100 : percentage)) {
        Math.sqrt(Math.random() * 1000000);
      }
    }, 100);
    state.cpuWorkers.push(worker);
  }
  state.targetCpuLoad = percentage;
}

function stopCpuStress() {
  state.cpuWorkers.forEach(worker => {
    if (worker.interval) clearInterval(worker.interval);
  });
  state.cpuWorkers = [];
  state.targetCpuLoad = 0;
}

function startMemoryStress(megabytes) {
  stopMemoryStress();
  if (megabytes <= 0) return;

  const blockSize = 1024 * 1024;
  const blocksNeeded = Math.floor(megabytes);

  for (let i = 0; i < blocksNeeded; i++) {
    const block = Buffer.alloc(blockSize);
    for (let j = 0; j < blockSize; j += 1024) {
      block[j] = Math.floor(Math.random() * 256);
    }
    state.memoryBlocks.push(block);
  }
  state.targetMemoryMB = megabytes;
  if (global.gc) global.gc();
}

function stopMemoryStress() {
  state.memoryBlocks = [];
  state.targetMemoryMB = 0;
  if (global.gc) global.gc();
}

async function startDiskStress(megabytes) {
  await stopDiskStress();
  if (megabytes <= 0) return;

  try {
    await fs.mkdir(DISK_PATH, { recursive: true });
    const blockSize = 1024 * 1024;
    const blocksNeeded = Math.floor(megabytes);
    const data = Buffer.alloc(blockSize, 'x');

    for (let i = 0; i < blocksNeeded; i++) {
      const filename = path.join(DISK_PATH, `stress-${Date.now()}-${i}.dat`);
      await fs.writeFile(filename, data);
      state.diskFiles.push(filename);
    }
    state.targetDiskMB = megabytes;
  } catch (error) {
    console.error('Disk stress error:', error.message);
    throw error;
  }
}

async function stopDiskStress() {
  for (const filename of state.diskFiles) {
    try {
      await fs.unlink(filename);
    } catch (error) {
      console.error(`Failed to delete ${filename}:`, error.message);
    }
  }
  state.diskFiles = [];
  state.targetDiskMB = 0;
}

async function getDiskUsage() {
  try {
    await fs.access(DISK_PATH);
    const files = await fs.readdir(DISK_PATH);
    let totalSize = 0;

    for (const file of files) {
      if (file.startsWith('stress-')) {
        try {
          const stats = await fs.stat(path.join(DISK_PATH, file));
          totalSize += stats.size;
        } catch (err) {}
      }
    }

    return {
      available: true,
      path: DISK_PATH,
      usedMB: (totalSize / 1024 / 1024).toFixed(2),
      fileCount: state.diskFiles.length,
      targetMB: state.targetDiskMB
    };
  } catch (error) {
    return {
      available: false,
      path: DISK_PATH,
      error: error.message,
      usedMB: 0,
      fileCount: 0,
      targetMB: 0
    };
  }
}

async function getWorkerMetrics() {
  const cpus = os.cpus();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const processMemory = process.memoryUsage();
  const diskUsage = await getDiskUsage();

  return {
    hostname: os.hostname(),
    timestamp: new Date().toISOString(),
    cpu: {
      cores: cpus.length,
      loadAverage: os.loadavg(),
      targetLoad: state.targetCpuLoad,
      activeWorkers: state.cpuWorkers.length
    },
    memory: {
      totalMB: (totalMem / 1024 / 1024).toFixed(2),
      freeMB: (freeMem / 1024 / 1024).toFixed(2),
      usedMB: (usedMem / 1024 / 1024).toFixed(2),
      percentUsed: ((usedMem / totalMem) * 100).toFixed(2),
      process: {
        rssMB: (processMemory.rss / 1024 / 1024).toFixed(2),
        heapTotalMB: (processMemory.heapTotal / 1024 / 1024).toFixed(2),
        heapUsedMB: (processMemory.heapUsed / 1024 / 1024).toFixed(2),
        externalMB: (processMemory.external / 1024 / 1024).toFixed(2),
      },
      targetMB: state.targetMemoryMB,
      allocatedBlocks: state.memoryBlocks.length
    },
    disk: diskUsage,
    pod: {
      podName: process.env.POD_NAME || os.hostname(),
      podNamespace: process.env.POD_NAMESPACE || 'unknown',
      nodeName: process.env.NODE_NAME || 'unknown',
      podIP: process.env.POD_IP || 'unknown',
    }
  };
}

// ============================================================================
// CONTROLLER MODE - Kubernetes Discovery and UI
// ============================================================================

let k8sApi;
const loadGenerator = {
  active: false,
  rps: 0,
  interval: null,
  stats: {
    totalRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    startTime: null,
    currentRPS: 0
  },
  config: {
    duration: 2,
    intensity: 'medium'
  }
};

if (MODE === 'controller') {
  const kc = new k8s.KubeConfig();
  kc.loadFromCluster();
  k8sApi = kc.makeApiClient(k8s.CoreV1Api);
}

async function discoverWorkerPods() {
  if (MODE !== 'controller' || !k8sApi) return [];

  try {
    const res = await k8sApi.listNamespacedPod(
      NAMESPACE,
      undefined,
      undefined,
      undefined,
      undefined,
      'app=stress-test-worker'
    );

    return res.body.items
      .filter(pod => pod.status.phase === 'Running' && pod.status.podIP)
      .map(pod => ({
        name: pod.metadata.name,
        ip: pod.status.podIP,
        nodeName: pod.spec.nodeName,
        phase: pod.status.phase,
        url: `http://${pod.status.podIP}:3000`
      }));
  } catch (error) {
    console.error('Error discovering workers:', error.message);
    return [];
  }
}

async function fetchWorkerMetrics(workerUrl) {
  try {
    const response = await fetch(`${workerUrl}/api/metrics`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    return {
      error: error.message,
      hostname: 'unavailable'
    };
  }
}

async function sendWorkRequest() {
  return new Promise((resolve) => {
    const postData = JSON.stringify({
      duration: loadGenerator.config.duration,
      intensity: loadGenerator.config.intensity
    });

    const options = {
      hostname: `stress-test-worker.${NAMESPACE}.svc.cluster.local`,
      port: 3000,
      path: '/api/work',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData),
        'Connection': 'close'  // Force new connection each time
      },
      agent: false  // Disable connection pooling
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          loadGenerator.stats.successfulRequests++;
        } else {
          loadGenerator.stats.failedRequests++;
        }
        loadGenerator.stats.totalRequests++;
        resolve();
      });
    });

    req.on('error', (error) => {
      loadGenerator.stats.failedRequests++;
      loadGenerator.stats.totalRequests++;
      console.error('Work request failed:', error.message);
      resolve();
    });

    req.write(postData);
    req.end();
  });
}

function startLoadGenerator(rps) {
  stopLoadGenerator();

  if (rps <= 0) return;

  loadGenerator.active = true;
  loadGenerator.rps = rps;
  loadGenerator.stats.startTime = new Date().toISOString();
  loadGenerator.stats.currentRPS = rps;

  const intervalMs = 1000 / rps;

  loadGenerator.interval = setInterval(async () => {
    await sendWorkRequest();
  }, intervalMs);

  console.log(`Load generator started: ${rps} RPS`);
}

function stopLoadGenerator() {
  if (loadGenerator.interval) {
    clearInterval(loadGenerator.interval);
    loadGenerator.interval = null;
  }
  loadGenerator.active = false;
  loadGenerator.rps = 0;
  loadGenerator.stats.currentRPS = 0;
  console.log('Load generator stopped');
}

function resetLoadGeneratorStats() {
  loadGenerator.stats = {
    totalRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    startTime: loadGenerator.active ? loadGenerator.stats.startTime : null,
    currentRPS: loadGenerator.stats.currentRPS
  };
}

// ============================================================================
// ROUTES - WORKER MODE
// ============================================================================

if (MODE === 'worker') {
  app.post('/api/cpu', (req, res) => {
    const { load } = req.body;
    const percentage = Math.max(0, Math.min(100, parseInt(load) || 0));
    startCpuStress(percentage);
    res.json({
      success: true,
      targetLoad: percentage,
      activeWorkers: state.cpuWorkers.length,
      message: percentage > 0 ? `CPU stress started at ${percentage}%` : 'CPU stress stopped'
    });
  });

  app.post('/api/memory', (req, res) => {
    const { megabytes } = req.body;
    const mb = Math.max(0, parseInt(megabytes) || 0);
    startMemoryStress(mb);
    res.json({
      success: true,
      targetMB: mb,
      allocatedBlocks: state.memoryBlocks.length,
      message: mb > 0 ? `${mb} MB allocated` : 'Memory released'
    });
  });

  app.post('/api/disk', async (req, res) => {
    const { megabytes } = req.body;
    const mb = Math.max(0, parseInt(megabytes) || 0);
    try {
      await startDiskStress(mb);
      res.json({
        success: true,
        targetMB: mb,
        fileCount: state.diskFiles.length,
        message: mb > 0 ? `${mb} MB written to disk` : 'Disk files cleared'
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error.message,
        message: 'Failed to write to disk. Is PVC mounted?'
      });
    }
  });

  // Realistic work endpoint - simulates processing a request
  // Uses non-blocking chunks to allow health checks to respond
  app.post('/api/work', async (req, res) => {
    const { duration = 2, intensity = 'medium' } = req.body;
    const startTime = Date.now();
    const requestId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    console.log(`🚀 [${requestId}] Work started - Duration: ${duration}s, Intensity: ${intensity}, Worker: ${os.hostname()}`);

    try {
      // CPU-intensive work in non-blocking chunks
      const cpuDuration = duration * 1000; // Convert to ms
      const iterations = intensity === 'high' ? 200000 : intensity === 'low' ? 50000 : 100000;
      const chunkDuration = 100; // Process in 100ms chunks

      // Process work in chunks to keep event loop responsive
      const doWorkChunk = () => {
        return new Promise((resolve) => {
          const chunkEnd = Date.now() + chunkDuration;
          while (Date.now() < chunkEnd) {
            for (let i = 0; i < iterations; i++) {
              Math.sqrt(Math.random() * 1000000);
            }
          }
          setImmediate(resolve); // Yield to event loop
        });
      };

      // Run work in chunks
      const workEnd = Date.now() + cpuDuration;
      while (Date.now() < workEnd) {
        await doWorkChunk();
      }

      // Allocate temporary memory (released after response)
      const tempMemory = Buffer.alloc(5 * 1024 * 1024); // 5MB
      for (let i = 0; i < tempMemory.length; i += 1024) {
        tempMemory[i] = Math.floor(Math.random() * 256);
      }

      const processingTime = Date.now() - startTime;

      console.log(`✅ [${requestId}] Work completed - Processing time: ${processingTime}ms, Worker: ${os.hostname()}`);

      res.json({
        success: true,
        worker: os.hostname(),
        processingTime: `${processingTime}ms`,
        duration: `${duration}s`,
        intensity,
        requestId
      });
    } catch (error) {
      console.error(`❌ [${requestId}] Work failed - Error: ${error.message}, Worker: ${os.hostname()}`);
      res.status(500).json({
        success: false,
        error: error.message,
        worker: os.hostname(),
        requestId
      });
    }
  });

  app.get('/api/metrics', async (req, res) => {
    res.json(await getWorkerMetrics());
  });

  app.get('/health', (req, res) => {
    res.json({ status: 'healthy', timestamp: new Date().toISOString() });
  });

  app.get('/ready', (req, res) => {
    res.json({ status: 'ready', timestamp: new Date().toISOString() });
  });
}

// ============================================================================
// ROUTES - CONTROLLER MODE
// ============================================================================

if (MODE === 'controller') {
  app.get('/', async (req, res) => {
    const workers = await discoverWorkerPods();

    res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Stress Test Controller</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      padding: 20px;
      min-height: 100vh;
    }
    .container {
      max-width: 1400px;
      margin: 0 auto;
    }
    header {
      background: white;
      border-radius: 12px;
      padding: 30px;
      margin-bottom: 20px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.1);
    }
    header h1 {
      color: #667eea;
      font-size: 2.5em;
      margin-bottom: 10px;
    }
    .subtitle {
      color: #6c757d;
      font-size: 1.1em;
    }
    .header-actions {
      display: flex;
      gap: 10px;
      margin-top: 20px;
      flex-wrap: wrap;
    }
    .btn-refresh {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      padding: 10px 20px;
      font-size: 1em;
    }
    .bulk-controls {
      background: #f8f9fa;
      border-radius: 8px;
      padding: 20px;
      margin-bottom: 20px;
    }
    .bulk-controls h2 {
      color: #495057;
      font-size: 1.3em;
      margin-bottom: 15px;
    }
    .bulk-section {
      margin-bottom: 15px;
    }
    .bulk-label {
      font-size: 0.9em;
      font-weight: 600;
      color: #495057;
      margin-bottom: 8px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .workers-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(500px, 1fr));
      gap: 20px;
    }
    .worker-card {
      background: white;
      border-radius: 12px;
      padding: 25px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.1);
    }
    .worker-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
      padding-bottom: 15px;
      border-bottom: 2px solid #e9ecef;
    }
    .worker-name {
      font-size: 1.3em;
      font-weight: 700;
      color: #495057;
    }
    .worker-node {
      font-size: 0.9em;
      color: #6c757d;
      background: #f8f9fa;
      padding: 4px 12px;
      border-radius: 12px;
    }
    .controls {
      margin-bottom: 20px;
    }
    .control-section {
      margin-bottom: 15px;
    }
    .control-label {
      font-size: 0.85em;
      font-weight: 600;
      color: #495057;
      margin-bottom: 8px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .button-row {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    button {
      padding: 8px 16px;
      font-size: 0.9em;
      font-weight: 600;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      transition: all 0.2s ease;
      color: white;
    }
    button:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 8px rgba(0,0,0,0.2);
    }
    .btn-cpu { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); }
    .btn-memory { background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); }
    .btn-stop { background: #6c757d; }
    .btn-danger { background: linear-gradient(135deg, #ff6b6b 0%, #ee5a6f 100%); }

    .metrics {
      background: #f8f9fa;
      border-radius: 8px;
      padding: 15px;
      margin-top: 15px;
    }
    .metric-row {
      display: flex;
      justify-content: space-between;
      padding: 8px 0;
      border-bottom: 1px solid #dee2e6;
    }
    .metric-row:last-child { border-bottom: none; }
    .metric-label {
      font-weight: 600;
      color: #495057;
    }
    .metric-value {
      font-family: 'Monaco', monospace;
      color: #212529;
    }
    .loading {
      text-align: center;
      padding: 40px;
      color: #6c757d;
    }
    .status-badge {
      display: inline-block;
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 0.8em;
      font-weight: 600;
    }
    .status-running { background: #d4edda; color: #155724; }
    .status-error { background: #f8d7da; color: #721c24; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>⚡ Stress Test Controller</h1>
      <p class="subtitle">Control and monitor all worker pods from a single interface</p>
      <p class="subtitle" style="margin-top: 10px;">Workers found: <strong id="worker-count">${workers.length}</strong></p>
      <div class="header-actions">
        <button class="btn-refresh" onclick="refreshAll()">🔄 Refresh</button>
      </div>
    </header>

    <div class="bulk-controls">
      <h2>🚀 Load Generator - Realistic Request-Based Load</h2>

      <div class="load-gen-stats" style="background: white; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px;">
          <div>
            <div style="font-size: 0.8em; color: #6c757d; margin-bottom: 5px;">STATUS</div>
            <div style="font-size: 1.5em; font-weight: 700; color: ${loadGenerator.active ? '#28a745' : '#6c757d'};">
              ${loadGenerator.active ? '🟢 RUNNING' : '⚫ STOPPED'}
            </div>
          </div>
          <div>
            <div style="font-size: 0.8em; color: #6c757d; margin-bottom: 5px;">CURRENT RPS</div>
            <div style="font-size: 1.5em; font-weight: 700;">${loadGenerator.stats.currentRPS}</div>
          </div>
          <div>
            <div style="font-size: 0.8em; color: #6c757d; margin-bottom: 5px;">TOTAL REQUESTS</div>
            <div style="font-size: 1.5em; font-weight: 700;">${loadGenerator.stats.totalRequests}</div>
          </div>
          <div>
            <div style="font-size: 0.8em; color: #6c757d; margin-bottom: 5px;">SUCCESS / FAILED</div>
            <div style="font-size: 1.5em; font-weight: 700;">
              <span style="color: #28a745;">${loadGenerator.stats.successfulRequests}</span> /
              <span style="color: #dc3545;">${loadGenerator.stats.failedRequests}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="bulk-section">
        <div class="bulk-label">Requests Per Second (RPS)</div>
        <div class="button-row">
          <button class="btn-cpu" onclick="setLoadGenerator(0.1)">0.1 RPS</button>
          <button class="btn-cpu" onclick="setLoadGenerator(0.2)">0.2 RPS</button>
          <button class="btn-cpu" onclick="setLoadGenerator(0.5)">0.5 RPS</button>
          <button class="btn-cpu" onclick="setLoadGenerator(1)">1 RPS</button>
          <button class="btn-cpu" onclick="setLoadGenerator(2)">2 RPS</button>
          <button class="btn-danger" onclick="setLoadGenerator(5)">5 RPS</button>
          <button class="btn-stop" onclick="setLoadGenerator(0)">⏹ Stop Generator</button>
          <button class="btn-stop" onclick="resetStats()">🔄 Reset Stats</button>
        </div>
      </div>

      <div style="margin-top: 20px; padding: 15px; background: #fff3cd; border-radius: 8px; border-left: 4px solid #ffc107;">
        <strong>💡 How it works:</strong> The controller sends realistic work requests to the worker service.
        Kubernetes load-balances requests across all pods. Each request takes ~2 seconds and consumes CPU + memory,
        then releases resources. Watch HPA scale pods as load increases!
      </div>
    </div>

    <div class="workers-grid" id="workers-grid">
      ${workers.length === 0 ? '<div class="loading">No worker pods found. Waiting for workers to start...</div>' : ''}
    </div>
  </div>

  <script>
    const workers = ${JSON.stringify(workers)};

    async function loadWorkerMetrics() {
      const grid = document.getElementById('workers-grid');

      for (const worker of workers) {
        const metrics = await fetchWorkerMetrics(worker.name);
        renderWorkerCard(worker, metrics);
      }
    }

    async function fetchWorkerMetrics(workerName) {
      try {
        const response = await fetch(\`/api/workers/\${workerName}/metrics\`);
        if (!response.ok) throw new Error('Failed to fetch');
        return await response.json();
      } catch (error) {
        return { error: error.message };
      }
    }

    async function controlWorker(workerName, action, params) {
      try {
        const response = await fetch(\`/api/workers/\${workerName}/\${action}\`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params)
        });

        if (!response.ok) throw new Error('Request failed');

        setTimeout(() => loadWorkerMetrics(), 500);
      } catch (error) {
        console.error('Control error:', error);
      }
    }

    function renderWorkerCard(worker, metrics) {
      const grid = document.getElementById('workers-grid');
      let card = document.getElementById(\`worker-\${worker.name}\`);

      if (!card) {
        card = document.createElement('div');
        card.id = \`worker-\${worker.name}\`;
        card.className = 'worker-card';
        grid.appendChild(card);
      }

      if (metrics.error) {
        card.innerHTML = \`
          <div class="worker-header">
            <div class="worker-name">\${worker.name}</div>
            <span class="status-badge status-error">Error</span>
          </div>
          <p style="color: #dc3545;">Unable to fetch metrics: \${metrics.error}</p>
        \`;
        return;
      }

      card.innerHTML = \`
        <div class="worker-header">
          <div class="worker-name">\${metrics.hostname}</div>
          <span class="status-badge status-running">Running</span>
        </div>
        <div style="font-size: 0.9em; color: #6c757d; margin-bottom: 15px;">
          Node: <strong>\${worker.nodeName}</strong> | IP: <strong>\${worker.ip}</strong>
        </div>

        <div class="controls">
          <div class="control-section">
            <div class="control-label">CPU Stress (Current: \${metrics.cpu.targetLoad}%)</div>
            <div class="button-row">
              <button class="btn-cpu" onclick="controlWorker('\${worker.name}', 'cpu', {load: 25})">25%</button>
              <button class="btn-cpu" onclick="controlWorker('\${worker.name}', 'cpu', {load: 50})">50%</button>
              <button class="btn-cpu" onclick="controlWorker('\${worker.name}', 'cpu', {load: 75})">75%</button>
              <button class="btn-danger" onclick="controlWorker('\${worker.name}', 'cpu', {load: 100})">100%</button>
              <button class="btn-stop" onclick="controlWorker('\${worker.name}', 'cpu', {load: 0})">Stop</button>
            </div>
          </div>

          <div class="control-section">
            <div class="control-label">Memory Stress (Current: \${metrics.memory.targetMB} MB)</div>
            <div class="button-row">
              <button class="btn-memory" onclick="controlWorker('\${worker.name}', 'memory', {megabytes: 100})">100 MB</button>
              <button class="btn-memory" onclick="controlWorker('\${worker.name}', 'memory', {megabytes: 250})">250 MB</button>
              <button class="btn-memory" onclick="controlWorker('\${worker.name}', 'memory', {megabytes: 500})">500 MB</button>
              <button class="btn-danger" onclick="controlWorker('\${worker.name}', 'memory', {megabytes: 1000})">1000 MB</button>
              <button class="btn-stop" onclick="controlWorker('\${worker.name}', 'memory', {megabytes: 0})">Release</button>
            </div>
          </div>
        </div>

        <div class="metrics">
          <div class="metric-row">
            <span class="metric-label">CPU Load (1m)</span>
            <span class="metric-value">\${metrics.cpu.loadAverage[0].toFixed(2)} / \${metrics.cpu.cores} cores</span>
          </div>
          <div class="metric-row">
            <span class="metric-label">Memory Usage</span>
            <span class="metric-value">\${metrics.memory.usedMB} / \${metrics.memory.totalMB} MB (\${metrics.memory.percentUsed}%)</span>
          </div>
          <div class="metric-row">
            <span class="metric-label">Process RSS</span>
            <span class="metric-value">\${metrics.memory.process.rssMB} MB</span>
          </div>
          <div class="metric-row">
            <span class="metric-label">Heap Memory</span>
            <span class="metric-value">\${metrics.memory.process.heapUsedMB} / \${metrics.memory.process.heapTotalMB} MB</span>
          </div>
        </div>
      \`;
    }

    async function refreshAll() {
      location.reload();
    }

    async function setLoadGenerator(rps) {
      try {
        const response = await fetch('/api/loadgen/set', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rps })
        });

        if (!response.ok) throw new Error('Failed to set load generator');

        setTimeout(() => location.reload(), 300);
      } catch (error) {
        console.error('Load generator error:', error);
      }
    }

    async function resetStats() {
      try {
        const response = await fetch('/api/loadgen/reset-stats', {
          method: 'POST'
        });

        if (!response.ok) throw new Error('Failed to reset stats');

        setTimeout(() => location.reload(), 300);
      } catch (error) {
        console.error('Reset stats error:', error);
      }
    }

    // Initial load
    loadWorkerMetrics();
  </script>
</body>
</html>
    `);
  });

  // Proxy endpoints to control individual workers
  app.get('/api/workers/:workerName/metrics', async (req, res) => {
    const workers = await discoverWorkerPods();
    const worker = workers.find(w => w.name === req.params.workerName);

    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }

    const metrics = await fetchWorkerMetrics(worker.url);
    res.json(metrics);
  });

  app.post('/api/workers/:workerName/:action', async (req, res) => {
    const workers = await discoverWorkerPods();
    const worker = workers.find(w => w.name === req.params.workerName);

    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }

    try {
      const response = await fetch(`${worker.url}/api/${req.params.action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req.body)
      });

      const data = await response.json();
      res.json(data);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Bulk control endpoint - apply stress to ALL workers (kept for individual pod testing)
  app.post('/api/workers/bulk/:action', async (req, res) => {
    const workers = await discoverWorkerPods();

    if (workers.length === 0) {
      return res.status(404).json({ error: 'No workers found' });
    }

    try {
      const results = await Promise.allSettled(
        workers.map(worker =>
          fetch(`${worker.url}/api/${req.params.action}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(req.body)
          }).then(r => r.json())
        )
      );

      const successful = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter(r => r.status === 'rejected').length;

      res.json({
        success: true,
        totalWorkers: workers.length,
        successful,
        failed,
        message: `Applied ${req.params.action} to ${successful}/${workers.length} workers`
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Load generator control endpoints
  app.post('/api/loadgen/set', (req, res) => {
    const { rps } = req.body;
    const targetRPS = Math.max(0, Math.min(50, parseFloat(rps) || 0));

    if (targetRPS > 0) {
      startLoadGenerator(targetRPS);
      res.json({
        success: true,
        rps: targetRPS,
        message: `Load generator started at ${targetRPS} RPS`
      });
    } else {
      stopLoadGenerator();
      res.json({
        success: true,
        rps: 0,
        message: 'Load generator stopped'
      });
    }
  });

  app.post('/api/loadgen/reset-stats', (req, res) => {
    resetLoadGeneratorStats();
    res.json({
      success: true,
      message: 'Load generator stats reset'
    });
  });

  app.get('/api/loadgen/stats', (req, res) => {
    res.json({
      active: loadGenerator.active,
      rps: loadGenerator.rps,
      stats: loadGenerator.stats,
      config: loadGenerator.config
    });
  });

  app.get('/health', (req, res) => {
    res.json({ status: 'healthy', mode: 'controller', timestamp: new Date().toISOString() });
  });

  app.get('/ready', (req, res) => {
    res.json({ status: 'ready', mode: 'controller', timestamp: new Date().toISOString() });
  });
}

// ============================================================================
// GRACEFUL SHUTDOWN
// ============================================================================

process.on('SIGTERM', async () => {
  console.log('SIGTERM received, cleaning up...');
  if (MODE === 'worker') {
    stopCpuStress();
    stopMemoryStress();
    await stopDiskStress();
  } else if (MODE === 'controller') {
    stopLoadGenerator();
  }
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, cleaning up...');
  if (MODE === 'worker') {
    stopCpuStress();
    stopMemoryStress();
    await stopDiskStress();
  } else if (MODE === 'controller') {
    stopLoadGenerator();
  }
  process.exit(0);
});

// ============================================================================
// START SERVER
// ============================================================================

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Stress test server running in ${MODE.toUpperCase()} mode on port ${PORT}`);
  console.log(`Hostname: ${os.hostname()}`);
  if (MODE === 'controller') {
    console.log(`Namespace: ${NAMESPACE}`);
    console.log(`Watching for worker pods with label: app=stress-test-worker`);
  } else {
    console.log(`Pod Name: ${process.env.POD_NAME || 'unknown'}`);
    console.log(`Node Name: ${process.env.NODE_NAME || 'unknown'}`);
    console.log(`CPU cores: ${os.cpus().length}`);
    console.log(`Total memory: ${(os.totalmem() / 1024 / 1024).toFixed(2)} MB`);
  }
});
