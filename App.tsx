import React, { Suspense, useState, useRef, useEffect } from 'react';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { OrbitControls, Stars, Environment } from '@react-three/drei';
import * as THREE from 'three';
import Scene from './components/Scene';
import UIOverlay from './components/UIOverlay';

// Building Data Definition
export const BUILDINGS = [
  { id: 'landmark81', name: 'Landmark 81 Building', lat: 10.795354, lon: 106.722085 },
  { id: 'bitexco', name: 'Bitexco Financial Tower', lat: 10.771576, lon: 106.704258 },
  { id: 'marina', name: 'Marina Central Tower', lat: 10.782747, lon: 106.707793 },
];

// Camera View Configuration
const CAMERA_VIEWS = {
  landmark81: {
    // Look at Landmark 81 (0,0,0)
    // Positioned to see the "Chuc Mung Nam Moi" text clearly
    position: [1800, 1200, 1800], 
    target: [0, 400, 0]
  },
  bitexco: {
    position: [-1938 + 1200, 1000, 2588 + 1200], 
    target: [-1938, 200, 2588]
  },
  marina: {
    position: [-1560 + 1000, 800, 1400 + 1000], 
    target: [-1560, 150, 1400]
  }
};

interface CameraControllerProps {
  selectedId: string;
  isAutoRotate: boolean;
  setIsAutoRotate: (v: boolean) => void;
}

const CameraController: React.FC<CameraControllerProps> = ({ selectedId, isAutoRotate, setIsAutoRotate }) => {
  const { camera, controls } = useThree();
  
  // State to track if we are in the initial "Cinematic Intro" or standard transition
  const [mode, setMode] = useState<'INTRO' | 'TRANSITION' | 'IDLE'>('INTRO');
  
  const targetViewRef = useRef(CAMERA_VIEWS.landmark81);
  const introStartTime = useRef<number | null>(null);
  
  // Intro Configuration
  const INTRO_DURATION = 5.5; // Seconds
  const INTRO_START_POS = new THREE.Vector3(4500, 3500, 4500); // High and far
  const INTRO_START_TARGET = new THREE.Vector3(0, 0, 0);

  // Handle User Interruption (Drag/Zoom)
  useEffect(() => {
    if (!controls) return;
    // @ts-ignore
    const orbitControls = controls as any;
    
    const onStart = () => {
      // If user grabs control, stop auto rotate and any automated movement
      if (mode !== 'IDLE') {
        setMode('IDLE');
      }
      setIsAutoRotate(false);
    };

    orbitControls.addEventListener('start', onStart);
    return () => {
      orbitControls.removeEventListener('start', onStart);
    };
  }, [controls, mode, setIsAutoRotate]);

  // Handle Building Selection Changes
  useEffect(() => {
    const view = CAMERA_VIEWS[selectedId as keyof typeof CAMERA_VIEWS];
    if (view) {
        // @ts-ignore
        targetViewRef.current = view;
        // If we were idle, start transitioning. 
        // If we are in INTRO, we let INTRO finish (or user interrupt) unless logic dictates otherwise.
        // For smoother UX, if user clicks menu during intro, we switch to transition immediately.
        if (mode === 'IDLE') {
           setMode('TRANSITION');
        }
    }
  }, [selectedId]);

  useFrame((state, delta) => {
    if (!controls) return;
    
    // Type casting for controls target
    // @ts-ignore
    const currentTarget = controls.target as THREE.Vector3;

    // --- 1. CINEMATIC INTRO MODE ---
    if (mode === 'INTRO') {
        if (introStartTime.current === null) introStartTime.current = state.clock.elapsedTime;
        
        const elapsed = state.clock.elapsedTime - introStartTime.current;
        const t = Math.min(elapsed / INTRO_DURATION, 1.0);
        
        // Easing: Cubic Out (Fast start, slow finish)
        const ease = 1 - Math.pow(1 - t, 3);
        
        // Target Destination (Landmark 81 view)
        const destPos = new THREE.Vector3(...CAMERA_VIEWS.landmark81.position as [number,number,number]);
        const destLook = new THREE.Vector3(...CAMERA_VIEWS.landmark81.target as [number,number,number]);

        // Calculate Orbital Swing
        const spiralAngle = (1 - ease) * Math.PI * 0.7; // Rotate 120 degrees during approach
        const currentPosBase = new THREE.Vector3().lerpVectors(INTRO_START_POS, destPos, ease);
        
        // Apply rotation around Y axis for the spiral effect
        const x = currentPosBase.x * Math.cos(spiralAngle) - currentPosBase.z * Math.sin(spiralAngle);
        const z = currentPosBase.x * Math.sin(spiralAngle) + currentPosBase.z * Math.cos(spiralAngle);
        
        state.camera.position.set(x, currentPosBase.y, z);
        
        // Smoothly adjust lookAt target
        currentTarget.lerpVectors(INTRO_START_TARGET, destLook, ease);
        
        state.camera.lookAt(currentTarget);
        // @ts-ignore
        controls.update();

        if (t >= 1.0) {
            setMode('IDLE');
        }
    } 
    // --- 2. STANDARD TRANSITION MODE (Between Buildings) ---
    else if (mode === 'TRANSITION') {
        const targetPosArray = targetViewRef.current.position as [number, number, number];
        const targetLookAtArray = targetViewRef.current.target as [number, number, number];

        const targetPos = new THREE.Vector3(...targetPosArray);
        const targetLookAt = new THREE.Vector3(...targetLookAtArray);

        // Standard Lerp
        const step = delta * 2.5;
        state.camera.position.lerp(targetPos, step);
        currentTarget.lerp(targetLookAt, step);
        // @ts-ignore
        controls.update();

        // Check completion
        if (state.camera.position.distanceTo(targetPos) < 10 && currentTarget.distanceTo(targetLookAt) < 10) {
            setMode('IDLE');
        }
    }
    // --- 3. IDLE MODE (Manual Auto-Rotate) ---
    else if (mode === 'IDLE' && isAutoRotate) {
        // We implement manual orbit to ensure it rotates around the CURRENT target,
        // which might be different from (0,0,0) (e.g. Bitexco).
        
        // Reduced speed for slower, more cinematic rotation
        const speed = 0.15 * delta;
        
        // Vector from target to camera
        const offset = new THREE.Vector3().subVectors(state.camera.position, currentTarget);
        
        // Rotate that vector around Y axis
        offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), speed);
        
        // New camera position
        state.camera.position.copy(currentTarget).add(offset);
        state.camera.lookAt(currentTarget);
        
        // Update controls to sync
        // @ts-ignore
        controls.update();
    }
  });

  return null;
};

const App: React.FC = () => {
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>(BUILDINGS[0].id);
  const [isAutoRotate, setIsAutoRotate] = useState<boolean>(true);
  const [isFireworksEnabled, setIsFireworksEnabled] = useState<boolean>(true);

  return (
    <div className="relative w-full h-full bg-black">
      <UIOverlay 
        buildings={BUILDINGS}
        selectedBuildingId={selectedBuildingId}
        onSelectBuilding={setSelectedBuildingId}
        isAutoRotate={isAutoRotate}
        onToggleAutoRotate={() => setIsAutoRotate(!isAutoRotate)}
        isFireworksEnabled={isFireworksEnabled}
        onToggleFireworks={() => setIsFireworksEnabled(!isFireworksEnabled)}
      />
      
      <Canvas
        // Initial position is handled by CameraController INTRO logic, 
        // but we set a default here to prevent glitches before first frame.
        camera={{ position: [4500, 3500, 4500], fov: 45, near: 1, far: 40000 }}
        gl={{ 
          antialias: true, 
          toneMappingExposure: 1.0, 
          powerPreference: "high-performance" 
        }}
        dpr={[1, 2]}
      >
        <CameraController 
          selectedId={selectedBuildingId} 
          isAutoRotate={isAutoRotate}
          setIsAutoRotate={setIsAutoRotate}
        />

        {/* Deep Night Sky Color */}
        <color attach="background" args={['#020408']} />
        
        {/* Cinematic Fog */}
        <fog attach="fog" args={['#020408', 4000, 25000]} />
        
        {/* Cinematic Lighting */}
        <ambientLight intensity={0.2} color="#ccddff" />
        <directionalLight position={[-100, 500, 200]} intensity={1.5} color="#aaddff" />
        <pointLight position={[200, 600, 200]} intensity={1} color="#ffaa00" distance={2000} />
        
        <Suspense fallback={null}>
          <Scene isFireworksEnabled={isFireworksEnabled} />
          <Environment preset="night" />
        </Suspense>
        
        <OrbitControls 
          makeDefault 
          enablePan={true} 
          enableZoom={true} 
          enableRotate={true}
          maxPolarAngle={Math.PI / 2 - 0.05} // Prevent going below ground
          minDistance={100}
          maxDistance={15000} 
          // We handle autoRotate manually in CameraController to support dynamic targets
          autoRotate={false} 
          zoomSpeed={0.8}
          rotateSpeed={0.5}
        />
        
        <Stars radius={5000} depth={50} count={3000} factor={4} saturation={0} fade speed={0.5} />
      </Canvas>
    </div>
  );
};

export default App;