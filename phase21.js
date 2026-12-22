(() => {
  "use strict";

  const canvas = document.getElementById("lab-canvas");
  const ctx = canvas.getContext("2d");

  const timerEl = document.getElementById("phase-timer");
  const empStatusEl = document.getElementById("emp-status");
  const progressPercentEl = document.getElementById("progress-percent");
  const progressFillEl = document.getElementById("progress-fill");

  const badges = [
    document.getElementById("badge-r1"),
    document.getElementById("badge-r2"),
    document.getElementById("badge-r3"),
    document.getElementById("badge-r4")
  ];

  const successModal = document.getElementById("success-modal");
  const finalTimeEl = document.getElementById("final-time");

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

  const ALIGN_TOLERANCE = 3;
  const STEP_DEG = 4;
  const EMP_TRIGGER_MS = 12000;
  const EMP_LOCK_MS = 4000;
  const STAR_SPEEDS = [7, -9, 11, -13];

  const state = {
    targets: [20, 110, 200, 290],
    angles: [180, 20, 100, 220],
    locked: [false, false, false, false],
    completed: false,
    lastUsedIdx: 0,
    empFired: false,
    empLockedIdx: -1,
    empLockRemainingMs: 0,
    startTime: performance.now(),
    lastFrame: performance.now(),
    elapsedMs: 0,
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
    const totalSec = ms / 1000;
    const mins = Math.floor(totalSec / 60);
    const secs = Math.floor(totalSec % 60);
    const tenths = Math.floor((ms % 1000) / 100);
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
    state.targets = [20, 110, 200, 290];
    state.angles = [180, 20, 100, 220];
    state.locked = [false, false, false, false];
    state.completed = false;
    state.lastUsedIdx = 0;
    state.empFired = false;
    state.empLockedIdx = -1;
    state.empLockRemainingMs = 0;
    state.startTime = performance.now();
    state.lastFrame = performance.now();
    state.elapsedMs = 0;
    successModal.classList.add("hidden");
    updateDialDisabledState();
    updateHUD();
    playTone(320, 0.09, "triangle", 0.07);
  }

  function rotateRing(idx, deltaDeg) {
    if (state.completed || state.empLockedIdx === idx) {
      if (state.empLockedIdx === idx) playTone(140, 0.08, "sawtooth", 0.06);
      return;
    }

    state.lastUsedIdx = idx;
    state.angles[idx] = normalizeDeg(state.angles[idx] + deltaDeg);
    playTone(220 + idx * 40, 0.04, "sine", 0.05);

    checkAlignment();
    updateHUD();
  }

  function checkAlignment() {
    for (let i = 0; i < 4; i++) {
      state.locked[i] = angleDiff(state.angles[i], state.targets[i]) <= ALIGN_TOLERANCE;
    }

    if (state.locked.every(Boolean) && !state.completed) {
      state.completed = true;
      state.empLockedIdx = -1;
      updateDialDisabledState();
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
    let scoreSum = 0;
    for (let i = 0; i < 4; i++) {
      const err = angleDiff(state.angles[i], state.targets[i]);
      scoreSum += Math.max(0, 1 - err / 180);
      const isEmp = state.empLockedIdx === i;
      badges[i].textContent = isEmp ? `R${i + 1}:EMP` : state.locked[i] ? `R${i + 1}★` : `R${i + 1}`;
      badges[i].classList.toggle("locked", state.locked[i] && !isEmp);
    }

    const pct = state.completed ? 100 : Math.round((scoreSum / 4) * 100);
    progressPercentEl.textContent = `${pct}%`;
    progressFillEl.style.width = `${pct}%`;

    if (state.empLockedIdx >= 0) {
      empStatusEl.textContent = `⚡ R${state.empLockedIdx + 1} (${(state.empLockRemainingMs / 1000).toFixed(1)}s)`;
      empStatusEl.style.color = "#ff5e7e";
    } else if (state.empFired) {
      empStatusEl.textContent = "DISCHARGED";
      empStatusEl.style.color = "#5ce6a0";
    } else {
      const rem = Math.max(0, (EMP_TRIGGER_MS - state.elapsedMs) / 1000);
      empStatusEl.textContent = `IN ${rem.toFixed(1)}s`;
      empStatusEl.style.color = rem <= 2.5 ? "#ffd584" : "#4deeea";
    }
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
      drawStarTarget(cx, cy, starOrbitR * (1 - i * 0.14), state.targets[i], colors[i], `R${i + 1}`);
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

    if (!state.completed) {
      state.elapsedMs = now - state.startTime;
      timerEl.textContent = formatTime(state.elapsedMs);

      for (let i = 0; i < 4; i++) {
        state.targets[i] = normalizeDeg(state.targets[i] + STAR_SPEEDS[i] * dtSec);
      }

      if (!state.empFired && state.elapsedMs >= EMP_TRIGGER_MS) {
        state.empFired = true;
        state.empLockedIdx = state.lastUsedIdx;
        state.empLockRemainingMs = EMP_LOCK_MS;
        updateDialDisabledState();
        playTone(160, 0.25, "sawtooth", 0.09);
      } else if (state.empLockedIdx >= 0) {
        state.empLockRemainingMs -= dtMs;
        if (state.empLockRemainingMs <= 0) {
          state.empLockedIdx = -1;
          state.empLockRemainingMs = 0;
          updateDialDisabledState();
        }
      }

      checkAlignment();
      updateHUD();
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
