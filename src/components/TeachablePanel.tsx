import React, { useRef, useEffect, useState } from 'react';
import { ModelType, Prediction, loadModelFromUrl } from '../lib/teachableLoader';
import { MappingConfig } from '../types';
import { Camera, RefreshCw, Cpu, Check, AlertTriangle, Layers, Wand2, Info } from 'lucide-react';

interface TeachablePanelProps {
  onJump: () => void;
  onDuck: (duck: boolean) => void;
}

const DEFAULT_MODEL_URL = 'https://teachablemachine.withgoogle.com/models/o87YMyD8x/'; // Pre-trained demo model or placeholder

export function TeachablePanel({ onJump, onDuck }: TeachablePanelProps) {
  // Config States
  const [modelUrl, setModelUrl] = useState<string>(() => {
    return localStorage.getItem('teachable_model_url') || DEFAULT_MODEL_URL;
  });
  const [modelType, setModelType] = useState<ModelType>(() => {
    return (localStorage.getItem('teachable_model_type') as ModelType) || 'image';
  });
  const [confidenceThreshold, setConfidenceThreshold] = useState<number>(0.80);
  const [mirrorVideo, setMirrorVideo] = useState<boolean>(true);
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');

  // Engine Active States
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [isModelLoading, setIsModelLoading] = useState<boolean>(false);
  const [isModelLoaded, setIsModelLoaded] = useState<boolean>(false);
  const [errorLog, setErrorLog] = useState<string>('');
  const [modelClasses, setModelClasses] = useState<string[]>([]);
  const [predictions, setPredictions] = useState<Prediction[]>([]);

  // Action Mapping Class selections
  const [jumpClass, setJumpClass] = useState<string>('');
  const [duckClass, setDuckClass] = useState<string>('');
  const [activeAction, setActiveAction] = useState<'JUMP' | 'DUCK' | 'NONE'>('NONE');

  // Active Refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const modelRef = useRef<any>(null);
  const loopRef = useRef<number | null>(null);

  // Avoid spamming jump command multiple times during a single pose hold:
  // Edge-triggering latch. Re-jumps require returning below threshold or into idle first
  const jumpLatchRef = useRef<boolean>(false);

  // 1. Enumerate and populate available video cameras
  const scanCameras = async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoIns = devices.filter((d) => d.kind === 'videoinput');
      setCameraDevices(videoIns);
      if (videoIns.length > 0 && !selectedCameraId) {
        setSelectedCameraId(videoIns[0].deviceId);
      }
    } catch (err: any) {
      console.warn('Could not enumerate webcam devices:', err);
    }
  };

  useEffect(() => {
    scanCameras();
  }, []);

  // 2. Clear Webcam feeds
  const stopWebcam = () => {
    if (loopRef.current) {
      cancelAnimationFrame(loopRef.current);
      loopRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  };

  // 3. Initiate camera feed stream
  const startWebcam = async (deviceIdToUse?: string) => {
    stopWebcam();
    setErrorLog('');

    const targetDevice = deviceIdToUse || selectedCameraId;
    const constraints: MediaStreamConstraints = {
      video: targetDevice ? { deviceId: { exact: targetDevice } } : true,
      audio: false,
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.addEventListener('loadeddata', () => {
          setIsCameraActive(true);
          // Restart loop if model is already loaded
          if (isModelLoaded && modelRef.current) {
            startPredictionLoop();
          }
        });
      }
    } catch (err: any) {
      setErrorLog(`Webcam Error: ${err.message}. Please click the lock icon in the browser URL bar to allow camera access.`);
      console.error(err);
    }
  };

  // Toggle Camera switches
  const handleCameraToggle = () => {
    if (isCameraActive) {
      stopWebcam();
    } else {
      startWebcam();
    }
  };

  // 4. Download and load Teachable Machine model
  const handleLoadModel = async () => {
    if (!modelUrl.trim()) {
      setErrorLog('Please enter a valid Teachable Machine URL first.');
      return;
    }

    setIsModelLoading(true);
    setIsModelLoaded(false);
    setErrorLog('');
    setPredictions([]);

    try {
      // Clean query trails
      let cleanedUrl = modelUrl.trim();
      if (!cleanedUrl.startsWith('http://') && !cleanedUrl.startsWith('https://')) {
        cleanedUrl = `https://${cleanedUrl}`;
      }

      const loadedModel = await loadModelFromUrl(cleanedUrl, modelType);
      modelRef.current = loadedModel;

      const labels = loadedModel.getClassLabels();
      setModelClasses(labels);
      setIsModelLoaded(true);
      localStorage.setItem('teachable_model_url', cleanedUrl);
      localStorage.setItem('teachable_model_type', modelType);

      // Auto-assign smart default actions based on label names
      const lowercaseLabels = labels.map((l: string) => l.toLowerCase());
      
      const jumpIdx = lowercaseLabels.findIndex((l: string) => 
        l.includes('jump') || l.includes('up') || l.includes('raise') || l.includes('lift') || l.includes('wave')
      );
      if (jumpIdx !== -1) {
        setJumpClass(labels[jumpIdx]);
      } else if (labels.length > 1) {
        setJumpClass(labels[1]); // Fallback: assign second class
      }

      const duckIdx = lowercaseLabels.findIndex((l: string) => 
        l.includes('duck') || l.includes('crouch') || l.includes('down') || l.includes('lower') || l.includes('squat')
      );
      if (duckIdx !== -1) {
        setDuckClass(labels[duckIdx]);
      } else {
        setDuckClass(''); // Null is ok
      }

      // If webcam is active, spark prediction processing loop
      if (isCameraActive) {
        startPredictionLoop();
      }
    } catch (err: any) {
      setErrorLog(`Model load failed: Ensure the URL is a public Teachable Machine link. Details: ${err.message}`);
      console.error(err);
    } finally {
      setIsModelLoading(false);
    }
  };

  // 5. Prediction core execution ticks
  const startPredictionLoop = () => {
    if (loopRef.current) {
      cancelAnimationFrame(loopRef.current);
    }

    const predictTick = async () => {
      const video = videoRef.current;
      const model = modelRef.current;

      if (!video || !model || !isCameraActive) {
        loopRef.current = requestAnimationFrame(predictTick);
        return;
      }

      try {
        let rawPredictions: Prediction[] = [];

        // Distinguish processing for Image vs Pose models
        if (modelType === 'image') {
          rawPredictions = await model.predict(video);
        } else {
          // Posenet requires estimatePose beforehand
          const { posenetOutput } = await model.estimatePose(video);
          rawPredictions = await model.predict(posenetOutput);
        }

        setPredictions(rawPredictions);

        // Check if triggers criteria match
        let currentAction: 'JUMP' | 'DUCK' | 'NONE' = 'NONE';

        // Evaluate Jump Target
        if (jumpClass) {
          const pred = rawPredictions.find((p) => p.className === jumpClass);
          if (pred && pred.probability >= confidenceThreshold) {
            currentAction = 'JUMP';
          }
        }

        // Evaluate Duck Target
        if (duckClass && currentAction === 'NONE') {
          const pred = rawPredictions.find((p) => p.className === duckClass);
          if (pred && pred.probability >= confidenceThreshold) {
            currentAction = 'DUCK';
          }
        }

        // Trigger JUMP callback
        if (currentAction === 'JUMP') {
          if (!jumpLatchRef.current) {
            onJump();
            jumpLatchRef.current = true; // Hold latch until state drops below threshold
          }
        } else {
          // If jump state drops, unlock the latch so they can re-trigger next jump
          if (jumpClass) {
            const pred = rawPredictions.find((p) => p.className === jumpClass);
            if (!pred || pred.probability < (confidenceThreshold * 0.85)) {
              // Edge reset with minor hysteresis cushion to prevent fluttering triggers
              jumpLatchRef.current = false;
            }
          } else {
            jumpLatchRef.current = false;
          }
        }

        // Trigger DUCK calling
        if (currentAction === 'DUCK') {
          onDuck(true);
        } else {
          onDuck(false);
        }

        setActiveAction(currentAction);

      } catch (err) {
        console.warn('Prediction tick error:', err);
      }

      // Throttle ticks slightly to ~20FPS of scan rate to balance performance on low-end hardware
      setTimeout(() => {
        if (isCameraActive) {
          loopRef.current = requestAnimationFrame(predictTick);
        }
      }, 40);
    };

    loopRef.current = requestAnimationFrame(predictTick);
  };

  // Clean elements on unmount
  useEffect(() => {
    return () => {
      stopWebcam();
    };
  }, [isCameraActive, isModelLoaded, jumpClass, duckClass, confidenceThreshold, modelType]);

  // Restart camera if selection changes
  const handleCameraChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value;
    setSelectedCameraId(id);
    if (isCameraActive) {
      startWebcam(id);
    }
  };

  return (
    <div className="w-full bg-slate-900 border-2 border-slate-800 rounded-xl p-4 md:p-6 shadow-2xl flex flex-col gap-6">
      
      {/* Title Header */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-cyan-500/10 text-cyan-400">
          <Cpu className="w-6 h-6 animate-pulse" />
        </div>
        <div>
          <h2 className="font-sans font-bold text-lg text-slate-100 tracking-tight">AI Intelligent Controller</h2>
          <p className="font-mono text-xs text-slate-400">Teachable Machine model engine</p>
        </div>
      </div>

      {/* STEP 1: LOAD RETRO MODEL */}
      <div className="border border-slate-800/80 rounded-lg p-4 bg-slate-950/40 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 flex items-center justify-center font-mono font-bold text-xs bg-cyan-500/20 text-cyan-400 rounded-full">
            1
          </span>
          <h3 className="font-sans font-semibold text-sm text-slate-200">Load Model from Teachable Machine</h3>
        </div>

        <div className="flex flex-col gap-3">
          <label className="block text-xs font-mono text-slate-400">
            Model Deployment Link (URL)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={modelUrl}
              onChange={(e) => setModelUrl(e.target.value)}
              placeholder="e.g. https://teachablemachine.withgoogle.com/models/o87YMyD8x/"
              className="flex-1 px-3 py-2 font-mono text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-cyan-500 placeholder-slate-600"
            />
            
            <button
              onClick={handleLoadModel}
              disabled={isModelLoading}
              className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-800 disabled:text-slate-600 text-white font-sans font-semibold text-xs rounded-md transition flex items-center justify-center gap-2"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isModelLoading ? 'animate-spin' : ''}`} />
              {isModelLoading ? 'Loading Model...' : 'Load AI Controller'}
            </button>
          </div>

          {/* Model Type Radios */}
          <div className="flex items-center gap-6 mt-1 flex-wrap">
            <span className="text-[11px] font-mono text-slate-400">Model Type:</span>
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="radio"
                name="modelType"
                checked={modelType === 'image'}
                onChange={() => setModelType('image')}
                className="accent-cyan-500"
              />
              <span className="text-xs font-mono text-slate-300">Image Classifier (Webcam)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="radio"
                name="modelType"
                checked={modelType === 'pose'}
                onChange={() => setModelType('pose')}
                className="accent-cyan-500"
              />
              <span className="text-xs font-mono text-slate-300">Pose Classifier (Body)</span>
            </label>
          </div>
        </div>

        {/* Custom helper tutorial */}
        <div className="bg-cyan-950/20 border border-cyan-800/20 rounded p-3 text-cyan-300 font-sans text-xs flex gap-2.5">
          <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
          <div className="flex flex-col gap-1">
            <p className="font-semibold text-cyan-200">How do I get my own link?</p>
            <p className="text-[11px] text-cyan-400 leading-relaxed">
              1. Train a model at <a href="https://teachablemachine.withgoogle.com/" target="_blank" rel="noopener noreferrer" className="underline font-semibold hover:text-cyan-200">teachablemachine.withgoogle.com</a>.<br />
              2. Export your model via <strong>Tensorflow.js (Upload shareable link)</strong>.<br />
              3. Copy the uploaded shareable link, paste it above, and click load!
            </p>
          </div>
        </div>
      </div>

      {/* STEP 2: WEBCAM FEED SCANNER */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Left webcam monitor box */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 flex items-center justify-center font-mono font-bold text-xs bg-cyan-500/20 text-cyan-400 rounded-full">
              2
            </span>
            <h3 className="font-sans font-semibold text-sm text-slate-200">Webcam Monitor</h3>
          </div>

          {/* Web camera box wrapper */}
          <div className="relative aspect-video w-full rounded-lg bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center group/cam">
            
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover rounded-lg bg-slate-950 ${mirrorVideo ? '-scale-x-100' : ''}`}
            />

            {!isCameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center bg-slate-950/90 z-10">
                <div className="w-12 h-12 rounded-full flex items-center justify-center bg-slate-900 border border-slate-800 text-slate-500">
                  <Camera className="w-6 h-6 animate-pulse" />
                </div>
                <div>
                  <p className="text-slate-300 font-semibold text-xs">Video Feed Inactive</p>
                  <p className="text-[10px] text-slate-400 mt-1 max-w-[200px] leading-relaxed">
                    Start the webcam below to feed real-time frames into the AI.
                  </p>
                </div>
              </div>
            )}

            {/* Glowing CRT outline when running scan */}
            {isCameraActive && isModelLoaded && (
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-emerald-500/90 text-white font-mono text-[9px] px-1.5 py-0.5 rounded animate-pulse shadow-md">
                <span className="w-1.5 h-1.5 bg-white rounded-full inline-block animate-ping" />
                SCANNING
              </div>
            )}
          </div>

          {/* Camera settings controller bar */}
          <div className="flex flex-col gap-3">
            <button
              onClick={handleCameraToggle}
              className={`w-full py-2 font-sans font-semibold text-xs rounded-md transition flex items-center justify-center gap-2 ${
                isCameraActive
                  ? 'bg-red-900/40 hover:bg-red-900/60 text-red-300 border border-red-800/40'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              {isCameraActive ? 'Stop Webcam' : 'Start Webcam'}
            </button>

            {/* Custom Multi-camera selectors */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-mono text-slate-400 mb-1">Select Camera</label>
                <select
                  value={selectedCameraId}
                  onChange={handleCameraChange}
                  className="w-full px-2 py-1.5 font-mono text-[11px] bg-slate-900 border border-slate-800 rounded text-slate-300 focus:outline-none"
                >
                  {cameraDevices.length === 0 ? (
                    <option value="">Default Device</option>
                  ) : (
                    cameraDevices.map((device, i) => (
                      <option key={device.deviceId} value={device.deviceId}>
                        {device.label || `Webcam ${i + 1}`}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-mono text-slate-400 mb-1">Video Mirror</label>
                <button
                  type="button"
                  onClick={() => setMirrorVideo(!mirrorVideo)}
                  className={`w-full py-1 bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 rounded font-mono text-[11px] h-[30px] flex items-center justify-center transition`}
                >
                  {mirrorVideo ? 'Mirrored (Flipped)' : 'Standard'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Mapping Classifier box */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 flex items-center justify-center font-mono font-bold text-xs bg-cyan-500/20 text-cyan-400 rounded-full">
              3
            </span>
            <h3 className="font-sans font-semibold text-sm text-slate-200">Interactive Action Mapper</h3>
          </div>

          <div className="flex-1 border border-slate-800 rounded-lg p-4 bg-slate-950/20 flex flex-col gap-4 justify-between">
            {/* If model not loaded */}
            {!isModelLoaded ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-slate-500">
                <Wand2 className="w-8 h-8 opacity-40 mb-2" />
                <p className="text-xs font-semibold">Model Data Not Loaded yet</p>
                <p className="text-[10px] mt-1 text-slate-400 max-w-[200px]">
                  Please enter your Teachable Machine model URL in Step 1 and click load to map trigger conditions.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-4 flex-1">
                {/* 1. JUMP mapping class select */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-sans font-semibold text-slate-300">
                      Jump Action Pose
                    </label>
                    {activeAction === 'JUMP' && (
                      <span className="text-[10px] uppercase font-mono font-bold bg-cyan-500 text-slate-950 px-1 py-[1px] rounded animate-pulse">
                        Jumping!
                      </span>
                    )}
                  </div>
                  <select
                    value={jumpClass}
                    onChange={(e) => setJumpClass(e.target.value)}
                    className="w-full px-3 py-1.5 font-mono text-xs bg-slate-900 border border-slate-800 rounded text-cyan-300 focus:outline-none"
                  >
                    <option value="">-- Choose Class --</option>
                    {modelClasses.map((label) => (
                      <option key={label} value={label}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. DUCK mapping class select */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-sans font-semibold text-slate-300">
                      Duck Action Pose
                    </label>
                    {activeAction === 'DUCK' && (
                      <span className="text-[10px] uppercase font-mono font-bold bg-rose-500 text-white px-1 py-[1px] rounded animate-pulse">
                        Crouching!
                      </span>
                    )}
                  </div>
                  <select
                    value={duckClass}
                    onChange={(e) => setDuckClass(e.target.value)}
                    className="w-full px-3 py-1.5 font-mono text-xs bg-slate-900 border border-slate-800 rounded text-rose-300 focus:outline-none"
                  >
                    <option value="">-- Choose (None / Optional) --</option>
                    {modelClasses.map((label) => (
                      <option key={label} value={label}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3. Slider confidence threshold setup */}
                <div className="flex flex-col gap-1 mt-1">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                    <span>Pose Threshold</span>
                    <span className="font-bold text-slate-200">
                      {Math.round(confidenceThreshold * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.4"
                    max="0.98"
                    step="0.02"
                    value={confidenceThreshold}
                    onChange={(e) => setConfidenceThreshold(parseFloat(e.target.value))}
                    className="w-full accent-cyan-500 bg-slate-800 h-1 rounded-sm cursor-pointer border-none"
                  />
                  <p className="text-[9px] font-mono text-slate-500 italic mt-0.5 leading-normal">
                    Higher thresholds prevent false-alarm jumps. Lower values speed up reaction triggers.
                  </p>
                </div>

                {/* Meter classification outputs */}
                <div className="border-t border-slate-800 pt-3 mt-1 flex flex-col gap-2">
                  <span className="text-[10px] font-mono text-slate-400 block uppercase tracking-wider">
                    Model Confidence Output:
                  </span>
                  
                  {predictions.length === 0 ? (
                    <div className="text-[11px] font-mono text-slate-600 py-1 italic">
                      {isCameraActive ? 'Analyzing frames, waiting for stream feeds...' : 'Press Start Webcam to scan probabilities.'}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {predictions.map((p) => {
                        const isActive = p.className === jumpClass && activeAction === 'JUMP' ||
                                        p.className === duckClass && activeAction === 'DUCK';
                        
                        return (
                          <div key={p.className} className="flex flex-col gap-0.5">
                            <div className="flex items-center justify-between text-[10px] font-mono">
                              <span className={`truncate ${isActive ? 'font-bold text-cyan-400' : 'text-slate-400'}`}>
                                {p.className}
                              </span>
                              <span className={isActive ? 'font-bold text-cyan-300' : 'text-slate-400'}>
                                {Math.round(p.probability * 100)}%
                              </span>
                            </div>
                            <div className="w-full bg-slate-900 border border-slate-800/80 rounded-full h-2 overflow-hidden flex">
                              <div
                                className={`h-full rounded-full transition-all duration-75 ${
                                  isActive ? 'bg-cyan-400 shadow-md shadow-cyan-500/50' : 'bg-slate-700'
                                }`}
                                style={{ width: `${Math.round(p.probability * 100)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
            
            {/* Status light block footer */}
            <div className="border-t border-slate-800/75 pt-3 flex items-center justify-between text-[10px] font-mono">
              <span className="text-slate-500">Controller Link:</span>
              <div className="flex items-center gap-1.5">
                {isModelLoaded ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-emerald-400 font-bold">MODEL ONLINE</span>
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 rounded-full bg-red-500" />
                    <span className="text-red-400 font-bold">STATION OFFLINE</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ERROR DIAGNOSTICS LOG PANEL */}
      {errorLog && (
        <div className="bg-red-950/30 border border-red-800/40 rounded-lg p-3 text-red-400 font-mono text-[11px] flex items-start gap-2.5 shadow-inner">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1 leading-normal">{errorLog}</div>
        </div>
      )}
    </div>
  );
}
