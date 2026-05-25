/* 
  NEO.SPEED / SpeeddTest Core Application Controller
  Integrates: Cloudflare Speedtest, KVdb.io Serverless Database,
  Gooey SVG animations, Custom Canvas Sparkline, and Local speed logs.
*/

import SpeedTest from 'https://cdn.jsdelivr.net/npm/@cloudflare/speedtest/+esm';

// Serverless DB configuration (KVdb.io CORS-enabled Bucket)
const KVDB_BUCKET = 'speeddtest_bucket_mohit2007';
const KVDB_BASE_URL = `https://kvdb.io/${KVDB_BUCKET}`;

// State Variables
let actualSpeed = 0;
let currentDisplaySpeed = 0;
let speedTickerActive = false;
let currentPhase = 'idle'; // idle, latency, download, upload, finished
let speedTestInstance = null;

// Real-time Sparkline Graph points
let sparklinePoints = [];
const maxSparklinePoints = 120;
let sparklineCanvas = null;
let sparklineCtx = null;

// Logo Triple-click tracker
let logoClicks = [];

// Default configuration fallbacks
const defaultAdsConfig = {
  top: { enabled: false, imageUrl: '', clickUrl: '' },
  bottom: { enabled: false, imageUrl: '', clickUrl: '' },
  topLeft: { enabled: false, imageUrl: '', clickUrl: '' },
  topRight: { enabled: false, imageUrl: '', clickUrl: '' },
  bottomLeft: { enabled: false, imageUrl: '', clickUrl: '' },
  bottomRight: { enabled: false, imageUrl: '', clickUrl: '' }
};

const defaultSettingsConfig = {
  copyright: '© 2026 SpeeddTest. All rights reserved.',
  email: '',
  whatsapp: '',
  instagram: ''
};

// -------------------------------------------------------------
// Life Cycle Setup & Core Triggers
// -------------------------------------------------------------

window.addEventListener('DOMContentLoaded', () => {
  initApp();
});

function initApp() {
  // 1. Increment visitor count globally on load
  incrementVisitorCount();

  // 2. Fetch and render global cloud configurations
  loadGlobalConfig();

  // 3. Bind UI interaction clicks
  setupUIBindings();

  // 4. Setup sparkline canvas parameters
  setupSparkline();
}

// Setup canvas metrics for the sparkline speed trend
function setupSparkline() {
  sparklineCanvas = document.getElementById('sparkline-chart');
  if (!sparklineCanvas) return;
  sparklineCtx = sparklineCanvas.getContext('2d');
  
  // Set logical scaling for high-dpi displays
  const resizeCanvas = () => {
    const rect = sparklineCanvas.parentElement.getBoundingClientRect();
    sparklineCanvas.width = rect.width;
    sparklineCanvas.height = rect.height;
    drawSparkline();
  };
  
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
}

// Setup DOM bindings
function setupUIBindings() {
  // Start Speed Test Trigger
  const goBtn = document.getElementById('go-btn');
  if (goBtn) {
    goBtn.addEventListener('click', startSpeedTest);
  }

  // Triple click brand logo for Admin overlay
  const logo = document.getElementById('brand-logo');
  if (logo) {
    logo.addEventListener('click', handleLogoClick);
  }

  // Close Login Portal
  const closeLoginBtn = document.getElementById('close-login-btn');
  if (closeLoginBtn) {
    closeLoginBtn.addEventListener('click', () => {
      document.getElementById('admin-login-overlay').classList.remove('active');
    });
  }

  // Admin login submit
  const loginForm = document.getElementById('admin-login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', handleAdminLogin);
  }

  // Logout from Admin Dashboard
  const logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      document.getElementById('admin-dashboard-overlay').classList.remove('active');
    });
  }

  // Tab selections in Admin Control panel
  const tabButtons = document.querySelectorAll('.tab-btn');
  tabButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
      // Toggle active tab buttons
      tabButtons.forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');

      // Toggle active tab content screens
      const targetTab = e.target.getAttribute('data-tab');
      const tabContents = document.querySelectorAll('.tab-content');
      tabContents.forEach(content => content.classList.remove('active'));
      document.getElementById(targetTab).classList.add('active');
    });
  });

  // Admin Configuration Savers
  document.getElementById('save-ads-btn').addEventListener('click', saveAdsConfig);
  document.getElementById('save-settings-btn').addEventListener('click', saveSettingsConfig);
  document.getElementById('demo-ads-btn').addEventListener('click', loadBwAdDemos);

  // Local log operations
  document.getElementById('export-logs-btn').addEventListener('click', exportLogsToCsv);
  document.getElementById('clear-logs-btn').addEventListener('click', wipeLogsDatabase);
}

// -------------------------------------------------------------
// Serverless DB Sync Handlers (KVdb.io API)
// -------------------------------------------------------------

// Page Load: Atomic Increment
async function incrementVisitorCount() {
  try {
    const res = await fetch(`${KVDB_BASE_URL}/visitors?op=increment&value=1`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' }
    });
    if (!res.ok) throw new Error('API server unreachable');
  } catch (err) {
    console.warn('Visitor counter sync offline:', err.message);
  }
}

// Read visitor metrics
async function fetchVisitorCount() {
  try {
    const res = await fetch(`${KVDB_BASE_URL}/visitors`);
    if (!res.ok) return '0';
    return await res.text();
  } catch (err) {
    console.error('Error fetching visitor metrics:', err);
    return 'Offline';
  }
}

// Global configuration fetch
async function loadGlobalConfig() {
  try {
    // 1. Fetch & render Ads Banners
    const adsRes = await fetch(`${KVDB_BASE_URL}/ads_config`);
    if (adsRes.ok) {
      const adsConfig = await adsRes.json();
      renderAds(adsConfig);
    } else {
      renderAds(defaultAdsConfig); // fallback
    }

    // 2. Fetch & render Footer Settings
    const setRes = await fetch(`${KVDB_BASE_URL}/settings_config`);
    if (setRes.ok) {
      const settingsConfig = await setRes.json();
      renderFooter(settingsConfig);
    } else {
      renderFooter(defaultSettingsConfig); // fallback
    }
  } catch (err) {
    console.warn('Cloud sync unavailable, utilizing offline defaults:', err.message);
    renderAds(defaultAdsConfig);
    renderFooter(defaultSettingsConfig);
  }
}

// Apply fetched ad configuration to the DOM
function renderAds(config) {
  const positions = ['top', 'bottom', 'topLeft', 'topRight', 'bottomLeft', 'bottomRight'];
  positions.forEach(pos => {
    const el = document.querySelector(`.ad-banner[data-position="${pos}"]`);
    if (!el) return;

    const data = config[pos];
    if (data && data.enabled && data.imageUrl && data.clickUrl) {
      el.innerHTML = `<a href="${data.clickUrl}" target="_blank"><img src="${data.imageUrl}" alt="Sponsor Banner"></a>`;
      el.classList.add('active');
    } else {
      el.innerHTML = '';
      el.classList.remove('active');
    }
  });
}

// Apply footer & social configuration to the DOM
function renderFooter(config) {
  // Copyright
  const copyrightEl = document.getElementById('footer-copyright');
  if (copyrightEl) {
    copyrightEl.textContent = config.copyright || defaultSettingsConfig.copyright;
  }

  // Social Links mapping
  // Email
  const emailEl = document.getElementById('social-email');
  if (emailEl) {
    if (config.email) {
      emailEl.href = config.email.startsWith('mailto:') ? config.email : `mailto:${config.email}`;
      emailEl.classList.add('active');
    } else {
      emailEl.classList.remove('active');
    }
  }

  // WhatsApp
  const waEl = document.getElementById('social-whatsapp');
  if (waEl) {
    if (config.whatsapp) {
      const waLink = config.whatsapp.startsWith('http') 
        ? config.whatsapp 
        : `https://wa.me/${config.whatsapp.replace(/[^0-9]/g, '')}`;
      waEl.href = waLink;
      waEl.classList.add('active');
    } else {
      waEl.classList.remove('active');
    }
  }

  // Instagram
  const igEl = document.getElementById('social-instagram');
  if (igEl) {
    if (config.instagram) {
      const igLink = config.instagram.startsWith('http')
        ? config.instagram
        : `https://instagram.com/${config.instagram.replace(/@/g, '')}`;
      igEl.href = igLink;
      igEl.classList.add('active');
    } else {
      igEl.classList.remove('active');
    }
  }
}

// -------------------------------------------------------------
// Interactive Speed Test Core Logic
// -------------------------------------------------------------

async function startSpeedTest() {
  if (speedTestInstance) return; // Prevent concurrent tests
  
  // Update state flags
  currentPhase = 'latency';
  actualSpeed = 0;
  currentDisplaySpeed = 0;
  sparklinePoints = [];
  
  // Sync state with Canvas Wallpaper
  if (window.flowField) {
    window.flowField.updateState(0, currentPhase);
  }

  // Update DOM UI elements
  document.getElementById('go-btn').classList.remove('active');
  document.getElementById('loading-dots').classList.add('active');
  document.querySelector('.dial-container').classList.add('testing');
  document.getElementById('speed-display-box').classList.add('active');
  document.getElementById('sparkline-card').classList.add('active');
  
  document.getElementById('speed-phase').textContent = 'Connecting Edge Node...';
  document.getElementById('speed-phase').classList.add('active');

  // Reset Metrics Card displays
  resetMetricDashboard();

  // Initialize Lerp progress Speed Ticker
  startSpeedTicker();

  try {
    // Instantiate Cloudflare Speedtest class
    speedTestInstance = new SpeedTest({
      autoStart: false,
      measureDownloadLoadedLatency: false,
      measureUploadLoadedLatency: false
    });

    // Hook in measurement update triggers
    speedTestInstance.onResultsChange = handleResultsChange;
    speedTestInstance.onFinish = handleTestFinish;

    // Start engine execution
    speedTestInstance.play();
  } catch (err) {
    console.error('Fatal engine load failure:', err);
    resetTestUI();
    document.getElementById('speed-phase').textContent = 'Connection Error. Retry.';
  }
}

// Intermediate speed updates callback
function handleResultsChange({ type }) {
  if (!speedTestInstance) return;

  const results = speedTestInstance.results;

  if (type === 'latency') {
    currentPhase = 'latency';
    document.getElementById('speed-phase').textContent = 'Testing Latency (Ping)...';
    
    const ping = results.getUnloadedLatency();
    const jitter = results.getUnloadedJitter();
    
    if (ping !== undefined) {
      document.getElementById('ping-val').textContent = ping.toFixed(0);
      document.getElementById('ping-card').classList.add('active-metric');
    }
    if (jitter !== undefined) {
      document.getElementById('jitter-val').textContent = jitter.toFixed(0);
      document.getElementById('jitter-card').classList.add('active-metric');
    }
  }

  else if (type === 'download') {
    currentPhase = 'download';
    document.getElementById('speed-phase').textContent = 'Measuring Download Stream...';
    
    // De-activate prior dashboard highlights, highlight current download card
    document.getElementById('ping-card').classList.remove('active-metric');
    document.getElementById('jitter-card').classList.remove('active-metric');
    document.getElementById('download-card').classList.add('active-metric');

    // Fetch and convert download speed from bps to Mbps
    const speedBps = results.getDownloadBandwidth();
    if (speedBps !== undefined) {
      actualSpeed = speedBps / 1000000;
      document.getElementById('speed-unit').textContent = 'Mbps';
    }
  }

  else if (type === 'upload') {
    currentPhase = 'upload';
    document.getElementById('speed-phase').textContent = 'Measuring Upload Stream...';

    // Update download final value card cleanly
    const finalDownBps = results.getDownloadBandwidth();
    if (finalDownBps !== undefined) {
      document.getElementById('download-val').textContent = (finalDownBps / 1000000).toFixed(1);
    }
    
    document.getElementById('download-card').classList.remove('active-metric');
    document.getElementById('upload-card').classList.add('active-metric');

    // Fetch and convert upload speed from bps to Mbps
    const speedBps = results.getUploadBandwidth();
    if (speedBps !== undefined) {
      actualSpeed = speedBps / 1000000;
      document.getElementById('speed-unit').textContent = 'Mbps';
    }
  }
}

// Test completes callback
function handleTestFinish(results) {
  currentPhase = 'finished';
  stopSpeedTicker();

  // Set final numerical metrics
  const summary = results.getSummary();
  const downloadMbps = summary.download / 1000000;
  const uploadMbps = summary.upload / 1000000;
  const pingMs = summary.latency;
  const jitterMs = summary.jitter;

  // Render to DOM
  document.getElementById('download-val').textContent = downloadMbps.toFixed(1);
  document.getElementById('upload-val').textContent = uploadMbps.toFixed(1);
  document.getElementById('ping-val').textContent = pingMs.toFixed(0);
  document.getElementById('jitter-val').textContent = jitterMs.toFixed(0);
  
  // Display final overall download speed in main numeric display
  document.getElementById('speed-value').textContent = downloadMbps.toFixed(1);
  document.getElementById('speed-unit').textContent = 'Mbps';
  
  // Feed final completed metrics to live wallpaper
  if (window.flowField) {
    window.flowField.updateState(downloadMbps, currentPhase);
  }

  document.getElementById('speed-phase').textContent = 'Analysis Completed';
  document.getElementById('loading-dots').classList.remove('active');
  document.querySelector('.dial-container').classList.remove('testing');
  
  // Highlight completed state
  document.querySelectorAll('.stat-card').forEach(c => c.classList.remove('active-metric'));

  // Save speed metrics locally
  saveLocalHistory(downloadMbps, uploadMbps, pingMs, jitterMs);

  // Fade back the "GO" button styled as "TEST AGAIN"
  const goBtn = document.getElementById('go-btn');
  goBtn.textContent = 'AGAIN';
  goBtn.classList.add('active');

  // Terminate instance lock
  speedTestInstance = null;
}

function resetTestUI() {
  stopSpeedTicker();
  speedTestInstance = null;
  currentPhase = 'idle';
  
  document.getElementById('loading-dots').classList.remove('active');
  document.querySelector('.dial-container').classList.remove('testing');
  document.getElementById('go-btn').classList.add('active');
  document.getElementById('speed-phase').textContent = 'Start Connection Analyzer';
  
  if (window.flowField) {
    window.flowField.updateState(0, currentPhase);
  }
}

function resetMetricDashboard() {
  document.getElementById('ping-val').textContent = '—';
  document.getElementById('jitter-val').textContent = '—';
  document.getElementById('download-val').textContent = '—';
  document.getElementById('upload-val').textContent = '—';
  document.getElementById('speed-value').textContent = '0.0';
  document.querySelectorAll('.stat-card').forEach(c => c.classList.remove('active-metric'));
}

// -------------------------------------------------------------
// Lerp Speed Display Ticker Physics
// -------------------------------------------------------------

function startSpeedTicker() {
  speedTickerActive = true;
  animateSpeedTicker();
}

function stopSpeedTicker() {
  speedTickerActive = false;
}

function animateSpeedTicker() {
  if (!speedTickerActive) return;

  // Lerp equation: Current displays slides towards actual speed by 8% per frame
  const diff = actualSpeed - currentDisplaySpeed;
  if (Math.abs(diff) > 0.05) {
    currentDisplaySpeed += diff * 0.08;
  } else {
    currentDisplaySpeed = actualSpeed;
  }

  // Render current frame value to Dial
  document.getElementById('speed-value').textContent = currentDisplaySpeed.toFixed(1);
  document.getElementById('live-rate').textContent = `${currentDisplaySpeed.toFixed(1)} Mbps`;

  // Plot new point on Sparkline trend
  addSparklinePoint(currentDisplaySpeed);

  // Accelerate Live Wallpaper vector lines
  if (window.flowField) {
    window.flowField.updateState(currentDisplaySpeed, currentPhase);
  }

  requestAnimationFrame(animateSpeedTicker);
}

// -------------------------------------------------------------
// Custom Canvas Sparkline Graphic Renderer
// -------------------------------------------------------------

function addSparklinePoint(speedVal) {
  // Standardize point coordinates
  sparklinePoints.push(speedVal);
  if (sparklinePoints.length > maxSparklinePoints) {
    sparklinePoints.shift();
  }
  drawSparkline();
}

function drawSparkline() {
  if (!sparklineCanvas || !sparklineCtx) return;

  const w = sparklineCanvas.width;
  const h = sparklineCanvas.height;
  
  // Clear canvas for redraw
  sparklineCtx.clearRect(0, 0, w, h);

  if (sparklinePoints.length < 2) return;

  // Find max value to dynamically auto-scale vertically
  let maxVal = Math.max(...sparklinePoints);
  if (maxVal < 10) maxVal = 10; // set minimum height scale

  sparklineCtx.beginPath();
  
  // Draw gorgeous glowing white linear grid
  sparklineCtx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  sparklineCtx.lineWidth = 2.5;
  sparklineCtx.lineCap = 'round';
  sparklineCtx.lineJoin = 'round';
  
  // Map points to canvas dimensions
  const getX = (index) => (index / (maxSparklinePoints - 1)) * w;
  const getY = (value) => h - 10 - (value / maxVal) * (h - 20);

  // Plot line trajectory using cubic-bezier curves for premium smoothness
  sparklineCtx.moveTo(getX(0), getY(sparklinePoints[0]));
  
  for (let i = 0; i < sparklinePoints.length - 1; i++) {
    const x1 = getX(i);
    const y1 = getY(sparklinePoints[i]);
    const x2 = getX(i + 1);
    const y2 = getY(sparklinePoints[i + 1]);
    
    // Control points for smooth bezier wave
    const xc = (x1 + x2) / 2;
    sparklineCtx.quadraticCurveTo(x1, y1, xc, (y1 + y2) / 2);
  }

  // Draw Stroke Path
  sparklineCtx.shadowColor = 'rgba(255, 255, 255, 0.2)';
  sparklineCtx.shadowBlur = 10;
  sparklineCtx.stroke();
  sparklineCtx.shadowBlur = 0; // reset shadow

  // Create a gorgeous gradient underneath the line
  const fillGradient = sparklineCtx.createLinearGradient(0, 0, 0, h);
  fillGradient.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  fillGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
  
  // Close shape path down to bottom coordinates
  sparklineCtx.lineTo(getX(sparklinePoints.length - 1), h);
  sparklineCtx.lineTo(getX(0), h);
  sparklineCtx.closePath();
  sparklineCtx.fillStyle = fillGradient;
  sparklineCtx.fill();
}

// -------------------------------------------------------------
// Admin Portal Easter Egg (Triple Click Logo Trigger)
// -------------------------------------------------------------

function handleLogoClick() {
  const now = Date.now();
  
  // Clear clicks older than 1.5 seconds
  logoClicks = logoClicks.filter(time => now - time < 1500);
  logoClicks.push(now);

  if (logoClicks.length >= 3) {
    // Authenticated Easter Egg! Open login overlay
    logoClicks = []; // reset
    document.getElementById('admin-login-overlay').classList.add('active');
    document.getElementById('login-error-msg').style.display = 'none';
    document.getElementById('admin-email').value = '';
    document.getElementById('admin-password').value = '';
  }
}

// Authenticate Credentials
async function handleAdminLogin(e) {
  e.preventDefault();
  
  const email = document.getElementById('admin-email').value.trim();
  const password = document.getElementById('admin-password').value.trim();
  const errorMsg = document.getElementById('login-error-msg');

  // Secure credential validation
  if (email === 'mohitdudwal007@gmail.com' && password === '@#Mohitdudwal2007') {
    // Clear login overlay, open dashboard overlay
    document.getElementById('admin-login-overlay').classList.remove('active');
    document.getElementById('admin-dashboard-overlay').classList.add('active');

    // Populate dashboard settings inputs
    await syncAdminDashboardData();
  } else {
    // Show error message with subtle CSS shake
    errorMsg.style.display = 'block';
    const card = document.querySelector('.login-card');
    card.style.animation = 'shake 0.3s ease';
    setTimeout(() => { card.style.animation = ''; }, 300);
  }
}

// Fetch DB values and insert them into Admin inputs
async function syncAdminDashboardData() {
  // Show Loading indicator in metric card
  document.getElementById('global-visitors-count').textContent = 'Syncing...';

  // 1. Fetch live global visitor counter
  const visitors = await fetchVisitorCount();
  document.getElementById('global-visitors-count').textContent = visitors;

  // 2. Fetch global DB configs to populate form inputs
  try {
    // Ads config form inputs
    const adsRes = await fetch(`${KVDB_BASE_URL}/ads_config`);
    const ads = adsRes.ok ? await adsRes.json() : defaultAdsConfig;
    
    const positions = ['top', 'bottom', 'topLeft', 'topRight', 'bottomLeft', 'bottomRight'];
    positions.forEach(pos => {
      const item = ads[pos] || defaultAdsConfig[pos];
      document.getElementById(`ad-toggle-${pos}`).checked = !!item.enabled;
      document.getElementById(`ad-image-${pos}`).value = item.imageUrl || '';
      document.getElementById(`ad-click-${pos}`).value = item.clickUrl || '';
    });

    // Footer config form inputs
    const setRes = await fetch(`${KVDB_BASE_URL}/settings_config`);
    const settings = setRes.ok ? await setRes.json() : defaultSettingsConfig;
    
    document.getElementById('setting-copyright').value = settings.copyright || '';
    document.getElementById('setting-email').value = settings.email || '';
    document.getElementById('setting-whatsapp').value = settings.whatsapp || '';
    document.getElementById('setting-instagram').value = settings.instagram || '';

  } catch (err) {
    console.error('Failed to populate admin input values:', err);
  }

  // 3. Render Speed History logs
  renderHistoryTable();
}

// -------------------------------------------------------------
// Admin Form Savers (KVdb.io API)
// -------------------------------------------------------------

async function saveAdsConfig() {
  const saveBtn = document.getElementById('save-ads-btn');
  const originalText = saveBtn.textContent;
  saveBtn.textContent = 'Saving Cloud Sync...';
  saveBtn.disabled = true;

  const positions = ['top', 'bottom', 'topLeft', 'topRight', 'bottomLeft', 'bottomRight'];
  const config = {};

  positions.forEach(pos => {
    config[pos] = {
      enabled: document.getElementById(`ad-toggle-${pos}`).checked,
      imageUrl: document.getElementById(`ad-image-${pos}`).value.trim(),
      clickUrl: document.getElementById(`ad-click-${pos}`).value.trim()
    };
  });

  try {
    const res = await fetch(`${KVDB_BASE_URL}/ads_config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config)
    });

    if (res.ok) {
      saveBtn.textContent = 'Sync Success!';
      // Instantly re-render banners live
      renderAds(config);
    } else {
      throw new Error('Server returned status ' + res.status);
    }
  } catch (err) {
    alert('Failed to save config: ' + err.message);
    saveBtn.textContent = 'Save Failed';
  } finally {
    setTimeout(() => {
      saveBtn.textContent = originalText;
      saveBtn.disabled = false;
    }, 2000);
  }
}

async function saveSettingsConfig() {
  const saveBtn = document.getElementById('save-settings-btn');
  const originalText = saveBtn.textContent;
  saveBtn.textContent = 'Saving Cloud Sync...';
  saveBtn.disabled = true;

  const config = {
    copyright: document.getElementById('setting-copyright').value.trim(),
    email: document.getElementById('setting-email').value.trim(),
    whatsapp: document.getElementById('setting-whatsapp').value.trim(),
    instagram: document.getElementById('setting-instagram').value.trim()
  };

  try {
    const res = await fetch(`${KVDB_BASE_URL}/settings_config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config)
    });

    if (res.ok) {
      saveBtn.textContent = 'Sync Success!';
      // Instantly re-render footer elements live
      renderFooter(config);
    } else {
      throw new Error('Server returned status ' + res.status);
    }
  } catch (err) {
    alert('Failed to save config: ' + err.message);
    saveBtn.textContent = 'Save Failed';
  } finally {
    setTimeout(() => {
      saveBtn.textContent = originalText;
      saveBtn.disabled = false;
    }, 2000);
  }
}

// Load stylish B&W dummy visual ads to demonstrate banners immediately
function loadBwAdDemos() {
  const demoAds = {
    top: {
      enabled: true,
      imageUrl: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=728&h=90&fit=crop&q=80',
      clickUrl: 'https://google.com'
    },
    bottom: {
      enabled: true,
      imageUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=728&h=90&fit=crop&q=80',
      clickUrl: 'https://google.com'
    },
    topLeft: {
      enabled: true,
      imageUrl: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=160&h=400&fit=crop&q=80',
      clickUrl: 'https://google.com'
    },
    topRight: {
      enabled: true,
      imageUrl: 'https://images.unsplash.com/photo-1457369804613-52c61a468e7d?w=160&h=400&fit=crop&q=80',
      clickUrl: 'https://google.com'
    },
    bottomLeft: {
      enabled: true,
      imageUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=160&h=400&fit=crop&q=80',
      clickUrl: 'https://google.com'
    },
    bottomRight: {
      enabled: true,
      imageUrl: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=160&h=400&fit=crop&q=80',
      clickUrl: 'https://google.com'
    }
  };

  // Populate form inputs with demo config
  const positions = ['top', 'bottom', 'topLeft', 'topRight', 'bottomLeft', 'bottomRight'];
  positions.forEach(pos => {
    document.getElementById(`ad-toggle-${pos}`).checked = demoAds[pos].enabled;
    document.getElementById(`ad-image-${pos}`).value = demoAds[pos].imageUrl;
    document.getElementById(`ad-click-${pos}`).value = demoAds[pos].clickUrl;
  });

  alert('B&W Demo Ad Templates loaded into form! Click "Save Ads Configuration" to sync them globally.');
}

// -------------------------------------------------------------
// Speed history logs logger (Local Database)
// -------------------------------------------------------------

function saveLocalHistory(down, up, ping, jitter) {
  let history = [];
  try {
    const raw = localStorage.getItem('speeddtest_history');
    if (raw) history = JSON.parse(raw);
  } catch (e) {
    history = [];
  }

  // Parse neat browser info
  let browser = 'Unknown';
  const ua = navigator.userAgent;
  if (ua.indexOf('Firefox') > -1) browser = 'Mozilla Firefox';
  else if (ua.indexOf('Chrome') > -1) browser = 'Google Chrome';
  else if (ua.indexOf('Safari') > -1) browser = 'Apple Safari';
  else if (ua.indexOf('Edge') > -1) browser = 'Microsoft Edge';

  const logItem = {
    datetime: new Date().toLocaleString(),
    download: down.toFixed(1),
    upload: up.toFixed(1),
    ping: ping.toFixed(0),
    jitter: jitter.toFixed(0),
    browser: browser
  };

  history.unshift(logItem); // add to top
  
  // Cap history at 50 logs
  if (history.length > 50) history.pop();

  localStorage.setItem('speeddtest_history', JSON.stringify(history));
}

function renderHistoryTable() {
  const tbody = document.getElementById('history-table-body');
  if (!tbody) return;

  tbody.innerHTML = '';

  let history = [];
  try {
    const raw = localStorage.getItem('speeddtest_history');
    if (raw) history = JSON.parse(raw);
  } catch (e) {
    history = [];
  }

  if (history.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-dark); padding: 2rem;">No speed tests run on this browser yet.</td></tr>`;
    return;
  }

  history.forEach(log => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${log.datetime}</td>
      <td style="color: #fff; font-weight: 600;">${log.download} Mbps</td>
      <td style="color: #fff; font-weight: 600;">${log.upload} Mbps</td>
      <td>${log.ping} ms</td>
      <td>${log.jitter} ms</td>
      <td style="font-family: var(--font-body); font-size: 0.75rem;">${log.browser}</td>
    `;
    tbody.appendChild(tr);
  });
}

function exportLogsToCsv() {
  let history = [];
  try {
    const raw = localStorage.getItem('speeddtest_history');
    if (raw) history = JSON.parse(raw);
  } catch (e) {
    return;
  }

  if (history.length === 0) {
    alert('No data to export!');
    return;
  }

  // Construct CSV text
  let csv = 'Date & Time,Download (Mbps),Upload (Mbps),Ping (ms),Jitter (ms),Browser\n';
  history.forEach(log => {
    csv += `"${log.datetime}",${log.download},${log.upload},${log.ping},${log.jitter},"${log.browser}"\n`;
  });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', 'speeddtest_logs.csv');
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function wipeLogsDatabase() {
  if (confirm('Are you sure you want to clear all speed test history logs on this device?')) {
    localStorage.removeItem('speeddtest_history');
    renderHistoryTable();
  }
}
