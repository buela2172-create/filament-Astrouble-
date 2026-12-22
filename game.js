(() => {
  "use strict";

  // Canvas & DOM references
  const canvas = document.getElementById("lab-canvas");
  const ctx = canvas.getContext("2d");

  const timerEl = document.getElementById("phase-timer");
  const progressPercentEl = document.getElementById("progress-percent");
  const progressFillEl = document.getElementById("progress-fill");
  const badgeOuterEl = document.getElementById("badge-outer");
  const badgeInnerEl = document.getElementById("badge-inner");

  const successModal = document.getElementById("success-modal");
  const finalTimeEl = document.getElementById("final-time");
  const nextPhaseNoteEl = document.getElementById("next-phase-note");

  const btnSound = document.getElementById("btn-sound");
  const btnRestartHud = document.getElementById("btn-restart-hud");
  const btnRestartModal = document.getElementById("btn-restart-modal");
  const btnNextPhase = document.getElementById("btn-next-phase");
  const btnToggleHelp = document.getElementById("btn-toggle-help");
  const instructionsBody = document.getElementById("instructions-body");

  // Audio synthesis (Web Audio API) for tactile vacuum-tube clicks & lock chimes
  let audioCtx = null;
  let soundEnabled = true;

  function playTone(freq, duration = 0.08, type = "sine", gainVal = 0.08) {
    if (!soundEnabled) return;
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_) {
      // Ignore audio errors if blocked by browser policy
    }
  }

  // Game State for Phase 1: "First Light"
  const ALIGN_TOLERANCE = 6; // degrees (+/-)
  const STEP_DEG = 5;

  const state = {
    targetAngle: 45,       // Target star bearing in degrees (0 = top, clockwise)
    outerAngle: 200,       // Starting angle for outer ring
    innerAngle: 310,       // Starting angle for inner ring
    outerLocked: false,
    innerLocked: false,
    completed: false,
    startTime: performance.now(),
    elapsedMs: 0,
    draggingRing: null,    // "outer" | "inner" | null
    dragStartAngle: 0,
    ringStartAngle: 0,
    pulsePhase: 0,
    motes: []
  };

  // Initialize floating cathode dust motes
  for (let i = 0; i < 36; i++) {
    state.motes.push({
      x: Math.random(),
      y: Math.random(),
      r: 0.8 + Math.random() * 1.8,
      speedY: 0.00015 + Math.random() * 0.00025,
      alpha: 0.15 + Math.random() * 0.45
    });
  }

  function normalizeDeg(deg) {
    return ((deg % 360) + 360) % 360;
  }

  function angleDiff(a, b) {
    let d = Math.abs(normalizeDeg(a) - normalizeDeg(b));
    return d > 180 ? 360 - d : d;
  }

  function formatTime(ms) {
    const totalSec = ms / 1000;
    const mins = Math.floor(totalSec / 60);
    const secs = Math.floor(totalSec % 60);
    const tenths = Math.floor((ms % 1000) / 100);
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
  }

  function resetPhase() {
    // Randomize target star slightly or keep beginner-friendly fixed/varied bearing
    state.targetAngle = 45;
    state.outerAngle = 215;
    state.innerAngle = 305;
    state.outerLocked = false;
    state.innerLocked = false;
    state.completed = false;
    state.startTime = performance.now();
    state.elapsedMs = 0;
    successModal.classList.add("hidden");
    nextPhaseNoteEl.classList.add("hidden");
    updateHUD();
    playTone(320, 0.09, "triangle", 0.07);
  }

  function rotateRing(ring, deltaDeg) {
    if (state.completed) return;
    if (ring === "outer") {
      state.outerAngle = normalizeDeg(state.outerAngle + deltaDeg);
    } else {
      state.innerAngle = normalizeDeg(state.innerAngle + deltaDeg);
    }
    playTone(ring === "outer" ? 240 : 300, 0.04, "sine", 0.05);
    checkAlignment();
    updateHUD();
  }

  function checkAlignment() {
    const wasOuterLocked = state.outerLocked;
    const wasInnerLocked = state.innerLocked;

    state.outerLocked = angleDiff(state.outerAngle, state.targetAngle) <= ALIGN_TOLERANCE;
    state.innerLocked = angleDiff(state.innerAngle, state.targetAngle) <= ALIGN_TOLERANCE;

    if (!wasOuterLocked && state.outerLocked) {
      playTone(587.33, 0.16, "triangle", 0.1);
    }
    if (!wasInnerLocked && state.innerLocked) {
      playTone(659.25, 0.16, "triangle", 0.1);
    }

    if (state.outerLocked && state.innerLocked && !state.completed) {
      state.completed = true;
      finalTimeEl.textContent = formatTime(state.elapsedMs);
      setTimeout(() => {
        successModal.classList.remove("hidden");
        playTone(523.25, 0.15, "sine", 0.1);
        setTimeout(() => playTone(659.25, 0.15, "sine", 0.1), 110);
        setTimeout(() => playTone(783.99, 0.3, "sine", 0.12), 220);
      }, 320);
    }
  }

  function updateHUD() {
    const outerErr = angleDiff(state.outerAngle, state.targetAngle);
    const innerErr = angleDiff(state.innerAngle, state.targetAngle);

    const outerScore = Math.max(0, 1 - outerErr / 180);
    const innerScore = Math.max(0, 1 - innerErr / 180);
    const pct = state.completed ? 100 : Math.round(((outerScore + innerScore) / 2) * 100);

    progressPercentEl.textContent = `${pct}%`;
    progressFillEl.style.width = `${pct}%`;

    badgeOuterEl.textContent = state.outerLocked ? "OUTER: LOCKED ★" : "OUTER: SEEKING";
    badgeOuterEl.classList.toggle("locked", state.outerLocked);

    badgeInnerEl.textContent = state.innerLocked ? "INNER: LOCKED ★" : "INNER: SEEKING";
    badgeInnerEl.classList.toggle("locked", state.innerLocked);
  }

  // Canvas Sizing
  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  // Drawing Helpers
  function degToRad(deg) {
    return ((deg - 90) * Math.PI) / 180;
  }

  function drawVacuumLabBackground(w, h) {
    // Subtle laboratory grid
    ctx.strokeStyle = "rgba(77, 238, 234, 0.04)";
    ctx.lineWidth = 1;
    const gridSize = 48;
    for (let x = 0; x < w; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Decorative Vacuum Tubes on left & right edges
    const tubePositions = [w * 0.12, w * 0.88];
    tubePositions.forEach((tx) => {
      const tw = 26;
      const th = Math.min(220, h * 0.36);
      const ty = h * 0.5 - th / 2;

      // Glass cylinder
      ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
      ctx.strokeStyle = "rgba(77, 238, 234, 0.18)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(tx - tw / 2, ty, tw, th, 13);
      ctx.fill();
      ctx.stroke();

      // Glowing tungsten filament inside tube
      const glow = 0.55 + 0.25 * Math.sin(state.pulsePhase * 2);
      ctx.strokeStyle = `rgba(255, 157, 59, ${glow})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(tx, ty + 24);
      ctx.lineTo(tx, ty + th - 24);
      ctx.stroke();
    });

    // Floating cathode motes
    state.motes.forEach((m) => {
      m.y -= m.speedY;
      if (m.y < 0) m.y = 1;
      ctx.fillStyle = `rgba(255, 213, 132, ${m.alpha})`;
      ctx.beginPath();
      ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawAstrolabe(cx, cy, baseRadius) {
    const outerR = baseRadius * 0.82;
    const innerR = baseRadius * 0.55;
    const starOrbitR = baseRadius * 0.98;

    // Celestial dial halo
    const grad = ctx.createRadialGradient(cx, cy, innerR * 0.3, cx, cy, starOrbitR * 1.15);
    grad.addColorStop(0, "rgba(255, 157, 59, 0.12)");
    grad.addColorStop(0.65, "rgba(77, 238, 234, 0.04)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, starOrbitR * 1.15, 0, Math.PI * 2);
    ctx.fill();

    // Target Star Bearing Line
    const targetRad = degToRad(state.targetAngle);
    const starX = cx + Math.cos(targetRad) * starOrbitR;
    const starY = cy + Math.sin(targetRad) * starOrbitR;

    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = "rgba(77, 238, 234, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(starX, starY);
    ctx.stroke();
    ctx.restore();

    // Draw Target Star
    const starPulse = 1 + 0.15 * Math.sin(state.pulsePhase * 3);
    ctx.save();
    ctx.translate(starX, starY);
    ctx.scale(starPulse, starPulse);
    ctx.fillStyle = "#4deeea";
    ctx.shadowColor = "#4deeea";
    ctx.shadowBlur = 18;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? 11 : 4.5;
      const a = (i * Math.PI) / 4;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Label for Target Star
    ctx.fillStyle = "#4deeea";
    ctx.font = "600 12px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("TARGET STAR", starX, starY - 18);

    // Draw Outer & Inner Altitude Rings
    drawRing(cx, cy, outerR, state.outerAngle, state.outerLocked, "OUTER");
    drawRing(cx, cy, innerR, state.innerAngle, state.innerLocked, "INNER");

    // Center Tungsten Core
    ctx.fillStyle = state.completed ? "#5ce6a0" : "#ff9d3b";
    ctx.shadowColor = state.completed ? "#5ce6a0" : "#ff9d3b";
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  function drawRing(cx, cy, radius, angleDeg, isLocked, label) {
    const color = isLocked ? "#5ce6a0" : "#ff9d3b";
    const glowColor = isLocked ? "rgba(92, 230, 160, 0.7)" : "rgba(255, 157, 59, 0.55)";

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(degToRad(angleDeg) + Math.PI / 2);

    // Main tungsten ring body
    ctx.strokeStyle = color;
    ctx.lineWidth = isLocked ? 5 : 3.5;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = isLocked ? 18 : 10;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Degree tick marks
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI * 2) / 24;
      const innerTick = radius - (i % 6 === 0 ? 10 : 5);
      ctx.strokeStyle = "rgba(255, 213, 132, 0.45)";
      ctx.lineWidth = i % 6 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * innerTick, Math.sin(a) * innerTick);
      ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
      ctx.stroke();
    }

    // Alignment Sight / Notch at top (0 deg in local space)
    ctx.fillStyle = isLocked ? "#5ce6a0" : "#ffd584";
    ctx.beginPath();
    ctx.moveTo(0, -radius - 10);
    ctx.lineTo(-8, -radius + 5);
    ctx.lineTo(8, -radius + 5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  // Main Animation Loop
  function loop(now) {
    state.pulsePhase = now * 0.002;
    if (!state.completed) {
      state.elapsedMs = now - state.startTime;
      timerEl.textContent = formatTime(state.elapsedMs);
    }

    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;

    ctx.clearRect(0, 0, w, h);
    drawVacuumLabBackground(w, h);

    const cx = w / 2;
    const cy = h / 2 - 14;
    const baseRadius = Math.min(w, h) * 0.36;
    drawAstrolabe(cx, cy, baseRadius);

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // Mouse Dragging on Canvas
  function getPointerAngle(e) {
    const rect = canvas.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2 - 14;
    const x = e.clientX - rect.left - cx;
    const y = e.clientY - rect.top - cy;
    const dist = Math.hypot(x, y);
    const angle = normalizeDeg((Math.atan2(y, x) * 180) / Math.PI + 90);
    return { dist, angle, baseRadius: Math.min(rect.width, rect.height) * 0.36 };
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (state.completed) return;
    const { dist, angle, baseRadius } = getPointerAngle(e);
    const outerR = baseRadius * 0.82;
    const innerR = baseRadius * 0.55;

    if (Math.abs(dist - outerR) < 28) {
      state.draggingRing = "outer";
      state.ringStartAngle = state.outerAngle;
    } else if (Math.abs(dist - innerR) < 28) {
      state.draggingRing = "inner";
      state.ringStartAngle = state.innerAngle;
    } else {
      return;
    }
    state.dragStartAngle = angle;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!state.draggingRing || state.completed) return;
    const { angle } = getPointerAngle(e);
    const delta = angle - state.dragStartAngle;
    if (state.draggingRing === "outer") {
      state.outerAngle = normalizeDeg(state.ringStartAngle + delta);
    } else {
      state.innerAngle = normalizeDeg(state.ringStartAngle + delta);
    }
    checkAlignment();
    updateHUD();
  });

  canvas.addEventListener("pointerup", () => {
    state.draggingRing = null;
  });

  // Keyboard Controls
  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    if (key === "a" || e.key === "ArrowLeft") {
      rotateRing("outer", -STEP_DEG);
    } else if (key === "d" || e.key === "ArrowRight") {
      rotateRing("outer", STEP_DEG);
    } else if (key === "w" || e.key === "ArrowUp") {
      rotateRing("inner", -STEP_DEG);
    } else if (key === "s" || e.key === "ArrowDown") {
      rotateRing("inner", STEP_DEG);
    } else if (key === "r") {
      resetPhase();
    }
  });

  // UI Button Listeners
  document.getElementById("outer-ccw").addEventListener("click", () => rotateRing("outer", -STEP_DEG));
  document.getElementById("outer-cw").addEventListener("click", () => rotateRing("outer", STEP_DEG));
  document.getElementById("inner-ccw").addEventListener("click", () => rotateRing("inner", -STEP_DEG));
  document.getElementById("inner-cw").addEventListener("click", () => rotateRing("inner", STEP_DEG));

  btnRestartHud.addEventListener("click", resetPhase);
  btnRestartModal.addEventListener("click", resetPhase);

  btnNextPhase.addEventListener("click", () => {
    nextPhaseNoteEl.classList.remove("hidden");
  });

  btnSound.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    btnSound.textContent = soundEnabled ? "🔊" : "🔇";
  });

  btnToggleHelp.addEventListener("click", () => {
    const collapsed = instructionsBody.classList.toggle("collapsed");
    btnToggleHelp.textContent = collapsed ? "+" : "−";
  });

  // Initial HUD sync
  updateHUD();
})();
