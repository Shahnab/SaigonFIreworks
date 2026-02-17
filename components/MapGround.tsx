import React, { useEffect, useState, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree, useFrame } from '@react-three/fiber';

// Constants
const TILE_SIZE = 256;
const GRID_RANGE = 3; // Increased to 7x7 grid to cover the distance between towers
const ZOOM = 15; 

// World Origin (0,0,0) - Landmark 81
const ORIGIN_LAT = 10.795354;
const ORIGIN_LON = 106.722085;

// Map Center - Midpoint between Landmark 81 and Bitexco/Marina
// This ensures the loaded tile grid covers all buildings
const MAP_CENTER_LAT = 10.7835;
const MAP_CENTER_LON = 106.7132;

// Mercator Projection Utils
const R = 6378137;
const MAX_LAT = 85.05112878;

function latLonToPixel(lat: number, lon: number, zoom: number) {
  const d = Math.PI / 180;
  const max = MAX_LAT;
  const latClamped = Math.max(Math.min(max, lat), -max);
  const sin = Math.sin(latClamped * d);

  const x = R * lon * d;
  const y = R * Math.log((1 + sin) / (1 - sin)) / 2;

  const scale = (256 * Math.pow(2, zoom)) / (2 * Math.PI * R);
  
  const worldCoord = 2 * Math.PI * R / 2;
  const px = (x + worldCoord) * scale;
  const py = (worldCoord - y) * scale;

  return { x: px, y: py };
}

function pixelToTile(px: number, py: number) {
  return {
    x: Math.floor(px / 256),
    y: Math.floor(py / 256)
  };
}

const vertexShader = `
  varying vec2 vUv;
  varying vec3 vPosition;
  
  void main() {
    vUv = uv;
    // Calculate world position for grid logic
    vPosition = (modelMatrix * vec4(position, 1.0)).xyz; 
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = `
  uniform sampler2D uTexture;
  uniform float uTime;
  
  varying vec2 vUv;
  varying vec3 vPosition;

  // Pseudo-random function
  float random(vec2 st) {
      return fract(sin(dot(st.xy, vec2(12.9898,78.233))) * 43758.5453123);
  }

  void main() {
    vec4 texColor = texture2D(uTexture, vUv);
    
    // 1. NIGHT MODE PROCESSING
    // Convert to grayscale to neutralize daylight colors
    float gray = dot(texColor.rgb, vec3(0.299, 0.587, 0.114));
    
    // Map grayscale to a deep blue night palette
    // Low gray (roads/shadows) -> Darkest Blue
    // High gray (roofs/concrete) -> Mid Blue
    vec3 nightColor = mix(vec3(0.01, 0.02, 0.05), vec3(0.1, 0.15, 0.25), gray);
    
    // 2. PROCEDURAL CITY LIGHTS
    // Identify bright spots in original image (likely roofs/concrete structures)
    // Threshold high to isolate buildings
    float lightMask = smoothstep(0.55, 0.9, gray);
    
    // Create a "windows" noise pattern to simulate individual lights on those roofs
    float noise = random(floor(vPosition.xz / 2.0)); // 2 meter blocks
    float windowMask = step(0.7, noise);
    
    // Twinkle effect
    float twinkle = sin(uTime * 3.0 + noise * 10.0) * 0.5 + 0.5;
    
    vec3 cityLights = vec3(1.0, 0.7, 0.3) * lightMask * windowMask * twinkle * 1.5;
    
    // 3. HOLOGRAPHIC GRID
    float gridSize = 100.0;
    vec2 gridPos = vPosition.xz / gridSize;
    
    // Linear grid lines
    float gridLine = step(0.98, fract(gridPos.x)) + step(0.98, fract(gridPos.y));
    
    // Distance from center (Landmark 81 is at 0,0)
    float dist = length(vPosition.xz);
    
    // Grid Color - Cyan/Teal for contrast against warm lights
    vec3 gridColor = vec3(0.0, 0.5, 1.0) * gridLine * 0.3;
    
    // 4. COMPOSITION
    vec3 finalColor = nightColor + cityLights + gridColor;

    // 5. DISTANCE FADE (Fog)
    // Fade edges to black/background color
    // Adjusted fade for new zoom level (wider area)
    float fade = smoothstep(2000.0, 6000.0, dist);
    finalColor = mix(finalColor, vec3(0.02, 0.04, 0.08), fade);

    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

const MapGround: React.FC = () => {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const { gl } = useThree();
  const materialRef = useRef<THREE.ShaderMaterial>(null);

  // Animate shader time
  useFrame((state) => {
    if (materialRef.current) {
      materialRef.current.uniforms.uTime.value = state.clock.getElapsedTime();
    }
  });

  // Compute layout once
  const layout = useMemo(() => {
    // 1. Determine Tile Grid based on MAP CENTER (Midpoint of all buildings)
    const mapCenterPx = latLonToPixel(MAP_CENTER_LAT, MAP_CENTER_LON, ZOOM);
    const centerTile = pixelToTile(mapCenterPx.x, mapCenterPx.y);
    
    // We load a grid around the map center
    const tilesAcross = GRID_RANGE * 2 + 1;
    const canvasSize = tilesAcross * 256;
    
    // World Scale (Meters per Pixel at origin lat)
    const metersPerPx = (Math.cos(ORIGIN_LAT * Math.PI/180) * 2 * Math.PI * R) / (256 * Math.pow(2, ZOOM));
    const planeSize = canvasSize * metersPerPx;

    const canvasOriginPxX = (centerTile.x - GRID_RANGE) * 256;
    const canvasOriginPxY = (centerTile.y - GRID_RANGE) * 256;
    
    // 2. Determine Shift based on WORLD ORIGIN (Landmark 81)
    // We want the pixel corresponding to ORIGIN to be at (0,0,0) in world space.
    const originPx = latLonToPixel(ORIGIN_LAT, ORIGIN_LON, ZOOM);
    
    // Pixel offset of the Origin relative to the top-left of the canvas
    const offsetPxX = originPx.x - canvasOriginPxX;
    const offsetPxY = originPx.y - canvasOriginPxY;
    
    // Calculate the shift needed for the plane
    // If the plane is centered at (0,0), its top-left is at (-size/2, -size/2).
    // The pixel at (offsetPxX, offsetPxY) needs to be at world (0,0).
    // Plane Center World X = 0 - (offsetPxX - canvasSize/2) * mPerPx
    
    const offsetX = (offsetPxX - canvasSize/2) * metersPerPx;
    const offsetZ = (offsetPxY - canvasSize/2) * metersPerPx;

    return { 
      centerTile, 
      planeSize, 
      shiftX: -offsetX, 
      shiftZ: -offsetZ 
    };
  }, []);

  useEffect(() => {
    const tilesAcross = GRID_RANGE * 2 + 1;
    const canvas = document.createElement('canvas');
    canvas.width = tilesAcross * 256;
    canvas.height = tilesAcross * 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Default black background
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let loaded = 0;
    const total = tilesAcross * tilesAcross;

    for (let dx = -GRID_RANGE; dx <= GRID_RANGE; dx++) {
      for (let dy = -GRID_RANGE; dy <= GRID_RANGE; dy++) {
        const tx = layout.centerTile.x + dx;
        const ty = layout.centerTile.y + dy;
        
        // ArcGIS World Imagery
        const url = `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${ZOOM}/${ty}/${tx}`;
        
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const cx = (dx + GRID_RANGE) * 256;
          const cy = (dy + GRID_RANGE) * 256;
          ctx.drawImage(img, cx, cy, 256, 256);
          loaded++;
          
          if (loaded === total) {
            const tex = new THREE.CanvasTexture(canvas);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = gl.capabilities.getMaxAnisotropy();
            tex.minFilter = THREE.LinearFilter;
            tex.magFilter = THREE.LinearFilter;
            setTexture(tex);
          }
        };
        img.onerror = () => {
            loaded++;
            if (loaded === total && !texture) {
                 const tex = new THREE.CanvasTexture(canvas);
                 setTexture(tex);
            }
        }
        img.src = url;
      }
    }
  }, [layout, gl]);

  const uniforms = useMemo(() => ({
    uTexture: { value: null },
    uTime: { value: 0 }
  }), []);

  // Update texture uniform when loaded
  useEffect(() => {
    if (materialRef.current && texture) {
        materialRef.current.uniforms.uTexture.value = texture;
    }
  }, [texture]);

  return (
    <group>
      {texture && (
        <mesh 
          rotation={[-Math.PI / 2, 0, 0]} 
          position={[layout.shiftX, -1, layout.shiftZ]} 
          receiveShadow
        >
          <planeGeometry args={[layout.planeSize, layout.planeSize, 128, 128]} />
          <shaderMaterial 
            ref={materialRef}
            vertexShader={vertexShader}
            fragmentShader={fragmentShader}
            uniforms={uniforms}
            transparent={false}
          />
        </mesh>
      )}
      {!texture && <gridHelper args={[8000, 100, 0x444444, 0x222222]} position={[0, -1, 0]} />}
    </group>
  );
};

export default MapGround;