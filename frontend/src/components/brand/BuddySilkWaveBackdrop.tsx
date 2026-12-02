import { motion, useReducedMotion } from 'framer-motion';

interface BuddySilkWaveBackdropProps {
  variant?: 'hero' | 'app' | 'idle';
  className?: string;
}

interface StarSpec {
  id: string;
  x: string;
  y: string;
  size: number;
  tone: 'gold' | 'blue' | 'glint';
  delay: number;
  duration: number;
}

const heroStars: StarSpec[] = [
  { id: 's1', x: '11%', y: '72%', size: 18, tone: 'gold', delay: 0, duration: 3.4 },
  { id: 's2', x: '22%', y: '81%', size: 12, tone: 'blue', delay: 0.9, duration: 4.1 },
  { id: 's3', x: '34%', y: '67%', size: 14, tone: 'gold', delay: 1.4, duration: 3.6 },
  { id: 's4', x: '48%', y: '78%', size: 20, tone: 'gold', delay: 0.4, duration: 3.8 },
  { id: 's5', x: '62%', y: '70%', size: 13, tone: 'blue', delay: 1.8, duration: 4.3 },
  { id: 's6', x: '75%', y: '82%', size: 17, tone: 'gold', delay: 0.7, duration: 3.2 },
  { id: 's7', x: '87%', y: '69%', size: 15, tone: 'glint', delay: 1.1, duration: 3.9 },
  { id: 's8', x: '93%', y: '79%', size: 11, tone: 'gold', delay: 2.2, duration: 3.5 },
  { id: 's9', x: '16%', y: '34%', size: 11, tone: 'gold', delay: 1.5, duration: 4.4 },
  { id: 's10', x: '83%', y: '28%', size: 12, tone: 'blue', delay: 0.6, duration: 4.2 },
];

const starColorMap: Record<StarSpec['tone'], string> = {
  gold: '#C59648',
  blue: '#0066B2',
  glint: '#DFB86E',
};

/**
 * Ambient Porcelain-to-Ice-Blue backdrop featuring layered Corporate Blue & Metallic Gold
 * silk wave ribbons, twinkling 4-point star sparkles, and gold/blue shooting trails.
 * Respects `prefers-reduced-motion`.
 */
export function BuddySilkWaveBackdrop({
  variant = 'hero',
  className = '',
}: BuddySilkWaveBackdropProps) {
  const prefersReducedMotion = useReducedMotion();
  const isApp = variant === 'app';
  const showRichMotion = !isApp && !prefersReducedMotion;
  const visibleStars = isApp ? heroStars.slice(0, 4) : heroStars;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none overflow-hidden select-none ${
        isApp ? 'fixed inset-0 z-0' : 'absolute inset-0 z-0'
      } ${className}`}
      style={{
        background: isApp
          ? 'linear-gradient(180deg, #F8FAFC 0%, #F4F8FD 65%, #EBF3FB 100%)'
          : 'linear-gradient(180deg, #FFFFFF 0%, #F9FCFF 55%, #EAF2FB 100%)',
      }}
    >
      {/* Soft top corporate sky bloom */}
      <div
        className="absolute -top-28 left-1/2 h-80 w-[68vw] -translate-x-1/2 rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0, 91, 159, 0.06) 0%, rgba(197, 150, 72, 0.04) 48%, rgba(255,255,255,0) 75%)',
        }}
      />

      {/* Flowing horizontal translucent blue & champagne metallic gold silk waves */}
      <motion.svg
        viewBox="0 0 1440 360"
        preserveAspectRatio="none"
        className={`absolute bottom-0 left-[-4%] w-[108%] ${
          isApp ? 'h-48 opacity-40' : variant === 'idle' ? 'h-64 sm:h-80 opacity-95' : 'h-56 sm:h-72 opacity-90'
        }`}
        animate={
          showRichMotion
            ? {
                x: ['0%', '-1.8%', '0%'],
              }
            : undefined
        }
        transition={
          showRichMotion
            ? {
                duration: 20,
                repeat: Infinity,
                ease: 'easeInOut',
              }
            : undefined
        }
      >
        <defs>
          <linearGradient id="silkBlueDeep" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#005B9F" stopOpacity="0.18" />
            <stop offset="45%" stopColor="#0066B2" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#004C8C" stopOpacity="0.22" />
          </linearGradient>
          <linearGradient id="silkBlueBright" x1="0%" y1="0%" x2="100%" y2="10%">
            <stop offset="0%" stopColor="#0073CC" stopOpacity="0.10" />
            <stop offset="50%" stopColor="#0066B2" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#005B9F" stopOpacity="0.14" />
          </linearGradient>
          <linearGradient id="silkGoldRibbon" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#A97B2C" stopOpacity="0.25" />
            <stop offset="35%" stopColor="#DFB86E" stopOpacity="0.72" />
            <stop offset="68%" stopColor="#C59648" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#8B5E1A" stopOpacity="0.30" />
          </linearGradient>
          <linearGradient id="silkGoldHairline" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#C59648" stopOpacity="0.15" />
            <stop offset="50%" stopColor="#E6C782" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#B88635" stopOpacity="0.22" />
          </linearGradient>
        </defs>

        {/* Soft lower sky wash */}
        <path
          d="M0,190 C280,115 560,260 880,180 C1140,115 1310,165 1440,145 L1440,360 L0,360 Z"
          fill="url(#silkBlueBright)"
        />

        {/* Intersecting blue silk band */}
        <path
          d="M0,225 C310,295 610,135 950,210 C1180,260 1320,195 1440,175 L1440,360 L0,360 Z"
          fill="url(#silkBlueDeep)"
        />

        {/* Champagne gold ribbon swath */}
        <path
          d="M0,262 C290,192 640,298 990,212 C1190,162 1330,222 1440,204 L1440,248 C1310,268 1170,218 965,260 C620,330 305,232 0,292 Z"
          fill="url(#silkGoldRibbon)"
        />

        {/* Crisp specular gold & blue wave filaments */}
        <path
          d="M0,218 C320,145 645,270 960,185 C1165,130 1315,182 1440,162"
          stroke="url(#silkGoldHairline)"
          strokeWidth="2.2"
          fill="none"
        />
        <path
          d="M0,248 C340,312 670,168 1015,234 C1210,272 1340,216 1440,198"
          stroke="#0066B2"
          strokeOpacity="0.45"
          strokeWidth="1.8"
          fill="none"
        />
        <path
          d="M0,285 C390,220 715,318 1085,244 C1245,212 1355,236 1440,226"
          stroke="#DFB86E"
          strokeOpacity="0.65"
          strokeWidth="1.4"
          fill="none"
        />
      </motion.svg>

      {/* Subtle shooting-star trails along the silk waves on Login & Idle wall */}
      {!isApp && (
        <>
          <motion.div
            className="absolute left-[14%] bottom-[19%] h-[2px] w-28 rounded-full bg-gradient-to-r from-transparent via-[#DFB86E] to-[#C59648]"
            style={{ transform: 'rotate(-9deg)' }}
            animate={
              showRichMotion
                ? { x: [0, 340], y: [0, -54], opacity: [0, 0.9, 0] }
                : { opacity: 0.35 }
            }
            transition={
              showRichMotion
                ? { duration: 4.8, repeat: Infinity, repeatDelay: 3.5, ease: 'easeOut' }
                : undefined
            }
          />
          <motion.div
            className="absolute right-[18%] bottom-[22%] h-[2px] w-24 rounded-full bg-gradient-to-r from-transparent via-[#3B82F6] to-[#005B9F]"
            style={{ transform: 'rotate(-7deg)' }}
            animate={
              showRichMotion
                ? { x: [0, -280], y: [0, 36], opacity: [0, 0.75, 0] }
                : { opacity: 0.25 }
            }
            transition={
              showRichMotion
                ? { duration: 5.4, delay: 2.2, repeat: Infinity, repeatDelay: 4.5, ease: 'easeOut' }
                : undefined
            }
          />
        </>
      )}

      {/* 4-point twinkling star sparkles */}
      {visibleStars.map((star) => (
        <motion.svg
          key={star.id}
          width={star.size}
          height={star.size}
          viewBox="0 0 24 24"
          className="absolute"
          style={{ left: star.x, top: star.y }}
          animate={
            showRichMotion
              ? {
                  scale: [0.75, 1.22, 0.75],
                  opacity: [0.35, 0.95, 0.35],
                }
              : { opacity: isApp ? 0.28 : 0.65 }
          }
          transition={
            showRichMotion
              ? {
                  duration: star.duration,
                  delay: star.delay,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }
              : undefined
          }
        >
          <path
            d="M12 0 L14.4 9.6 L24 12 L14.4 14.4 L12 24 L9.6 14.4 L0 12 L9.6 9.6 Z"
            fill={starColorMap[star.tone]}
          />
        </motion.svg>
      ))}
    </div>
  );
}
