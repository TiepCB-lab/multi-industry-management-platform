import type { FloorPlan, FloorPlanItem, FloorItemKind, Resource } from '../store/model';

export const FLOOR_GRID = 20;
export const FLOOR_WIDTH = 1000;
export const FLOOR_HEIGHT = 640;

export const floorKindLabels: Record<FloorItemKind, string> = {
  RESOURCE: 'Bàn / phòng', WALL: 'Tường / vách', ENTRANCE: 'Cửa ra vào', COUNTER: 'Quầy phục vụ',
  STAIRS: 'Cầu thang', RESTROOM: 'Nhà vệ sinh', LABEL: 'Nhãn khu vực',
};

const RESOURCE_DIMENSIONS: Record<Resource['type'], { width: number; height: number; shape: 'RECT' | 'ROUND' }> = {
  KARAOKE: { width: 260, height: 170, shape: 'RECT' },
  BILLIARDS: { width: 180, height: 110, shape: 'RECT' },
  TABLE: { width: 110, height: 110, shape: 'ROUND' },
};

const FIXTURE_SIZES: Record<Exclude<FloorItemKind, 'RESOURCE'>, { width: number; height: number }> = {
  WALL: { width: 200, height: 12 },
  COUNTER: { width: 180, height: 64 },
  LABEL: { width: 180, height: 40 },
  ENTRANCE: { width: 110, height: 64 },
  STAIRS: { width: 110, height: 64 },
  RESTROOM: { width: 110, height: 64 },
};

const SUGGESTED_GRID: Record<Resource['type'], { columns: number; startX: number; stepX: number; startY: number }> = {
  TABLE: { columns: 5, startX: 100, stepX: 180, startY: 180 },
  BILLIARDS: { columns: 3, startX: 100, stepX: 280, startY: 180 },
  KARAOKE: { columns: 2, startX: 140, stepX: 400, startY: 220 },
};

export function resourceDimensions(resource: Resource) {
  return RESOURCE_DIMENSIONS[resource.type];
}

export function overlaps(a: Pick<FloorPlanItem, 'x' | 'y' | 'width' | 'height'>, b: Pick<FloorPlanItem, 'x' | 'y' | 'width' | 'height'>) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function collisionIds(items: FloorPlanItem[]) {
  const ids = new Set<string>();
  const resources = items.filter((item) => item.kind === 'RESOURCE');
  for (let i = 0; i < resources.length; i++) {
    for (let j = i + 1; j < resources.length; j++) {
      if (overlaps(resources[i], resources[j])) {
        ids.add(resources[i].id);
        ids.add(resources[j].id);
      }
    }
  }
  return ids;
}

export function moveOnFloor(item: FloorPlanItem, x: number, y: number, plan: Pick<FloorPlan, 'width' | 'height'>, grid = FLOOR_GRID) {
  return { ...item, x: Math.max(0, Math.min(plan.width - item.width, Math.round(x / grid) * grid)), y: Math.max(0, Math.min(plan.height - item.height, Math.round(y / grid) * grid)) };
}

function fitsWithoutOverlap(
  box: { x: number; y: number; width: number; height: number },
  obstacles: FloorPlanItem[],
  plan: Pick<FloorPlan, 'width' | 'height'>,
) {
  return box.x + box.width <= plan.width
    && box.y + box.height <= plan.height
    && obstacles.every((item) => !overlaps(box, item));
}

function scanFreePosition(
  obstacles: FloorPlanItem[],
  dimensions: { width: number; height: number },
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
) {
  for (let y = bounds.minY; y <= bounds.maxY; y += FLOOR_GRID) {
    for (let x = bounds.minX; x <= bounds.maxX; x += FLOOR_GRID) {
      if (obstacles.every((item) => !overlaps({ x, y, width: dimensions.width, height: dimensions.height }, item))) {
        return { x, y };
      }
    }
  }
  return undefined;
}

export function findFreePosition(items: FloorPlanItem[], dimensions: { width: number; height: number }, plan: Pick<FloorPlan, 'width' | 'height'>) {
  const obstacles = items.filter((item) => item.kind !== 'LABEL');
  const preferred = scanFreePosition(obstacles, dimensions, {
    minX: 80,
    maxX: plan.width - dimensions.width - 20,
    minY: 120,
    maxY: plan.height - dimensions.height - 20,
  });
  if (preferred) return preferred;
  // A small room can still use the space outside the preferred inset.
  return scanFreePosition(obstacles, dimensions, {
    minX: 0,
    maxX: plan.width - dimensions.width,
    minY: 0,
    maxY: plan.height - dimensions.height,
  });
}

export function fixtureItem(kind: Exclude<FloorItemKind, 'RESOURCE'>): FloorPlanItem {
  const size = FIXTURE_SIZES[kind];
  return { id: crypto.randomUUID(), kind, label: floorKindLabels[kind], x: 80, y: 80, ...size, rotation: 0, shape: 'RECT' };
}

function resolveSuggestedPosition(resource: Resource, index: number, plan: FloorPlan) {
  const dimensions = resourceDimensions(resource);
  const grid = SUGGESTED_GRID[resource.type];
  const preferred = {
    x: grid.startX + (index % grid.columns) * grid.stepX,
    y: grid.startY + Math.floor(index / grid.columns) * 180,
  };
  const obstacles = plan.items.filter((item) => item.kind !== 'LABEL');
  // Suggestions are just a starting point; never stack resources when the room is full.
  const position = fitsWithoutOverlap({ ...preferred, ...dimensions }, obstacles, plan)
    ? preferred
    : findFreePosition(plan.items, dimensions, plan);
  return position ? { ...position, ...dimensions } : undefined;
}

export function suggestedFloorPlan(branchId: string, zone: string, resources: Resource[]): FloorPlan {
  const plan: FloorPlan = { id: `${branchId}:${zone}`, branchId, zone, width: FLOOR_WIDTH, height: FLOOR_HEIGHT, updatedAt: '', items: [] };
  const fixed = (kind: Exclude<FloorItemKind, 'RESOURCE'>, label: string, x: number, y: number, width: number, height: number): FloorPlanItem => ({ id: `fixture-${kind}-${x}-${y}-${width}-${height}`, kind, label, x, y, width, height, rotation: 0, shape: 'RECT' });
  plan.items.push(
    fixed('WALL', 'Vách phía sau', 40, 40, 920, 12),
    fixed('WALL', 'Vách bên trái', 40, 40, 12, 440),
    fixed('WALL', 'Vách bên phải', 948, 40, 12, 540),
    fixed('WALL', 'Vách phía trước', 180, 580, 780, 12),
    fixed('ENTRANCE', 'Lối vào', 50, 520, 110, 60),
    fixed('COUNTER', 'Quầy phục vụ', 740, 70, 180, 64),
    fixed('STAIRS', 'Cầu thang', 800, 500, 120, 60),
    fixed('LABEL', 'Lối đi chính', 400, 510, 180, 40),
  );
  const scopedResources = resources.filter((item) => item.branchId === branchId && item.zone === zone);
  for (const [index, resource] of scopedResources.entries()) {
    const placement = resolveSuggestedPosition(resource, index, plan);
    if (placement) {
      plan.items.push({ id: `placement-${resource.id}`, kind: 'RESOURCE', resourceId: resource.id, label: resource.name, ...placement, rotation: 0 });
    }
  }
  return plan;
}

function isOutOfBounds(item: FloorPlanItem, plan: FloorPlan): boolean {
  if (![item.x, item.y, item.width, item.height].every(Number.isFinite)) return true;
  if (item.x < 0 || item.y < 0 || item.width < 10 || item.height < 10) return true;
  return item.x + item.width > plan.width || item.y + item.height > plan.height;
}

function validateResourceItem(item: FloorPlanItem, plan: FloorPlan, resources: Resource[], resourceIds: Set<string>): string | undefined {
  const belongsToZone = Boolean(item.resourceId) && resources.some(
    (r) => r.id === item.resourceId && r.branchId === plan.branchId && r.zone === plan.zone,
  );
  if (!belongsToZone || !item.resourceId) return 'Bàn/phòng không thuộc chi nhánh và khu vực này.';
  if (resourceIds.has(item.resourceId)) return 'Một bàn/phòng chỉ được xuất hiện một lần trên sơ đồ.';
  if (item.width < 80 || item.height < 70) return 'Ô bàn/phòng quá nhỏ để nhận diện. Cần rộng ít nhất 80 và cao ít nhất 70.';
  resourceIds.add(item.resourceId);
  return undefined;
}

function validateFloorItem(
  item: FloorPlanItem,
  plan: FloorPlan,
  resources: Resource[],
  ids: Set<string>,
  resourceIds: Set<string>,
): string | undefined {
  if (!item.id || ids.has(item.id)) return 'Sơ đồ có mã đối tượng bị trùng.';
  ids.add(item.id);
  const validKindAndShape = item.kind in floorKindLabels && [0, 90, 180, 270].includes(item.rotation) && ['RECT', 'ROUND'].includes(item.shape);
  if (!validKindAndShape) return 'Đối tượng trên sơ đồ không hợp lệ.';
  if (isOutOfBounds(item, plan)) return 'Có đối tượng nằm ngoài mặt bằng hoặc sai kích thước.';
  if (!item.label.trim() || item.label.length > 60) return 'Nhãn đối tượng cần từ 1 đến 60 ký tự.';
  if (item.shape === 'ROUND' && item.width !== item.height) return 'Bàn tròn cần chiều rộng bằng chiều cao.';
  if (item.kind === 'RESOURCE') return validateResourceItem(item, plan, resources, resourceIds);
  return undefined;
}

export function validateFloorPlan(plan: FloorPlan, resources: Resource[]): string | undefined {
  if (!plan.zone.trim() || plan.zone.length > 100) return 'Tên khu vực không hợp lệ.';
  if (![plan.width, plan.height].every((value) => Number.isInteger(value) && value >= 200 && value <= 3000)) return 'Kích thước mặt bằng không hợp lệ.';
  if (plan.items.length > 150) return 'Mỗi sơ đồ hỗ trợ tối đa 150 đối tượng.';
  const ids = new Set<string>();
  const resourceIds = new Set<string>();
  for (const item of plan.items) {
    const error = validateFloorItem(item, plan, resources, ids, resourceIds);
    if (error) return error;
  }
  if (collisionIds(plan.items).size) return 'Có bàn/phòng đang chồng lên nhau. Hãy di chuyển các ô có viền đỏ trước khi lưu.';
  return undefined;
}
