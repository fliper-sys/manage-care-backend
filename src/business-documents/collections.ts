/**
 * Collections that live in the generic documents table. Anything with its own
 * typed routes (sales, inventory, customers, invoices, returns, appointments,
 * barbers, stylists, distributors, pump uploads) is deliberately not here.
 */
export const ALLOWED_COLLECTIONS = new Set<string>([
  // gym
  'gym_members',
  'gym_classes',
  'gym_bookings',
  'gym_trainers',
  'gym_plans',
  'gym_payments',
  'gym_equipment',
  'gym_attendance',
  'gym_measurements',
  'gym_goals',
  // real estate
  'properties',
  'tenants',
  'leases',
  'rent_payments',
  'bookings',
  'documents',
  'owner_notifications',
  'real_estate_properties',
  'real_estate_owners',
  'real_estate_bookings',
  'real_estate_payments',
  'real_estate_documents',
  'real_estate_escrows',
  'real_estate_inventory',
  // wholesale
  'purchaseOrders',
  'wholesale_inventory',
  'wholesale_sales',
  'stockTransfers',
  'warehouses',
  // salon, barbershop and agriculture (renamed from plain Firestore names)
  'salon_sales',
  'salon_inventory',
  'barber_sales',
  'agri_inventory',
  'agri_market_prices',
  'agri_suppliers',
  'agri_feed_usage',
  'agri_orders',
  'drink_brewing_logs',
  'customer_extras',
  'wholesale_orders',
  // auto repair
  'auto_serviceOrders',
  'auto_jobCards',
  'auto_vehicles',
  'auto_invoices',
  'auto_bookings',
  'auto_parts',
  'auto_services',
  // agriculture
  'agri_farms',
  'agri_inputs',
  'agri_hints',
  'animal_groups',
  // hospitality
  'halls',
  'hall_bookings',
  'pool_bookings',
  'reservations',
  // other business data
  'loyalty_members',
  'loyalty_transactions',
  'sale_deletions',
  'bakery_resupplies',
  'pump_configurations',
  'notificationLogs',
  'salesSummaries',
  'settings',
  'receipt_settings',
]);

/** Only the owner or a manager may write these. */
export const MANAGER_ONLY_WRITE = new Set<string>([
  'settings',
  'receipt_settings',
]);
