require('dotenv/config');

const { PrismaPg } = require('@prisma/adapter-pg');
const { PrismaClient } = require('@prisma/client');
const { hash } = require('bcryptjs');

const BUSINESS_ID = '10000000-0000-4000-8000-000000000001';
const SAMPLE_DATE = new Date('2026-10-01T10:00:00.000Z');

const sampleProfiles = [
  { email: 'alex.morgan@example.test', full_name: 'Alex Morgan' },
  { email: 'jamie.chen@example.test', full_name: 'Jamie Chen' },
  { email: 'taylor.reed@example.test', full_name: 'Taylor Reed' },
  { email: 'casey.patel@example.test', full_name: 'Casey Patel' },
  { email: 'sam.rivera@example.test', full_name: 'Sam Rivera' },
];

function id(prefix, index) {
  return `${prefix}-0000-4000-8000-${String(index).padStart(12, '0')}`;
}

function records(prefix, createRecord) {
  return Array.from({ length: 5 }, (_, index) =>
    createRecord(index + 1, id(prefix, index + 1)),
  );
}

async function seedRows(prisma, model, rows) {
  for (const row of rows) {
    await prisma[model].upsert({
      where: { id: row.id },
      update: row,
      create: row,
    });
  }
  console.log(`Seeded ${rows.length} ${model} records.`);
}

async function seedWorkers(prisma, workers) {
  for (const worker of workers) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "workers" (
        "id", "business_id", "store_id", "email", "full_name", "phone",
        "role", "is_active", "permissions", "commission_percentage"
      ) VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9::jsonb, $10::numeric)
      ON CONFLICT ("id") DO UPDATE SET
        "business_id" = EXCLUDED."business_id",
        "store_id" = EXCLUDED."store_id",
        "email" = EXCLUDED."email",
        "full_name" = EXCLUDED."full_name",
        "phone" = EXCLUDED."phone",
        "role" = EXCLUDED."role",
        "is_active" = EXCLUDED."is_active",
        "permissions" = EXCLUDED."permissions",
        "commission_percentage" = EXCLUDED."commission_percentage"`,
      worker.id,
      worker.business_id,
      worker.store_id,
      worker.email,
      worker.full_name,
      worker.phone,
      worker.role,
      worker.is_active,
      JSON.stringify(worker.permissions),
      worker.commission_percentage,
    );
  }
  console.log(`Seeded ${workers.length} workers records.`);
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed sample data in production');
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL must be set to seed the database');
  }

  const seedPassword = process.env.SEED_USER_PASSWORD;
  if (!seedPassword || seedPassword.length < 12) {
    throw new Error(
      'Set SEED_USER_PASSWORD to a password of at least 12 characters',
    );
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    const passwordHash = await hash(seedPassword, 10);
    const profiles = [];

    for (const profile of sampleProfiles) {
      profiles.push(
        await prisma.profiles.upsert({
          where: { email: profile.email },
          update: {
            full_name: profile.full_name,
            password_hash: passwordHash,
            is_active: true,
            is_deleted: false,
          },
          create: {
            ...profile,
            password_hash: passwordHash,
            is_active: true,
            is_deleted: false,
          },
        }),
      );
    }

    await prisma.businesses.upsert({
      where: { id: BUSINESS_ID },
      update: {
        name: 'ManageCare Demo Hospitality',
        business_type: 'hotel',
        owner_id: profiles[0].id,
        owner_name: profiles[0].full_name,
        email: 'demo-business@example.test',
        phone: '+2348000000000',
        address: '1 Test Avenue, Lagos',
        currency: 'NGN',
        subscription_tier: 'tier1',
        subscription_plan: 'tier1',
        is_active: true,
        is_deleted: false,
      },
      create: {
        id: BUSINESS_ID,
        name: 'ManageCare Demo Hospitality',
        business_type: 'hotel',
        owner_id: profiles[0].id,
        owner_name: profiles[0].full_name,
        email: 'demo-business@example.test',
        phone: '+2348000000000',
        address: '1 Test Avenue, Lagos',
        currency: 'NGN',
        subscription_tier: 'tier1',
        subscription_plan: 'tier1',
        is_active: true,
        is_deleted: false,
      },
    });

    for (let index = 0; index < profiles.length; index += 1) {
      const profile = profiles[index];
      await prisma.profiles.update({
        where: { id: profile.id },
        data: { current_business_id: BUSINESS_ID },
      });
      await prisma.business_members.upsert({
        where: { id: id('20000000', index + 1) },
        update: {
          user_id: profile.id,
          business_id: BUSINESS_ID,
          role: index === 0 ? 'owner' : 'staff',
          is_owner: index === 0,
          is_active: true,
        },
        create: {
          id: id('20000000', index + 1),
          user_id: profile.id,
          business_id: BUSINESS_ID,
          role: index === 0 ? 'owner' : 'staff',
          is_owner: index === 0,
          is_active: true,
        },
      });
    }
    console.log(`Seeded ${profiles.length} profiles and business memberships.`);

    const stores = records('30000000', (number, recordId) => ({
      id: recordId,
      business_id: BUSINESS_ID,
      name: `Demo Branch ${number}`,
      location: ['Victoria Island', 'Ikeja', 'Lekki', 'Yaba', 'Surulere'][
        number - 1
      ],
      address: `${number} Test Road, Lagos`,
      phone: `+23480000000${String(number).padStart(2, '0')}`,
      is_active: true,
    }));
    await seedRows(prisma, 'stores', stores);
    await prisma.businesses.update({
      where: { id: BUSINESS_ID },
      data: { store_ids: stores.map((store) => store.id) },
    });

    const customers = records('40000000', (number, recordId) => ({
      id: recordId,
      business_id: BUSINESS_ID,
      name: `Demo Customer ${number}`,
      email: `customer${number}@example.test`,
      phone: `+23481000000${String(number).padStart(2, '0')}`,
      address: `${number} Customer Street, Lagos`,
      city: 'Lagos',
      state: 'Lagos',
      loyalty_points: number * 10,
      total_purchases: number,
      total_spent: number * 12500,
      total_transactions: number,
      average_order_value: 12500,
      is_active: true,
      notes: 'Seeded API test customer',
      metadata: { seed: true },
    }));
    await seedRows(prisma, 'customers', customers);

    const workers = records('50000000', (number, recordId) => ({
      id: recordId,
      business_id: BUSINESS_ID,
      store_id: stores[(number - 1) % stores.length].id,
      email: `worker${number}@example.test`,
      full_name: `Demo Worker ${number}`,
      phone: `+23482000000${String(number).padStart(2, '0')}`,
      role: number === 1 ? 'manager' : 'staff',
      is_active: true,
      permissions: {},
      commission_percentage: number,
    }));
    await seedWorkers(prisma, workers);

    const inventory = records('60000000', (number, recordId) => ({
      id: recordId,
      business_id: BUSINESS_ID,
      name: `Demo Product ${number}`,
      sku: `DEMO-SKU-${String(number).padStart(3, '0')}`,
      barcode: `99000000000${number}`,
      category: ['Beverages', 'Food', 'Supplies', 'Cleaning', 'General'][
        number - 1
      ],
      description: 'Seeded product for API testing',
      unit_price: number * 1500,
      cost_price: number * 1000,
      quantity: 100 - number * 10,
      min_stock_level: 10,
      unit: 'pcs',
      store_id: stores[(number - 1) % stores.length].id,
      is_active: true,
      metadata: { seed: true },
    }));
    await seedRows(prisma, 'inventory', inventory);

    const sales = records('70000000', (number, recordId) => ({
      id: recordId,
      business_id: BUSINESS_ID,
      customer_id: customers[(number - 1) % customers.length].id,
      store_id: stores[(number - 1) % stores.length].id,
      worker_id: workers[(number - 1) % workers.length].id,
      worker_name: workers[(number - 1) % workers.length].full_name,
      total_amount: number * 1500,
      discount_amount: 0,
      tax_amount: 0,
      final_amount: number * 1500,
      payment_method: number % 2 === 0 ? 'transfer' : 'cash',
      payment_breakdown: [],
      status: 'completed',
      created_by: profiles[(number - 1) % profiles.length].id,
      sale_type: 'retail',
      created_at: SAMPLE_DATE,
      updated_at: SAMPLE_DATE,
    }));
    await seedRows(prisma, 'sales', sales);

    await seedRows(
      prisma,
      'sale_items',
      records('71000000', (number, recordId) => ({
        id: recordId,
        sale_id: sales[(number - 1) % sales.length].id,
        product_id: inventory[(number - 1) % inventory.length].id,
        product_name: inventory[(number - 1) % inventory.length].name,
        quantity: number,
        unit_price: 1500,
        discount: 0,
        total: number * 1500,
        inventory_unit: 'pcs',
        sale_unit: 'pcs',
        sale_unit_multiplier: 1,
      })),
    );

    await seedRows(
      prisma,
      'returns',
      records('72000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        sale_id: sales[(number - 1) % sales.length].id,
        reason: 'Seeded return for API testing',
        refund_method: number % 2 === 0 ? 'transfer' : 'cash',
        refund_amount: number * 100,
        items_returned: [],
        customer_id: customers[(number - 1) % customers.length].id,
        customer_name: customers[(number - 1) % customers.length].name,
      })),
    );

    await seedRows(
      prisma,
      'attendance',
      records('80000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        worker_id: workers[(number - 1) % workers.length].id,
        timestamp: new Date(SAMPLE_DATE.getTime() + number * 60 * 60 * 1000),
        status: number % 2 === 0 ? 'check_out' : 'check_in',
        verify_mode: 'manual',
        device_sn: 'DEMO-DEVICE-001',
      })),
    );

    await seedRows(
      prisma,
      'expenses',
      records('90000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        category: ['Utilities', 'Transport', 'Supplies', 'Repairs', 'Other'][
          number - 1
        ],
        amount: number * 2500,
        description: `Demo expense ${number}`,
        paid_by: 'Demo Manager',
        payment_method: number % 2 === 0 ? 'transfer' : 'cash',
        created_by: profiles[0].id,
        created_at: SAMPLE_DATE,
      })),
    );

    const distributors = records('a0000000', (number, recordId) => ({
      id: recordId,
      business_id: BUSINESS_ID,
      name: `Demo Supplier ${number}`,
      contact_person: `Supplier Contact ${number}`,
      phone: `+23483000000${String(number).padStart(2, '0')}`,
      email: `supplier${number}@example.test`,
      address: `${number} Supplier Avenue, Lagos`,
      is_active: true,
      notes: 'Seeded supplier for API testing',
    }));
    await seedRows(prisma, 'distributors', distributors);

    await seedRows(
      prisma,
      'distributor_sales',
      records('a1000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        sale_id: sales[(number - 1) % sales.length].id,
        distributor_id: distributors[(number - 1) % distributors.length].id,
        distributor_name:
          distributors[(number - 1) % distributors.length].name,
        product_id: inventory[(number - 1) % inventory.length].id,
        product_name: inventory[(number - 1) % inventory.length].name,
        quantity: number,
        unit_price: 1500,
        discount_percent: 0,
        discounted_unit_price: 1500,
        total_amount: number * 1500,
        status: 'completed',
      })),
    );

    await seedRows(
      prisma,
      'reorders',
      records('a2000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        product_id: inventory[(number - 1) % inventory.length].id,
        product_name: inventory[(number - 1) % inventory.length].name,
        quantity: number * 5,
        status: 'pending',
        source: 'seed',
      })),
    );

    await seedRows(
      prisma,
      'procurements',
      records('a3000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        supplier_name: distributors[(number - 1) % distributors.length].name,
        total_amount: number * 25000,
        total_quantity: number * 10,
        items_count: number,
        status: 'received',
        notes: `Demo procurement ${number}`,
        created_by: profiles[0].id,
        store_id: stores[(number - 1) % stores.length].id,
        store_name: stores[(number - 1) % stores.length].name,
        items: [],
      })),
    );

    await seedRows(
      prisma,
      'invoices',
      records('a4000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        invoice_number: `DEMO-INV-${String(number).padStart(3, '0')}`,
        status: number % 2 === 0 ? 'paid' : 'draft',
        source: 'seed',
        customer_id: customers[(number - 1) % customers.length].id,
        customer_name: customers[(number - 1) % customers.length].name,
        customer_email: customers[(number - 1) % customers.length].email,
        customer_phone: customers[(number - 1) % customers.length].phone,
        items: [],
        subtotal: number * 10000,
        tax: 0,
        discount: 0,
        total: number * 10000,
        created_by: profiles[0].id,
        created_by_name: profiles[0].full_name,
      })),
    );

    await seedRows(
      prisma,
      'payment_transactions',
      records('a5000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        business_name: 'ManageCare Demo Hospitality',
        transaction_id: `DEMO-PAY-${String(number).padStart(3, '0')}`,
        amount: number * 10000,
        currency: 'NGN',
        email: profiles[(number - 1) % profiles.length].email,
        method: number % 2 === 0 ? 'transfer' : 'card',
        status: number % 2 === 0 ? 'successful' : 'pending',
        processor_response: { seed: true },
      })),
    );

    const apartments = records('b0000000', (number, recordId) => ({
      id: recordId,
      business_id: BUSINESS_ID,
      title: `Demo Apartment ${number}`,
      description: 'Seeded apartment for API testing',
      address: `${number} Apartment Close, Lagos`,
      photos: [],
      amenities: ['Wi-Fi', 'Air conditioning'],
    }));
    await seedRows(prisma, 'apartments', apartments);

    const apartmentUnits = records('b1000000', (number, recordId) => ({
      id: recordId,
      business_id: BUSINESS_ID,
      apartment_id: apartments[(number - 1) % apartments.length].id,
      name: `Unit ${number}`,
      capacity: 2,
      price_per_night: 25000 + number * 1000,
      active: true,
      photos: [],
    }));
    await seedRows(prisma, 'apartment_units', apartmentUnits);

    const apartmentBookings = records('b2000000', (number, recordId) => ({
      id: recordId,
      business_id: BUSINESS_ID,
      apartment_id: apartments[(number - 1) % apartments.length].id,
      unit_id: apartmentUnits[(number - 1) % apartmentUnits.length].id,
      tenant_id: customers[(number - 1) % customers.length].id,
      check_in_date: new Date(`2026-11-${String(number).padStart(2, '0')}T14:00:00Z`),
      check_out_date: new Date(`2026-11-${String(number + 1).padStart(2, '0')}T11:00:00Z`),
      nights: 1,
      guests: 2,
      status: 'confirmed',
      subtotal: 25000 + number * 1000,
      total: 25000 + number * 1000,
      currency: 'NGN',
      payment_status: 'pending',
    }));
    await seedRows(prisma, 'apartment_bookings', apartmentBookings);

    const hotelRooms = records('c0000000', (number, recordId) => ({
      id: recordId,
      business_id: BUSINESS_ID,
      number: `10${number}`,
      type: number === 5 ? 'suite' : 'single',
      capacity: number === 5 ? 4 : 2,
      price_per_night: 30000 + number * 5000,
      half_day_price: 20000 + number * 3000,
      status: 'available',
      amenities: ['Wi-Fi', 'Air conditioning'],
      images: [],
      floor: number,
      rating: 4.5,
      size: '30 sqm',
      bed_size: 'Queen',
    }));
    await seedRows(prisma, 'hotel_rooms', hotelRooms);

    const hotelReservations = records('c1000000', (number, recordId) => ({
      id: recordId,
      business_id: BUSINESS_ID,
      room_id: hotelRooms[(number - 1) % hotelRooms.length].id,
      room_number: hotelRooms[(number - 1) % hotelRooms.length].number,
      guest_name: `Demo Hotel Guest ${number}`,
      guest_email: `hotelguest${number}@example.test`,
      guest_phone: `+23484000000${String(number).padStart(2, '0')}`,
      booking_source: 'walk-in',
      check_in: new Date(`2026-11-${String(number).padStart(2, '0')}T14:00:00Z`),
      check_out: new Date(`2026-11-${String(number + 1).padStart(2, '0')}T11:00:00Z`),
      adults: 2,
      children: 0,
      status: 'confirmed',
      total_price: 30000 + number * 5000,
      special_requests: [],
      payment_status: 'unpaid',
      payment_method: 'cash',
      stay_duration_type: 'full_day',
    }));
    await seedRows(prisma, 'hotel_reservations', hotelReservations);

    await seedRows(
      prisma,
      'hotel_service_orders',
      records('c2000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        room_id: hotelRooms[(number - 1) % hotelRooms.length].id,
        reservation_id:
          hotelReservations[(number - 1) % hotelReservations.length].id,
        service_name: ['Room cleaning', 'Extra towels', 'Room service', 'Laundry', 'Maintenance'][
          number - 1
        ],
        description: 'Seeded hotel service request',
        status: number === 1 ? 'pending' : 'completed',
        priority: 'medium',
        charge_amount: number * 500,
      })),
    );

    await seedRows(
      prisma,
      'hotel_folio_charges',
      records('c3000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        reservation_id:
          hotelReservations[(number - 1) % hotelReservations.length].id,
        room_id: hotelRooms[(number - 1) % hotelRooms.length].id,
        room_number: hotelRooms[(number - 1) % hotelRooms.length].number,
        description: `Demo folio charge ${number}`,
        category: 'extra',
        amount: number * 750,
        source: 'manual',
        metadata: { seed: true },
      })),
    );

    await seedRows(
      prisma,
      'hotel_guests',
      records('c4000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        guest_key: `demo-hotel-guest-${number}`,
        guest_name: `Demo Hotel Guest ${number}`,
        guest_email: `hotelguest${number}@example.test`,
        guest_phone: `+23484000000${String(number).padStart(2, '0')}`,
        reservation_count: number,
        checked_in_count: number - 1,
        total_spend: number * 25000,
        guest_tier: 'standard',
        updated_at: SAMPLE_DATE,
      })),
    );

    await seedRows(
      prisma,
      'bar_tables',
      records('d0000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        label: `Bar Table ${String(number).padStart(2, '0')}`,
      })),
    );

    await seedRows(
      prisma,
      'drink_orders',
      records('d1000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        status: number % 2 === 0 ? 'completed' : 'pending',
        lines: [
          {
            name: `Demo Drink ${number}`,
            quantity: number,
            unit_price: 1500,
          },
        ],
        total: number * 1500,
      })),
    );

    await seedRows(
      prisma,
      'bar_invoices',
      records('d2000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        invoice_number: `DEMO-BAR-${String(number).padStart(3, '0')}`,
        invoice_type: 'invoice',
        status: number % 2 === 0 ? 'paid' : 'open',
        customer_name: customers[(number - 1) % customers.length].name,
        customer_phone: customers[(number - 1) % customers.length].phone,
        table_label: `Bar Table ${String(number).padStart(2, '0')}`,
        lines: [],
        subtotal: number * 1500,
        total: number * 1500,
      })),
    );

    const pharmacyPatients = records('e0000000', (number, recordId) => ({
      id: recordId,
      business_id: BUSINESS_ID,
      name: `Demo Pharmacy Patient ${number}`,
      phone: `+23485000000${String(number).padStart(2, '0')}`,
      email: `patient${number}@example.test`,
      address: `${number} Health Street, Lagos`,
      allergies: 'None known',
      blood_type: 'O+',
      additional_notes: 'Seeded patient record',
    }));
    await seedRows(prisma, 'pharmacy_patients', pharmacyPatients);

    await seedRows(
      prisma,
      'pharmacy_prescriptions',
      records('e1000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        patient_id: pharmacyPatients[(number - 1) % pharmacyPatients.length].id,
        patient_name:
          pharmacyPatients[(number - 1) % pharmacyPatients.length].name,
        items: [{ name: 'Paracetamol', dosage: '500mg', quantity: number }],
        status: 'pending',
        prescriber_name: `Demo Prescriber ${number}`,
        notes: 'Seeded prescription',
      })),
    );

    await seedRows(
      prisma,
      'pharmacy_treatments',
      records('e2000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        patient_id: pharmacyPatients[(number - 1) % pharmacyPatients.length].id,
        name: `Demo Treatment ${number}`,
        drug_name: 'Paracetamol',
        dosage: '500mg',
        frequency_per_day: 2,
        duration_days: 5,
        start_date: SAMPLE_DATE,
        is_active: true,
        administered_log: [],
      })),
    );

    const menuItems = records('f0000000', (number, recordId) => ({
      id: recordId,
      business_id: BUSINESS_ID,
      name: `Demo Menu Item ${number}`,
      category: number % 2 === 0 ? 'Main' : 'Drinks',
      price: number * 2500,
      cost: number * 1000,
      description: 'Seeded menu item for API testing',
      available: true,
      preparation_time: 15,
      rating: 4.5,
      review_count: number,
      options: [],
      ingredients: [],
    }));
    await seedRows(prisma, 'restaurant_menu_items', menuItems);

    const restaurantTables = records('f1000000', (number, recordId) => ({
      id: recordId,
      business_id: BUSINESS_ID,
      table_number: number,
      capacity: 4,
      status: 'available',
    }));
    await seedRows(prisma, 'restaurant_tables', restaurantTables);

    const restaurantStaff = records('f2000000', (number, recordId) => ({
      id: recordId,
      business_id: BUSINESS_ID,
      name: `Demo Restaurant Staff ${number}`,
      phone: `+23486000000${String(number).padStart(2, '0')}`,
      role: number % 2 === 0 ? 'chef' : 'waiter',
      active: true,
      sections: [],
      permissions: [],
    }));
    await seedRows(prisma, 'restaurant_staff', restaurantStaff);

    await seedRows(
      prisma,
      'restaurant_orders',
      records('f3000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        table_id: restaurantTables[(number - 1) % restaurantTables.length].id,
        table_number: number,
        customer_name: customers[(number - 1) % customers.length].name,
        customer_phone: customers[(number - 1) % customers.length].phone,
        items: [
          {
            menu_item_id: menuItems[(number - 1) % menuItems.length].id,
            name: menuItems[(number - 1) % menuItems.length].name,
            quantity: number,
            price: number * 2500,
          },
        ],
        subtotal: number * 2500,
        total: number * 2500,
        status: number % 2 === 0 ? 'completed' : 'pending',
        payment_status: number % 2 === 0 ? 'paid' : 'pending',
        order_type: 'dine-in',
      })),
    );

    await seedRows(
      prisma,
      'restaurant_reservations',
      records('f4000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        customer_name: customers[(number - 1) % customers.length].name,
        customer_phone: customers[(number - 1) % customers.length].phone,
        guest_count: number + 1,
        reservation_date_time: new Date(
          `2026-11-${String(number).padStart(2, '0')}T19:00:00Z`,
        ),
        status: 'confirmed',
        table_id: restaurantTables[(number - 1) % restaurantTables.length].id,
        table_number: number,
      })),
    );

    await seedRows(
      prisma,
      'restaurant_waste',
      records('f5000000', (number, recordId) => ({
        id: recordId,
        business_id: BUSINESS_ID,
        product_id: inventory[(number - 1) % inventory.length].id,
        product_name: inventory[(number - 1) % inventory.length].name,
        quantity: number,
        unit: 'pcs',
        type: 'spoilage',
        reason: 'Seeded waste record',
        cost_impact: number * 500,
        remaining_quantity: 0,
      })),
    );

    console.log(
      'Seed complete. All seeded collections contain five deterministic test records.',
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('Database seeding failed:', error);
  process.exitCode = 1;
});
