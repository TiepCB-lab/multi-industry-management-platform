import type { WorkspaceState, Resource, Order, Session, Product } from './model';

export function createSeed(): WorkspaceState {
  const now = new Date();
  const branches = [
    { id: 'central', name: 'Chi nhánh Nguyễn Huệ', address: '42 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh' },
    { id: 'garden', name: 'Chi nhánh Thảo Điền', address: '18 Thảo Điền, TP. Thủ Đức, TP. Hồ Chí Minh' },
    { id: 'west', name: 'Chi nhánh Phú Nhuận', address: '86 Phan Xích Long, Phú Nhuận, TP. Hồ Chí Minh' },
  ];
  const products: Product[] = [
    ['p1', 'Cà phê sữa đá', 'Cà phê', 35000, 'ly', '#eedfce', 'Coffee'],
    ['p2', 'Bạc xỉu', 'Cà phê', 39000, 'ly', '#f1e8dc', 'Coffee'],
    ['p3', 'Trà đào cam sả', 'Trà & trái cây', 45000, 'ly', '#ffe5cb', 'CupSoda'],
    ['p4', 'Trà vải lài', 'Trà & trái cây', 45000, 'ly', '#e4eeda', 'CupSoda'],
    ['p5', 'Matcha latte', 'Trà & trái cây', 49000, 'ly', '#d9e9c9', 'Coffee'],
    ['p6', 'Nước suối', 'Đồ uống khác', 15000, 'chai', '#dcecf4', 'GlassWater'],
    ['p7', 'Nước ngọt', 'Đồ uống khác', 20000, 'lon', '#f4dcd9', 'CupSoda'],
    ['p8', 'Khoai tây chiên', 'Đồ ăn nhẹ', 45000, 'phần', '#fff0c8', 'Utensils'],
    ['p9', 'Bánh mì gà nướng', 'Đồ ăn nhẹ', 55000, 'phần', '#f1dfc9', 'Sandwich'],
    ['p10', 'Bánh tiramisu', 'Bánh ngọt', 59000, 'miếng', '#ead8ce', 'CakeSlice'],
    ['p11', 'Croissant bơ', 'Bánh ngọt', 39000, 'chiếc', '#f6e6ce', 'Croissant'],
    ['p12', 'Sinh tố xoài', 'Trà & trái cây', 55000, 'ly', '#ffedb8', 'CupSoda'],
  ].map(([id, name, category, price, unit, color, icon]) => ({ id: String(id), name: String(name), category: String(category), price: Number(price), unit: String(unit), color: String(color), icon: String(icon), active: true }));
  const resources: Resource[] = branches.flatMap((branch) => Array.from({ length: 18 }, (_, i) => ({ id: `${branch.id}-r${i + 1}`, branchId: branch.id, name: i < 10 ? `Bàn ${String(i + 1).padStart(2, '0')}` : i < 16 ? `Bida ${String(i - 9).padStart(2, '0')}` : `Phòng ${i === 16 ? 'Ruby' : 'Sapphire'}`, type: i < 10 ? 'TABLE' as const : i < 16 ? 'BILLIARDS' as const : 'KARAOKE' as const, zone: i < 10 ? 'Tầng trệt' : i < 16 ? 'Tầng 1' : 'Tầng 2', capacity: i < 10 ? 4 : i < 16 ? 4 : 10, hourlyRate: i < 10 ? 0 : i < 16 ? 60000 : 180000, status: i === 8 ? 'RESERVED' as const : i === 14 ? 'MAINTENANCE' as const : 'AVAILABLE' as const })));
  const orders: Order[] = [];
  const sessions: Session[] = [];
  branches.forEach((branch, bi) => {
    for (let day = 29; day >= 0; day--) {
      const count = 12 + ((day * 7 + bi * 3) % 12);
      for (let j = 0; j < count; j++) {
        const date = new Date(now); date.setDate(now.getDate() - day); date.setHours(8 + j % 13, (j * 13) % 60, 0, 0);
        // Keep today's history before the currently active sessions, even on an early-morning demo.
        if (day === 0 && +date > +now - 180 * 60000) date.setTime(+now - (180 + j * 3) * 60000);
        const resource = resources.filter((r) => r.branchId === branch.id)[j % 18];
        const id = `history-${bi}-${day}-${j}`;
        const p1 = products[(day + j + bi) % products.length]; const p2 = products[(j + 5) % products.length];
        const order: Order = { id, code: `DH-${bi + 1}${String(day).padStart(2, '0')}${String(j).padStart(2, '0')}`, branchId: branch.id, resourceId: resource.id, customer: 'Khách lẻ', createdAt: new Date(+date - 75 * 60000).toISOString(), paidAt: date.toISOString(), status: 'COMPLETED', items: [{ productId: p1.id, name: p1.name, price: p1.price, quantity: 1 + j % 3 }, { productId: p2.id, name: p2.name, price: p2.price, quantity: 2 }], timeCharge: resource.hourlyRate ? Math.round(resource.hourlyRate * 1.25) : 0, taxRate: 0, paymentMethod: (['CASH', 'TRANSFER', 'CARD'] as const)[j % 3] };
        orders.push(order);
        if (resource.type !== 'TABLE') sessions.push({ id: `s-${id}`, branchId: branch.id, resourceId: resource.id, orderId: id, startedAt: new Date(+date - 75 * 60000).toISOString(), endedAt: date.toISOString(), status: 'COMPLETED', hourlyRate: resource.hourlyRate, blockMinutes: 15, minimumMinutes: 30 });
      }
    }
    [0, 2, 5, 10, 11, 16].forEach((index, j) => {
      const resource = resources.filter((r) => r.branchId === branch.id)[index]; resource.status = 'OCCUPIED';
      const startedAt = new Date(+now - (25 + j * 17) * 60000).toISOString();
      const product = products[j % products.length];
      const order: Order = { id: `live-${bi}-${j}`, code: `DH-${1201 + bi * 10 + j}`, branchId: branch.id, resourceId: resource.id, customer: ['Anh Minh', 'Khách lẻ', 'Chị Linh', 'Anh Hoàng', 'Khách lẻ', 'Nhóm bạn An'][j], createdAt: startedAt, status: j === 2 ? 'PENDING_PAYMENT' : 'OPEN', items: [{ productId: product.id, name: product.name, price: product.price, quantity: j % 3 + 2 }], timeCharge: 0, taxRate: 0 };
      orders.push(order);
      if (resource.type !== 'TABLE') sessions.push({ id: `session-${bi}-${j}`, branchId: branch.id, resourceId: resource.id, orderId: order.id, startedAt, status: 'ACTIVE', hourlyRate: resource.hourlyRate, blockMinutes: 15, minimumMinutes: 30 });
    });
  });
  return { version: 1, branches, products, resources, orders, sessions,
    members: [
      { id: 'm1', name: 'Nguyễn Minh Anh', email: 'minhanh@example.com', role: 'OWNER', branchIds: branches.map((b) => b.id), active: true },
      { id: 'm2', name: 'Trần Hoàng Nam', email: 'hoangnam@example.com', role: 'MANAGER', branchIds: ['central'], active: true },
      { id: 'm3', name: 'Lê Thảo Linh', email: 'thaolinh@example.com', role: 'CASHIER', branchIds: ['central'], active: true },
      { id: 'm4', name: 'Phạm Tuấn Kiệt', email: 'tuankiet@example.com', role: 'STAFF', branchIds: ['central', 'garden'], active: true },
      { id: 'm5', name: 'Đỗ Ngọc Mai', email: 'ngocmai@example.com', role: 'MANAGER', branchIds: ['west'], active: false },
    ], settings: { businessName: 'Mộc & Co.', phone: '028 3822 6868', address: branches[0].address, industry: 'MIXED', hourlyRate: 60000, blockMinutes: 15, minimumMinutes: 30, taxRate: 0 },
    activities: [{ id: 'welcome', branchId: 'central', text: 'Không gian làm việc mẫu đã sẵn sàng', at: now.toISOString() }] };
}
