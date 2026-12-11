import type { CSSProperties } from 'react';
import './LogoLoader.css';

// Les tres peces del logo de ProTube, amb coordenades relatives al centre del triangle.
// Cada peça té un desplaçament (dx, dy) cap a fora, una volta sobre si mateixa (tilt) i un petit retard (delay)
// perquè no es moguin totes alhora i l'animació sembli més natural.
const PIECES = [
  { points: '-108,-127 -57,-157 103,-65 50,-33', dx: -2, dy: -70, tilt: 360, delay: 0 },
  { points: '-111,-62 -56,-33 -56,91 -5,120 -56,153 -111,121', dx: -50, dy: 50, tilt: 360, delay: 70 },
  { points: '-3,0 50,30 158,-32 159,30 50,91 -3,60', dx: 65, dy: 27, tilt: 360, delay: 140 },
];

interface LogoLoaderProps {
  size?: number;
}

// Logo animat per a la pantalla de càrrega: les peces se separen, fan dues voltes i es tornen a unir
// amb un petit rebot.
// És decoratiu (aria-hidden): el contenidor que el fa servir ha de tenir role="status" i el text.
export default function LogoLoader({ size = 96 }: LogoLoaderProps) {
  return (
    <svg
      className="logo-loader"
      viewBox="-116 -162 280 320"
      width={size}
      height={(size * 320) / 280}
      aria-hidden="true"
      focusable="false"
      data-testid="logo-loader"
    >
      <g className="logo-loader__orbit">
        {/* Cercle invisible centrat a l'origen perquè l'eix de gir sigui el centre del logo */}
        <circle r="200" fill="none" stroke="none" />
        {PIECES.map((piece, index) => (
          <polygon
            key={index}
            className="logo-loader__piece"
            points={piece.points}
            style={
              {
                '--dx': `${piece.dx}px`,
                '--dy': `${piece.dy}px`,
                '--tilt': `${piece.tilt}deg`,
                '--delay': `${piece.delay}ms`,
              } as CSSProperties
            }
          />
        ))}
      </g>
    </svg>
  );
}
