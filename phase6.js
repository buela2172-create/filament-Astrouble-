(() => {
  "use strict";

  const canvas = document.getElementById("lab-canvas");
  const ctx = canvas.getContext("2d");

  const timerEl = document.getElementById("phase-timer");
  const progressPercentEl = document.getElementById("progress-percent");
  const progressFillEl = document.getElementById("progress-fill");

  const badgeOuterEl = document.getElementById("badge-outer");
  const badgeMiddleEl = document.getElementById("badge-middle");
  const badgeInnerEl = document.getElementById("badge-inner");

  const successModal = document.getElementById("success-modal");
  const modalIconEl = document.getElementById("modal-icon");
  const successTitleEl = document.getElementById("success-title");
  const modalSubtitleEl = document.getElementById("modal-subtitle");
  const finalTimeEl = document.getElementById("final-time");
  const unlockStatusEl = document.getElementById("unlock-status");
  const nextPhaseNoteEl = document.getElementById("next-phase-note");

  const btnSound = document.getElementById("btn-sound");
  const btnRestartHud = document.getElementById("btn-restart-hud");
  const btnRestartModal = document.getElementById("btn-restart-modal");
  const btnNextPhase = document.getElementById("btn-next-phase");
  const btnToggleHelp = document.getElementById("btn-toggle-help");
  const instructionsBody = document.getElementById("instructions-body");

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
      // Ignore audio errors
    }
  }

  const ALIGN_TOLERANCE = 8;
  const STEP_DEG = 6;
  const COUNTDOWN_MS = 60000;

  const state = {
    targetOuter: 45,
    targetMiddle: 165,
    targetInner: 285,
    speedOuter: 8,    // deg/sec
    speedMiddle: -11, // deg/sec
    speedInner: 14,   // deg/sec
    outerAngle: 180,
    middleAngle: 20,
    innerAngle: 110,
    outerLocked: false,
    middleLocked: false,
    innerLocked: false,
    completed: false,
    failed: false,
    lastFrame: performance.now(),
    remainingMs: COUNTDOWN_MS,
    draggingRing: null,
    dragStartAngle: 0,
    ringStartAngle: 0,
    pulsePhase: 0,
    motes: []
  };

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
    const d = Math.abs(normalizeDeg(a) - normalizeDeg(b));
    return d > 180 ? 360 - d : d;
  }

  function formatTime(ms) {
    const clamped = Math.max(0, ms);
    const totalSec = clamped / 1000;
    const mins = Math.floor(totalSec / 60);
    const secs = Math.floor(totalSec % 60);
    const tenths = Math.floor((clamped % 1000) / 100);
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
  }

  function resetPhase() {
    state.targetOuter = 45;
    state.targetMiddle = 165;
    state.targetInner = 285;
    state.outerAngle = 180;
    state.middleAngle = 20;
    state.innerAngle = 110;
    state.outerLocked = false;
    state.middleLocked = false;
    state.innerLocked = false;
    state.completed = false;
    state.failed = false;
    state.remainingMs = COUNTDOWN_MS;
    state.lastFrame = performance.now();
    successModal.classList.add("hidden");
    nextPhaseNoteEl.classList.add("hidden");
    btnNextPhase.style.display = "";
    updateHUD();
    playTone(320, 0.09, "triangle", 0.07);
  }

  function rotateRing(ring, deltaDeg) {
    if (state.completed || state.failed) return;
    if (ring === "outer") state.outerAngle = normalizeDeg(state.outerAngle + deltaDeg);
    else if (ring === "middle") state.middleAngle = normalizeDeg(state.middleAngle + deltaDeg);
    else state.innerAngle = normalizeDeg(state.innerAngle + deltaDeg);

    playTone(ring === "outer" ? 240 : ring === "middle" ? 280 : 330, 0.04, "sine", 0.05);
    checkAlignment();
    updateHUD();
  }

  function unlockPhase7() {
    try {
      const current = Number(localStorage.getItem("g1351_unlocked_phase") || "1");
      if (current < 7) {
        localStorage.setItem("g1351_unlocked_phase", "7");
      }
    } catch (_) {
      // Ignore storage errors
    }
  }

  function checkAlignment() {
    state.outerLocked = angleDiff(state.outerAngle, state.targetOuter) <= ALIGN_TOLERANCE;
    state.middleLocked = angleDiff(state.middleAngle, state.targetMiddle) <= ALIGN_TOLERANCE;
    state.innerLocked = angleDiff(state.innerAngle, state.targetInner) <= ALIGN_TOLERANCE;

    if (state.outerLocked && state.middleLocked && state.innerLocked && !state.completed && !state.failed) {
      state.completed = true;
      unlockPhase7();
      modalIconEl.textContent = "★ ★ ★";
      successTitleEl.textContent = "SIGNALS CAPTURED";
      modalSubtitleEl.textContent = "Phase 06: Rotating Signals — Phase 07 Unlocked!";
      finalTimeEl.textContent = formatTime(state.remainingMs);
      unlockStatusEl.textContent = "UNLOCKED";
      btnNextPhase.style.display = "";
      successModal.classList.remove("hidden");
      playTone(523.25, 0.15, "sine", 0.1);
      setTimeout(() => playTone(659.25, 0.15, "sine", 0.1), 110);
      setTimeout(() => playTone(783.99, 0.3, "sine", 0.12), 220);
    }
  }

  function triggerTimeout() {
    state.failed = true;
    modalIconEl.textContent = "⚠";
    successTitleEl.textContent = "SIGNAL LOST";
    modalSubtitleEl.textContent = "Countdown expired before all rotating signals were locked.";
    finalTimeEl.textContent = "00:00.0";
    unlockStatusEl.textContent = "LOCKED";
    btnNextPhase.style.display = "none";
    successModal.classList.remove("hidden");
    playTone(180, 0.35, "sawtooth", 0.08);
  }

  function updateHUD() {
    const outerErr = angleDiff(state.outerAngle, state.targetOuter);
    const middleErr = angleDiff(state.middleAngle, state.targetMiddle);
    const innerErr = angleDiff(state.innerAngle, state.targetInner);

    const score =
      (Math.max(0, 1 - outerErr / 180) +
        Math.max(0, 1 - middleErr / 180) +
        Math.max(0, 1 - innerErr / 180)) /
      3;
    const pct = state.completed ? 100 : Math.round(score * 100);

    progressPercentEl.textContent = `${pct}%`;
    progressFillEl.style.width = `${pct}%`;

    badgeOuterEl.textContent = state.outerLocked ? "OUTER: LOCKED ★" : "OUTER: TRACKING";
    badgeOuterEl.classList.toggle("locked", state.outerLocked);

    badgeMiddleEl.textContent = state.middleLocked ? "MID: LOCKED ★" : "MID: TRACKING";
    badgeMiddleEl.classList.toggle("locked", state.middleLocked);

    badgeInnerEl.textContent = state.innerLocked ? "INNER: LOCKED ★" : "INNER: TRACKING";
    badgeInnerEl.classList.toggle("locked", state.innerLocked);
  }

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  function degToRad(deg) {
    return ((deg - 90) * Math.PI) / 180;
  }

  function drawVacuumLabBackground(w, h) {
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

    const tubePositions = [w * 0.12, w * 0.88];
    tubePositions.forEach((tx) => {
      const tw = 26;
      const th = Math.min(220, h * 0.36);
      const ty = h * 0.5 - th / 2;

      ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
      ctx.strokeStyle = "rgba(77, 238, 234, 0.18)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(tx - tw / 2, ty, tw, th, 13);
      ctx.fill();
      ctx.stroke();

      const glow = 0.55 + 0.25 * Math.sin(state.pulsePhase * 2);
      ctx.strokeStyle = `rgba(255, 157, 59, ${glow})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(tx, ty + 24);
      ctx.lineTo(tx, ty + th - 24);
      ctx.stroke();
    });

    state.motes.forEach((m) => {
      m.y -= m.speedY;
      if (m.y < 0) m.y = 1;
      ctx.fillStyle = `rgba(255, 213, 132, ${m.alpha})`;
      ctx.beginPath();
      ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawStarTarget(cx, cy, orbitR, angleDeg, color, label) {
    const rad = degToRad(angleDeg);
    const sx = cx + Math.cos(rad) * orbitR;
    const sy = cy + Math.sin(rad) * orbitR;

    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(sx, sy);
    ctx.stroke();
    ctx.restore();

    const pulse = 1 + 0.15 * Math.sin(state.pulsePhase * 3);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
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

    ctx.fillStyle = color;
    ctx.font = "600 12px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText(label, sx, sy - 18);
  }

  function drawAstrolabe(cx, cy, baseRadius) {
    const outerR = baseRadius * 0.86;
    const middleR = baseRadius * 0.62;
    const innerR = baseRadius * 0.38;
    const starOrbitR = baseRadius * 1.02;

    const grad = ctx.createRadialGradient(cx, cy, innerR * 0.3, cx, cy, starOrbitR * 1.15);
    grad.addColorStop(0, "rgba(255, 157, 59, 0.12)");
    grad.addColorStop(0.65, "rgba(77, 238, 234, 0.04)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, starOrbitR * 1.15, 0, Math.PI * 2);
    ctx.fill();

    drawStarTarget(cx, cy, starOrbitR, state.targetOuter, "#4deeea", "α");
    drawStarTarget(cx, cy, starOrbitR * 0.78, state.targetMiddle, "#ff6bcb", "β");
    drawStarTarget(cx, cy, starOrbitR * 0.54, state.targetInner, "#ffd584", "γ");

    drawRing(cx, cy, outerR, state.outerAngle, state.outerLocked);
    drawRing(cx, cy, middleR, state.middleAngle, state.middleLocked);
    drawRing(cx, cy, innerR, state.innerAngle, state.innerLocked);

    ctx.fillStyle = state.completed ? "#5ce6a0" : "#ff9d3b";
    ctx.shadowColor = state.completed ? "#5ce6a0" : "#ff9d3b";
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  function drawRing(cx, cy, radius, angleDeg, isLocked) {
    const color = isLocked ? "#5ce6a0" : "#ff9d3b";
    const glowColor = isLocked ? "rgba(92, 230, 160, 0.7)" : "rgba(255, 157, 59, 0.55)";

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(degToRad(angleDeg) + Math.PI / 2);

    ctx.strokeStyle = color;
    ctx.lineWidth = isLocked ? 5 : 3.5;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = isLocked ? 18 : 10;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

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

    ctx.fillStyle = isLocked ? "#5ce6a0" : "#ffd584";
    ctx.beginPath();
    ctx.moveTo(0, -radius - 10);
    ctx.lineTo(-7, -radius + 5);
    ctx.lineTo(7, -radius + 5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function loop(now) {
    const dtSec = Math.min(0.1, (now - state.lastFrame) / 1000);
    state.lastFrame = now;
    state.pulsePhase = now * 0.002;

    if (!state.completed && !state.failed) {
      state.remainingMs -= dtSec * 1000;
      timerEl.textContent = formatTime(state.remainingMs);

      if (state.remainingMs <= 0) {
        state.remainingMs = 0;
        timerEl.textContent = "00:00.0";
        triggerTimeout();
      } else {
        // Move star indicators
        state.targetOuter = normalizeDeg(state.targetOuter + state.speedOuter * dtSec);
        state.targetMiddle = normalizeDeg(state.targetMiddle + state.speedMiddle * dtSec);
        state.targetInner = normalizeDeg(state.targetInner + state.speedInner * dtSec);
        checkAlignment();
        updateHUD();
      }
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
    if (state.completed || state.failed) return;
    const { dist, angle, baseRadius } = getPointerAngle(e);
    const outerR = baseRadius * 0.86;
    const middleR = baseRadius * 0.62;
    const innerR = baseRadius * 0.38;

    if (Math.abs(dist - outerR) < 24) {
      state.draggingRing = "outer";
      state.ringStartAngle = state.outerAngle;
    } else if (Math.abs(dist - middleR) < 24) {
      state.draggingRing = "middle";
      state.ringStartAngle = state.middleAngle;
    } else if (Math.abs(dist - innerR) < 24) {
      state.draggingRing = "inner";
      state.ringStartAngle = state.innerAngle;
    } else {
      return;
    }
    state.dragStartAngle = angle;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!state.draggingRing || state.completed || state.failed) return;
    const { angle } = getPointerAngle(e);
    const delta = angle - state.dragStartAngle;
    if (state.draggingRing === "outer") state.outerAngle = normalizeDeg(state.ringStartAngle + delta);
    else if (state.draggingRing === "middle") state.middleAngle = normalizeDeg(state.ringStartAngle + delta);
    else state.innerAngle = normalizeDeg(state.ringStartAngle + delta);

    checkAlignment();
    updateHUD();
  });

  canvas.addEventListener("pointerup", () => {
    state.draggingRing = null;
  });

  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    if (key === "a" || e.key === "ArrowLeft") rotateRing("outer", -STEP_DEG);
    else if (key === "d" || e.key === "ArrowRight") rotateRing("outer", STEP_DEG);
    else if (key === "w" || e.key === "ArrowUp") rotateRing("middle", -STEP_DEG);
    else if (key === "s" || e.key === "ArrowDown") rotateRing("middle", STEP_DEG);
    else if (key === "q") rotateRing("inner", -STEP_DEG);
    else if (key === "e") rotateRing("inner", STEP_DEG);
    else if (key === "r") resetPhase();
  });

  document.getElementById("outer-ccw").addEventListener("click", () => rotateRing("outer", -STEP_DEG));
  document.getElementById("outer-cw").addEventListener("click", () => rotateRing("outer", STEP_DEG));
  document.getElementById("middle-ccw").addEventListener("click", () => rotateRing("middle", -STEP_DEG));
  document.getElementById("middle-cw").addEventListener("click", () => rotateRing("middle", STEP_DEG));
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

  updateHUD();
})();
