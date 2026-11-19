import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Incident, LatLon, OperatorState } from "../contract";
import { SITE_CONFIG } from "../contract";
import { COLOR, SEVERITY_COLOUR } from "../tokens";
import { distM, toLocal } from "../lib/geo";
import { isStale } from "../lib/incidents";

// 6.1 3D view: ground plane in `map-base` with the site outline, zone ring and node pillars (real solid, SIM
// wireframe), the claimed drone as a sphere at its claimed height with a vertical drop line, the measured
// position as a translucent `own` cylinder (radius = uncertainty, 0–120 m); orbit with the mouse; 2D colours.

type Props = { state: OperatorState | null; selected: Incident | null; frozen: boolean; now: number };

export default function Scene3D({ state, selected, frozen, now }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const ctx = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    dynamic: THREE.Group;
    fittedFor: string | null;
  } | null>(null);

  // Scene, camera, renderer and orbit controls live for the component's lifetime.
  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setClearColor(new THREE.Color(COLOR.mapBase));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(300, 600, 200);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(45, 1, 1, 20000);
    camera.position.set(-260, 320, 420);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.target.set(0, 0, 0);
    const dynamic = new THREE.Group();
    scene.add(dynamic);
    ctx.current = { renderer, scene, camera, controls, dynamic, fittedFor: null };

    const resize = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    let raf = 0;
    const loop = () => {
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
      ctx.current = null;
    };
  }, []);

  // Rebuild the data layers on every state change.
  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    const site = state?.site ?? {
      centre: SITE_CONFIG.centre,
      polygon: [...SITE_CONFIG.polygon],
      zoneRadiusM: SITE_CONFIG.zoneRadiusM,
    };
    const origin: LatLon = site.centre;
    const P = (p: LatLon, y = 0) => {
      const { x, y: n } = toLocal(origin, p);
      return new THREE.Vector3(x, y, -n);
    };
    for (const child of [...c.dynamic.children]) {
      c.dynamic.remove(child);
      child.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
    }
    const g = c.dynamic;

    // Extent: the zone, or the selected incident's claimed/measured span if larger.
    let span = site.zoneRadiusM * 2 + 200;
    if (selected?.claimed.position && selected.measured)
      span = Math.max(span, distM(selected.claimed.position, selected.measured.position) * 2 + 400);
    const scale = span / 800;

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(span * 3, span * 3),
      new THREE.MeshBasicMaterial({ color: COLOR.mapBase }),
    );
    ground.rotation.x = -Math.PI / 2;
    g.add(ground);

    // Site outline
    const outline = site.polygon.map((p) => P(p, 0.3));
    g.add(
      new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(outline), new THREE.LineBasicMaterial({ color: COLOR.textMuted })),
    );
    const shape = new THREE.Shape(outline.map((v) => new THREE.Vector2(v.x, -v.z)));
    const fill = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      new THREE.MeshBasicMaterial({ color: COLOR.text, transparent: true, opacity: 0.08, depthWrite: false }),
    );
    fill.rotation.x = -Math.PI / 2;
    fill.position.y = 0.2;
    g.add(fill);

    // Zone ring, dashed
    const ringPts: THREE.Vector3[] = [];
    for (let k = 0; k <= 128; k++) {
      const a = (k / 128) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(Math.cos(a) * site.zoneRadiusM, 0.3, Math.sin(a) * site.zoneRadiusM));
    }
    const ring = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(ringPts),
      new THREE.LineDashedMaterial({ color: COLOR.zone, dashSize: 12, gapSize: 8 }),
    );
    ring.computeLineDistances();
    g.add(ring);

    // Node pillars: real solid, SIM wireframe, no data in `stale`.
    const nodes = state?.nodes ?? SITE_CONFIG.nodes.map((n) => ({ ...n, receiving: true }));
    for (const n of nodes) {
      const colour = !n.receiving || frozen ? COLOR.stale : COLOR.own;
      const h = 24 * Math.max(1, scale * 0.6);
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(2 * Math.max(1, scale * 0.6), 2 * Math.max(1, scale * 0.6), h, 12),
        n.simulated
          ? new THREE.MeshBasicMaterial({ color: colour, wireframe: true })
          : new THREE.MeshLambertMaterial({ color: colour }),
      );
      pillar.position.copy(P(n.position, h / 2));
      g.add(pillar);
    }

    // Measured: translucent cylinder 0–120 m.
    if (selected?.measured) {
      const own = frozen ? COLOR.stale : COLOR.own;
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(selected.measured.radiusM, selected.measured.radiusM, 120, 48, 1, true),
        new THREE.MeshBasicMaterial({ color: own, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }),
      );
      cyl.position.copy(P(selected.measured.position, 60));
      g.add(cyl);
      const edge = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(
          Array.from({ length: 64 }, (_, k) => {
            const a = (k / 64) * Math.PI * 2;
            return P(selected.measured!.position, 0.4).add(
              new THREE.Vector3(Math.cos(a) * selected.measured!.radiusM, 0, Math.sin(a) * selected.measured!.radiusM),
            );
          }),
        ),
        new THREE.LineBasicMaterial({ color: own }),
      );
      g.add(edge);
    }

    // Claimed drones: sphere at claimed height with a drop line; the selected one larger.
    const shown = state ? state.incidents.filter((i) => i.state !== "closed" || i.id === selected?.id) : [];
    for (const i of shown) {
      if (!i.claimed.position) continue;
      const stale = frozen || i.state === "closed" || isStale(i, now);
      const colour = stale ? COLOR.stale : SEVERITY_COLOUR[i.severity].marker;
      const h = i.claimed.heightM ?? 0;
      const r = (i.id === selected?.id ? 5 : 3.5) * Math.max(1, scale);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshLambertMaterial({ color: colour }));
      ball.position.copy(P(i.claimed.position, Math.max(h, r)));
      g.add(ball);
      g.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([P(i.claimed.position, 0.3), P(i.claimed.position, Math.max(h, r))]),
          new THREE.LineBasicMaterial({ color: COLOR.text }),
        ),
      );
    }

    // Camera: fit the selected incident once per selection (the view is the user's after that).
    const key = selected?.id ?? "none";
    if (c.fittedFor !== key) {
      c.fittedFor = key;
      const pts = [selected?.claimed.position, selected?.measured?.position].filter((p): p is LatLon => !!p).map((p) => P(p));
      const target = pts.length ? pts.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / pts.length) : new THREE.Vector3();
      const d = Math.max(520, span * 0.75);
      c.controls.target.copy(target);
      c.camera.position.set(target.x - d * 0.35, d * 0.6, target.z + d * 0.75);
      c.camera.far = d * 20;
      c.camera.updateProjectionMatrix();
    }
  }, [state, selected, frozen, now]);

  return <div className="scene3d" ref={host} aria-label="3D view: drag to orbit, wheel to zoom" />;
}
