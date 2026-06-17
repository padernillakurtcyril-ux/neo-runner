import React, { useRef, useState, useEffect } from 'react';
import { RetroGameCanvas, GameCanvasHandles } from './components/RetroGameCanvas';
import { TeachablePanel } from './components/TeachablePanel';
import { GameStats, GameState } from './types';
import { synth } from './lib/synth';
import { 
  Trophy, 
  Coins, 
  Gamepad2, 
  Volume2, 
  VolumeX, 
  Keyboard, 
  Sparkles,
  HelpCircle,
  Video,
  ExternalLink,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

export default function App() {
  const gameRef = useRef<GameCanvasHandles | null>(null);

  // Mute state
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Connected statistics syncing
  const [stats, setStats] = useState<GameStats>({
    score: 0,
    highScore: 0,
    coins: 0,
    distance: 0,
    multiplier: 1,
  });

  const [activeGameState, setActiveGameState] = useState<GameState>(GameState.START_SCREEN);
  const [showGuide, setShowGuide] = useState<boolean>(true);

  // Synchronize mute commands
  const handleToggleMute = () => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    if (gameRef.current) {
      gameRef.current.setMute(nextMute);
    }
  };

  // Setup callbacks driven by Teachable Panel predictions
  const handleJumpTrigger = () => {
    if (gameRef.current) {
      gameRef.current.jump();
    }
  };

  const handleDuckTrigger = (isDucking: boolean) => {
    if (gameRef.current) {
      gameRef.current.duck(isDucking);
    }
  };

  // Track session high score starts
  useEffect(() => {
    const saved = localStorage.getItem('teachable_high_score');
    if (saved) {
      setStats((prev) => ({
        ...prev,
        highScore: parseInt(saved, 10),
      }));
    }
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-cyan-500 selection:text-slate-900 pb-12">
      
      {/* 8-bit visual grid background pattern */}
      <div 
        className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-30 pointer-events-none" 
      />

      {/* HEADER SECTION PANEL */}
      <header className="relative w-full border-b border-slate-800 bg-slate-900/60 backdrop-blur-md px-6 py-4 flex flex-col md:flex-row justify-between items-center gap-4 z-10">
        <div className="flex items-center gap-3">
          <div className="relative w-10 h-10 bg-cyan-600 rounded-lg flex items-center justify-center border-t border-cyan-400 border-b border-b-cyan-800 shadow shadow-cyan-500/20">
            <span className="font-mono text-xl font-bold text-slate-950 animate-bounce mt-1">🦕</span>
          </div>
          <div>
            <h1 className="font-sans font-black text-xl tracking-tight text-slate-50 flex items-center gap-2">
              Teachable Pixel Platformer
              <span className="text-[10px] font-mono tracking-widest bg-cyan-500/20 text-cyan-400 px-2 py-0.5 rounded uppercase font-bold border border-cyan-500/30">
                v1.1 BETA
              </span>
            </h1>
            <p className="text-xs text-slate-400 font-mono">
              Webcam-Controlled Cyber Dino Platformer driven by TensorFlow.js
            </p>
          </div>
        </div>

        {/* Global Stats Overlay */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* Trophy High Score */}
          <div className="bg-slate-950 border border-slate-800 px-3.5 py-1.5 rounded-lg flex items-center gap-2.5">
            <Trophy className="w-4 h-4 text-amber-400" />
            <div>
              <div className="text-[9px] font-mono text-slate-500 uppercase">HIGH SCORE</div>
              <div className="text-sm font-mono font-bold text-amber-300">
                {String(stats.highScore).padStart(5, '0')}
              </div>
            </div>
          </div>

          {/* Golden coins collected */}
          <div className="bg-slate-950 border border-slate-800 px-3.5 py-1.5 rounded-lg flex items-center gap-2.5">
            <Coins className="w-4 h-4 text-emerald-400" />
            <div>
              <div className="text-[9px] font-mono text-slate-500 uppercase">GOLD CHIPS</div>
              <div className="text-sm font-mono font-bold text-emerald-400">
                x{stats.coins}
              </div>
            </div>
          </div>

          {/* Audio Master Control */}
          <button
            onClick={handleToggleMute}
            className={`w-9 h-9 rounded-lg border flex items-center justify-center transition shadow-sm ${
              isMuted
                ? 'bg-rose-950/20 border-rose-800/40 text-rose-300 hover:bg-rose-900/30'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white'
            }`}
            title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* CORE GRAPHICAL DASHBOARD GRID */}
      <main className="relative flex-1 max-w-7xl w-full mx-auto px-4 md:px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 z-10">
        
        {/* LEFT COLUMN: THE RETRO ARCADE MONITOR CABINET (7 COLS) */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          
          <div className="bg-slate-900 border-2 border-slate-800 rounded-2xl p-4 md:p-6 shadow-2xl flex flex-col gap-4 relative">
            
            {/* Ambient Retro Neon Glow */}
            <div className="absolute -inset-1 bg-cyan-500/5 rounded-2xl filter blur-xl pointer-events-none" />

            {/* Cabinet Monitor Header */}
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <div className="flex items-center gap-2">
                <Gamepad2 className="w-4 h-4 text-cyan-400" />
                <span className="font-mono text-xs text-slate-300 font-bold uppercase tracking-wider">
                  Arcade Output Monitor
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono text-xs">
                <span className="text-slate-500">Day/Night Cycle:</span>
                <span className="font-bold text-cyan-400">
                  {stats.score >= 1200 ? 'Night' : 'Day'} Phase
                </span>
              </div>
            </div>

            {/* RetroGameCanvas rendering */}
            <RetroGameCanvas
              ref={gameRef}
              onStatsChange={setStats}
              onGameStateChange={setActiveGameState}
            />

            {/* Bottom Real-time Statistics HUD */}
            <div className="grid grid-cols-4 gap-2 bg-slate-950 p-3 rounded-lg border border-slate-800 font-mono text-center">
              
              <div className="border-r border-slate-800/85">
                <span className="block text-[8px] text-slate-500 uppercase">SCORE</span>
                <span className="text-base font-black text-cyan-400">
                  {String(stats.score).padStart(5, '0')}
                </span>
              </div>

              <div className="border-r border-slate-800/85">
                <span className="block text-[8px] text-slate-500 uppercase">DISTANCE</span>
                <span className="text-base font-black text-slate-200">
                  {stats.distance}m
                </span>
              </div>

              <div className="border-r border-slate-800/85">
                <span className="block text-[8px] text-slate-500 uppercase">MULTIPLIER</span>
                <span className="text-base font-black text-amber-400">
                  x{stats.multiplier}
                </span>
              </div>

              <div>
                <span className="block text-[8px] text-slate-500 uppercase">SPEED SCALE</span>
                <span className="text-base font-black text-emerald-400">
                  {(5.5 + Math.min(stats.score / 600, 7.5)).toFixed(1)}x
                </span>
              </div>
            </div>

            {/* Quick Helper Overlay */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-slate-400 text-xs px-1">
              <div className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-slate-500" />
                <span>
                  Keyboard inputs: <kbd className="bg-slate-950 px-1.5 py-0.5 rounded text-slate-300 font-mono border border-slate-800 text-[10px]">Space</kbd> / <kbd className="bg-slate-950 px-1.5 py-0.5 rounded text-slate-300 font-mono border border-slate-800 text-[10px]">↑</kbd> to jump, <kbd className="bg-slate-950 px-1.5 py-0.5 rounded text-slate-300 font-mono border border-slate-800 text-[10px]">S</kbd> / <kbd className="bg-slate-950 px-1.5 py-0.5 rounded text-slate-300 font-mono border border-slate-800 text-[10px]">↓</kbd> to duck.
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-cyan-400 font-mono text-[10px]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI Input drives <strong>JUMP</strong> and <strong>DUCK</strong>!</span>
              </div>
            </div>
          </div>

          {/* INTERACTIVE DOCUMENTATION GUIDE */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-lg transition-all">
            <button
              onClick={() => setShowGuide(!showGuide)}
              className="w-full px-5 py-4 flex items-center justify-between text-slate-200 font-semibold text-sm hover:bg-slate-800/50 transition font-sans"
            >
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-amber-400" />
                <span>Teachable Machine Calibration Checklist</span>
              </div>
              {showGuide ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4 z-10" />}
            </button>

            {showGuide && (
              <div className="px-5 pb-5 pt-1 text-xs text-slate-400 font-mono leading-relaxed border-t border-slate-800/50 flex flex-col gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-slate-950/60 p-3 rounded border border-slate-800/50 flex flex-col gap-1.5">
                    <p className="font-sans font-bold text-slate-200 flex items-center gap-1.5 uppercase tracking-wide text-[11px]">
                      <Video className="w-3.5 h-3.5 text-cyan-400" />
                      1. Train Your Model
                    </p>
                    <p className="text-[11px] leading-relaxed">
                      Go to <a href="https://teachablemachine.withgoogle.com/" target="_blank" rel="noopener noreferrer" className="text-cyan-400 underline inline-flex items-center gap-0.5 hover:text-cyan-200">Teachable Machine <ExternalLink className="w-2.5 h-2.5" /></a> and select <strong>Image</strong> or <strong>Pose Project</strong>. Define classes:
                      <br />
                      • Class #1: <span className="text-slate-300 font-bold">Idle</span> (standing sitting normally)
                      <br />
                      • Class #2: <span className="text-slate-300 font-bold">Jump</span> (raise hands or jump up)
                      <br />
                      • Class #3 (Optional): <span className="text-slate-300 font-bold">Duck</span> (lean down crouching)
                    </p>
                  </div>

                  <div className="bg-slate-950/60 p-3 rounded border border-slate-800/50 flex flex-col gap-1.5">
                    <p className="font-sans font-bold text-slate-200 flex items-center gap-1.5 uppercase tracking-wide text-[11px]">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      2. Export & Load
                    </p>
                    <p className="text-[11px] leading-relaxed">
                      Once trained, click <strong>Export Model</strong>. Select tab <strong>Tensorflow.js</strong> and click <strong>Upload (my shareable model)</strong>. 
                      Copy the generated link (e.g., <code className="text-cyan-400 bg-slate-900 px-1 rounded">https://teachablemachine...</code>), paste it into Step 1 of the right panel, and click Load.
                    </p>
                  </div>
                </div>

                <div className="bg-slate-950 p-3 rounded border border-slate-800">
                  <p className="font-sans font-bold text-slate-200 text-[11px] mb-1.5 uppercase">Expert Pro Tips for Lag-Free Calibration:</p>
                  <ul className="list-disc pl-4 space-y-1 text-[11px] leading-relaxed text-slate-400">
                    <li><strong>Background Variety:</strong> Include some frames of your room with nobody in front of the lens. This helps the AI learn that background movement should not trigger jumps.</li>
                    <li><strong>Lighting Consistency:</strong> Extreme shadows cause Posetnet skeleton misalignment. Aim for uniform brightness to let TensorFlow.js track cleanly.</li>
                    <li><strong>Hysteresis Slider:</strong> Use the Pose Threshold slider! Set it higher (e.g. 85%) if the character jumps by accident, or lower (e.g. 60%) to improve jump trigger speeds.</li>
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: TEACHABLE INTELLIGENT MODEL CONTROLLER (5 COLS) */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          <TeachablePanel
            onJump={handleJumpTrigger}
            onDuck={handleDuckTrigger}
          />
        </div>
      </main>
    </div>
  );
}
