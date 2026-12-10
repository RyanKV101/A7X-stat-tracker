import { useId, type CSSProperties, type Ref } from "react";

/** The membrane outline: shoulder (right) -> arm -> finger tips with scalloped edges -> body. */
const MEMBRANE =
  "M255 32 Q205 20 160 22 L120 14 Q60 12 8 26 Q60 52 38 104 Q92 92 112 132 Q170 96 252 84 Q258 58 255 32 Z";
/** Every bone, for the dark shading that fades out from them. */
const BONES =
  "M255 32 Q205 20 160 22 M160 22 L120 14 M160 22 Q125 14 90 15 M160 22 Q135 38 112 52 M160 22 Q150 46 140 70 M90 15 Q50 17 8 26 M112 52 Q72 74 38 104 M140 70 Q122 100 112 132 M255 32 Q258 58 252 84";
const BLACK = "#0b090a";

type BatWingProps = {
  /** The right wing is the left one mirrored. */
  side: "left" | "right";
  className?: string;
  style?: CSSProperties;
  ref?: Ref<SVGSVGElement>;
};

/**
 * One bat wing (#45), drawn for this site (not the Deathbat, #39): black bones (arm, thumb claw,
 * three fingers) with a membrane that is black along the bones and fades to bone white away
 * from them. Decorative only.
 */
export function BatWing({ side, className, style, ref }: BatWingProps) {
  const id = useId();
  const clip = `${id}-clip`;
  const soft = `${id}-soft`;
  const skin = `${id}-skin`;
  return (
    <svg
      ref={ref}
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 260 150"
      className={className}
      style={style}
    >
      <defs>
        <clipPath id={clip}>
          <path d={MEMBRANE} />
        </clipPath>
        <filter id={soft} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        {/* Warm bone, a little darker towards the tips, like skin with light behind it. */}
        <radialGradient id={skin} cx="0.72" cy="0.55" r="0.85">
          <stop offset="0" stopColor="#ece3d5" />
          <stop offset="0.6" stopColor="#d6cab8" />
          <stop offset="1" stopColor="#a99c8a" />
        </radialGradient>
      </defs>
      <g transform={side === "right" ? "translate(260 0) scale(-1 1)" : undefined}>
        <path d={MEMBRANE} fill={`url(#${skin})`} fillOpacity="0.94" />
        <g clipPath={`url(#${clip})`}>
          <path
            d={BONES}
            stroke={BLACK}
            strokeWidth="22"
            strokeLinecap="round"
            fill="none"
            filter={`url(#${soft})`}
          />
          <path
            d={BONES}
            stroke={BLACK}
            strokeWidth="8"
            strokeOpacity="0.85"
            strokeLinecap="round"
            fill="none"
            filter={`url(#${soft})`}
          />
        </g>
        <path
          d="M150 30 Q95 40 60 70 M155 40 Q120 70 96 104 M165 50 Q170 80 160 108 M200 44 Q210 70 205 92 M100 24 Q70 34 40 52"
          stroke="#4a3c42"
          strokeWidth="0.6"
          strokeOpacity="0.5"
          fill="none"
        />
        {/* Thin antique-gold rim, so the wing reads against the dark page without a glow. */}
        <path
          d={MEMBRANE}
          fill="none"
          stroke="#9a7a22"
          strokeOpacity="0.75"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        <path
          d="M255 32 Q205 20 160 22"
          stroke={BLACK}
          strokeWidth="5"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M160 22 L120 14 M160 22 Q125 14 90 15 M160 22 Q135 38 112 52 M160 22 Q150 46 140 70"
          stroke={BLACK}
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M90 15 Q50 17 8 26 M112 52 Q72 74 38 104 M140 70 Q122 100 112 132"
          stroke={BLACK}
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="160" cy="22" r="4" fill={BLACK} />
        <circle cx="90" cy="15" r="2.2" fill={BLACK} />
        <circle cx="112" cy="52" r="2.2" fill={BLACK} />
        <circle cx="140" cy="70" r="2.2" fill={BLACK} />
        <path d="M160 22 Q154 10 146 6 Q153 13 155 21 Z" fill={BLACK} />
        {/* Light catching the top of the arm and fingers. */}
        <path
          d="M252 30 Q205 18.5 160 20.5 M158 20.5 Q125 12.5 90 13.5 Q50 15.5 9 24.5"
          stroke="#d6b456"
          strokeOpacity="0.55"
          strokeWidth="0.8"
          strokeLinecap="round"
          fill="none"
        />
      </g>
    </svg>
  );
}
