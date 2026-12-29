import { PrismaClient, RoleName } from '@prisma/client';
import { PermissionKey } from '@petshop/shared';

if (process.env.NODE_ENV === 'production') {
  console.error('FATAL: Development seed script cannot be executed in NODE_ENV=production.');
  process.exit(1);
}

const prisma = new PrismaClient();

const PERMISSIONS: Array<{ key: PermissionKey; description: string }> = [
  { key: PermissionKey.USER_MANAGE, description: 'Manage customer accounts and status' },
  { key: PermissionKey.PRODUCT_MANAGE, description: 'Create, update, and archive products' },
  { key: PermissionKey.CATEGORY_MANAGE, description: 'Create, update, and toggle categories' },
  { key: PermissionKey.BRAND_MANAGE, description: 'Create, update, and toggle brands' },
  { key: PermissionKey.ORDER_MANAGE, description: 'View and update customer orders and returns' },
  { key: PermissionKey.INVENTORY_MANAGE, description: 'Adjust stock and view inventory logs' },
  { key: PermissionKey.COUPON_MANAGE, description: 'Create and manage promotional coupons' },
  { key: PermissionKey.REVIEW_MANAGE, description: 'Moderate product reviews' },
  { key: PermissionKey.ANALYTICS_READ, description: 'View sales and inventory analytics' },
  { key: PermissionKey.ROLE_MANAGE, description: 'Assign roles and manage admin accounts' },
  { key: PermissionKey.AUDIT_LOG_READ, description: 'View system security and audit logs' },
  { key: PermissionKey.SELLER_MANAGE, description: 'Verify, reject, and suspend marketplace sellers' },
  { key: PermissionKey.PET_LISTING_MODERATE, description: 'Approve, reject, and suspend live pet listings' },
  { key: PermissionKey.WELFARE_REPORT_REVIEW, description: 'Investigate and resolve animal welfare reports' },
  { key: PermissionKey.PAYOUT_MANAGE, description: 'Manage seller commissions and payout releases' },
];

const ADMIN_PERMISSIONS: PermissionKey[] = [
  PermissionKey.USER_MANAGE,
  PermissionKey.PRODUCT_MANAGE,
  PermissionKey.CATEGORY_MANAGE,
  PermissionKey.BRAND_MANAGE,
  PermissionKey.ORDER_MANAGE,
  PermissionKey.INVENTORY_MANAGE,
  PermissionKey.COUPON_MANAGE,
  PermissionKey.REVIEW_MANAGE,
  PermissionKey.ANALYTICS_READ,
  PermissionKey.SELLER_MANAGE,
  PermissionKey.PET_LISTING_MODERATE,
  PermissionKey.WELFARE_REPORT_REVIEW,
  PermissionKey.PAYOUT_MANAGE,
];

const CATEGORIES = [
  { name: 'Dog Food', slug: 'dog-food', description: 'Nutritious dry, wet, and raw food for dogs', sortOrder: 1 },
  { name: 'Cat Food', slug: 'cat-food', description: 'Balanced nutrition for kittens and adult cats', sortOrder: 2 },
  { name: 'Dog Accessories', slug: 'dog-accessories', description: 'Collars, leashes, harnesses, and beds', sortOrder: 3 },
  { name: 'Cat Accessories', slug: 'cat-accessories', description: 'Scratchers, litter boxes, and cozy beds', sortOrder: 4 },
  { name: 'Bird Supplies', slug: 'bird-supplies', description: 'Seed mixes, cages, perches, and bird toys', sortOrder: 5 },
  { name: 'Fish Supplies', slug: 'fish-supplies', description: 'Aquariums, filters, water care, and fish food', sortOrder: 6 },
  { name: 'Small Animal Supplies', slug: 'small-animal-supplies', description: 'Hay, habitats, and bedding for small pets', sortOrder: 7 },
  { name: 'Grooming Products', slug: 'grooming-products', description: 'Shampoos, brushes, nail clippers, and wipes', sortOrder: 8 },
  { name: 'Pet Toys', slug: 'pet-toys', description: 'Interactive chew, fetch, and teaser toys', sortOrder: 9 },
  { name: 'Health and Hygiene Products', slug: 'health-and-hygiene-products', description: 'Supplements, dental care, and flea protection', sortOrder: 10 },
];

const BRANDS = [
  { name: 'Paws & Fields', slug: 'paws-and-fields', description: 'Wholesome natural pet nutrition' },
  { name: 'WhiskerCraft', slug: 'whiskercraft', description: 'Thoughtfully designed feline essentials' },
  { name: 'TrailHound', slug: 'trailhound', description: 'Durable outdoor gear for active dogs' },
  { name: 'AquaPure', slug: 'aquapure', description: 'Clean aquarium ecosystems and nutrition' },
  { name: 'FeatherNest', slug: 'feathernest', description: 'Avian habitats and enriched seed blends' },
  { name: 'MeadowHop', slug: 'meadowhop', description: 'Organic hay and small-pet habitats' },
  { name: 'CoatGlow', slug: 'coatglow', description: 'Botanical grooming and coat care' },
  { name: 'VetVital', slug: 'vetvital', description: 'Vet-formulated daily pet wellness' },
];

const PRODUCTS = [
  { name: 'Meadow Lamb & Rice Adult Dog Kibble', slug: 'meadow-lamb-rice-adult-dog-kibble', sku: 'PF-DF-001', categorySlug: 'dog-food', brandSlug: 'paws-and-fields', price: '44.99', discountPrice: '39.99', stock: 45, variantName: '5 kg Bag', isFeatured: true },
  { name: 'Wild Salmon & Sweet Potato Puppy Formula', slug: 'wild-salmon-sweet-potato-puppy-formula', sku: 'PF-DF-002', categorySlug: 'dog-food', brandSlug: 'paws-and-fields', price: '38.50', discountPrice: null, stock: 30, variantName: '3 kg Bag', isFeatured: true },
  { name: 'Grain-Free Turkey & Pumpkin Wet Dog Stew', slug: 'grain-free-turkey-pumpkin-wet-dog-stew', sku: 'PF-DF-003', categorySlug: 'dog-food', brandSlug: 'paws-and-fields', price: '26.00', discountPrice: '22.50', stock: 60, variantName: '6 x 350g Pack', isFeatured: false },
  { name: 'Ocean Whitefish Indoor Cat Kibble', slug: 'ocean-whitefish-indoor-cat-kibble', sku: 'WC-CF-001', categorySlug: 'cat-food', brandSlug: 'whiskercraft', price: '32.99', discountPrice: '28.99', stock: 50, variantName: '2.5 kg Bag', isFeatured: true },
  { name: 'Tender Chicken & Broth Kitten Pouches', slug: 'tender-chicken-broth-kitten-pouches', sku: 'WC-CF-002', categorySlug: 'cat-food', brandSlug: 'whiskercraft', price: '19.99', discountPrice: null, stock: 75, variantName: '12 x 85g Box', isFeatured: false },
  { name: 'Reflective Padded No-Pull Dog Harness', slug: 'reflective-padded-no-pull-dog-harness', sku: 'TH-DA-001', categorySlug: 'dog-accessories', brandSlug: 'trailhound', price: '34.95', discountPrice: '29.95', stock: 40, variantName: 'Medium', isFeatured: true },
  { name: 'All-Weather Braided Climbing Rope Leash', slug: 'all-weather-braided-climbing-rope-leash', sku: 'TH-DA-002', categorySlug: 'dog-accessories', brandSlug: 'trailhound', price: '21.99', discountPrice: null, stock: 55, variantName: '1.8 m', isFeatured: false },
  { name: 'Orthopedic Memory Foam Dog Lounger', slug: 'orthopedic-memory-foam-dog-lounger', sku: 'TH-DA-003', categorySlug: 'dog-accessories', brandSlug: 'trailhound', price: '79.00', discountPrice: '69.00', stock: 18, variantName: 'Large', isFeatured: true },
  { name: 'Sisal & Solid Oak Cat Scratching Post', slug: 'sisal-solid-oak-cat-scratching-post', sku: 'WC-CA-001', categorySlug: 'cat-accessories', brandSlug: 'whiskercraft', price: '49.99', discountPrice: null, stock: 25, variantName: '75 cm Tall', isFeatured: true },
  { name: 'Hooded Carbon-Filter Cat Litter Box', slug: 'hooded-carbon-filter-cat-litter-box', sku: 'WC-CA-002', categorySlug: 'cat-accessories', brandSlug: 'whiskercraft', price: '42.00', discountPrice: '36.50', stock: 22, variantName: 'Standard', isFeatured: false },
  { name: 'Tropical Finch & Parakeet Enriched Seed Mix', slug: 'tropical-finch-parakeet-enriched-seed-mix', sku: 'FN-BS-001', categorySlug: 'bird-supplies', brandSlug: 'feathernest', price: '16.50', discountPrice: null, stock: 65, variantName: '1.5 kg', isFeatured: false },
  { name: 'Natural Manzanita Wood Bird Perch Set', slug: 'natural-manzanita-wood-bird-perch-set', sku: 'FN-BS-002', categorySlug: 'bird-supplies', brandSlug: 'feathernest', price: '18.99', discountPrice: '15.99', stock: 35, variantName: '3-Piece Set', isFeatured: false },
  { name: 'QuietFlow Hang-On Aquarium Bio Filter', slug: 'quietflow-hang-on-aquarium-bio-filter', sku: 'AP-FS-001', categorySlug: 'fish-supplies', brandSlug: 'aquapure', price: '36.99', discountPrice: null, stock: 28, variantName: 'Up to 150L', isFeatured: true },
  { name: 'Slow-Sinking Spirulina Tropical Fish Flakes', slug: 'slow-sinking-spirulina-tropical-fish-flakes', sku: 'AP-FS-002', categorySlug: 'fish-supplies', brandSlug: 'aquapure', price: '12.49', discountPrice: '10.99', stock: 80, variantName: '100 g Jar', isFeatured: false },
  { name: 'First-Cut Organic Timothy Hay Bale', slug: 'first-cut-organic-timothy-hay-bale', sku: 'MH-SA-001', categorySlug: 'small-animal-supplies', brandSlug: 'meadowhop', price: '24.99', discountPrice: null, stock: 42, variantName: '2 kg Box', isFeatured: false },
  { name: 'Dust-Free Paper Bedding for Small Pets', slug: 'dust-free-paper-bedding-small-pets', sku: 'MH-SA-002', categorySlug: 'small-animal-supplies', brandSlug: 'meadowhop', price: '17.99', discountPrice: '14.99', stock: 48, variantName: '30 L Bag', isFeatured: false },
  { name: 'Oatmeal & Chamomile Soothing Pet Shampoo', slug: 'oatmeal-chamomile-soothing-pet-shampoo', sku: 'CG-GP-001', categorySlug: 'grooming-products', brandSlug: 'coatglow', price: '15.99', discountPrice: null, stock: 70, variantName: '500 ml', isFeatured: true },
  { name: 'Stainless Steel Deshedding Undercoat Brush', slug: 'stainless-steel-deshedding-undercoat-brush', sku: 'CG-GP-002', categorySlug: 'grooming-products', brandSlug: 'coatglow', price: '22.99', discountPrice: '18.99', stock: 38, variantName: 'Medium/Large', isFeatured: false },
  { name: 'Natural Rubber Treat-Dispensing Chew Ball', slug: 'natural-rubber-treat-dispensing-chew-ball', sku: 'TH-PT-001', categorySlug: 'pet-toys', brandSlug: 'trailhound', price: '14.50', discountPrice: null, stock: 90, variantName: '8 cm', isFeatured: true },
  { name: 'Daily Omega-3 & Joint Mobility Soft Chews', slug: 'daily-omega-3-joint-mobility-soft-chews', sku: 'VV-HH-001', categorySlug: 'health-and-hygiene-products', brandSlug: 'vetvital', price: '29.99', discountPrice: '25.99', stock: 54, variantName: '60 Chews', isFeatured: true },
];

async function main(): Promise<void> {
  // 1. Seed Roles
  const roles = new Map<RoleName, string>();
  for (const name of [RoleName.CUSTOMER, RoleName.SELLER, RoleName.ADMIN, RoleName.SUPER_ADMIN]) {
    const role = await prisma.role.upsert({
      where: { name },
      update: {},
      create: {
        name,
        description: `${name} role`,
      },
    });
    roles.set(name, role.id);
  }

  // 2. Seed Permissions & RolePermissions
  const permissions = new Map<string, string>();
  for (const perm of PERMISSIONS) {
    const record = await prisma.permission.upsert({
      where: { key: perm.key },
      update: { description: perm.description },
      create: perm,
    });
    permissions.set(perm.key, record.id);
  }

  const adminRoleId = roles.get(RoleName.ADMIN)!;
  const superAdminRoleId = roles.get(RoleName.SUPER_ADMIN)!;

  for (const key of ADMIN_PERMISSIONS) {
    const permissionId = permissions.get(key)!;
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: adminRoleId, permissionId } },
      update: {},
      create: { roleId: adminRoleId, permissionId },
    });
  }

  for (const perm of PERMISSIONS) {
    const permissionId = permissions.get(perm.key)!;
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: superAdminRoleId, permissionId } },
      update: {},
      create: { roleId: superAdminRoleId, permissionId },
    });
  }

  // 3. Seed Categories
  const categoryMap = new Map<string, string>();
  for (const cat of CATEGORIES) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, description: cat.description, sortOrder: cat.sortOrder },
      create: { ...cat, isActive: true },
    });
    categoryMap.set(cat.slug, record.id);
  }

  // 4. Seed Brands
  const brandMap = new Map<string, string>();
  for (const brand of BRANDS) {
    const record = await prisma.brand.upsert({
      where: { slug: brand.slug },
      update: { name: brand.name, description: brand.description },
      create: { ...brand, isActive: true },
    });
    brandMap.set(brand.slug, record.id);
  }

  // 5. Seed Products, Variants, Images & Inventory
  for (const item of PRODUCTS) {
    const categoryId = categoryMap.get(item.categorySlug)!;
    const brandId = brandMap.get(item.brandSlug)!;

    const product = await prisma.product.upsert({
      where: { sku: item.sku },
      update: {
        name: item.name,
        basePrice: item.price,
        discountPrice: item.discountPrice,
        isFeatured: item.isFeatured,
        isActive: true,
      },
      create: {
        name: item.name,
        slug: item.slug,
        sku: item.sku,
        description: `${item.name} — crafted for everyday pet comfort, nutrition, and wellbeing.`,
        categoryId,
        brandId,
        basePrice: item.price,
        discountPrice: item.discountPrice,
        isFeatured: item.isFeatured,
        isActive: true,
      },
    });

    const variantSku = `${item.sku}-V1`;
    const variant = await prisma.productVariant.upsert({
      where: { sku: variantSku },
      update: {
        name: item.variantName,
        price: item.price,
        discountPrice: item.discountPrice,
      },
      create: {
        productId: product.id,
        sku: variantSku,
        name: item.variantName,
        price: item.price,
        discountPrice: item.discountPrice,
        isActive: true,
      },
    });

    await prisma.inventory.upsert({
      where: { variantId: variant.id },
      update: {},
      create: {
        variantId: variant.id,
        quantity: item.stock,
        lowStockThreshold: 5,
      },
    });

    const existingImages = await prisma.productImage.count({
      where: { productId: product.id },
    });
    if (existingImages === 0) {
      await prisma.productImage.create({
        data: {
          productId: product.id,
          url: `/images/products/${item.slug}.jpg`,
          altText: item.name,
          isPrimary: true,
          sortOrder: 0,
        },
      });
    }
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (err) => {
    console.error('Seed failed:', err);
    await prisma.$disconnect();
    process.exit(1);
  });
