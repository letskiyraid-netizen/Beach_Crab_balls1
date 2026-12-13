import Matter from 'matter-js';

/** Фиксированный шаг физики, мс. Игра одинаково ведёт себя на 60 и 120 Гц экранах. */
export const STEP = 1000 / 60;

/** Предел скорости (единиц за шаг), чтобы маленький мяч не пролетал сквозь стенки. */
export const MAX_SPEED = 28;

const BALL_OPTIONS: Matter.IBodyDefinition = {
  restitution: 0.12,
  friction: 0.14,
  frictionStatic: 0.6,
  frictionAir: 0.0035,
  density: 0.0015,
  label: 'ball',
};

export function createEngine(): Matter.Engine {
  const engine = Matter.Engine.create({
    positionIterations: 12,
    velocityIterations: 10,
    constraintIterations: 4,
    enableSleeping: false,
  });
  engine.gravity.y = 1.6;
  return engine;
}

export function makeBall(x: number, y: number, r: number): Matter.Body {
  return Matter.Bodies.circle(x, y, r, BALL_OPTIONS);
}

export function makeWall(x: number, y: number, w: number, h: number): Matter.Body {
  return Matter.Bodies.rectangle(x, y, w, h, {
    isStatic: true,
    friction: 0.4,
    restitution: 0.05,
    label: 'wall',
  });
}

export function clampVelocities(bodies: Matter.Body[]): void {
  for (const b of bodies) {
    const v = b.velocity;
    const s = Math.hypot(v.x, v.y);
    if (s > MAX_SPEED) {
      Matter.Body.setVelocity(b, { x: (v.x / s) * MAX_SPEED, y: (v.y / s) * MAX_SPEED });
    }
  }
}
