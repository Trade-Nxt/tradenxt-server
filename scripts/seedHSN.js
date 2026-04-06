require('dotenv').config();
const mongoose = require('mongoose');
const HSN = require('../src/models/HSN');

const hsnData = [

  // ─── OFFICE STATIONERY — Writing Instruments ───────────────────────────────
  {
    hsnCode: '96081010',
    description: 'Ball point pens, gel pens, fountain pens',
    gstRate: 18,
    category: 'Office Stationery',
  },
  {
    hsnCode: '96081020',
    description: 'Whiteboard markers, permanent markers, highlighter pens',
    gstRate: 18,
    category: 'Office Stationery',
  },
  {
    hsnCode: '96091010',
    description: 'Graphite pencils',
    gstRate: 12,
    category: 'Office Stationery',
  },
  {
    hsnCode: '96091020',
    description: 'Color pencil sets',
    gstRate: 12,
    category: 'Office Stationery',
  },
  {
    hsnCode: '40169100',
    description: 'Pencil erasers — rubber',
    gstRate: 18,
    category: 'Office Stationery',
  },
  {
    hsnCode: '82140000',
    description: 'Manual pencil sharpeners',
    gstRate: 18,
    category: 'Office Stationery',
  },

  // ─── OFFICE STATIONERY — Paper Products ────────────────────────────────────
  {
    hsnCode: '48025600',
    description: 'A4 / A3 copier and printing paper (70 GSM, 75 GSM, 80 GSM)',
    gstRate: 12,
    category: 'Office Stationery',
  },
  {
    hsnCode: '48201010',
    description: 'Spiral notebooks, hardbound notebooks — A4',
    gstRate: 12,
    category: 'Office Stationery',
  },
  {
    hsnCode: '48201090',
    description: 'Executive diaries and planners',
    gstRate: 12,
    category: 'Office Stationery',
  },
  {
    hsnCode: '48201030',
    description: 'Sticky notes and memo pads',
    gstRate: 12,
    category: 'Office Stationery',
  },
  {
    hsnCode: '48092000',
    description: 'Carbon paper',
    gstRate: 12,
    category: 'Office Stationery',
  },

  // ─── OFFICE STATIONERY — Filing & Organization ─────────────────────────────
  {
    hsnCode: '39269099',
    description: 'Plastic files, folders, sheet protectors, pen stands, card holders, mouse pads, ID card holders',
    gstRate: 18,
    category: 'Office Stationery',
  },

  // ─── OFFICE STATIONERY — Fasteners & Clips ─────────────────────────────────
  {
    hsnCode: '73269099',
    description: 'Paper clips 28mm — metal',
    gstRate: 18,
    category: 'Office Stationery',
  },
  {
    hsnCode: '82055100',
    description: 'Standard staplers',
    gstRate: 18,
    category: 'Office Stationery',
  },
  {
    hsnCode: '83051000',
    description: 'Staples No.10, staples 24/6',
    gstRate: 18,
    category: 'Office Stationery',
  },

  // ─── OFFICE STATIONERY — Cutting & Measuring ───────────────────────────────
  {
    hsnCode: '82130000',
    description: 'Office scissors',
    gstRate: 18,
    category: 'Office Stationery',
  },
  {
    hsnCode: '90171000',
    description: 'Plastic rulers 30cm, student geometry boxes',
    gstRate: 18,
    category: 'Office Stationery',
  },
  {
    hsnCode: '82055900',
    description: 'Paper cutters — A4',
    gstRate: 18,
    category: 'Office Stationery',
  },

  // ─── OFFICE STATIONERY — Adhesives & Tapes ─────────────────────────────────
  {
    hsnCode: '35069110',
    description: 'Glue sticks and liquid glue',
    gstRate: 18,
    category: 'Office Stationery',
  },
  {
    hsnCode: '39191099',
    description: 'Cellotape, double sided tape, brown packaging tape, BOPP tape',
    gstRate: 18,
    category: 'Office Stationery',
  },

  // ─── OFFICE STATIONERY — Desk Accessories & Equipment ──────────────────────
  {
    hsnCode: '96100000',
    description: 'Whiteboards',
    gstRate: 18,
    category: 'Office Stationery',
  },
  {
    hsnCode: '84433210',
    description: 'Inkjet printers',
    gstRate: 18,
    category: 'Office Stationery',
  },
  {
    hsnCode: '84433220',
    description: 'Laser printers',
    gstRate: 18,
    category: 'Office Stationery',
  },
  {
    hsnCode: '84402000',
    description: 'Comb binding machines',
    gstRate: 18,
    category: 'Office Stationery',
  },
  {
    hsnCode: '85437090',
    description: 'Basic and scientific calculators',
    gstRate: 18,
    category: 'Office Stationery',
  },
  {
    hsnCode: '84798920',
    description: 'Paper shredders',
    gstRate: 18,
    category: 'Office Stationery',
  },
  {
    hsnCode: '96121090',
    description: 'Self-inking stamps',
    gstRate: 18,
    category: 'Office Stationery',
  },

  // ─── HOUSEKEEPING & CLEANING — Cleaning Chemicals ──────────────────────────
  {
    hsnCode: '34029090',
    description: 'Floor cleaners, toilet bowl cleaners, glass cleaners, multi-surface cleaners, disinfectant cleaners, kitchen degreasers, carpet cleaners, hand sanitizers, surface disinfectants, fabric conditioner',
    gstRate: 18,
    category: 'Housekeeping & Cleaning',
  },
  {
    hsnCode: '34053000',
    description: 'Floor polish',
    gstRate: 18,
    category: 'Housekeeping & Cleaning',
  },

  // ─── HOUSEKEEPING & CLEANING — Laundry Supplies ────────────────────────────
  {
    hsnCode: '34022020',
    description: 'Laundry powder detergent',
    gstRate: 18,
    category: 'Housekeeping & Cleaning',
  },
  {
    hsnCode: '34022011',
    description: 'Liquid detergent, liquid dishwash',
    gstRate: 18,
    category: 'Housekeeping & Cleaning',
  },
  {
    hsnCode: '34011190',
    description: 'Detergent bars, soap bars, liquid handwash',
    gstRate: 18,
    category: 'Housekeeping & Cleaning',
  },

  // ─── HOUSEKEEPING & CLEANING — Dishwashing ─────────────────────────────────
  {
    hsnCode: '68022900',
    description: 'Scrubbers — Scotch Brite type',
    gstRate: 18,
    category: 'Housekeeping & Cleaning',
  },

  // ─── HOUSEKEEPING & CLEANING — Cleaning Tools ──────────────────────────────
  {
    hsnCode: '96034000',
    description: 'Mops (cotton, microfiber), brooms (hard, soft)',
    gstRate: 18,
    category: 'Housekeeping & Cleaning',
  },

  // ─── PANTRY SUPPLIES — Hot Beverages ───────────────────────────────────────
  {
    hsnCode: '09021010',
    description: 'Green tea bags',
    gstRate: 5,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '09021090',
    description: 'Loose leaf tea',
    gstRate: 5,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '09012100',
    description: 'Roasted coffee powder and coffee beans',
    gstRate: 5,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '21011200',
    description: 'Cappuccino premix and instant coffee mixes',
    gstRate: 18,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '18063200',
    description: 'Hot chocolate mix',
    gstRate: 18,
    category: 'Pantry Supplies',
  },

  // ─── PANTRY SUPPLIES — Cold Beverages ──────────────────────────────────────
  {
    hsnCode: '22029910',
    description: 'Packaged fruit juices',
    gstRate: 12,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '22021000',
    description: 'Bottled water',
    gstRate: 18,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '22021090',
    description: 'Carbonated soft drinks',
    gstRate: 28,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '22029920',
    description: 'Energy drinks',
    gstRate: 28,
    category: 'Pantry Supplies',
  },

  // ─── PANTRY SUPPLIES — Dairy ────────────────────────────────────────────────
  {
    hsnCode: '04011010',
    description: 'Packaged milk — tetra pack',
    gstRate: 0,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '04021020',
    description: 'Skimmed milk powder',
    gstRate: 5,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '19019099',
    description: 'Coffee creamer',
    gstRate: 18,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '04051000',
    description: 'Butter',
    gstRate: 12,
    category: 'Pantry Supplies',
  },

  // ─── PANTRY SUPPLIES — Sweeteners ──────────────────────────────────────────
  {
    hsnCode: '17019100',
    description: 'White sugar, sugar cubes, sugar sachets',
    gstRate: 5,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '17019910',
    description: 'Brown sugar',
    gstRate: 5,
    category: 'Pantry Supplies',
  },

  // ─── PANTRY SUPPLIES — Condiments ──────────────────────────────────────────
  {
    hsnCode: '25010010',
    description: 'Table salt',
    gstRate: 0,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '09041110',
    description: 'Black pepper',
    gstRate: 5,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '21032000',
    description: 'Tomato ketchup',
    gstRate: 12,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '21039090',
    description: 'Mayonnaise and mixed condiments',
    gstRate: 12,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '20079990',
    description: 'Jam — fruit preserves',
    gstRate: 12,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '20081110',
    description: 'Peanut butter',
    gstRate: 12,
    category: 'Pantry Supplies',
  },

  // ─── PANTRY SUPPLIES — Snacks ───────────────────────────────────────────────
  {
    hsnCode: '19053100',
    description: 'Cream biscuits, Marie biscuits, digestive biscuits',
    gstRate: 18,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '20052000',
    description: 'Potato chips',
    gstRate: 18,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '19059090',
    description: 'Namkeen and savory snacks',
    gstRate: 18,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '20081990',
    description: 'Mixed nuts',
    gstRate: 12,
    category: 'Pantry Supplies',
  },

  // ─── PANTRY SUPPLIES — Confectionery ───────────────────────────────────────
  {
    hsnCode: '18063100',
    description: 'Chocolate bars',
    gstRate: 18,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '17049090',
    description: 'Assorted candies, mint candy',
    gstRate: 18,
    category: 'Pantry Supplies',
  },

  // ─── PANTRY SUPPLIES — Instant Food ────────────────────────────────────────
  {
    hsnCode: '19023030',
    description: 'Instant cup noodles',
    gstRate: 18,
    category: 'Pantry Supplies',
  },

  // ─── PANTRY SUPPLIES — Crockery & Cutlery ──────────────────────────────────
  {
    hsnCode: '69120000',
    description: 'Tea cups, coffee mugs, dinner plates, serving bowls — ceramic',
    gstRate: 12,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '48236900',
    description: 'Disposable paper cups',
    gstRate: 18,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '82159900',
    description: 'Tea spoons, serving spoons — stainless steel',
    gstRate: 18,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '70133700',
    description: 'Water glasses — glassware',
    gstRate: 18,
    category: 'Pantry Supplies',
  },

  // ─── PANTRY SUPPLIES — Accessories & Storage ───────────────────────────────
  {
    hsnCode: '73239390',
    description: 'Serving trays — metal',
    gstRate: 18,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '39241090',
    description: 'Coasters sets — plastic',
    gstRate: 18,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '39241000',
    description: 'Airtight food storage containers — plastic',
    gstRate: 18,
    category: 'Pantry Supplies',
  },

  // ─── PANTRY SUPPLIES — Appliances ──────────────────────────────────────────
  {
    hsnCode: '85167100',
    description: 'Electric kettles',
    gstRate: 18,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '85167200',
    description: 'Coffee makers and filter machines',
    gstRate: 18,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '84198990',
    description: 'Water dispensers',
    gstRate: 18,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '85165000',
    description: 'Microwave ovens',
    gstRate: 18,
    category: 'Pantry Supplies',
  },
  {
    hsnCode: '85166000',
    description: 'Induction cooktops',
    gstRate: 18,
    category: 'Pantry Supplies',
  },

  // ─── ELECTRONICS & IT — Computing ──────────────────────────────────────────
  {
    hsnCode: '84715000',
    description: 'Laptops and notebook computers',
    gstRate: 18,
    category: 'Electronics & IT',
  },
  {
    hsnCode: '84716060',
    description: 'Wireless mouse and computer input devices',
    gstRate: 18,
    category: 'Electronics & IT',
  },
  {
    hsnCode: '84716020',
    description: 'Wireless keyboards',
    gstRate: 18,
    category: 'Electronics & IT',
  },
  {
    hsnCode: '85258020',
    description: 'Webcams',
    gstRate: 18,
    category: 'Electronics & IT',
  },
  {
    hsnCode: '85235110',
    description: 'USB flash drives',
    gstRate: 18,
    category: 'Electronics & IT',
  },
  {
    hsnCode: '84717050',
    description: 'External hard drives',
    gstRate: 18,
    category: 'Electronics & IT',
  },
  {
    hsnCode: '84733099',
    description: 'Computer parts and accessories',
    gstRate: 18,
    category: 'Electronics & IT',
  },

  // ─── ELECTRONICS & IT — Power ──────────────────────────────────────────────
  {
    hsnCode: '85044090',
    description: 'UPS — uninterruptible power supply',
    gstRate: 18,
    category: 'Electronics & IT',
  },
  {
    hsnCode: '85065010',
    description: 'AA and AAA battery packs',
    gstRate: 18,
    category: 'Electronics & IT',
  },
  {
    hsnCode: '85363090',
    description: 'Power strips and extension cords — multi socket',
    gstRate: 18,
    category: 'Electronics & IT',
  },

  // ─── ELECTRONICS & IT — Lighting & Security ────────────────────────────────
  {
    hsnCode: '85395000',
    description: 'LED bulbs',
    gstRate: 12,
    category: 'Electronics & IT',
  },
  {
    hsnCode: '85258030',
    description: 'CCTV cameras',
    gstRate: 18,
    category: 'Electronics & IT',
  },
  {
    hsnCode: '85219000',
    description: 'DVR — digital video recorders',
    gstRate: 18,
    category: 'Electronics & IT',
  },
  {
    hsnCode: '85171200',
    description: 'Mobile phones and smartphones',
    gstRate: 18,
    category: 'Electronics & IT',
  },

  // ─── PACKAGING & SHIPPING ──────────────────────────────────────────────────
  {
    hsnCode: '48191000',
    description: 'Corrugated boxes — medium and large',
    gstRate: 18,
    category: 'Packaging & Shipping',
  },
  {
    hsnCode: '39212100',
    description: 'Bubble wrap rolls',
    gstRate: 18,
    category: 'Packaging & Shipping',
  },
  {
    hsnCode: '39209310',
    description: 'Stretch film rolls',
    gstRate: 18,
    category: 'Packaging & Shipping',
  },
  {
    hsnCode: '48211010',
    description: 'Fragile stickers and shipping labels',
    gstRate: 18,
    category: 'Packaging & Shipping',
  },

  // ─── OFFICE FURNITURE ──────────────────────────────────────────────────────
  {
    hsnCode: '94013000',
    description: 'Executive office chairs',
    gstRate: 18,
    category: 'Office Furniture',
  },
  {
    hsnCode: '94017100',
    description: 'Visitor chairs',
    gstRate: 18,
    category: 'Office Furniture',
  },
  {
    hsnCode: '94036030',
    description: 'Office desks',
    gstRate: 18,
    category: 'Office Furniture',
  },
  {
    hsnCode: '94036010',
    description: 'Conference tables',
    gstRate: 18,
    category: 'Office Furniture',
  },
  {
    hsnCode: '94030030',
    description: 'Filing cabinets — 4 drawer',
    gstRate: 28,
    category: 'Office Furniture',
  },

  // ─── SAFETY & FIRST AID ────────────────────────────────────────────────────
  {
    hsnCode: '30061000',
    description: 'Basic first aid kits',
    gstRate: 12,
    category: 'Safety & First Aid',
  },
  {
    hsnCode: '30051010',
    description: 'Bandage rolls',
    gstRate: 12,
    category: 'Safety & First Aid',
  },
  {
    hsnCode: '30051000',
    description: 'Cotton wool — medical grade',
    gstRate: 12,
    category: 'Safety & First Aid',
  },
  {
    hsnCode: '90251110',
    description: 'Digital thermometers',
    gstRate: 12,
    category: 'Safety & First Aid',
  },
  {
    hsnCode: '84244000',
    description: 'Fire extinguishers — 4kg ABC type',
    gstRate: 18,
    category: 'Safety & First Aid',
  },

  // ─── IDENTIFICATION ─────────────────────────────────────────────────────────
  {
    hsnCode: '39209990',
    description: 'Employee ID cards — plastic',
    gstRate: 18,
    category: 'Identification',
  },
  {
    hsnCode: '63079090',
    description: 'ID card lanyards',
    gstRate: 5,
    category: 'Identification',
  },

];

const seed = async () => {
  try {
    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt';
    await mongoose.connect(uri);
    console.log('MongoDB connected for HSN seeding');

    const existing = await HSN.countDocuments();
    if (existing > 0) {
      console.log(`HSN collection has ${existing} documents — dropping and re-seeding...`);
      await HSN.deleteMany({});
    }

    const result = await HSN.insertMany(hsnData, { ordered: false });
    console.log(`✓ ${result.length} HSN codes seeded successfully`);
    await mongoose.disconnect();
  } catch (err) {
    console.error('HSN seed error:', err.message);
    process.exit(1);
  }
};

seed();