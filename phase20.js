(() => {
  "use strict";

  const canvas = document.getElementById("lab-canvas");
  const ctx = canvas.getContext("2d");

  const timerEl = document.getElementById("phase-timer");
  const empStatusEl = document.getElementById("emp-status");
  const heatStatusEl = document.getElementById("heat-status");
  const progressPercentEl = document.getElementById("progress-percent");
  const progressFillEl = document.getElementById("progress-fill");

  const badges = [
    document.getElementById("badge-r1"),
    document.getElementById("badge-r2"),
    document.getElementById("badge-r3"),
    document.getElementById("badge-r4")
  ];

  const tels = [
    document.getElementById("tel-r1"),
    document.getElementById("tel-r2"),
    document.getElementById("tel-r3"),
    document.getElementById("tel-r4")
  ];

  const successModal = document.getElementById("success-modal");
  const modalIconEl = document.getElementById("modal-icon");
  const successTitleEl = document.getElementById("success-title");
  const modalSubtitleEl = document.getElementById("modal-subtitle");
  const finalTimeEl = document.getElementById("final-time");
  const unlockStatusEl = document.getElementById("unlock-status");

  const btnSound = document.getElementById("btn-sound");
  const btnRestartHud = document.getElementById("btn-restart-hud");
  const btnRestartModal = document.getElementById("btn-restart-modal");
  const btnToggleHelp = document.getElementById("btn-toggle-help");
  const instructionsBody = document.getElementById("instructions-body");

  const dialButtons = [
    [document.getElementById("r1-ccw"), document.getElementById("r1-cw")],
    [document.getElementById("r2-ccw"), document.getElementById("r2-cw")],
    [document.getElementById("r3-ccw"), document.getElementById("r3-cw")],
    [document.getElementById("r4-ccw"), document.getElementById("r4-cw")]
  ];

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

  const ALIGN_TOLERANCE = 5;
  const STEP_DEG = 5;
  const COUNTDOWN_MS = 90000;
  const EMP_INTERVAL_MS = 5500;
  const EMP_LOCK_MS = 2800;
  const HEAT_PER_MOVE = 9;
  const COOL_RATE_PER_SEC = 12;

  const TARGETS = [25, 115, 205, 295];

  const state = {
    angles: [190, 30, 100, 220],
    locked: [false, false, false, false],
    heat: 20,
    completed: false,
    failed: false,
    victoryAnimProgress: 0,
    lastUsedIdx: 0,
    empLockedIdx: -1,
    empLockRemainingMs: 0,
    nextEmpInMs: EMP_INTERVAL_MS,
    remainingMs: COUNTDOWN_MS,
    lastFrame: performance.now(),
    pulsePhase: 0,
    motes: [],
    burstParticles: []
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

  function spawnVictoryBurst() {
    state.burstParticles = [];
    const colors = ["#4deeea", "#ffd584", "#ff9d3b", "#5ce6a0", "#ff6bcb"];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2 + Math.random() * 0.2;
      const speed = 1.5 + Math.random() * 4.5;
      state.burstParticles.push({
        x: 0,
        y: 0,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        r: 2 + Math.random() * 3.5,
        color: colors[i % colors.length],
        life: 1
      });
    }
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

  function updateDialDisabledState() {
    dialButtons.forEach((pair, idx) => {
      const disabled = state.empLockedIdx === idx;
      pair.forEach((btn) => {
        btn.disabled = disabled;
        btn.style.opacity = disabled ? "0.35" : "1";
        btn.style.cursor = disabled ? "not-allowed" : "pointer";
      });
    });
  }

  function resetPhase() {
    state.angles = [190, 30, 100, 220];
    state.locked = [false, false, false, false];
    state.heat = 20;
    state.completed = false;
    state.failed = false;
    state.victoryAnimProgress = 0;
    state.burstParticles = [];
    state.lastUsedIdx = 0;
    state.empLockedIdx = -1;
    state.empLockRemainingMs = 0;
    state.nextEmpInMs = EMP_INTERVAL_MS;
    state.remainingMs = COUNTDOWN_MS;
    state.lastFrame = performance.now();
    successModal.classList.add("hidden");
    updateDialDisabledState();
    updateHUD();
    playTone(320, 0.09, "triangle", 0.07);
  }

  function rotateRing(idx, deltaDeg) {
    if (state.completed || state.failed || state.empLockedIdx === idx) {
      if (state.empLockedIdx === idx) playTone(140, 0.08, "sawtooth", 0.06);
      return;
    }

    state.lastUsedIdx = idx;
    state.angles[idx] = normalizeDeg(state.angles[idx] + deltaDeg);

    if (idx === 0) state.angles[1] = normalizeDeg(state.angles[1] + deltaDeg * 0.5);
    else if (idx === 1) state.angles[2] = normalizeDeg(state.angles[2] - deltaDeg * 0.5);
    else if (idx === 2) state.angles[3] = normalizeDeg(state.angles[3] + deltaDeg * 0.5);

    state.heat = Math.min(100, state.heat + HEAT_PER_MOVE);
    playTone(220 + idx * 40, 0.04, "sine", 0.05);

    if (state.heat >= 100) {
      triggerFailure("ANODE OVERHEATED", "Glass anodes shattered at 100% temperature.", "🔥");
      return;
    }

    checkAlignment();
    updateHUD();
  }

  function triggerFailure(title, subtitle, icon) {
    state.failed = true;
    state.empLockedIdx = -1;
    updateDialDisabledState();
    modalIconEl.textContent = icon;
    successTitleEl.textContent = title;
    modalSubtitleEl.textContent = subtitle;
    finalTimeEl.textContent = formatTime(state.remainingMs);
    unlockStatusEl.textContent = "FAILED";
    successModal.classList.remove("hidden");
    playTone(150, 0.4, "sawtooth", 0.1);
  }

  function checkAlignment() {
    for (let i = 0; i < 4; i++) {
      state.locked[i] = angleDiff(state.angles[i], TARGETS[i]) <= ALIGN_TOLERANCE;
    }

    if (state.locked.every(Boolean) && !state.completed) {
      state.completed = true;
      state.empLockedIdx = -1;
      updateDialDisabledState();
      spawnVictoryBurst();

      modalIconEl.textContent = "🌅 ★ ★ ★ ★";
      successTitleEl.textContent = "DAWN ACHIEVED — GAME COMPLETE!";
      modalSubtitleEl.textContent = "All 20 Phases & 5 Levels of G1351: Filament Astrolabe Mastered!";
      finalTimeEl.textContent = formatTime(state.remainingMs);
      unlockStatusEl.textContent = "100% COMPLETE";

      playTone(523.25, 0.18, "sine", 0.12);
      setTimeout(() => playTone(659.25, 0.18, "sine", 0.12), 140);
      setTimeout(() => playTone(783.99, 0.22, "sine", 0.12), 280);
      setTimeout(() => playTone(1046.5, 0.45, "triangle", 0.14), 440);

      setTimeout(() => {
        successModal.classList.remove("hidden");
      }, 1100);
    }
  }

  function updateHUD() {
    let scoreSum = 0;
    for (let i = 0; i < 4; i++) {
      const err = angleDiff(state.angles[i], TARGETS[i]);
      scoreSum += Math.max(0, 1 - err / 180);
      const isEmp = state.empLockedIdx === i;
      badges[i].textContent = isEmp ? `R${i + 1}:EMP` : state.locked[i] ? `R${i + 1}★` : `R${i + 1}`;
      badges[i].classList.toggle("locked", state.locked[i] && !isEmp);
      tels[i].textContent = `${String(Math.round(state.angles[i])).padStart(3, "0")}°`;
    }

    const pct = state.completed ? 100 : Math.round((scoreSum / 4) * 100);
    progressPercentEl.textContent = `${pct}%`;
    progressFillEl.style.width = `${pct}%`;

    if (state.empLockedIdx >= 0) {
      empStatusEl.textContent = `⚡ R${state.empLockedIdx + 1} (${(state.empLockRemainingMs / 1000).toFixed(1)}s)`;
      empStatusEl.style.color = "#ff5e7e";
    } else {
      empStatusEl.textContent = `${(state.nextEmpInMs / 1000).toFixed(1)}s`;
      empStatusEl.style.color = state.nextEmpInMs <= 1800 ? "#ffd584" : "#4deeea";
    }

    const h = Math.round(state.heat);
    heatStatusEl.textContent = `${h}%`;
    heatStatusEl.style.color = h >= 75 ? "#ff5e7e" : h >= 45 ? "#ffd584" : "#4deeea";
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
    // Dramatic Dawn Sky Glow when completed
    if (state.completed && state.victoryAnimProgress > 0) {
      const dawnGrad = ctx.createRadialGradient(w / 2, h * 0.45, 20, w / 2, h * 0.45, Math.max(w, h) * 0.7);
      dawnGrad.addColorStop(0, `rgba(255, 213, 132, ${0.35 * state.victoryAnimProgress})`);
      dawnGrad.addColorStop(0.5, `rgba(255, 157, 59, ${0.18 * state.victoryAnimProgress})`);
      dawnGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = dawnGrad;
      ctx.fillRect(0, 0, w, h);
    }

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
    const heatRatio = state.heat / 100;
    const anodeColor =
      heatRatio >= 0.75
        ? `rgba(255, 75, 92, ${0.5 + 0.4 * Math.sin(state.pulsePhase * 6)})`
        : heatRatio >= 0.45
        ? "rgba(255, 180, 70, 0.75)"
        : "rgba(77, 238, 234, 0.65)";

    tubePositions.forEach((tx) => {
      const tw = 28;
      const th = Math.min(220, h * 0.36);
      const ty = h * 0.5 - th / 2;

      ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
      ctx.strokeStyle = anodeColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(tx - tw / 2, ty, tw, th, 14);
      ctx.fill();
      ctx.stroke();

      const fillH = (th - 16) * heatRatio;
      ctx.fillStyle = anodeColor;
      ctx.beginPath();
      ctx.roundRect(tx - tw / 2 + 5, ty + th - 8 - fillH, tw - 10, fillH, 8);
      ctx.fill();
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
      const r = i % 2 === 0 ? 10 : 4;
      const a = (i * Math.PI) / 4;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = color;
    ctx.font = "600 11px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText(label, sx, sy - 16);
  }

  function drawAstrolabe(cx, cy, baseRadius) {
    const radii = [baseRadius * 0.9, baseRadius * 0.7, baseRadius * 0.5, baseRadius * 0.3];
    const starOrbitR = baseRadius * 1.04;
    const colors = ["#4deeea", "#ff6bcb", "#ffd584", "#a78bfa"];

    for (let i = 0; i < 4; i++) {
      drawStarTarget(cx, cy, starOrbitR * (1 - i * 0.14), TARGETS[i], colors[i], `R${i + 1} ${TARGETS[i]}°`);
    }

    for (let i = 0; i < 4; i++) {
      drawRing(cx, cy, radii[i], state.angles[i], state.locked[i], state.empLockedIdx === i);
    }

    ctx.fillStyle = state.completed ? "#5ce6a0" : "#ff9d3b";
    ctx.shadowColor = state.completed ? "#5ce6a0" : "#ff9d3b";
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Victory burst particles
    if (state.burstParticles.length > 0) {
      ctx.save();
      ctx.translate(cx, cy);
      state.burstParticles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.life = Math.max(0, p.life - 0.012);
        if (p.life > 0) {
          ctx.globalAlpha = p.life;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      ctx.restore();
    }
  }

  function drawRing(cx, cy, radius, angleDeg, isLocked, isEmpLocked) {
    const color = isEmpLocked ? "#ff5e7e" : isLocked ? "#5ce6a0" : "#ff9d3b";
    const glowColor = isEmpLocked
      ? "rgba(255, 94, 126, 0.8)"
      : isLocked
      ? "rgba(92, 230, 160, 0.7)"
      : "rgba(255, 157, 59, 0.55)";

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(degToRad(angleDeg) + Math.PI / 2);

    if (isEmpLocked) ctx.setLineDash([8, 6]);
    ctx.strokeStyle = color;
    ctx.lineWidth = isLocked ? 4.5 : 3;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = isLocked || isEmpLocked ? 16 : 8;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -radius - 9);
    ctx.lineTo(-6, -radius + 4);
    ctx.lineTo(6, -radius + 4);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function loop(now) {
    const dtMs = Math.min(100, now - state.lastFrame);
    const dtSec = dtMs / 1000;
    state.lastFrame = now;
    state.pulsePhase = now * 0.002;

    if (state.completed) {
      state.victoryAnimProgress = Math.min(1, state.victoryAnimProgress + dtSec * 0.9);
    } else if (!state.failed) {
      state.remainingMs -= dtMs;
      timerEl.textContent = formatTime(state.remainingMs);

      if (state.remainingMs <= 0) {
        state.remainingMs = 0;
        timerEl.textContent = "00:00.0";
        triggerFailure("DAWN BROKE TOO SOON", "Countdown expired before final triangulation.", "⚠");
      } else {
        state.heat = Math.max(15, state.heat - COOL_RATE_PER_SEC * dtSec);

        if (state.empLockedIdx >= 0) {
          state.empLockRemainingMs -= dtMs;
          if (state.empLockRemainingMs <= 0) {
            state.empLockedIdx = -1;
            state.empLockRemainingMs = 0;
            updateDialDisabledState();
          }
        } else {
          state.nextEmpInMs -= dtMs;
          if (state.nextEmpInMs <= 0) {
            state.empLockedIdx = state.lastUsedIdx;
            state.empLockRemainingMs = EMP_LOCK_MS;
            state.nextEmpInMs = EMP_INTERVAL_MS;
            updateDialDisabledState();
            playTone(160, 0.25, "sawtooth", 0.09);
          }
        }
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

  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    if (key === "a" || e.key === "ArrowLeft") rotateRing(0, -STEP_DEG);
    else if (key === "d" || e.key === "ArrowRight") rotateRing(0, STEP_DEG);
    else if (key === "w" || e.key === "ArrowUp") rotateRing(1, -STEP_DEG);
    else if (key === "s" || e.key === "ArrowDown") rotateRing(1, STEP_DEG);
    else if (key === "q") rotateRing(2, -STEP_DEG);
    else if (key === "e") rotateRing(2, STEP_DEG);
    else if (key === "z") rotateRing(3, -STEP_DEG);
    else if (key === "c") rotateRing(3, STEP_DEG);
    else if (key === "r") resetPhase();
  });

  document.getElementById("r1-ccw").addEventListener("click", () => rotateRing(0, -STEP_DEG));
  document.getElementById("r1-cw").addEventListener("click", () => rotateRing(0, STEP_DEG));
  document.getElementById("r2-ccw").addEventListener("click", () => rotateRing(1, -STEP_DEG));
  document.getElementById("r2-cw").addEventListener("click", () => rotateRing(1, STEP_DEG));
  document.getElementById("r3-ccw").addEventListener("click", () => rotateRing(2, -STEP_DEG));
  document.getElementById("r3-cw").addEventListener("click", () => rotateRing(2, STEP_DEG));
  document.getElementById("r4-ccw").addEventListener("click", () => rotateRing(3, -STEP_DEG));
  document.getElementById("r4-cw").addEventListener("click", () => rotateRing(3, STEP_DEG));

  btnRestartHud.addEventListener("click", resetPhase);
  btnRestartModal.addEventListener("click", resetPhase);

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
