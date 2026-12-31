/*
 * 2027 particle sky — aurora, a light tree, snowfall, meteors and fireworks.
 * Built for the 2027 countdown by Charles Fu.
 * Fireworks are inspired by GabeStah's CodePen (https://codepen.io/GabeStah/pen/BZxJmy)
 * and inter1oper's Happy-New-Year-Countdown (MIT License).
 */
(function () {
  "use strict";

  const TAU = Math.PI * 2;
  const LAYER_STORAGE_KEY = "charlesfu-2027-sky-v1";
  const LAYER_KEYS = ["aurora", "tree", "snow", "meteors", "fireworks"];
  const DEFAULT_LAYERS = {
    aurora: true,
    tree: true,
    snow: true,
    meteors: true,
    fireworks: true,
  };

  const FIREWORK_PALETTE = [
    [255, 213, 147], // champagne
    [255, 238, 211], // warm ivory
    [255, 174, 198], // rose
    [190, 160, 255], // violet
    [140, 190, 255], // sky
    [167, 235, 213], // mint
  ];

  const AURORA_RIBBONS = [
    { base: 0.2, amp: 0.042, height: 0.27, colors: [[96, 244, 197], [78, 142, 255]], alpha: 0.052, phase: 0.2, speed: 0.21 },
    { base: 0.27, amp: 0.048, height: 0.19, colors: [[80, 222, 198], [171, 122, 255]], alpha: 0.038, phase: 2.1, speed: 0.155 },
    { base: 0.1, amp: 0.034, height: 0.18, colors: [[112, 134, 255], [192, 127, 255]], alpha: 0.03, phase: 4.1, speed: 0.18 },
  ];

  const METEOR_COLORS = [
    [255, 241, 218],
    [255, 223, 197],
    [183, 211, 255],
    [208, 185, 255],
  ];

  const TREE_BODY_COLORS = [
    [108, 243, 192],
    [76, 213, 174],
    [149, 252, 213],
    [85, 191, 218],
  ];
  const TREE_LIGHT_COLORS = [
    [255, 213, 147],
    [255, 176, 202],
    [187, 164, 255],
    [255, 244, 219],
    [152, 242, 212],
  ];
  const TREE_STAR_COLOR = [255, 230, 173];
  const SNOW_COLOR = [236, 245, 255];

  const canvas = document.getElementById("fireworks-canvas");
  const context = canvas && canvas.getContext ? canvas.getContext("2d") : null;
  const launchButton = document.getElementById("launch-firework");
  const audio = document.getElementById("fireworks-audio");
  const soundButton = document.getElementById("sound-toggle");
  const soundLabel = document.getElementById("sound-label");
  const lab = document.getElementById("sky-lab");
  const labToggle = document.getElementById("sky-lab-toggle");
  const labPanel = document.getElementById("sky-lab-panel");
  const labClose = document.getElementById("sky-lab-close");
  const optionButtons = lab ? Array.from(lab.querySelectorAll("[data-layer]")) : [];

  const motionQuery = typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

  let motionReduced = Boolean(motionQuery && motionQuery.matches);
  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = 1;
  let environmentTime = 0;
  let treeSpin = 0.45;
  let lastFrame = 0;
  let nextFireworkIn = 0.25;
  let meteorTimer = 1.1;
  let heroInView = true;
  let soundOn = false;
  let soundRequestPending = false;
  let celebrating = document.documentElement.dataset.state === "celebration";

  let rockets = [];
  let particles = [];
  let flashes = [];
  let snowflakes = [];
  let meteors = [];
  let tree = null;

  const glowCache = new Map();
  const auroraSpriteCache = [];

  function random(min, max) {
    return Math.random() * (max - min) + min;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function rgba(color, alpha) {
    return "rgba(" + color[0] + ", " + color[1] + ", " + color[2] + ", " + alpha.toFixed(3) + ")";
  }

  function rgb(color) {
    return "rgb(" + color[0] + ", " + color[1] + ", " + color[2] + ")";
  }

  function copyLayers(source) {
    const result = {};
    LAYER_KEYS.forEach(function (key) {
      result[key] = Boolean(source[key]);
    });
    return result;
  }

  function loadLayers() {
    const result = copyLayers(DEFAULT_LAYERS);
    try {
      const raw = window.localStorage.getItem(LAYER_STORAGE_KEY);
      if (!raw) {
        return result;
      }
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        LAYER_KEYS.forEach(function (key) {
          if (typeof parsed[key] === "boolean") {
            result[key] = parsed[key];
          }
        });
      }
    } catch (error) {
      // Preferences are optional; private browsing may deny storage.
    }
    return result;
  }

  let layers = loadLayers();

  function saveLayers() {
    try {
      window.localStorage.setItem(LAYER_STORAGE_KEY, JSON.stringify(layers));
    } catch (error) {
      // Keep the in-memory state when storage is unavailable.
    }
  }

  function getGlowSprite(color) {
    const key = color.join(",");
    if (glowCache.has(key)) {
      return glowCache.get(key);
    }

    const sprite = document.createElement("canvas");
    sprite.width = 48;
    sprite.height = 48;
    const spriteContext = sprite.getContext("2d");
    const gradient = spriteContext.createRadialGradient(24, 24, 0, 24, 24, 24);
    gradient.addColorStop(0, rgba(color, 1));
    gradient.addColorStop(0.16, rgba(color, 0.9));
    gradient.addColorStop(0.42, rgba(color, 0.3));
    gradient.addColorStop(1, rgba(color, 0));
    spriteContext.fillStyle = gradient;
    spriteContext.fillRect(0, 0, 48, 48);
    glowCache.set(key, sprite);
    return sprite;
  }

  function drawGlow(ctx, color, x, y, radius, alpha) {
    const sprite = getGlowSprite(color);
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  }

  function getAuroraSprite(index) {
    if (auroraSpriteCache[index]) {
      return auroraSpriteCache[index];
    }

    const ribbon = AURORA_RIBBONS[index];
    const sprite = document.createElement("canvas");
    sprite.width = 192;
    sprite.height = 256;
    const spriteContext = sprite.getContext("2d");
    const vertical = spriteContext.createLinearGradient(0, 0, 0, 256);
    vertical.addColorStop(0, rgba(ribbon.colors[0], 0));
    vertical.addColorStop(0.15, rgba(ribbon.colors[0], 0.54));
    vertical.addColorStop(0.48, rgba(ribbon.colors[1], 0.42));
    vertical.addColorStop(0.82, rgba(ribbon.colors[1], 0.13));
    vertical.addColorStop(1, rgba(ribbon.colors[1], 0));
    spriteContext.fillStyle = vertical;
    spriteContext.fillRect(0, 0, 192, 256);

    spriteContext.globalCompositeOperation = "destination-in";
    const horizontal = spriteContext.createLinearGradient(0, 0, 192, 0);
    horizontal.addColorStop(0, "rgba(0, 0, 0, 0)");
    horizontal.addColorStop(0.25, "rgba(0, 0, 0, 0.82)");
    horizontal.addColorStop(0.5, "rgba(0, 0, 0, 1)");
    horizontal.addColorStop(0.75, "rgba(0, 0, 0, 0.8)");
    horizontal.addColorStop(1, "rgba(0, 0, 0, 0)");
    spriteContext.fillStyle = horizontal;
    spriteContext.fillRect(0, 0, 192, 256);

    auroraSpriteCache[index] = sprite;
    return sprite;
  }

  /* ---------- Fireworks ---------- */

  function pickFireworkColors() {
    const first = Math.floor(Math.random() * FIREWORK_PALETTE.length);
    let second = (first + 1 + Math.floor(Math.random() * (FIREWORK_PALETTE.length - 1))) % FIREWORK_PALETTE.length;
    if (Math.random() < 0.35) {
      second = (first + 1) % FIREWORK_PALETTE.length;
    }
    return [FIREWORK_PALETTE[first], FIREWORK_PALETTE[second]];
  }

  function Rocket(startX, startY, targetX, targetY, options) {
    const settings = options || {};
    this.startX = startX;
    this.startY = startY;
    this.targetX = targetX;
    this.targetY = targetY;
    this.delay = settings.delay || 0;
    this.age = 0;
    const travel = Math.hypot(targetX - startX, targetY - startY);
    this.duration = settings.duration || clamp(0.86 + travel / 1500, 0.92, 1.35);
    this.colors = settings.colors || pickFireworkColors();
    this.curve = typeof settings.curve === "number" ? settings.curve : random(-34, 34);
    this.power = settings.power || 1;
    this.x = startX;
    this.y = startY;
    this.trail = [];
  }

  Rocket.prototype.update = function (dt) {
    if (this.delay > 0) {
      this.delay -= dt;
      return true;
    }

    this.age += dt;
    const progress = Math.min(1, this.age / this.duration);
    const eased = 1 - Math.pow(1 - progress, 2.5);
    const arc = Math.sin(Math.PI * progress) * this.curve;

    this.x = this.startX + (this.targetX - this.startX) * eased + arc;
    this.y = this.startY + (this.targetY - this.startY) * eased;

    this.trail.unshift([this.x, this.y]);
    if (this.trail.length > 18) {
      this.trail.pop();
    }

    if (progress >= 1) {
      burstFirework(this.targetX, this.targetY, this.colors, this.power);
      return false;
    }

    return true;
  };

  Rocket.prototype.draw = function (ctx) {
    if (this.delay > 0 || this.trail.length < 2) {
      return;
    }

    const end = this.trail[this.trail.length - 1];
    const gradient = ctx.createLinearGradient(end[0], end[1], this.x, this.y);
    gradient.addColorStop(0, "rgba(255, 226, 177, 0)");
    gradient.addColorStop(0.65, "rgba(255, 226, 177, 0.36)");
    gradient.addColorStop(1, "rgba(255, 246, 227, 0.92)");
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(end[0], end[1]);
    ctx.lineTo(this.x, this.y);
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(this.x, this.y, 1.8, 0, TAU);
    ctx.fillStyle = "rgba(255, 248, 231, 0.95)";
    ctx.fill();
  };

  function burstFirework(x, y, colors, power) {
    const compact = width < 640;
    const baseCount = compact ? 40 : 60;
    const count = Math.round(baseCount * (celebrating ? 1.2 : 1) * (power || 1));
    const primary = colors[0];
    const secondary = colors[1];
    const maxSpeed = compact ? 150 : 202;

    for (let i = 0; i < count; i += 1) {
      const angle = random(0, TAU);
      const speed = random(0.18, 1) * maxSpeed * (0.86 + Math.random() * 0.25);
      const life = random(0.95, 1.9);
      const color = Math.random() < 0.27 ? secondary : primary;

      particles.push({
        x: x,
        y: y,
        previousX: x,
        previousY: y,
        velocityX: Math.cos(angle) * speed,
        velocityY: Math.sin(angle) * speed,
        life: life,
        maxLife: life,
        color: color,
        lineWidth: random(0.85, 1.85),
        gravity: random(34, 58),
        drag: random(0.972, 0.988),
        twinkle: Math.random() < 0.18,
        twinklePhase: random(0, TAU),
      });
    }

    flashes.push({
      x: x,
      y: y,
      life: 0.34,
      maxLife: 0.34,
      radius: random(72, 110),
      color: primary,
    });
  }

  function updateParticle(particle, dt) {
    const drag = Math.pow(particle.drag, dt * 60);
    particle.previousX = particle.x;
    particle.previousY = particle.y;
    particle.velocityX *= drag;
    particle.velocityY = particle.velocityY * drag + particle.gravity * dt;
    particle.x += particle.velocityX * dt;
    particle.y += particle.velocityY * dt;
    particle.life -= dt;
  }

  function drawParticle(ctx, particle) {
    const ratio = clamp(particle.life / particle.maxLife, 0, 1);
    let alpha = Math.pow(ratio, 1.35);

    if (particle.twinkle) {
      alpha *= 0.58 + 0.42 * Math.sin(particle.life * 29 + particle.twinklePhase);
    }

    alpha = clamp(alpha, 0, 1);
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(particle.previousX, particle.previousY);
    ctx.lineTo(particle.x, particle.y);
    ctx.strokeStyle = rgba(particle.color, alpha);
    ctx.lineWidth = particle.lineWidth * (0.65 + ratio * 0.35);
    ctx.stroke();
  }

  function drawFlash(ctx, flash) {
    const ratio = clamp(flash.life / flash.maxLife, 0, 1);
    const radius = flash.radius * (0.55 + (1 - ratio) * 0.65);
    const gradient = ctx.createRadialGradient(flash.x, flash.y, 0, flash.x, flash.y, radius);
    gradient.addColorStop(0, rgba(flash.color, ratio * 0.75));
    gradient.addColorStop(0.26, rgba(flash.color, ratio * 0.28));
    gradient.addColorStop(1, rgba(flash.color, 0));

    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(flash.x, flash.y, radius, 0, TAU);
    ctx.fillStyle = gradient;
    ctx.fill();
  }

  function launchAt(clientX, clientY, options) {
    if (!layers.fireworks) {
      return false;
    }

    const settings = options || {};
    const startX = typeof settings.startX === "number"
      ? settings.startX
      : clamp(width / 2 + random(-width * 0.16, width * 0.16), width * 0.12, width * 0.88);
    const targetX = clamp(clientX, width * 0.06, width * 0.94);
    const targetY = clamp(clientY, height * 0.08, height * 0.72);

    rockets.push(new Rocket(startX, height + 10, targetX, targetY, {
      delay: settings.delay || 0,
      colors: settings.colors || pickFireworkColors(),
      curve: settings.curve,
      power: settings.power || 1,
    }));
    return true;
  }

  function launchAuto(delay) {
    const compact = width < 640;
    const startX = random(width * (compact ? 0.3 : 0.15), width * (compact ? 0.7 : 0.85));
    const targetX = clamp(startX + random(-width * 0.22, width * 0.22), width * 0.08, width * 0.92);
    const targetY = celebrating
      ? random(height * 0.12, height * 0.54)
      : random(height * 0.15, height * 0.46);

    rockets.push(new Rocket(startX, height + 10, targetX, targetY, {
      delay: delay || 0,
      power: compact ? 0.92 : 1,
    }));
  }

  function launchShowcase(enableLayer) {
    if (enableLayer && !layers.fireworks) {
      setLayer("fireworks", true);
    }
    if (!layers.fireworks || !context) {
      return;
    }

    const compact = width < 640;
    const spots = celebrating
      ? [0.28, 0.72, 0.5]
      : [0.34, 0.66];

    spots.forEach(function (ratio, index) {
      launchAt(width * ratio + random(-width * 0.05, width * 0.05), height * (0.3 + (index % 2) * 0.09), {
        delay: index * 0.18,
        power: compact ? 0.95 : 1.08,
        curve: random(-40, 40),
      });
    });

    if (celebrating) {
      launchAt(width * 0.5, height * 0.24, { delay: 0.46, power: 1.1 });
    }
  }

  function updateFireworks(dt) {
    for (let i = rockets.length - 1; i >= 0; i -= 1) {
      const alive = rockets[i].update(dt);
      if (!alive) {
        rockets.splice(i, 1);
      }
    }

    for (let i = particles.length - 1; i >= 0; i -= 1) {
      updateParticle(particles[i], dt);
      if (particles[i].life <= 0 || particles[i].y > height + 40) {
        particles.splice(i, 1);
      }
    }

    for (let i = flashes.length - 1; i >= 0; i -= 1) {
      flashes[i].life -= dt;
      if (flashes[i].life <= 0) {
        flashes.splice(i, 1);
      }
    }

    if (layers.fireworks && !motionReduced) {
      nextFireworkIn -= dt;
      if (nextFireworkIn <= 0) {
        launchAuto(0);
        if (celebrating && Math.random() < 0.55) {
          launchAuto(0.2);
        }
        nextFireworkIn = celebrating ? random(0.5, 1.08) : random(1.0, 1.95);
      }
    } else if (layers.fireworks) {
      nextFireworkIn = Math.min(nextFireworkIn, 0.25);
    }
  }

  function drawFireworks(ctx) {
    for (let i = 0; i < rockets.length; i += 1) {
      rockets[i].draw(ctx);
    }
    for (let i = 0; i < flashes.length; i += 1) {
      drawFlash(ctx, flashes[i]);
    }
    for (let i = 0; i < particles.length; i += 1) {
      drawParticle(ctx, particles[i]);
    }
  }

  /* ---------- Aurora ---------- */

  function drawAurora(ctx, time) {
    if (!layers.aurora) {
      return;
    }

    const ribbonCount = width < 640 ? 2 : 3;
    const spacing = Math.max(24, width / 48);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (let r = 0; r < ribbonCount; r += 1) {
      const ribbon = AURORA_RIBBONS[r];
      const baseY = height * ribbon.base;
      const curtainSprite = getAuroraSprite(r);

      for (let x = -spacing; x <= width + spacing; x += spacing) {
        const u = x / width;
        const wave = Math.sin(u * 4.8 + time * ribbon.speed + ribbon.phase) * height * ribbon.amp
          + Math.sin(u * 9.3 - time * ribbon.speed * 0.62 + ribbon.phase * 1.8) * height * ribbon.amp * 0.4;
        const topY = baseY + wave;
        const curtain = height * ribbon.height * (
          0.68
          + 0.23 * Math.sin(u * 5.1 + time * ribbon.speed * 0.78 + ribbon.phase)
          + 0.18 * Math.sin(u * 12 - time * ribbon.speed * 0.48 + ribbon.phase * 1.3)
        );
        const ragged = 0.88 + 0.12 * Math.sin(u * 29 + time * 0.45 + ribbon.phase * 2);
        const ray = 0.64
          + 0.24 * Math.sin(u * 41 + time * 0.33 + ribbon.phase * 2.3)
          + 0.12 * Math.sin(u * 19 - time * 0.21 + ribbon.phase * 1.1);
        const sway = Math.sin(u * 7.5 + time * ribbon.speed * 0.6 + ribbon.phase) * spacing * 1.1;
        const drawWidth = spacing * 2.85;
        const drawHeight = Math.max(72, curtain * ragged * 1.56);
        ctx.globalAlpha = clamp(ribbon.alpha * 1.35 * ray, 0, 1);
        ctx.drawImage(curtainSprite, x - drawWidth / 2 + sway, topY, drawWidth, drawHeight);
      }
    }

    ctx.restore();
  }

  /* ---------- Snowfall ---------- */

  function resetSnowflake(flake, initial) {
    flake.x = random(-20, width + 20);
    flake.y = initial ? random(-16, height + 10) : random(-42, -10);
    flake.size = Math.pow(Math.random(), 2.1) * 2.6 + 0.8;
    flake.speed = 15 + flake.size * 10 + random(0, 15);
    flake.wind = random(-9, 4);
    flake.sway = random(7, 20);
    flake.swaySpeed = random(0.35, 1.0);
    flake.phase = random(0, TAU);
    flake.rotation = random(0, TAU);
    flake.spin = random(-0.45, 0.45);
    flake.alpha = random(0.34, 0.88);
    flake.twinkleSpeed = random(0.8, 2.0);
    flake.crystal = flake.size > 2.35 && Math.random() < 0.58;
  }

  function createSnow() {
    const count = width < 640 ? 38 : width < 1000 ? 52 : 72;
    snowflakes = [];
    for (let i = 0; i < count; i += 1) {
      const flake = {};
      resetSnowflake(flake, true);
      snowflakes.push(flake);
    }
  }

  function updateSnow(dt, time) {
    if (!layers.snow || motionReduced) {
      return;
    }

    for (let i = 0; i < snowflakes.length; i += 1) {
      const flake = snowflakes[i];
      flake.x += (flake.wind + Math.sin(time * flake.swaySpeed + flake.phase) * flake.sway) * dt;
      flake.y += flake.speed * dt;
      flake.rotation += flake.spin * dt;

      if (flake.y > height + 16) {
        resetSnowflake(flake, false);
      } else if (flake.x < -30) {
        flake.x = width + 20;
      } else if (flake.x > width + 30) {
        flake.x = -20;
      }
    }
  }

  function drawSnow(ctx, time) {
    if (!layers.snow) {
      return;
    }

    ctx.save();
    ctx.globalCompositeOperation = "source-over";

    for (let i = 0; i < snowflakes.length; i += 1) {
      const flake = snowflakes[i];
      const twinkle = motionReduced ? 0.85 : 0.7 + 0.3 * Math.sin(time * flake.twinkleSpeed + flake.phase);
      const alpha = clamp(flake.alpha * twinkle, 0, 1);
      const halo = flake.size * 6.4;
      drawGlow(ctx, SNOW_COLOR, flake.x, flake.y, halo / 2, alpha * 0.82);

      if (flake.crystal) {
        const length = flake.size * 2.25;
        ctx.globalAlpha = alpha * 0.62;
        ctx.strokeStyle = "rgba(242, 248, 255, 0.95)";
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        for (let arm = 0; arm < 3; arm += 1) {
          const angle = flake.rotation + arm * Math.PI / 3;
          const dx = Math.cos(angle) * length;
          const dy = Math.sin(angle) * length;
          ctx.moveTo(flake.x - dx, flake.y - dy);
          ctx.lineTo(flake.x + dx, flake.y + dy);
          for (let sign = -1; sign <= 1; sign += 2) {
            const branchX = Math.cos(angle) * length * 0.5 * sign;
            const branchY = Math.sin(angle) * length * 0.5 * sign;
            const branchAngle = angle + Math.PI / 3;
            const bx = Math.cos(branchAngle) * length * 0.4;
            const by = Math.sin(branchAngle) * length * 0.4;
            ctx.moveTo(flake.x + branchX, flake.y + branchY);
            ctx.lineTo(flake.x + branchX + bx, flake.y + branchY + by);
          }
        }
        ctx.stroke();
      } else {
        ctx.globalAlpha = alpha * 0.65;
        ctx.fillStyle = "rgba(244, 249, 255, 0.96)";
        ctx.beginPath();
        ctx.arc(flake.x, flake.y, Math.max(0.45, flake.size * 0.27), 0, TAU);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  /* ---------- Meteors ---------- */

  function createMeteor(delay) {
    const angleFromHorizontal = random(0.48, 0.68);
    const speed = random(680, 1040);
    const life = random(0.85, 1.25);
    const color = METEOR_COLORS[Math.floor(random(0, METEOR_COLORS.length))];

    meteors.push({
      x: random(width * 0.5, width * 1.08),
      y: random(-height * 0.08, height * 0.25),
      velocityX: -Math.cos(angleFromHorizontal) * speed,
      velocityY: Math.sin(angleFromHorizontal) * speed,
      life: life,
      maxLife: life,
      delay: delay || 0,
      tailLength: random(130, 235),
      lineWidth: random(1.0, 1.9),
      color: color,
    });
  }

  function scheduleMeteors(dt) {
    if (!layers.meteors || motionReduced) {
      return;
    }

    meteorTimer -= dt;
    if (meteorTimer > 0) {
      return;
    }

    if (Math.random() < 0.42) {
      const count = 2 + Math.floor(random(0, 3));
      for (let i = 0; i < count; i += 1) {
        createMeteor(i * random(0.12, 0.24));
      }
      meteorTimer = random(4.2, 7.6);
    } else {
      createMeteor(0);
      meteorTimer = random(1.3, 3.1);
    }
  }

  function updateMeteors(dt) {
    for (let i = meteors.length - 1; i >= 0; i -= 1) {
      const meteorItem = meteors[i];
      if (meteorItem.delay > 0) {
        meteorItem.delay -= dt;
        continue;
      }
      meteorItem.x += meteorItem.velocityX * dt;
      meteorItem.y += meteorItem.velocityY * dt;
      meteorItem.life -= dt;
      if (meteorItem.life <= 0 || meteorItem.x < -280 || meteorItem.y > height + 220) {
        meteors.splice(i, 1);
      }
    }
  }

  function drawMeteors(ctx) {
    if (!layers.meteors || !meteors.length) {
      return;
    }

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";

    for (let i = 0; i < meteors.length; i += 1) {
      const meteorItem = meteors[i];
      if (meteorItem.delay > 0) {
        continue;
      }

      const ratio = clamp(meteorItem.life / meteorItem.maxLife, 0, 1);
      const progress = 1 - ratio;
      const alpha = Math.sin(Math.PI * Math.pow(progress, 0.78));
      const speed = Math.hypot(meteorItem.velocityX, meteorItem.velocityY);
      const unitX = meteorItem.velocityX / speed;
      const unitY = meteorItem.velocityY / speed;
      const tailFactor = Math.min(1, progress * 6);
      const tailX = meteorItem.x - unitX * meteorItem.tailLength * tailFactor;
      const tailY = meteorItem.y - unitY * meteorItem.tailLength * tailFactor;

      const gradient = ctx.createLinearGradient(tailX, tailY, meteorItem.x, meteorItem.y);
      gradient.addColorStop(0, rgba(meteorItem.color, 0));
      gradient.addColorStop(0.55, rgba(meteorItem.color, alpha * 0.3));
      gradient.addColorStop(1, rgba([255, 250, 240], alpha));

      ctx.globalAlpha = 1;
      ctx.strokeStyle = gradient;
      ctx.lineWidth = meteorItem.lineWidth;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(meteorItem.x, meteorItem.y);
      ctx.stroke();

      drawGlow(ctx, meteorItem.color, meteorItem.x, meteorItem.y, 13, alpha * 0.9);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(255, 252, 244, 1)";
      ctx.beginPath();
      ctx.arc(meteorItem.x, meteorItem.y, 1.4, 0, TAU);
      ctx.fill();
    }

    ctx.restore();
  }

  /* ---------- Particle tree ---------- */

  function createTree() {
    const body = [];
    const garland = [];
    const lights = [];
    const bodyCount = width < 900 ? 128 : 188;
    const garlandCount = width < 900 ? 62 : 92;
    const lightCount = width < 900 ? 26 : 40;

    for (let i = 0; i < bodyCount; i += 1) {
      const color = TREE_BODY_COLORS[Math.floor(random(0, TREE_BODY_COLORS.length))];
      const t = Math.sqrt(Math.random());
      const radialFill = Math.random() < 0.6
        ? random(0.87, 1)
        : Math.sqrt(Math.random()) * 0.86;
      body.push({
        t: t,
        angle: random(0, TAU),
        radiusNorm: t * radialFill,
        size: random(0.75, 1.55),
        color: color,
        fill: rgb(color),
        phase: random(0, TAU),
        twinkleSpeed: random(1.0, 2.4),
        alpha: random(0.3, 0.72),
      });
    }

    for (let i = 0; i < garlandCount; i += 1) {
      const t = (i + 0.5) / garlandCount;
      const color = i % 5 === 0 ? FIREWORK_PALETTE[0] : [188, 255, 225];
      garland.push({
        t: t,
        angle: t * TAU * 8 + 0.7,
        radiusNorm: t * (0.99 + random(-0.02, 0.02)),
        size: random(1.0, 1.9),
        color: color,
        fill: rgb(color),
        phase: random(0, TAU),
        twinkleSpeed: random(1.4, 2.6),
        alpha: random(0.55, 0.9),
      });
    }

    for (let i = 0; i < lightCount; i += 1) {
      const color = TREE_LIGHT_COLORS[i % TREE_LIGHT_COLORS.length];
      const t = Math.sqrt(random(0.04, 1));
      lights.push({
        t: t,
        angle: random(0, TAU),
        radiusNorm: t * random(0.86, 1.0),
        size: random(1.8, 3.1),
        color: color,
        fill: rgb(color),
        phase: random(0, TAU),
        twinkleSpeed: random(1.5, 2.7),
        alpha: random(0.75, 1),
      });
    }

    return { body: body, garland: garland, lights: lights };
  }

  function getTreeGeometry() {
    const compact = width < 720;
    if (compact) {
      const h = Math.min(height * 0.3, 250);
      return {
        compact: true,
        centerX: width * 0.86,
        baseY: height * 0.62,
        h: h,
        radius: h * 0.31,
        strength: 0.14,
      };
    }

    if (width < 1320) {
      const h = clamp(height * 0.2, 130, 180);
      return {
        compact: false,
        centerX: Math.max(94, width * 0.11),
        baseY: height * 0.94,
        h: h,
        radius: h * 0.31,
        strength: width >= 960 ? 0.72 : 0.64,
      };
    }

    const h = Math.min(height * 0.44, width * 0.24, 420);
    return {
      compact: false,
      centerX: Math.max(142, width * 0.094),
      baseY: height * 0.86,
      h: h,
      radius: h * 0.31,
      strength: 1,
    };
  }

  function drawTree(ctx, time) {
    if (!layers.tree) {
      return;
    }

    const geometry = getTreeGeometry();
    if (geometry.strength <= 0 || geometry.h < 80) {
      return;
    }

    if (!tree) {
      tree = createTree();
    }

    const centerX = geometry.centerX;
    const baseY = geometry.baseY;
    const treeHeight = geometry.h;
    const treeRadius = geometry.radius;
    const strength = geometry.strength;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    const auraRadius = treeRadius * 1.55;
    const aura = ctx.createRadialGradient(centerX, baseY, 0, centerX, baseY, auraRadius);
    aura.addColorStop(0, "rgba(93, 229, 189, " + (0.12 * strength).toFixed(3) + ")");
    aura.addColorStop(0.48, "rgba(93, 178, 220, " + (0.045 * strength).toFixed(3) + ")");
    aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.globalAlpha = 1;
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(centerX, baseY, auraRadius, 0, TAU);
    ctx.fill();

    function drawParticleGroup(list, kind) {
      for (let i = 0; i < list.length; i += 1) {
        const particle = list[i];
        const angle = particle.angle + treeSpin;
        const depth = Math.sin(angle);
        const ring = particle.radiusNorm * treeRadius;
        const x = centerX + Math.cos(angle) * ring;
        const y = baseY - treeHeight * (1 - particle.t) + depth * treeRadius * 0.14;
        const front = (depth + 1) / 2;
        const frontLight = 0.34 + 0.66 * front;
        const twinkle = motionReduced ? 0.86 : 0.72 + 0.28 * Math.sin(time * particle.twinkleSpeed + particle.phase);

        if (kind === "body") {
          const alpha = strength * particle.alpha * frontLight * twinkle * 0.84;
          drawGlow(ctx, particle.color, x, y, particle.size * 2.45, alpha * 0.46);
          ctx.globalAlpha = clamp(alpha, 0, 1);
          ctx.fillStyle = particle.fill;
          ctx.beginPath();
          ctx.arc(x, y, particle.size * (0.44 + 0.18 * front), 0, TAU);
          ctx.fill();
        } else if (kind === "garland") {
          const alpha = strength * particle.alpha * frontLight * twinkle;
          drawGlow(ctx, particle.color, x, y, particle.size * 2.9, alpha * 0.56);
          ctx.globalAlpha = clamp(alpha, 0, 1);
          ctx.fillStyle = particle.fill;
          ctx.beginPath();
          ctx.arc(x, y, particle.size * (0.46 + 0.18 * front), 0, TAU);
          ctx.fill();
        } else {
          const alpha = strength * particle.alpha * (0.58 + 0.42 * front) * twinkle;
          drawGlow(ctx, particle.color, x, y, particle.size * 3.8, alpha * 0.76);
          ctx.globalAlpha = clamp(alpha, 0, 1);
          ctx.fillStyle = particle.fill;
          ctx.beginPath();
          ctx.arc(x, y, particle.size * 0.48, 0, TAU);
          ctx.fill();
          ctx.fillStyle = "rgba(255, 252, 241, 0.9)";
          ctx.beginPath();
          ctx.arc(x, y, particle.size * 0.2, 0, TAU);
          ctx.fill();
        }
      }
    }

    drawParticleGroup(tree.body, "body");
    drawParticleGroup(tree.garland, "garland");
    drawParticleGroup(tree.lights, "lights");

    const starX = centerX;
    const starY = baseY - treeHeight - 5;
    const starSize = clamp(treeHeight * 0.036, 7.5, 13.5);
    const pulse = motionReduced ? 0.9 : 0.84 + 0.16 * Math.sin(time * 2.2);
    drawGlow(ctx, TREE_STAR_COLOR, starX, starY, starSize * 3.1, strength * 0.52 * pulse);
    ctx.globalAlpha = clamp(strength * 0.95, 0, 1);
    ctx.strokeStyle = rgba(TREE_STAR_COLOR, 1);
    ctx.lineCap = "round";
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(starX - starSize * 2.7, starY);
    ctx.lineTo(starX + starSize * 2.7, starY);
    ctx.moveTo(starX, starY - starSize * 3.1);
    ctx.lineTo(starX, starY + starSize * 3.1);
    ctx.moveTo(starX - starSize * 1.35, starY - starSize * 1.35);
    ctx.lineTo(starX + starSize * 1.35, starY + starSize * 1.35);
    ctx.moveTo(starX + starSize * 1.35, starY - starSize * 1.35);
    ctx.lineTo(starX - starSize * 1.35, starY + starSize * 1.35);
    ctx.stroke();
    ctx.fillStyle = "rgba(255, 250, 236, 0.96)";
    ctx.beginPath();
    ctx.arc(starX, starY, starSize * 0.38, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  /* ---------- Main loop ---------- */

  function resizeCanvas() {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, width < 640 ? 1.5 : 2);

    if (canvas) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    if (context) {
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.lineCap = "round";
      context.lineJoin = "round";
    }

    rockets = [];
    particles = [];
    flashes = [];
    meteors = [];
    tree = null;
    createSnow();
    meteorTimer = Math.min(meteorTimer, 1.2);
  }

  function frame(timestamp) {
    window.requestAnimationFrame(frame);

    const active = heroInView && !document.hidden;
    const delta = lastFrame ? Math.min(0.04, Math.max(0.001, (timestamp - lastFrame) / 1000)) : 0.016;
    lastFrame = timestamp;

    if (!context || !active) {
      return;
    }

    if (!motionReduced) {
      environmentTime += delta;
    }

    updateSnow(delta, environmentTime);
    scheduleMeteors(delta);
    updateMeteors(delta);
    updateFireworks(delta);

    if (!motionReduced) {
      treeSpin += delta * 0.24;
    }

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.globalCompositeOperation = "destination-out";
    context.globalAlpha = 1;
    const fade = 1 - Math.pow(0.86, delta * 60);
    context.fillStyle = "rgba(0, 0, 0, " + fade.toFixed(4) + ")";
    context.fillRect(0, 0, width, height);

    context.globalCompositeOperation = "lighter";
    drawAurora(context, environmentTime);
    drawTree(context, environmentTime);
    drawFireworks(context);
    drawMeteors(context);

    context.globalCompositeOperation = "source-over";
    drawSnow(context, environmentTime);
    context.globalAlpha = 1;
  }

  /* ---------- Sky lab UI ---------- */

  function syncOptionButtons() {
    optionButtons.forEach(function (button) {
      button.setAttribute("aria-pressed", layers[button.dataset.layer] ? "true" : "false");
    });
  }

  function setLayer(name, enabled, persist) {
    if (!LAYER_KEYS.includes(name)) {
      return;
    }

    const next = Boolean(enabled);
    const changed = layers[name] !== next;
    layers[name] = next;

    if (name === "aurora") {
      document.documentElement.dataset.aurora = layers.aurora ? "on" : "off";
    }
    if (name === "snow" && layers.snow && !snowflakes.length) {
      createSnow();
    }
    if (name === "fireworks") {
      nextFireworkIn = layers.fireworks ? 0.35 : nextFireworkIn;
    }
    if (name === "meteors") {
      meteorTimer = layers.meteors ? Math.min(meteorTimer, 1.0) : meteorTimer;
    }
    if (name === "tree" && layers.tree) {
      tree = null;
    }
    if (changed && persist !== false) {
      saveLayers();
    }

    syncOptionButtons();
  }

  function setCelebration(value) {
    celebrating = Boolean(value);
    if (celebrating && layers.fireworks && !motionReduced) {
      nextFireworkIn = 0.05;
      launchShowcase(false);
    }
  }

  function setupLab() {
    if (!lab || !labToggle || !labPanel) {
      return;
    }

    document.documentElement.dataset.aurora = layers.aurora ? "on" : "off";
    syncOptionButtons();

    function openPanel(moveFocus) {
      labPanel.hidden = false;
      labToggle.setAttribute("aria-expanded", "true");
      if (moveFocus) {
        const firstOption = optionButtons[0];
        if (firstOption) {
          firstOption.focus({ preventScroll: true });
        }
      }
    }

    function closePanel(returnFocus) {
      if (labPanel.hidden) {
        return;
      }
      labPanel.hidden = true;
      labToggle.setAttribute("aria-expanded", "false");
      if (returnFocus) {
        labToggle.focus({ preventScroll: true });
      }
    }

    labToggle.addEventListener("click", function (event) {
      if (labPanel.hidden) {
        openPanel(event.detail === 0);
      } else {
        closePanel(false);
      }
    });

    if (labClose) {
      labClose.addEventListener("click", function () {
        closePanel(true);
      });
    }

    optionButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        const name = button.dataset.layer;
        setLayer(name, !layers[name]);
      });
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !labPanel.hidden) {
        closePanel(true);
      }
    });

    document.addEventListener("click", function (event) {
      if (!labPanel.hidden && !lab.contains(event.target)) {
        closePanel(false);
      }
    });
  }

  /* ---------- Sound ---------- */

  function updateSoundUi() {
    if (!soundButton || !soundLabel) {
      return;
    }

    soundButton.classList.toggle("is-on", soundOn);
    soundButton.setAttribute("aria-pressed", soundOn ? "true" : "false");
    const action = soundOn ? "关闭烟花声音" : "开启烟花声音";
    soundLabel.textContent = soundOn ? "关闭声音" : "开启声音";
    soundButton.setAttribute("aria-label", action);
    soundButton.setAttribute("title", action);
  }

  async function toggleSound() {
    if (!audio || !soundButton || soundRequestPending) {
      return;
    }

    if (soundOn) {
      audio.pause();
      soundOn = false;
      updateSoundUi();
      return;
    }

    soundRequestPending = true;
    try {
      audio.volume = 0.34;
      await audio.play();
      soundOn = true;
      updateSoundUi();
    } catch (error) {
      soundOn = false;
      updateSoundUi();
      soundButton.setAttribute("title", "当前浏览器无法播放音频");
    } finally {
      soundRequestPending = false;
    }
  }

  function setupSound() {
    if (!soundButton || !audio) {
      return;
    }

    updateSoundUi();
    soundButton.addEventListener("click", toggleSound);

    document.addEventListener("visibilitychange", function () {
      if (!soundOn) {
        return;
      }
      if (document.hidden) {
        audio.pause();
      } else {
        audio.play().catch(function () {
          soundOn = false;
          updateSoundUi();
        });
      }
    });
  }

  /* ---------- Wiring ---------- */

  function handleMotionPreference() {
    motionReduced = Boolean(motionQuery && motionQuery.matches);
    if (motionReduced) {
      if (layers.meteors) {
        meteors = [];
      }
    } else {
      meteorTimer = Math.min(meteorTimer, 0.9);
    }
  }

  function setupSky() {
    if (!canvas || !context) {
      return;
    }

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas, { passive: true });

    if (typeof window.IntersectionObserver === "function") {
      const hero = document.querySelector(".hero");
      if (hero) {
        const observer = new IntersectionObserver(function (entries) {
          heroInView = entries.some(function (entry) {
            return entry.isIntersecting && entry.intersectionRatio >= 0.15;
          });
        }, { threshold: [0, 0.15, 0.3] });
        observer.observe(hero);
      }
    }

    document.addEventListener("click", function (event) {
      if (!heroInView || event.defaultPrevented) {
        return;
      }

      const interactive = event.target.closest(
        "a, button, input, textarea, select, label, #sky-lab, [role='button'], [contenteditable='true']"
      );
      if (interactive) {
        return;
      }

      launchAt(event.clientX, event.clientY);
    });

    if (launchButton) {
      launchButton.addEventListener("click", function () {
        launchShowcase(true);
      });
    }

    document.addEventListener("countdown:statechange", function (event) {
      setCelebration(event.detail && event.detail.celebration);
    });

    if (motionQuery) {
      if (typeof motionQuery.addEventListener === "function") {
        motionQuery.addEventListener("change", handleMotionPreference);
      } else if (typeof motionQuery.addListener === "function") {
        motionQuery.addListener(handleMotionPreference);
      }
    }

    if (celebrating) {
      nextFireworkIn = 0.05;
    }

    window.requestAnimationFrame(frame);
  }

  setupSound();
  setupLab();
  setupSky();

  window.Sky2027 = {
    launchAt: launchAt,
    launchShowcase: launchShowcase,
    setCelebration: setCelebration,
    setLayer: setLayer,
    getLayers: function () {
      return copyLayers(layers);
    },
    getState: function () {
      return {
        motionReduced: motionReduced,
        heroInView: heroInView,
        rockets: rockets.length,
        particles: particles.length,
        meteors: meteors.length,
        snowflakes: snowflakes.length,
        layers: copyLayers(layers),
      };
    },
    resize: resizeCanvas,
  };
})();
