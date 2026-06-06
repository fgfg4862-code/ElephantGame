import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { RotateCcw, Github, Trophy } from 'lucide-react';
import Matter from 'matter-js';
import './style.css';

const ANIMALS = [
  { name: '생쥐', emoji: '🐭', radius: 18, score: 1,  color: '#f5b6bc' },
  { name: '햄스터', emoji: '🐹', radius: 24, score: 3,  color: '#f7c165' },
  { name: '다람쥐', emoji: '🐿️', radius: 31, score: 6,  color: '#c98237' },
  { name: '토끼', emoji: '🐰', radius: 38, score: 10, color: '#fff5f7' },
  { name: '고양이', emoji: '🐱', radius: 46, score: 15, color: '#f7a546' },
  { name: '강아지', emoji: '🐶', radius: 55, score: 21, color: '#f6d56e' },
  { name: '양', emoji: '🐑', radius: 65, score: 28, color: '#fff7df' },
  { name: '돼지', emoji: '🐷', radius: 76, score: 36, color: '#f9a9b8' },
  { name: '소', emoji: '🐮', radius: 88, score: 45, color: '#f2f2f2' },
  { name: '말', emoji: '🐴', radius: 101, score: 55, color: '#c36d2d' },
  { name: '코끼리', emoji: '🐘', radius: 116, score: 70, color: '#aeb6c2' }
];

const WIDTH = 430;
const HEIGHT = 640;
const FLOOR_HEIGHT = 36;
const DROP_Y = 58;
const GAME_OVER_LINE = 120;
const WALL_THICKNESS = 42;
const INITIAL_SEED_COUNT = 5;

function mulberry32(seed) {
  return function random() {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getRandomLevel(random) {
  return Math.floor(random() * INITIAL_SEED_COUNT);
}

function App() {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const renderLoopRef = useRef(null);
  const bodiesRef = useRef([]);
  const dropXRef = useRef(WIDTH / 2);
  const readyRef = useRef(true);
  const randomRef = useRef(mulberry32(Date.now()));
  const nextLevelRef = useRef(0);
  const currentLevelRef = useRef(0);
  const gameOverRef = useRef(false);
  const mergingPairsRef = useRef(new Set());
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => Number(localStorage.getItem('animalMergeBestScore') || 0));
  const [currentLevel, setCurrentLevel] = useState(0);
  const [nextLevel, setNextLevel] = useState(1);
  const [isGameOver, setIsGameOver] = useState(false);

  const currentAnimal = ANIMALS[currentLevel];
  const nextAnimal = ANIMALS[nextLevel];
  const maxAnimal = useMemo(() => ANIMALS[ANIMALS.length - 1], []);

  const resetGame = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;

    Matter.World.clear(engine.world, false);
    Matter.Engine.clear(engine);
    bodiesRef.current = [];
    mergingPairsRef.current.clear();
    readyRef.current = true;
    gameOverRef.current = false;
    setIsGameOver(false);
    setScore(0);

    const wallOptions = { isStatic: true, restitution: 0.05, friction: 0.7, render: { visible: false } };
    const leftWall = Matter.Bodies.rectangle(-WALL_THICKNESS / 2, HEIGHT / 2, WALL_THICKNESS, HEIGHT, wallOptions);
    const rightWall = Matter.Bodies.rectangle(WIDTH + WALL_THICKNESS / 2, HEIGHT / 2, WALL_THICKNESS, HEIGHT, wallOptions);
    const floor = Matter.Bodies.rectangle(WIDTH / 2, HEIGHT + FLOOR_HEIGHT / 2 - 10, WIDTH + WALL_THICKNESS * 2, FLOOR_HEIGHT, wallOptions);
    Matter.World.add(engine.world, [leftWall, rightWall, floor]);

    currentLevelRef.current = getRandomLevel(randomRef.current);
    nextLevelRef.current = getRandomLevel(randomRef.current);
    setCurrentLevel(currentLevelRef.current);
    setNextLevel(nextLevelRef.current);
  }, []);

  const addScore = useCallback((value) => {
    setScore((prev) => {
      const next = prev + value;
      setBestScore((best) => {
        const updated = Math.max(best, next);
        localStorage.setItem('animalMergeBestScore', String(updated));
        return updated;
      });
      return next;
    });
  }, []);

  const createAnimalBody = useCallback((x, y, level) => {
    const animal = ANIMALS[level];
    const body = Matter.Bodies.circle(x, y, animal.radius, {
      restitution: 0.18,
      friction: 0.4,
      frictionAir: 0.015,
      density: 0.0013,
      label: `animal-${level}`,
      render: { visible: false }
    });
    body.plugin = { level, id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}` };
    bodiesRef.current.push(body);
    Matter.World.add(engineRef.current.world, body);
    return body;
  }, []);

  const mergeBodies = useCallback((bodyA, bodyB) => {
    const level = bodyA.plugin.level;
    if (level >= ANIMALS.length - 1) return;

    const pairKey = [bodyA.id, bodyB.id].sort().join('-');
    if (mergingPairsRef.current.has(pairKey)) return;
    mergingPairsRef.current.add(pairKey);

    const nextLevel = level + 1;
    const x = (bodyA.position.x + bodyB.position.x) / 2;
    const y = (bodyA.position.y + bodyB.position.y) / 2;
    const vx = (bodyA.velocity.x + bodyB.velocity.x) / 2;
    const vy = (bodyA.velocity.y + bodyB.velocity.y) / 2;

    bodiesRef.current = bodiesRef.current.filter((body) => body !== bodyA && body !== bodyB);
    Matter.World.remove(engineRef.current.world, [bodyA, bodyB]);

    const merged = createAnimalBody(x, y, nextLevel);
    Matter.Body.setVelocity(merged, { x: vx * 0.45, y: vy * 0.45 - 1.5 });
    Matter.Body.setAngularVelocity(merged, (Math.random() - 0.5) * 0.03);
    addScore(ANIMALS[nextLevel].score);

    setTimeout(() => mergingPairsRef.current.delete(pairKey), 120);
  }, [addScore, createAnimalBody]);

  const dropAnimal = useCallback(() => {
    if (!readyRef.current || gameOverRef.current) return;
    readyRef.current = false;

    const level = currentLevelRef.current;
    const radius = ANIMALS[level].radius;
    const safeX = Math.max(radius + 8, Math.min(WIDTH - radius - 8, dropXRef.current));
    createAnimalBody(safeX, DROP_Y, level);

    currentLevelRef.current = nextLevelRef.current;
    nextLevelRef.current = getRandomLevel(randomRef.current);
    setCurrentLevel(currentLevelRef.current);
    setNextLevel(nextLevelRef.current);

    setTimeout(() => {
      readyRef.current = true;
    }, 520);
  }, [createAnimalBody]);

  const updatePointerPosition = useCallback((clientX) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = WIDTH / rect.width;
    dropXRef.current = (clientX - rect.left) * scaleX;
  }, []);

  useEffect(() => {
    // Matter.js 물리 엔진 초기화: 중력, 충돌 반복 횟수, 벽/바닥을 설정함.
    const engine = Matter.Engine.create({ gravity: { x: 0, y: 1.0 } });
    engine.positionIterations = 10;
    engine.velocityIterations = 8;
    engine.constraintIterations = 4;
    engineRef.current = engine;

    // 같은 단계의 동물이 충돌하면 다음 단계 동물로 병합함.
    Matter.Events.on(engine, 'collisionStart', (event) => {
      for (const pair of event.pairs) {
        const a = pair.bodyA;
        const b = pair.bodyB;
        if (!a.plugin || !b.plugin) continue;
        if (a.plugin.level !== b.plugin.level) continue;
        if (a.plugin.level >= ANIMALS.length - 1) continue;
        mergeBodies(a, b);
      }
    });

    resetGame();

    let last = performance.now();
    const step = (now) => {
      const delta = Math.min(now - last, 1000 / 30);
      last = now;
      Matter.Engine.update(engine, delta);
      draw();
      checkGameOver();
      renderLoopRef.current = requestAnimationFrame(step);
    };
    renderLoopRef.current = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(renderLoopRef.current);
      Matter.World.clear(engine.world, false);
      Matter.Engine.clear(engine);
    };
  }, [checkGameOver, draw, mergeBodies, resetGame]);

  const checkGameOver = useCallback(() => {
    if (gameOverRef.current) return;
    const danger = bodiesRef.current.some((body) => body.position.y - ANIMALS[body.plugin.level].radius < GAME_OVER_LINE && Math.abs(body.velocity.y) < 0.05);
    if (!danger) return;
    const stableCount = bodiesRef.current.filter((body) => body.position.y - ANIMALS[body.plugin.level].radius < GAME_OVER_LINE).length;
    if (stableCount >= 2) {
      gameOverRef.current = true;
      setIsGameOver(true);
    }
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, WIDTH, HEIGHT);

    const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    gradient.addColorStop(0, '#fff7d9');
    gradient.addColorStop(1, '#f0fbff');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 98, 98, 0.8)';
    ctx.setLineDash([8, 7]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(18, GAME_OVER_LINE);
    ctx.lineTo(WIDTH - 18, GAME_OVER_LINE);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    const level = currentLevelRef.current;
    const preview = ANIMALS[level];
    const px = Math.max(preview.radius + 8, Math.min(WIDTH - preview.radius - 8, dropXRef.current));
    ctx.globalAlpha = readyRef.current && !gameOverRef.current ? 0.82 : 0.35;
    drawAnimal(ctx, px, DROP_Y, preview.radius, preview, 0, true);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(44, 62, 80, 0.28)';
    ctx.beginPath();
    ctx.moveTo(px, DROP_Y + preview.radius + 4);
    ctx.lineTo(px, GAME_OVER_LINE - 10);
    ctx.stroke();
    ctx.restore();

    for (const body of bodiesRef.current) {
      const animal = ANIMALS[body.plugin.level];
      drawAnimal(ctx, body.position.x, body.position.y, animal.radius, animal, body.angle, false);
    }

    ctx.fillStyle = '#8bd3dd';
    roundedRect(ctx, 18, HEIGHT - 25, WIDTH - 36, 26, 12);
    ctx.fill();
    ctx.fillStyle = '#4f6f75';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('동물 우리 바닥', WIDTH / 2, HEIGHT - 7);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handleMouseMove = (event) => updatePointerPosition(event.clientX);
    const handleMouseDown = (event) => {
      updatePointerPosition(event.clientX);
      dropAnimal();
    };
    const handleTouchMove = (event) => {
      event.preventDefault();
      updatePointerPosition(event.touches[0].clientX);
    };
    const handleTouchStart = (event) => {
      event.preventDefault();
      updatePointerPosition(event.touches[0].clientX);
      dropAnimal();
    };
    canvas.addEventListener('mousemove', handleMouseMove);
    canvas.addEventListener('mousedown', handleMouseDown);
    canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
    canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
    return () => {
      canvas.removeEventListener('mousemove', handleMouseMove);
      canvas.removeEventListener('mousedown', handleMouseDown);
      canvas.removeEventListener('touchmove', handleTouchMove);
      canvas.removeEventListener('touchstart', handleTouchStart);
    };
  }, [dropAnimal, updatePointerPosition]);

  return (
    <main className="page">
      <section className="game-card">
        <div className="title-row">
          <div>
            <p className="eyebrow">Suika-style merge game</p>
            <h1>동물 합치기 게임</h1>
          </div>
          <a className="icon-link" href="https://github.com" target="_blank" rel="noreferrer" aria-label="GitHub">
            <Github size={22} />
          </a>
        </div>

        <div className="score-board">
          <div><span>점수</span><strong>{score}</strong></div>
          <div><span>최고</span><strong>{bestScore}</strong></div>
          <div><span>목표</span><strong>{maxAnimal.emoji}</strong></div>
        </div>

        <div className="next-panel">
          <div className="animal-preview"><span>{currentAnimal.emoji}</span><b>{currentAnimal.name}</b></div>
          <div className="arrow">→</div>
          <div className="animal-preview next"><span>{nextAnimal.emoji}</span><b>다음 {nextAnimal.name}</b></div>
        </div>

        <div className="canvas-wrap">
          <canvas ref={canvasRef} width={WIDTH} height={HEIGHT} aria-label="동물 합치기 게임 캔버스" />
          {isGameOver && (
            <div className="overlay">
              <Trophy size={48} />
              <h2>게임 종료</h2>
              <p>획득 점수 {score}점</p>
              <button onClick={resetGame}><RotateCcw size={18} /> 다시 시작</button>
            </div>
          )}
        </div>

        <div className="controls">
          <button onClick={resetGame}><RotateCcw size={18} /> 초기화</button>
          <p>마우스 또는 터치 위치로 동물을 떨어뜨리면 같은 동물끼리 합쳐짐.</p>
        </div>

        <ol className="animal-chain">
          {ANIMALS.map((animal, index) => (
            <li key={animal.name} title={`${index + 1}단계 ${animal.name}`}>
              <span>{animal.emoji}</span>
              <small>{index + 1}</small>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}

function drawAnimal(ctx, x, y, radius, animal, angle, isPreview) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  ctx.shadowColor = 'rgba(38, 46, 61, 0.18)';
  ctx.shadowBlur = isPreview ? 6 : 10;
  ctx.shadowOffsetY = isPreview ? 3 : 5;
  ctx.fillStyle = animal.color;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = Math.max(2, radius * 0.07);
  ctx.strokeStyle = '#26313f';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.ellipse(-radius * 0.28, -radius * 0.34, radius * 0.28, radius * 0.15, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.font = `${Math.floor(radius * 1.18)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(animal.emoji, 0, radius * 0.03);

  ctx.restore();
}

function roundedRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

createRoot(document.getElementById('root')).render(<App />);
