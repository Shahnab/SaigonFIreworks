import React, { useMemo, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

const MarinaTower: React.FC<{ position: [number, number, number]; scale?: number }> = ({ position, scale = 1 }) => {
  const materialRef = useRef<THREE.MeshPhysicalMaterial>(null);
  
  const uniforms = useRef({
    uTime: { value: 0 },
    uColorRed: { value: new THREE.Color('#ff0000') },  // Main Red LED
    uColorGold: { value: new THREE.Color('#ffdd00') }  // Sparkle/Accent
  });

  useFrame((state) => {
    if (uniforms.current) {
      uniforms.current.uTime.value = state.clock.getElapsedTime();
    }
  });

  // --- RED & GOLD THEME SHADER ---
  const onBeforeCompile = useCallback((shader: any) => {
    shader.uniforms.uTime = uniforms.current.uTime;
    shader.uniforms.uColorRed = uniforms.current.uColorRed;
    shader.uniforms.uColorGold = uniforms.current.uColorGold;

    shader.vertexShader = `
      varying vec3 vWorldPos;
      varying vec3 vCustomNormal;
      ${shader.vertexShader}
    `.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      vWorldPos = (modelMatrix * vec4( transformed, 1.0 )).xyz;
      vCustomNormal = normalize(mat3(modelMatrix) * normal);
      `
    );

    shader.fragmentShader = `
      uniform float uTime;
      uniform vec3 uColorRed;
      uniform vec3 uColorGold;
      varying vec3 vWorldPos;
      varying vec3 vCustomNormal;

      float customRandom(vec2 st) {
          return fract(sin(dot(st.xy, vec2(12.9898,78.233))) * 43758.5453123);
      }

      ${shader.fragmentShader}
    `;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>

      // Grid Logic
      // Renamed 'n' to 'absNormal' to avoid conflict with Three.js internal transmission shader variable
      vec3 absNormal = abs(vCustomNormal);
      vec2 uvMap = (absNormal.y > 0.5) ? vWorldPos.xz : ((absNormal.x > 0.5) ? vWorldPos.zy : vWorldPos.xy);

      float floorHeight = 3.5;
      float roomWidth = 1.5; // Narrower for vertical strip look
      
      vec2 gridID = floor(uvMap / vec2(roomWidth, floorHeight));
      vec2 gridUV = fract(uvMap / vec2(roomWidth, floorHeight));
      
      // Vertical Mullions (Thicker to hold LEDs)
      vec2 frameThick = vec2(0.15, 0.02); 
      float isGlass = step(frameThick.x, gridUV.x) * step(gridUV.x, 1.0 - frameThick.x) *
                      step(frameThick.y, gridUV.y) * step(gridUV.y, 1.0 - frameThick.y);

      // Base Colors - Dark Red/Black
      // We make the glass a lighter red so transmission can work (it filters light)
      vec3 colFrame = vec3(0.05, 0.01, 0.01);
      vec3 colGlass = vec3(0.4, 0.05, 0.05); // More transparent red

      diffuseColor.rgb = mix(colFrame, colGlass, isGlass);
      `
    );

    // High Gloss
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      // Glass is smooth (0.05), Frames are rougher (0.4)
      roughnessFactor = mix(0.4, 0.05, isGlass);
      `
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <metalnessmap_fragment>',
      `
      #include <metalnessmap_fragment>
      // Glass is reflective
      metalnessFactor = mix(0.3, 0.9, isGlass);
      `
    );

    // --- LED EMISSION ---
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      
      // 1. Vertical Red Stripes (The main facade look)
      // Make every vertical column glow red
      float verticalGlow = step(0.1, gridUV.x) * step(gridUV.x, 0.9);
      
      // Animation: Subtle pulse
      float pulse = 0.8 + 0.2 * sin(uTime * 2.0 + gridID.y * 0.5);
      
      vec3 redGlow = uColorRed * verticalGlow * pulse * 2.0;

      // 2. Gold Sparkles (Random pixels)
      float noise = customRandom(gridID + vec2(floor(uTime * 5.0), 0.0));
      float isSparkle = step(0.97, noise); // 3% sparkle chance
      vec3 goldSparkle = uColorGold * isSparkle * 8.0;

      // 3. Flag / Pattern Logic (Optional horizontal band)
      // Add a horizontal "Yellow Star" band effect or just random gold streaks
      float starBand = step(0.99, customRandom(vec2(gridID.y, 0.0))); // Horizontal streaks
      vec3 streakGlow = uColorGold * starBand * 4.0;

      // Combine emissive elements
      // Only emit from glass areas
      totalEmissiveRadiance += (redGlow + goldSparkle + streakGlow) * isGlass;
      `
    );
  }, []);

  // --- GEOMETRY ---
  const { mainShaft, terraceGroup, crown } = useMemo(() => {
    const width = 45;
    const depth = 45;
    
    // 1. MAIN SHAFT 
    const lowerH = 140;
    const upperH = 70;
    
    const lowerGeo = new THREE.BoxGeometry(width, lowerH, depth);
    lowerGeo.translate(0, lowerH/2, 0);

    const upperGeo = new THREE.BoxGeometry(width, upperH, depth);
    upperGeo.translate(0, lowerH + 40 + upperH/2, 0); 
    
    // 2. TERRACES
    const slabCount = 6;
    const slabHeight = 6;
    const startY = lowerH;
    
    const slabs = [];
    for(let i=0; i<slabCount; i++) {
        const y = startY + i * (slabHeight + 1); 
        const expand = (i % 2 === 0) ? 1.15 : 1.05; 
        const w = width * expand;
        const d = depth * expand;
        const ox = (i % 2 === 0) ? 2 : -2;
        const oz = (i % 3 === 0) ? 2 : -2;

        slabs.push({
            pos: [ox, y, oz] as [number, number, number],
            args: [w, slabHeight, d] as [number, number, number]
        });
    }

    // 3. CROWN
    const crownY = lowerH + 40 + upperH;
    const crownGeo = new THREE.BoxGeometry(width, 15, depth);
    crownGeo.translate(0, crownY + 7.5, 0);

    return { 
        mainShaft: { lower: lowerGeo, upper: upperGeo },
        terraceGroup: slabs,
        crown: { geo: crownGeo, y: crownY }
    };
  }, []);

  return (
    <group position={position} scale={[scale, scale, scale]}>
      
      {/* 1. RED GLASS FACADE */}
      <group>
        <mesh geometry={mainShaft.lower} castShadow receiveShadow>
            <meshPhysicalMaterial 
                ref={materialRef}
                color="#330505" // Deep Red Base
                
                // Glass Physics Properties
                transmission={0.2}    // Semi-transparent
                thickness={5.0}       // Glass thickness
                ior={1.45}
                
                clearcoat={1.0}       // Shiny outer coating
                clearcoatRoughness={0.05}
                specularIntensity={1.0}
                
                envMapIntensity={2.0} // Strong reflections
                
                onBeforeCompile={onBeforeCompile}
            />
        </mesh>
        <mesh geometry={mainShaft.upper} castShadow receiveShadow>
            <meshPhysicalMaterial 
                color="#330505"
                transmission={0.2}
                thickness={5.0}
                ior={1.45}
                clearcoat={1.0}
                clearcoatRoughness={0.05}
                envMapIntensity={2.0}
                onBeforeCompile={onBeforeCompile}
            />
        </mesh>
      </group>

      {/* 2. TERRACES (Gold Lines) */}
      {terraceGroup.map((slab, i) => (
        <group key={i} position={slab.pos}>
            {/* Slab Body - Dark Red to match */}
            <mesh castShadow receiveShadow>
                <boxGeometry args={slab.args} />
                <meshStandardMaterial color="#330000" roughness={0.5} metalness={0.5} />
            </mesh>
            
            {/* Bright Gold Edge Strip */}
            <mesh position={[0, 0, 0]}>
                 <boxGeometry args={[slab.args[0] + 0.5, 1.5, slab.args[2] + 0.5]} />
                 <meshBasicMaterial color="#ffcc00" toneMapped={false} />
            </mesh>
            
            <pointLight color="#ffcc00" intensity={8} distance={60} decay={2} position={[0, 3, 0]} />
        </group>
      ))}

      {/* 3. CROWN SECTION - Flat Top */}
      <group>
          <mesh geometry={crown.geo}>
             <meshPhysicalMaterial color="#330000" roughness={0.3} metalness={0.8} />
          </mesh>
          {/* Removed Neon Signature and Halo to maintain flat roof profile */}
      </group>

      {/* 4. ENTRANCE */}
      <mesh position={[0, 5, 0]}>
        <boxGeometry args={[55, 10, 55]} />
        <meshStandardMaterial color="#1a0a0a" roughness={0.8} />
      </mesh>
      {/* Entrance Glow */}
      <pointLight position={[0, 10, 30]} color="#ffaa00" distance={100} intensity={20} />

    </group>
  );
};

export default MarinaTower;