import { count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  brands,
  categories,
  distributorListings,
  distributors,
  products,
  promotions,
  users,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensurePilotCatalogSeeded(): Promise<void> {
  if (seedPromise) {
    return seedPromise;
  }

  seedPromise = (async () => {
    try {
      const [{ value: catCount }] = await db.select({ value: count() }).from(categories);
      if (catCount > 0) {
        return;
      }

      const categoryData = [
        { name: 'Biscuits & Snacks', slug: 'biscuits-snacks', description: 'Glucose biscuits, cookies, namkeen and savoury packs', displayOrder: 1 },
        { name: 'Beverages', slug: 'beverages', description: 'Fruit juices, packaged drinking water, tea, and cold drinks', displayOrder: 2 },
        { name: 'Grocery & Staples', slug: 'grocery-staples', description: 'Rice, pulses, edible oils, flours and whole spices', displayOrder: 3 },
        { name: 'Dairy & Packaged Food', slug: 'dairy-packaged-food', description: 'UHT milk, ghee, instant noodles and breakfast staples', displayOrder: 4 },
        { name: 'Personal Care', slug: 'personal-care', description: 'Soaps, shampoos, oral care and skin essentials', displayOrder: 5 },
        { name: 'Home Care', slug: 'home-care', description: 'Laundry detergents, fabric care and dishwashing', displayOrder: 6 },
        { name: 'Cleaning Products', slug: 'cleaning-products', description: 'Floor cleaners, disinfectants and surface care', displayOrder: 7 },
        { name: 'Confectionery', slug: 'confectionery', description: 'Candies, chocolates and impulse counter packs', displayOrder: 8 },
      ];

      const insertedCategories = await db
        .insert(categories)
        .values(categoryData)
        .onConflictDoNothing()
        .returning();

      const catMap = new Map(insertedCategories.map((c) => [c.slug, c.id]));

      const brandData = [
        { name: 'Parle', slug: 'parle', country: 'India', categoryId: catMap.get('biscuits-snacks') ?? null },
        { name: 'Britannia', slug: 'britannia', country: 'India', categoryId: catMap.get('biscuits-snacks') ?? null },
        { name: "Haldiram's", slug: 'haldirams', country: 'India', categoryId: catMap.get('biscuits-snacks') ?? null },
        { name: 'Tata Consumer', slug: 'tata-consumer', country: 'India', categoryId: catMap.get('beverages') ?? null },
        { name: 'Dabur', slug: 'dabur', country: 'India', categoryId: catMap.get('personal-care') ?? null },
        { name: 'Koshali Staples', slug: 'koshali-staples', country: 'India', categoryId: catMap.get('grocery-staples') ?? null },
        { name: 'Natural Care Co.', slug: 'natural-care', country: 'India', categoryId: catMap.get('home-care') ?? null },
        { name: 'REfresh Beverages', slug: 'refresh-beverages', country: 'India', categoryId: catMap.get('beverages') ?? null },
      ];

      const insertedBrands = await db
        .insert(brands)
        .values(brandData)
        .onConflictDoNothing()
        .returning();

      const brandMap = new Map(insertedBrands.map((b) => [b.slug, b.id]));

      const demoUsers = await db
        .insert(users)
        .values([
          { uid: 'demo-dist-sri-balaji', email: 'dispatch@sribalajifmcg.demo', fullName: 'Ramesh Agarwal', phone: '+91 98450 11223', role: 'distributor', status: 'active' },
          { uid: 'demo-dist-metro-trade', email: 'orders@metrotradehub.demo', fullName: 'Vikram Shetty', phone: '+91 98450 44556', role: 'distributor', status: 'active' },
          { uid: 'demo-dist-deccan-supply', email: 'sales@deccansupply.demo', fullName: 'Ananya Deshmukh', phone: '+91 98450 77889', role: 'distributor', status: 'active' },
          { uid: 'demo-dist-kaveri-wholesale', email: 'care@kaveriwholesale.demo', fullName: 'Suresh Gowda', phone: '+91 98450 99001', role: 'distributor', status: 'active' },
        ])
        .onConflictDoNothing()
        .returning();

      if (demoUsers.length === 0) return;

      const insertedDistributors = await db
        .insert(distributors)
        .values([
          {
            userId: demoUsers[0].id,
            businessName: 'Sri Balaji FMCG Agencies (Demo)',
            contactName: 'Ramesh Agarwal',
            gstin: '29AABCS1429B1Z5',
            fssaiLicense: '11223344000192',
            verificationStatus: 'verified',
            city: 'Bengaluru',
            deliveryZones: 'South Zone, Jayanagar, JP Nagar, BTM',
            deliverySchedule: 'Mon–Sat · Next Business Day',
            commissionRate: 2.5,
            minOrderValuePaise: 50000,
            upiId: 'sribalaji.fmcg@upi',
            phone: '+91 98450 11223',
            isDemo: true,
          },
          {
            userId: demoUsers[1].id,
            businessName: 'Metro Trade Wholesale Hub (Demo)',
            contactName: 'Vikram Shetty',
            gstin: '29AABCM8821K1Z2',
            fssaiLicense: '11223344000481',
            verificationStatus: 'verified',
            city: 'Bengaluru',
            deliveryZones: 'Central Zone, Indiranagar, Koramangala, MG Road',
            deliverySchedule: 'Same-Day Dispatch before 1 PM',
            commissionRate: 2.0,
            minOrderValuePaise: 100000,
            upiId: 'metrotrade@upi',
            phone: '+91 98450 44556',
            isDemo: true,
          },
          {
            userId: demoUsers[2].id,
            businessName: 'Deccan Supply Partners (Demo)',
            contactName: 'Ananya Deshmukh',
            gstin: '29AABCD4410R1Z9',
            fssaiLicense: '11223344000670',
            verificationStatus: 'verified',
            city: 'Bengaluru',
            deliveryZones: 'North Zone, Malleshwaram, Hebbal, Yelahanka',
            deliverySchedule: 'Tue, Thu, Sat · 24–48h Delivery',
            commissionRate: 3.0,
            minOrderValuePaise: 30000,
            upiId: 'deccansupply@upi',
            phone: '+91 98450 77889',
            isDemo: true,
          },
          {
            userId: demoUsers[3].id,
            businessName: 'Kaveri Bulk Cash & Carry (Demo)',
            contactName: 'Suresh Gowda',
            gstin: '29AABCK7731M1Z1',
            fssaiLicense: '11223344000912',
            verificationStatus: 'verified',
            city: 'Bengaluru',
            deliveryZones: 'All Bengaluru Zones',
            deliverySchedule: '2–3 Business Days',
            commissionRate: 2.25,
            minOrderValuePaise: 75000,
            upiId: 'kaveribulk@upi',
            phone: '+91 98450 99001',
            isDemo: true,
          },
        ])
        .returning();

      const d0 = insertedDistributors[0].id;
      const d1 = insertedDistributors[1].id;
      const d2 = insertedDistributors[2].id;
      const d3 = insertedDistributors[3].id;

      const IMG_BISCUITS = '/src/assets/images/product_biscuits_snacks_1795641211220.jpg';
      const IMG_BEVERAGES = '/src/assets/images/product_beverages_pack_1795641210875.jpg';
      const IMG_STAPLES = '/src/assets/images/product_grocery_staples_1795641211179.jpg';
      const IMG_HOMECARE = '/src/assets/images/product_personal_homecare_1795641211411.jpg';

      const productSeed = [
        {
          brandId: brandMap.get('parle')!,
          categoryId: catMap.get('biscuits-snacks')!,
          name: 'Parle-G Original Gluco Biscuits',
          sku: 'PRL-PG-100G',
          barcode: '8901719110012',
          packagingSize: '100 g',
          unit: 'pack',
          mrpPaise: 1000,
          imageUrl: IMG_BISCUITS,
          description: 'Classic wheat and milk glucose biscuit retail pack for high-velocity kirana counter turnover.',
          isDemo: true,
        },
        {
          brandId: brandMap.get('britannia')!,
          categoryId: catMap.get('biscuits-snacks')!,
          name: 'Britannia Tiger Krunch Glucose Biscuits',
          sku: 'BRT-TG-100G',
          barcode: '8901063142015',
          packagingSize: '100 g',
          unit: 'pack',
          mrpPaise: 1000,
          imageUrl: IMG_BISCUITS,
          description: 'Iron-fortified glucose biscuits in standard 100 g retail shelf pack.',
          isDemo: true,
        },
        {
          brandId: brandMap.get('haldirams')!,
          categoryId: catMap.get('biscuits-snacks')!,
          name: "Haldiram's All In One Mixture",
          sku: 'HLD-AIO-200G',
          barcode: '8904063201124',
          packagingSize: '200 g',
          unit: 'pouch',
          mrpPaise: 5500,
          imageUrl: IMG_BISCUITS,
          description: 'Popular savoury namkeen mixture pouch with nitrogen-flushed freshness seal.',
          isDemo: true,
        },
        {
          brandId: brandMap.get('parle')!,
          categoryId: catMap.get('biscuits-snacks')!,
          name: 'Parle Hide & Seek Chocolate Chip',
          sku: 'PRL-HS-120G',
          barcode: '8901719125412',
          packagingSize: '120 g',
          unit: 'pack',
          mrpPaise: 3000,
          imageUrl: IMG_BISCUITS,
          description: 'Moulded chocolate chip cookies, high-margin modern trade & kirana pack.',
          isDemo: true,
        },
        {
          brandId: brandMap.get('refresh-beverages')!,
          categoryId: catMap.get('beverages')!,
          name: 'Mango Sun 100% Fruit Juice Cartons (24-Pack)',
          sku: 'REF-MNG-24X200',
          barcode: '8906012004511',
          packagingSize: '24 x 200 ml',
          unit: 'case',
          mrpPaise: 48000,
          imageUrl: IMG_BEVERAGES,
          description: 'Wholesale display tray of 24 ready-to-drink mango fruit juice tetrapacks.',
          isDemo: true,
        },
        {
          brandId: brandMap.get('refresh-beverages')!,
          categoryId: catMap.get('beverages')!,
          name: 'Classic Cola Sparkling Cans (24-Pack)',
          sku: 'REF-COL-24X330',
          barcode: '8906012004528',
          packagingSize: '24 x 330 ml',
          unit: 'case',
          mrpPaise: 96000,
          imageUrl: IMG_BEVERAGES,
          description: 'Chilled-ready carbonated cola aluminium cans packed 24 per wholesale tray.',
          isDemo: true,
        },
        {
          brandId: brandMap.get('refresh-beverages')!,
          categoryId: catMap.get('beverages')!,
          name: 'Pure Spring Natural Mineral Water (12-Pack)',
          sku: 'REF-WTR-12X500',
          barcode: '8906012004597',
          packagingSize: '12 x 500 ml',
          unit: 'case',
          mrpPaise: 24000,
          imageUrl: IMG_BEVERAGES,
          description: 'BIS-certified packaged mineral water bottles in shrink-wrapped 12-bottle case.',
          isDemo: true,
        },
        {
          brandId: brandMap.get('tata-consumer')!,
          categoryId: catMap.get('beverages')!,
          name: 'Tata Tea Gold Assam Blend',
          sku: 'TAT-TG-250G',
          barcode: '8901052010218',
          packagingSize: '250 g',
          unit: 'pack',
          mrpPaise: 15500,
          imageUrl: IMG_STAPLES,
          description: 'Rich Assam CTC leaves blended with 15% gently rolled long leaves.',
          isDemo: true,
        },
        {
          brandId: brandMap.get('koshali-staples')!,
          categoryId: catMap.get('grocery-staples')!,
          name: 'Koshali Aged Basmati Rice',
          sku: 'KSH-BSM-5KG',
          barcode: '8908001923011',
          packagingSize: '5 kg',
          unit: 'bag',
          mrpPaise: 62500,
          imageUrl: IMG_STAPLES,
          description: 'Extra-long grain aged Himalayan basmati rice in reinforced retail jute-lined bag.',
          isDemo: true,
        },
        {
          brandId: brandMap.get('koshali-staples')!,
          categoryId: catMap.get('grocery-staples')!,
          name: 'Sunflower Gold Cold-Pressed Cooking Oil',
          sku: 'KSH-OIL-1L',
          barcode: '8908001923080',
          packagingSize: '1 L',
          unit: 'bottle',
          mrpPaise: 19500,
          imageUrl: IMG_STAPLES,
          description: 'Pure refined sunflower cooking oil fortified with Vitamins A & D.',
          isDemo: true,
        },
        {
          brandId: brandMap.get('natural-care')!,
          categoryId: catMap.get('personal-care')!,
          name: 'Botanical Bathing Bars (4-Pack Value)',
          sku: 'NTC-SOP-4X100',
          barcode: '8909004122019',
          packagingSize: '4 x 100 g',
          unit: 'multipack',
          mrpPaise: 18000,
          imageUrl: IMG_HOMECARE,
          description: 'Triple-milled botanical soap bars bundled in plastic-free retail multipacks.',
          isDemo: true,
        },
        {
          brandId: brandMap.get('natural-care')!,
          categoryId: catMap.get('home-care')!,
          name: 'Daily Clean Liquid Laundry & Surface Care',
          sku: 'NTC-CLN-1L',
          barcode: '8909004122095',
          packagingSize: '1 L',
          unit: 'bottle',
          mrpPaise: 26000,
          imageUrl: IMG_HOMECARE,
          description: 'Concentrated citrus & bergamot household cleaner for high-margin home care shelves.',
          isDemo: true,
        },
      ];

      const insertedProducts = await db.insert(products).values(productSeed).returning();
      const prodBySku = new Map(insertedProducts.map((p) => [p.sku, p.id]));

      // Multi-distributor listings for genuine price/MOQ/delivery comparison
      const listingsSeed = [
        // Parle-G: 3 suppliers (matches prompt example closely!)
        { productId: prodBySku.get('PRL-PG-100G')!, distributorId: d0, wholesalePricePaise: 850, moq: 20, stockQty: 840, availabilityStatus: 'available', deliveryEstimateDays: 1, deliveryChargePaise: 0, gstPercent: 5 },
        { productId: prodBySku.get('PRL-PG-100G')!, distributorId: d1, wholesalePricePaise: 840, moq: 50, stockQty: 1400, availabilityStatus: 'available', deliveryEstimateDays: 1, deliveryChargePaise: 5000, gstPercent: 5 },
        { productId: prodBySku.get('PRL-PG-100G')!, distributorId: d2, wholesalePricePaise: 865, moq: 10, stockQty: 320, availabilityStatus: 'available', deliveryEstimateDays: 2, deliveryChargePaise: 0, gstPercent: 5 },

        // Britannia Tiger: 2 suppliers
        { productId: prodBySku.get('BRT-TG-100G')!, distributorId: d0, wholesalePricePaise: 860, moq: 24, stockQty: 500, availabilityStatus: 'available', deliveryEstimateDays: 1, deliveryChargePaise: 0, gstPercent: 5 },
        { productId: prodBySku.get('BRT-TG-100G')!, distributorId: d3, wholesalePricePaise: 835, moq: 60, stockQty: 960, availabilityStatus: 'available', deliveryEstimateDays: 3, deliveryChargePaise: 4000, gstPercent: 5 },

        // Haldiram's All In One: 3 suppliers
        { productId: prodBySku.get('HLD-AIO-200G')!, distributorId: d0, wholesalePricePaise: 4450, moq: 12, stockQty: 260, availabilityStatus: 'available', deliveryEstimateDays: 1, deliveryChargePaise: 0, gstPercent: 12 },
        { productId: prodBySku.get('HLD-AIO-200G')!, distributorId: d1, wholesalePricePaise: 4320, moq: 24, stockQty: 480, availabilityStatus: 'available', deliveryEstimateDays: 1, deliveryChargePaise: 5000, gstPercent: 12 },
        { productId: prodBySku.get('HLD-AIO-200G')!, distributorId: d2, wholesalePricePaise: 4580, moq: 6, stockQty: 45, availabilityStatus: 'low_stock', deliveryEstimateDays: 2, deliveryChargePaise: 0, gstPercent: 12 },

        // Hide & Seek: 2 suppliers
        { productId: prodBySku.get('PRL-HS-120G')!, distributorId: d1, wholesalePricePaise: 2480, moq: 15, stockQty: 380, availabilityStatus: 'available', deliveryEstimateDays: 1, deliveryChargePaise: 0, gstPercent: 18 },
        { productId: prodBySku.get('PRL-HS-120G')!, distributorId: d3, wholesalePricePaise: 2420, moq: 30, stockQty: 620, availabilityStatus: 'available', deliveryEstimateDays: 2, deliveryChargePaise: 0, gstPercent: 18 },

        // Mango Sun 24-pack: 3 suppliers
        { productId: prodBySku.get('REF-MNG-24X200')!, distributorId: d1, wholesalePricePaise: 39200, moq: 2, stockQty: 140, availabilityStatus: 'available', deliveryEstimateDays: 1, deliveryChargePaise: 0, gstPercent: 12 },
        { productId: prodBySku.get('REF-MNG-24X200')!, distributorId: d0, wholesalePricePaise: 40500, moq: 1, stockQty: 95, availabilityStatus: 'available', deliveryEstimateDays: 1, deliveryChargePaise: 0, gstPercent: 12 },
        { productId: prodBySku.get('REF-MNG-24X200')!, distributorId: d3, wholesalePricePaise: 38500, moq: 5, stockQty: 210, availabilityStatus: 'available', deliveryEstimateDays: 3, deliveryChargePaise: 7500, gstPercent: 12 },

        // Classic Cola 24-pack: 2 suppliers
        { productId: prodBySku.get('REF-COL-24X330')!, distributorId: d1, wholesalePricePaise: 76500, moq: 2, stockQty: 180, availabilityStatus: 'available', deliveryEstimateDays: 1, deliveryChargePaise: 0, gstPercent: 28 },
        { productId: prodBySku.get('REF-COL-24X330')!, distributorId: d2, wholesalePricePaise: 78000, moq: 1, stockQty: 75, availabilityStatus: 'available', deliveryEstimateDays: 2, deliveryChargePaise: 0, gstPercent: 28 },

        // Pure Spring Water: 2 suppliers
        { productId: prodBySku.get('REF-WTR-12X500')!, distributorId: d0, wholesalePricePaise: 15800, moq: 4, stockQty: 300, availabilityStatus: 'available', deliveryEstimateDays: 1, deliveryChargePaise: 0, gstPercent: 18 },
        { productId: prodBySku.get('REF-WTR-12X500')!, distributorId: d3, wholesalePricePaise: 15000, moq: 10, stockQty: 550, availabilityStatus: 'available', deliveryEstimateDays: 2, deliveryChargePaise: 0, gstPercent: 18 },

        // Tata Tea Gold: 3 suppliers
        { productId: prodBySku.get('TAT-TG-250G')!, distributorId: d0, wholesalePricePaise: 13200, moq: 10, stockQty: 240, availabilityStatus: 'available', deliveryEstimateDays: 1, deliveryChargePaise: 0, gstPercent: 5 },
        { productId: prodBySku.get('TAT-TG-250G')!, distributorId: d1, wholesalePricePaise: 12950, moq: 20, stockQty: 400, availabilityStatus: 'available', deliveryEstimateDays: 1, deliveryChargePaise: 0, gstPercent: 5 },
        { productId: prodBySku.get('TAT-TG-250G')!, distributorId: d2, wholesalePricePaise: 13450, moq: 5, stockQty: 120, availabilityStatus: 'available', deliveryEstimateDays: 2, deliveryChargePaise: 0, gstPercent: 5 },

        // Basmati Rice 5kg: 2 suppliers
        { productId: prodBySku.get('KSH-BSM-5KG')!, distributorId: d3, wholesalePricePaise: 49500, moq: 4, stockQty: 190, availabilityStatus: 'available', deliveryEstimateDays: 2, deliveryChargePaise: 0, gstPercent: 5 },
        { productId: prodBySku.get('KSH-BSM-5KG')!, distributorId: d0, wholesalePricePaise: 51200, moq: 2, stockQty: 110, availabilityStatus: 'available', deliveryEstimateDays: 1, deliveryChargePaise: 0, gstPercent: 5 },

        // Sunflower Oil 1L: 3 suppliers
        { productId: prodBySku.get('KSH-OIL-1L')!, distributorId: d0, wholesalePricePaise: 15800, moq: 6, stockQty: 260, availabilityStatus: 'available', deliveryEstimateDays: 1, deliveryChargePaise: 0, gstPercent: 5 },
        { productId: prodBySku.get('KSH-OIL-1L')!, distributorId: d1, wholesalePricePaise: 15500, moq: 12, stockQty: 420, availabilityStatus: 'available', deliveryEstimateDays: 1, deliveryChargePaise: 0, gstPercent: 5 },
        { productId: prodBySku.get('KSH-OIL-1L')!, distributorId: d3, wholesalePricePaise: 15250, moq: 24, stockQty: 600, availabilityStatus: 'available', deliveryEstimateDays: 3, deliveryChargePaise: 5000, gstPercent: 5 },

        // Botanical Bathing Bars: 2 suppliers
        { productId: prodBySku.get('NTC-SOP-4X100')!, distributorId: d2, wholesalePricePaise: 14200, moq: 8, stockQty: 160, availabilityStatus: 'available', deliveryEstimateDays: 2, deliveryChargePaise: 0, gstPercent: 18 },
        { productId: prodBySku.get('NTC-SOP-4X100')!, distributorId: d1, wholesalePricePaise: 13800, moq: 16, stockQty: 290, availabilityStatus: 'available', deliveryEstimateDays: 1, deliveryChargePaise: 0, gstPercent: 18 },

        // Daily Clean 1L: 2 suppliers
        { productId: prodBySku.get('NTC-CLN-1L')!, distributorId: d2, wholesalePricePaise: 20400, moq: 6, stockQty: 145, availabilityStatus: 'available', deliveryEstimateDays: 2, deliveryChargePaise: 0, gstPercent: 18 },
        { productId: prodBySku.get('NTC-CLN-1L')!, distributorId: d3, wholesalePricePaise: 19600, moq: 12, stockQty: 230, availabilityStatus: 'available', deliveryEstimateDays: 3, deliveryChargePaise: 0, gstPercent: 18 },
      ];

      const enrichedListingsSeed = listingsSeed.map((l) => {
        const prod = insertedProducts.find((p) => p.id === l.productId);
        if (!prod || prod.unit === 'case') {
          return { ...l, caseEnabled: false, unitsPerCase: 1, casePricePaise: 0, caseMoq: 1 };
        }
        const unitsPerCase =
          prod.unit === 'pack' && prod.packagingSize.includes('100 g')
            ? 24
            : prod.unit === 'pack'
            ? 20
            : ['pouch', 'bottle', 'multipack'].includes(prod.unit)
            ? 12
            : prod.unit === 'bag'
            ? 5
            : 10;
        const casePricePaise = Math.round(l.wholesalePricePaise * unitsPerCase * 0.96);
        return { ...l, caseEnabled: true, unitsPerCase, casePricePaise, caseMoq: 1 };
      });

      await db.insert(distributorListings).values(enrichedListingsSeed).onConflictDoNothing();

      await db.insert(promotions).values([
        {
          distributorId: d1,
          categoryId: catMap.get('biscuits-snacks')!,
          title: 'Buy 50+ Packs, Save 6% on Biscuits & Snacks',
          description: 'Supplier-funded wholesale tier discount from Metro Trade Wholesale Hub on orders of 50 or more units.',
          promoType: 'buy_more_save_more',
          minQty: 50,
          discountPercent: 6,
          validUntil: '2026-12-31',
          isBanner: true,
          isActive: true,
        },
        {
          distributorId: d0,
          categoryId: catMap.get('grocery-staples')!,
          title: 'Monthly Staples Restock — 4% Off 10+ Units',
          description: 'Verified supplier offer on cooking oils, rice bags, and everyday kirana staples from Sri Balaji Agencies.',
          promoType: 'wholesale_discount',
          minQty: 10,
          discountPercent: 4,
          validUntil: '2026-12-15',
          isBanner: true,
          isActive: true,
        },
        {
          distributorId: null,
          categoryId: catMap.get('beverages')!,
          title: 'Beverage Case Season Offer — 5% Off 5+ Cases',
          description: 'Marketplace seasonal incentive on beverage trays across participating Bengaluru distributors.',
          promoType: 'seasonal',
          minQty: 5,
          discountPercent: 5,
          validUntil: '2026-12-20',
          isBanner: false,
          isActive: true,
        },
      ]);
    } catch (error) {
      seedPromise = null;
      console.error('Failed to seed pilot catalog:', error);
    }
  })();

  return seedPromise;
}
