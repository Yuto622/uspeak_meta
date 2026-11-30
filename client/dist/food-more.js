// スーパーの ざいりょうと キッチンの りょうりの 3D（2026-11）。food-real.js の BUILD に たす（同じ 道具・同じ つや）。
// たまご・こむぎこ・おこめ・トマト・チーズ・レタス・にんじん・じゃがいも・しょくパン、
// サンドイッチ・パンケーキ・ピザ・カレーライス・サラダ・オムレツ。モデルの ファイルは 読まない（形と canvas の もようだけ）。
export function moreFoods({ THREE, P, mesh, lathe, tex }) {
  const plate = (g, r = 0.62, color = 0xfafaf6) => {
    mesh(g, lathe((u) => [u < 0.75 ? u * r : r - (u - 0.75) * 0.02, u < 0.75 ? 0.02 : 0.02 + (u - 0.75) * 0.28], 24, 56), P({ color, roughness: 0.25, clearcoat: 0.8 }));
  };
  const bowl = (g, r = 0.5, h = 0.36, color = 0xfafaf6) => {
    const pts = [[0.001, 0], [r * 0.45, 0], [r * 0.48, 0.03], [r, h], [r - 0.03, h], [r * 0.45 - 0.03, 0.06], [0.001, 0.06]].map(([x, y]) => new THREE.Vector2(x, y));
    mesh(g, new THREE.LatheGeometry(pts, 48), P({ color, roughness: 0.25, clearcoat: 0.8, side: THREE.DoubleSide }));
  };
  const noise = (c, S, col, n = 400, r = 1.4) => { c.fillStyle = col; for (let i = 0; i < n; i++) { c.globalAlpha = 0.15 + Math.random() * 0.25; c.beginPath(); c.arc(Math.random() * S, Math.random() * S, Math.random() * r + 0.4, 0, 7); c.fill(); } c.globalAlpha = 1; };
  const crumb = tex(128, (c, S) => { c.fillStyle = '#f3dcae'; c.fillRect(0, 0, S, S); noise(c, S, '#d9b67a', 500, 1.6); });
  const crust = tex(128, (c, S) => { c.fillStyle = '#c98a45'; c.fillRect(0, 0, S, S); noise(c, S, '#8a5424', 300, 1.8); });

  return {
    egg(g) {
      const shell = (x, z, c) => mesh(g, lathe((u) => { const a = u * Math.PI; return [Math.sin(a) * (0.26 - u * 0.05), -Math.cos(a) * 0.38 + 0.38]; }, 40), P({ color: c, roughness: 0.55, clearcoat: 0.2 }), x, 0, z);
      shell(-0.17, 0, 0xf7ecdc); shell(0.2, 0.08, 0xe9c79c);
    },
    flour(g) {
      const paper = tex(256, (c, S) => {
        c.fillStyle = '#f1e9d6'; c.fillRect(0, 0, S, S); noise(c, S, '#d8ccb0', 200);
        c.fillStyle = '#3f6f8f'; c.fillRect(0, S * 0.32, S, S * 0.36);
        c.fillStyle = '#fff'; c.font = 'bold 52px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('FLOUR', S / 2, S / 2);
        c.fillStyle = '#f2b01e'; c.beginPath(); c.arc(S / 2, S * 0.2, 18, 0, 7); c.fill();
      });
      mesh(g, new THREE.BoxGeometry(0.62, 0.9, 0.38), [P({ color: 0xf1e9d6, roughness: 0.9 }), P({ color: 0xf1e9d6, roughness: 0.9 }), P({ color: 0xe6dcc4, roughness: 0.9 }), P({ color: 0xf1e9d6, roughness: 0.9 }), P({ map: paper, roughness: 0.9 }), P({ map: paper, roughness: 0.9 })], 0, 0.45, 0);
      const fold = mesh(g, new THREE.BoxGeometry(0.62, 0.08, 0.2), P({ color: 0xe6dcc4, roughness: 0.9 }), 0, 0.93, 0); fold.rotation.x = 0.3;
    },
    rice(g) {
      bowl(g, 0.5, 0.34, 0xf4efe6);
      mesh(g, new THREE.TorusGeometry(0.47, 0.02, 8, 48), P({ color: 0xc9302c, roughness: 0.3 }), 0, 0.33, 0).rotation.x = Math.PI / 2;
      const top = mesh(g, new THREE.SphereGeometry(0.46, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), P({ map: tex(128, (c, S) => { c.fillStyle = '#fbfaf5'; c.fillRect(0, 0, S, S); noise(c, S, '#e6e2d6', 600, 2); }), roughness: 0.6 }), 0, 0.3, 0);
      top.scale.y = 0.55;
    },
    tomato(g) {
      const o = mesh(g, new THREE.SphereGeometry(0.45, 40, 30), P({ color: 0xd8331f, roughness: 0.22, clearcoat: 0.9 }), 0, 0.4, 0); o.scale.y = 0.82;
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const l = mesh(g, new THREE.ConeGeometry(0.06, 0.26, 6), P({ color: 0x3f8a3a, roughness: 0.6 }), Math.cos(a) * 0.1, 0.76, Math.sin(a) * 0.1); l.rotation.set(Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3); }
      mesh(g, new THREE.CylinderGeometry(0.025, 0.035, 0.14, 8), P({ color: 0x3f8a3a }), 0, 0.82, 0);
    },
    cheese(g) {
      const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(0.9, 0); shape.lineTo(0.9, 0.55); shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.45, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
      const holes = tex(128, (c, S) => { c.fillStyle = '#f6c945'; c.fillRect(0, 0, S, S); c.fillStyle = '#e0a52c'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(Math.random() * S, Math.random() * S, 5 + Math.random() * 9, 0, 7); c.fill(); } });
      const o = mesh(g, geo, P({ map: holes, roughness: 0.55, clearcoat: 0.2 }), -0.45, 0, -0.22); o.rotation.y = 0;
    },
    lettuce(g) {
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2, r = i < 3 ? 0 : 0.18;
        const leaf = mesh(g, new THREE.SphereGeometry(0.34 - (i < 3 ? 0.06 : 0), 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.65), P({ color: i < 3 ? 0xbfe08a : 0x6fb14a, roughness: 0.6, side: THREE.DoubleSide }), Math.cos(a) * r, 0.3, Math.sin(a) * r);
        leaf.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); leaf.scale.set(1, 0.9, 1);
      }
    },
    carrot(g) {
      const body = mesh(g, lathe((u) => [0.17 * Math.pow(1 - u, 0.8) + 0.01, u * 1.1], 24, 32), P({ color: 0xec7a24, roughness: 0.55 }), 0, 0, 0);
      body.rotation.z = Math.PI / 2 - 0.25; body.position.set(-0.45, 0.2, 0);
      for (let i = 0; i < 4; i++) { const l = mesh(g, new THREE.ConeGeometry(0.04, 0.45, 6), P({ color: 0x4f9a3a }), -0.6, 0.22, (i - 1.5) * 0.06); l.rotation.z = Math.PI / 2 + 0.4 + (i - 1.5) * 0.25; l.position.x = -0.68; }
    },
    potato(g) {
      const o = mesh(g, new THREE.SphereGeometry(0.42, 30, 22), P({ map: tex(128, (c, S) => { c.fillStyle = '#c69a5c'; c.fillRect(0, 0, S, S); noise(c, S, '#8a6438', 220, 2.4); }), roughness: 0.85 }), 0, 0.3, 0);
      o.scale.set(1.25, 0.72, 0.95);
    },
    bread(g) {
      mesh(g, new THREE.BoxGeometry(0.9, 0.55, 0.6), [P({ map: crumb, roughness: 0.9 }), P({ map: crumb, roughness: 0.9 }), P({ map: crust, roughness: 0.7 }), P({ map: crust, roughness: 0.7 }), P({ map: crust, roughness: 0.7 }), P({ map: crust, roughness: 0.7 })], 0, 0.275, 0);
      const top = mesh(g, new THREE.CylinderGeometry(0.3, 0.3, 0.9, 28), P({ map: crust, roughness: 0.65 }), 0, 0.55, 0); top.rotation.z = Math.PI / 2; top.scale.set(0.6, 1, 1);
    },
    sandwich(g) {
      plate(g);
      const tri = (y, color, m = null) => { const s = new THREE.Shape(); s.moveTo(-0.45, -0.32); s.lineTo(0.45, -0.32); s.lineTo(0, 0.42); s.closePath(); const o = mesh(g, new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), m || P({ color, roughness: 0.8 }), 0, y, 0); o.rotation.x = -Math.PI / 2; return o; };
      tri(0.06, 0, P({ map: crumb, roughness: 0.9 })); tri(0.15, 0x6fb14a); tri(0.2, 0xf8e8a0); tri(0.25, 0xd8331f); tri(0.33, 0, P({ map: crumb, roughness: 0.9 }));
    },
    pancake(g) {
      plate(g);
      for (let i = 0; i < 4; i++) mesh(g, new THREE.CylinderGeometry(0.42, 0.44, 0.1, 40), P({ color: i % 2 ? 0xd9984a : 0xe0a45a, roughness: 0.6 }), 0, 0.08 + i * 0.1, 0);
      mesh(g, new THREE.BoxGeometry(0.16, 0.08, 0.16), P({ color: 0xfff0a0, roughness: 0.3, clearcoat: 0.6 }), 0, 0.5, 0);
      const syrup = mesh(g, new THREE.CylinderGeometry(0.36, 0.4, 0.03, 40), P({ color: 0x9a4a16, roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.85 }), 0, 0.45, 0); syrup.castShadow = false;
    },
    pizza(g) {
      mesh(g, new THREE.CylinderGeometry(0.62, 0.62, 0.06, 48), P({ color: 0x8a5a34, roughness: 0.8 }), 0, 0.03, 0);
      mesh(g, new THREE.CylinderGeometry(0.55, 0.57, 0.07, 48), P({ map: crust, roughness: 0.7 }), 0, 0.09, 0);
      mesh(g, new THREE.CylinderGeometry(0.49, 0.49, 0.02, 48), P({ color: 0xcf3b22, roughness: 0.5 }), 0, 0.13, 0);
      mesh(g, new THREE.CylinderGeometry(0.47, 0.47, 0.02, 48), P({ map: tex(128, (c, S) => { c.fillStyle = '#f8e3a0'; c.fillRect(0, 0, S, S); noise(c, S, '#f0c45a', 260, 4); }), roughness: 0.5, transparent: true, opacity: 0.92 }), 0, 0.145, 0);
      for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + 0.3, r = i ? 0.3 : 0; mesh(g, new THREE.CylinderGeometry(0.07, 0.07, 0.025, 20), P({ color: 0xb02a1a, roughness: 0.5 }), Math.cos(a) * r, 0.165, Math.sin(a) * r); }
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; mesh(g, new THREE.SphereGeometry(0.035, 8, 6), P({ color: 0x3f8a3a }), Math.cos(a) * 0.18, 0.17, Math.sin(a) * 0.18); }
    },
    curry(g) {
      plate(g, 0.68);
      const rice = mesh(g, new THREE.SphereGeometry(0.34, 30, 16, 0, Math.PI * 2, 0, Math.PI / 2), P({ map: tex(128, (c, S) => { c.fillStyle = '#fbfaf5'; c.fillRect(0, 0, S, S); noise(c, S, '#e6e2d6', 600, 2); }), roughness: 0.6 }), -0.22, 0.04, 0); rice.scale.y = 0.75;
      const roux = mesh(g, new THREE.CylinderGeometry(0.34, 0.38, 0.06, 40), P({ color: 0xa8641e, roughness: 0.35, clearcoat: 0.6 }), 0.2, 0.06, 0.05); void roux;
      for (const [x, z, c] of [[0.18, -0.05, 0xec7a24], [0.32, 0.12, 0xd9b67a], [0.1, 0.2, 0xec7a24], [0.36, -0.12, 0xd9b67a]]) mesh(g, new THREE.BoxGeometry(0.1, 0.08, 0.1), P({ color: c, roughness: 0.5 }), x, 0.11, z).rotation.y = x * 3;
    },
    salad(g) {
      bowl(g, 0.55, 0.32, 0xe8f2f6);
      for (let i = 0; i < 10; i++) { const a = i * 2.4, r = 0.12 + (i % 3) * 0.1; const l = mesh(g, new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), P({ color: i % 2 ? 0x6fb14a : 0xa8d870, roughness: 0.6, side: THREE.DoubleSide }), Math.cos(a) * r, 0.3, Math.sin(a) * r); l.rotation.set(Math.sin(a), 0, Math.cos(a)); }
      for (let i = 0; i < 4; i++) { const a = i * 1.6; mesh(g, new THREE.SphereGeometry(0.07, 14, 10), P({ color: 0xd8331f, roughness: 0.25, clearcoat: 0.8 }), Math.cos(a) * 0.2, 0.36, Math.sin(a) * 0.2); }
      for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.8; const c = mesh(g, new THREE.CylinderGeometry(0.035, 0.035, 0.16, 10), P({ color: 0xec7a24 }), Math.cos(a) * 0.25, 0.36, Math.sin(a) * 0.25); c.rotation.z = 1.2; }
    },
    omelet(g) {
      plate(g);
      const o = mesh(g, new THREE.SphereGeometry(0.38, 36, 20), P({ color: 0xf6c945, roughness: 0.35, clearcoat: 0.5 }), 0, 0.08, 0); o.scale.set(1.25, 0.45, 0.7);
      const k = mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.3, 0.2, 0], [-0.1, 0.25, 0.08], [0.1, 0.23, -0.06], [0.3, 0.2, 0.02]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), 30, 0.025, 8), P({ color: 0xc9302c, roughness: 0.3, clearcoat: 0.8 })); void k;
      mesh(g, new THREE.SphereGeometry(0.06, 10, 8), P({ color: 0x3f8a3a }), 0.42, 0.07, 0.16);
    },
  };
}
