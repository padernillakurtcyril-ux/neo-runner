/**
 * Loader utility for TensorFlow.js and Teachable Machine CDN libraries.
 * Loads libraries dynamically to keep build times fast and prevent dependency mismatch crashes.
 */

export type ModelType = 'image' | 'pose';

// Define TS interfaces for our dynamically loaded libraries
export interface Prediction {
  className: string;
  probability: number;
}

export interface TeachableModel {
  predict(element: HTMLVideoElement | HTMLCanvasElement): Promise<Prediction[]>;
  getClassLabels(): string[];
}

export interface TeachablePoseModel {
  estimatePose(element: HTMLVideoElement | HTMLCanvasElement): Promise<any>;
  predict(element: HTMLVideoElement | HTMLCanvasElement): Promise<Prediction[]>;
  getClassLabels(): string[];
}

/**
 * Injects a script tag into the document head and returns a promise.
 */
function injectScript(src: string, globalName: string): Promise<any> {
  return new Promise((resolve, reject) => {
    // If global already exists, resolve immediately
    if ((window as any)[globalName]) {
      resolve((window as any)[globalName]);
      return;
    }

    // Check if script tag is already in head
    const existingScript = document.querySelector(`script[src="${src}"]`);
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve((window as any)[globalName]));
      existingScript.addEventListener('error', (err) => reject(err));
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      resolve((window as any)[globalName]);
    };
    script.onerror = (err) => {
      reject(new Error(`Failed to load script: ${src}`));
    };
    document.head.appendChild(script);
  });
}

/**
 * Loads TensorFlow.js followed by the specified Teachable Machine module (Image or Pose).
 */
export async function loadTeachableMachine(type: ModelType): Promise<any> {
  // 1. Ensure TensorFlow.js is loaded first
  // Using a stable 4.x version of TFJS
  const tfUrl = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js';
  await injectScript(tfUrl, 'tf');

  // 2. Load the specific Teachable Machine library
  if (type === 'image') {
    const tmImageUrl = 'https://cdn.jsdelivr.net/npm/@teachablemachine/image@0.8.5/dist/teachablemachine-image.min.js';
    return await injectScript(tmImageUrl, 'tmImage');
  } else {
    const tmPoseUrl = 'https://cdn.jsdelivr.net/npm/@teachablemachine/pose@0.8.5/dist/teachablemachine-pose.min.js';
    return await injectScript(tmPoseUrl, 'tmPose');
  }
}

/**
 * Load the Teachable Machine model from a deployment URL
 */
export async function loadModelFromUrl(checkpointUrl: string, type: ModelType): Promise<any> {
  // Ensure we have correct libraries loaded
  const lib = await loadTeachableMachine(type);
  if (!lib) {
    throw new Error(`Teachable Machine ${type} library failed to initialize.`);
  }

  // Ensure checkpoint URL ends with a slash
  let formattedUrl = checkpointUrl.trim();
  if (!formattedUrl.endsWith('/')) {
    formattedUrl += '/';
  }

  const modelUrl = `${formattedUrl}model.json`;
  const metadataUrl = `${formattedUrl}metadata.json`;

  if (type === 'image') {
    const tmImage = (window as any).tmImage;
    if (!tmImage) throw new Error('tmImage script not found in global scope');
    const model = await tmImage.load(modelUrl, metadataUrl);
    return model;
  } else {
    const tmPose = (window as any).tmPose;
    if (!tmPose) throw new Error('tmPose script not found in global scope');
    const model = await tmPose.load(modelUrl, metadataUrl);
    return model;
  }
}
