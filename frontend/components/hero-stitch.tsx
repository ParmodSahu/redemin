'use client';
import { motion } from 'framer-motion';

/** A line of topstitching that sews itself once when the page opens. */
export function HeroStitch() {
  return (
    <svg viewBox="0 0 420 26" preserveAspectRatio="xMinYMid meet" className="my-7 h-6 w-full max-w-[420px]" aria-hidden>
      <defs>
        <mask id="sew">
          <motion.rect
            x="0"
            y="0"
            height="26"
            fill="#fff"
            initial={{ width: 0 }}
            animate={{ width: 420 }}
            transition={{ duration: 1.6, ease: 'easeInOut', delay: 0.2 }}
          />
        </mask>
      </defs>
      <g mask="url(#sew)" fill="none" stroke="#D3A05C" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="13 9">
        <path d="M3 8H417" />
        <path d="M3 18H417" />
      </g>
    </svg>
  );
}
