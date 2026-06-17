/**
 * TypeScript Interfaces and Types for Teachable Pixel Platformer
 */

export enum GameState {
  START_SCREEN = 'START_SCREEN',
  PLAYING = 'PLAYING',
  GAME_OVER = 'GAME_OVER',
}

export type PlayerAction = 'JUMP' | 'DUCK' | 'NONE';

export interface GameStats {
  score: number;
  highScore: number;
  coins: number;
  distance: number;
  multiplier: number;
}

export interface Obstacle {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'cactus_small' | 'cactus_double' | 'cactus_tall' | 'bird';
  speedFactor: number;
  // For animated birds
  frame: number;
  frameTimer: number;
}

export interface Coin {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  collected: boolean;
  frame: number;
  frameTimer: number;
  bounceY: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  decay: number;
  shape: 'square' | 'circle';
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  alpha: number;
  vy: number;
  life: number;
}

export interface PredictionResult {
  className: string;
  probability: number;
}

export interface MappingConfig {
  jumpClass: string;
  duckClass: string;
  confidenceThreshold: number; // 0.0 to 1.0
  mirrorVideo: boolean;
  selectedCameraId: string;
}
