(() => {
  "use strict";

  const canvas = document.getElementById("lab-canvas");
  const ctx = canvas.getContext("2d");

  const timerEl = document.getElementById("phase-timer");
  const empStatusEl = document.getElementById("emp-status");
  const progressPercentEl = document.getElementById("progress-percent");
  const progressFillEl = document.getElementById("progress-fill");

  const badgeOuterEl = document.getElementById("badge-outer");
  const badgeMiddleEl = document.getElementById("badge-middle");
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

  const dialButtons = {
    outer: [document.getElementById("outer-ccw"), document.getElementById("outer-cw")],
    middle: [document.getElementById("middle-ccw"), document.getElementById("middle-cw")],
    inner: [document.getElementById("inner-ccw"), document.getElementById("inner-cw")]
  };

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
  const EMP_INTERVAL_MS = 8000;
  const EMP_LOCK_MS = 4000;

  const state = {
    targetOuter: 50,
    targetMiddle: 175,
    targetInner: 295,
    outerAngle: 215,
    middleAngle: 30,
    innerAngle: 125,
    outerLocked: false,
    middleLocked: false,
    innerLocked: false,
    completed: false,
    lastUsedRing: "outer",
    empLockedRing: null,
    empLockRemainingMs: 0,
    nextEmpInMs: EMP_INTERVAL_MS,
    startTime: performance.now(),
    lastFrame: performance.now(),
    elapsedMs: 0,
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
    const totalSec = ms / 1000;
    const mins = Math.floor(totalSec / 60);
    const secs = Math.floor(totalSec % 60);
    const tenths = Math.floor((ms % 1000) / 100);
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
  }

  function updateDialDisabledState() {
    ["outer", "middle", "inner"].forEach((ring) => {
      const disabled = state.empLockedRing === ring;
      dialButtons[ring].forEach((btn) => {
        btn.disabled = disabled;
        btn.style.opacity = disabled ? "0.35" : "1";
        btn.style.cursor = disabled ? "not-allowed" : "pointer";
      });
    });
  }

  function resetPhase() {
    state.outerAngle = 215;
    state.middleAngle = 30;
    state.innerAngle = 125;
    state.outerLocked = false;
    state.middleLocked = false;
    state.innerLocked = false;
    state.completed = false;
    state.lastUsedRing = "outer";
    state.empLockedRing = null;
    state.empLockRemainingMs = 0;
    state.nextEmpInMs = EMP_INTERVAL_MS;
    state.startTime = performance.now();
    state.lastFrame = performance.now();
    state.elapsedMs = 0;
    successModal.classList.add("hidden");
    nextPhaseNoteEl.classList.add("hidden");
    updateDialDisabledState();
    updateHUD();
    playTone(320, 0.09, "triangle", 0.07);
  }

  function rotateRing(ring, deltaDeg) {
    if (state.completed || state.empLockedRing === ring) {
      if (state.empLockedRing === ring) playTone(140, 0.08, "sawtooth", 0.06);
      return;
    }
    state.lastUsedRing = ring;
    if (ring === "outer") state.outerAngle = normalizeDeg(state.outerAngle + deltaDeg);
    else if (ring === "middle") state.middleAngle = normalizeDeg(state.middleAngle + deltaDeg);
    else state.innerAngle = normalizeDeg(state.innerAngle + deltaDeg);

    playTone(ring === "outer" ? 240 : ring === "middle" ? 280 : 330, 0.04, "sine", 0.05);
    checkAlignment();
    updateHUD();
  }

  function unlockPhase10() {
    try {
      const current = Number(localStorage.getItem("g1351_unlocked_phase") || "1");
      if (current < 10) {
        localStorage.setItem("g1351_unlocked_phase", "10");
      }
    } catch (_) {
      // Ignore storage errors
    }
  }

  function checkAlignment() {
    const wasOuter = state.outerLocked;
    const wasMiddle = state.middleLocked;
    const wasInner = state.innerLocked;

    state.outerLocked = angleDiff(state.outerAngle, state.targetOuter) <= ALIGN_TOLERANCE;
    state.middleLocked = angleDiff(state.middleAngle, state.targetMiddle) <= ALIGN_TOLERANCE;
    state.innerLocked = angleDiff(state.innerAngle, state.targetInner) <= ALIGN_TOLERANCE;

    if (!wasOuter && state.outerLocked) playTone(523.25, 0.14, "triangle", 0.1);
    if (!wasMiddle && state.middleLocked) playTone(659.25, 0.14, "triangle", 0.1);
    if (!wasInner && state.innerLocked) playTone(783.99, 0.14, "triangle", 0.1);

    if (state.outerLocked && state.middleLocked && state.innerLocked && !state.completed) {
      state.completed = true;
      state.empLockedRing = null;
      updateDialDisabledState();
      unlockPhase10();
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

    badgeOuterEl.textContent =
      state.empLockedRing === "outer" ? "OUTER: EMP LOCK" : state.outerLocked ? "OUTER: LOCKED ★" : "OUTER: SEEKING";
    badgeOuterEl.classList.toggle("locked", state.outerLocked && state.empLockedRing !== "outer");

    badgeMiddleEl.textContent =
      state.empLockedRing === "middle" ? "MID: EMP LOCK" : state.middleLocked ? "MID: LOCKED ★" : "MID: SEEKING";
    badgeMiddleEl.classList.toggle("locked", state.middleLocked && state.empLockedRing !== "middle");

    badgeInnerEl.textContent =
      state.empLockedRing === "inner" ? "INNER: EMP LOCK" : state.innerLocked ? "INNER: LOCKED ★" : "INNER: SEEKING";
    badgeInnerEl.classList.toggle("locked", state.innerLocked && state.empLockedRing !== "inner");

    if (state.empLockedRing) {
      const sec = (state.empLockRemainingMs / 1000).toFixed(1);
      empStatusEl.textContent = `⚡ ${state.empLockedRing.toUpperCase()} LOCKED (${sec}s)`;
      empStatusEl.style.color = "#ff5e7e";
    } else if (state.nextEmpInMs <= 2000) {
      const sec = (state.nextEmpInMs / 1000).toFixed(1);
      empStatusEl.textContent = `⚠ EMP IMMINENT (${sec}s)`;
      empStatusEl.style.color = "#ffd584";
    } else {
      const sec = (state.nextEmpInMs / 1000).toFixed(1);
      empStatusEl.textContent = `NEXT IN ${sec}s`;
      empStatusEl.style.color = "#4deeea";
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

    const tubePositions = [w * 0.12, w * 0.88];
    tubePositions.forEach((tx) => {
      const tw = 26;
      const th = Math.min(220, h * 0.36);
      const ty = h * 0.5 - th / 2;

      ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
      ctx.strokeStyle = state.empLockedRing ? "rgba(255, 94, 126, 0.45)" : "rgba(77, 238, 234, 0.18)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(tx - tw / 2, ty, tw, th, 13);
      ctx.fill();
      ctx.stroke();

      const glow = 0.55 + 0.25 * Math.sin(state.pulsePhase * 2);
      ctx.strokeStyle = state.empLockedRing ? `rgba(255, 94, 126, ${glow})` : `rgba(255, 157, 59, ${glow})`;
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

    drawStarTarget(cx, cy, starOrbitR, state.targetOuter, "#4deeea", "α 050°");
    drawStarTarget(cx, cy, starOrbitR * 0.78, state.targetMiddle, "#ff6bcb", "β 175°");
    drawStarTarget(cx, cy, starOrbitR * 0.54, state.targetInner, "#ffd584", "γ 295°");

    drawRing(cx, cy, outerR, state.outerAngle, state.outerLocked, state.empLockedRing === "outer");
    drawRing(cx, cy, middleR, state.middleAngle, state.middleLocked, state.empLockedRing === "middle");
    drawRing(cx, cy, innerR, state.innerAngle, state.innerLocked, state.empLockedRing === "inner");

    ctx.fillStyle = state.completed ? "#5ce6a0" : "#ff9d3b";
    ctx.shadowColor = state.completed ? "#5ce6a0" : "#ff9d3b";
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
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
    ctx.lineWidth = isLocked ? 5 : 3.5;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = isLocked || isEmpLocked ? 18 : 10;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);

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

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -radius - 10);
    ctx.lineTo(-7, -radius + 5);
    ctx.lineTo(7, -radius + 5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function loop(now) {
    const dtMs = Math.min(100, now - state.lastFrame);
    state.lastFrame = now;
    state.pulsePhase = now * 0.002;

    if (!state.completed) {
      state.elapsedMs = now - state.startTime;
      timerEl.textContent = formatTime(state.elapsedMs);

      if (state.empLockedRing) {
        state.empLockRemainingMs -= dtMs;
        if (state.empLockRemainingMs <= 0) {
          state.empLockedRing = null;
          state.empLockRemainingMs = 0;
          updateDialDisabledState();
        }
      } else {
        state.nextEmpInMs -= dtMs;
        if (state.nextEmpInMs <= 0) {
          state.empLockedRing = state.lastUsedRing;
          state.empLockRemainingMs = EMP_LOCK_MS;
          state.nextEmpInMs = EMP_INTERVAL_MS;
          if (state.draggingRing === state.empLockedRing) state.draggingRing = null;
          updateDialDisabledState();
          playTone(160, 0.25, "sawtooth", 0.09);
        }
      }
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
    const outerR = baseRadius * 0.86;
    const middleR = baseRadius * 0.62;
    const innerR = baseRadius * 0.38;

    let target = null;
    if (Math.abs(dist - outerR) < 24) target = "outer";
    else if (Math.abs(dist - middleR) < 24) target = "middle";
    else if (Math.abs(dist - innerR) < 24) target = "inner";
    if (!target || state.empLockedRing === target) return;

    state.draggingRing = target;
    state.lastUsedRing = target;
    state.ringStartAngle =
      target === "outer" ? state.outerAngle : target === "middle" ? state.middleAngle : state.innerAngle;
    state.dragStartAngle = angle;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!state.draggingRing || state.completed || state.empLockedRing === state.draggingRing) return;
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
