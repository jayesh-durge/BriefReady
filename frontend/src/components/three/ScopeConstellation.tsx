import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { ThemeMode } from '../../hooks/useTheme';

interface ScopeConstellationProps {
  className?: string;
  theme?: ThemeMode;
}

export function ScopeConstellation({
  className = '',
  theme = 'dark',
}: ScopeConstellationProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const initialThemeRef = useRef<ThemeMode>(theme);

  const wireMatRef = useRef<THREE.LineBasicMaterial | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const particleMatRef = useRef<THREE.PointsMaterial | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      queueMicrotask(() => setWebglFailed(true));
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      100
    );
    camera.position.set(0, 0.2, 6.2);

    const group = new THREE.Group();
    scene.add(group);

    // Outer architectural wireframe polyhedron
    const isDark = initialThemeRef.current === 'dark';
    const icoGeo = new THREE.IcosahedronGeometry(1.95, 1);
    const wireGeo = new THREE.WireframeGeometry(icoGeo);
    const wireMat = new THREE.LineBasicMaterial({
      color: isDark ? 0xffffff : 0x1e293b,
      transparent: true,
      opacity: isDark ? 0.11 : 0.22,
    });
    wireMatRef.current = wireMat;
    const wireframe = new THREE.LineSegments(wireGeo, wireMat);
    group.add(wireframe);

    // Inner precision ring
    const ringGeo = new THREE.RingGeometry(2.38, 2.4, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: isDark ? 0xf59e0b : 0xd97706,
      transparent: true,
      opacity: isDark ? 0.22 : 0.34,
      side: THREE.DoubleSide,
    });
    ringMatRef.current = ringMat;
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI * 0.36;
    ring.rotation.y = Math.PI * 0.12;
    group.add(ring);

    // Semantic scope nodes (Confirmed = Emerald, Unclear = Amber, Missing = Rose)
    const palette = [0x10b981, 0x10b981, 0xf59e0b, 0xf59e0b, 0xf43f5e, 0x64748b];
    const posAttr = icoGeo.getAttribute('position');
    const uniquePoints: THREE.Vector3[] = [];

    for (let i = 0; i < posAttr.count; i++) {
      const candidate = new THREE.Vector3().fromBufferAttribute(posAttr, i);
      const exists = uniquePoints.some((p) => p.distanceToSquared(candidate) < 0.01);
      if (!exists) uniquePoints.push(candidate);
    }

    const nodeGeo = new THREE.SphereGeometry(0.055, 16, 16);
    const nodeMaterials: THREE.MeshBasicMaterial[] = [];

    uniquePoints.forEach((pt, idx) => {
      const color = palette[idx % palette.length] ?? 0x64748b;
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.92,
      });
      const mesh = new THREE.Mesh(nodeGeo, mat);
      mesh.position.copy(pt);
      group.add(mesh);
      nodeMaterials.push(mat);
    });

    // Ambient dust particles
    const particleCount = 120;
    const particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      particlePositions[i * 3] = (Math.random() - 0.5) * 9;
      particlePositions[i * 3 + 1] = (Math.random() - 0.5) * 6;
      particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 5;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: isDark ? 0x9ca3af : 0x475569,
      size: 0.025,
      transparent: true,
      opacity: isDark ? 0.45 : 0.35,
    });
    particleMatRef.current = particleMat;
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    let targetRotX = 0.15;
    let targetRotY = 0;

    const handlePointerMove = (event: PointerEvent) => {
      const nx = (event.clientX / window.innerWidth) * 2 - 1;
      const ny = (event.clientY / window.innerHeight) * 2 - 1;
      targetRotY = nx * 0.45;
      targetRotX = -ny * 0.28 + 0.15;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      const elapsed = clock.getElapsedTime();
      group.rotation.y += (targetRotY + elapsed * 0.12 - group.rotation.y) * 0.035;
      group.rotation.x += (targetRotX - group.rotation.x) * 0.035;
      ring.rotation.z = elapsed * 0.08;
      particles.rotation.y = -elapsed * 0.02;

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);

      wireMatRef.current = null;
      ringMatRef.current = null;
      particleMatRef.current = null;

      icoGeo.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      nodeGeo.dispose();
      nodeMaterials.forEach((m) => m.dispose());
      particleGeo.dispose();
      particleMat.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    if (wireMatRef.current) {
      wireMatRef.current.color.setHex(theme === 'dark' ? 0xffffff : 0x1e293b);
      wireMatRef.current.opacity = theme === 'dark' ? 0.11 : 0.22;
    }
    if (ringMatRef.current) {
      ringMatRef.current.color.setHex(theme === 'dark' ? 0xf59e0b : 0xd97706);
      ringMatRef.current.opacity = theme === 'dark' ? 0.22 : 0.34;
    }
    if (particleMatRef.current) {
      particleMatRef.current.color.setHex(theme === 'dark' ? 0x9ca3af : 0x475569);
      particleMatRef.current.opacity = theme === 'dark' ? 0.45 : 0.35;
    }
  }, [theme]);

  if (webglFailed) {
    return (
      <div
        className={`flex items-center justify-center rounded-2xl border border-slate-900/10 bg-white/80 dark:border-white/10 dark:bg-[#111318]/80 ${className}`}
      >
        <div className="text-center font-mono text-xs text-slate-500 dark:text-[#9CA3AF]">
          3D Scope Constellation (WebGL unavailable)
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className={`h-full w-full ${className}`} aria-hidden="true" />;
}
