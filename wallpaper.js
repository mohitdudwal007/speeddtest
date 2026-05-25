/* 
  NEO.SPEED / SpeeddTest Live Wallpaper System
  High-Performance Monochromatic Interactive Vector Flow Field
*/

class FlowFieldWallpaper {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    
    this.particles = [];
    this.maxParticles = 120;
    this.flowSpeed = 0.6;
    this.currentPhase = 'idle'; // idle, latency, download, upload, finished
    this.currentSpeed = 0;
    
    // Interactive mouse coordinates
    this.mouse = {
      x: -1000,
      y: -1000,
      radius: 130,
      active: false
    };

    this.resizeCanvas();
    this.initParticles();
    this.bindEvents();
    this.animate();
  }

  resizeCanvas() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = this.width;
    this.canvas.height = this.height;
  }

  initParticles() {
    this.particles = [];
    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push(this.createParticle(true));
    }
  }

  createParticle(randomStart = false) {
    let x, y;
    
    if (randomStart) {
      x = Math.random() * this.width;
      y = Math.random() * this.height;
    } else {
      // Spawn on edges depending on flow phase
      if (this.currentPhase === 'download') {
        // Spawn on the right edge
        x = this.width + 10;
        y = Math.random() * this.height;
      } else if (this.currentPhase === 'upload') {
        // Spawn at the bottom edge
        x = Math.random() * this.width;
        y = this.height + 10;
      } else {
        // Spawn anywhere
        x = Math.random() * this.width;
        y = Math.random() * this.height;
      }
    }

    return {
      x: x,
      y: y,
      vx: 0,
      vy: 0,
      size: Math.random() * 1.5 + 0.5,
      alpha: Math.random() * 0.4 + 0.1,
      life: Math.random() * 200 + 100,
      maxLife: 300,
      speedMultiplier: Math.random() * 0.8 + 0.4
    };
  }

  bindEvents() {
    window.addEventListener('resize', () => {
      this.resizeCanvas();
      this.initParticles();
    });

    window.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.active = true;
    });

    window.addEventListener('mouseleave', () => {
      this.mouse.x = -1000;
      this.mouse.y = -1000;
      this.mouse.active = false;
    });
  }

  // Exposed API to let script.js feed metrics
  updateState(speed, phase) {
    this.currentSpeed = speed;
    this.currentPhase = phase;
    
    // Scale flow speed based on current throughput (Mbps)
    if (phase === 'download' || phase === 'upload') {
      // Base speed scaled smoothly up to a cap of 14.0
      this.flowSpeed = 1.0 + Math.min(speed * 0.15, 13.0);
    } else if (phase === 'latency') {
      this.flowSpeed = 2.0;
    } else if (phase === 'finished') {
      this.flowSpeed = 0.4;
    } else {
      this.flowSpeed = 0.6;
    }
  }

  animate() {
    // Draw trail backdrop for high-end look
    this.ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    this.ctx.fillRect(0, 0, this.width, this.height);

    for (let i = 0; i < this.particles.length; i++) {
      let p = this.particles[i];
      p.life--;

      // Respawn particle if it dies or runs off screen
      if (p.life <= 0 || p.x < -20 || p.x > this.width + 20 || p.y < -20 || p.y > this.height + 20) {
        this.particles[i] = this.createParticle(false);
        p = this.particles[i];
      }

      // 1. Calculate Vector Flow Physics based on current testing state
      let angle = 0;
      
      if (this.currentPhase === 'download') {
        // Stream horizontally from right to left
        angle = Math.PI; // 180deg
        // Add light waves
        angle += Math.sin(p.y * 0.015 + p.life * 0.02) * 0.25;
      } else if (this.currentPhase === 'upload') {
        // Stream vertically from bottom to top
        angle = -Math.PI / 2; // -90deg
        // Add light waves
        angle += Math.cos(p.x * 0.015 + p.life * 0.02) * 0.25;
      } else if (this.currentPhase === 'latency') {
        // Radial chaotic turbulence pulsing outwards
        let dx = p.x - this.width / 2;
        let dy = p.y - this.height / 2;
        angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.8;
      } else if (this.currentPhase === 'finished') {
        // Orbit elegantly in circular patterns around the center
        let dx = p.x - this.width / 2;
        let dy = p.y - this.height / 2;
        let dist = Math.sqrt(dx * dx + dy * dy);
        angle = Math.atan2(dy, dx) + Math.PI / 2; // Tangent angle
        
        // Add inward attraction to lock particles into a beautiful orbital band
        let targetOrbit = 280;
        if (dist > targetOrbit) angle += 0.15;
        else angle -= 0.15;
      } else {
        // Idle state: Slow, beautiful ambient drifting curves
        angle = (Math.sin(p.x * 0.003) + Math.cos(p.y * 0.003)) * Math.PI * 2;
      }

      // 2. Set velocity
      let targetVx = Math.cos(angle) * this.flowSpeed * p.speedMultiplier;
      let targetVy = Math.sin(angle) * this.flowSpeed * p.speedMultiplier;

      // Smooth inertia acceleration
      p.vx += (targetVx - p.vx) * 0.1;
      p.vy += (targetVy - p.vy) * 0.1;

      p.x += p.vx;
      p.y += p.vy;

      // 3. Interactive Mouse Repulsion physics
      if (this.mouse.active) {
        let dx = p.x - this.mouse.x;
        let dy = p.y - this.mouse.y;
        let dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < this.mouse.radius) {
          // Push particles away with exponential force
          let force = (this.mouse.radius - dist) / this.mouse.radius;
          let pushAngle = Math.atan2(dy, dx);
          p.x += Math.cos(pushAngle) * force * 4.5;
          p.y += Math.sin(pushAngle) * force * 4.5;
          p.alpha = Math.min(p.alpha + 0.05, 0.9); // Highlight particles
        }
      }

      // 4. Draw particle trail element
      let opacity = p.alpha;
      if (p.life < 50) opacity = p.alpha * (p.life / 50); // Fade out at end of life
      
      // Ping phase adds white flash glow
      if (this.currentPhase === 'latency') {
        opacity = Math.min(opacity * 2.2, 0.95);
      }

      this.ctx.beginPath();
      // Draw as fine trails
      this.ctx.strokeStyle = `rgba(255, 255, 255, ${opacity})`;
      this.ctx.lineWidth = p.size;
      this.ctx.moveTo(p.x, p.y);
      this.ctx.lineTo(p.x - p.vx * 1.5, p.y - p.vy * 1.5);
      this.ctx.stroke();
    }

    requestAnimationFrame(() => this.animate());
  }
}

// Instantiate live wallpaper globally
window.addEventListener('DOMContentLoaded', () => {
  window.flowField = new FlowFieldWallpaper('wallpaper-canvas');
});
