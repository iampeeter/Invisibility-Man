const canvas = document.getElementById("board"), ctx = canvas.getContext("2d");
const W = 800, H = 450, TAU = Math.PI * 2;
let level = 1, unlocked = 1, screen = "home", player = { x: 65, y: 225, angle: 0 }, guards = [], keys = {}, touchKeys = {}, boss = null, yellowBoss = null, blueBoss = null, bossFight = false, playerHp = 5;
let last = 0, invisibleUntil = 0, cooldownUntil = 0, spawnProtectionUntil = 0, swordCooldownUntil = 0, swordSwingUntil = 0, bossShieldUntil = 0, raf = 0, nextMenuAction = 0;
const menuActions = new Map();
const buttonsArea = document.getElementById("buttons");
const playfieldTop = () => level >= 11 ? 125 : 25;
const playfieldBottom = () => level >= 11 ? 325 : 425;
const isCurvedLevel = () => level >= 21 && level < 30;
const pathCenterY = x => 225 + 88 * Math.sin(((clamp(x, 30, 770) - 30) / 740) * TAU);
const pathHalfWidth = () => level >= 26 ? 54 : 62;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
function staysInsideCurvedPath(x1, y1, x2, y2) {
    const steps = Math.max(2, Math.ceil(Math.abs(x2 - x1) / 12));
    for (let i = 0; i <= steps; i++) {
        const progress = i / steps;
        const x = x1 + (x2 - x1) * progress;
        const y = y1 + (y2 - y1) * progress;
        if (Math.abs(y - pathCenterY(x)) > pathHalfWidth()) return false;
    }
    return true;
}
function roundedRect(x, y, width, height, radius) {
    radius = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}
function config(n) {
    if (n === 10 || n === 20 || n === 30) return { count: 0, speed: 0, range: 0, cone: 0 };
    if (n <= 3) return { count: 1, speed: 75 + n * 8, range: 275 + n * 11, cone: .60 + n * .035 };
    if (n >= 21 && n <= 25) return { count: 6, speed: 75 + n * 8, range: 205 + n * 11, cone: .48 + n * .035 };
    if (n >= 26 && n <= 30) return { count: 7, speed: 75 + n * 8, range: 205 + n * 11, cone: .48 + n * .035 };
    const count = n < 4 ? 1 : n < 7 ? 2 : n < 11 ? 3 : n < 16 ? 4 : 5;
    return { count, speed: 75 + n * 8, range: 205 + n * 11, cone: .48 + n * .035 };
}
function menu(title, description, buttons) {
    document.getElementById("menu").style.display = "block";
    document.getElementById("title").textContent = title;
    document.getElementById("description").textContent = description;
    menuActions.clear();
    buttonsArea.innerHTML = "";
    buttons.forEach(([label, fn, id, hint]) => {
        const b = document.createElement("button"); b.type = "button"; b.textContent = label;
        if (id) b.id = id;
        const actionId = String(++nextMenuAction);
        menuActions.set(actionId, fn);
        b.dataset.menuAction = actionId;
        buttonsArea.appendChild(b);
        if (hint) {
            const hintElement = document.createElement("span");
            hintElement.className = "continue-hint";
            hintElement.textContent = hint;
            buttonsArea.appendChild(hintElement);
        }
    });
}
function home() {
    document.body.classList.remove("levels-screen", "game-result-screen");
    document.body.classList.add("home-screen");
    screen = "home"; cancelAnimationFrame(raf);
    menu("Invisibility Man: Start", "Reach the diamond and avoid the guards!", [["Start", showLevels, "start"]]);
    draw();
}
function showLevels() {
    document.body.classList.remove("home-screen", "game-result-screen");
    document.body.classList.add("levels-screen");
    screen = "levels"; cancelAnimationFrame(raf);
    document.getElementById("title").textContent = "Choose a Level";
    document.getElementById("description").textContent = "Complete a level to unlock the next one.";
    document.getElementById("menu").style.display = "block";
    buttonsArea.innerHTML = "";
    const grid = document.createElement("div"); grid.className = "grid";
    for (let i = 1; i <= 30; i++) {
        const isUnlocked = i <= unlocked, isCurrent = i === level;
        const b = document.createElement("button"); b.type = "button"; b.className = "level-button" + (isUnlocked ? " unlocked" : "") + (isCurrent ? " current" : "");
        b.disabled = !isUnlocked; b.setAttribute("aria-label", !isUnlocked ? "Level " + i + ", locked" : "Level " + i + (isCurrent ? ", current level" : ""));
        b.dataset.level = String(i);
        const number = document.createElement("span"); number.className = "level-number"; number.textContent = String(i);
        const state = document.createElement("span"); state.className = "level-state"; state.textContent = !isUnlocked ? "Locked" : isCurrent ? "Current" : "Unlocked";
        b.appendChild(number);
        b.appendChild(state);
        grid.appendChild(b);
    }
    buttonsArea.appendChild(grid);
    draw();
}
function startLevel(n) {
    document.body.classList.remove("home-screen", "levels-screen", "game-result-screen");
    level = n; const c = config(n); guards = [];
    boss = null; yellowBoss = null; blueBoss = null; bossFight = n === 10 || n === 20 || n === 30; playerHp = 5;
    const positions = c.count === 1 ? [520] :
        c.count === 2 ? [465, 625] :
            c.count === 3 ? [410, 530, 650] :
                c.count === 4 ? [390, 475, 560, 645] :
                    c.count === 5 ? [350, 425, 500, 575, 650] :
                        c.count === 6 ? [280, 360, 440, 520, 600, 680] : [270, 340, 410, 480, 550, 620, 690];
    for (let i = 0; i < c.count; i++) {
        guards.push({
            x: positions[i], y: isCurvedLevel() ? pathCenterY(positions[i]) : 225,
            angle: isCurvedLevel() ? 0 : Math.PI + (i % 2 ? Math.PI / 2 : 0),
            spin: (i % 2 === 0 ? 1 : -1) * (0.55 + i * .075), speed: c.speed + i * 5,
            range: c.range, cone: c.cone, direction: i % 2 === 0 ? 1 : -1
        });
    }
    player = { x: 65, y: isCurvedLevel() ? pathCenterY(65) : 225, angle: 0 };
    invisibleUntil = 0; cooldownUntil = 0;
    spawnProtectionUntil = performance.now() + (level >= 11 && level <= 20 ? 1000 : 0);
    swordCooldownUntil = 0; swordSwingUntil = 0; bossShieldUntil = 0;
    if (bossFight) {
        const now = performance.now();
        boss = {
            x: level === 20 ? 320 : level === 30 ? 240 : 400, y: 225, radius: 48, hp: 50, maxHp: 50,
            laserCooldown: 7000, nextLaserAt: now + 1500, telegraphStartedAt: 0, laser: null, color: "red"
        };
        if (level === 20 || level === 30) {
            yellowBoss = {
                x: level === 30 ? 560 : 500, y: 225, radius: 48, hp: 20, maxHp: 20,
                laserCooldown: 3000, nextLaserAt: now + 1500, telegraphStartedAt: 0, laser: null, color: "yellow"
            };
        }
        if (level === 30) blueBoss = { x: 400, y: 225, radius: 48, hp: 2, maxHp: 2, color: "blue" };
    }
    screen = "game"; document.getElementById("menu").style.display = "none";
    document.getElementById("sword").style.display = bossFight ? "inline-block" : "none";
    document.getElementById("touchSword").style.display = bossFight ? "inline-block" : "none";
    touchKeys = {};
    last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
}
function pause() {
    if (screen !== "game") return;
    screen = "paused"; cancelAnimationFrame(raf);
    menu("Paused", "Game paused.", [["Resume", resume], ["Home", home]]);
}
function resume() {
    if (screen !== "paused") return;
    screen = "game"; document.getElementById("menu").style.display = "none";
    last = performance.now(); raf = requestAnimationFrame(loop);
}
function caught() {
    if (screen !== "game") return;
    screen = "caught"; cancelAnimationFrame(raf);
    document.body.classList.add("game-result-screen");
    menu("You've been caught!", "Press Enter to try again.", [["Level Select", showLevels], ["Home", home]]);
}
function won() {
    if (screen !== "game") return;
    screen = "won"; cancelAnimationFrame(raf); unlocked = Math.max(unlocked, Math.min(30, level + 1));
    document.body.classList.add("game-result-screen");
    const buttons = level < 30
        ? [["Next Level", () => startLevel(level + 1), null, "press space or click to continue"], ["Level Select", showLevels]]
        : [["Main Menu", showLevels], ["Play Again", () => startLevel(1)]];
    menu(
        level < 30 ? "Level completed: new level unlocked" : "Level completed!",
        level < 30 ? "Level " + (level + 1) + " is now unlocked." : "You completed all 30 levels!",
        buttons
    );
}
function swingSword() {
    const now = performance.now();
    if (screen !== "game" || !bossFight || now < invisibleUntil || now < swordCooldownUntil) return;
    swordCooldownUntil = now + 3000;
    swordSwingUntil = now + 350;
    const swordStartX = player.x + Math.cos(player.angle) * 11;
    const swordStartY = player.y + Math.sin(player.angle) * 11;
    const swordEndX = player.x + Math.cos(player.angle) * 76;
    const swordEndY = player.y + Math.sin(player.angle) * 76;
    for (const target of [boss, yellowBoss, blueBoss]) {
        const hitboxRadius = target ? target.radius - 3 : 0;
        if (!target || target.hp <= 0 || distanceToSegment(target.x, target.y, swordStartX, swordStartY, swordEndX, swordEndY) > hitboxRadius) continue;
        if (target === blueBoss && (boss.hp > 0 || yellowBoss)) continue;
        if (level === 30 && target !== blueBoss && now < bossShieldUntil) continue;
        target.hp = Math.max(0, target.hp - (target === blueBoss ? 1 : 5));
        if (level === 30 && target !== blueBoss) bossShieldUntil = now + 4500;
        if (target === yellowBoss && target.hp === 0) yellowBoss = null;
        if (target === blueBoss && target.hp === 0) blueBoss = null;
    }
    if (boss && boss.hp === 0 && !yellowBoss && !blueBoss) won();
}
function distanceToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared ? clamp(((px - x1) * dx + (py - y1) * dy) / lengthSquared, 0, 1) : 0;
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
function becomeInvisible() {
    const now = performance.now();
    if (screen !== "game" || now < cooldownUntil || now < invisibleUntil) return;
    invisibleUntil = now + 3000;
    cooldownUntil = now + (boss ? 4000 : 8000);
}
function update(dt, now) {
    let dx = 0, dy = 0, speed = 190 * dt;
    if (keys.ArrowLeft || touchKeys.ArrowLeft || keys.a || keys.A) dx--;
    if (keys.ArrowRight || touchKeys.ArrowRight || keys.d || keys.D) dx++;
    if (keys.ArrowUp || touchKeys.ArrowUp || keys.w || keys.W) dy--;
    if (keys.ArrowDown || touchKeys.ArrowDown || keys.s || keys.S) dy++;
    if (dx && dy) { dx *= .7071; dy *= .7071; }
    if (dx || dy) player.angle = Math.atan2(dy, dx);
    const nextX = clamp(player.x + dx * speed, 30, 770);
    const nextY = isCurvedLevel()
        ? clamp(player.y + dy * speed, pathCenterY(nextX) - pathHalfWidth() + 15, pathCenterY(nextX) + pathHalfWidth() - 15)
        : clamp(player.y + dy * speed, playfieldTop() + 15, playfieldBottom() - 15);
    const collidesWithRedBoss = boss && boss.hp > 0 && Math.hypot(nextX - boss.x, nextY - boss.y) < boss.radius - 3 + 13;
    const collidesWithYellowBoss = yellowBoss && Math.hypot(nextX - yellowBoss.x, nextY - yellowBoss.y) < yellowBoss.radius - 3 + 13;
    const collidesWithBlueBoss = blueBoss && Math.hypot(nextX - blueBoss.x, nextY - blueBoss.y) < blueBoss.radius - 3 + 13;
    if (!bossFight || (!collidesWithRedBoss && !collidesWithYellowBoss && !collidesWithBlueBoss)) {
        player.x = nextX;
        player.y = nextY;
    }
    for (const g of guards) {
        // FULL 360 DEGREE ROTATION
        g.angle = (g.angle + g.spin * dt + TAU) % TAU;
        g.x += g.direction * g.speed * dt;
        if (g.x > 690) { g.x = 690; g.direction = -1; }
        if (g.x < 260) { g.x = 260; g.direction = 1; }
        if (isCurvedLevel()) g.y = pathCenterY(g.x);
        if (now >= invisibleUntil && now >= spawnProtectionUntil) {
            let vx = player.x - g.x, vy = player.y - g.y;
            let dist = Math.hypot(vx, vy), a = Math.atan2(vy, vx);
            const hasLineOfSight = !isCurvedLevel() || staysInsideCurvedPath(g.x, g.y, player.x, player.y);
            if (dist < g.range && dist > 18 && Math.abs(angleDiff(a, g.angle)) < g.cone && hasLineOfSight) { caught(); return; }
        }
    }
    for (const target of [boss, yellowBoss]) {
        if (!target || target.hp <= 0) continue;
        if (target.laser && now >= target.laser.until) target.laser = null;
        if (target.laser && now < target.laser.until && now >= invisibleUntil && !target.laser.hit) {
            const laserEndX = target.x + Math.cos(target.laser.angle) * 1000;
            const laserEndY = target.y + Math.sin(target.laser.angle) * 1000;
            if (distanceToSegment(player.x, player.y, target.x, target.y, laserEndX, laserEndY) < 19) {
                if (target === boss) {
                    caught();
                    return;
                }
                playerHp = Math.max(0, playerHp - 1);
                target.laser.hit = true;
                if (playerHp === 0) {
                    caught();
                    return;
                }
            }
        }
        if (!target.laser && !target.telegraphStartedAt && now >= target.nextLaserAt) {
            target.telegraphStartedAt = now;
        }
        if (target.telegraphStartedAt && now - target.telegraphStartedAt >= 1200) {
            target.laser = {
                angle: Math.atan2(player.y - target.y, player.x - target.x),
                until: now + 650,
                hit: false
            };
            target.nextLaserAt = now + target.laserCooldown;
            target.telegraphStartedAt = 0;
        }
    }
    if (bossFight && boss && boss.hp === 0 && !yellowBoss && !blueBoss) won();
    const exitY = isCurvedLevel() ? pathCenterY(750) : 225;
    if (!bossFight && player.x > 735 && Math.abs(player.y - exitY) < 35) won();
}
function draw() {
    const now = performance.now();
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#101827"; ctx.fillRect(0, 0, W, H);
    const t = playfieldTop(), b = playfieldBottom();
    if (isCurvedLevel()) {
        const halfWidth = pathHalfWidth();
        ctx.fillStyle = "#253449";
        ctx.beginPath();
        for (let x = 0; x <= W; x += 10) {
            const y = pathCenterY(x) - halfWidth;
            if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        for (let x = W; x >= 0; x -= 10) ctx.lineTo(x, pathCenterY(x) + halfWidth);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#64748b"; ctx.lineWidth = 7; ctx.setLineDash([]);
        for (const edge of [-halfWidth, halfWidth]) {
            ctx.beginPath();
            for (let x = 0; x <= W; x += 10) {
                const y = pathCenterY(x) + edge;
                if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();
        }
        ctx.strokeStyle = "#526176"; ctx.lineWidth = 2; ctx.setLineDash([16, 14]);
        ctx.beginPath();
        for (let x = 0; x <= W; x += 10) {
            const y = pathCenterY(x);
            if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke(); ctx.setLineDash([]);
    } else {
        ctx.fillStyle = "#253449"; ctx.fillRect(0, t, W, b - t);
        ctx.fillStyle = "#64748b"; ctx.fillRect(0, t - 7, W, 7); ctx.fillRect(0, b, W, 7);
        ctx.strokeStyle = "#526176"; ctx.lineWidth = 2; ctx.setLineDash([16, 14]);
        ctx.beginPath(); ctx.moveTo(0, 225); ctx.lineTo(W, 225); ctx.stroke(); ctx.setLineDash([]);
    }
    if (!bossFight) {
        const exitY = isCurvedLevel() ? pathCenterY(750) : 225;
        ctx.save(); ctx.translate(750, exitY); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = "#36e5ff"; ctx.shadowColor = "#36e5ff"; ctx.shadowBlur = 18;
        ctx.fillRect(-12, -12, 24, 24); ctx.restore(); ctx.shadowBlur = 0;
    }
    for (const target of [boss, yellowBoss, blueBoss]) {
        if (!target || target.hp <= 0) continue;
        const yellow = target.color === "yellow";
        const blue = target.color === "blue";
        const beamColor = yellow ? "#ffe34a" : "#ff2438";
        const beamCore = yellow ? "#fff9c4" : "#fff1f2";
        if (level === 30 && !blue && now < bossShieldUntil) {
            ctx.save();
            ctx.fillStyle = "rgba(70,160,255,.16)";
            ctx.strokeStyle = "rgba(105,190,255,.9)";
            ctx.lineWidth = 4;
            ctx.shadowColor = "#48a9ff"; ctx.shadowBlur = 20;
            ctx.beginPath(); ctx.arc(target.x, target.y, target.radius + 13, 0, TAU);
            ctx.fill(); ctx.stroke(); ctx.restore();
            const remaining = ((bossShieldUntil - now) / 1000).toFixed(1);
            ctx.save();
            ctx.fillStyle = "#b7dfff";
            ctx.font = "bold 13px system-ui";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(remaining + "s", target.x, target.y - target.radius - 37);
            ctx.restore();
        }
        if (!blue && target.telegraphStartedAt) {
            const elapsed = now - target.telegraphStartedAt;
            const flash = Math.floor(elapsed / 400);
            if (flash < 3 && elapsed % 400 < 230) {
                ctx.strokeStyle = yellow ? "#fff176" : "#ffe66b"; ctx.lineWidth = 6;
                ctx.shadowColor = yellow ? "#ffe34a" : "#ffcc33"; ctx.shadowBlur = 22;
                ctx.beginPath(); ctx.arc(target.x, target.y, target.radius + 13 + flash * 8, 0, TAU); ctx.stroke();
                ctx.shadowBlur = 0;
            }
            ctx.fillStyle = yellow ? "#fff176" : "#ffe66b"; ctx.font = "bold 15px system-ui";
            ctx.fillText((yellow ? "YELLOW" : "RED") + " LASER " + Math.min(3, flash + 1) + "/3",
                target.x - 76, target.y - target.radius - 24);
        }
        if (!blue && target.laser) {
            const endX = target.x + Math.cos(target.laser.angle) * 1000;
            const endY = target.y + Math.sin(target.laser.angle) * 1000;
            ctx.save(); ctx.strokeStyle = beamColor; ctx.lineWidth = 24;
            ctx.shadowColor = beamColor; ctx.shadowBlur = 28;
            ctx.beginPath(); ctx.moveTo(target.x, target.y); ctx.lineTo(endX, endY); ctx.stroke();
            ctx.strokeStyle = beamCore; ctx.lineWidth = 5; ctx.shadowBlur = 0;
            ctx.beginPath(); ctx.moveTo(target.x, target.y); ctx.lineTo(endX, endY); ctx.stroke(); ctx.restore();
        }
        const outerColor = blue ? "#154e91" : yellow ? "#a88608" : "#a90f25";
        const innerColor = blue ? "#3989ed" : yellow ? "#f5cf25" : "#ed263b";
        const featureColor = blue ? "#123c72" : yellow ? "#65520a" : "#57101c";
        ctx.save(); ctx.translate(target.x, target.y);
        ctx.fillStyle = "rgba(0,0,0,.4)"; ctx.beginPath(); ctx.arc(5, 7, target.radius + 5, 0, TAU); ctx.fill();
        if (blue) {
            ctx.strokeStyle = boss.hp > 0 || yellowBoss ? "#8ccaff" : "#d9ecff";
            ctx.lineWidth = 3; ctx.setLineDash([6, 5]);
            ctx.beginPath(); ctx.arc(0, 0, target.radius + 9, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        }
        ctx.fillStyle = outerColor; ctx.beginPath(); ctx.arc(0, 0, target.radius + 3, 0, TAU); ctx.fill();
        ctx.fillStyle = innerColor; ctx.beginPath(); ctx.arc(0, 0, target.radius - 3, 0, TAU); ctx.fill();
        ctx.fillStyle = featureColor; ctx.beginPath(); ctx.ellipse(-17, -8, 7, 10, -.25, 0, TAU); ctx.ellipse(17, -8, 7, 10, .25, 0, TAU); ctx.fill();
        ctx.fillStyle = "#fff9c4"; ctx.beginPath(); ctx.arc(-17, -8, 3, 0, TAU); ctx.arc(17, -8, 3, 0, TAU); ctx.fill();
        ctx.fillStyle = featureColor; ctx.fillRect(-20, 15, 40, 5);
        ctx.restore();
        const barWidth = 100, barX = target.x - barWidth / 2, barY = target.y - target.radius - 20;
        ctx.fillStyle = "#3a1720"; ctx.fillRect(barX, barY, barWidth, 8);
        ctx.fillStyle = blue ? "#55a5ff" : yellow ? "#ffe34a" : "#ff5264";
        ctx.fillRect(barX, barY, barWidth * target.hp / target.maxHp, 8);
        ctx.strokeStyle = "#ffd1d5"; ctx.lineWidth = 1; ctx.strokeRect(barX, barY, barWidth, 8);
        if (blue && (boss.hp > 0 || yellowBoss)) {
            ctx.fillStyle = "#a9d8ff"; ctx.font = "bold 11px system-ui";
            ctx.fillText("INVULNERABLE", target.x - 42, target.y + target.radius + 24);
        }
    }
    // Guards and their rotating vision cones
    for (const g of guards) {
        ctx.save(); ctx.translate(g.x, g.y);
        ctx.fillStyle = "rgba(255,211,105,.19)";
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, g.range, g.angle - g.cone, g.angle + g.cone);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "rgba(255,220,130,.28)";
        ctx.beginPath(); ctx.arc(0, 0, g.range, g.angle - g.cone, g.angle + g.cone); ctx.stroke();
        ctx.rotate(g.angle + Math.PI / 2);
        ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(0, 4, 13, 11, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = "#912f3d"; roundedRect(-9, -7, 18, 18, 6); ctx.fill();
        ctx.fillStyle = "#e85a5d"; roundedRect(-7, -8, 14, 12, 5); ctx.fill();
        ctx.fillStyle = "#f1c6a4"; ctx.beginPath(); ctx.arc(0, -11, 6, 0, TAU); ctx.fill();
        ctx.fillStyle = "#401f2b"; roundedRect(-6, -15, 12, 5, 3); ctx.fill();
        ctx.fillStyle = "#fff0d6"; ctx.beginPath(); ctx.ellipse(3, -11, 2.1, 1.5, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = "#622c37"; roundedRect(-6, 8, 5, 4, 2); roundedRect(1, 8, 5, 4, 2); ctx.fill();
        ctx.restore();
    }
    // Player
    let invisible = performance.now() < invisibleUntil;
    ctx.save(); ctx.translate(player.x, player.y); ctx.rotate(player.angle + Math.PI / 2); ctx.globalAlpha = invisible ? .38 : 1;
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(0, 4, 13, 11, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = invisible ? "#67c8d8" : "#2467ad"; roundedRect(-9, -7, 18, 18, 6); ctx.fill();
    ctx.fillStyle = invisible ? "#b8f0ff" : "#58a6ff"; roundedRect(-7, -8, 14, 12, 5); ctx.fill();
    ctx.fillStyle = invisible ? "#e1fbff" : "#f2c5a0"; ctx.beginPath(); ctx.arc(0, -11, 6, 0, TAU); ctx.fill();
    ctx.fillStyle = invisible ? "#4a95a5" : "#173c68"; roundedRect(-6, -15, 12, 5, 3); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(3, -11, 2.1, 1.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = invisible ? "#316f7c" : "#173c68"; roundedRect(-6, 8, 5, 4, 2); roundedRect(1, 8, 5, 4, 2); ctx.fill();
    ctx.restore();
    if (bossFight && (level === 20 || level === 30)) {
        const barWidth = 64, barHeight = 7;
        const barX = player.x - barWidth / 2, barY = player.y - 34;
        ctx.fillStyle = "rgba(0,0,0,.55)";
        ctx.fillRect(barX, barY, barWidth, barHeight);
        ctx.fillStyle = playerHp > 2 ? "#56d89a" : playerHp > 1 ? "#f2c94c" : "#ff5d64";
        ctx.fillRect(barX, barY, barWidth * playerHp / 5, barHeight);
        ctx.strokeStyle = "#d9efff";
        ctx.lineWidth = 1;
        ctx.strokeRect(barX, barY, barWidth, barHeight);
    }
    const cooldownLabels = [];
    if (now < invisibleUntil) cooldownLabels.push("INVIS " + ((invisibleUntil - now) / 1000).toFixed(1) + "s");
    else if (now < cooldownUntil) cooldownLabels.push("INVIS CD " + Math.ceil((cooldownUntil - now) / 1000) + "s");
    if (bossFight && now < swordCooldownUntil) cooldownLabels.push("SWORD CD " + ((swordCooldownUntil - now) / 1000).toFixed(1) + "s");
    if (cooldownLabels.length) {
        ctx.save();
        ctx.font = "bold 11px system-ui";
        const label = cooldownLabels.join(" · ");
        const labelWidth = ctx.measureText(label).width + 14;
        const labelX = clamp(player.x - labelWidth / 2, 4, W - labelWidth - 4);
        const labelY = clamp(player.y - 55, 4, H - 26);
        ctx.fillStyle = "rgba(10,18,29,.82)";
        roundedRect(labelX, labelY, labelWidth, 22, 6);
        ctx.fill();
        ctx.fillStyle = "#75d8ef";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, labelX + labelWidth / 2, labelY + 11);
        ctx.restore();
    }
    if (bossFight && now >= invisibleUntil && now < swordSwingUntil) {
        ctx.save(); ctx.translate(player.x, player.y); ctx.rotate(player.angle);
        ctx.strokeStyle = "#eff8ff"; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.shadowColor = "#8beaff"; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(76, 0); ctx.stroke();
        ctx.strokeStyle = "#d5a84e"; ctx.lineWidth = 7; ctx.shadowBlur = 0;
        ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(28, 0); ctx.stroke();
        ctx.restore();
    }
    ctx.fillStyle = "#fff"; ctx.font = "bold 13px system-ui";
    if (!bossFight) {
        const startLabelY = isCurvedLevel() ? pathCenterY(20) - pathHalfWidth() - 10 : t - 14;
        const exitLabelY = isCurvedLevel() ? pathCenterY(750) - pathHalfWidth() - 10 : t - 14;
        ctx.fillText("START", 20, startLabelY); ctx.fillText("DIAMOND", 705, exitLabelY);
    }
    const actionUnavailable = now < cooldownUntil || now < invisibleUntil;
    document.getElementById("invis").disabled = actionUnavailable;
    document.getElementById("touchInvis").disabled = actionUnavailable;
    if (bossFight) {
        const swordUnavailable = now < invisibleUntil || now < swordCooldownUntil;
        document.getElementById("sword").disabled = swordUnavailable;
        document.getElementById("touchSword").disabled = swordUnavailable;
    }
}
function loop(now) {
    if (screen !== "game") return;
    let dt = Math.min(.04, (now - last) / 1000); last = now;
    update(dt, now);
    if (screen === "game") { draw(); raf = requestAnimationFrame(loop); }
}
window.addEventListener("keydown", e => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
    if (e.key === " " && screen === "won" && level < 30 && !e.repeat) {
        startLevel(level + 1);
        return;
    }
    if (e.key === " " && screen === "game" && boss && !e.repeat) {
        swingSword();
        return;
    }
    if (e.key === "Enter" && screen === "caught" && !e.repeat) {
        e.preventDefault();
        startLevel(level);
        return;
    }
    keys[e.key] = true; if (e.key.toLowerCase() === "q") becomeInvisible();
    if (e.key === "Escape" && screen === "game") pause();
});
window.addEventListener("keyup", e => keys[e.key] = false);
buttonsArea.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    if (button.dataset.menuAction) {
        const action = menuActions.get(button.dataset.menuAction);
        if (action) action();
    } else if (button.dataset.level) {
        startLevel(Number(button.dataset.level));
    }
});
window.addEventListener("error", event => {
    document.getElementById("menu").style.display = "block";
    document.getElementById("title").textContent = "The game encountered an error";
    document.getElementById("description").textContent = event.message || "Check the browser console for details.";
});
document.getElementById("home").onclick = showLevels;
document.getElementById("pause").onclick = () => screen === "game" ? pause() : screen === "paused" ? resume() : null;
document.getElementById("invis").onclick = becomeInvisible;
document.getElementById("sword").onclick = swingSword;
const joystick = document.getElementById("joystick");
const joystickKnob = document.getElementById("joystickKnob");
let joystickPointer = null;
function clearTouchMovement() {
    touchKeys = {};
    joystickKnob.style.transform = "translate(-50%, -50%)";
}
function updateJoystick(event) {
    const rect = joystick.getBoundingClientRect();
    const radius = 32;
    let dx = event.clientX - (rect.left + rect.width / 2);
    let dy = event.clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(dx, dy);
    if (length > radius) {
        dx = dx / length * radius;
        dy = dy / length * radius;
    }
    joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    touchKeys.ArrowLeft = dx < -7;
    touchKeys.ArrowRight = dx > 7;
    touchKeys.ArrowUp = dy < -7;
    touchKeys.ArrowDown = dy > 7;
}
joystick.addEventListener("pointerdown", event => {
    event.preventDefault();
    joystickPointer = event.pointerId;
    joystick.setPointerCapture(event.pointerId);
    updateJoystick(event);
});
joystick.addEventListener("pointermove", event => {
    if (event.pointerId === joystickPointer) updateJoystick(event);
});
for (const eventName of ["pointerup", "pointercancel", "lostpointercapture"]) {
    joystick.addEventListener(eventName, event => {
        if (event.pointerId === joystickPointer) {
            joystickPointer = null;
            clearTouchMovement();
        }
    });
}
document.getElementById("touchInvis").onclick = becomeInvisible;
document.getElementById("touchSword").onclick = swingSword;
document.getElementById("touchPause").onclick = () => screen === "game" ? pause() : screen === "paused" ? resume() : null;
document.getElementById("touchHome").onclick = showLevels;
home();
