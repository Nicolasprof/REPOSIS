import React, {
  useState,
  useEffect,
  useRef,
  type ChangeEvent,
  type MouseEvent,
} from 'react';
import {
  Trash2,
  Upload,
  Crosshair,
  Users,
  AlertCircle,
  Download,
  ArrowLeftRight,
  FileUp,
} from 'lucide-react';

// --- CONFIGURAÇÕES E CONSTANTES ---
const STORAGE_KEY = 'pdf_walkers_v6_final';

const COLORS = {
  skyTop: '#60a5fa',
  skyBottom: '#bfdbfe',
  road: '#2A2A2A',
  sidewalk: '#9ca3af',
  textBg: 'rgba(0, 0, 0, 0.8)',
  text: '#FFFFFF',
};

const SKIN_TONES = ['#FDE19C', '#FFD86F', '#F9C86B', '#F5B955', '#F3A83D'];
const SHIRT_COLORS = ['#2563eb', '#16a34a', '#ea580c', '#db2777', '#7c3aed', '#0ea5e9'];

// Tipagens
type Gender = 'male' | 'female';
type HairStyle =
  | 'bald'
  | 'short'
  | 'spikey'
  | 'parted'
  | 'long'
  | 'ponytail'
  | 'bob'
  | 'afro';
type Accessory = 'none' | 'glasses' | 'beard' | 'necklace';

interface Walker {
  id: string;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gender: Gender;
  skinColor: string;
  hairColor: string;
  hairStyle: HairStyle;
  accessory: Accessory;
  heightMod: number;
  widthMod: number;
  walkingFrame: number;
  targetX: number;
  laneOffset: number;
}

type ParticleType = 'feather' | 'smoke';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  type: ParticleType;
  rotation: number;
  rotSpeed: number;
  scale: number;
}

interface Camera {
  x: number;
  targetX: number;
}

interface MousePos {
  x: number;
  y: number;
}

interface Dove {
  id: string;
  name: string;
  x: number;
  baseY: number;
  phase: number;
  drift: number;
}

interface Car {
  x: number;
  lane: number;
  speed: number;
  width: number;
  color: string;
  dir: 1 | -1;
}

// Utils
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

const randomShirtColor = () =>
  SHIRT_COLORS[Math.floor(Math.random() * SHIRT_COLORS.length)];

// --- DETECÇÃO DE GÊNERO PELO NOME DO PDF ---
const detectGender = (filename: string): Gender => {
  const clean = filename
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const maleKeywords = [
    'homem',
    'man',
    'male',
    'menino',
    'boy',
    'pai',
    'sr',
    'mr',
    'senhor',
    'dr',
    'joao',
    'pedro',
    'carlos',
    'lucas',
    'gabriel',
    'paulo',
    'matheus',
    'felipe',
    'bruno',
    'rodrigo',
    'gustavo',
    'andre',
    'marcos',
    'rafael',
    'daniel',
    'marcelo',
    'eduardo',
    'guilherme',
    'leandro',
    'tiago',
    'ricardo',
    'luciano',
    'jorge',
    'fernando',
    'fabio',
    'leonardo',
    'alexandre',
    'caio',
    'vitor',
    'thiago',
    'avo',
    'avô',
    'tio',
    'filho',
    'neto',
    'sobrinho',
    'marido',
    'namorado',
  ];

  const femaleKeywords = [
    'mulher',
    'woman',
    'female',
    'menina',
    'girl',
    'mae',
    'mãe',
    'sra',
    'mrs',
    'ms',
    'senhora',
    'dra',
    'maria',
    'ana',
    'julia',
    'clara',
    'fernanda',
    'patricia',
    'aline',
    'sandra',
    'camila',
    'amanda',
    'bruna',
    'jessica',
    'leticia',
    'beatriz',
    'larissa',
    'mariana',
    'vanessa',
    'carol',
    'caroline',
    'carolina',
    'dani',
    'daniela',
    'gabriela',
    'renata',
    'avó',
    'avo',
    'tia',
    'filha',
    'neta',
    'sobrinha',
    'esposa',
    'namorada',
  ];

  if (maleKeywords.some((k) => clean.includes(k))) return 'male';
  if (femaleKeywords.some((k) => clean.includes(k))) return 'female';

  return Math.random() > 0.5 ? 'male' : 'female';
};

const getRandomHair = (gender: Gender): HairStyle => {
  if (gender === 'male') {
    const styles: HairStyle[] = ['bald', 'short', 'spikey', 'parted', 'afro'];
    return styles[Math.floor(Math.random() * styles.length)];
  }
  const styles: HairStyle[] = ['long', 'ponytail', 'bob', 'afro', 'short'];
  return styles[Math.floor(Math.random() * styles.length)];
};

const getRandomAccessory = (gender: Gender): Accessory => {
  const chance = Math.random();
  if (chance > 0.7) {
    if (gender === 'male') {
      return Math.random() > 0.5 ? 'beard' : 'glasses';
    }
    return Math.random() > 0.5 ? 'necklace' : 'glasses';
  }
  return 'none';
};

const App: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const requestRef = useRef<number>();

  const walkersRef = useRef<Walker[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const dovesRef = useRef<Dove[]>([]);
  const carsRef = useRef<Car[]>([]);

  const mouseRef = useRef<MousePos>({ x: 0, y: 0 });
  const cameraRef = useRef<Camera>({ x: 0, targetX: 0 });
  const keysRef = useRef<Record<string, boolean>>({});

  const scareRef = useRef<{ activeUntil: number; x: number }>({ activeUntil: 0, x: 0 });
  const shakeRef = useRef(0);
  const flashRef = useRef(0);

  const [count, setCount] = useState(0);
  const [mode, setMode] = useState<'view' | 'aim'>('view');

  // --- Persistência ---
  const saveGame = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(walkersRef.current));
    setCount(walkersRef.current.length);
  };

  const spawnCars = () => {
    if (carsRef.current.length > 0) return;
    for (let i = 0; i < 8; i++) {
      carsRef.current.push({
        x: i * 260,
        lane: i % 2,
        speed: 2 + Math.random() * 2.5,
        width: 90 + Math.random() * 40,
        color: `hsl(${Math.random() * 360}, 65%, 48%)`,
        dir: i % 2 === 0 ? 1 : -1,
      });
    }
  };

  // --- Explosão de penas / criação de pombo ---
  const createFeatherBurst = (x: number, y: number) => {
    for (let i = 0; i < 40; i++) {
      particlesRef.current.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 18,
        vy: (Math.random() - 1) * 20,
        life: 1.2 + Math.random() * 0.6,
        type: 'feather',
        rotation: Math.random() * Math.PI,
        rotSpeed: (Math.random() - 0.5) * 0.3,
        scale: 0.8 + Math.random() * 0.7,
      });
    }
    for (let i = 0; i < 12; i++) {
      particlesRef.current.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 8,
        vy: -6 - Math.random() * 6,
        life: 1.6 + Math.random() * 0.8,
        type: 'smoke',
        rotation: Math.random() * Math.PI,
        rotSpeed: 0.05,
        scale: 1.5 + Math.random() * 2.5,
      });
    }
    shakeRef.current = 18;
    flashRef.current = 0.6;
  };

  const transformWalkerToDove = (w: Walker) => {
    dovesRef.current.push({
      id: w.id,
      name: w.name,
      x: w.x,
      baseY: 120 + Math.random() * 50,
      phase: Math.random() * Math.PI * 2,
      drift: (Math.random() - 0.5) * 0.02,
    });

    scareRef.current = {
      activeUntil: performance.now() + 5000,
      x: w.x,
    };
  };

  const downloadJSON = () => {
    const dataStr =
      'data:text/json;charset=utf-8,' +
      encodeURIComponent(JSON.stringify(walkersRef.current, null, 2));
    const a = document.createElement('a');
    a.setAttribute('href', dataStr);
    a.setAttribute('download', 'cidade_dos_pdfs.json');
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleJsonUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const content = e.target?.result as string;
          const parsed = JSON.parse(content);
          if (Array.isArray(parsed)) {
            if (
              window.confirm(
                'Você quer SUBSTITUIR a cidade atual pelo backup? (Cancelar = APENAS ADICIONAR)',
              )
            ) {
              walkersRef.current = parsed;
            } else {
              const newWalkers = (parsed as Walker[]).map((w) => ({
                ...w,
                id: crypto.randomUUID(),
              }));
              walkersRef.current = [...walkersRef.current, ...newWalkers];
            }
            setCount(walkersRef.current.length);
            saveGame();
          } else {
            alert('Arquivo JSON inválido!');
          }
        } catch (err) {
          console.error(err);
          alert('Erro ao ler JSON. Verifique o formato.');
        }
      };
      reader.readAsText(file);
    }
    event.target.value = '';
  };

  const handleFileUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      const spawnXStart = Math.max(200, cameraRef.current.x + 400);
      const sidewalkHeight = 430;

      const newWalkers: Walker[] = [];
      Array.from(files).forEach((file, i) => {
        const gender = detectGender(file.name);
        newWalkers.push({
          id: crypto.randomUUID(),
          name: file.name,
          x: spawnXStart + i * 140,
          y: sidewalkHeight + (Math.random() - 0.5) * 24,
          vx: 0,
          vy: 0,
          gender,
          skinColor: SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)],
          hairColor: '#111827',
          hairStyle: getRandomHair(gender),
          accessory: getRandomAccessory(gender),
          heightMod: 0.9 + Math.random() * 0.25,
          widthMod: 0.9 + Math.random() * 0.25,
          walkingFrame: Math.random() * 10,
          targetX: spawnXStart + i * 140,
          laneOffset: (Math.random() - 0.5) * 50,
        });
      });

      walkersRef.current = [...walkersRef.current, ...newWalkers];
      saveGame();
    }

    event.target.value = '';
  };

  const clearAll = () => {
    if (window.confirm('Resetar cidade inteira?')) {
      walkersRef.current = [];
      particlesRef.current = [];
      dovesRef.current = [];
      cameraRef.current = { x: 0, targetX: 0 };
      saveGame();
    }
  };

  const handleMouseMove = (e: MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    mouseRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handleCanvasClick = () => {
    if (mode !== 'aim') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const worldMx = mouseRef.current.x + cameraRef.current.x;
    const worldMy = mouseRef.current.y;

    // Primeiro tenta acertar pombos
    const now = performance.now();
    let doveHit = -1;
    for (let i = dovesRef.current.length - 1; i >= 0; i--) {
      const d = dovesRef.current[i];
      const floatY = d.baseY + Math.sin(now * 0.002 + d.phase) * 12;
      if (
        worldMx >= d.x - 35 &&
        worldMx <= d.x + 35 &&
        worldMy >= floatY - 35 &&
        worldMy <= floatY + 35
      ) {
        doveHit = i;
        break;
      }
    }
    if (doveHit !== -1) {
      const d = dovesRef.current[doveHit];
      createFeatherBurst(d.x, d.baseY);
      dovesRef.current.splice(doveHit, 1);
      return;
    }

    // Depois tenta acertar bonecos Simpsons
    let hitIndex = -1;
    for (let i = walkersRef.current.length - 1; i >= 0; i--) {
      const w = walkersRef.current[i];
      if (
        worldMx >= w.x - 45 &&
        worldMx <= w.x + 45 &&
        worldMy >= w.y - 130 &&
        worldMy <= w.y + 20
      ) {
        hitIndex = i;
        break;
      }
    }

    if (hitIndex !== -1) {
      const target = walkersRef.current[hitIndex];
      transformWalkerToDove(target);
      createFeatherBurst(target.x, target.y - 50);
      walkersRef.current.splice(hitIndex, 1);
      saveGame();
    }
  };

  const drawSimpsonWalker = (
    ctx: CanvasRenderingContext2D,
    w: Walker,
    mode: 'view' | 'aim',
  ) => {
    ctx.save();
    ctx.translate(w.x, w.y);

    const walkCycle = w.walkingFrame;
    const sway = Math.sin(walkCycle) * 0.04;
    const step = Math.sin(walkCycle) * 6;
    const scaleBase = 0.85 + (w.y / 900) * 0.4;

    ctx.scale(scaleBase * w.widthMod, scaleBase * w.heightMod);
    ctx.rotate(sway);

    // Sombra
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pernas (frente e trás)
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.roundRect(-8, -28 + step, 8, 28, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(2, -28 - step, 8, 28, 3);
    ctx.fill();

    // Sapatos
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(-5, 2 + step, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(7, 2 - step, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Corpo (camiseta)
    const shirtColor = randomShirtColor();
    ctx.fillStyle = shirtColor;
    if (w.gender === 'male') {
      ctx.beginPath();
      ctx.roundRect(-14, -60, 28, 32, 6);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(-12, -60);
      ctx.lineTo(12, -60);
      ctx.lineTo(20, -32);
      ctx.lineTo(-20, -32);
      ctx.closePath();
      ctx.fill();
    }

    // Braços
    ctx.lineCap = 'round';
    ctx.strokeStyle = w.skinColor;
    ctx.lineWidth = 5;
    const armSwing = Math.cos(walkCycle) * 10;
    ctx.beginPath();
    ctx.moveTo(-14, -55);
    ctx.lineTo(-22, -40 + armSwing);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(14, -55);
    ctx.lineTo(22, -40 - armSwing);
    ctx.stroke();

    // Mãos
    ctx.fillStyle = w.skinColor;
    ctx.beginPath();
    ctx.arc(-22, -40 + armSwing, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(22, -40 - armSwing, 4, 0, Math.PI * 2);
    ctx.fill();

    // Cabeça amarela grande estilo Simpsons
    ctx.fillStyle = w.skinColor;
    ctx.beginPath();
    ctx.roundRect(-14, -84, 28, 26, 10);
    ctx.fill();

    // Orelha
    ctx.beginPath();
    ctx.arc(-16, -70, 3, 0, Math.PI * 2);
    ctx.fill();

    // Olhos
    ctx.fillStyle = '#f9fafb';
    ctx.beginPath();
    ctx.arc(-4, -74, 4.5, 0, Math.PI * 2);
    ctx.arc(4, -74, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(-4, -74, 1.6, 0, Math.PI * 2);
    ctx.arc(4, -74, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // Nariz
    ctx.fillStyle = w.skinColor;
    ctx.beginPath();
    ctx.ellipse(9, -70, 4, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boca / queixo
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (mode === 'aim') {
      ctx.arc(0, -68, 4, 0, Math.PI * 2);
    } else {
      ctx.arc(0, -68, 6, 0, Math.PI, false);
    }
    ctx.stroke();

    // Cabelo
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const hx = 0;
    const hy = -84;
    switch (w.hairStyle) {
      case 'spikey':
        ctx.moveTo(hx - 10, hy + 4);
        ctx.lineTo(hx - 4, hy - 4);
        ctx.lineTo(hx + 2, hy + 4);
        ctx.lineTo(hx + 8, hy - 3);
        break;
      case 'afro':
        ctx.arc(0, hy + 2, 12, Math.PI, 0);
        break;
      case 'ponytail':
        ctx.arc(0, hy + 4, 10, Math.PI, 0);
        ctx.moveTo(8, hy + 4);
        ctx.lineTo(14, hy + 12);
        break;
      case 'long':
        ctx.arc(0, hy + 4, 10, Math.PI, 0);
        ctx.moveTo(-8, hy + 4);
        ctx.lineTo(-8, hy + 16);
        ctx.moveTo(8, hy + 4);
        ctx.lineTo(8, hy + 16);
        break;
      case 'bob':
        ctx.arc(0, hy + 4, 9, Math.PI, 0);
        ctx.moveTo(-9, hy + 4);
        ctx.lineTo(-9, hy + 14);
        ctx.moveTo(9, hy + 4);
        ctx.lineTo(9, hy + 14);
        break;
      case 'parted':
        ctx.arc(0, hy + 4, 8, Math.PI, 0);
        ctx.moveTo(0, hy + 1);
        ctx.lineTo(4, hy + 6);
        break;
      case 'short':
        ctx.arc(0, hy + 4, 7, Math.PI, 0);
        break;
      case 'bald':
      default:
        break;
    }
    ctx.stroke();

    // Óculos / barba / colar
    if (w.accessory === 'glasses') {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(-4, -74, 5, 0, Math.PI * 2);
      ctx.arc(4, -74, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-1, -74);
      ctx.lineTo(1, -74);
      ctx.stroke();
    }

    if (w.accessory === 'beard') {
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -66, 10, 0, Math.PI);
      ctx.stroke();
    }

    if (w.accessory === 'necklace') {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -60, 9, 0, Math.PI);
      ctx.stroke();
    }

    // Nome COMPLETO do PDF em plaquinha na cabeça
    const text = w.name;
    ctx.font =
      'bold 12px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    const metrics = ctx.measureText(text);
    const padding = 10;
    const tw = metrics.width + padding * 2;
    const boxY = -110;
    const boxH = 22;
    const radius = 8;

    const left = -tw / 2;
    const top = boxY;
    const right = tw / 2;
    const bottom = boxY + boxH;

    ctx.fillStyle = COLORS.textBg;
    ctx.beginPath();
    ctx.moveTo(left + radius, top);
    ctx.lineTo(right - radius, top);
    ctx.quadraticCurveTo(right, top, right, top + radius);
    ctx.lineTo(right, bottom - radius);
    ctx.quadraticCurveTo(right, bottom, right - radius, bottom);
    ctx.lineTo(left + radius, bottom);
    ctx.quadraticCurveTo(left, bottom, left, bottom - radius);
    ctx.lineTo(left, top + radius);
    ctx.quadraticCurveTo(left, top, left + radius, top);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = COLORS.text;
    ctx.fillText(text, 0, boxY + 15);

    ctx.restore();
  };

  const drawDove = (ctx: CanvasRenderingContext2D, d: Dove, t: number) => {
    ctx.save();
    const floatY = d.baseY + Math.sin(t * 0.002 + d.phase) * 12;
    ctx.translate(d.x, floatY);

    // Corpo principal
    ctx.fillStyle = '#f9fafb';
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cabeça
    ctx.beginPath();
    ctx.arc(14, -4, 6, 0, Math.PI * 2);
    ctx.fill();

    // Bico
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(19, -4);
    ctx.lineTo(25, -2);
    ctx.lineTo(19, 0);
    ctx.closePath();
    ctx.fill();

    // Asa
    ctx.fillStyle = '#e5e7eb';
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.quadraticCurveTo(-22, -16, -12, 4);
    ctx.quadraticCurveTo(-8, 2, -4, -2);
    ctx.fill();

    // Cauda
    ctx.beginPath();
    ctx.moveTo(-12, 2);
    ctx.lineTo(-20, 6);
    ctx.lineTo(-18, 0);
    ctx.closePath();
    ctx.fill();

    // Nome do PDF em plaquinha na cabeça do pombo
    const text = d.name;
    ctx.font =
      'bold 11px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    const metrics = ctx.measureText(text);
    const padding = 8;
    const tw = metrics.width + padding * 2;
    const boxY = -34;
    const boxH = 18;
    const radius = 7;

    const left = -tw / 2;
    const top = boxY;
    const right = tw / 2;
    const bottom = boxY + boxH;

    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    ctx.beginPath();
    ctx.moveTo(left + radius, top);
    ctx.lineTo(right - radius, top);
    ctx.quadraticCurveTo(right, top, right, top + radius);
    ctx.lineTo(right, bottom - radius);
    ctx.quadraticCurveTo(right, bottom, right - radius, bottom);
    ctx.lineTo(left + radius, bottom);
    ctx.quadraticCurveTo(left, bottom, left, bottom - radius);
    ctx.lineTo(left, top + radius);
    ctx.quadraticCurveTo(left, top, left + radius, top);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e5e7eb';
    ctx.fillText(text, 0, boxY + 13);

    ctx.restore();
  };

  const drawCar = (ctx: CanvasRenderingContext2D, car: Car, groundY: number, camX: number, W: number) => {
    const laneY = groundY + 60 + car.lane * 42;
    if (car.x + car.width < camX - 400 || car.x - car.width > camX + W + 400) return;

    ctx.save();
    ctx.translate(car.x, laneY);

    // Sombra
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(car.width / 2, 22, car.width / 2.3, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Corpo
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.roundRect(0, 0, car.width, 24, 6);
    ctx.fill();

    ctx.beginPath();
    ctx.roundRect(10, -10, car.width - 26, 14, 8);
    ctx.fillStyle = '#e5e7eb';
    ctx.fill();

    // Janelas
    ctx.fillStyle = '#bfdbfe';
    ctx.beginPath();
    ctx.roundRect(14, -7, car.width - 34, 10, 4);
    ctx.fill();

    // Rodas
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.arc(16, 24, 7, 0, Math.PI * 2);
    ctx.arc(car.width - 16, 24, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e5e7eb';
    ctx.beginPath();
    ctx.arc(16, 24, 3, 0, Math.PI * 2);
    ctx.arc(car.width - 16, 24, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  const gameLoop = () => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) {
      requestRef.current = requestAnimationFrame(gameLoop);
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      requestRef.current = requestAnimationFrame(gameLoop);
      return;
    }

    const width = container.clientWidth;
    const height = container.clientHeight;

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const W = canvas.width;
    const H = canvas.height;
    const now = performance.now();

    const worldWidth = Math.max(W, walkersRef.current.length * 140 + 1400);

    // Câmera (teclado)
    if (keysRef.current['ArrowRight'] || keysRef.current['KeyD']) {
      cameraRef.current.targetX += 20;
    }
    if (keysRef.current['ArrowLeft'] || keysRef.current['KeyA']) {
      cameraRef.current.targetX -= 20;
    }

    cameraRef.current.targetX = clamp(cameraRef.current.targetX, 0, worldWidth - W);
    cameraRef.current.x += (cameraRef.current.targetX - cameraRef.current.x) * 0.08;

    // Tremor / flash / medo
    if (shakeRef.current > 0) {
      shakeRef.current = Math.max(0, shakeRef.current - 1);
    }
    if (flashRef.current > 0) {
      flashRef.current = Math.max(0, flashRef.current - 0.03);
    }

    const scaredActive = now < scareRef.current.activeUntil;

    const camX = cameraRef.current.x;
    const shakeX = (Math.random() - 0.5) * shakeRef.current;
    const shakeY = (Math.random() - 0.5) * shakeRef.current;

    // --- BG ---
    ctx.save();
    ctx.translate(-camX + shakeX, shakeY);

    const groundY = H * 0.6;

    // Céu gradiente
    const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGrad.addColorStop(0, COLORS.skyTop);
    skyGrad.addColorStop(1, COLORS.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(camX - 400, 0, W + 800, groundY);

    // Predios simples coloridos
    const buildingWidth = 230;
    const startBuilding = Math.floor(camX / buildingWidth) - 3;
    const endBuilding = Math.floor((camX + W) / buildingWidth) + 3;
    for (let i = startBuilding; i <= endBuilding; i++) {
      const bx = i * buildingWidth;
      const seed = Math.sin(i * 973);
      const bHeight = 250 + Math.abs(seed) * 260;
      const baseY = groundY + 40;
      const hue = (i * 47) % 360;
      ctx.fillStyle = `hsl(${hue} 40% 50%)`;
      ctx.fillRect(bx, baseY - bHeight, buildingWidth - 40, bHeight);

      ctx.fillStyle = seed > 0.1 ? '#fef9c3' : '#1f2937';
      for (let wy = baseY - bHeight + 30; wy < baseY - 10; wy += 52) {
        if (Math.sin(wy * i) > -0.3) {
          ctx.fillRect(bx + 28, wy, 32, 24);
          ctx.fillRect(bx + buildingWidth - 90, wy, 32, 24);
        }
      }
    }

    // Rua
    ctx.fillStyle = COLORS.road;
    ctx.fillRect(camX - 400, groundY, W + 800, H - groundY + 120);
    ctx.fillStyle = '#facc15';
    ctx.globalAlpha = 0.85;
    const dashStart = Math.floor(camX / 180) * 180;
    for (let dash = dashStart; dash < camX + W + 200; dash += 180) {
      ctx.fillRect(dash, groundY + 68, 90, 8);
    }
    ctx.globalAlpha = 1;

    // Carros
    carsRef.current.forEach((car) => {
      car.x += car.speed * car.dir;
      if (car.dir === 1 && car.x > camX + W + 500) {
        car.x = camX - 500 - Math.random() * 600;
      }
      if (car.dir === -1 && car.x < camX - 500) {
        car.x = camX + W + 500 + Math.random() * 600;
      }
      drawCar(ctx, car, groundY, camX, W);
    });

    // Calçada
    const sidewalkTop = groundY + 100;
    ctx.fillStyle = COLORS.sidewalk;
    ctx.fillRect(camX - 400, sidewalkTop, W + 800, H - sidewalkTop + 80);
    ctx.strokeStyle = '#6b7280';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const tileStart = Math.floor(camX / 90) * 90;
    for (let t = tileStart; t < camX + W + 180; t += 90) {
      ctx.moveTo(t, sidewalkTop);
      ctx.lineTo(t, H + 40);
    }
    ctx.stroke();

    const walkTop = sidewalkTop + 8;
    const walkBottom = H - 30;

    // --- Atualiza walkers (movimento tipo rua) ---
    walkersRef.current.forEach((w, i) => {
      const baseLane = walkTop + ((i % 4) * (walkBottom - walkTop)) / 4 + w.laneOffset;

      // chance de escolher novo alvo
      if (!scaredActive && Math.random() < 0.004) {
        const dir = Math.random() > 0.5 ? 1 : -1;
        const distance = 280 + Math.random() * 720;
        w.targetX = w.x + dir * distance;
      }

      if (scaredActive) {
        // Fuga do ponto de tiro
        const dir = Math.sign(w.x - scareRef.current.x) || (Math.random() > 0.5 ? 1 : -1);
        w.vx += dir * 0.35;
        w.vy += (Math.random() - 0.5) * 0.7;
      } else {
        const dx = w.targetX - w.x;
        if (Math.abs(dx) > 6) {
          w.vx += Math.sign(dx) * 0.09;
        } else {
          w.vx *= 0.8;
        }

        const desiredY = clamp(baseLane, walkTop + 5, walkBottom - 5);
        w.vy += (desiredY - w.y) * 0.01;
      }

      const maxSpeed = scaredActive ? 4.2 : 2.6;
      w.vx = clamp(w.vx, -maxSpeed, maxSpeed);
      w.vy = clamp(w.vy, -1.8, 1.8);

      w.x += w.vx;
      w.y += w.vy;

      if (w.x < 80) {
        w.x = 80;
        w.vx *= -0.6;
        w.targetX = w.x + 300;
      }
      if (w.x > worldWidth - 80) {
        w.x = worldWidth - 80;
        w.vx *= -0.6;
        w.targetX = w.x - 300;
      }

      if (w.y < walkTop) {
        w.y = walkTop;
        w.vy *= -0.4;
      }
      if (w.y > walkBottom) {
        w.y = walkBottom;
        w.vy *= -0.4;
      }

      // Evitar sobreposição forte
      for (let j = i + 1; j < walkersRef.current.length; j++) {
        const other = walkersRef.current[j];
        const dx = other.x - w.x;
        const dy = other.y - w.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < 2200) {
          const dist = Math.sqrt(distSq) || 1;
          const overlap = (50 - dist) / dist;
          const fx = dx * overlap * 0.04;
          const fy = dy * overlap * 0.04;
          w.vx -= fx;
          w.vy -= fy;
          other.vx += fx;
          other.vy += fy;
        }
      }

      if (Math.abs(w.vx) > 0.05 || Math.abs(w.vy) > 0.05) {
        w.walkingFrame += scaredActive ? 0.35 : 0.22;
      }
    });

    // Atualiza pombos
    dovesRef.current.forEach((d) => {
      d.x += d.drift * (H / 600);
    });

    // Desenha pombos
    dovesRef.current.forEach((d) => {
      if (d.x > camX - 200 && d.x < camX + W + 200) {
        drawDove(ctx, d, now);
      }
    });

    // Desenha walkers Simpsons
    walkersRef.current.forEach((w) => {
      if (w.x > camX - 120 && w.x < camX + W + 120) {
        drawSimpsonWalker(ctx, w, mode);
      }
    });

    // Partículas
    particlesRef.current.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.45;
      p.life -= 0.018;
      p.rotation += p.rotSpeed;

      if (p.y > H - 10) {
        p.y = H - 10;
        p.vy *= -0.3;
        p.vx *= 0.82;
      }

      if (p.life > 0 && p.x > camX - 200 && p.x < camX + W + 200) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.scale(p.scale, p.scale);

        if (p.type === 'feather') {
          ctx.fillStyle = 'rgba(249,250,251,0.95)';
          ctx.beginPath();
          ctx.moveTo(-4, 0);
          ctx.quadraticCurveTo(0, -6, 4, 0);
          ctx.quadraticCurveTo(0, 4, -4, 0);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(148,163,184, ${p.life * 0.4})`;
          ctx.beginPath();
          ctx.arc(0, 0, 10, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
    });
    particlesRef.current = particlesRef.current.filter((p) => p.life > 0);

    ctx.restore();

    // Flash de tiro
    if (flashRef.current > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(249,250,251, ${flashRef.current * 0.6})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    requestRef.current = requestAnimationFrame(gameLoop);
  };

  // --- Efeitos de teclado/roda + carregamento inicial ---
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as Walker[];
        if (Array.isArray(parsed)) {
          walkersRef.current = parsed.map((w, idx) => ({
            ...w,
            targetX: w.targetX ?? w.x,
            laneOffset: w.laneOffset ?? (Math.random() - 0.5) * 40,
            walkingFrame: w.walkingFrame ?? Math.random() * 10,
          }));
          setCount(walkersRef.current.length);
        }
      } catch (e) {
        console.error('Erro ao carregar save', e);
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      cameraRef.current.targetX += e.deltaY;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('wheel', handleWheel, { passive: false });

    spawnCars();
    requestRef.current = requestAnimationFrame(gameLoop);

    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('wheel', handleWheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={containerRef}
      className="flex flex-col h-screen w-full bg-slate-900 font-sans text-white overflow-hidden"
    >
      {/* HUD Superior */}
      <div className="absolute top-0 left-0 w-full p-4 z-20 pointer-events-none flex justify-between items-start">
        <div className="flex flex-col gap-2 pointer-events-auto">
          <div className="bg-black/70 backdrop-blur-md p-3 rounded-xl border border-white/10 shadow-xl flex items-center gap-3">
            <div className="bg-blue-600 p-2 rounded-lg">
              <Users size={20} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-bold uppercase">HABITANTES</p>
              <p className="text-xl font-bold font-mono">{count}</p>
            </div>
          </div>

          {count > 0 && (
            <div className="bg-black/50 p-2 rounded-lg text-xs text-center border border-white/5 animate-pulse flex items-center gap-2 justify-center">
              <ArrowLeftRight size={14} />
              Use as setas ou o mouse para explorar a rua infinita
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2 pointer-events-auto max-w-2xl">
          <label className="cursor-pointer bg-green-600 hover:bg-green-500 text-white px-4 py-3 rounded-lg font-bold flex items-center gap-2 shadow-lg active:scale-95 transition-all">
            <input
              type="file"
              multiple
              accept=".pdf"
              className="hidden"
              onChange={handleFileUpload}
            />
            <Upload size={18} />
            <span className="hidden sm:inline">Adicionar PDFs</span>
          </label>

          <button
            onClick={() => setMode((m) => (m === 'view' ? 'aim' : 'view'))}
            className={`px-4 py-3 rounded-lg font-bold flex items-center gap-2 transition-all shadow-lg active:scale-95 ${
              mode === 'aim'
                ? 'bg-red-600 ring-2 ring-white animate-pulse'
                : 'bg-slate-700 hover:bg-slate-600'
            }`}
          >
            <Crosshair size={18} />
            <span>{mode === 'aim' ? 'MODO MIRAR' : 'Bazuca'}</span>
          </button>

          <div className="h-full w-px bg-white/20 mx-1" />

          <button
            onClick={downloadJSON}
            className="bg-blue-600 hover:bg-blue-500 p-3 rounded-lg"
            title="Baixar JSON"
          >
            <Download size={18} />
          </button>

          <label
            className="cursor-pointer bg-blue-800 hover:bg-blue-700 p-3 rounded-lg flex items-center justify-center transition-colors"
            title="Carregar JSON"
          >
            <input type="file" accept=".json" className="hidden" onChange={handleJsonUpload} />
            <FileUp size={18} />
          </label>

          <button
            onClick={clearAll}
            className="bg-red-900/80 hover:bg-red-700 p-3 rounded-lg"
            title="Reset"
          >
            <Trash2 size={18} />
          </button>
        </div>
      </div>

      {/* Mensagem de vazio */}
      {count === 0 && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none z-0 opacity-75">
          <div className="bg-black/50 p-8 rounded-3xl backdrop-blur-sm border border-white/10 max-w-md">
            <AlertCircle size={64} className="mx-auto mb-4 text-blue-300" />
            <h1 className="text-3xl font-bold mb-2">Rua Vazia</h1>
            <p className="text-gray-200">
              Faça upload de arquivos PDF para criar bonecos estilo Simpsons caminhando pela
              cidade.
            </p>
          </div>
        </div>
      )}

      {/* Canvas */}
      <canvas
        ref={canvasRef}
        className={`w-full h-full block touch-none ${
          mode === 'aim' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
        onMouseMove={handleMouseMove}
        onClick={handleCanvasClick}
      />
    </div>
  );
};

export default App;
