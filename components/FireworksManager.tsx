import React, { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import Firework, { FireworkType } from './Firework';

const FireworksManager: React.FC = () => {
  const [fireworks, setFireworks] = useState<{ 
    id: number; 
    position: [number, number, number]; 
    colors: THREE.Color[]; 
    type: FireworkType;
    scale: number;
    textChar?: string;
  }[]>([]);
  
  const nextId = useRef(0);
  const timer = useRef(0);
  const nextLaunchTime = useRef(0);

  // --- TEXT SEQUENCE LOGIC ---
  const TEXT_PHRASE = "CHUC MUNG NAM MOI"; 
  const textSequenceTimer = useRef(10); // Start with an initial delay so scene loads first
  const TEXT_SEQUENCE_INTERVAL = 12.0; // Trigger full phrase every 12 seconds
  const LETTER_SPACING = 70; // Width between letters

  // --- SOPHISTICATED PALETTES ---
  const PALETTES = {
    // Classics
    CLASSIC_GOLD: [new THREE.Color('#ffcc00'), new THREE.Color('#ffaa00')],
    CLASSIC_SILVER: [new THREE.Color('#ffffff'), new THREE.Color('#999999')],
    
    // Gradients & Combinations
    GOLD_TO_RED: [new THREE.Color('#ffd700'), new THREE.Color('#ff0000')], // Shift gold -> red
    CYAN_TO_PURPLE: [new THREE.Color('#00ffff'), new THREE.Color('#aa00ff')],
    LIME_TO_BLUE: [new THREE.Color('#ccff00'), new THREE.Color('#0066ff')],
    RED_TO_WHITE: [new THREE.Color('#ff0000'), new THREE.Color('#ffffff')],
    
    // Artistic
    AQUA_PINK: [new THREE.Color('#00ffff'), new THREE.Color('#ff69b4')],
    SUNSET_GLOW: [new THREE.Color('#ff4500'), new THREE.Color('#ff0099'), new THREE.Color('#ffd700')],
    BERRY_BLAST: [new THREE.Color('#cc0066'), new THREE.Color('#ff99cc')],
    
    // High Energy
    ELECTRIC: [new THREE.Color('#ffff00'), new THREE.Color('#00ffff'), new THREE.Color('#ff00ff')],
    RAINBOW: [
        new THREE.Color('#ff0000'), new THREE.Color('#ff7f00'), new THREE.Color('#ffff00'),
        new THREE.Color('#00ff00'), new THREE.Color('#0000ff'), new THREE.Color('#4b0082'), new THREE.Color('#9400d3')
    ],
    
    // Themes
    LUCKY_RED: [new THREE.Color('#ff0000'), new THREE.Color('#ff3333')],
    IMPERIAL_YELLOW: [new THREE.Color('#ffd700'), new THREE.Color('#ffaa00')],
    PROSPERITY: [new THREE.Color('#4b0082'), new THREE.Color('#ffd700')], // Purple/Gold
    
    // Soft
    PASTEL_SKY: [new THREE.Color('#ffb7b2'), new THREE.Color('#c7ceea'), new THREE.Color('#e2f0cb')],
    TROPICAL: [new THREE.Color('#ff5e00'), new THREE.Color('#ffea00'), new THREE.Color('#00ff00')],
  };

  useFrame((state, delta) => {
    timer.current += delta;
    textSequenceTimer.current += delta;

    // --- TEXT FIREWORK LAUNCHER (Full Phrase) ---
    // Text stays at Landmark 81 (origin) for consistency
    if (textSequenceTimer.current > TEXT_SEQUENCE_INTERVAL) {
      textSequenceTimer.current = 0;
      
      const totalWidth = (TEXT_PHRASE.length - 1) * LETTER_SPACING;
      const startX = -totalWidth / 2;
      
      // Use lucky colors for text
      const textColors = Math.random() > 0.5 ? PALETTES.LUCKY_RED : PALETTES.IMPERIAL_YELLOW;
      
      const newTextFireworks: typeof fireworks = [];

      for (let i = 0; i < TEXT_PHRASE.length; i++) {
        const char = TEXT_PHRASE[i];
        if (char !== ' ') {
          newTextFireworks.push({
            id: nextId.current++,
            position: [startX + i * LETTER_SPACING, 950, 150],
            colors: textColors,
            type: 'text' as FireworkType,
            scale: 1.5,
            textChar: char
          });
        }
      }

      setFireworks((prev) => {
        // Increase buffer to handle text + multi-tower fireworks
        const kept = prev.length > 80 ? prev.slice(prev.length - 80) : prev;
        return [...kept, ...newTextFireworks];
      });
    }
    
    // --- RANDOM FIREWORK LAUNCHER ---
    if (timer.current > nextLaunchTime.current) {
      timer.current = 0;
      nextLaunchTime.current = 0.25 + Math.random() * 0.6; // Slightly faster rhythm
      
      // --- POSITION LOGIC ---
      // Distribute fireworks between Landmark 81, Bitexco, and Marina Tower
      const locationRoll = Math.random();
      
      let centerX = 0;
      let centerZ = 0;
      let baseHeight = 500;
      
      if (locationRoll < 0.33) {
          // Landmark 81 Position (Tallest)
          centerX = 0;
          centerZ = 0;
          baseHeight = 500; 
      } else if (locationRoll < 0.66) {
          // Bitexco Financial Tower Position (Medium)
          centerX = -1938;
          centerZ = 2588;
          baseHeight = 350; 
      } else {
          // Marina Central Tower Position (Shortest of the three, but closer to camera/Bitexco)
          centerX = -1560;
          centerZ = 1400;
          baseHeight = 300; 
      }

      // Random offset from the selected building
      const heightVar = 400; 
      const spawnHeight = baseHeight + Math.random() * heightVar;
      
      const minRadius = 100; 
      const maxRadius = 600;
      const radius = minRadius + Math.random() * (maxRadius - minRadius);
      const angle = Math.random() * Math.PI * 2;
      
      const pos: [number, number, number] = [
        centerX + Math.cos(angle) * radius,
        spawnHeight,
        centerZ + Math.sin(angle) * radius
      ];

      // --- SHOW LOGIC (Probability Distributions) ---
      let type: FireworkType = 'peony';
      let colors: THREE.Color[] = PALETTES.LUCKY_RED;
      let scale = 1.0;
      
      const roll = Math.random();

      if (roll < 0.15) {
          type = 'chrysanthemum';
          colors = Math.random() > 0.5 ? PALETTES.GOLD_TO_RED : PALETTES.RED_TO_WHITE;
          scale = 1.2;
      } else if (roll < 0.25) {
          type = 'dahlia';
          colors = Math.random() > 0.5 ? PALETTES.TROPICAL : PALETTES.RAINBOW;
          scale = 1.3;
      } else if (roll < 0.35) {
          type = 'double-ring';
          colors = Math.random() > 0.5 ? PALETTES.LIME_TO_BLUE : PALETTES.PROSPERITY;
      } else if (roll < 0.45) {
          type = Math.random() > 0.5 ? 'glitter' : 'crackling';
          colors = PALETTES.CLASSIC_SILVER;
          scale = 0.9;
      } else if (roll < 0.52) {
          type = 'spiral';
          colors = PALETTES.ELECTRIC;
          scale = 1.1;
      } else if (roll < 0.60) {
          type = 'strobe';
          colors = PALETTES.PASTEL_SKY;
      } else if (roll < 0.70) {
          type = 'pistil';
          colors = PALETTES.CYAN_TO_PURPLE;
      } else if (roll < 0.76) {
          type = 'saturn';
          colors = PALETTES.BERRY_BLAST;
      } else if (roll < 0.82) {
          // REPLACED HEART WITH SPHERICAL COLORFUL FIREWORK
          type = 'peony'; // Spherical shape
          colors = PALETTES.RAINBOW; // Colorful
          scale = 1.2;
      } else {
          type = Math.random() > 0.5 ? 'peony' : 'diadem';
          const allPalettes = Object.values(PALETTES);
          colors = allPalettes[Math.floor(Math.random() * allPalettes.length)];
          scale = 0.8 + Math.random() * 0.5;
      }

      const newFirework = {
        id: nextId.current++,
        position: pos,
        colors: colors,
        type: type,
        scale: scale, 
      };

      setFireworks((prev) => {
        // Keep performance in check
        const kept = prev.length > 80 ? prev.slice(prev.length - 80) : prev;
        return [...kept, newFirework];
      });
    }
  });

  return (
    <group>
      {fireworks.map((fw) => (
        <Firework 
          key={fw.id} 
          position={fw.position} 
          colors={fw.colors} 
          type={fw.type}
          scale={fw.scale}
          textChar={fw.textChar}
        />
      ))}
    </group>
  );
};

export default FireworksManager;