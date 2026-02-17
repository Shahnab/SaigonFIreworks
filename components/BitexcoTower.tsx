
import React, { useMemo, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

const BitexcoTower: React.FC<{ position: [number, number, number]; scale?: number }> = ({ position, scale = 1 }) => {
  const materialRef = useRef<THREE.MeshPhysicalMaterial>(null);
  
  // Uniforms for the window lights shader
  const uniforms = useRef({
    uTime: { value: 0 },
    // Sophisticated window colors
    uColorWindow: { value: new THREE.Color('#ffddaa') }, // Warm Gold
    uColorCold: { value: new THREE.Color('#cceeff') }    // Cool White
  });

  useFrame((state) => {
    if (uniforms.current) {
      uniforms.current.uTime.value = state.clock.getElapsedTime();
    }
  });

  // Advanced Shader for Realistic Facade
  const onBeforeCompile = useCallback((shader: any) => {
    shader.uniforms.uTime = uniforms.current.uTime;
    shader.uniforms.uColorWindow = uniforms.current.uColorWindow;
    shader.uniforms.uColorCold = uniforms.current.uColorCold;

    shader.vertexShader = `
      varying vec3 vWindowPose;
      varying vec3 vWorldNormal;
      ${shader.vertexShader}
    `.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      vWindowPose = (modelMatrix * vec4( transformed, 1.0 )).xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
      `
    );

    shader.fragmentShader = `
      uniform float uTime;
      uniform vec3 uColorWindow;
      uniform vec3 uColorCold;
      varying vec3 vWindowPose;
      varying vec3 vWorldNormal;
      
      float random(vec2 st) {
          return fract(sin(dot(st.xy, vec2(12.9898,78.233))) * 43758.5453123);
      }
      
      // Calculate facade grid (Windows vs Frames)
      vec2 getFacadePattern(vec3 pos) {
          // Approx dimensions
          float floorH = 3.8; 
          float radialSegs = 64.0;
          
          float theta = atan(pos.x, pos.z); // -PI to PI
          float phi = pos.y / floorH;
          
          // Normalized grid coordinates
          float vLine = fract(theta * radialSegs / 6.283185);
          float hLine = fract(phi);
          
          // Frame thickness (Mullions)
          float th = 0.08; // 8% of tile width is frame
          
          // Frame Mask: 1.0 = Frame, 0.0 = Glass
          float isFrame = step(1.0 - th, vLine) + step(1.0 - th, hLine);
          isFrame = clamp(isFrame, 0.0, 1.0);
          
          // Unique ID for each window tile
          vec2 tileId = vec2(floor(theta * radialSegs / 6.283185), floor(phi));
          float rnd = random(tileId);
          
          return vec2(isFrame, rnd);
      }

      ${shader.fragmentShader}
    `;

    // 1. BASE COLOR MODIFICATION
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      
      vec2 pattern = getFacadePattern(vWindowPose);
      float isFrame = pattern.x;
      
      // Materials
      // Glass: Deep dark blue/teal for night reflections
      // The transmission will use this color to filter light
      vec3 glassColor = vec3(0.1, 0.15, 0.2); 
      // Frame: Dark metallic grey
      vec3 frameColor = vec3(0.05, 0.05, 0.05);
      
      // Gradient for glass (lighter at bottom, darker at top)
      float heightGrad = smoothstep(0.0, 262.0, vWindowPose.y);
      glassColor += vec3(0.0, 0.01, 0.02) * (1.0 - heightGrad);

      diffuseColor.rgb = mix(glassColor, frameColor, isFrame);
      `
    );
    
    // 2. ROUGHNESS
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      vec2 patternR = getFacadePattern(vWindowPose);
      
      // Glass is extremely smooth (0.0), Frames are matte/rougher (0.6)
      roughnessFactor = mix(0.0, 0.6, patternR.x);
      `
    );

    // 3. METALNESS
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <metalnessmap_fragment>',
      `
      #include <metalnessmap_fragment>
      vec2 patternM = getFacadePattern(vWindowPose);
      
      // Glass is highly reflective (dielectric but we simulate city reflection with high metalness + clearcoat)
      // Actually, for PBR glass, we want low metalness but high IOR/Specular. 
      // However, in this dark scene, bumping metalness helps pick up the env map significantly.
      metalnessFactor = mix(0.9, 0.4, patternM.x);
      `
    );

    // 4. EMISSION (Lights + Rim)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      
      vec2 patternE = getFacadePattern(vWindowPose);
      float isFrameE = patternE.x;
      float randVal = patternE.y;
      
      // Window Light Logic
      float isLit = step(0.6, randVal); // 40% lit
      
      // Twinkle Activity
      float activity = sin(uTime * 0.5 + randVal * 15.0);
      float isActive = step(0.0, activity);
      
      // Color Variation (Gold to White)
      vec3 winColor = mix(uColorWindow, uColorCold, fract(randVal * 12.3));
      
      // Only emit on glass, not frames
      vec3 finalEmission = winColor * isLit * isActive * (1.0 - isFrameE) * 4.0;
      
      // Top Fade (Helipad and above darker)
      float topFade = 1.0 - smoothstep(180.0, 262.0, vWindowPose.y);
      finalEmission *= topFade;
      
      // Add Emission
      totalEmissiveRadiance += finalEmission;
      
      // --- RIM LIGHT ---
      // Stylized edge glow for 3D prominence
      vec3 viewDir = normalize(cameraPosition - vWindowPose);
      float rim = 1.0 - abs(dot(viewDir, normalize(vWorldNormal)));
      rim = pow(rim, 3.5);
      
      // Cyan Rim
      vec3 rimColor = vec3(0.0, 0.6, 0.8);
      totalEmissiveRadiance += rimColor * rim * 2.0;
      `
    );

  }, []);

  const { geometry, helipadGeo, helipadSupportGeo } = useMemo(() => {
    const height = 262;
    
    // Helper to deform vertices to the Bitexco "Lotus" shape
    const deform = (posAttr: THREE.BufferAttribute) => {
      const vertex = new THREE.Vector3();
      for (let i = 0; i < posAttr.count; i++) {
        vertex.fromBufferAttribute(posAttr, i);
        
        const y = vertex.y + height / 2; // Normalize y to 0..height
        const t = y / height;
        
        // --- SHAPE PROFILE ---
        // Elliptical Base: Wider in X than Z
        let scaleX = 1.0;
        let scaleZ = 0.65; 
        
        // Taper Logic
        let width = 1.0;
        if (t < 0.2) {
             width = 1.0 + Math.sin(t * Math.PI * 2.5) * 0.1;
        } else {
             width = 1.1 - (t - 0.2) * 0.75;
        }
        
        vertex.x *= scaleX * width;
        vertex.z *= scaleZ * width;
        
        // Curve backwards (-X)
        const bend = Math.pow(t, 2.2) * 25.0;
        vertex.x -= bend;
        
        // --- DIAGONAL CUT ---
        const slope = 2.0; 
        const peakX = -35; 
        const maxH = height * 1.02 - (vertex.x - peakX) * slope;
        
        if (y > maxH) {
           vertex.y = maxH;
           vertex.x *= 0.98;
           vertex.z *= 0.98;
        }

        // Cap fix
        if (Math.abs(vertex.y - height/2) < 0.5) {
             vertex.y = maxH;
        }

        posAttr.setXYZ(i, vertex.x, vertex.y, vertex.z);
      }
      posAttr.needsUpdate = true;
    };

    // 1. MAIN FACADE (High Poly for smooth deformations)
    const geo = new THREE.CylinderGeometry(22, 34, height, 128, 60, false);
    deform(geo.attributes.position as THREE.BufferAttribute);
    geo.computeVertexNormals();
    geo.translate(0, height / 2, 0);

    // 2. HELIPAD SYSTEM
    const padY = 191;
    const padExtension = 28; 
    
    const padGeo = new THREE.CylinderGeometry(15, 14, 2, 32);
    padGeo.translate(padExtension, padY, 0);
    
    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(0, 0);
    wedgeShape.lineTo(22, 0);
    wedgeShape.lineTo(0, -18);
    wedgeShape.lineTo(0, 0);
    const wedgeExtrude = new THREE.ExtrudeGeometry(wedgeShape, { depth: 10, bevelEnabled: false });
    wedgeExtrude.center();
    
    const wedgePos = wedgeExtrude.attributes.position;
    for(let k=0; k<wedgePos.count; k++){
        const z = wedgePos.getZ(k);
        const y = wedgePos.getY(k);
        const taper = (y + 9) / 18.0; 
        wedgePos.setZ(k, z * (0.3 + 0.7*taper));
    }
    wedgeExtrude.translate(padExtension - 12, padY - 6, 0);

    return { geometry: geo, helipadGeo: padGeo, helipadSupportGeo: wedgeExtrude };
  }, []);

  return (
    <group position={position} scale={[scale, scale, scale]}>
      {/* 1. Procedural Facade Mesh */}
      <mesh geometry={geometry} castShadow receiveShadow>
         <meshPhysicalMaterial
            ref={materialRef}
            color="#112233" // Base color is overridden, but good for fallback
            roughness={0.1}
            metalness={0.9}
            
            // Glass Physics
            transmission={0.15}  // Light passes through
            thickness={20.0}     // Thick glass volume
            ior={1.52}           // Standard glass IOR
            
            // Coating
            clearcoat={1.0}
            clearcoatRoughness={0.05}
            specularIntensity={1.0}
            
            envMapIntensity={2.5} // Boost reflections for night scene
            side={THREE.DoubleSide}
            onBeforeCompile={onBeforeCompile}
        />
      </mesh>
      
      {/* 2. Helipad */}
      <group>
        <mesh geometry={helipadGeo} castShadow receiveShadow>
            <meshStandardMaterial color="#444444" roughness={0.5} metalness={0.5} />
        </mesh>
        <mesh geometry={helipadSupportGeo} castShadow receiveShadow>
            <meshStandardMaterial color="#667788" roughness={0.7} metalness={0.4} />
        </mesh>
        
        {/* Helipad Markings */}
        <group position={[28, 191 + 1.1, 0]} rotation={[-Math.PI/2, 0, 0]}>
            <mesh>
                <circleGeometry args={[8, 32]} />
                <meshBasicMaterial color="#222222" />
            </mesh>
            <mesh position={[0,0,0.1]}>
                 <ringGeometry args={[6, 6.5, 32]} />
                 <meshBasicMaterial color="#ffcc00" />
            </mesh>
            {/* H Symbol */}
            <mesh position={[0,0,0.1]}>
                 <planeGeometry args={[2, 6]} />
                 <meshBasicMaterial color="#eeeeee" />
            </mesh>
             <mesh position={[-2,0,0.2]}>
                 <planeGeometry args={[1.5, 6]} />
                 <meshBasicMaterial color="#eeeeee" />
            </mesh>
            <mesh position={[2,0,0.2]}>
                 <planeGeometry args={[1.5, 6]} />
                 <meshBasicMaterial color="#eeeeee" />
            </mesh>
            <mesh position={[0,0,0.2]}>
                 <planeGeometry args={[3, 1.5]} />
                 <meshBasicMaterial color="#eeeeee" />
            </mesh>
        </group>
      </group>

      {/* 3. Lights */}
      {/* Internal Core Glow */}
      <pointLight position={[0, 150, 0]} color="#00ddff" intensity={5} distance={500} decay={2} />

      {/* Top Beacon */}
      <mesh position={[-15, 260, 0]}>
         <sphereGeometry args={[2.5, 16, 16]} />
         <meshBasicMaterial color="#ff0000" />
      </mesh>
      <pointLight position={[-15, 260, 0]} color="#ff0000" intensity={30} distance={600} />
      
      {/* Base uplight */}
      <spotLight 
        position={[50, 0, 50]} 
        target-position={[0, 100, 0]} 
        color="#0066aa" 
        intensity={80} 
        angle={0.6} 
        penumbra={0.5} 
        distance={400}
      />
    </group>
  );
};

export default BitexcoTower;
