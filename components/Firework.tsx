import React, { useRef, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const TRAIL_LENGTH = 35;

// --- ADVANCED FIREWORK PHYSICS SHADER ---
const vertexShader = `
uniform float uTime;
uniform float uGravity;
uniform float uDrag;
uniform float uScale;

attribute vec3 aInitialPos; 
attribute vec3 aVelocity;
attribute vec3 aColor;
attribute vec3 aEndColor; // Target color for gradient
attribute float aSize;
attribute float aDecay;
attribute float aTrailIdx; 
attribute float aRandom;   

varying vec3 vColor;
varying float vAlpha;
varying float vRandom;

// Realistic drag physics
vec3 getPosition(float t, vec3 v0) {
  vec3 pos = vec3(0.0);
  
  // Air resistance formula
  float dragCoef = max(0.0001, uDrag); 
  float expansion = (1.0 - exp(-dragCoef * t)) / dragCoef;
  pos = v0 * expansion;
  
  // Gravity
  pos.y -= 0.5 * uGravity * t * t;
  
  return pos;
}

void main() {
  float timeOffset = aTrailIdx * 0.008; // Slightly looser trails for visibility
  float t = uTime - timeOffset;
  
  if (t < 0.0) {
      gl_Position = vec4(0.0, 0.0, 0.0, 0.0);
      return;
  }
  
  // Physics Position
  vec3 physicsPos = getPosition(t, aVelocity);
  vec3 worldPos = position + aInitialPos + physicsPos;
  
  vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  
  // --- COLOR & SIZE LOGIC ---
  
  // 1. Age Calculation
  // We use 't' instead of 'uTime' so the trail segments are 'younger' than the head.
  // This allows the head to change color before the tail, creating a gradient.
  float age = t * aDecay;
  
  // 2. Size Attenuation
  float trailFactor = 1.0 - (aTrailIdx / float(${TRAIL_LENGTH})); 
  float sizeFade = pow(trailFactor, 0.7);
  gl_PointSize = aSize * uScale * sizeFade * (1200.0 / -mvPosition.z);
  
  // 3. Color Shifting (Gradient)
  // Shift from StartColor to EndColor between 10% and 70% of lifecycle
  float mixFactor = smoothstep(0.1, 0.7, clamp(age, 0.0, 1.0));
  vColor = mix(aColor, aEndColor, mixFactor);
  
  vRandom = aRandom;
  
  // 4. Lifecycle Alpha
  // Fade out smoothly at end of life
  float lifeAlpha = 1.0 - smoothstep(0.85, 1.0, age);
  vAlpha = lifeAlpha * pow(trailFactor, 1.5);
}
`;

const fragmentShader = `
uniform float uTwinkle; // 0.0 = none, 1.0 = standard, 2.0 = heavy glitter
uniform float uTime;

varying vec3 vColor;
varying float vAlpha;
varying float vRandom;

void main() {
  if (vAlpha <= 0.01) discard;

  vec2 coord = gl_PointCoord - vec2(0.5);
  float dist = length(coord);
  if (dist > 0.5) discard;
  
  // Core glow intensity
  float strength = 1.0 - (dist * 2.0);
  strength = pow(strength, 2.0); 
  
  float alpha = vAlpha;

  // Strobe/Twinkle Effect
  if (uTwinkle > 0.5) {
      float speed = (uTwinkle > 1.5) ? 30.0 : 15.0; 
      // Offset blink by random value so particles don't blink in unison
      float blink = sin(uTime * speed + vRandom * 25.0);
      
      if (blink < -0.2) discard;
      alpha *= 1.4; // Brighter when on
  }

  // Hot center mixture
  vec3 finalColor = mix(vColor, vec3(1.0, 1.0, 1.0), strength * 0.4);
  
  gl_FragColor = vec4(finalColor, alpha * strength);
}
`;

export type FireworkType = 'peony' | 'chrysanthemum' | 'dahlia' | 'glitter' | 'double-ring' | 'spiral' | 'pistil' | 'strobe' | 'diadem' | 'saturn' | 'wave' | 'crackling' | 'text' | 'ring';

interface FireworkProps {
  position: [number, number, number];
  colors: THREE.Color[]; 
  type: FireworkType;
  scale?: number;
  textChar?: string; // Optional character for text fireworks
}

// 5x5 Font Grid for Fireworks
const FONT_GRID: Record<string, string[]> = {
  'A': [ "00100", "01010", "10001", "11111", "10001" ],
  'C': [ "01110", "10000", "10000", "10000", "01110" ],
  'G': [ "01110", "10000", "10011", "10001", "01110" ],
  'H': [ "10001", "10001", "11111", "10001", "10001" ],
  'I': [ "01110", "00100", "00100", "00100", "01110" ],
  'M': [ "10001", "11011", "10101", "10001", "10001" ],
  'N': [ "10001", "11001", "10101", "10011", "10001" ],
  'O': [ "01110", "10001", "10001", "10001", "01110" ],
  'U': [ "10001", "10001", "10001", "10001", "01110" ],
  ' ': [ "00000", "00000", "00000", "00000", "00000" ], // Space
};

const Firework: React.FC<FireworkProps> = ({ position, colors, type, scale = 1.0, textChar }) => {
  const pointsRef = useRef<THREE.Points>(null);
  const [visible, setVisible] = useState(true);

  // --- CONFIGURATION ---
  const config = useMemo(() => {
    switch (type) {
      case 'text':
        // High velocity for larger expansion to make text legible
        // Low gravity to keep it floating longer
        return { count: 300, gravity: 0.1, drag: 0.8, velocity: 50, decay: 0.2, sizeBase: 12, twinkle: 1 };
      case 'chrysanthemum': 
        return { count: 400, gravity: 0.5, drag: 0.45, velocity: 200, decay: 0.25, sizeBase: 6, twinkle: 0 };
      case 'dahlia': 
        return { count: 200, gravity: 0.5, drag: 0.4, velocity: 220, decay: 0.3, sizeBase: 12, twinkle: 0 }; 
      case 'glitter': 
        return { count: 450, gravity: 0.4, drag: 0.55, velocity: 180, decay: 0.35, sizeBase: 5, twinkle: 2 }; 
      case 'crackling': 
        return { count: 350, gravity: 0.5, drag: 0.5, velocity: 210, decay: 0.4, sizeBase: 5, twinkle: 2 };
      case 'double-ring':
        return { count: 350, gravity: 0.3, drag: 0.6, velocity: 180, decay: 0.35, sizeBase: 6, twinkle: 0 };
      case 'spiral': 
        return { count: 300, gravity: 0.3, drag: 0.5, velocity: 190, decay: 0.3, sizeBase: 6, twinkle: 0 };
      case 'strobe':
        return { count: 400, gravity: 0.4, drag: 0.6, velocity: 190, decay: 0.35, sizeBase: 6, twinkle: 1 };
      case 'pistil': 
        return { count: 500, gravity: 0.5, drag: 0.5, velocity: 200, decay: 0.3, sizeBase: 5, twinkle: 0 };
      case 'diadem':
        return { count: 350, gravity: 0.4, drag: 0.4, velocity: 180, decay: 0.2, sizeBase: 5, twinkle: 0 };
      case 'wave':
      case 'ring':
      case 'saturn':
        return { count: 250, gravity: 0.3, drag: 0.6, velocity: 150, decay: 0.4, sizeBase: 6, twinkle: 0 };
      default: 
        return { count: 400, gravity: 0.5, drag: 0.5, velocity: 180, decay: 0.4, sizeBase: 5, twinkle: 0 };
    }
  }, [type]);

  const geometry = useMemo(() => {
    let { count, velocity: baseVel, sizeBase, decay: baseDecay } = config;
    
    // Adjust count for text generation later based on grid
    const isText = type === 'text' && textChar && FONT_GRID[textChar];
    const grid = isText ? FONT_GRID[textChar!] : [];
    
    // If text, we need to calculate how many particles per "pixel" to reach target count
    let particlesPerPixel = 1;
    let activePixels = 0;
    if (isText) {
      grid.forEach(row => {
        for(let c of row) if(c === '1') activePixels++;
      });
      // Ensure we have enough density
      particlesPerPixel = Math.max(10, Math.floor(count / (activePixels || 1)));
      count = activePixels * particlesPerPixel; // Recalculate exact count needed
    }

    const totalVerts = count * TRAIL_LENGTH;
    
    // Arrays
    const positions = new Float32Array(totalVerts * 3);
    const initialPosAttr = new Float32Array(totalVerts * 3);
    const velocities = new Float32Array(totalVerts * 3);
    const colorsAttr = new Float32Array(totalVerts * 3);
    const endColorsAttr = new Float32Array(totalVerts * 3); 
    const sizes = new Float32Array(totalVerts);
    const decays = new Float32Array(totalVerts);
    const trailIdx = new Float32Array(totalVerts);
    const randomAttr = new Float32Array(totalVerts);

    const colorStart = new THREE.Color();
    const colorEnd = new THREE.Color();
    const rotEuler = new THREE.Euler(
        (Math.random() - 0.5) * 2.0, 
        Math.random() * Math.PI * 2, 
        (Math.random() - 0.5) * 2.0
    );
    const rotMatrix = new THREE.Matrix4().makeRotationFromEuler(rotEuler);

    let pIndex = 0;

    // Helper to add particle
    const addParticle = (vx: number, vy: number, vz: number, startC: THREE.Color, endC: THREE.Color) => {
      const pSize = sizeBase * (0.8 + Math.random() * 0.6);
      const pDecay = baseDecay * (0.9 + Math.random() * 0.2);
      const pRandom = Math.random();
      
      // Speed variation
      const speed = baseVel * (0.9 + Math.random() * 0.2);
      vx *= speed; vy *= speed; vz *= speed;

      for (let j = 0; j < TRAIL_LENGTH; j++) {
        const idx = pIndex * TRAIL_LENGTH + j;
        
        positions[idx * 3] = 0; positions[idx * 3 + 1] = 0; positions[idx * 3 + 2] = 0;
        initialPosAttr[idx * 3] = 0; initialPosAttr[idx * 3 + 1] = 0; initialPosAttr[idx * 3 + 2] = 0;
        velocities[idx * 3] = vx; velocities[idx * 3 + 1] = vy; velocities[idx * 3 + 2] = vz;
        
        colorsAttr[idx * 3] = startC.r; 
        colorsAttr[idx * 3 + 1] = startC.g; 
        colorsAttr[idx * 3 + 2] = startC.b;
        
        endColorsAttr[idx * 3] = endC.r; 
        endColorsAttr[idx * 3 + 1] = endC.g; 
        endColorsAttr[idx * 3 + 2] = endC.b;
        
        sizes[idx] = pSize;
        decays[idx] = pDecay;
        trailIdx[idx] = j; 
        randomAttr[idx] = pRandom;
      }
      pIndex++;
    };

    // --- TEXT GENERATION LOGIC ---
    if (isText) {
      const rows = grid.length;
      const cols = grid[0].length;
      const spacing = 0.25; // Spacing between "pixels" in normalized direction space

      colorStart.set(colors[0]);
      colorEnd.set(colors[colors.length > 1 ? 1 : 0]);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (grid[r][c] === '1') {
            // Center the grid
            const x = (c - cols / 2) * spacing;
            const y = ((rows - r) - rows / 2) * spacing;
            
            for (let k = 0; k < particlesPerPixel; k++) {
              // Add randomness within the pixel
              const rx = (Math.random() - 0.5) * 0.1;
              const ry = (Math.random() - 0.5) * 0.1;
              
              addParticle(x + rx, y + ry, (Math.random()-0.5)*0.1, colorStart, colorEnd);
            }
          }
        }
      }
    } 
    // --- STANDARD GENERATION LOGIC ---
    else {
      for (let i = 0; i < count; i++) {
        let vx = 0, vy = 0, vz = 0;
        
        if (type === 'double-ring') {
          const isOuter = i < count * 0.6;
          const radiusScale = isOuter ? 1.0 : 0.5;
          const theta = Math.random() * Math.PI * 2;
          vx = Math.cos(theta) * radiusScale;
          vy = Math.sin(theta) * radiusScale;
          vz = (Math.random() - 0.5) * 0.1;
          const vec = new THREE.Vector3(vx, vy, vz).applyMatrix4(rotMatrix);
          vx = vec.x; vy = vec.y; vz = vec.z;

        } else if (type === 'spiral') {
          const t = i / count * 20.0;
          const theta = t; 
          const phi = Math.acos((2 * i / count) - 1);
          const r = 1.0;
          vx = r * Math.sin(phi) * Math.cos(theta);
          vy = r * Math.sin(phi) * Math.sin(theta);
          vz = r * Math.cos(phi);
          const vec = new THREE.Vector3(vx, vy, vz).applyMatrix4(rotMatrix);
          vx = vec.x; vy = vec.y; vz = vec.z;

        } else if (type === 'pistil') {
          const isInner = i < count * 0.35;
          const r = isInner ? 0.4 : 1.0;
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(Math.random() * 2 - 1);
          vx = Math.sin(phi) * Math.cos(theta) * r;
          vy = Math.sin(phi) * Math.sin(theta) * r;
          vz = Math.cos(phi) * r;
          
        } else if (type === 'saturn') {
          const isRing = i > count * 0.2;
          if (isRing) {
              const theta = (i / (count * 0.8)) * Math.PI * 2;
              vx = Math.cos(theta);
              vy = Math.sin(theta);
              vz = (Math.random() - 0.5) * 0.1;
          } else {
              const theta = Math.random() * Math.PI * 2;
              const phi = Math.acos(Math.random() * 2 - 1);
              const r = 0.3;
              vx = Math.sin(phi) * Math.cos(theta) * r;
              vy = Math.sin(phi) * Math.sin(theta) * r;
              vz = Math.cos(phi) * r;
          }
          const vec = new THREE.Vector3(vx, vy, vz).applyMatrix4(rotMatrix);
          vx = vec.x; vy = vec.y; vz = vec.z;

        } else if (type === 'wave') {
          const theta = (i / count) * Math.PI * 2;
          const wave = Math.sin(theta * 8.0);
          const r = 1.0 + wave * 0.15;
          vx = Math.cos(theta) * r;
          vy = Math.sin(theta) * r;
          vz = (Math.random() - 0.5) * 0.1;
          const vec = new THREE.Vector3(vx, vy, vz).applyMatrix4(rotMatrix);
          vx = vec.x; vy = vec.y; vz = vec.z;

        } else if (type === 'ring') {
          const theta = (i / count) * Math.PI * 2;
          vx = Math.cos(theta);
          vy = Math.sin(theta);
          vz = (Math.random() - 0.5) * 0.05;
          const vec = new THREE.Vector3(vx, vy, vz).applyMatrix4(rotMatrix);
          vx = vec.x; vy = vec.y; vz = vec.z;

        } else {
          // Standard burst (Peony/Chrysanthemum/Dahlia)
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(Math.random() * 2 - 1);
          vx = Math.sin(phi) * Math.cos(theta);
          vy = Math.sin(phi) * Math.sin(theta);
          vz = Math.cos(phi);
        }

        // --- COLOR ASSIGNMENT FOR STANDARD ---
        let cIdxStart = 0;
        let cIdxEnd = 0;

        if (type === 'double-ring') {
           const isOuter = i < count * 0.6;
           cIdxStart = isOuter ? 0 : (colors.length > 1 ? 1 : 0);
           cIdxEnd = cIdxStart; 
        } else if (type === 'pistil') {
            const isInner = i < count * 0.35;
            cIdxStart = isInner ? (colors.length > 1 ? 1 : 0) : 0;
            cIdxEnd = cIdxStart;
        } else if (type === 'saturn') {
            const isRing = i > count * 0.2;
            cIdxStart = isRing ? (colors.length > 1 ? 1 : 0) : 0;
            cIdxEnd = cIdxStart;
        } else {
            cIdxStart = Math.floor(Math.random() * colors.length);
            if (colors.length >= 2) {
               cIdxEnd = (cIdxStart + 1) % colors.length;
            } else {
               cIdxEnd = cIdxStart;
            }
        }

        addParticle(vx, vy, vz, colors[cIdxStart % colors.length], colors[cIdxEnd % colors.length]);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aInitialPos', new THREE.BufferAttribute(initialPosAttr, 3));
    geo.setAttribute('aVelocity', new THREE.BufferAttribute(velocities, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colorsAttr, 3));
    geo.setAttribute('aEndColor', new THREE.BufferAttribute(endColorsAttr, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aDecay', new THREE.BufferAttribute(decays, 1));
    geo.setAttribute('aTrailIdx', new THREE.BufferAttribute(trailIdx, 1));
    geo.setAttribute('aRandom', new THREE.BufferAttribute(randomAttr, 1));
    
    return geo;
  }, [type, colors, config, textChar]);

  const uniforms = useMemo(() => ({
    uTime: { value: 0 },
    uGravity: { value: config.gravity * 9.8 },
    uDrag: { value: config.drag },
    uScale: { value: scale },
    uTwinkle: { value: config.twinkle }
  }), [config, scale]);

  useFrame((state, delta) => {
    if (!visible || !pointsRef.current) return;
    uniforms.uTime.value += delta;
    if (uniforms.uTime.value > (1.0 / config.decay) * 1.5) {
      setVisible(false);
    }
  });

  if (!visible) return null;

  return (
    <group position={position}>
      {uniforms.uTime.value < 0.1 && (
        <pointLight color={colors[0]} intensity={50} distance={600} decay={1.5} />
      )}
      <points ref={pointsRef} geometry={geometry}>
        <shaderMaterial
          vertexShader={vertexShader}
          fragmentShader={fragmentShader}
          uniforms={uniforms}
          transparent={true}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
};

export default Firework;