import React from 'react';
import Landmark81 from './Landmark81';
import BitexcoTower from './BitexcoTower';
import MarinaTower from './MarinaTower';
import MapGround from './MapGround';
import FireworksManager from './FireworksManager';
import { Text, Text3D } from '@react-three/drei';

interface SceneProps {
  isFireworksEnabled: boolean;
}

const Scene: React.FC<SceneProps> = ({ isFireworksEnabled }) => {
  return (
    <group>
      {/* Map and Ground */}
      <MapGround />

      {/* Landmark 81 centered at 0,0,0 */}
      <Landmark81 position={[0, 0, 0]} scale={1.5} />

      {/* 
         Bitexco Financial Tower 
         Position: [-1938, 0, 2588]
      */}
      <BitexcoTower position={[-1938, 0, 2588]} scale={1.5} />
      
      {/* 
         Saigon Marina Tower (Marina Central Tower)
         Real-world coordinates relative to Landmark 81:
         Landmark 81: 10.795354, 106.722085
         Marina: 10.782747, 106.707793
         Approx Calculation:
         dLat = -0.012607 deg => Z = +1394m
         dLon = -0.014292 deg => X = -1562m
      */}
      <MarinaTower position={[-1560, 0, 1400]} scale={1.5} />

      {/* 3D Text Labels on the ground/floating near the building */}
      <group position={[120, 1, 120]}>
        {/* Celebration Text - 3D */}
        <Text3D
          font="https://unpkg.com/three@0.160.0/examples/fonts/helvetiker_bold.typeface.json"
          size={35}
          height={6}
          curveSegments={12}
          bevelEnabled
          bevelThickness={1}
          bevelSize={0.5}
          bevelOffset={0}
          bevelSegments={5}
          position={[0, 0, -60]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          Happy Lunar New Year
          <meshStandardMaterial color="#ff3333" roughness={0.3} metalness={0.4} />
        </Text3D>

        {/* Location Text - 3D */}
        <Text3D
          font="https://unpkg.com/three@0.160.0/examples/fonts/helvetiker_bold.typeface.json"
          size={25}
          height={4}
          curveSegments={12}
          bevelEnabled
          bevelThickness={1}
          bevelSize={0.5}
          bevelOffset={0}
          bevelSegments={5}
          position={[0, 0, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          Ho Chi Minh City
          <meshStandardMaterial color="#ffaa00" roughness={0.3} metalness={0.6} />
        </Text3D>

        {/* Credits - Keep flat or simple for readability */}
        <Text
          position={[0, 2, 50]}
          fontSize={12}
          color="#cccccc"
          anchorX="left"
          anchorY="middle"
          rotation={[-Math.PI / 2, 0, 0]} 
        >
          Concept by Shahnab
        </Text>
      </group>

      {/* Fireworks System */}
      {isFireworksEnabled && <FireworksManager />}
    </group>
  );
};

export default Scene;