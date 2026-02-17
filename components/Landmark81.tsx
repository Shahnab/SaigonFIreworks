
import React, { useMemo, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

// Using MeshPhysicalMaterial with onBeforeCompile to combine 
// realistic PBR glass reflections with custom LED animation logic.

const Landmark81: React.FC<{ position: [number, number, number]; scale?: number }> = ({ position, scale = 1 }) => {
  const materialRef = useRef<THREE.MeshPhysicalMaterial>(null);
  
  // Shared uniforms for all tube materials to keep sync
  const uniforms = useRef({
    uTime: { value: 0 },
    uColorRed: { value: new THREE.Color(0.9, 0.05, 0.05) },
    uColorGold: { value: new THREE.Color(1.0, 0.85, 0.0) },
    uColorWhite: { value: new THREE.Color(1.0, 1.0, 1.0) }
  });

  useFrame((state) => {
    if (uniforms.current) {
      uniforms.current.uTime.value = state.clock.getElapsedTime();
    }
  });

  const onBeforeCompile = useCallback((shader: any) => {
    shader.uniforms.uTime = uniforms.current.uTime;
    shader.uniforms.uColorRed = uniforms.current.uColorRed;
    shader.uniforms.uColorGold = uniforms.current.uColorGold;
    shader.uniforms.uColorWhite = uniforms.current.uColorWhite;

    // --- VERTEX SHADER MODS ---
    // Declare custom varying to avoid collision with internal vWorldPosition
    shader.vertexShader = `
      varying vec3 vLEDPose;
      ${shader.vertexShader}
    `;
    
    // Capture world position
    // We append our calculation after the standard worldpos chunk
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      vLEDPose = (modelMatrix * vec4( transformed, 1.0 )).xyz;
      `
    );

    // --- FRAGMENT SHADER MODS ---
    shader.fragmentShader = `
      uniform float uTime;
      uniform vec3 uColorRed;
      uniform vec3 uColorGold;
      uniform vec3 uColorWhite;
      varying vec3 vLEDPose;
      
      float ledRand(vec2 co){
          return fract(sin(dot(co.xy ,vec2(12.9898,78.233))) * 43758.5453);
      }
      
      ${shader.fragmentShader}
    `;

    // Inject Emission Logic
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      
      // --- LED MEDIA FACADE LOGIC ---
      
      // Physical LED Strips (Horizontal scanlines)
      float stripDensity = 1.5; 
      float stripPattern = fract(vLEDPose.y * stripDensity);
      // LEDs are small horizontal bands. 
      // 0.35 threshold = 35% of vertical space is LED, 65% is glass gap.
      float isLed = step(stripPattern, 0.35); 

      // Animation Time
      float t = uTime * 0.8;
      
      // Pattern 1: Red Background Pulse (Heartbeat)
      float pulse = 0.6 + 0.4 * sin(t + vLEDPose.y * 0.01);
      vec3 ledColor = uColorRed * pulse;
      
      // Pattern 2: Gold Spirals (Ribbons)
      float spiral = sin(vLEDPose.y * 0.04 - t * 2.5 + vLEDPose.x * 0.05);
      float goldBand = smoothstep(0.8, 1.0, spiral);
      ledColor = mix(ledColor, uColorGold * 3.0, goldBand);
      
      // Pattern 3: White Sparkles (Strobes)
      vec2 sparkleGrid = vec2(floor(vLEDPose.x), floor(vLEDPose.y * 2.0));
      float noise = ledRand(sparkleGrid + floor(t * 8.0));
      float sparkle = step(0.985, noise);
      ledColor += uColorWhite * 5.0 * sparkle;
      
      // Edge Highlights (Gold outlines)
      // Approximate tube width ~14m. Highlight corners.
      float cornerDistX = abs(fract(vLEDPose.x / 14.0) - 0.5);
      float cornerDistZ = abs(fract(vLEDPose.z / 14.0) - 0.5);
      float isEdge = step(0.48, cornerDistX) + step(0.48, cornerDistZ);
      
      vec3 edgeColor = uColorGold * isEdge * 0.5;

      // Final Emission Composition
      // Only apply LED color where the physical strip exists
      vec3 finalEmission = (ledColor * isLed) + edgeColor;
      
      // Add to total emissive radiance (Standard material variable)
      totalEmissiveRadiance += finalEmission;
      `
    );
  }, []);

  // Landmark 81 Geometry Data
  const tubes = useMemo(() => {
    const unitSize = 14; 
    const tubeData: { x: number; z: number; h: number }[] = [];
    
    const CORE_H = 461;
    
    const add = (x: number, z: number, h: number) => tubeData.push({ x, z, h });
    
    // Center Spire
    add(0, 0, CORE_H);

    // Inner Ring
    add(0, 1, 390);  
    add(1, 1, 360);  
    add(1, 0, 350);  
    add(1, -1, 340); 
    add(0, -1, 330); 
    add(-1, -1, 320);
    add(-1, 0, 310); 
    add(-1, 1, 400);

    // Outer Ring
    add(0, 2, 260);
    add(1, 2, 250);
    add(2, 2, 240);
    add(2, 1, 230);
    add(2, 0, 220);
    add(2, -1, 210);
    add(2, -2, 200);
    add(1, -2, 190);
    add(0, -2, 180);
    add(-1, -2, 170);
    add(-2, -2, 160);
    add(-2, -1, 150);
    add(-2, 0, 140);
    add(-2, 1, 270);
    add(-2, 2, 280);
    add(-1, 2, 290);

    return tubeData.map(t => ({
      ...t,
      posX: t.x * unitSize,
      posZ: t.z * unitSize,
      width: unitSize
    }));
  }, []);

  return (
    <group position={position} scale={[scale, scale, scale]}>
      {tubes.map((tube, i) => (
        <group key={`tube-${i}`} position={[tube.posX, tube.h / 2, tube.posZ]}>
           {/* Main Glass Body */}
           <mesh receiveShadow castShadow>
            {/* Box with slight gap for bundle effect */}
            <boxGeometry args={[tube.width - 0.3, tube.h, tube.width - 0.3]} />
            <meshPhysicalMaterial
              ref={i === 0 ? materialRef : undefined}
              color="#050a14" // Deep blue-black
              emissive="#000000"
              roughness={0.15}
              metalness={0.9}
              clearcoat={1.0}
              clearcoatRoughness={0.1}
              reflectivity={1.0}
              onBeforeCompile={onBeforeCompile}
            />
          </mesh>
          
          {/* Roof Cap - Lit Up Gold */}
          <mesh position={[0, tube.h/2 + 0.1, 0]} rotation={[-Math.PI/2, 0, 0]}>
             <planeGeometry args={[tube.width - 0.5, tube.width - 0.5]} />
             <meshBasicMaterial color="#ffcc00" />
          </mesh>
          
          {/* Beacon Light on taller tubes */}
          {tube.h > 300 && (
             <pointLight position={[0, tube.h/2 + 2, 0]} color="#ff0000" distance={200} decay={2} intensity={3} />
          )}
        </group>
      ))}

      {/* Spire Antenna */}
      <mesh position={[0, 461 + 25, 0]}>
        <cylinderGeometry args={[0.3, 0.8, 50, 8]} />
        <meshStandardMaterial color="#cccccc" roughness={0.3} metalness={0.9} />
      </mesh>
      
      {/* Warning Light */}
      <pointLight position={[0, 461 + 50, 0]} color="#ff0000" distance={600} intensity={15} />
      <mesh position={[0, 461 + 50, 0]}>
          <sphereGeometry args={[2.5, 8, 8]} />
          <meshBasicMaterial color="#ff0000" />
      </mesh>
    </group>
  );
};

export default Landmark81;
