import * as THREE from "three";

/**
 * A big round ground under a 3D model that fades out towards its edge, so the model stands on land
 * that melts into the sky backdrop instead of floating. Receives shadows. Colour can change later
 * (Day / Dusk / Night) with `setGroundColor`.
 */
export function makeGround(radius: number, color: number): THREE.Mesh {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  // alphaMap reads the green channel → opaque grey-scale gradient (white = solid, black = see-through)
  g.addColorStop(0, "#fff");
  g.addColorStop(0.3, "#fff");
  g.addColorStop(0.65, "#7a7a7a");
  g.addColorStop(1, "#000");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const alpha = new THREE.CanvasTexture(c);

  const mat = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, alphaMap: alpha, transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 96), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  mesh.renderOrder = -1;
  mesh.name = "__ground";
  return mesh;
}

export function setGroundColor(ground: THREE.Mesh | null | undefined, color: number) {
  if (!ground) return;
  (ground.material as THREE.MeshStandardMaterial).color.setHex(color);
}
