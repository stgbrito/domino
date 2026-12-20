import { useEffect } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';

interface AnimatedScoreProps {
  value: number;
  className?: string;
}

export function AnimatedScore({ value, className }: AnimatedScoreProps) {
  const motionValue = useMotionValue(value);
  const springValue = useSpring(motionValue, {
    stiffness: 260,
    damping: 30,
    mass: 0.7,
  });
  const display = useTransform(springValue, (latest) =>
    Math.round(latest).toString(),
  );

  useEffect(() => {
    motionValue.set(value);
  }, [value, motionValue]);

  return (
    <motion.span className={`tabular-nums ${className ?? ''}`}>
      {display}
    </motion.span>
  );
}
