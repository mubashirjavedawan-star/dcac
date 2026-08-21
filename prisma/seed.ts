import { PrismaClient, PaymentMethod } from "@prisma/client";
import bcrypt from "bcryptjs";
import { recordSale, recordPurchase, recordExpense } from "../src/lib/calculations";

const db = new PrismaClient();

async function main() {
  console.log("Seeding...");

  await db.settings.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton", shopName: "Al-Karam Mobile Accessories", currency: "PKR" },
  });

  for (const account of ["CASH", "JAZZCASH", "EASYPAISA", "BANK"] as const) {
    await db.accountOpeningBalance.upsert({
      where: { account },
      update: {},
      create: { account, amount: account === "CASH" ? 20000 : account === "BANK" ? 50000 : 5000 },
    });
  }

  const adminPass = await bcrypt.hash("admin123", 10);
  const staffPass = await bcrypt.hash("staff123", 10);
  const admin = await db.user.upsert({
    where: { email: "admin@shop.pk" },
    update: {},
    create: { name: "Shop Admin", email: "admin@shop.pk", passwordHash: adminPass, role: "ADMIN" },
  });
  await db.user.upsert({
    where: { email: "staff@shop.pk" },
    update: {},
    create: { name: "Ali (Staff)", email: "staff@shop.pk", passwordHash: staffPass, role: "STAFF" },
  });

  const categoryNames = ["Cables", "Chargers", "Audio", "Covers & Protection", "Power", "Wearables", "Holders"];
  const categories = await Promise.all(
    categoryNames.map((name) => db.category.upsert({ where: { name }, update: {}, create: { name } }))
  );
  const catId = (n: string) => categories.find((c) => c.name === n)!.id;

  const supplierData = [
    { name: "Rashid Traders", company: "Rashid Electronics", phone: "0300-1111111" },
    { name: "Karachi Mobile Wholesale", company: "KMW", phone: "0321-2222222" },
    { name: "Lahore Accessories Hub", company: "LAH", phone: "0333-3333333" },
    { name: "Metro Distributors", company: "Metro", phone: "0345-4444444" },
    { name: "Speedline Imports", company: "Speedline", phone: "0301-5555555" },
  ];
  const suppliers = await Promise.all(
    supplierData.map((s) => db.supplier.create({ data: s }))
  );

  const customerData = [
    { name: "Walk-in Customer", phone: "" },
    { name: "Ahmed Khan", phone: "0300-9876543" },
    { name: "Sara Malik", phone: "0321-8765432" },
    { name: "Bilal General Store", phone: "0333-7654321" },
    { name: "Usman Traders", phone: "0345-6543210" },
  ];
  const customers = await Promise.all(customerData.map((c) => db.customer.create({ data: c })));

  const productData = [
    { name: "iPhone Lightning Cable", cat: "Cables", brand: "Generic", purchasePrice: 250, retailPrice: 500, wholesalePrice: 400 },
    { name: "Type-C Fast Cable", cat: "Cables", brand: "Anker-style", purchasePrice: 180, retailPrice: 400, wholesalePrice: 320 },
    { name: "Micro USB Cable", cat: "Cables", brand: "Generic", purchasePrice: 100, retailPrice: 250, wholesalePrice: 200 },
    { name: "20W PD Charger", cat: "Chargers", brand: "Generic", purchasePrice: 600, retailPrice: 1200, wholesalePrice: 1000 },
    { name: "Dual USB Wall Charger", cat: "Chargers", brand: "Generic", purchasePrice: 350, retailPrice: 700, wholesalePrice: 600 },
    { name: "Car Charger 2-Port", cat: "Chargers", brand: "Generic", purchasePrice: 300, retailPrice: 650, wholesalePrice: 550 },
    { name: "Wired Handsfree", cat: "Audio", brand: "Generic", purchasePrice: 150, retailPrice: 350, wholesalePrice: 280 },
    { name: "Bluetooth Earbuds", cat: "Audio", brand: "QCY-style", purchasePrice: 1200, retailPrice: 2500, wholesalePrice: 2100 },
    { name: "Bluetooth Neckband", cat: "Audio", brand: "Generic", purchasePrice: 700, retailPrice: 1500, wholesalePrice: 1250 },
    { name: "Silicone Mobile Cover - iPhone", cat: "Covers & Protection", brand: "Generic", purchasePrice: 150, retailPrice: 400, wholesalePrice: 320 },
    { name: "Silicone Mobile Cover - Samsung", cat: "Covers & Protection", brand: "Generic", purchasePrice: 150, retailPrice: 400, wholesalePrice: 320 },
    { name: "Tempered Glass Screen Protector", cat: "Covers & Protection", brand: "Generic", purchasePrice: 60, retailPrice: 200, wholesalePrice: 150 },
    { name: "9D Full Cover Glass", cat: "Covers & Protection", brand: "Generic", purchasePrice: 80, retailPrice: 250, wholesalePrice: 200 },
    { name: "10000mAh Power Bank", cat: "Power", brand: "Generic", purchasePrice: 1500, retailPrice: 3000, wholesalePrice: 2600 },
    { name: "20000mAh Power Bank", cat: "Power", brand: "Generic", purchasePrice: 2200, retailPrice: 4200, wholesalePrice: 3700 },
    { name: "Smart Watch T500", cat: "Wearables", brand: "Generic", purchasePrice: 1800, retailPrice: 3500, wholesalePrice: 3000 },
    { name: "Fitness Band", cat: "Wearables", brand: "Generic", purchasePrice: 900, retailPrice: 1800, wholesalePrice: 1500 },
    { name: "Mobile Holder - Dashboard", cat: "Holders", brand: "Generic", purchasePrice: 200, retailPrice: 450, wholesalePrice: 380 },
    { name: "Mobile Holder - Desk", cat: "Holders", brand: "Generic", purchasePrice: 120, retailPrice: 300, wholesalePrice: 250 },
    { name: "OTG Adapter", cat: "Holders", brand: "Generic", purchasePrice: 80, retailPrice: 200, wholesalePrice: 160 },
  ];

  const products = [];
  for (const p of productData) {
    const product = await db.product.create({
      data: {
        name: p.name,
        brand: p.brand,
        purchasePrice: p.purchasePrice,
        retailPrice: p.retailPrice,
        wholesalePrice: p.wholesalePrice,
        currentStock: 0,
        minStock: 5,
        unit: "pcs",
        categoryId: catId(p.cat),
        supplierId: suppliers[Math.floor(Math.random() * suppliers.length)].id,
      },
    });
    products.push(product);
  }

  // Initial purchases to stock the shop
  for (const product of products) {
    const qty = 40 + Math.floor(Math.random() * 40);
    await recordPurchase({
      supplierId: product.supplierId!,
      items: [{ productId: product.id, quantity: qty, purchasePrice: product.purchasePrice }],
      paymentMethod: PaymentMethod.CASH,
      paidAmount: qty * product.purchasePrice,
      userId: admin.id,
    });
  }

  // 20 demo sales at varying prices (some above/below retail, per spec §21)
  const methods: PaymentMethod[] = [
    PaymentMethod.CASH,
    PaymentMethod.JAZZCASH,
    PaymentMethod.EASYPAISA,
    PaymentMethod.BANK,
    PaymentMethod.CREDIT,
  ];
  for (let i = 0; i < 20; i++) {
    const product = products[Math.floor(Math.random() * products.length)];
    const qty = 1 + Math.floor(Math.random() * 4);
    const priceVariance = [1, 0.95, 0.9, 1.05][Math.floor(Math.random() * 4)];
    const sellingPrice = Math.round(product.retailPrice * priceVariance);
    const method = methods[Math.floor(Math.random() * methods.length)];
    const customer = customers[Math.floor(Math.random() * customers.length)];
    const grandTotal = sellingPrice * qty;
    const paidAmount = method === "CREDIT" ? Math.round(grandTotal * 0.5) : grandTotal;

    await recordSale({
      items: [{ productId: product.id, quantity: qty, sellingPrice }],
      discount: 0,
      paymentMethod: method,
      paidAmount,
      customerId: customer.id,
      userId: admin.id,
    });
  }

  const expenseCats = ["Shop Rent", "Electricity", "Internet", "Transport", "Packaging", "Repair", "Marketing", "Other"];
  const expenseMethods: PaymentMethod[] = [PaymentMethod.CASH, PaymentMethod.JAZZCASH, PaymentMethod.BANK];
  for (let i = 0; i < 10; i++) {
    const cat = expenseCats[Math.floor(Math.random() * expenseCats.length)];
    await recordExpense({
      name: `${cat} payment`,
      category: cat,
      amount: 500 + Math.floor(Math.random() * 5000),
      paymentMethod: expenseMethods[Math.floor(Math.random() * expenseMethods.length)],
      userId: admin.id,
    });
  }

  console.log("Seed complete.");
  console.log("Login: admin@shop.pk / admin123  (Admin)");
  console.log("Login: staff@shop.pk / staff123  (Staff)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => db.$disconnect());
