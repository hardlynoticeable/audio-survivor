export class Game {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.width = canvas.width = window.innerWidth;
        this.height = canvas.height = window.innerHeight;

        this.player = {
            x: this.width / 2,
            y: this.height / 2,
            radius: 30,
            currentNote: null
        };

        this.enemies = [];
        this.particles = [];
        this.score = 0;
        this.isRunning = false;

        this.lastTime = 0;
        this.spawnTimer = 0;
        this.spawnInterval = 1500; // ms (sped up from 2000)

        // Input & Mechanics
        this.inputNote = null;
        this.noteTimer = 0;
        this.requiredHoldTime = 500; // ms to charge a shot
        this.baseHoldTime = 250;


        this.maxHealth = 3;
        this.health = this.maxHealth;
        this.gameOver = false;

        this.health = this.maxHealth;
        this.gameOver = false;

        this.screenShake = 0; // Shake magnitude

        // Progression
        this.availableNotes = ["C", "E", "G"];
        this.progressionSteps = [
            { score: 30, note: "D" },
            { score: 70, note: "F" },
            { score: 120, note: "A" },
            { score: 180, note: "B" }
        ];
        this.nextProgressionIndex = 0;
        this.notification = { text: "", life: 0, opacity: 0 };

        window.addEventListener('resize', () => this.resize());
    }

    resize() {
        this.width = this.canvas.width = window.innerWidth;
        this.height = this.canvas.height = window.innerHeight;
        this.player.x = this.width / 2;
        this.player.y = this.height / 2;
    }

    start() {
        this.isRunning = true;
        this.gameOver = false;
        this.health = this.maxHealth;
        this.score = 0;
        this.enemies = [];
        this.inputNote = null;
        this.lastTime = performance.now();
        this.spawnTimer = 0;
        this.spawnInterval = 1500;

        // Reset Progression
        this.availableNotes = ["C", "E", "G"];
        this.nextProgressionIndex = 0;
        this.notification = { text: "", life: 0, opacity: 0 };

        this.loop();
    }

    setInput(note) {
        if (note !== this.inputNote) {
            this.inputNote = note;
            this.noteTimer = 0; // Reset charge if note changes or stops
        }
    }

    // Deprecated, use setInput
    handleAudioInput(pitchData) {
        if (pitchData && pitchData.note) {
            this.setInput(pitchData.note);
        } else {
            this.setInput(null);
        }
    }

    // Deprecated/Modified for debug
    handleKeyboardNote(note) {
        this.setInput(note);
    }

    checkCollisions(firedNote) {
        // "Shoot" mechanics
        if (!firedNote) return;

        let hitCount = 0;
        this.enemies.forEach((enemy) => {
            if (enemy.note === firedNote) {
                // Zap enemy
                enemy.markedForDeletion = true;
                this.score += 10;
                this.createExplosion(enemy.x, enemy.y, enemy.color);

                // Zap beam
                this.particles.push({
                    type: 'beam',
                    x1: this.player.x, y1: this.player.y,
                    x2: enemy.x, y2: enemy.y,
                    color: enemy.color,
                    life: 0.3
                });
                hitCount++;
            }
        });

        if (hitCount > 0) {
            // Screen shake or major visual feedback?
            // Visual shockwave
            this.particles.push({
                type: 'shockwave',
                x: this.player.x, y: this.player.y,
                color: '#fff',
                life: 0.5,
                size: 10
            });
        }
    }

    spawnEnemy() {
        // Filter out notes that are already on screen
        const existingNotes = new Set(this.enemies.map(e => e.note));

        // Only pick from currently UNLOCKED notes
        const candidates = this.availableNotes.filter(n => !existingNotes.has(n));

        if (candidates.length === 0) {
            // Screen (or scale) is full! Wait for player to clear some.
            return;
        }

        const note = candidates[Math.floor(Math.random() * candidates.length)];

        // Random position at edge
        let x, y;
        if (Math.random() < 0.5) {
            x = Math.random() < 0.5 ? -50 : this.width + 50;
            y = Math.random() * this.height;
        } else {
            x = Math.random() * this.width;
            y = Math.random() < 0.5 ? -50 : this.height + 50;
        }

        const noteColors = {
            "C": "hsl(0, 100%, 50%)",    // Red
            "D": "hsl(30, 100%, 50%)",   // Orange
            "E": "hsl(60, 100%, 50%)",   // Yellow
            "F": "hsl(120, 100%, 50%)",  // Green
            "G": "hsl(200, 100%, 50%)",  // Blue
            "A": "hsl(270, 100%, 50%)",  // Indigo
            "B": "hsl(300, 100%, 50%)"   // Violet
        };

        this.enemies.push({
            x, y,
            note,
            speed: 100 + (this.score * 0.1), // slightly faster base speed
            radius: 25,
            color: noteColors[note] || '#fff',
            markedForDeletion: false
        });
    }

    createExplosion(x, y, color) {
        for (let i = 0; i < 15; i++) {
            this.particles.push({
                type: 'spark',
                x, y,
                color,
                vx: (Math.random() - 0.5) * 8,
                vy: (Math.random() - 0.5) * 8,
                life: 1.0,
                size: Math.random() * 4 + 2
            });
        }
    }

    checkProgression() {
        if (this.nextProgressionIndex >= this.progressionSteps.length) return;

        const nextStep = this.progressionSteps[this.nextProgressionIndex];
        if (this.score >= nextStep.score) {
            this.availableNotes.push(nextStep.note);
            this.nextProgressionIndex++;
            this.showNotification(`NEW NOTE UNLOCKED: ${nextStep.note}`);

            // Visual fanfare
            this.createExplosion(this.player.x, this.player.y, '#fff');
        }
    }

    showNotification(text) {
        this.notification.text = text;
        this.notification.life = 3.0; // Seconds
        this.notification.opacity = 1.0;
    }

    update(deltaTime) {
        this.checkProgression();

        // Input Charge Logic
        if (this.inputNote) {
            this.noteTimer += deltaTime;

            // Fire!
            if (this.noteTimer >= this.requiredHoldTime) {
                this.player.currentNote = this.inputNote; // Flash visual
                this.checkCollisions(this.inputNote);
                this.noteTimer = 0; // Reset to pulse again
            } else {
                this.player.currentNote = null; // Not firing yet
            }
        } else {
            this.noteTimer = 0;
            this.player.currentNote = null;
        }

        // Difficulty scaling: Reduce hold time as score increases
        // Cap at 100ms
        this.requiredHoldTime = Math.max(100, this.baseHoldTime - (this.score * 0.5));

        // Spawn
        this.spawnTimer += deltaTime;
        if (this.spawnTimer > this.spawnInterval) {
            this.spawnEnemy();
            this.spawnTimer = 0;
            this.spawnInterval = Math.max(500, this.spawnInterval - 5);
        }

        // Enemies
        this.enemies.forEach(enemy => {
            const dx = this.player.x - enemy.x;
            const dy = this.player.y - enemy.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist > 0) {
                enemy.x += (dx / dist) * enemy.speed * (deltaTime / 1000);
                enemy.y += (dy / dist) * enemy.speed * (deltaTime / 1000);
            }

            if (dist < this.player.radius + enemy.radius) {
                enemy.markedForDeletion = true;
                this.takeDamage();
            }
        });

        this.enemies = this.enemies.filter(e => !e.markedForDeletion);

        // Shake decay
        if (this.screenShake > 0) {
            this.screenShake = Math.max(0, this.screenShake - deltaTime * 0.1);
        }

        // Particles
        this.particles.forEach(p => {
            if (p.type === 'spark') {
                p.x += p.vx;
                p.y += p.vy;
                p.life -= deltaTime / 1000 * 2;
            } else if (p.type === 'beam') {
                p.life -= deltaTime / 1000 * 5;
            } else if (p.type === 'shockwave') {
                p.life -= deltaTime / 1000 * 2;
                p.size += deltaTime * 0.1; // Expand
            }
        });
        this.particles = this.particles.filter(p => p.life > 0);

        // Notification decay
        if (this.notification.life > 0) {
            this.notification.life -= deltaTime / 1000;
        }
    }

    takeDamage() {
        this.health -= 1;
        this.screenShake = 20;

        // Red flash particle?
        this.particles.push({
            type: 'shockwave',
            x: this.player.x, y: this.player.y,
            color: '#f00',
            life: 0.8,
            size: 10
        });

        if (this.health <= 0) {
            this.gameOver = true;
            this.isRunning = false;
            // Notify main to show Game Over screen (we'll assume main polls or we dispatch event)
            window.dispatchEvent(new CustomEvent('gameover', { detail: { score: this.score } }));
        }
    }

    draw() {
        this.ctx.save();

        // Apply Screen Shake
        if (this.screenShake > 0) {
            const shakeX = (Math.random() - 0.5) * this.screenShake;
            const shakeY = (Math.random() - 0.5) * this.screenShake;
            this.ctx.translate(shakeX, shakeY);
        }

        // Clear the screen completely to prevent ghosting
        this.ctx.fillStyle = '#111';
        this.ctx.fillRect(0, 0, this.width, this.height);

        // Draw Particles
        this.particles.forEach(p => {
            this.ctx.globalAlpha = Math.max(0, p.life);

            if (p.type === 'spark') {
                this.ctx.beginPath();
                this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
                this.ctx.fillStyle = p.color;
                this.ctx.shadowBlur = 10;
                this.ctx.shadowColor = p.color;
                this.ctx.fill();
                this.ctx.shadowBlur = 0;
            } else if (p.type === 'beam') {
                this.ctx.beginPath();
                this.ctx.moveTo(p.x1, p.y1);
                this.ctx.lineTo(p.x2, p.y2);
                this.ctx.strokeStyle = p.color;
                this.ctx.lineWidth = 5 * p.life;
                this.ctx.shadowBlur = 20;
                this.ctx.shadowColor = p.color;
                this.ctx.stroke();
                this.ctx.shadowBlur = 0;
            } else if (p.type === 'shockwave') {
                this.ctx.beginPath();
                this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
                this.ctx.strokeStyle = p.color;
                this.ctx.lineWidth = 3 * p.life;
                this.ctx.stroke();
            }

            this.ctx.globalAlpha = 1.0;
        });

        // Draw Enemies
        this.enemies.forEach(enemy => {
            this.ctx.beginPath();
            this.ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
            this.ctx.fillStyle = '#000'; // Center
            this.ctx.fill();

            this.ctx.lineWidth = 3;
            this.ctx.strokeStyle = enemy.color;
            this.ctx.shadowBlur = 15;
            this.ctx.shadowColor = enemy.color;
            this.ctx.stroke();
            this.ctx.shadowBlur = 0;

            this.ctx.fillStyle = enemy.color;
            this.ctx.font = 'bold 20px monospace';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(enemy.note, enemy.x, enemy.y);
        });

        // Draw Player
        // Pulse effect
        const pulse = Math.sin(performance.now() / 200) * 5;
        this.ctx.beginPath();
        this.ctx.arc(this.player.x, this.player.y, this.player.radius + pulse, 0, Math.PI * 2);
        this.ctx.fillStyle = this.player.currentNote ? '#fff' : '#222';
        this.ctx.fill();

        this.ctx.lineWidth = 4;
        this.ctx.strokeStyle = this.player.currentNote ? '#0ff' : '#666';
        this.ctx.shadowBlur = this.player.currentNote ? 30 : 0;
        this.ctx.shadowColor = '#0ff';
        this.ctx.stroke();
        this.ctx.shadowBlur = 0;

        // Draw Charge Indicator
        if (this.inputNote && this.noteTimer > 0) {
            const ratio = Math.min(1, this.noteTimer / this.requiredHoldTime);
            this.ctx.beginPath();
            this.ctx.arc(this.player.x, this.player.y, this.player.radius + 15 + pulse, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * ratio));
            this.ctx.strokeStyle = '#0f0';
            this.ctx.lineWidth = 5;
            this.ctx.stroke();

            // Show note being charged
            this.ctx.fillStyle = '#fff';
            this.ctx.font = 'bold 24px sans-serif';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(this.inputNote, this.player.x, this.player.y);
        } else if (this.player.currentNote) {
            // Just fired
            this.ctx.fillStyle = '#000';
            this.ctx.font = 'bold 24px sans-serif';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(this.player.currentNote, this.player.x, this.player.y);
        }

        // HUD
        this.ctx.fillStyle = '#fff';
        this.ctx.font = '24px sans-serif';
        this.ctx.textAlign = 'left';
        this.ctx.fillText(`Score: ${this.score}`, 20, 40);

        // Health
        const hearts = "❤️".repeat(Math.max(0, this.health));
        this.ctx.fillText(`Health: ${hearts}`, 20, 80);

        // Notification
        if (this.notification.life > 0) {
            this.ctx.save();
            this.ctx.globalAlpha = Math.min(1, this.notification.life);
            this.ctx.fillStyle = '#ffff00';
            this.ctx.font = 'bold 40px sans-serif';
            this.ctx.textAlign = 'center';
            this.ctx.shadowBlur = 20;
            this.ctx.shadowColor = '#ffff00';
            this.ctx.fillText(this.notification.text, this.width / 2, this.height * 0.2);
            this.ctx.restore();
        }

        this.ctx.restore();
    }

    loop() {
        if (!this.isRunning) return;

        try {
            const now = performance.now();
            const deltaTime = now - this.lastTime;
            this.lastTime = now;

            this.update(deltaTime);
            this.draw();

            requestAnimationFrame(() => this.loop());
        } catch (e) {
            console.error("Game Loop Error:", e);
            this.isRunning = false;
            // Draw error to canvas for visibility
            this.ctx.fillStyle = 'rgba(0,0,0,0.8)';
            this.ctx.fillRect(0, 0, this.width, this.height);
            this.ctx.fillStyle = '#f00';
            this.ctx.font = '20px monospace';
            this.ctx.textAlign = 'left';
            this.ctx.fillText(`Error: ${e.message}`, 50, 50);
            this.ctx.fillText(`See console for details`, 50, 80);
        }
    }
}
