import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { cn } from "@/lib/utils";
import { getFx } from "@/lib/feedback";
import { PALETTES, TWO_PI, getSegments, normalizeAngle, pickWeighted } from "@/lib/wheel";

const RADIUS = 4.2;
const BASE_HEIGHT = 0.5;
const BASE_TOP = BASE_HEIGHT / 2;
const WEDGE_HEIGHT = 0.3;
const WEDGE_RADIUS = RADIUS - 0.16;
const LABEL_Y = BASE_TOP + WEDGE_HEIGHT + 0.09;
const LABEL_RADIUS = RADIUS * 0.62;
const SPIN_DURATION = 4600;
const DRAG_FLICK_SPEED = 0.0015; // rad/ms，超过则甩动开转
const LIFT_HEIGHT = 0.34; // 编辑中的选项浮起高度
const TILT_MAX = 0.03; // 鼠标悬停时的轻微倾斜幅度
const DRAG_TILT = 0.2; // 拖动时最大倾斜（弧度，约 11°）
const DRAG_SHIFT = 0.55; // 拖动时最大位移（世界单位）
const DRAG_LIFT = 0.18; // 拖动时轻微抬起，避免倾斜后边缘陷进地面

let gradientCache = null;

function toonGradient() {
  if (gradientCache) return gradientCache;
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 1;
  const ctx = canvas.getContext("2d");
  ["#8f8f8f", "#c8c8c8", "#e9e9e9", "#ffffff"].forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.fillRect(index, 0, 1, 1);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  gradientCache = texture;
  return texture;
}

function fitLabel(text, maxLength) {
  return text.length > maxLength ? text.slice(0, maxLength - 1) + "…" : text;
}

function labelColorFor(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 120 ? "#1d1a4a" : "#fff8ec";
}

function makeLabelTexture(text, color) {
  const width = 512;
  const height = 160;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  let fontSize = 84;
  const font = (size) =>
    `italic 800 ${size}px "Avenir Next", "Nunito", "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif`;

  ctx.font = font(fontSize);
  while (ctx.measureText(text).width > width - 44 && fontSize > 34) {
    fontSize -= 4;
    ctx.font = font(fontSize);
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text, width / 2, height / 2 + 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function makeHubTexture(palette) {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d");
  ctx.fillStyle = palette.hub;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.43, 0, TWO_PI);
  ctx.stroke();

  ctx.fillStyle = palette.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font =
    'italic 800 132px "Avenir Next", "Nunito", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
  ctx.fillText("开转", size / 2, size * 0.47);

  ctx.font =
    'italic 700 24px "Avenir Next", "Nunito", "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif';
  ctx.globalAlpha = 0.62;
  ctx.fillText("TAP TO SPIN", size / 2, size * 0.65);
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function makeWedgeGeometry(start, frac, radius, gapScale, depth, bottom) {
  const gap = Math.min(0.005, frac * TWO_PI * 0.12) * gapScale;
  const theta0 = start * TWO_PI + gap - Math.PI / 2;
  const theta1 = (start + frac) * TWO_PI - gap - Math.PI / 2;

  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.absarc(0, 0, radius, theta0, theta1, false);
  shape.lineTo(0, 0);

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: Math.max(24, Math.ceil(frac * 240)),
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, bottom, 0);
  return geometry;
}

function Segment({ start, frac, color, ink, progressRef }) {
  const gradient = toonGradient();
  const inkColor = useMemo(() => new THREE.Color(ink), [ink]);
  const tintColor = useMemo(
    () => new THREE.Color(color).multiplyScalar(0.62),
    [color]
  );

  const geometry = useMemo(
    () => makeWedgeGeometry(start, frac, WEDGE_RADIUS, 1, WEDGE_HEIGHT, BASE_TOP),
    [start, frac]
  );

  // 外扩一圈墨色，露出粗线条描边
  const outlineGeometry = useMemo(
    () =>
      makeWedgeGeometry(
        start,
        frac,
        WEDGE_RADIUS + 0.075,
        0.12,
        WEDGE_HEIGHT - 0.012,
        BASE_TOP - 0.006
      ),
    [start, frac]
  );

  const topMaterial = useMemo(
    () =>
      new THREE.MeshToonMaterial({
        color,
        gradientMap: gradient,
        emissive: new THREE.Color(color),
        emissiveIntensity: 0,
      }),
    [color, gradient]
  );

  const sideMaterial = useMemo(
    () =>
      new THREE.MeshToonMaterial({
        color: new THREE.Color(color).multiplyScalar(0.66),
        gradientMap: gradient,
      }),
    [color, gradient]
  );

  const outlineMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color: inkColor.clone() }),
    [inkColor]
  );

  // 浮起时描边从墨色过渡到该扇区自己的深色，避免所有高亮都变成粉色
  useFrame(() => {
    const k = Math.min(1, Math.max(0, progressRef?.current ?? 0));
    outlineMaterial.color.copy(inkColor).lerp(tintColor, k);
    topMaterial.emissiveIntensity = k * 0.2;
  });

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => outlineGeometry.dispose(), [outlineGeometry]);
  useEffect(
    () => () => {
      topMaterial.dispose();
      sideMaterial.dispose();
      outlineMaterial.dispose();
    },
    [topMaterial, sideMaterial, outlineMaterial]
  );

  return (
    <group>
      <mesh geometry={outlineGeometry} material={outlineMaterial} />
      <mesh
        geometry={geometry}
        material={[topMaterial, sideMaterial]}
        castShadow
        receiveShadow
      />
    </group>
  );
}

function SegmentLabel({ name, color, start, frac }) {
  const texture = useMemo(
    () => makeLabelTexture(fitLabel(name, 6), labelColorFor(color)),
    [name, color]
  );

  useEffect(() => () => texture.dispose(), [texture]);

  const center = (start + frac / 2) * TWO_PI;
  const arc = Math.max(0.5, frac * TWO_PI * LABEL_RADIUS);
  const width = Math.min(2.35, arc * 0.84);
  const height = width / 3.2;
  const x = Math.sin(center) * LABEL_RADIUS;
  const z = Math.cos(center) * LABEL_RADIUS;

  return (
    <group position={[x, LABEL_Y, z]} rotation={[0, center, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial
          map={texture}
          transparent
          toneMapped={false}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

// 编辑某个选项时，对应扇区和文字一起浮起，方便和面板里的行对应
function SegmentCluster({ start, frac, color, name, ink, lifted }) {
  const ref = useRef(null);
  const liftRef = useRef(0);
  const velocityRef = useRef(0);
  const progressRef = useRef(0);

  useFrame((state, delta) => {
    if (!ref.current) return;
    const dt = Math.min(delta, 0.05);
    const target = lifted ? LIFT_HEIGHT : 0;

    // 更慢、更顺的弹簧，浮起和落下都有清楚的过渡
    const accel = (target - liftRef.current) * 110 - velocityRef.current * 14;
    velocityRef.current += accel * dt;
    liftRef.current += velocityRef.current * dt;
    progressRef.current = Math.min(1, Math.max(0, liftRef.current / LIFT_HEIGHT));

    const breathe = lifted ? Math.sin(state.clock.elapsedTime * 3.2) * 0.02 : 0;
    ref.current.position.y = liftRef.current + breathe;
    ref.current.scale.setScalar(1 + progressRef.current * 0.02);
  });

  return (
    <group ref={ref}>
      <Segment
        start={start}
        frac={frac}
        color={color}
        ink={ink}
        progressRef={progressRef}
      />
      <SegmentLabel name={name} color={color} start={start} frac={frac} />
    </group>
  );
}

function Plate({ palette }) {
  const gradient = toonGradient();

  return (
    <group>
      <mesh castShadow receiveShadow>
        <cylinderGeometry args={[RADIUS, RADIUS, BASE_HEIGHT, 128]} />
        <meshToonMaterial color={palette.hub} gradientMap={gradient} />
      </mesh>

      <mesh>
        <cylinderGeometry args={[RADIUS + 0.025, RADIUS + 0.025, BASE_HEIGHT + 0.035, 128, 1, true]} />
        <meshBasicMaterial color={palette.rim} side={THREE.DoubleSide} />
      </mesh>

      <mesh
        position={[0, BASE_TOP + WEDGE_HEIGHT - 0.01, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <torusGeometry args={[WEDGE_RADIUS + 0.075, 0.025, 12, 128]} />
        <meshBasicMaterial color={palette.outline} />
      </mesh>

      <mesh position={[0, -BASE_TOP + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[RADIUS + 0.015, 0.035, 12, 128]} />
        <meshBasicMaterial color={palette.rim} />
      </mesh>
    </group>
  );
}

function Hub({ palette, texture, disabled, raised }) {
  const [hovered, setHovered] = useState(false);
  const active = hovered && !disabled;
  const gradient = toonGradient();
  const groupRef = useRef(null);
  const liftRef = useRef(0);
  const velocityRef = useRef(0);

  useEffect(() => {
    if (!active) return undefined;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "";
    };
  }, [active]);

  // 有选项浮起时，中间的按钮也稍微抬起让位置
  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const dt = Math.min(delta, 0.05);
    const target = raised ? 0.18 : 0;
    const accel = (target - liftRef.current) * 130 - velocityRef.current * 14;
    velocityRef.current += accel * dt;
    liftRef.current += velocityRef.current * dt;
    groupRef.current.position.y = liftRef.current;
  });

  return (
    <group
      ref={groupRef}
      scale={active ? 1.03 : 1}
      onPointerOver={(event) => {
        event.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      <mesh position={[0, 0.66, 0]} castShadow>
        <cylinderGeometry args={[1.24, 1.24, 0.4, 64]} />
        <meshToonMaterial color={palette.paper} gradientMap={gradient} />
      </mesh>

      <mesh position={[0, 0.865, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.16, 64]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>

      <mesh position={[0, 0.875, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.215, 0.045, 12, 64]} />
        <meshBasicMaterial color={palette.rim} />
      </mesh>
    </group>
  );
}

function Pointer({ palette }) {
  return (
    <group>
      <group position={[0, 1.5, RADIUS + 0.34]} rotation={[Math.PI + 0.1, 0, 0]}>
        {/* 反向外壳当描边 */}
        <mesh scale={[1.14, 1.08, 1.14]}>
          <coneGeometry args={[0.3, 0.85, 32]} />
          <meshBasicMaterial color={palette.rim} side={THREE.BackSide} />
        </mesh>
        <mesh castShadow>
          <coneGeometry args={[0.3, 0.85, 32]} />
          <meshBasicMaterial color={palette.accent} />
        </mesh>
      </group>

      <mesh position={[0, 2.02, RADIUS + 0.4]} scale={1.12}>
        <sphereGeometry args={[0.22, 24, 24]} />
        <meshBasicMaterial color={palette.rim} side={THREE.BackSide} />
      </mesh>
      <mesh position={[0, 2.02, RADIUS + 0.4]} castShadow>
        <sphereGeometry args={[0.22, 24, 24]} />
        <meshToonMaterial color={palette.paper} gradientMap={toonGradient()} />
      </mesh>
    </group>
  );
}

function WheelMotion({ tiltRef, interactionRef }) {
  const pointer = useThree((state) => state.pointer);
  const reducedRef = useRef(
    typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );

  useFrame((_, delta) => {
    const tilt = tiltRef.current;
    if (!tilt) return;
    // 拖动期间由指针直接控制倾斜和位移，松手后回弹
    if (interactionRef.current?.dragging) return;

    const ease = 1 - Math.pow(0.0001, Math.min(delta, 0.1));
    const amount = reducedRef.current ? 0 : TILT_MAX;

    tilt.rotation.x += (pointer.y * amount - tilt.rotation.x) * ease;
    tilt.rotation.z += (-pointer.x * amount - tilt.rotation.z) * ease;
    tilt.position.x += (0 - tilt.position.x) * ease;
    tilt.position.y += (0 - tilt.position.y) * ease;
    tilt.position.z += (0 - tilt.position.z) * ease;
  });

  return null;
}

function SpinDriver({ spinRef, groupRef, onComplete }) {
  useFrame(() => {
    const spin = spinRef.current;
    if (!spin) return;

    const progress = Math.min(1, (performance.now() - spin.start) / spin.duration);
    const eased = 1 - Math.pow(1 - progress, 5);

    if (groupRef.current) {
      groupRef.current.rotation.y = spin.from + (spin.to - spin.from) * eased;
    }

    if (progress >= 1) {
      if (groupRef.current) groupRef.current.rotation.y = normalizeAngle(spin.to);
      spinRef.current = null;
      onComplete(spin.winner);
    }
  });

  return null;
}

// 权重变化时，让扇区从旧比例平滑过渡到新比例
function useAnimatedSegments(items) {
  const target = useMemo(() => getSegments(items), [items]);
  const [display, setDisplay] = useState(target);
  const displayRef = useRef(target);
  const rafRef = useRef(0);

  useEffect(() => {
    const from = displayRef.current;

    // 选项数量变了就直接切换，避免用旧扇区过渡到新数量
    if (from.length !== target.length) {
      cancelAnimationFrame(rafRef.current);
      displayRef.current = target;
      setDisplay(target);
      return undefined;
    }

    const same = target.every(
      (seg, index) =>
        Math.abs(seg.start - from[index].start) < 1e-4 &&
        Math.abs(seg.frac - from[index].frac) < 1e-4
    );
    if (same) return undefined;

    cancelAnimationFrame(rafRef.current);
    const startTime = performance.now();
    const duration = 280;
    let last = 0;

    const tick = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);

      if (now - last >= 30 || progress === 1) {
        last = now;
        const eased = 1 - Math.pow(1 - progress, 3);
        const next = target.map((seg, index) => {
          const prev = from[index] || seg;
          return {
            start: prev.start + (seg.start - prev.start) * eased,
            frac: prev.frac + (seg.frac - prev.frac) * eased,
          };
        });
        displayRef.current = next;
        setDisplay(next);
      }

      if (progress < 1) rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  return display;
}

function Scene({
  items,
  theme,
  groupRef,
  tiltRef,
  spinRef,
  interactionRef,
  onComplete,
  disabled,
  liftedIndex,
}) {
  const palette = PALETTES[theme] || PALETTES.light;
  const segments = useAnimatedSegments(items);
  const hubTexture = useMemo(() => makeHubTexture(palette), [palette]);

  useEffect(() => () => hubTexture.dispose(), [hubTexture]);

  return (
    <>
      <WheelMotion tiltRef={tiltRef} interactionRef={interactionRef} />
      <SpinDriver spinRef={spinRef} groupRef={groupRef} onComplete={onComplete} />

      <ambientLight intensity={0.62} />
      <hemisphereLight args={["#ffffff", palette.shade, 0.32]} />
      <directionalLight
        position={[6, 14, 9]}
        intensity={1.5}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-7, 6, -7]} intensity={0.45} />

      <group ref={tiltRef}>
        <group ref={groupRef}>
          <Plate palette={palette} />
          {segments.map((segment, index) => (
            <SegmentCluster
              key={`cluster-${index}`}
              start={segment.start}
              frac={segment.frac}
              color={palette.colors[index % palette.colors.length]}
              name={items[index]?.name ?? ""}
              ink={palette.outline}
              lifted={index === liftedIndex}
            />
          ))}
        </group>

        <Hub
          palette={palette}
          texture={hubTexture}
          disabled={disabled}
          raised={liftedIndex != null}
        />
        <Pointer palette={palette} />
      </group>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.4, 0]} receiveShadow>
        <circleGeometry args={[10, 64]} />
        <shadowMaterial transparent opacity={0.22} />
      </mesh>
    </>
  );
}

const Wheel = forwardRef(function Wheel(
  {
    items,
    theme = "light",
    onFinish,
    onSpinStateChange,
    className,
    locked = false,
    liftedIndex = null,
  },
  ref
) {
  const groupRef = useRef(null);
  const tiltRef = useRef(null);
  const spinRef = useRef(null);
  const interactionRef = useRef({ dragging: false });
  const cameraRef = useRef(null);
  const canvasRef = useRef(null);
  const raycasterRef = useRef(new THREE.Raycaster());
  const planeRef = useRef(
    new THREE.Plane(new THREE.Vector3(0, 1, 0), -(BASE_TOP + WEDGE_HEIGHT))
  );
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);
  const reducedMotionRef = useRef(
    typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
  const itemsRef = useRef(items);
  const onFinishRef = useRef(onFinish);
  const onSpinStateChangeRef = useRef(onSpinStateChange);
  const spinningRef = useRef(false);
  const [isSpinning, setIsSpinning] = useState(false);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  useEffect(() => {
    onSpinStateChangeRef.current = onSpinStateChange;
  }, [onSpinStateChange]);

  const centerPoint = useCallback(() => {
    const fx = getFx();
    const el = canvasRef.current;
    if (!fx || !el) return null;
    return { fx, point: fx.at(el, 0.5, 0.5), rect: el.getBoundingClientRect() };
  }, []);

  const spin = useCallback(
    (direction = 1) => {
      if (spinningRef.current) return;

      const list = itemsRef.current;
      if (list.length < 2) return;

      const index = pickWeighted(list);
      const winner = list[index];
      const segment = getSegments(list)[index];
      const center = (segment.start + segment.frac / 2) * TWO_PI;
      const jitter = (Math.random() - 0.5) * segment.frac * TWO_PI * 0.45;
      const from = groupRef.current?.rotation.y ?? 0;
      const reduced = reducedMotionRef.current;
      const turns = reduced ? 1 : 5 + Math.floor(Math.random() * 3);

      let delta = normalizeAngle(-(center + jitter) - from);
      if (direction < 0) {
        delta = delta - TWO_PI;
        if (delta > -0.5) delta -= TWO_PI;
      } else if (delta < 0.5) {
        delta += TWO_PI;
      }

      spinRef.current = {
        from,
        to: from + delta + direction * turns * TWO_PI,
        start: performance.now(),
        duration: reduced ? 900 : SPIN_DURATION,
        winner,
      };

      spinningRef.current = true;
      setIsSpinning(true);
      onSpinStateChangeRef.current?.(true);

      const spot = centerPoint();
      if (spot) {
        const { fx, point, rect } = spot;
        fx.sfx("gogo", point.x, point.y - rect.width * 0.06, {
          size: Math.max(64, rect.width * 0.24),
          rot: -0.05,
          life: 0.8,
        });
        fx.lines(point.x, point.y + rect.width * 0.24, {
          n: 9,
          dir: -Math.PI / 2,
          len: Math.max(20, rect.width * 0.07),
          spread: rect.width * 0.14,
          life: 0.5,
        });
      }
    },
    [centerPoint]
  );

  const handleComplete = useCallback(
    (winner) => {
      spinningRef.current = false;
      setIsSpinning(false);
      onSpinStateChangeRef.current?.(false);

      const spot = centerPoint();
      if (spot) {
        const { fx, point, rect } = spot;
        const scale = rect.width / 640;
        fx.burst(point.x, point.y, {
          r: Math.max(60, rect.width * 0.34),
          spikes: 18,
          life: 0.5,
        });
        fx.shards(point.x, point.y, {
          n: 14,
          speed: 300,
          size: Math.max(5, 11 * scale),
          life: 0.9,
          arc: TWO_PI,
          grav: 320,
        });
        fx.sfx("don", point.x + 8, point.y - rect.width * 0.43, {
          size: Math.max(64, rect.width * 0.26),
          rot: -0.12,
          life: 1,
        });
        for (const [dx, dy] of [
          [-1, -0.6],
          [1, -0.9],
          [-1, 0.8],
          [1, 0.9],
        ]) {
          fx.puff(point.x + dx * rect.width * 0.3, point.y + dy * rect.width * 0.18, {
            size: Math.max(10, 14 * scale),
            n: 5,
            vx: dx * 44,
            vy: dy * 26 - 6,
            life: 0.9,
          });
        }
      }

      onFinishRef.current?.(winner);
    },
    [centerPoint]
  );

  useImperativeHandle(ref, () => ({ spin }), [spin]);

  const disabled = locked || isSpinning || items.length < 2;

  // 把鼠标/手指位置换算成转盘平面上的角度（弧度）
  const pointerAngle = (event) => {
    const camera = cameraRef.current;
    const canvas = canvasRef.current;
    if (!camera || !canvas) return null;

    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;

    raycasterRef.current.setFromCamera(
      {
        x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
        y: -((event.clientY - rect.top) / rect.height) * 2 + 1,
      },
      camera
    );

    const hit = new THREE.Vector3();
    if (!raycasterRef.current.ray.intersectPlane(planeRef.current, hit)) return null;
    return Math.atan2(hit.x, hit.z);
  };

  const handlePointerDown = (event) => {
    if (disabled || event.button !== 0) return;
    const angle = pointerAngle(event);
    if (angle == null) return;

    dragRef.current = {
      angle,
      rotation: groupRef.current?.rotation.y ?? 0,
      delta: 0,
      velocity: 0,
      lastMove: performance.now(),
      moved: false,
    };
    suppressClickRef.current = false;
    interactionRef.current.dragging = true;
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      /* 合成事件没有真实 pointerId 时忽略 */
    }
  };

  // 拖动时让转盘跟着指针倾斜、位移，像抓住实物一样
  const applyDragMotion = (event) => {
    const canvas = canvasRef.current;
    const tilt = tiltRef.current;
    if (!canvas || !tilt) return;

    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const clamp = (value) => Math.max(-1, Math.min(1, value));
    const nx = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1);
    const ny = clamp(((event.clientY - rect.top) / rect.height) * 2 - 1);

    tilt.rotation.x = ny * DRAG_TILT;
    tilt.rotation.z = -nx * DRAG_TILT;
    tilt.position.x = nx * DRAG_SHIFT;
    tilt.position.y = (Math.abs(nx) + Math.abs(ny)) * DRAG_LIFT * 0.5;
    tilt.position.z = ny * DRAG_SHIFT * 0.6;
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag) return;
    const angle = pointerAngle(event);
    if (angle == null) return;

    let step = angle - drag.angle;
    if (step > Math.PI) step -= TWO_PI;
    if (step < -Math.PI) step += TWO_PI;

    drag.angle = angle;
    drag.delta += step;

    const now = performance.now();
    const dt = Math.max(8, now - drag.lastMove);
    drag.velocity = drag.velocity * 0.6 + (step / dt) * 0.4;
    drag.lastMove = now;

    if (Math.abs(drag.delta) > 0.02) drag.moved = true;
    if (groupRef.current) groupRef.current.rotation.y = drag.rotation + drag.delta;
    applyDragMotion(event);
  };

  const handlePointerUp = (event) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    interactionRef.current.dragging = false;
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      /* 同上 */
    }

    // 只是点了一下：交给 click 处理，保持原来的「点击开转」
    if (!drag.moved) return;

    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);

    const idle = performance.now() - drag.lastMove;
    const velocity = idle > 160 ? 0 : drag.velocity;
    if (Math.abs(velocity) > DRAG_FLICK_SPEED) spin(velocity > 0 ? 1 : -1);
  };

  const handleClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (!disabled) spin();
  };

  return (
    <div
      className={cn(
        "relative aspect-square w-full touch-none select-none rounded-full",
        disabled ? "cursor-default" : "cursor-grab active:cursor-grabbing",
        className
      )}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        dragRef.current = null;
        interactionRef.current.dragging = false;
      }}
      onClick={handleClick}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 11.5, 13], fov: 34, near: 0.1, far: 100 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        onCreated={({ camera, gl }) => {
          cameraRef.current = camera;
          canvasRef.current = gl.domElement;
          gl.domElement.setAttribute("role", "img");
          gl.domElement.setAttribute(
            "aria-label",
            "今晚吃什么的转盘。可拖动转盘旋转，点击中间或按空格键开转。"
          );
          camera.lookAt(0, 0.2, 0);
          gl.toneMapping = THREE.NoToneMapping;
        }}
        fallback={
          <div className="grid size-full place-items-center text-sm font-bold text-muted">
            当前浏览器不支持 3D 转盘，请更换浏览器或联系管理员。
          </div>
        }
      >
        <Scene
          items={items}
          theme={theme}
          groupRef={groupRef}
          tiltRef={tiltRef}
          spinRef={spinRef}
          interactionRef={interactionRef}
          onComplete={handleComplete}
          disabled={disabled}
          liftedIndex={Number.isInteger(liftedIndex) ? liftedIndex : null}
        />
      </Canvas>

      <button type="button" onClick={() => spin()} disabled={disabled} className="sr-only">
        开始转动转盘
      </button>
    </div>
  );
});

export default Wheel;