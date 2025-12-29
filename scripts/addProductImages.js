require('dotenv').config();
const mongoose = require('mongoose');
const Product = require('../src/models/Product');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt_dev';

const productImages = {
  'Ball Point Pen': 'https://images.unsplash.com/photo-1586953208448-b95a79798f07?w=400',
  'Gel Pen': 'https://images.unsplash.com/photo-1544717297-fa95b6ee9643?w=400',
  'Fountain Pen': 'https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?w=400',
  'Whiteboard Marker': 'https://images.unsplash.com/photo-1611224923853-80b023f02d71?w=400',
  'Permanent Marker': 'https://images.unsplash.com/photo-1611224923853-80b023f02d71?w=400',
  'Tile Floor Cleaner 5L': 'https://images.unsplash.com/photo-1563453392212-326f5e854473?w=400',
  'Phenyl White 5L': 'https://images.unsplash.com/photo-1563453392212-326f5e854473?w=400',
  'Tea Bags Box': 'https://images.unsplash.com/photo-1594631661960-0e22e0946e45?w=400',
  'Loose Tea 1kg': 'https://images.unsplash.com/photo-1597318281675-d05ce2d2ecf1?w=400',
  'Wireless Mouse': 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=400',
  'Wireless Keyboard': 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=400',
  'Corrugated Box Medium': 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=400',
  'Executive Chair': 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=400',
  'Basic First Aid Kit': 'https://images.unsplash.com/photo-1603398938795-b6d0c2e8e0b7?w=400',
  'Employee ID Card': 'https://images.unsplash.com/photo-1553729459-efe14ef6055d?w=400'
};

async function addImages() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    
    const products = await Product.find({
      sku: { $regex: /^PRD00(08|09|10|11|12|13|14|15|16|17|18|19|20|21|22)$/ }
    });
    
    let updated = 0;
    
    for (const product of products) {
      const variant = product.name.split(' - ')[1];
      const imageUrl = productImages[variant];
      
      if (imageUrl) {
        await Product.findByIdAndUpdate(product._id, {
          images: [{
            url: imageUrl,
            alt: `${variant} image`,
            isPrimary: true
          }]
        });
        console.log(`✓ Added image to: ${product.name}`);
        updated++;
      }
    }
    
    console.log(`\n🎉 Added images to ${updated} products!`);
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.connection.close();
    console.log('✅ Done!');
  }
}

addImages();