import React, { useRef, useEffect, useState, useImperativeHandle, forwardRef } from 'react';
import { GameState, GameStats, Obstacle, Coin, Particle, FloatingText } from '../types';
import { synth } from '../lib/synth';

export interface GameCanvasHandles {
  jump: () => void;
  duck: (isDucking: boolean) => void;
  restart: () => void;
  setMute: (mute: boolean) => void;
  isMuted: () => boolean;
}

interface RetroGameCanvasProps {
  onStatsChange?: (stats: GameStats) => void;
  onGameStateChange?: (state: GameState) => void;
}

// Fixed game canvas size for internal physics calculations
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 300;
const GROUND_Y = CANVAS_HEIGHT - 40;

export const RetroGameCanvas = forwardRef<GameCanvasHandles, RetroGameCanvasProps>(
  ({ onStatsChange, onGameStateChange }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    // Game stats
    const [score, setScore] = useState<number>(0);
    const [highScore, setHighScore] = useState<number>(() => {
      const saved = localStorage.getItem('teachable_high_score');
      return saved ? parseInt(saved, 10) : 0;
    });
    const [coins, setCoins] = useState<number>(0);
    const [gameState, setGameState] = useState<GameState>(GameState.START_SCREEN);
    const [isMutedState, setIsMutedState] = useState<boolean>(false);

    // Use refs for full game state to avoid stale closure issues in requestAnimationFrame
    const stateRef = useRef({
      gameState: GameState.START_SCREEN,
      score: 0,
      highScore: 0,
      coins: 0,
      gameSpeed: 5.5,
      distance: 0,
      multiplier: 1,

      // Player properties
      player: {
        x: 80,
        y: GROUND_Y - 48,
        width: 32,
        height: 48,
        vy: 0,
        isJumping: false,
        isDoubleJumping: false,
        isDucking: false,
        jumpTimer: 0,
        runFrame: 0,
        runFrameTimer: 0,
        blinkTimer: 0,
        isEyeBlinking: false,
      },

      // Lists of active entities
      obstacles: [] as Obstacle[],
      coinsList: [] as Coin[],
      particles: [] as Particle[],
      floatingTexts: [] as FloatingText[],

      // Counters and helpers
      nextObstacleId: 1,
      nextCoinId: 1,
      nextFloatId: 1,
      obstacleSpawnTimer: 0,
      coinSpawnTimer: 40,
      gameTime: 0,
      skyTime: 0,
      colorCycleProgress: 0, // Day-to-night transitions
    });

    // Helper to sync local React State with Engine state
    const updateReactScores = () => {
      const s = stateRef.current;
      setScore(Math.floor(s.score));
      setCoins(s.coins);
      if (s.score > s.highScore) {
        s.highScore = Math.floor(s.score);
        setHighScore(s.highScore);
        localStorage.setItem('teachable_high_score', s.highScore.toString());
      }

      onStatsChange?.({
        score: Math.floor(s.score),
        highScore: s.highScore,
        coins: s.coins,
        distance: Math.floor(s.distance),
        multiplier: s.multiplier,
      });
    };

    // Helper to spawn floating text animations over the character or obstacles
    const spawnFloatingText = (x: number, y: number, text: string, color: string = '#F59E0B') => {
      const s = stateRef.current;
      s.floatingTexts.push({
        id: s.nextFloatId++,
        x,
        y,
        text,
        color,
        alpha: 1.0,
        vy: -1.5,
        life: 60, // 60 frames lifetime
      });
    };

    // Create custom particle bursts
    const createParticleBurst = (
      x: number,
      y: number,
      count: number,
      color: string,
      speedRange: number = 3,
      shape: 'square' | 'circle' = 'square'
    ) => {
      const ps = stateRef.current.particles;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * speedRange + 1;
        ps.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (Math.random() * 1.5), // Bias slightly upward
          size: Math.random() * 4 + 2,
          color,
          alpha: 1.0,
          decay: Math.random() * 0.02 + 0.015,
          shape,
        });
      }
    };

    // Trigger player jump imperative command
    const jump = () => {
      const s = stateRef.current;
      if (s.gameState !== GameState.PLAYING) {
        if (s.gameState === GameState.START_SCREEN) {
          startGame();
        }
        return;
      }

      const p = s.player;
      if (!p.isJumping) {
        // First jump
        p.vy = -12.5;
        p.isJumping = true;
        p.isDucking = false;
        synth.playJump();
        createParticleBurst(p.x + p.width/2, p.y + p.height, 8, '#94A3B8');
        spawnFloatingText(p.x, p.y - 15, 'JUMP!', '#60A5FA');
      } else if (!p.isDoubleJumping) {
        // Double jump
        p.vy = -10.5;
        p.isDoubleJumping = true;
        p.isDucking = false;
        synth.playDoubleJump();
        createParticleBurst(p.x + p.width/2, p.y + p.height/2, 12, '#38BDF8', 4, 'circle');
        spawnFloatingText(p.x, p.y - 15, 'DOUBLE!', '#38BDF8');
      }
    };

    // Trigger player duck
    const duck = (isDucking: boolean) => {
      const s = stateRef.current;
      if (s.gameState !== GameState.PLAYING) return;
      
      const p = s.player;
      if (isDucking) {
        if (!p.isDucking) {
          p.isDucking = true;
          // Apply horizontal squeeze: visually crouching
          if (!p.isJumping) {
            p.y = GROUND_Y - 24;
            p.height = 24;
            // Spawn rapid dust puffs
            createParticleBurst(p.x + p.width/2, GROUND_Y, 3, '#94A3B8');
          }
        }
      } else {
        if (p.isDucking) {
          p.isDucking = false;
          // Restore normal sizing
          p.y = GROUND_Y - 48;
          p.height = 48;
        }
      }
    };

    // Expose handlers to external triggers
    useImperativeHandle(ref, () => ({
      jump,
      duck: (isDucking: boolean) => {
        duck(isDucking);
      },
      restart: () => {
        if (stateRef.current.gameState === GameState.GAME_OVER) {
          startGame();
        }
      },
      setMute: (mute: boolean) => {
        setIsMutedState(mute);
        synth.setMute(mute);
      },
      isMuted: () => {
        return synth.isMuted();
      }
    }));

    // Start a new run
    const startGame = () => {
      const s = stateRef.current;
      s.gameState = GameState.PLAYING;
      s.score = 0;
      s.coins = 0;
      s.distance = 0;
      s.gameSpeed = 5.5;
      s.gameTime = 0;
      s.obstacles = [];
      s.coinsList = [];
      s.particles = [];
      s.floatingTexts = [];
      s.obstacleSpawnTimer = 80; // Buffer for starter play

      // Player reset
      s.player.y = GROUND_Y - 48;
      s.player.height = 48;
      s.player.vy = 0;
      s.player.isJumping = false;
      s.player.isDoubleJumping = false;
      s.player.isDucking = false;
      
      setGameState(GameState.PLAYING);
      onGameStateChange?.(GameState.PLAYING);
      updateReactScores();
      synth.setMute(isMutedState);
      spawnFloatingText(400, 100, 'GO GO GO!', '#4ADE80');
    };

    // Game Over event
    const handleGameOver = () => {
      const s = stateRef.current;
      s.gameState = GameState.GAME_OVER;
      setGameState(GameState.GAME_OVER);
      onGameStateChange?.(GameState.GAME_OVER);
      
      // Explosion particles over player location
      createParticleBurst(s.player.x + 16, s.player.y + 24, 25, '#EF4444', 5);
      createParticleBurst(s.player.x + 16, s.player.y + 24, 15, '#F97316', 3);
      
      synth.playGameOver();

      // Check if this was a new high score celebratory chime sound
      if (Math.floor(s.score) > highScore) {
        setTimeout(() => {
          synth.playHighScore();
          spawnFloatingText(s.player.x, 60, 'NEW HIGH SCORE!', '#FBBF24');
        }, 600);
      }

      updateReactScores();
    };

    // Keyboard handlers
    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.repeat) return; // Prevent key repeat trigger issues
        
        if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          e.preventDefault();
          if (stateRef.current.gameState === GameState.START_SCREEN) {
            startGame();
          } else if (stateRef.current.gameState === GameState.GAME_OVER) {
            startGame();
          } else {
            jump();
          }
        } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
          e.preventDefault();
          duck(true);
        }
      };

      const handleKeyUp = (e: KeyboardEvent) => {
        if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
          duck(false);
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);
      return () => {
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
      };
    }, [highScore, isMutedState]);

    const handleCanvasClick = () => {
      const s = stateRef.current;
      if (s.gameState === GameState.START_SCREEN || s.gameState === GameState.GAME_OVER) {
        startGame();
      } else {
        jump();
      }
    };

    // Main running Game loop engine
    useEffect(() => {
      let animId: number;
      const ctx = canvasRef.current?.getContext('2d');
      if (!ctx) return;

      const updateAndRender = () => {
        const s = stateRef.current;
        s.gameTime++;
        s.skyTime += 0.5;

        // --- PHYSICS & LOGIC UPDATE ---
        if (s.gameState === GameState.PLAYING) {
          // Accelerate game speed slowly
          s.gameSpeed = 5.5 + Math.min(s.score / 600, 7.5);
          s.score += 0.15 * s.multiplier; // Standard speed tick score
          s.distance += s.gameSpeed * 0.05;

          // Double score multiplier when running super fast
          if (s.gameSpeed > 9.5) {
            s.multiplier = 2;
          } else {
            s.multiplier = 1;
          }

          // Trigger continuous day/night tracking
          s.colorCycleProgress = (Math.floor(s.score / 1200) % 2 === 1) 
            ? Math.min(s.colorCycleProgress + 0.01, 1) 
            : Math.max(s.colorCycleProgress - 0.01, 0);

          // Update player jumps
          const p = s.player;
          if (p.isJumping) {
            p.vy += 0.55; // Gravity pull
            p.y += p.vy;

            // If visually ducking in mid-air, lower height but retain coordinates
            if (p.isDucking) {
              p.height = 24;
            } else {
              p.height = 48;
            }

            // Hit ground collision checking
            if (p.y >= GROUND_Y - p.height) {
              p.y = GROUND_Y - p.height;
              p.vy = 0;
              p.isJumping = false;
              p.isDoubleJumping = false;
              // Spawn impact ground particles
              createParticleBurst(p.x + p.width/2, GROUND_Y, 6, '#94A3B8');
            }
          } else {
            // Standard running cycle
            p.runFrameTimer++;
            if (p.runFrameTimer >= Math.max(2, 6 - Math.floor(s.gameSpeed / 2))) {
              p.runFrame = (p.runFrame + 1) % 4;
              p.runFrameTimer = 0;
              // Puff running dust behind character
              if (Math.random() < 0.4) {
                s.particles.push({
                  x: p.x + 2,
                  y: GROUND_Y - 4,
                  vx: -(Math.random() * s.gameSpeed * 0.4 + 1.2),
                  vy: -Math.random() * 1.5,
                  size: Math.random() * 3 + 1.5,
                  color: '#94A3B8',
                  alpha: 0.6,
                  decay: 0.025,
                  shape: 'square',
                });
              }
            }
          }

          // Random blinking cycle for cute facial expressions
          p.blinkTimer++;
          if (p.isEyeBlinking) {
            if (p.blinkTimer > 6) {
              p.isEyeBlinking = false;
              p.blinkTimer = 0;
            }
          } else {
            if (p.blinkTimer > 180 + Math.random() * 120) {
              p.isEyeBlinking = true;
              p.blinkTimer = 0;
            }
          }

          // --- COIN COLLECTIBLES GENERATOR ---
          s.coinSpawnTimer--;
          if (s.coinSpawnTimer <= 0) {
            s.coinSpawnTimer = 65 + Math.random() * 90;
            // Spawn single or neat double chains of coins
            const count = Math.random() < 0.35 ? 2 : 1;
            const cy = Math.random() < 0.5 
              ? GROUND_Y - 30   // Low coin
              : GROUND_Y - 85;  // High coin

            for (let i = 0; i < count; i++) {
              s.coinsList.push({
                id: s.nextCoinId++,
                x: CANVAS_WIDTH + (i * 35),
                y: cy,
                width: 14,
                height: 14,
                collected: false,
                frame: 0,
                frameTimer: 0,
                bounceY: 0,
              });
            }
          }

          // Update coins
          s.coinsList.forEach(coin => {
            coin.x -= s.gameSpeed;
            // Animated coin rotation
            coin.frameTimer++;
            if (coin.frameTimer > 6) {
              coin.frame = (coin.frame + 1) % 4;
              coin.frameTimer = 0;
            }
            // Gentle visual floating bounce
            coin.bounceY = Math.sin(s.gameTime * 0.08 + coin.id) * 3;
          });

          // Filter offscreen coins
          s.coinsList = s.coinsList.filter(coin => coin.x > -40);

          // --- OBSTACLE GENERATOR ---
          s.obstacleSpawnTimer--;
          if (s.obstacleSpawnTimer <= 0) {
            // Buffer to prevent spawning an obstacle instantly on top of another
            s.obstacleSpawnTimer = 75 + Math.random() * 80 - Math.min(s.score / 200, 25);
            
            // Choose obstacle pattern
            const rand = Math.random();
            let obType: 'cactus_small' | 'cactus_double' | 'cactus_tall' | 'bird' = 'cactus_small';
            let obWidth = 20;
            let obHeight = 36;
            let obY = GROUND_Y - 36;

            if (s.score > 800 && rand < 0.28) {
              // Spawn winged flying monster
              obType = 'bird';
              obWidth = 28;
              obHeight = 22;
              // Flying bird occurs at three possible elevation heights:
              const heightRand = Math.random();
              if (heightRand < 0.35) {
                obY = GROUND_Y - 18; // Very low height, must jump over
              } else if (heightRand < 0.7) {
                obY = GROUND_Y - 48; // Medium height, must duck!
              } else {
                obY = GROUND_Y - 80; // High height, can run under safely
              }
            } else if (rand < 0.5) {
              obType = 'cactus_double';
              obWidth = 34;
              obHeight = 36;
              obY = GROUND_Y - 36;
            } else if (rand < 0.72) {
              obType = 'cactus_tall';
              obWidth = 22;
              obHeight = 44;
              obY = GROUND_Y - 44;
            }

            s.obstacles.push({
              id: s.nextObstacleId++,
              x: CANVAS_WIDTH,
              y: obY,
              width: obWidth,
              height: obHeight,
              type: obType,
              speedFactor: obType === 'bird' ? 1.2 : 1.0,
              frame: 0,
              frameTimer: 0,
            });
          }

          // Update obstacles
          s.obstacles.forEach(ob => {
            ob.x -= s.gameSpeed * ob.speedFactor;

            // Flap bird wings
            if (ob.type === 'bird') {
              ob.frameTimer++;
              if (ob.frameTimer >= 8) {
                ob.frame = (ob.frame + 1) % 2;
                ob.frameTimer = 0;
              }
            }
          });

          // Filter offscreen obstacles
          s.obstacles = s.obstacles.filter(ob => ob.x > -50);

          // --- RECTANGULAR COLLISION HIT DETECTOR ---
          // Shrink real hitboxes slightly to make jumps feel crisp, fair, and extremely enjoyable of play
          const playerHitbox = {
            x: p.x + 4,
            y: p.y + 4,
            w: p.width - 8,
            h: p.height - 6,
          };

          // Ground obstacle collisions
          for (const ob of s.obstacles) {
            const obHitbox = {
              x: ob.x + 3,
              y: ob.y + 3,
              w: ob.width - 6,
              h: ob.height - 4,
            };

            if (
              playerHitbox.x < obHitbox.x + obHitbox.w &&
              playerHitbox.x + playerHitbox.w > obHitbox.x &&
              playerHitbox.y < obHitbox.y + obHitbox.h &&
              playerHitbox.y + playerHitbox.h > obHitbox.y
            ) {
              // COLLISION EVENT DETECTED!
              handleGameOver();
              break;
            }
          }

          // Coin collector collisions
          for (const coin of s.coinsList) {
            if (coin.collected) continue;

            const coinHitbox = {
              x: coin.x,
              y: coin.y + coin.bounceY,
              w: coin.width,
              h: coin.height,
            };

            if (
              playerHitbox.x < coinHitbox.x + coinHitbox.w &&
              playerHitbox.x + playerHitbox.w > coinHitbox.x &&
              playerHitbox.y < coinHitbox.y + coinHitbox.h &&
              playerHitbox.y + playerHitbox.h > coinHitbox.y
            ) {
              // Collected Coin!
              coin.collected = true;
              s.coins++;
              s.score += 25; // Score bonus per coin collected!
              synth.playCoin();
              
              // Sparkle yellow particles on target coin location
              createParticleBurst(coin.x + 7, coin.y + 7 + coin.bounceY, 10, '#F59E0B', 2.5);
              spawnFloatingText(coin.x, coin.y - 10, '+25 PTS', '#FBBF24');
            }
          }

          // Clear out fully collected coins
          s.coinsList = s.coinsList.filter(c => !c.collected);

          // Update high scores periodically in React UI
          if (s.gameTime % 25 === 0) {
            updateReactScores();
          }
        }

        // --- GENERAL TRANSIENT RENDERING ENTITIES ---
        // Update particles
        s.particles.forEach(p => {
          p.x += p.vx;
          p.y += p.vy;
          p.alpha -= p.decay;
        });
        s.particles = s.particles.filter(p => p.alpha > 0);

        // Update floating scores
        s.floatingTexts.forEach(t => {
          t.y += t.vy;
          t.life--;
          t.alpha = Math.max(0, t.life / 60);
        });
        s.floatingTexts = s.floatingTexts.filter(t => t.life > 0);


        // ==========================================
        // --- CANVAS PROCEDURAL PIXEL RENDERING ---
        // ==========================================
        
        // 1. Clear & Draw Parallax Sky background
        // Transition colors from Slate Day (#1E293B -> #0F172A)
        const dayColor = { r: 30, g: 41, b: 59 };
        const nightColor = { r: 15, g: 23, b: 42 };
        const rColor = Math.floor(dayColor.r * (1 - s.colorCycleProgress) + nightColor.r * s.colorCycleProgress);
        const gColor = Math.floor(dayColor.g * (1 - s.colorCycleProgress) + nightColor.g * s.colorCycleProgress);
        const bColor = Math.floor(dayColor.b * (1 - s.colorCycleProgress) + nightColor.b * s.colorCycleProgress);
        ctx.fillStyle = `rgb(${rColor}, ${gColor}, ${bColor})`;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

        // Draw parallax background stars/nebula inside night phase
        if (s.colorCycleProgress > 0.15) {
          ctx.save();
          ctx.globalAlpha = s.colorCycleProgress;
          ctx.fillStyle = '#FFFFFF';
          const starsOffsets = [
            { x: 120, y: 40 }, { x: 340, y: 65 }, { x: 580, y: 25 },
            { x: 740, y: 70 }, { x: 50, y: 90 }, { x: 210, y: 110 },
            { x: 450, y: 80 }, { x: 670, y: 120 }
          ];
          starsOffsets.forEach((star, idx) => {
            const sx = (star.x - s.skyTime * 0.12) % CANVAS_WIDTH;
            const adjustedX = sx < 0 ? sx + CANVAS_WIDTH : sx;
            // Draw pixel star cross
            ctx.fillRect(adjustedX, star.y, 2, 2);
            if (idx % 3 === 0) {
              ctx.fillRect(adjustedX - 2, star.y, 6, 1);
              ctx.fillRect(adjustedX, star.y - 2, 1, 6);
            }
          });
          ctx.restore();
        }

        // Draw rolling custom pixelated clouds
        ctx.fillStyle = s.colorCycleProgress > 0.5 ? 'rgba(51, 65, 85, 0.45)' : 'rgba(148, 163, 184, 0.28)';
        const cloudPositions = [
          { x: 150, y: 45, w: 55 },
          { x: 450, y: 25, w: 75 },
          { x: 700, y: 55, w: 60 }
        ];
        cloudPositions.forEach(c => {
          const cx = (c.x - s.skyTime * 0.35) % (CANVAS_WIDTH + 140);
          const adjustedX = cx < 0 ? cx + CANVAS_WIDTH + 140 - 70 : cx - 70;
          // Render a retro cloud bento box style
          ctx.fillRect(adjustedX, c.y, c.w, 14);
          ctx.fillRect(adjustedX + 10, c.y - 8, c.w - 20, 8);
          ctx.fillRect(adjustedX + 18, c.y + 14, c.w - 30, 6);
        });

        // 2. Parallax Distant Silhouette Rocky Mountain Ranges
        ctx.fillStyle = s.colorCycleProgress > 0.5 ? '#1E293B' : '#334155';
        for (let i = 0; i < 4; i++) {
          const mWidth = 240;
          const mx = (i * 240 - s.skyTime * 0.65) % (CANVAS_WIDTH + mWidth);
          const adjustedX = mx < 0 ? mx + CANVAS_WIDTH + mWidth - 120 : mx - 120;
          // Procedural mountain peak spikes
          ctx.beginPath();
          ctx.moveTo(adjustedX, GROUND_Y);
          ctx.lineTo(adjustedX + mWidth / 2, GROUND_Y - 60);
          ctx.lineTo(adjustedX + mWidth, GROUND_Y);
          ctx.closePath();
          ctx.fill();
        }

        // 3. Draw Solid 8-bit Ground Plate
        ctx.fillStyle = '#475569'; // Darker steel blue border
        ctx.fillRect(0, GROUND_Y, CANVAS_WIDTH, 4);
        ctx.fillStyle = '#334155'; // Ground inside plate fill
        ctx.fillRect(0, GROUND_Y + 4, CANVAS_WIDTH, CANVAS_HEIGHT - GROUND_Y - 4);

        // Ground gravel details scrolling left sideways
        ctx.fillStyle = '#1E293B';
        for (let i = 0; i < 15; i++) {
          const gx = (i * 70 - (s.gameState === GameState.PLAYING ? s.distance * 1.5 : 0)) % CANVAS_WIDTH;
          const adjustedX = gx < 0 ? gx + CANVAS_WIDTH : gx;
          ctx.fillRect(adjustedX, GROUND_Y + 12, 6, 2);
          ctx.fillRect(adjustedX + 25, GROUND_Y + 22, 10, 2);
          ctx.fillRect(adjustedX + 10, GROUND_Y + 24, 3, 2);
        }

        // 4. Render Active Coins list
        s.coinsList.forEach(coin => {
          ctx.save();
          ctx.fillStyle = '#FBBF24'; // Yellow Gold base
          const cx = Math.floor(coin.x);
          const cy = Math.floor(coin.y + coin.bounceY);

          // Draw rotating pixel circle
          if (coin.frame === 0) {
            // Full circle shape
            ctx.fillRect(cx + 3, cy, 8, 14);
            ctx.fillRect(cx, cy + 3, 14, 8);
            // Highlight
            ctx.fillStyle = '#FEF08A';
            ctx.fillRect(cx + 3, cy + 3, 3, 3);
          } else if (coin.frame === 1) {
            // Slightly squeezed
            ctx.fillRect(cx + 3, cy, 6, 14);
            ctx.fillRect(cx + 1, cy + 3, 10, 8);
          } else if (coin.frame === 2) {
            // Line profile
            ctx.fillRect(cx + 5, cy, 4, 14);
            ctx.fillRect(cx + 4, cy + 4, 6, 6);
          } else {
            // Flipped back full shape
            ctx.fillRect(cx + 3, cy, 8, 14);
            ctx.fillRect(cx, cy + 3, 14, 8);
          }
          ctx.restore();
        });

        // 5. Render Scrolling Obstacles
        s.obstacles.forEach(ob => {
          ctx.save();
          const ox = Math.floor(ob.x);
          const oy = Math.floor(ob.y);

          if (ob.type === 'cactus_small') {
            // Small Cactus procedural drawing
            ctx.fillStyle = '#22C55E'; // Vibrant emerald
            ctx.fillRect(ox + 7, oy, 6, 36); // Main trunk
            ctx.fillRect(ox + 1, oy + 10, 4, 14); // Left arm
            ctx.fillRect(ox + 1, oy + 20, 6, 4); 
            ctx.fillRect(ox + 15, oy + 6, 4, 14); // Right arm
            ctx.fillRect(ox + 11, oy + 16, 6, 4);
            // Soil base line
            ctx.fillStyle = '#15803D';
            ctx.fillRect(ox + 2, oy + 32, 16, 4);
          } else if (ob.type === 'cactus_double') {
            // Double cactus combo
            ctx.fillStyle = '#10B981';
            // First cactus
            ctx.fillRect(ox + 4, oy, 5, 36);
            ctx.fillRect(ox, oy + 12, 4, 10);
            ctx.fillRect(ox, oy + 18, 4, 4);
            // Second smaller cactus sticking together
            ctx.fillRect(ox + 17, oy + 10, 5, 26);
            ctx.fillRect(ox + 25, oy + 18, 4, 8);
            ctx.fillRect(ox + 21, oy + 22, 5, 4);
            // Highlight
            ctx.fillStyle = '#0F766E';
            ctx.fillRect(ox + 2, oy + 33, 26, 3);
          } else if (ob.type === 'cactus_tall') {
            // Huge single threat cactus
            ctx.fillStyle = '#16A34A';
            ctx.fillRect(ox + 8, oy, 7, 44); // Main trunk
            ctx.fillRect(ox + 1, oy + 14, 4, 16); // Lower left arm
            ctx.fillRect(ox + 1, oy + 26, 7, 4);
            ctx.fillRect(ox + 17, oy + 8, 4, 18); // Upper right arm
            ctx.fillRect(ox + 11, oy + 22, 6, 4);
          } else if (ob.type === 'bird') {
            // Animated winged aerial monster
            ctx.fillStyle = '#F43F5E'; // Cyber Pink pterodactyl aviator
            // Drawing body
            ctx.fillRect(ox + 4, oy + 6, 20, 8); // main body torso
            ctx.fillStyle = '#FDA4AF';
            ctx.fillRect(ox + 24, oy + 4, 6, 4); // beak nose looking forward
            ctx.fillStyle = '#F43F5E';

            // Swap wing position according flap render state
            if (ob.frame === 0) {
              // Wing point facing UP
              ctx.fillRect(ox + 10, oy, 5, 8);
              ctx.fillRect(ox + 14, oy - 6, 4, 8);
              ctx.fillRect(ox + 18, oy - 12, 4, 8);
            } else {
              // Wing point facing DOWN
              ctx.fillRect(ox + 10, oy + 12, 5, 8);
              ctx.fillRect(ox + 14, oy + 18, 4, 8);
              ctx.fillRect(ox + 18, oy + 24, 4, 6);
            }
            // Beady threat pixel eye
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(ox + 21, oy + 6, 2, 2);
          }
          ctx.restore();
        });

        // 6. Render Cute Animated Player Pixel Dino Character!
        ctx.save();
        const p = s.player;
        const px = Math.floor(p.x);
        const py = Math.floor(p.y);

        // Character theme details: Neon cyan robotic Dino explorer
        ctx.fillStyle = '#06B6D4'; // Primary cyan body

        if (p.isDucking) {
          // --- RENDER CROUCHED/DUCKING PLAYER ---
          // Main flat torso layout
          ctx.fillRect(px, py + 4, 42, 16);
          // Legs sliding backward
          ctx.fillStyle = '#0891B2';
          if (s.gameTime % 8 < 4) {
            ctx.fillRect(px + 6, py + 20, 6, 4);
            ctx.fillRect(px + 28, py + 20, 6, 4);
          } else {
            ctx.fillRect(px + 12, py + 20, 6, 4);
            ctx.fillRect(px + 22, py + 20, 6, 4);
          }
          // Face peering ahead
          ctx.fillStyle = '#06B6D4';
          ctx.fillRect(px + 30, py, 14, 10);
          ctx.fillRect(px + 38, py + 10, 6, 4); // snout nose

          // Big anime look ocular lens eye
          ctx.fillStyle = p.isEyeBlinking ? '#0891B2' : '#FFFFFF';
          ctx.fillRect(px + 34, py + 2, 4, 4);
        } else {
          // --- RENDER STANDING/RUNNING/JUMPING PLAYER ---
          // Tail sticking back
          ctx.fillRect(px, py + 16, 6, 12);
          ctx.fillRect(px + 4, py + 14, 4, 12);

          // Full rounded dino torso box
          ctx.fillRect(px + 6, py + 12, 18, 22);

          // Head looking up-forward
          ctx.fillRect(px + 12, py, 18, 14);
          ctx.fillRect(px + 24, py + 8, 8, 6); // Snout nose

          // Helmet accessory (Pilot hat or headphones crown)
          ctx.fillStyle = '#F59E0B'; // Gold amber pilot helmet
          ctx.fillRect(px + 10, py - 4, 20, 4);
          ctx.fillRect(px + 10, py, 4, 14); // side goggles strap
          ctx.fillStyle = '#06B6D4'; // back to normal skin

          // Big anime beady eye
          ctx.fillStyle = p.isEyeBlinking ? '#0891B2' : '#FFFFFF';
          ctx.fillRect(px + 22, py + 3, 4, 5);
          ctx.fillStyle = '#0E7490';
          if (!p.isEyeBlinking) {
            ctx.fillRect(px + 24, py + 4, 2, 3); // dark pupil shading
          }

          // Small moving arms details
          ctx.fillStyle = '#22D3EE';
          ctx.fillRect(px + 20, py + 18, 6, 4);

          // Legs swap frames logic
          ctx.fillStyle = '#0891B2';
          if (p.isJumping) {
            // Legs stretched floating down
            ctx.fillRect(px + 8, py + 34, 4, 10);
            ctx.fillRect(px + 18, py + 34, 4, 10);
          } else {
            // Standard leg cycling animations (4 frames)
            if (p.runFrame === 0) {
              ctx.fillRect(px + 8, py + 34, 4, 10); // Leg 1 straight down
              ctx.fillRect(px + 18, py + 34, 6, 6);  // Leg 2 bent high
            } else if (p.runFrame === 1) {
              ctx.fillRect(px + 8, py + 34, 6, 6);   // Bent
              ctx.fillRect(px + 18, py + 34, 4, 10); // Straight down
            } else if (p.runFrame === 2) {
              ctx.fillRect(px + 10, py + 34, 4, 10);
              ctx.fillRect(px + 16, py + 34, 4, 8);
            } else {
              ctx.fillRect(px + 6, py + 34, 4, 8);
              ctx.fillRect(px + 20, py + 34, 4, 10);
            }
          }
        }
        ctx.restore();

        // 7. Render Sparkle Particles FX
        s.particles.forEach(p => {
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          if (p.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
          }
          ctx.restore();
        });

        // 8. Render Floating HUD Texts
        s.floatingTexts.forEach(t => {
          ctx.save();
          ctx.globalAlpha = t.alpha;
          ctx.fillStyle = t.color;
          ctx.font = 'bold 10px "JetBrains Mono", "Courier New", monospace';
          ctx.fillText(t.text, t.x, t.y);
          ctx.restore();
        });

        // 9. Overlay Screens when not in PLAYING loop
        if (s.gameState === GameState.START_SCREEN) {
          // Semi-transparent overlay with elegant retro tint
          ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

          // Beautiful large game logo
          ctx.fillStyle = '#67E8F9';
          ctx.font = 'bold 24px "Inter", "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('TEACHABLE PIXEL RUNNER', CANVAS_WIDTH / 2, 90);

          // Subtitle description instruction
          ctx.fillStyle = '#E2E8F0';
          ctx.font = '12px "JetBrains Mono", monospace';
          ctx.fillText('⚡ DRIVEN BY GOOGLE TEACHABLE MACHINE ⚡', CANVAS_WIDTH / 2, 125);

          // Action calls pulsing visual effect
          const pulse = Math.abs(Math.sin(s.gameTime * 0.05));
          ctx.globalAlpha = 0.5 + pulse * 0.5;
          ctx.fillStyle = '#FBBF24';
          ctx.font = 'bold 13px "JetBrains Mono", monospace';
          ctx.fillText('PRESS SPACEBAR / UP-ARROW OR JUMP POSE TO START!', CANVAS_WIDTH / 2, 175);
          ctx.globalAlpha = 1.0;

          // Fallback instructions
          ctx.fillStyle = '#94A3B8';
          ctx.font = '10px "JetBrains Mono", monospace';
          ctx.fillText('Alternate controls: Tap Screen to JUMP | Hold S or arrow-down to DUCK', CANVAS_WIDTH / 2, 235);
        } else if (s.gameState === GameState.GAME_OVER) {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.15)'; // Gentle red visual tint
          ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

          ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
          ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

          // Headings display
          ctx.fillStyle = '#EF4444';
          ctx.font = 'bold 28px "Inter", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('GAME OVER', CANVAS_WIDTH / 2, 95);

          ctx.fillStyle = '#F1F5F9';
          ctx.font = '14px "JetBrains Mono", monospace';
          ctx.fillText(`Your Score: ${Math.floor(s.score)} pts  |  Coins: ${s.coins}`, CANVAS_WIDTH / 2, 140);

          if (Math.floor(s.score) >= s.highScore && s.highScore > 0) {
            ctx.fillStyle = '#F59E0B';
            ctx.font = 'bold 12px "JetBrains Mono", monospace';
            ctx.fillText('👑 NEW HIGHSCORE SET IN MEMORY! 👑', CANVAS_WIDTH / 2, 170);
          }

          // Restart trigger call pulse
          const pulse = Math.abs(Math.sin(s.gameTime * 0.05));
          ctx.globalAlpha = 0.5 + pulse * 0.5;
          ctx.fillStyle = '#EF4444';
          ctx.font = 'bold 12px "JetBrains Mono", monospace';
          ctx.fillText('PRESS SPACE OR CLICK CANVAS TO RESTART RUN!', CANVAS_WIDTH / 2, 215);
          ctx.globalAlpha = 1.0;
        }

        animId = requestAnimationFrame(updateAndRender);
      };

      updateAndRender();

      return () => {
        cancelAnimationFrame(animId);
      };
    }, [highScore, isMutedState]);

    return (
      <div className="relative select-none group w-full max-w-4xl mx-auto overflow-hidden">
        {/* The Retro Arcade Cabinet styling */}
        <div className="absolute top-2 left-4 px-2 py-0.5 bg-red-600 text-white font-mono text-[9px] uppercase tracking-widest rounded animate-pulse z-10">
          ALIVE STREAM
        </div>
        
        <canvas
          id="retro-game-canvas"
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          onClick={handleCanvasClick}
          className="w-full h-auto cursor-pointer block border-4 border-slate-700 md:border-8 md:border-slate-800 bg-slate-900 rounded-xl"
          style={{ imageRendering: 'pixelated' }}
        />
        
        <div className="absolute bottom-2 right-4 text-slate-500 font-mono text-[9px]">
          Friction Scale: {stateRef.current.gameSpeed.toFixed(1)}x
        </div>
      </div>
    );
  }
);

RetroGameCanvas.displayName = 'RetroGameCanvas';
