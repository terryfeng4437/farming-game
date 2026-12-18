import * as THREE from 'three';
import { DISH_ORDER, DISHES, type DishId } from '../config/cooking';
import { AssetManager } from '../core/AssetManager';

/**
 * Renders each 3D dish GLB once into a crisp transparent PNG data URL for the Cooking & Backpack modals,
 * then immediately disposes the temporary WebGL context so it consumes zero ongoing GPU resources.
 */
export async function renderDishPreviews(
  assetManager: AssetManager
): Promise<Partial<Record<DishId, string>>> {
  const previews: Partial<Record<DishId, string>> = {};
  let renderer: THREE.WebGLRenderer | null = null;

  try {
    const size = 128;
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(size, size);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
    camera.position.set(1.45, 1.35, 1.75);
    camera.lookAt(0, 0.28, 0);

    const hemi = new THREE.HemisphereLight(0xfff9e6, 0x9c8260, 1.2);
    const key = new THREE.DirectionalLight(0xfff4d6, 1.7);
    key.position.set(2.5, 4, 3);
    scene.add(hemi, key);

    for (const id of DISH_ORDER) {
      try {
        const { scene: model } = await assetManager.loadNormalized(DISHES[id].modelUrl, 1.0, 'max');
        model.rotation.y = Math.PI * 0.22;
        scene.add(model);
        renderer.render(scene, camera);
        previews[id] = renderer.domElement.toDataURL('image/png');
        scene.remove(model);
      } catch {
        // Fallback to emoji icon if a dish fails to render
      }
    }
  } catch {
    // Graceful fallback if offscreen WebGL context isn't available
  } finally {
    if (renderer) {
      renderer.dispose();
    }
  }

  return previews;
}
