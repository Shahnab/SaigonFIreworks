import React from 'react';

interface Building {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

interface UIOverlayProps {
  buildings: Building[];
  selectedBuildingId: string;
  onSelectBuilding: (id: string) => void;
  isAutoRotate: boolean;
  onToggleAutoRotate: () => void;
  isFireworksEnabled: boolean;
  onToggleFireworks: () => void;
}

const UIOverlay: React.FC<UIOverlayProps> = ({ 
  buildings, 
  selectedBuildingId, 
  onSelectBuilding,
  isAutoRotate,
  onToggleAutoRotate,
  isFireworksEnabled,
  onToggleFireworks
}) => {
  const selectedBuilding = buildings.find(b => b.id === selectedBuildingId) || buildings[0];

  // Helper to split building name for styling (e.g., "Landmark" thin, "81" bold)
  const renderBuildingName = (name: string) => {
    const parts = name.split(' ');
    // If name is short, just return it
    if (parts.length < 2) return <span className="font-light">{name}</span>;
    
    // Logic: First word Thin, rest Normal/Medium
    // We use flex gap in parent to separate them, so no margin needed here
    return (
      <>
        <span className="font-thin text-white/90">{parts[0]}</span>
        <span className="font-medium text-white">{parts.slice(1).join(' ')}</span>
      </>
    );
  };

  return (
    <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-5 md:p-10 lg:p-12 z-10 select-none overflow-hidden">
      
      {/* Top Bar */}
      <div className="flex justify-between items-start w-full pointer-events-auto">
         {/* Branding */}
         <div className="flex flex-col">
            <h1 className="text-white font-extralight text-lg sm:text-xl md:text-2xl tracking-[0.2em] md:tracking-[0.3em] uppercase">
              Saigon<span className="font-semibold text-white/90">Firework</span>
            </h1>
            <div className="h-[1px] w-8 md:w-12 bg-white/30 my-2"></div>
            <p className="text-white/50 text-[9px] md:text-xs tracking-[0.3em] uppercase">
              Lunar New Year
            </p>
         </div>

         {/* Controls Container */}
         <div className="flex flex-col items-end gap-2 md:gap-4">
            {/* Minimalist Dropdown */}
            <div className="relative group">
              <select 
                value={selectedBuildingId}
                onChange={(e) => onSelectBuilding(e.target.value)}
                className="appearance-none bg-black/20 hover:bg-black/40 backdrop-blur-md text-white/80 border border-white/10 rounded-sm py-2 pl-3 pr-8 md:pl-4 md:pr-12 focus:outline-none focus:border-white/30 focus:bg-black/50 cursor-pointer font-light uppercase tracking-[0.1em] md:tracking-[0.15em] text-[10px] md:text-xs transition-all duration-300 w-40 sm:w-56 md:w-64"
              >
                {buildings.map(b => (
                  <option key={b.id} value={b.id} className="bg-black text-white/90 py-2 font-sans">
                    {b.name}
                  </option>
                ))}
              </select>
              {/* Minimal Chevron */}
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 md:px-4 text-white/60">
                <svg className="fill-current h-2 w-2" viewBox="0 0 20 20"><path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"/></svg>
              </div>
            </div>

            <div className="flex gap-2">
                {/* Fireworks Toggle Button */}
                <button 
                  onClick={onToggleFireworks}
                  className={`
                    group flex items-center gap-2 px-3 py-2 rounded-sm backdrop-blur-md border transition-all duration-500 ease-out
                    ${isFireworksEnabled 
                      ? 'bg-white/10 border-white/30 text-white shadow-[0_0_15px_rgba(255,255,255,0.1)]' 
                      : 'bg-transparent border-white/5 text-white/30 hover:text-white/60 hover:border-white/10'}
                  `}
                >
                  <svg className={`w-3 h-3 ${isFireworksEnabled ? 'text-yellow-400' : 'text-current opacity-50'}`} fill="currentColor" viewBox="0 0 20 20">
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                  </svg>
                  <span className="text-[9px] md:text-[10px] uppercase tracking-[0.2em] font-medium hidden sm:inline-block">
                    {isFireworksEnabled ? 'Fireworks' : 'No FX'}
                  </span>
                </button>

                {/* Orbit Toggle Button */}
                <button 
                  onClick={onToggleAutoRotate}
                  className={`
                    group flex items-center gap-2 md:gap-3 px-3 py-2 md:px-5 rounded-sm backdrop-blur-md border transition-all duration-500 ease-out
                    ${isAutoRotate 
                      ? 'bg-white/5 border-white/20 text-white' 
                      : 'bg-transparent border-white/5 text-white/30 hover:text-white/60 hover:border-white/10'}
                  `}
                >
                  <div className="relative w-2 h-2 flex items-center justify-center">
                     <div className={`absolute inset-0 border border-current rounded-full opacity-60 ${isAutoRotate ? 'animate-spin border-t-transparent' : 'hidden'}`}></div>
                     <div className={`w-1 h-1 bg-current rounded-full ${isAutoRotate ? 'animate-pulse' : ''}`}></div>
                  </div>
                  <span className="text-[9px] md:text-[10px] uppercase tracking-[0.2em] md:tracking-[0.25em] font-medium">
                    {isAutoRotate ? 'Orbit' : 'Paused'}
                  </span>
                </button>
            </div>
         </div>
      </div>

      {/* Bottom Info Area */}
      <div className="pointer-events-auto flex items-end justify-between w-full">
        
        {/* Building Details */}
        <div className="relative pl-4 md:pl-8 transition-all duration-700 ease-in-out max-w-[60%] sm:max-w-[70%] md:max-w-none">
           {/* Vertical Line Decoration */}
           <div className="absolute left-0 top-1 bottom-1 w-[1px] bg-gradient-to-b from-transparent via-white/40 to-transparent"></div>
           
           {/* Dynamic Building Name */}
           <h2 className="text-2xl sm:text-3xl md:text-5xl uppercase tracking-[0.1em] mb-2 leading-none flex flex-wrap gap-x-2 md:gap-x-3">
             {renderBuildingName(selectedBuilding.name)}
           </h2>
           
           {/* Coordinates / Status */}
           <div className="flex flex-wrap items-center gap-3 md:gap-4 text-white/50 font-mono text-[9px] md:text-xs tracking-widest mt-2 md:mt-3">
              <div className="flex items-center gap-2">
                 <span className={`w-1 h-1 rounded-full ${isFireworksEnabled ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]' : 'bg-gray-500'}`}></span>
                 <span>FIREWORKS</span>
              </div>
              
              {/* Coordinates - hidden on very small screens if needed, or wrap */}
              <div className="hidden sm:flex items-center gap-3">
                <span className="text-white/10">|</span>
                <span>LAT {selectedBuilding.lat.toFixed(4)}°</span>
                <span className="text-white/10">|</span>
                <span>LON {selectedBuilding.lon.toFixed(4)}°</span>
              </div>
           </div>
        </div>

        {/* Footer Credits */}
        <div className="text-right opacity-60 hover:opacity-100 transition-opacity duration-300">
           <p className="text-white text-[9px] tracking-[0.3em] uppercase">
             Design Concept
           </p>
           <p className="text-white/40 text-[9px] tracking-[0.2em] uppercase mt-1">
             By Shahnab
           </p>
        </div>
      </div>
      
      {/* Subtle Vignette Overlay via CSS */}
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_center,transparent_0%,rgba(0,0,0,0.4)_100%)] z-0"></div>
    </div>
  );
};

export default UIOverlay;