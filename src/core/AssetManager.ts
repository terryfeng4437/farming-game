import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export type FitMode = 'height' | 'width' | 'max';

export interface LoadedAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

interface CachedTemplate {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
  isFbx: boolean;
  hasSkinnedMesh: boolean;
}

/**
 * Scales `model` uniformly so its bounding box matches `targetSize` along the chosen axis,
 * aligns its bottom strictly to y = 0, and centers X / Z around 0.
 * Returns a clean wrapper Group that can be freely positioned / rotated in the world.
 */
export function normalizeModel(
  model: THREE.Object3D,
  targetSize: number,
  fitMode: FitMode = 'height'
): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.name = model.name ? `${model.name}_normalized` : 'normalized_model';
  wrapper.add(model);

  const updateSkeletons = () => {
    wrapper.updateMatrixWorld(true);
    model.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh && obj.skeleton) {
        obj.skeleton.update();
      }
    });
  };

  // Reset local transforms on wrapper and measure exact bounds
  updateSkeletons();
  const box = new THREE.Box3().setFromObject(model);

  if (box.isEmpty()) {
    return wrapper;
  }

  const size = new THREE.Vector3();
  box.getSize(size);

  let referenceDim = size.y;
  if (fitMode === 'width') {
    referenceDim = Math.max(size.x, size.z);
  } else if (fitMode === 'max') {
    referenceDim = Math.max(size.x, size.y, size.z);
  }

  if (referenceDim > 1e-5 && targetSize > 0) {
    const scaleFactor = targetSize / referenceDim;
    model.scale.multiplyScalar(scaleFactor);
  }

  updateSkeletons();
  const scaledBox = new THREE.Box3().setFromObject(model);
  const center = new THREE.Vector3();
  scaledBox.getCenter(center);

  // Center X and Z to 0, ground bottom strictly at y = 0
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= scaledBox.min.y;

  updateSkeletons();
  return wrapper;
}

const FBX_SEMANTIC_COLORS: Record<string, number> = {
  // Quaternius Nature Pack (untextured white materials -> cozy low-poly palette)
  birchtree_bark: 0xe6ddd0,
  birchtree_leaves: 0x6cb84c,
  mapletree_bark: 0x7c5234,
  mapletree_leaves: 0xd96134,
  normaltree_bark: 0x704a2e,
  normaltree_leaves: 0x3f8c3b,
  deadtree_bark: 0x6b5645,
  bush_leaves: 0x4b993c,
  green_bush: 0x357a29,
  berry: 0xd42c54,
  mushroom1: 0xeee4ca,
  flowers: 0xffd24c,
  grass: 0x62ab44,
  __default: 0x6ab34a,
  // Quaternius Crops Pack (vibrant sRGB corrections for dark FBX linear colors)
  red: 0xe03b2c,
  green: 0x4ca638,
  darkgreen: 0x357a29,
  darkgreen2: 0x337728,
  lightorange: 0xf28422,
  orange: 0xee7b1d,
  yellow: 0xf5cc3b,
  brown: 0x8d5b34,
  // Quaternius Animals Pack (Shiba Inu, Deer, Stag, Fox, Alpaca)
  main: 0xd98a3b,
  main_light: 0xf6e7cd,
  main_dark: 0x7c4824,
  hooves: 0x3a2e28,
  muzzle: 0x2b221e,
  grey: 0x7a7e82,
  black: 0x221d1a,
  eyes: 0x161311,
  eye_black: 0x161311,
  eye_lighter: 0x9b5a34,
  eye_white: 0xf7f7f7,
  eyes_black: 0x161311,
  eyes_pupil: 0x110e0c,
  eyes_white: 0xf7f7f7,
};

function resolveFbxColor(matName: string, rawColor: THREE.Color, hasMap: boolean): THREE.Color {
  if (hasMap) return rawColor.clone();

  const key = matName.trim().toLowerCase();
  if (key in FBX_SEMANTIC_COLORS) {
    return new THREE.Color(FBX_SEMANTIC_COLORS[key]);
  }

  // Fallback for other untextured FBX materials: convert linear -> sRGB so colors aren't muddy/dark
  const lifted = rawColor.clone().convertLinearToSRGB();
  if (lifted.r + lifted.g + lifted.b < 0.06) {
    lifted.setHex(0x6ea84f);
  }
  return lifted;
}

function sanitizeSingleMaterial(mat: THREE.Material, isFbx: boolean): THREE.Material {
  const cloned = mat.clone();

  if (
    cloned instanceof THREE.MeshStandardMaterial ||
    cloned instanceof THREE.MeshPhysicalMaterial
  ) {
    if (cloned.map) {
      cloned.map.colorSpace = THREE.SRGBColorSpace;
      cloned.map.needsUpdate = true;
    }
    if (isFbx) {
      cloned.roughness = Math.max(cloned.roughness, 0.82);
      cloned.metalness = Math.min(cloned.metalness, 0.04);
      cloned.color.copy(resolveFbxColor(cloned.name, cloned.color, Boolean(cloned.map)));
      // Fix Blender FBX TransparencyFactor quirk where opaque meshes export opacity = 0
      if (cloned.opacity < 0.05) {
        cloned.opacity = 1;
        cloned.transparent = false;
      }
    } else {
      cloned.roughness = Math.max(cloned.roughness, 0.72);
      cloned.metalness = Math.min(cloned.metalness, 0.12);
    }
    if (cloned.opacity >= 0.99) {
      cloned.transparent = false;
    }
    cloned.needsUpdate = true;
    return cloned;
  }

  if (cloned instanceof THREE.MeshPhongMaterial || cloned instanceof THREE.MeshLambertMaterial) {
    const map = cloned.map ?? null;
    if (map) {
      map.colorSpace = THREE.SRGBColorSpace;
      map.needsUpdate = true;
    }
    const baseColor = cloned.color ? cloned.color.clone() : new THREE.Color(0xffffff);
    const color = isFbx ? resolveFbxColor(cloned.name, baseColor, Boolean(map)) : baseColor;
    // Blender FBX exports opaque materials with opacity = 0; restore full opacity
    const fixedOpacity = isFbx && cloned.opacity < 0.05 ? 1 : cloned.opacity;
    const isTransparent = !isFbx && cloned.transparent && fixedOpacity < 0.99;

    const std = new THREE.MeshStandardMaterial({
      name: cloned.name,
      color,
      map,
      roughness: 0.84,
      metalness: 0.02,
      vertexColors: cloned.vertexColors,
      transparent: isTransparent,
      opacity: fixedOpacity,
      side: THREE.DoubleSide,
    });
    cloned.dispose();
    return std;
  }

  return cloned;
}

function sanitizeHierarchy(root: THREE.Object3D, isFbx: boolean): boolean {
  let hasSkinned = false;

  root.traverse((obj) => {
    if (obj instanceof THREE.SkinnedMesh) {
      hasSkinned = true;
      obj.frustumCulled = false;
    }
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => sanitizeSingleMaterial(m, isFbx));
      } else if (obj.material) {
        obj.material = sanitizeSingleMaterial(obj.material, isFbx);
      }
    }
  });

  return hasSkinned;
}

export class AssetManager {
  private readonly gltfLoader = new GLTFLoader();
  private readonly fbxLoader = new FBXLoader();
  private readonly cache = new Map<string, Promise<CachedTemplate>>();

  private loadTemplate(url: string): Promise<CachedTemplate> {
    const existing = this.cache.get(url);
    if (existing) return existing;

    const isFbx = url.toLowerCase().endsWith('.fbx');

    const promise = new Promise<CachedTemplate>((resolve, reject) => {
      if (isFbx) {
        this.fbxLoader.load(
          url,
          (fbx) => {
            const hasSkinnedMesh = sanitizeHierarchy(fbx, true);
            resolve({
              scene: fbx,
              animations: fbx.animations ?? [],
              isFbx: true,
              hasSkinnedMesh,
            });
          },
          undefined,
          (err) => reject(new Error(`Failed to load FBX: ${url} (${String(err)})`))
        );
      } else {
        this.gltfLoader.load(
          url,
          (gltf) => {
            const hasSkinnedMesh = sanitizeHierarchy(gltf.scene, false);
            resolve({
              scene: gltf.scene,
              animations: gltf.animations ?? [],
              isFbx: false,
              hasSkinnedMesh,
            });
          },
          undefined,
          (err) => reject(new Error(`Failed to load GLB: ${url} (${String(err)})`))
        );
      }
    });

    this.cache.set(url, promise);
    return promise;
  }

  /**
   * Loads a `.glb` or `.fbx` model, clones it safely, and normalizes its size & grounding.
   */
  public async loadNormalized(
    url: string,
    targetSize: number,
    fitMode: FitMode = 'height',
    cloneMaterials = false,
    castShadow = true
  ): Promise<LoadedAsset> {
    const template = await this.loadTemplate(url);
    const cloned = template.hasSkinnedMesh
      ? SkeletonUtils.clone(template.scene)
      : template.scene.clone(true);

    if (cloneMaterials) {
      cloned.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (Array.isArray(obj.material)) {
            obj.material = obj.material.map((m) => m.clone());
          } else if (obj.material) {
            obj.material = obj.material.clone();
          }
        }
      });
    }

    // Re-ensure shadow flags after clone
    cloned.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh) {
        obj.frustumCulled = false;
      }
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = castShadow;
        obj.receiveShadow = true;
      }
    });

    const normalized = normalizeModel(cloned, targetSize, fitMode);
    return {
      scene: normalized,
      animations: template.animations,
    };
  }

  /**
   * Preloads a list of asset URLs with optional progress callback.
   */
  public async preload(
    urls: string[],
    onProgress?: (loaded: number, total: number) => void
  ): Promise<void> {
    const unique = Array.from(new Set(urls));
    let done = 0;
    const total = unique.length;

    await Promise.all(
      unique.map(async (url) => {
        try {
          await this.loadTemplate(url);
        } catch (err) {
          console.error(err);
        } finally {
          done++;
          onProgress?.(done, total);
        }
      })
    );
  }
}
